# CipherMind — 10-Questions Personality Guessing Game

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/thanirika9-a11y/ciphermind)

A sleek, responsive **10-Questions Real Personality Guessing** web app powered by **Python (FastAPI + Uvicorn)**.

The Python server secretly selects a real-world famous personality from a verified dataset (`dataset.json`) and replies strictly **YES** or **NO** to up to 10 questions (supports **English & Tanglish**!). Because the secret stays server-side, players can't peek in DevTools.

## Live Demo

- **Live Web App (GitHub Pages):** https://thanirika9-a11y.github.io/ciphermind/
- **Full Python FastAPI Backend:** Click the **Deploy to Render** button above (uses `render.yaml`, free tier).

## Features

- **70 Verified Personalities** (31 Indian & Tamil icons + 39 Global legends) with Google & Wikipedia reference links
- **44 Preset Smart Questions** dynamically ranked by information gain (binary split balance)
- **Custom English & Tanglish Questions** — e.g. `"Is this person alive?"`, `"Born after 1980?"`, `"Cricketer?"`, `"uyiroda irukangala?"`, `"ponna?"`
- **Strict Yes/No Guardrails** — either/or (`"male or female?"`) and unverified questions never waste a turn
- **Fuzzy Guess Matching & Autocomplete** (`difflib.SequenceMatcher` + aliases like `APJ`, `SRK`, `CR7`, `Thala`, `Thalapathy`)
- **Dataset Explorer + CSV Exports** (`dataset.csv`, `questions.csv`)
- **Dark / Light Glassmorphic UI**, Web Audio feedback, confetti burst, live Wikipedia portraits, and `localStorage` stats

## Project Structure

- `app.py` — FastAPI backend server & REST API (`/api/meta`, `/api/dataset`, `/api/dataset/csv`, `/api/questions/csv`, `/api/game/*`)
- `engine.py` — Pure Python Yes/No deduction engine
- `dataset.json` — 70 personalities + 44 preset questions + factual traits
- `dataset.csv` / `questions.csv` — Excel & Google Sheets-friendly CSV exports
- `static/` — Responsive frontend UI (`index.html`, `styles.css`, `app.js`)
- `render.yaml` / `Procfile` / `requirements.txt` — Deployment configuration

## Run Locally (Python)

```bash
pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:8055** in your browser.
