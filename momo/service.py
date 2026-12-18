"""业务层：同步今日数据、弱词排序、四种训练模式的出题、结果记录与错词回流。"""
from __future__ import annotations

import json
import random
import re
import time
from datetime import datetime, timedelta, timezone

import requests

from . import config, db
from .dicts import get_lexicon
from .maimemo import MomoError, get_client

TZ = timezone(timedelta(hours=8))

_RESP_SCORE = {"FORGET": 5.0, "VAGUE": 4.0, "FAMILIAR": 1.2, "WELL_FAMILIAR": 0.0, "CANCEL_WELL_FAMILIAR": 0.5}

# 需要拼写输出的模式：免默写词在其中被跳过；quiz（辨析闯关）只认不写，保留。
WRITING_MODES = ("dictation", "sticky", "context")


def now_dt() -> datetime:
    return datetime.now(TZ)


def now_iso() -> str:
    return now_dt().isoformat(timespec="seconds")


def _parse_dt(text: str | None) -> datetime | None:
    if not text:
        return None
    try:
        return datetime.fromisoformat(str(text).replace("Z", "+00:00"))
    except Exception:  # noqa: BLE001
        return None


# ------------------------------------------------------------------ 同步
def _norm_record(r: dict, source: str) -> dict:
    nxt = _parse_dt(r.get("next_study_date"))
    overdue = 0
    if nxt is not None:
        overdue = max(0, int((now_dt() - nxt).total_seconds() // 86400))
    return {
        "voc_id": r.get("voc_id") or "",
        "spelling": r.get("voc_spelling") or "",
        "is_new": False,
        "is_finished": False,
        "order": 0,
        "first_response": None,
        "last_response": r.get("last_response"),
        "next_study_date": r.get("next_study_date"),
        "last_study_date": r.get("last_study_date"),
        "add_date": r.get("add_date"),
        "study_count": int(r.get("study_count") or 0),
        "tags": list(r.get("tags") or []),
        "overdue_days": overdue,
        "source": source,
    }


def sync_today() -> dict:
    """拉取今日队列 + 待复习 + 顽固词，写入本地缓存。共 4 次 API 调用。"""
    db.ensure_schema()
    client = get_client()

    progress = (client.post("/memo/study/get_study_progress", {}) or {}).get("progress") or {}
    today_raw = (client.post("/memo/study/get_today_items", {"limit": 1000}) or {}).get("today_items") or []
    due_raw = (client.post("/memo/study/query_study_records",
                           {"next_study_date": {"end": now_iso()}, "limit": 1000}) or {}).get("records") or []
    sticky_raw = (client.post("/memo/study/query_study_records",
                              {"tags": "STICKING", "limit": 1000}) or {}).get("records") or []

    pool_map: dict[str, dict] = {}

    def merge(entry: dict, source: str) -> None:
        vid = entry["voc_id"]
        if not vid:
            return
        if vid in pool_map:
            prev = pool_map[vid]
            prev["tags"] = list(dict.fromkeys((prev.get("tags") or []) + (entry.get("tags") or [])))
            prev["overdue_days"] = max(prev.get("overdue_days", 0), entry.get("overdue_days", 0))
            prev["study_count"] = max(prev.get("study_count", 0), entry.get("study_count", 0))
            prev["sources"] = sorted(set(prev.get("sources", []) + [source]))
        else:
            e = dict(entry)
            e["sources"] = [source]
            pool_map[vid] = e

    for r in due_raw:
        if r.get("voc_spelling"):
            merge(_norm_record(r, "due"), "due")
    for r in sticky_raw:
        if r.get("voc_spelling"):
            e = _norm_record(r, "sticky")
            if "STICKING" not in e["tags"]:
                e["tags"].append("STICKING")
            merge(e, "sticky")
    for vid, e in pool_map.items():
        if any(s in ("sticky",) for s in e.get("sources", [])) and "STICKING" not in e["tags"]:
            e["tags"].append("STICKING")

    today_norm: list[dict] = []
    for it in today_raw:
        vid = it.get("voc_id") or ""
        base = pool_map.get(vid) or {}
        today_norm.append({
            "voc_id": vid,
            "spelling": it.get("voc_spelling") or base.get("spelling") or "",
            "is_new": bool(it.get("is_new")),
            "is_finished": bool(it.get("is_finished")),
            "order": int(it.get("order") or 0),
            "first_response": it.get("first_response"),
            "last_response": base.get("last_response"),
            "next_study_date": base.get("next_study_date"),
            "last_study_date": base.get("last_study_date"),
            "add_date": base.get("add_date"),
            "study_count": int(base.get("study_count") or 0),
            "tags": list(base.get("tags") or []),
            "overdue_days": int(base.get("overdue_days") or 0),
            "source": "today",
            "sources": sorted(set((base.get("sources") or []) + ["today"])),
        })
    today_norm.sort(key=lambda x: x["order"])
    for e in today_norm:
        if e["voc_id"]:
            pool_map[e["voc_id"]] = e

    initialized = bool(today_norm)
    note = "" if initialized else (
        "今天还没有在墨墨 App 里打开过，今日队列尚未初始化。已自动改用「待复习 + 顽固词」出题；"
        "在墨墨 App 打开一次后点「刷新队列」，即可切回今日队列。"
    )
    cache = {
        "date": now_dt().strftime("%Y-%m-%d"),
        "fetched_at": time.time(),
        "progress": {
            "finished": int(progress.get("finished") or 0),
            "total": int(progress.get("total") or 0),
            "study_time": int(progress.get("study_time") or 0),
        },
        "items": today_norm,
        "initialized": initialized,
        "note": note,
    }
    db.kv_set("today", cache)
    db.kv_set("pool", {"fetched_at": time.time(), "items": list(pool_map.values())})
    return cache


def _pool_raw() -> list[dict]:
    data = db.kv_get("pool") or {}
    return list(data.get("items") or [])


def _decorate(items: list[dict]) -> list[dict]:
    err = db.error_map()
    skip = db.skip_write_set()
    out = []
    for raw in items:
        e = dict(raw)
        sp = (e.get("spelling") or "").lower()
        rec = err.get(sp) or {}
        score = max(_RESP_SCORE.get(e.get("first_response") or "", 0.0),
                    _RESP_SCORE.get(e.get("last_response") or "", 0.0))
        tags = e.get("tags") or []
        if "STICKING" in tags:
            score += 2.5
        score += min(3.0, 1.0 * int(rec.get("wrong_count") or 0))
        if e.get("source") == "today" and not e.get("is_finished"):
            score += 2.0
        score += min(2.0, 0.08 * float(e.get("overdue_days") or 0))
        e["score"] = round(score, 2)
        e["weak"] = bool(
            e.get("first_response") in ("FORGET", "VAGUE")
            or e.get("last_response") in ("FORGET", "VAGUE")
            or "STICKING" in tags
            or int(rec.get("wrong_count") or 0) > 0
        )
        e["sticky"] = "STICKING" in tags
        e["wrong_count"] = int(rec.get("wrong_count") or 0)
        e["skip_write"] = sp in skip
        out.append(e)
    return out


def _cache_is_today(cache: dict | None) -> bool:
    return bool(cache) and cache.get("date") == now_dt().strftime("%Y-%m-%d")


def get_today() -> dict | None:
    cache = db.kv_get("today")
    if not _cache_is_today(cache):
        return None
    cache = dict(cache)
    cache["items"] = _decorate(cache.get("items") or [])
    return cache


# ------------------------------------------------------------------ 总览
def _compact_stats() -> dict:
    s = db.stats_summary()
    return {
        "drills": s["drills"],
        "correct": s["correct"],
        "accuracy": s["accuracy"],
        "error_words": s["error_words"],
        "mastered_words": s["mastered_words"],
        "error_types": s["error_types"],
        "sessions": s["sessions"],
        "daily": s["daily"],
        "error_book": s["error_book"],
    }


def today_summary(today: dict | None) -> dict:
    """今日缓存的摘要（不含逐词列表）：count / done / weak 以及进度、备注等。"""
    if not today:
        return {}
    out = {k: v for k, v in today.items() if k != "items"}
    items = today.get("items") or []
    out.update({
        "count": len(items),
        "done": sum(1 for e in items if e.get("is_finished")),
        "weak": sum(1 for e in items if e.get("weak")),
    })
    return out


def overview() -> dict:
    db.ensure_schema()
    today = get_today()
    pool = _decorate(_pool_raw())
    try:
        memo = config.load_memo_config()
        memo_info = {"authorized": True, "token_hint": memo["token_hint"], "error": ""}
    except Exception as exc:  # noqa: BLE001
        memo_info = {"authorized": False, "token_hint": "", "error": str(exc)}
    ai = config.load_ai_config()
    today_out = today_summary(today) if today else None
    return {
        "server_time": now_iso(),
        "today": today_out,
        "counts": {
            "pool": len(pool),
            "due": sum(1 for e in pool if "due" in (e.get("sources") or [])),
            "sticky": sum(1 for e in pool if e.get("sticky")),
            "weak": sum(1 for e in pool if e.get("weak")),
            "skip_write": len(db.skip_write_set()),
        },
        "memo": memo_info,
        "ai": {"enabled": bool(ai["enabled"]), "model": ai["model"] if ai["enabled"] else ""},
        "stats": _compact_stats(),
        "forecast": db.kv_get("forecast"),
    }


# ------------------------------------------------------------------ 抽词
def _pick(items: list[dict], k: int, rng: random.Random) -> list[dict]:
    pool = list(items)
    out: list[dict] = []
    while pool and len(out) < k:
        weights = [max(0.3, float(it.get("score") or 0.0)) + 0.4 for it in pool]
        choice = rng.choices(pool, weights=weights, k=1)[0]
        out.append(choice)
        pool.remove(choice)
    return out


def _short_text(text: str, limit: int = 28) -> str:
    line = (text or "").strip().splitlines()[0].strip() if text else ""
    if len(line) <= limit:
        return line
    cut = line[:limit]
    idx = max(cut.rfind("；"), cut.rfind("，"), cut.rfind(";"), cut.rfind(","), cut.rfind("、"))
    if idx >= int(limit * 0.45):
        cut = cut[:idx]
    return cut.rstrip("；，,;、 ") + "…"


def _public_word(lex, e: dict, info: dict, qtype: str | None = None) -> dict:
    sp = e.get("spelling") or ""
    cloze = lex.cloze_for(sp)
    trans = info.get("translation") or ""
    return {
        "voc_id": e.get("voc_id") or "",
        "spelling": sp,
        "phonetic": info.get("phonetic") or "",
        "translation": trans or "（离线词典暂无释义）",
        "translation_short": _short_text(trans, 30) or "（暂无释义）",
        "cloze": cloze,
        "example": ({"en": cloze["en"], "zh": cloze["zh"]} if cloze else None),
        "qtype": qtype,
        "sticky": bool(e.get("sticky")),
        "overdue_days": int(e.get("overdue_days") or 0),
        "score": e.get("score", 0),
    }


def _build_dictation_plan(mode: str, targets: list[dict], rng: random.Random, needed: int) -> dict:
    lex = get_lexicon()
    info = lex.enrich([e["spelling"] for e in targets])
    order = ["meaning", "listen", "cloze", "meaning", "listen", "cloze"]
    words = []
    for idx, e in enumerate(targets):
        sp = e["spelling"]
        w = _public_word(lex, e, info.get(sp.lower(), {}))
        opts = ["meaning", "listen"] + (["cloze"] if w["cloze"] else [])
        want = order[idx % len(order)]
        w["qtype"] = want if want in opts else rng.choice(opts)
        words.append(w)
    return {"mode": mode, "needed": needed, "words": words, "size": len(words)}


# ------------------------------------------------------------------ 辨析闯关
def _confusable_options(word: str, lex, rng: random.Random) -> list[str]:
    w = word.lower()
    wrong: list[str] = []

    def add(c: str, strict: bool = True) -> None:
        if not c or c == w or len(c) < 3 or c in wrong or c in (word,):
            return
        if strict and lex.is_real_word(c):
            return
        wrong.append(c)

    for _ in range(220):
        if len(wrong) >= 3:
            break
        s = list(w)
        L = len(s)
        kind = rng.choice(["swap", "drop", "dup", "replace", "vowel", "double"])
        if kind == "swap" and L >= 3:
            i = rng.randint(0, L - 2)
            s[i], s[i + 1] = s[i + 1], s[i]
        elif kind == "drop" and L >= 4:
            i = rng.randint(1, L - 1)
            del s[i]
        elif kind == "dup" and L >= 3:
            i = rng.randint(0, L - 1)
            s.insert(i, s[i])
        elif kind == "double" and L >= 3:
            i = rng.randint(1, L - 2)
            s.insert(i, s[i + 1])
        elif kind == "replace":
            i = rng.randint(1, L - 1)
            s[i] = rng.choice("aeioustnrlcdmpbgh")
        elif kind == "vowel" and L >= 3:
            idxs = [i for i, c in enumerate(s) if c in "aeiou"]
            if not idxs:
                continue
            i = rng.choice(idxs)
            s[i] = rng.choice([v for v in "aeiou" if v != s[i]])
        add("".join(s), strict=True)
    if len(wrong) < 3:
        for ch in "aeioustnrlcdmp":
            if len(wrong) >= 3:
                break
            i = rng.randint(1, len(w) - 1)
            add(w[:i] + ch + w[i + 1:], strict=False)
    return wrong[:3]


def _build_quiz_plan(targets: list[dict], rng: random.Random) -> dict:
    lex = get_lexicon()
    info = lex.enrich([e["spelling"] for e in targets])
    words = [_public_word(lex, e, info.get(e["spelling"].lower(), {})) for e in targets]
    questions: list[dict] = []
    for idx, w in enumerate(words):
        others = [x for x in words if x["spelling"] != w["spelling"]]
        kind = "form" if idx % 2 == 0 else "sense"
        if kind == "form" or len({x["translation"] for x in others}) < 3:
            wrongs = _confusable_options(w["spelling"], lex, rng)
            if len(wrongs) < 3:
                continue
            options = [w["spelling"]] + wrongs
            rng.shuffle(options)
            questions.append({
                "id": idx + 1,
                "kind": "form",
                "label": "选出正确的拼写",
                "prompt": _short_text(w["translation"], 52),
                "sub": w["phonetic"],
                "options": options,
                "answer_index": options.index(w["spelling"]),
                "word": w,
            })
        else:
            pool = [x["translation_short"] for x in others
                    if x["translation_short"] and x["translation_short"] != w["translation_short"]]
            pool = list(dict.fromkeys(pool))
            if len(pool) < 3:
                wrongs = _confusable_options(w["spelling"], lex, rng)
                if len(wrongs) < 3:
                    continue
                options = [w["spelling"]] + wrongs
                rng.shuffle(options)
                questions.append({
                    "id": idx + 1, "kind": "form", "label": "选出正确的拼写",
                    "prompt": _short_text(w["translation"], 52), "sub": w["phonetic"],
                    "options": options, "answer_index": options.index(w["spelling"]), "word": w,
                })
                continue
            distractors = rng.sample(pool, 3)
            options = [w["translation_short"]] + distractors
            rng.shuffle(options)
            questions.append({
                "id": idx + 1,
                "kind": "sense",
                "label": "选出正确的中文释义",
                "prompt": w["spelling"],
                "sub": w["phonetic"],
                "options": options,
                "answer_index": options.index(w["translation_short"]),
                "word": w,
            })
    return {"mode": "quiz", "questions": questions, "size": len(questions)}


# ------------------------------------------------------------------ 语境工坊
def _ai_passage(ai_cfg: dict, words: list[dict]) -> dict:
    lines = []
    for i, w in enumerate(words):
        first = (w.get("translation") or "").splitlines()[0] if w.get("translation") else ""
        lines.append(f"{i + 1}. {w['spelling']} —— {first}")
    prompt = (
        "请用下面每一个单词各一次，写一段连贯、自然的英文短文（3-5 个句子，总词数 90-140，B1-B2 难度）。\n"
        "要求：\n"
        "1. 每个句子恰好包含一个目标词，并把该目标词替换为对应的占位符 {{序号}}；每个占位符在全文只出现一次。\n"
        "2. 句子语法完整、有真实语境，不要出现中文；词形可以按语法变化，但占位符必须是原序号。\n"
        "3. 只输出一个 JSON 对象，不要 Markdown 代码块，不要解释。\n"
        "目标词：\n" + "\n".join(lines) + "\n\n"
        'JSON 格式：{"title":"英文标题","sentences":[{"en":"含 {{1}} 的英文句子","zh":"中文翻译"}]}'
    )
    payload = {
        "model": ai_cfg["model"],
        "messages": [
            {"role": "system", "content": "You are an experienced English teacher. You only reply with strict JSON."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.8,
        "max_tokens": 900,
    }
    resp = requests.post(
        ai_cfg["base_url"].rstrip("/") + "/chat/completions",
        json=payload,
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + ai_cfg["api_key"]},
        timeout=45,
    )
    resp.raise_for_status()
    data = resp.json()
    text = (((data.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("AI 没有返回 JSON")
    obj = json.loads(text[start:end + 1])
    sentences = obj.get("sentences") or []
    if not isinstance(sentences, list) or len(sentences) != len(words):
        raise ValueError("AI 句子数量不符")
    seen: list[int] = []
    blocks = []
    for s in sentences:
        en = str((s or {}).get("en") or "").strip()
        zh = str((s or {}).get("zh") or "").strip()
        marks = re.findall(r"\{\{\s*(\d+)\s*\}\}", en)
        if len(marks) != 1:
            raise ValueError("每个句子必须恰好一个占位符")
        k = int(marks[0])
        if k < 1 or k > len(words):
            raise ValueError("占位符序号越界")
        seen.append(k)
        en = re.sub(r"\{\{\s*(\d+)\s*\}\}", lambda m: "{{" + str(int(m.group(1))) + "}}", en)
        blocks.append({
            "en": en, "zh": zh, "blank": k,
            "answers": [words[k - 1]["spelling"]],
            "width": max(4, len(words[k - 1]["spelling"])),
        })
    if sorted(seen) != list(range(1, len(words) + 1)):
        raise ValueError("占位符没有一一对应")
    return {"title": str(obj.get("title") or "语境短文").strip() or "语境短文", "blocks": blocks}


def _build_context_plan(targets: list[dict], rng: random.Random) -> dict:
    lex = get_lexicon()
    info = lex.enrich([e["spelling"] for e in targets])
    words = [_public_word(lex, e, info.get(e["spelling"].lower(), {})) for e in targets]
    for w in words:
        w["blank"] = 0
    ai = config.load_ai_config()
    passage = None
    source = "dict"
    ai_error = ""
    if ai["enabled"]:
        try:
            ai_p = _ai_passage(ai, words)
            passage = ai_p
            source = "ai"
            for b in passage["blocks"]:
                words[b["blank"] - 1]["blank"] = b["blank"]
        except Exception as exc:  # noqa: BLE001
            ai_error = f"AI 生成失败，已降级为词典例句（{type(exc).__name__}）"
            passage = None
    used_words = words
    if passage is None:
        blocks = []
        used_words = []
        for w in words:
            clo = w.get("cloze")
            if not clo:
                continue
            blank = len(blocks) + 1
            blocks.append({
                "en": clo["sentence"].replace("____", "{{" + str(blank) + "}}"),
                "zh": clo["zh"], "blank": blank,
                "answers": [clo["answer"], w["spelling"]],
                "width": max(4, len(clo["answer"])),
            })
            w["blank"] = blank
            used_words.append(w)
        passage = {
            "title": "在句子里，把它们写出来",
            "blocks": blocks,
        }
    return {
        "mode": "context", "source": source, "title": passage["title"],
        "blocks": passage["blocks"], "words": used_words, "size": len(passage["blocks"]),
        "ai_error": ai_error,
    }


# ------------------------------------------------------------------ 入口
def plan(mode: str, size: int = 10) -> dict:
    db.ensure_schema()
    mode = (mode or "dictation").strip().lower()
    try:
        size = int(size or 10)
    except Exception:  # noqa: BLE001
        size = 10
    size = max(3, min(30, size))
    rng = random.Random()

    if mode not in ("dictation", "sticky", "quiz", "context"):
        raise ValueError("未知的训练模式")

    pool_raw = _pool_raw()
    if not pool_raw or not _cache_is_today(db.kv_get("today")):
        sync_today()
        pool_raw = _pool_raw()
    pool = _decorate(pool_raw)
    if not pool:
        raise RuntimeError("没有可用的词：墨墨账号里没有待复习或顽固词")

    if mode in WRITING_MODES:
        pool = [e for e in pool if not e.get("skip_write")]
        if not pool:
            raise RuntimeError("词池里的词都标记为「免默写」了，去「免默写」页恢复一些，或先在墨墨里学新词")

    if mode == "dictation":
        targets = _pick(pool, min(size, 20), rng)
        return _build_dictation_plan("dictation", targets, rng, needed=1)
    if mode == "sticky":
        cand = [e for e in pool
                if e.get("sticky") or e.get("wrong_count", 0) > 0
                or e.get("first_response") in ("FORGET", "VAGUE")
                or e.get("last_response") in ("FORGET", "VAGUE")]
        if not cand:
            cand = pool
        targets = _pick(cand, min(size, 20), rng)
        return _build_dictation_plan("sticky", targets, rng, needed=2)
    if mode == "quiz":
        targets = _pick(pool, min(size, 12), rng)
        return _build_quiz_plan(targets, rng)
    # context
    size = max(3, min(6, size))
    lex = get_lexicon()
    cand = [e for e in pool if lex.example_for(e["spelling"])]
    if len(cand) < size:
        cand = pool
    targets = _pick(cand, min(size, len(cand)), rng)
    return _build_context_plan(targets, rng)


def finish_session(payload: dict) -> dict:
    db.ensure_schema()
    mode = str(payload.get("mode") or "")
    action = str(payload.get("action") or "none")
    answers = payload.get("answers") or []
    try:
        duration_ms = int(payload.get("duration_ms") or 0)
    except Exception:  # noqa: BLE001
        duration_ms = 0

    results = []
    for a in answers:
        spelling = str(a.get("spelling") or "").strip()
        if not spelling:
            continue
        voc_id = str(a.get("voc_id") or "")
        correct = bool(a.get("correct"))
        error_type = str(a.get("error_type") or "")
        qtype = str(a.get("question_type") or a.get("kind") or "")
        try:
            ms = int(a.get("elapsed_ms") or 0)
        except Exception:  # noqa: BLE001
            ms = 0
        db.record_answer(spelling.lower(), voc_id, correct, error_type, mode, qtype, ms)
        results.append({"spelling": spelling.lower(), "voc_id": voc_id, "correct": correct,
                        "error_type": error_type})

    total = len(results)
    correct_n = sum(1 for r in results if r["correct"])
    wrong_n = total - correct_n
    if total == 0:
        return {
            "session_id": None, "total": 0, "correct": 0, "wrong": 0, "accuracy": 0.0,
            "advance_requested": action == "advance", "advance_ok": False, "advanced_count": 0,
            "advance_message": "", "wrong_words": [],
        }
    session_id = db.insert_session(mode, total, correct_n, wrong_n, duration_ms, 0, 0, {"answers": results})

    wrong_ids = list(dict.fromkeys(r["voc_id"] for r in results if not r["correct"] and r["voc_id"]))
    advanced_count = 0
    advance_ok = False
    advance_message = ""
    if action == "advance" and wrong_ids:
        try:
            data = get_client().post("/memo/study/advance_study", {"voc_ids": wrong_ids[:1000]})
            advanced_count = int((data or {}).get("advanced_count") or 0)
            advance_ok = True
            advance_message = f"已把 {advanced_count} 个错词提前到墨墨今天的复习队列，回到墨墨 App 刷新即可看到"
            db.log_write("advance_study", {"voc_ids": wrong_ids, "session_id": session_id}, True, advance_message)
        except MomoError as exc:
            advance_message = exc.message
            db.log_write("advance_study", {"voc_ids": wrong_ids, "session_id": session_id}, False, exc.message)
    elif action == "advance":
        advance_message = "本组没有需要回流的错词"

    with db.get_db() as conn:
        conn.execute("UPDATE sessions SET advanced_count = ?, advanced = ? WHERE id = ?",
                     (advanced_count, 1 if (action == "advance" and advance_ok) else 0, session_id))

    return {
        "session_id": session_id,
        "total": total,
        "correct": correct_n,
        "wrong": wrong_n,
        "accuracy": round(100.0 * correct_n / total, 1) if total else 0.0,
        "advance_requested": action == "advance",
        "advance_ok": advance_ok,
        "advanced_count": advanced_count,
        "advance_message": advance_message,
        "wrong_words": [r["spelling"] for r in results if not r["correct"]],
    }


def forecast(force: bool = False) -> dict:
    cached = db.kv_get("forecast")
    if cached and not force and time.time() - float(cached.get("fetched_at") or 0) < 900:
        return cached
    db.ensure_schema()
    client = get_client()
    today = now_dt().date()
    days = []
    for offset in range(7):
        d = today + timedelta(days=offset)
        start = datetime(d.year, d.month, d.day, tzinfo=TZ)
        end = start.replace(hour=23, minute=59, second=59)
        if offset == 0:
            body = {"next_study_date": {"end": end.isoformat(timespec="seconds")}, "as_count": True, "limit": 1}
            label = "今天"
        else:
            body = {"next_study_date": {"start": start.isoformat(timespec="seconds"),
                                        "end": end.isoformat(timespec="seconds")},
                    "as_count": True, "limit": 1}
            label = "明天" if offset == 1 else f"{d.month}/{d.day}"
        try:
            count = int((client.post("/memo/study/query_study_records", body) or {}).get("count") or 0)
        except MomoError:
            count = None
        days.append({"date": d.isoformat(), "label": label, "count": count})
    try:
        total_plan = int((client.post("/memo/study/query_study_records", {"as_count": True, "limit": 1}) or {}).get("count") or 0)
    except MomoError:
        total_plan = None
    pool = _pool_raw()
    result = {
        "fetched_at": time.time(),
        "days": days,
        "total_plan": total_plan,
        "sticky": sum(1 for e in pool if "STICKING" in (e.get("tags") or [])),
    }
    db.kv_set("forecast", result)
    return result
