"""词典层：离线词表（COCA 译文）+ Tatoeba 双语例句 + 有道音标/释义在线补全（结果落 SQLite 缓存）。"""
from __future__ import annotations

import json
import random
import re
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

from . import config, db

_WORD_RE = re.compile(r"[A-Za-z][A-Za-z'\-]*")


def _forms(word: str) -> list[str]:
    w = word.lower()
    out = [w, w + "s", w + "es", w + "ed", w + "d", w + "ing", w + "ly"]
    if w.endswith("e"):
        out += [w[:-1] + "ing"]
    if w.endswith("y") and len(w) > 2:
        out += [w[:-1] + "ies", w[:-1] + "ied"]
    if len(w) >= 3:
        out += [w + w[-1] + "ing", w + w[-1] + "ed"]
    seen, result = set(), []
    for f in out:
        if f not in seen:
            seen.add(f)
            result.append(f)
    return result


class Lexicon:
    def __init__(self):
        self._lock = threading.Lock()
        self._loaded = False
        self._coca: dict[str, str] = {}
        self._examples: dict[str, list[tuple[str, str]]] = {}
        self._sentences: list[tuple[str, str]] = []
        self._wordset: set[str] = set()
        self._ts: dict[str, str] = {}

    def _to_simplified(self, text: str) -> str:
        if not self._ts:
            return text
        return "".join(self._ts.get(ch, ch) for ch in text)

    # -------- 加载 --------
    def _ensure(self) -> None:
        if self._loaded:
            return
        with self._lock:
            if self._loaded:
                return
            self._load_coca()
            self._load_pairs()
            self._loaded = True

    def _load_coca(self) -> None:
        path: Path = config.COCA_FILE
        if not path.exists():
            return
        text = path.read_text(encoding="utf-8", errors="replace")
        for chunk in text.split("————————————————"):
            lines = [ln.strip() for ln in chunk.strip().splitlines() if ln.strip()]
            if len(lines) < 2:
                continue
            word = lines[0].strip().lower()
            if not re.fullmatch(r"[a-z][a-z'\-]*", word):
                continue
            trans = "\n".join(lines[1:])
            self._coca[word] = trans
        self._wordset = set(self._coca.keys())

    def _load_pairs(self) -> None:
        path: Path = config.PAIRS_FILE
        if not path.exists():
            return
        ts_path: Path = config.TS_FILE
        if ts_path.exists():
            for line in ts_path.read_text(encoding="utf-8", errors="replace").splitlines():
                if line.startswith("#") or "\t" not in line:
                    continue
                parts = line.split("\t")
                values = parts[1].split(" ")
                if len(parts) >= 2 and parts[0] and values and values[0]:
                    self._ts[parts[0]] = values[0]
        idx: dict[str, list[tuple[str, str]]] = {}
        for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
            parts = line.split("\t")
            if len(parts) < 2:
                continue
            en, zh = parts[0].strip(), self._to_simplified(parts[1].strip())
            if not en or not zh or len(en) > 118 or len(en) < 8:
                continue
            self._sentences.append((en, zh))
            for tok in _WORD_RE.findall(en.lower()):
                tok = tok.strip("'-")
                if len(tok) < 3:
                    continue
                lst = idx.setdefault(tok, [])
                if len(lst) < 10:
                    lst.append((en, zh))
        self._examples = idx

    # -------- 查询 --------
    def offline_translation(self, word: str) -> str:
        self._ensure()
        return self._coca.get(word.lower(), "")

    def is_real_word(self, text: str) -> bool:
        self._ensure()
        return text.lower() in self._wordset

    def common_words(self, limit: int = 3000) -> list[str]:
        self._ensure()
        words = [w for w in self._coca if len(w) >= 4 and w.isalpha()]
        return words[:limit]

    def example_for(self, word: str) -> dict | None:
        """返回包含该词的例句：{en, zh, form}，找不到返回 None。"""
        self._ensure()
        candidates: list[tuple[str, str, str]] = []
        seen = set()
        for form in _forms(word):
            for en, zh in self._examples.get(form, []):
                if en in seen:
                    continue
                seen.add(en)
                if word.lower() not in en.lower():
                    continue
                candidates.append((en, zh, form))
            if len(candidates) >= 6:
                break
        if not candidates:
            return None
        candidates.sort(key=lambda x: len(x[0]))
        top = candidates[: min(4, len(candidates))]
        en, zh, form = random.choice(top)
        m = re.search(r"(?<![A-Za-z])" + re.escape(form) + r"(?![A-Za-z])", en, re.IGNORECASE)
        actual = m.group(0) if m else form
        return {"en": en, "zh": zh, "form": actual}

    def cloze_for(self, word: str) -> dict | None:
        """把例句中的目标词挖空：{sentence, zh, answer, accept}。"""
        ex = self.example_for(word)
        if not ex:
            return None
        en, form = ex["en"], ex["form"]
        pattern = re.compile(r"(?<![A-Za-z])" + re.escape(form) + r"(?![A-Za-z])", re.IGNORECASE)
        sentence, n = pattern.subn("____", en, count=1)
        if n != 1:
            return None
        accept = {form.lower(), word.lower()}
        return {"sentence": sentence, "zh": ex["zh"], "answer": form, "accept": sorted(accept), "en": en}

    # -------- 在线补全（有道 jsonapi，仅补齐缺失项并缓存） --------
    @staticmethod
    def _youdao(word: str) -> dict | None:
        try:
            resp = requests.get(
                "https://dict.youdao.com/jsonapi",
                params={"q": word},
                headers={
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
                    "Accept": "application/json",
                },
                timeout=5,
            )
            if resp.status_code != 200:
                return None
            data = resp.json()
        except (requests.RequestException, ValueError):
            return None
        ec = ((data.get("ec") or {}).get("word") or [])
        if not ec:
            return None
        w = ec[0] or {}
        phonetic = (w.get("usphone") or w.get("ukphone") or "").strip()
        if not phonetic:
            sw = ((data.get("simple") or {}).get("word") or [])
            if sw:
                phonetic = str((sw[0] or {}).get("usphone") or (sw[0] or {}).get("ukphone") or "").strip()
        lines: list[str] = []
        for tr in (w.get("trs") or []):
            for item in (tr.get("tr") or []):
                for s in ((item.get("l") or {}).get("i") or []):
                    if isinstance(s, str) and s.strip():
                        lines.append(s.strip())
        return {"phonetic": phonetic, "translation": "\n".join(lines)}

    def enrich(self, spellings) -> dict[str, dict]:
        """批量补全：{小写拼写: {phonetic, translation, source}}，只访问一次缓存/网络。"""
        self._ensure()
        keys: list[str] = []
        for s in spellings:
            k = (s or "").strip().lower()
            if k and k not in keys:
                keys.append(k)
        cached = db.dict_get_many(keys)
        todo = [k for k in keys if k not in cached or (not cached[k]["translation"] and not cached[k]["phonetic"])]
        fetched: dict[str, dict] = {}
        if todo:
            with ThreadPoolExecutor(max_workers=3) as pool:
                futs = {pool.submit(self._youdao, w): w for w in todo}
                for fut in as_completed(futs, timeout=30):
                    w = futs[fut]
                    try:
                        res = fut.result()
                    except Exception:  # noqa: BLE001
                        res = None
                    if res:
                        fetched[w] = res
        for w in todo:
            y = fetched.get(w) or {}
            phonetic = (y.get("phonetic") or "").strip()
            translation = (y.get("translation") or "").strip()
            source = "youdao" if (phonetic or translation) else ""
            if not translation:
                offline = self.offline_translation(w)
                if offline:
                    translation = offline
                    source = source or "coca"
            if translation or phonetic:
                db.dict_upsert(w, phonetic, translation, source or "none")
                cached[w] = {"spelling": w, "phonetic": phonetic, "translation": translation, "source": source or "none"}
        out: dict[str, dict] = {}
        for w in keys:
            rec = cached.get(w) or {}
            out[w] = {
                "spelling": w,
                "phonetic": rec.get("phonetic") or "",
                "translation": rec.get("translation") or "",
                "source": rec.get("source") or "",
            }
        return out


_lexicon: Lexicon | None = None
_lex_lock = threading.Lock()


def get_lexicon() -> Lexicon:
    global _lexicon
    with _lex_lock:
        if _lexicon is None:
            _lexicon = Lexicon()
        return _lexicon
