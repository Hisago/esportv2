import json
import os
import re
import time

import requests

STATE_PATH = os.path.join(os.path.dirname(__file__), ".fetch_state.json")


# ---------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------

def make_headers(api_key: str) -> dict:
    return {"Authorization": f"Bearer {api_key}", "User-Agent": "Mozilla/5.0"}


def fetch(url: str, headers: dict, params: dict = {}) -> list | dict | None:
    print(f"  GET {url}  {params}")
    try:
        res = requests.get(url, headers=headers, params=params, timeout=15)
    except requests.exceptions.Timeout:
        print(f"  TIMEOUT — skip")
        return None
    except requests.exceptions.ConnectionError as e:
        print(f"  CONNECTION ERROR — {e}")
        return None
    remaining = res.headers.get("X-Rate-Limit-Remaining")
    if remaining is not None:
        print(f"  rate-limit remaining: {remaining}")
        if int(remaining) < 5:
            print("  ⚠ rate-limit bas — pause 60s")
            time.sleep(60)
    if res.status_code != 200:
        print(f"  ERROR {res.status_code}: {res.text[:200]}")
        return None
    time.sleep(0.4)
    return res.json()


def fetch_paginated(url: str, headers: dict, params: dict = {}, max_pages: int = 3) -> list:
    all_data = []
    for page in range(1, max_pages + 1):
        data = fetch(url, headers, {**params, "page": page, "per_page": 50})
        if not data:
            break
        all_data.extend(data)
        if len(data) < 50:
            break
    return all_data


# ---------------------------------------------------------------------------
# State (timestamps)
# ---------------------------------------------------------------------------

def load_state() -> dict:
    if not os.path.exists(STATE_PATH):
        return {}
    with open(STATE_PATH) as f:
        return json.load(f)


def save_state(state: dict) -> None:
    with open(STATE_PATH, "w") as f:
        json.dump(state, f, indent=2)


def get_last_fetch(game: str, mode: str) -> str | None:
    return load_state().get(f"{game}_{mode}")


def mark_fetched(game: str, mode: str) -> None:
    state = load_state()
    state[f"{game}_{mode}"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    save_state(state)


# ---------------------------------------------------------------------------
# Bracket / format helpers
# ---------------------------------------------------------------------------

def extract_bracket_round(name: str) -> str | None:
    n = name.lower()
    if "grand final" in n:            return "Grand Final"
    if "3rd place" in n:              return "3rd Place"
    if "decider match" in n:          return "Decider Match"
    if "winners match" in n:          return "Winners Match"
    if "elimination match" in n:      return "Elimination Match"
    if "upper bracket" in n or ("upper" in n and ("quarter" in n or "semi" in n or "final" in n)):
        if "quarter" in n:            return "Upper Quarterfinal"
        if "semi" in n:               return "Upper Semifinal"
        if "final" in n:              return "Upper Final"
        return "Upper Bracket"
    if "lower bracket" in n or ("lower" in n and ("quarter" in n or "semi" in n or "final" in n)):
        if "quarter" in n:            return "Lower Quarterfinal"
        if "semi" in n:               return "Lower Semifinal"
        if "final" in n:              return "Lower Final"
        return "Lower Bracket"
    if "round of 16" in n:            return "Round of 16"
    if "round of 32" in n:            return "Round of 32"
    if "semifinal" in n or "semi-final" in n: return "Semifinal"
    if "quarterfinal" in n or "quarter-final" in n: return "Quarterfinal"
    if re.search(r'\bfinal\b', n):    return "Final"
    m = re.search(r'round\s*(\d+)', n)
    if m:                             return f"Round {m.group(1)}"
    if re.search(r'group\s*[a-z]', n): return "Group Stage"
    if "play-in" in n or "play in" in n: return "Play-In"
    return None


def detect_format(match_names: list[str]) -> str:
    names = " ".join(match_names).lower()
    if any(x in names for x in ["winners match", "elimination match", "decider match", "upper bracket", "lower bracket"]):
        return "double_elim"
    if "group" in names or "play-in" in names:
        return "groups"
    rounds = [extract_bracket_round(n) for n in match_names]
    if any(r and r.startswith("Round") for r in rounds):
        has_bracket = any(r in ("Semifinal", "Quarterfinal", "Final", "Grand Final") for r in rounds if r)
        return "swiss_bracket" if has_bracket else "swiss"
    if any(r in ("Semifinal", "Quarterfinal", "Final", "Grand Final") for r in rounds if r):
        return "single_elim"
    return "unknown"


# ---------------------------------------------------------------------------
# DB helpers
# ---------------------------------------------------------------------------

def upsert_team(cursor, team: dict, game_id: int) -> int | None:
    cursor.execute("SELECT id FROM Team WHERE api_id = %s", (team["id"],))
    row = cursor.fetchone()
    if not row:
        cursor.execute(
            "INSERT INTO Team (api_id, name, acronym, slug, logo_url, game_id) VALUES (%s,%s,%s,%s,%s,%s)",
            (team["id"], team["name"], team.get("acronym"), team.get("slug"), team.get("image_url"), game_id)
        )
        cursor.execute("SELECT id FROM Team WHERE api_id = %s", (team["id"],))
        row = cursor.fetchone()
    return row[0] if row else None


def upsert_match(cursor, match: dict, league_id, local_tournament_id: int,
                 db_team1_id: int, db_team2_id: int,
                 team1: dict, team2: dict, bracket_round: str | None,
                 prev1, prev2) -> None:
    score1 = score2 = None
    for res in match.get("results", []):
        if res["team_id"] == team1["id"]:   score1 = res["score"]
        elif res["team_id"] == team2["id"]: score2 = res["score"]

    match_type = f"BO{match.get('number_of_games', 1)}" if match.get("match_type") == "best_of" else None

    cursor.execute("""
        INSERT INTO Match (
            api_id, name, league_id, tournament_id, team1_id, team2_id,
            team1_api_id, team2_api_id, date, status, match_type,
            number_of_games, winner_api_id, score_team1, score_team2,
            slug, stage, bracket_round,
            prev_match1_api_id, prev_match1_type,
            prev_match2_api_id, prev_match2_type
        ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT(api_id) DO UPDATE SET
            name=EXCLUDED.name,
            status=EXCLUDED.status,
            score_team1=EXCLUDED.score_team1,
            score_team2=EXCLUDED.score_team2,
            winner_api_id=EXCLUDED.winner_api_id,
            date=EXCLUDED.date,
            bracket_round=EXCLUDED.bracket_round,
            prev_match1_api_id=EXCLUDED.prev_match1_api_id,
            prev_match1_type=EXCLUDED.prev_match1_type,
            prev_match2_api_id=EXCLUDED.prev_match2_api_id,
            prev_match2_type=EXCLUDED.prev_match2_type
    """, (
        match["id"], match.get("name"), league_id, local_tournament_id,
        db_team1_id, db_team2_id,
        team1["id"], team2["id"],
        match.get("begin_at"), match.get("status"), match_type,
        match.get("number_of_games"), match.get("winner_id"),
        score1, score2, match.get("slug"),
        extract_bracket_round(match.get("name", "")),
        bracket_round,
        prev1["match_id"] if prev1 else None, prev1["type"] if prev1 else None,
        prev2["match_id"] if prev2 else None, prev2["type"] if prev2 else None,
    ))
