"""配置读取：墨墨凭证来自项目根目录 memo.json，AI 配置来自环境变量或 ai.json。"""
from __future__ import annotations

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
WEB_DIR = ROOT / "web"
DB_PATH = DATA_DIR / "momo.db"
COCA_FILE = DATA_DIR / "coca.txt"
PAIRS_FILE = DATA_DIR / "cmn_pairs.tsv"
TS_FILE = DATA_DIR / "ts_characters.txt"


def _mask(token: str) -> str:
    token = token.strip()
    if len(token) <= 12:
        return "••••"
    return "••••••" + token[-4:]


def load_memo_config() -> dict:
    path = ROOT / "memo.json"
    try:
        cfg = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise RuntimeError("找不到 memo.json，请把墨墨开放 API 凭证放在项目根目录")
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"memo.json 解析失败：{exc}")

    base = str(cfg.get("BASE_URL") or "").rstrip("/")
    headers = {str(k): str(v) for k, v in (cfg.get("headers") or {}).items()}
    headers.setdefault("Accept", "application/json")
    headers.setdefault("Content-Type", "application/json")
    auth = headers.get("Authorization", "").strip()
    token = auth[7:].strip() if auth.lower().startswith("bearer ") else auth
    if not base:
        raise RuntimeError("memo.json 缺少 BASE_URL")
    if not token:
        raise RuntimeError("memo.json 缺少 Authorization 凭证")
    return {
        "base_url": base,
        "headers": headers,
        "authorized": True,
        "token_hint": _mask(token),
    }


def load_ai_config() -> dict:
    key = (os.environ.get("MOMO_AI_KEY") or os.environ.get("OPENAI_API_KEY") or "").strip()
    base = (os.environ.get("MOMO_AI_BASE") or os.environ.get("OPENAI_BASE_URL") or "https://api.openai.com/v1").strip()
    model = (os.environ.get("MOMO_AI_MODEL") or "gpt-4o-mini").strip()
    cfg_file = ROOT / "ai.json"
    if not key and cfg_file.exists():
        try:
            raw = json.loads(cfg_file.read_text(encoding="utf-8"))
            key = str(raw.get("api_key") or "").strip()
            base = str(raw.get("base_url") or base).strip()
            model = str(raw.get("model") or model).strip()
        except Exception:  # noqa: BLE001
            pass
    return {
        "api_key": key,
        "base_url": base.rstrip("/"),
        "model": model,
        "enabled": bool(key),
    }
