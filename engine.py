"""
CipherMind — Pure Python Yes/No Deduction Engine
Evaluates preset and free-text questions (English + Tanglish) strictly as
YES or NO against the curated real-world personalities dataset.
"""

from __future__ import annotations

import json
import re
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Callable

try:
    import requests
except ImportError:
    requests = None  # Graceful fallback if requests is unavailable

CURRENT_YEAR = 2026
DATASET_PATH = Path(__file__).parent / "dataset.json"

with DATASET_PATH.open("r", encoding="utf-8") as f:
    _RAW_DATA = json.load(f)

DATASET_META: dict[str, Any] = _RAW_DATA["meta"]
PEOPLE_DATASET: list[dict[str, Any]] = _RAW_DATA["people"]
QUESTION_BANK: list[dict[str, str]] = _RAW_DATA["questions"]
PEOPLE_BY_ID: dict[str, dict[str, Any]] = {p["id"]: p for p in PEOPLE_DATASET}

# Map preset question ID -> fact evaluator function
PRESET_EVALUATORS: dict[str, Callable[[dict[str, Any]], bool]] = {
    "alive": lambda p: bool(p["facts"]["alive"]),
    "male": lambda p: bool(p["facts"]["male"]),
    "female": lambda p: bool(p["facts"]["female"]),
    "married": lambda p: bool(p["facts"]["married"]),
    "older60": lambda p: bool(p["facts"]["olderThan60"]),
    "younger40": lambda p: bool(p["facts"]["youngerThan40"]),
    "indian": lambda p: bool(p["facts"]["indian"]),
    "southIndian": lambda p: bool(p["facts"]["southIndian"]),
    "tamil": lambda p: bool(p["facts"]["tamil"]),
    "american": lambda p: bool(p["facts"]["american"]),
    "european": lambda p: bool(p["facts"]["european"]),
    "asian": lambda p: bool(p["facts"]["asian"]),
    "british": lambda p: bool(p["facts"]["british"]),
    "bornAfter1970": lambda p: bool(p["facts"]["bornAfter1970"]),
    "bornAfter1950": lambda p: bool(p["facts"]["bornAfter1950"]),
    "bornAfter1980": lambda p: bool(p["facts"]["bornAfter1980"]),
    "bornBefore1900": lambda p: bool(p["facts"]["bornBefore1900"]),
    "livedPast70": lambda p: bool(p["facts"]["livedPast70"]),
    "entertainment": lambda p: bool(p["facts"]["entertainment"]),
    "actor": lambda p: bool(p["facts"]["actor"]),
    "musician": lambda p: bool(p["facts"]["musician"]),
    "athlete": lambda p: bool(p["facts"]["athlete"]),
    "cricketer": lambda p: bool(p["facts"]["cricketer"]),
    "footballer": lambda p: bool(p["facts"]["footballer"]),
    "scientist": lambda p: bool(p["facts"]["scientist"]),
    "tech": lambda p: bool(p["facts"]["tech"]),
    "business": lambda p: bool(p["facts"]["business"]),
    "leader": lambda p: bool(p["facts"]["leader"]),
    "author": lambda p: bool(p["facts"]["author"]),
    "activist": lambda p: bool(p["facts"]["activist"]),
    "hollywood": lambda p: bool(p["facts"]["hollywood"]),
    "bollywood": lambda p: bool(p["facts"]["bollywood"]),
    "kollywood": lambda p: bool(p["facts"]["kollywood"]),
    "space": lambda p: bool(p["facts"]["space"]),
    "nobel": lambda p: bool(p["facts"]["nobelWinner"]),
    "oscar": lambda p: bool(p["facts"]["oscarWinner"]),
    "grammy": lambda p: bool(p["facts"]["grammyWinner"]),
    "bharatRatna": lambda p: bool(p["facts"]["bharatRatna"]),
    "padma": lambda p: bool(p["facts"]["padmaAward"]),
    "olympian": lambda p: bool(p["facts"]["olympicMedalist"]),
    "worldCup": lambda p: bool(p["facts"]["worldCupWinner"]),
    "billionaire": lambda p: bool(p["facts"]["billionaire"]),
    "presidentOrPM": lambda p: bool(p["facts"]["presidentOrPM"]),
    "hasBiopic": lambda p: bool(p["facts"]["hasBiopic"]),
}

QUESTIONS_BY_ID: dict[str, dict[str, str]] = {q["id"]: q for q in QUESTION_BANK}

STOPWORDS = {
    "this", "that", "person", "they", "them", "their", "have", "does", "did",
    "was", "were", "are", "from", "with", "about", "famous", "known", "ever",
    "real", "character", "guess", "some", "very", "much", "like", "your",
    "name", "play", "work", "been", "also", "who", "what", "when", "where",
    "the", "for", "and", "has", "won", "win", "born", "make", "made",
}


def normalize(text: str) -> str:
    """Lowercase, strip accents and punctuation for consistent matching."""
    text = unicodedata.normalize("NFD", (text or "").lower())
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = re.sub(r"[^\w\s'-]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def get_pool(pool_type: str = "all") -> list[dict[str, Any]]:
    if pool_type == "indian":
        return [p for p in PEOPLE_DATASET if p["isIndian"]]
    if pool_type == "global":
        return [p for p in PEOPLE_DATASET if not p["isIndian"]]
    return list(PEOPLE_DATASET)


def pool_label(pool_type: str) -> str:
    return {
        "indian": "INDIAN & TAMIL",
        "global": "GLOBAL LEGENDS",
    }.get(pool_type, "ALL ICONS")


def detect_non_yes_no(raw: str) -> dict[str, Any]:
    """Detect either/or or WH-questions so we guide the user without wasting a turn."""
    q = normalize(raw)
    if not q:
        return {"blocked": True, "reason": "Type a Yes/No question first, or pick one below.", "suggestions": ["alive", "male", "indian"]}

    if re.search(r"\b(male|man|boy|guy)\s+or\s+(female|woman|girl|lady)\b|\b(female|woman|girl)\s+or\s+(male|man|boy)\b|\bponna\s+paiyana\b|\bpaiyana\s+ponna\b", q):
        return {
            "blocked": True,
            "reason": "I can only reply YES or NO! Try asking one side at a time.",
            "suggestions": ["male", "female"],
        }

    if re.search(r"\b(alive|living)\s+or\s+(dead|deceased|passed)\b|\b(dead|deceased)\s+or\s+(alive|living)\b|\buyiroda\s+illa\b", q):
        return {
            "blocked": True,
            "reason": "I can only answer YES or NO! Rephrase it like this:",
            "suggestions": ["alive"],
        }

    if re.search(r"\b(indian|india)\s+or\s+|\b\w+\s+or\s+(indian|american|british|foreign)\b", q):
        return {
            "blocked": True,
            "reason": "Try asking a single Yes/No question about origin:",
            "suggestions": ["indian", "american", "european"],
        }

    first_word = q.split(" ")[0]
    if re.match(r"^(what|who|where|when|why|how many|how old|which)\b", q) and first_word not in {"is", "are", "was", "were", "did", "does", "do", "has", "have"}:
        return {
            "blocked": True,
            "reason": "I can only reply YES or NO — ask a true/false question instead!",
            "suggestions": ["alive", "male", "indian", "entertainment"],
        }

    return {"blocked": False}


def _try_parse_dynamic_question(q: str) -> dict[str, Any] | None:
    """Parse dynamic year, decade, and age comparison questions."""
    m = re.search(r"(?:born|birth|porandh\w*)\s+(?:after|later than|since|above|>)\s*(\d{4})", q)
    if m:
        y = int(m.group(1))
        return {"rule_id": f"born_after_{y}", "label": f"Born after {y}?", "test": lambda p, y=y: p["bornYear"] > y}

    m = re.search(r"(?:born|birth|porandh\w*)\s+(?:before|earlier than|prior to|under|<)\s*(\d{4})", q)
    if m:
        y = int(m.group(1))
        return {"rule_id": f"born_before_{y}", "label": f"Born before {y}?", "test": lambda p, y=y: p["bornYear"] < y}

    m = re.search(r"(?:born in|from)\s+(?:the\s+)?(1[4-9]\d0|20\d0)s?\b", q)
    if m:
        d = int(m.group(1))
        return {"rule_id": f"born_decade_{d}", "label": f"Born in {d}s?", "test": lambda p, d=d: d <= p["bornYear"] <= d + 9}

    m = re.search(r"\b(80s|90s|70s|60s|50s|40s)\b", q)
    if m:
        d = 1900 + int(m.group(1)[:2])
        return {"rule_id": f"born_decade_{d}", "label": f"Born in {d}s?", "test": lambda p, d=d: d <= p["bornYear"] <= d + 9}

    m = re.search(r"(?:died|passed away)\s+(?:after|since)\s*(\d{4})", q)
    if m:
        y = int(m.group(1))
        return {"rule_id": f"died_after_{y}", "label": f"Died after {y}?", "test": lambda p, y=y: (not p["alive"]) and p["diedYear"] > y}

    m = re.search(r"(?:died|passed away)\s+(?:before)\s*(\d{4})", q)
    if m:
        y = int(m.group(1))
        return {"rule_id": f"died_before_{y}", "label": f"Died before {y}?", "test": lambda p, y=y: (not p["alive"]) and p["diedYear"] < y}

    m = re.search(r"(?:older than|above|over|age\s*>\s*)(\d{2})\b", q)
    if m and re.search(r"age|old|vayasu|older|over|above", q):
        age = int(m.group(1))
        return {"rule_id": f"older_than_{age}", "label": f"Over age {age}?", "test": lambda p, age=age: p["ageOrLifespan"] > age}

    m = re.search(r"(?:younger than|under|below|less than)\s*(\d{2})\b", q)
    if m:
        age = int(m.group(1))
        return {"rule_id": f"younger_than_{age}", "label": f"Under age {age}?", "test": lambda p, age=age: p["alive"] and (CURRENT_YEAR - p["bornYear"]) < age}

    return None


# Ordered semantic rules (English + Tanglish). Bare pronouns (he/she) intentionally excluded
# so queries like "does he like pizza?" aren't misclassified as gender questions.
RULES: list[tuple[str, str, re.Pattern[str], Callable[[dict[str, Any]], bool]]] = [
    ("dead", "Deceased?", re.compile(r"\b(dead|deceased|passed away|no more|died|not alive|irandh\w*|setthu|death)\b"), lambda p: not p["facts"]["alive"]),
    ("alive", "Alive?", re.compile(r"\b(alive|living|still alive|uyiroda|uyir|active today|lives today)\b"), lambda p: bool(p["facts"]["alive"])),
    ("female", "Female?", re.compile(r"\b(female|woman|women|girl|lady|actress|ponnu|ponna|pengal|mahila)\b"), lambda p: bool(p["facts"]["female"])),
    ("male", "Male?", re.compile(r"\b(male|man|men|boy|guy|gentleman|paiyan|paiyana|aan|aangal)\b"), lambda p: bool(p["facts"]["male"])),

    ("tamil", "Tamil connection?", re.compile(r"\b(tamil|tamilan|tamil nadu|chennai|madras|kollywood|madurai|rameswaram|coimbatore|trichy)\b"), lambda p: bool(p["facts"]["tamil"])),
    ("southIndian", "South Indian?", re.compile(r"\b(south india|south indian|karnataka|bengaluru|hyderabad|telugu|malayalam|kerala|kannada)\b"), lambda p: bool(p["facts"]["southIndian"])),
    ("indian", "Indian?", re.compile(r"\b(indian|india|bharat|desi|mumbai|delhi|kolkata|bollywood)\b"), lambda p: bool(p["facts"]["indian"])),
    ("american", "American?", re.compile(r"\b(american|usa|united states|hollywood|california|new york|chicago|texas|us citizen)\b"), lambda p: bool(p["facts"]["american"])),
    ("british", "British?", re.compile(r"\b(british|uk|united kingdom|england|english|london|cambridge|oxford|scotland)\b"), lambda p: bool(p["facts"]["british"])),
    ("european", "European?", re.compile(r"\b(european|europe|germany|german|france|french|italy|italian|switzerland|swiss|portugal|portuguese|serbia|serbian|poland|polish)\b"), lambda p: bool(p["facts"]["european"])),
    ("asian", "Asian?", re.compile(r"\b(asian|asia|china|chinese|hong kong|pakistan|pakistani|japan|japanese|korea|korean)\b"), lambda p: bool(p["facts"]["asian"])),
    ("african", "African?", re.compile(r"\b(african|africa|south africa|kenya|nigeria|egypt)\b"), lambda p: bool(p["facts"]["african"])),
    ("southAmerican", "South American?", re.compile(r"\b(south america|argentina|argentine|brazil|brazilian|latin america)\b"), lambda p: bool(p["facts"]["southAmerican"])),

    ("cricketer", "Cricketer?", re.compile(r"\b(cricket|cricketer|ipl|batsman|batter|bowler|wicket|csk|rcb|test match|odi)\b"), lambda p: bool(p["facts"]["cricketer"])),
    ("footballer", "Footballer?", re.compile(r"\b(football|footballer|soccer|fifa|ballon|goal|barcelona|real madrid|striker)\b"), lambda p: bool(p["facts"]["footballer"])),
    ("tennisPlayer", "Tennis player?", re.compile(r"\b(tennis|wimbledon|grand slam|racket|federer|djokovic|serena)\b"), lambda p: bool(p["facts"]["tennisPlayer"])),
    ("chessPlayer", "Chess player?", re.compile(r"\b(chess|grandmaster|checkmate|board game)\b"), lambda p: bool(p["facts"]["chessPlayer"])),
    ("badminton", "Badminton player?", re.compile(r"\b(badminton|shuttle)\b"), lambda p: "badminton" in [d.lower() for d in p["domains"]]),
    ("boxer", "Boxer?", re.compile(r"\b(boxer|boxing|heavyweight|punch)\b"), lambda p: "boxing" in [d.lower() for d in p["domains"]]),
    ("martialArts", "Martial artist?", re.compile(r"\b(martial art|kung fu|karate|stunt|fighter)\b"), lambda p: any(re.search(r"kung fu|martial arts|boxer", t) for t in p["tags"])),
    ("captain", "Team captain?", re.compile(r"\b(captain|skipper|led the team)\b"), lambda p: bool(p["facts"]["captain"])),
    ("athlete", "Sportsperson?", re.compile(r"\b(sport|sports|athlete|player|olympic|medal|runner|sprinter|javelin|vilayatu|athl\w*)\b"), lambda p: bool(p["facts"]["athlete"])),

    ("nobel", "Nobel laureate?", re.compile(r"\b(nobel|nobel prize|nobel peace|laureate)\b"), lambda p: bool(p["facts"]["nobelWinner"])),
    ("oscar", "Oscar winner?", re.compile(r"\b(oscar|academy award)\b"), lambda p: bool(p["facts"]["oscarWinner"])),
    ("grammy", "Grammy winner?", re.compile(r"\b(grammy|grammys)\b"), lambda p: bool(p["facts"]["grammyWinner"])),
    ("bharatRatna", "Bharat Ratna?", re.compile(r"\b(bharat ratna)\b"), lambda p: bool(p["facts"]["bharatRatna"])),
    ("padma", "Padma Awardee?", re.compile(r"\b(padma|padma shri|padma bhushan|padma vibhushan)\b"), lambda p: bool(p["facts"]["padmaAward"])),
    ("worldCup", "World Cup winner?", re.compile(r"\b(world cup)\b"), lambda p: bool(p["facts"]["worldCupWinner"])),
    ("olympian", "Olympic medalist?", re.compile(r"\b(olympic|olympics|olympian)\b"), lambda p: bool(p["facts"]["olympicMedalist"])),
    ("ballonDor", "Ballon d'Or winner?", re.compile(r"\b(ballon)\b"), lambda p: bool(p["facts"]["ballonDor"])),
    ("royal", "Royal / Knighted?", re.compile(r"\b(royal|monarch|crown|knight|palace|queen)\b"), lambda p: bool(p["facts"]["knightOrRoyal"])),

    ("kollywood", "Kollywood?", re.compile(r"\b(kollywood|tamil movie|tamil film|tamil cinema)\b"), lambda p: bool(p["facts"]["kollywood"])),
    ("bollywood", "Bollywood?", re.compile(r"\b(bollywood|hindi movie|hindi film|hindi cinema)\b"), lambda p: bool(p["facts"]["bollywood"])),
    ("hollywood", "Hollywood?", re.compile(r"\b(hollywood|american movie|english movie)\b"), lambda p: bool(p["facts"]["hollywood"])),
    ("composer", "Music composer?", re.compile(r"\b(composer|music director|soundtrack|score|bgm|piano|keyboard|symphony)\b"), lambda p: bool(p["facts"]["composer"])),
    ("singer", "Singer?", re.compile(r"\b(singer|sing|song|songs|vocal|playback|paattu|padakar|melody|pop star|rock star)\b"), lambda p: bool(p["facts"]["singer"])),
    ("musician", "Musician?", re.compile(r"\b(music|musician|band|concert|guitar|isaignani|album|tour)\b"), lambda p: bool(p["facts"]["musician"])),
    ("filmmaker", "Film director?", re.compile(r"\b(director|filmmaker|directed|producer)\b"), lambda p: bool(p["facts"]["filmmaker"])),
    ("actor", "Actor?", re.compile(r"\b(actor|acting|hero|heroine|superstar|cinema|film|movie|movies|nadigar|padam|theatre)\b"), lambda p: bool(p["facts"]["actor"])),
    ("entertainment", "Entertainment?", re.compile(r"\b(entertainment|celebrity|showbiz|media|talk show|tv|television)\b"), lambda p: bool(p["facts"]["entertainment"])),

    ("space", "Space / Rockets?", re.compile(r"\b(space|rocket|astronaut|nasa|isro|mars|moon|missile|aerospace)\b"), lambda p: bool(p["facts"]["space"])),
    ("physics", "Physicist?", re.compile(r"\b(physics|physicist|relativity|gravity|quantum|light|black hole|electricity)\b"), lambda p: bool(p["facts"]["physics"])),
    ("math", "Mathematician?", re.compile(r"\b(math|maths|mathematician|mathematics|calculus|theorem|numbers)\b"), lambda p: bool(p["facts"]["math"])),
    ("inventor", "Inventor?", re.compile(r"\b(inventor|invented|invention|patent)\b"), lambda p: bool(p["facts"]["inventor"])),
    ("scientist", "Scientist?", re.compile(r"\b(scientist|science|chemist|chemistry|research|lab|genius|engineer|engineering)\b"), lambda p: bool(p["facts"]["scientist"])),

    ("billionaire", "Billionaire?", re.compile(r"\b(billionaire|richest|super rich|billion)\b"), lambda p: bool(p["facts"]["billionaire"])),
    ("founderOrCEO", "Founder / CEO?", re.compile(r"\b(ceo|founder|co-founder|cofounder|started a company|chairman|owns a company)\b"), lambda p: bool(p["facts"]["founderOrCEO"])),
    ("tech", "Tech industry?", re.compile(r"\b(tech|technology|software|computer|app|apple|google|microsoft|facebook|meta|amazon|ai|internet|social media|phone|iphone)\b"), lambda p: bool(p["facts"]["tech"])),
    ("business", "Business leader?", re.compile(r"\b(business|entrepreneur|industrialist|company|corporate|brand|tycoon|tata|infosys)\b"), lambda p: bool(p["facts"]["business"])),

    ("presidentOrPM", "President / PM?", re.compile(r"\b(president|prime minister|\bpm\b|head of state|white house)\b"), lambda p: bool(p["facts"]["presidentOrPM"])),
    ("leader", "Politician / Leader?", re.compile(r"\b(politician|politics|political|minister|mp|freedom fighter|independence|revolution|leader|arasil|arasiyal)\b"), lambda p: bool(p["facts"]["leader"])),
    ("activist", "Activist / Humanitarian?", re.compile(r"\b(activist|activism|humanitarian|charity|rights|peace|philanthropist|ngo|education|nonviolence|saint|nun)\b"), lambda p: bool(p["facts"]["activist"])),
    ("author", "Author / Poet?", re.compile(r"\b(author|writer|book|books|novel|poet|poetry|playwright|literature|wrote|play)\b"), lambda p: bool(p["facts"]["author"])),
    ("artist", "Painter / Visual artist?", re.compile(r"\b(painter|painting|mona lisa|renaissance|art|artist)\b"), lambda p: bool(p["facts"]["artist"])),

    ("married", "Married?", re.compile(r"\b(married|marriage|wife|husband|spouse|wedding|kalyanam)\b"), lambda p: bool(p["facts"]["married"])),
    ("hasChildren", "Has children?", re.compile(r"\b(children|kids|child|son|daughter|parent|kuzhandhai)\b"), lambda p: bool(p["facts"]["hasChildren"])),
    ("hasBiopic", "Has a biopic?", re.compile(r"\b(biopic|movie about|film about)\b"), lambda p: bool(p["facts"]["hasBiopic"])),
    ("livedInUSA", "Lived in the USA?", re.compile(r"\b(lived in (the )?us|lived in america|moved to (the )?us|works in america)\b"), lambda p: bool(p["facts"]["livedInUSA"])),
    ("childProdigy", "Famous from youth?", re.compile(r"\b(child prodigy|young age|teenager|kid star|started young|childhood)\b"), lambda p: bool(p["facts"]["famousForChildhoodTalent"])),
    ("died21st", "Died in 21st century?", re.compile(r"\b(died in 21st|died after 2000|died recently)\b"), lambda p: bool(p["facts"]["diedIn21stCentury"])),
    ("born20th", "Born in 20th century?", re.compile(r"\b(20th century|1900s)\b"), lambda p: bool(p["facts"]["bornIn20thCentury"])),
    ("bornBefore1900", "Born before 1900?", re.compile(r"\b(19th century|1800s|1700s|1600s|1500s|historical|ancient|olden)\b"), lambda p: bool(p["facts"]["bornBefore1900"])),
    ("multipleLanguages", "Multilingual?", re.compile(r"\b(multiple languages|multilingual|many languages|bilingual|polyglot)\b"), lambda p: bool(p["facts"]["multipleLanguages"])),
    ("glasses", "Famous for glasses?", re.compile(r"\b(glasses|spectacles|eyewear)\b"), lambda p: "glasses" in p["tags"]),
    ("beard", "Famous for beard/mustache?", re.compile(r"\b(beard|mustache|moustache)\b"), lambda p: "beard" in p["tags"] or "mustache" in p["tags"]),
    ("turban", "Wears a turban?", re.compile(r"\b(turban|sikh|pagdi)\b"), lambda p: "turban" in p["tags"]),
]


def evaluate_preset(person: dict[str, Any], question_id: str) -> dict[str, Any] | None:
    q_obj = QUESTIONS_BY_ID.get(question_id)
    fn = PRESET_EVALUATORS.get(question_id)
    if not q_obj or not fn:
        return None
    return {
        "ok": True,
        "answer": bool(fn(person)),
        "label": q_obj["short"],
        "displayText": q_obj["text"],
        "ruleId": q_obj["id"],
        "test": fn,
    }


def evaluate_free_text(person: dict[str, Any], raw_input: str) -> dict[str, Any]:
    block = detect_non_yes_no(raw_input)
    if block["blocked"]:
        return {
            "ok": False,
            "reason": block["reason"],
            "suggestions": _suggestion_objects(block.get("suggestions", ["alive", "male", "indian"])),
        }

    q = normalize(raw_input)
    display_text = raw_input.strip()
    if not display_text.endswith("?"):
        display_text += "?"

    # 1. Dynamic numeric comparisons
    dyn = _try_parse_dynamic_question(q)
    if dyn:
        return {
            "ok": True,
            "answer": bool(dyn["test"](person)),
            "label": dyn["label"],
            "displayText": display_text,
            "ruleId": dyn["rule_id"],
            "test": dyn["test"],
        }

    # 2. Negation detection
    negated = bool(re.search(r"\b(isnt|isn't|not|never|dont|don't|doesnt|doesn't|didnt|didn't)\b", q)) and not bool(re.search(r"\b(not alive|no more)\b", q))

    # 3. Ordered semantic rules
    for rule_id, label, pattern, test_fn in RULES:
        if pattern.search(q):
            raw_val = bool(test_fn(person))
            final_val = (not raw_val) if negated else raw_val
            effective_fn = (lambda p, fn=test_fn: not fn(p)) if negated else test_fn
            return {
                "ok": True,
                "answer": final_val,
                "label": f"Not {label}" if negated else label,
                "displayText": display_text,
                "ruleId": f"not_{rule_id}" if negated else rule_id,
                "test": effective_fn,
            }

    # 4. Direct factual tag match against verified dataset
    tokens = [w for w in q.split(" ") if len(w) >= 3 and w not in STOPWORDS]
    matched_tag = None
    for tok in tokens:
        if any(
            any(t == tok or tok in t for t in p["tags"])
            or p["nationality"].lower() == tok
            or tok in p["field"].lower()
            for p in PEOPLE_DATASET
        ):
            matched_tag = tok
            break

    if matched_tag:
        def tag_test(p: dict[str, Any], tok: str = matched_tag) -> bool:
            return (
                any(t == tok or tok in t for t in p["tags"])
                or tok in p["nationality"].lower()
                or tok in p["field"].lower()
                or tok in p["summary"].lower()
            )

        raw_val = bool(tag_test(person))
        final_val = (not raw_val) if negated else raw_val
        effective_fn = (lambda p, fn=tag_test: not fn(p)) if negated else tag_test
        return {
            "ok": True,
            "answer": final_val,
            "label": f'Related to "{matched_tag}"?',
            "displayText": display_text,
            "ruleId": f"tag_{matched_tag}",
            "test": effective_fn,
        }

    # 5. Honest fallback without charging a question turn
    return {
        "ok": False,
        "reason": "I couldn't verify that trait from the dataset — no question was used! Try a clearer Yes/No question or tap a suggested clue below.",
        "suggestions": _suggestion_objects(["alive", "male", "indian", "entertainment", "athlete", "scientist"]),
    }


def _suggestion_objects(ids: list[str]) -> list[dict[str, str]]:
    return [QUESTIONS_BY_ID[i] for i in ids if i in QUESTIONS_BY_ID]


def rank_smart_questions(
    remaining_pool: list[dict[str, Any]],
    asked_ids: set[str],
    category: str = "Smart",
    limit: int = 12,
) -> list[dict[str, Any]]:
    """Rank unused preset questions by how evenly they split the remaining pool."""
    target_cat = None if category in ("Smart", "All") else category
    candidates = [
        q for q in QUESTION_BANK
        if q["id"] not in asked_ids and (target_cat is None or q["category"] == target_cat)
    ]

    total = len(remaining_pool)
    if total <= 1:
        return [{**q, "yesCount": 0, "noCount": 0, "score": 0.0} for q in candidates[:limit]]

    scored = []
    for q in candidates:
        fn = PRESET_EVALUATORS[q["id"]]
        yes_count = sum(1 for p in remaining_pool if fn(p))
        no_count = total - yes_count
        ratio = yes_count / total
        balance = 1.0 - abs(0.5 - ratio) * 2.0
        useful = 1.0 if (yes_count > 0 and no_count > 0) else 0.0
        scored.append({
            **q,
            "yesCount": yes_count,
            "noCount": no_count,
            "score": round(useful * (1.0 + balance), 4),
        })

    scored.sort(key=lambda x: (-x["score"], x["id"]))
    return scored[:limit]


def is_guess_correct(secret: dict[str, Any], raw_guess: str) -> bool:
    """Fuzzy guess checker using exact match, aliases, surname, and difflib similarity."""
    g = normalize(raw_guess)
    if len(g) < 2:
        return False

    candidates = [normalize(secret["name"])] + [normalize(a) for a in secret.get("aliases", [])]
    for c in candidates:
        if g == c:
            return True
        parts = [w for w in c.split(" ") if len(w) >= 4]
        if g in parts:
            return True
        ratio = SequenceMatcher(None, g, c).ratio()
        threshold = 0.80 if len(c) >= 10 else 0.84 if len(c) >= 5 else 0.95
        if ratio >= threshold:
            return True
        if any(SequenceMatcher(None, g, w).ratio() >= 0.84 for w in parts):
            return True
    return False


def get_guess_suggestions(raw_input: str, pool: list[dict[str, Any]], limit: int = 6) -> list[dict[str, str]]:
    q = normalize(raw_input)
    if not q:
        return []

    ranked = []
    for p in pool:
        name_norm = normalize(p["name"])
        alias_hit = any(q in normalize(a) for a in p.get("aliases", []))
        if name_norm.startswith(q):
            rank = 0
        elif any(w.startswith(q) for w in name_norm.split(" ")):
            rank = 1
        elif q in name_norm:
            rank = 2
        elif alias_hit:
            rank = 3
        else:
            continue
        ranked.append((rank, p["name"], p))

    ranked.sort(key=lambda x: (x[0], x[1]))
    return [{"id": x[2]["id"], "name": x[2]["name"], "field": x[2]["field"]} for x in ranked[:limit]]


def filter_dataset(search: str = "", filter_by: str = "all") -> list[dict[str, Any]]:
    q = search.strip().lower()
    out = []
    for p in PEOPLE_DATASET:
        if filter_by == "alive" and not p["alive"]:
            continue
        if filter_by == "dead" and p["alive"]:
            continue
        if filter_by == "indian" and not p["isIndian"]:
            continue
        if filter_by == "female" and p["gender"] != "female":
            continue
        if q:
            haystack = " ".join([
                p["name"].lower(),
                p["field"].lower(),
                p["nationality"].lower(),
                " ".join(a.lower() for a in p["awards"]),
                " ".join(p["tags"]),
            ])
            if q not in haystack:
                continue
        out.append({
            "id": p["id"],
            "name": p["name"],
            "field": p["field"],
            "nationality": p["nationality"],
            "era": p["era"],
            "alive": p["alive"],
            "gender": p["gender"],
            "googleUrl": p["googleUrl"],
            "wikiUrl": p["wikiUrl"],
        })
    out.sort(key=lambda x: x["name"])
    return out


def fetch_wiki_thumbnail(wiki_title: str) -> str | None:
    """Best-effort live portrait lookup from Wikipedia REST API."""
    if not requests:
        return None
    try:
        url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{wiki_title}"
        resp = requests.get(
            url,
            headers={"User-Agent": "CipherMindApp/1.0 (https://example.local)"},
            timeout=3.5,
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        return (data.get("thumbnail") or {}).get("source") or (data.get("originalimage") or {}).get("source")
    except Exception:
        return None
