"""SQLite 存储：缓存、词典、错词本、训练流水。每次操作新建连接，天然线程安全。"""
from __future__ import annotations

import json
import sqlite3
import time

from . import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS dict_cache (
    spelling TEXT PRIMARY KEY,
    phonetic TEXT NOT NULL DEFAULT '',
    translation TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    updated_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS error_book (
    spelling TEXT PRIMARY KEY,
    voc_id TEXT NOT NULL DEFAULT '',
    wrong_count INTEGER NOT NULL DEFAULT 0,
    correct_streak INTEGER NOT NULL DEFAULT 0,
    last_error_type TEXT NOT NULL DEFAULT '',
    last_wrong_at REAL NOT NULL DEFAULT 0,
    updated_at REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS drills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts REAL NOT NULL,
    mode TEXT NOT NULL DEFAULT '',
    question_type TEXT NOT NULL DEFAULT '',
    voc_id TEXT NOT NULL DEFAULT '',
    spelling TEXT NOT NULL DEFAULT '',
    correct INTEGER NOT NULL DEFAULT 0,
    error_type TEXT NOT NULL DEFAULT '',
    elapsed_ms INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts REAL NOT NULL,
    mode TEXT NOT NULL DEFAULT '',
    total INTEGER NOT NULL DEFAULT 0,
    correct INTEGER NOT NULL DEFAULT 0,
    wrong INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    advanced_count INTEGER NOT NULL DEFAULT 0,
    advanced INTEGER NOT NULL DEFAULT 0,
    detail TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS write_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts REAL NOT NULL,
    action TEXT NOT NULL DEFAULT '',
    payload TEXT NOT NULL DEFAULT '',
    ok INTEGER NOT NULL DEFAULT 0,
    message TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS skip_write (
    spelling TEXT PRIMARY KEY,
    voc_id TEXT NOT NULL DEFAULT '',
    added_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_drills_ts ON drills(ts);
CREATE INDEX IF NOT EXISTS idx_drills_spelling ON drills(spelling);
"""


def get_db() -> sqlite3.Connection:
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(config.DB_PATH), timeout=20)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA busy_timeout=8000")
    return conn


def ensure_schema() -> None:
    with get_db() as conn:
        conn.executescript(SCHEMA)


# ---------------- kv ----------------
def kv_get(key: str):
    with get_db() as conn:
        row = conn.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
    if not row:
        return None
    try:
        return json.loads(row["value"])
    except Exception:  # noqa: BLE001
        return None


def kv_set(key: str, value) -> None:
    with get_db() as conn:
        conn.execute(
            "INSERT INTO kv(key, value, updated_at) VALUES(?,?,?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            (key, json.dumps(value, ensure_ascii=False), time.time()),
        )


# ---------------- dictionary cache ----------------
def dict_get_many(words) -> dict:
    words = list(words)
    if not words:
        return {}
    out = {}
    with get_db() as conn:
        for i in range(0, len(words), 500):
            chunk = words[i:i + 500]
            qs = ",".join("?" for _ in chunk)
            rows = conn.execute(
                f"SELECT spelling, phonetic, translation, source FROM dict_cache WHERE spelling IN ({qs})", chunk
            ).fetchall()
            for r in rows:
                out[r["spelling"]] = dict(r)
    return out


def dict_upsert(spelling: str, phonetic: str, translation: str, source: str) -> None:
    with get_db() as conn:
        conn.execute(
            "INSERT INTO dict_cache(spelling, phonetic, translation, source, updated_at) VALUES(?,?,?,?,?) "
            "ON CONFLICT(spelling) DO UPDATE SET phonetic=excluded.phonetic, translation=excluded.translation, "
            "source=excluded.source, updated_at=excluded.updated_at",
            (spelling, phonetic or "", translation or "", source or "", time.time()),
        )


# ---------------- error book ----------------
def error_map() -> dict:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM error_book").fetchall()
    return {r["spelling"]: dict(r) for r in rows}


def record_answer(spelling: str, voc_id: str, correct: bool, error_type: str, mode: str,
                  question_type: str, elapsed_ms: int) -> None:
    now = time.time()
    with get_db() as conn:
        conn.execute(
            "INSERT INTO drills(ts, mode, question_type, voc_id, spelling, correct, error_type, elapsed_ms) "
            "VALUES(?,?,?,?,?,?,?,?)",
            (now, mode, question_type, voc_id or "", spelling, 1 if correct else 0, error_type or "",
             int(elapsed_ms or 0)),
        )
        row = conn.execute("SELECT * FROM error_book WHERE spelling = ?", (spelling,)).fetchone()
        if row is None:
            if not correct:
                conn.execute(
                    "INSERT INTO error_book(spelling, voc_id, wrong_count, correct_streak, last_error_type, "
                    "last_wrong_at, updated_at) VALUES(?,?,?,?,?,?,?)",
                    (spelling, voc_id or "", 1, 0, error_type or "", now, now),
                )
        else:
            if correct:
                conn.execute(
                    "UPDATE error_book SET correct_streak = correct_streak + 1, "
                    "voc_id = CASE WHEN voc_id = '' THEN ? ELSE voc_id END, updated_at = ? WHERE spelling = ?",
                    (voc_id or "", now, spelling),
                )
            else:
                conn.execute(
                    "UPDATE error_book SET wrong_count = wrong_count + 1, correct_streak = 0, "
                    "last_error_type = ?, last_wrong_at = ?, "
                    "voc_id = CASE WHEN voc_id = '' THEN ? ELSE voc_id END, updated_at = ? "
                    "WHERE spelling = ?",
                    (error_type or "", now, voc_id or "", now, spelling),
                )


def insert_session(mode: str, total: int, correct: int, wrong: int, duration_ms: int,
                   advanced: int, advanced_count: int, detail: dict) -> int:
    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO sessions(ts, mode, total, correct, wrong, duration_ms, advanced_count, advanced, detail) "
            "VALUES(?,?,?,?,?,?,?,?,?)",
            (time.time(), mode, int(total), int(correct), int(wrong), int(duration_ms or 0),
             int(advanced_count or 0), int(advanced or 0), json.dumps(detail, ensure_ascii=False)[:20000]),
        )
        return int(cur.lastrowid)


def log_write(action: str, payload, ok: bool, message: str) -> None:
    with get_db() as conn:
        conn.execute(
            "INSERT INTO write_log(ts, action, payload, ok, message) VALUES(?,?,?,?,?)",
            (time.time(), action, json.dumps(payload, ensure_ascii=False)[:2000], 1 if ok else 0, message[:500]),
        )


# ---------------- skip write (免默写) ----------------
def skip_write_map() -> dict:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT spelling, voc_id, added_at FROM skip_write ORDER BY added_at DESC"
        ).fetchall()
    return {r["spelling"]: dict(r) for r in rows}


def skip_write_set() -> set:
    with get_db() as conn:
        rows = conn.execute("SELECT spelling FROM skip_write").fetchall()
    return {r["spelling"] for r in rows}


def skip_write_add(spelling: str, voc_id: str = "") -> None:
    spelling = (spelling or "").strip().lower()
    if not spelling:
        return
    with get_db() as conn:
        conn.execute(
            "INSERT INTO skip_write(spelling, voc_id, added_at) VALUES(?,?,?) "
            "ON CONFLICT(spelling) DO NOTHING",
            (spelling, voc_id or "", time.time()),
        )


def skip_write_remove(spelling: str) -> bool:
    spelling = (spelling or "").strip().lower()
    if not spelling:
        return False
    with get_db() as conn:
        cur = conn.execute("DELETE FROM skip_write WHERE spelling = ?", (spelling,))
    return cur.rowcount > 0


# ---------------- stats ----------------
def stats_summary() -> dict:
    now = time.time()
    day_start = now - (now % 86400) - 8 * 3600  # 仅用于趋势粗分桶，前端按本地时间展示
    with get_db() as conn:
        totals = conn.execute(
            "SELECT COUNT(*) AS n, COALESCE(SUM(correct),0) AS ok FROM drills"
        ).fetchone()
        err_rows = conn.execute(
            "SELECT spelling, voc_id, wrong_count, correct_streak, last_error_type, last_wrong_at "
            "FROM error_book ORDER BY wrong_count DESC, last_wrong_at DESC"
        ).fetchall()
        err_types = conn.execute(
            "SELECT COALESCE(NULLIF(error_type,''),'未分类') AS t, COUNT(*) AS n FROM drills WHERE correct = 0 GROUP BY t"
        ).fetchall()
        sessions = conn.execute(
            "SELECT id, ts, mode, total, correct, wrong, duration_ms, advanced_count, advanced "
            "FROM sessions ORDER BY id DESC LIMIT 12"
        ).fetchall()
        days = conn.execute(
            "SELECT CAST((ts + 28800) / 86400 AS INTEGER) AS d, COUNT(*) AS n, COALESCE(SUM(correct),0) AS ok "
            "FROM drills GROUP BY d ORDER BY d DESC LIMIT 14"
        ).fetchall()
    errs = [dict(r) for r in err_rows]
    n = int(totals["n"] or 0)
    ok = int(totals["ok"] or 0)
    return {
        "drills": n,
        "correct": ok,
        "accuracy": round(100.0 * ok / n, 1) if n else 0.0,
        "error_words": len(errs),
        "mastered_words": sum(1 for e in errs if e["correct_streak"] >= 3),
        "error_types": [{"type": r["t"], "count": r["n"]} for r in err_types],
        "sessions": [dict(r) for r in sessions],
        "daily": [dict(r) for r in days],
        "error_book": errs[:60],
    }
