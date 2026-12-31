"""
CipherMind — FastAPI Backend Server
Serves the responsive Yes/No personality guessing UI and keeps the secret
persona strictly server-side while evaluating English & Tanglish clues.

Run:
    python app.py
or:
    uvicorn app:app --reload
"""

from __future__ import annotations

import random
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import engine

BASE_DIR = Path(__file__).parent
STATIC_DIR = BASE_DIR / "static"

app = FastAPI(title="CipherMind API", version="2.0.0")


@dataclass
class GameSession:
    session_id: str
    pool_type: str
    question_limit: int
    show_hints: bool
    active_pool: list[dict[str, Any]]
    remaining_pool: list[dict[str, Any]]
    secret: dict[str, Any]
    asked_log: list[dict[str, Any]] = field(default_factory=list)
    asked_rule_ids: set[str] = field(default_factory=set)
    wrong_guesses: list[str] = field(default_factory=list)
    game_over: bool = False
    won: bool = False


SESSIONS: dict[str, GameSession] = {}
LAST_SECRET_BY_POOL: dict[str, str] = {}
MAX_SESSIONS = 500


def _get_session(session_id: str) -> GameSession:
    session = SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Game session not found or expired.")
    return session


def _public_reveal(person: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": person["id"],
        "name": person["name"],
        "summary": person["summary"],
        "bornYear": person["bornYear"],
        "diedYear": person["diedYear"],
        "alive": person["alive"],
        "era": person["era"],
        "gender": person["gender"],
        "nationality": person["nationality"],
        "region": person["region"],
        "field": person["field"],
        "awards": person["awards"],
        "initials": person["initials"],
        "accent": person["accent"],
        "wikiTitle": person["wikiTitle"],
        "wikiUrl": person["wikiUrl"],
        "googleUrl": person["googleUrl"],
    }


def _session_snapshot(session: GameSession, category: str = "Smart") -> dict[str, Any]:
    used = len(session.asked_log)
    yes_count = sum(1 for item in session.asked_log if item["answer"])
    no_count = used - yes_count
    limit = 10 if category == "Smart" else 14
    return {
        "sessionId": session.session_id,
        "poolType": session.pool_type,
        "poolLabel": engine.pool_label(session.pool_type),
        "questionLimit": session.question_limit,
        "showHints": session.show_hints,
        "questionsUsed": used,
        "questionsLeft": max(0, session.question_limit - used),
        "yesCount": yes_count,
        "noCount": no_count,
        "poolTotal": len(session.active_pool),
        "candidatesLeft": len(session.remaining_pool),
        "askedLog": session.asked_log,
        "wrongGuesses": session.wrong_guesses,
        "gameOver": session.game_over,
        "won": session.won,
        "smartQuestions": engine.rank_smart_questions(
            session.remaining_pool,
            session.asked_rule_ids,
            category=category,
            limit=limit,
        ),
    }


# ---------- Pydantic Request Models ----------

class NewGameRequest(BaseModel):
    poolType: str = "all"
    questionLimit: int = 10
    showHints: bool = True


class AskRequest(BaseModel):
    sessionId: str
    questionId: str | None = None
    text: str | None = None
    category: str = "Smart"


class GuessRequest(BaseModel):
    sessionId: str
    guess: str


class AutocompleteRequest(BaseModel):
    sessionId: str
    query: str


class SessionOnlyRequest(BaseModel):
    sessionId: str


# ---------- REST API Endpoints ----------

@app.get("/api/meta")
def get_meta() -> dict[str, Any]:
    return {
        "meta": engine.DATASET_META,
        "counts": {
            "all": len(engine.get_pool("all")),
            "indian": len(engine.get_pool("indian")),
            "global": len(engine.get_pool("global")),
        },
        "totalQuestions": len(engine.QUESTION_BANK),
    }


@app.get("/api/dataset")
def get_dataset(
    search: str = Query(default="", max_length=120),
    filter: str = Query(default="all"),
) -> dict[str, Any]:
    items = engine.filter_dataset(search=search, filter_by=filter)
    return {
        "meta": engine.DATASET_META,
        "total": len(engine.PEOPLE_DATASET),
        "count": len(items),
        "items": items,
    }


@app.get("/api/dataset/csv")
def download_dataset_csv() -> FileResponse:
    csv_path = BASE_DIR / "dataset.csv"
    if not csv_path.exists():
        raise HTTPException(status_code=404, detail="dataset.csv not found.")
    return FileResponse(csv_path, media_type="text/csv; charset=utf-8", filename="ciphermind_dataset.csv")


@app.get("/api/questions/csv")
def download_questions_csv() -> FileResponse:
    csv_path = BASE_DIR / "questions.csv"
    if not csv_path.exists():
        raise HTTPException(status_code=404, detail="questions.csv not found.")
    return FileResponse(csv_path, media_type="text/csv; charset=utf-8", filename="ciphermind_questions.csv")


@app.post("/api/game/new")
def new_game(req: NewGameRequest) -> dict[str, Any]:
    pool_type = req.poolType if req.poolType in ("all", "indian", "global") else "all"
    q_limit = req.questionLimit if req.questionLimit in (7, 10, 15) else 10
    active_pool = engine.get_pool(pool_type)

    # Avoid repeating the immediately previous person for the same pool
    prev_id = LAST_SECRET_BY_POOL.get(pool_type)
    choices = [p for p in active_pool if p["id"] != prev_id] or active_pool
    secret = random.choice(choices)
    LAST_SECRET_BY_POOL[pool_type] = secret["id"]

    # Prune oldest sessions if memory grows large
    if len(SESSIONS) >= MAX_SESSIONS:
        oldest_key = next(iter(SESSIONS))
        SESSIONS.pop(oldest_key, None)

    sid = uuid.uuid4().hex
    session = GameSession(
        session_id=sid,
        pool_type=pool_type,
        question_limit=q_limit,
        show_hints=req.showHints,
        active_pool=active_pool,
        remaining_pool=list(active_pool),
        secret=secret,
    )
    SESSIONS[sid] = session
    return _session_snapshot(session, category="Smart")


@app.get("/api/game/questions")
def get_questions(sessionId: str, category: str = "Smart") -> dict[str, Any]:
    session = _get_session(sessionId)
    limit = 10 if category == "Smart" else 14
    return {
        "smartQuestions": engine.rank_smart_questions(
            session.remaining_pool,
            session.asked_rule_ids,
            category=category,
            limit=limit,
        )
    }


@app.post("/api/game/ask")
def ask_question(req: AskRequest) -> dict[str, Any]:
    session = _get_session(req.sessionId)
    if session.game_over:
        raise HTTPException(status_code=400, detail="This round is already over.")
    if len(session.asked_log) >= session.question_limit:
        return {
            "ok": False,
            "reason": "You've used all your questions! Make your final guess below.",
            "suggestions": [],
            "state": _session_snapshot(session, category=req.category),
        }

    if req.questionId:
        if req.questionId in session.asked_rule_ids:
            return {
                "ok": False,
                "reason": "You already asked that question!",
                "suggestions": [],
                "state": _session_snapshot(session, category=req.category),
            }
        result = engine.evaluate_preset(session.secret, req.questionId)
        if not result:
            raise HTTPException(status_code=400, detail="Unknown preset question ID.")
    else:
        result = engine.evaluate_free_text(session.secret, req.text or "")

    if not result["ok"]:
        return {
            "ok": False,
            "reason": result["reason"],
            "suggestions": [
                s for s in result.get("suggestions", [])
                if s["id"] not in session.asked_rule_ids
            ][:4],
            "state": _session_snapshot(session, category=req.category),
        }

    entry = {
        "index": len(session.asked_log) + 1,
        "text": result["displayText"],
        "label": result["label"],
        "answer": bool(result["answer"]),
        "ruleId": result["ruleId"],
    }
    session.asked_log.append(entry)
    if result["ruleId"]:
        session.asked_rule_ids.add(result["ruleId"])

    test_fn = result["test"]
    session.remaining_pool = [
        p for p in session.remaining_pool
        if bool(test_fn(p)) == entry["answer"]
    ]

    return {
        "ok": True,
        "entry": entry,
        "answerText": "YES" if entry["answer"] else "NO",
        "state": _session_snapshot(session, category=req.category),
    }


@app.post("/api/game/autocomplete")
def autocomplete(req: AutocompleteRequest) -> dict[str, Any]:
    session = _get_session(req.sessionId)
    if session.game_over:
        return {"suggestions": []}
    return {"suggestions": engine.get_guess_suggestions(req.query, session.active_pool, limit=6)}


@app.post("/api/game/guess")
def submit_guess(req: GuessRequest) -> dict[str, Any]:
    session = _get_session(req.sessionId)
    raw_guess = req.guess.strip()
    if not raw_guess or session.game_over:
        raise HTTPException(status_code=400, detail="Invalid guess or game already finished.")

    if engine.is_guess_correct(session.secret, raw_guess):
        session.game_over = True
        session.won = True
        return {
            "correct": True,
            "gameOver": True,
            "won": True,
            "subtitle": f"You guessed it in {len(session.asked_log)} of {session.question_limit} questions!",
            "reveal": _public_reveal(session.secret),
            "state": _session_snapshot(session),
        }

    session.wrong_guesses.append(raw_guess)
    out_of_qs = len(session.asked_log) >= session.question_limit
    if out_of_qs and len(session.wrong_guesses) >= 2:
        session.game_over = True
        session.won = False
        return {
            "correct": False,
            "gameOver": True,
            "won": False,
            "subtitle": f'So close! "{raw_guess}" was not the right match.',
            "reveal": _public_reveal(session.secret),
            "state": _session_snapshot(session),
        }

    feedback = (
        f"Not {raw_guess} — you get 1 more final guess!"
        if out_of_qs
        else f"Nope, not {raw_guess}. Keep asking clues!"
    )
    return {
        "correct": False,
        "gameOver": False,
        "won": False,
        "feedback": feedback,
        "state": _session_snapshot(session),
    }


@app.post("/api/game/reveal")
def reveal_answer(req: SessionOnlyRequest) -> dict[str, Any]:
    session = _get_session(req.sessionId)
    session.game_over = True
    session.won = False
    return {
        "gameOver": True,
        "won": False,
        "subtitle": f"You revealed the answer after {len(session.asked_log)} questions.",
        "reveal": _public_reveal(session.secret),
        "state": _session_snapshot(session),
    }


@app.get("/api/game/portrait/{session_id}")
def get_portrait(session_id: str) -> dict[str, Any]:
    """Only returns portrait after the round has ended so secrets never leak."""
    session = _get_session(session_id)
    if not session.game_over:
        raise HTTPException(status_code=403, detail="Portrait locked until reveal.")
    img_url = engine.fetch_wiki_thumbnail(session.secret["wikiTitle"])
    return {"imageUrl": img_url}


# ---------- Static Frontend ----------

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/")
def serve_home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


if __name__ == "__main__":
    import os
    import uvicorn
    port = int(os.environ.get("PORT", "8055"))
    uvicorn.run("app:app", host="127.0.0.1", port=port, reload=True)
