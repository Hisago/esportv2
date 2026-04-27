"""
fetch_lol.py — récupère les données League of Legends depuis PandaScore

Modes :
  live    → matchs en cours uniquement          (~3 req)
  update  → tournois running/upcoming + matchs  (~20 req)
  full    → tout, dont les passés               (~100 req)  [défaut]
"""

import argparse
import os

from dotenv import load_dotenv
from db import get_conn
from fetch_utils import (
    detect_format, extract_bracket_round,
    fetch, fetch_paginated,
    get_last_fetch, mark_fetched,
    make_headers, upsert_match, upsert_team,
)

load_dotenv(os.path.join(os.path.dirname(__file__), "../.env"))

API_KEY       = os.getenv("PANDASCORE_API_KEY")
HEADERS       = make_headers(API_KEY)
GAME_KEY      = "lol"
BASE_URL      = "https://api.pandascore.co/lol"

IMPORTANT_KEYWORDS = [
    "worlds", "msi", "first stand",
    "lec", "lcs", "lck", "lpl",
    "blast",
    "lla", "cblol", "ljl", "vcs", "pcs",
    "championship", "emea",
]


def is_relevant(t: dict) -> bool:
    label = (t.get("slug", "") + " " + t.get("name", "")).lower()
    league_label = ""
    if t.get("league"):
        league_label = (t["league"].get("slug", "") + " " + t["league"].get("name", "")).lower()
    return any(k in label or k in league_label for k in IMPORTANT_KEYWORDS)


# ---------------------------------------------------------------------------
# Mode : live — juste les matchs en cours (~3 requêtes)
# ---------------------------------------------------------------------------

def run_live(cursor):
    print("\n[LIVE] Mise à jour des matchs en cours...")
    matches = fetch_paginated(f"{BASE_URL}/matches/running", HEADERS, max_pages=2)
    updated = 0
    for match in matches:
        score1 = score2 = None
        for res in match.get("results", []):
            opp = match.get("opponents", [])
            if len(opp) >= 1 and res["team_id"] == opp[0]["opponent"]["id"]: score1 = res["score"]
            if len(opp) >= 2 and res["team_id"] == opp[1]["opponent"]["id"]: score2 = res["score"]
        cursor.execute("""
            UPDATE Match SET status=%s, score_team1=%s, score_team2=%s, winner_api_id=%s
            WHERE api_id=%s
        """, (match.get("status"), score1, score2, match.get("winner_id"), match["id"]))
        updated += cursor.rowcount
    print(f"  {updated} match(s) mis à jour")


# ---------------------------------------------------------------------------
# Mode : update — tournois actifs/à venir + leurs matchs (~20 req)
# ---------------------------------------------------------------------------

def run_update(cursor, game_id: int):
    print("\n[UPDATE] Tournois running + upcoming...")
    last = get_last_fetch(GAME_KEY, "update")
    updated_since_param = {"filter[updated_since]": last} if last else {}

    tournaments = []
    for t_type in ["running", "upcoming"]:
        tournaments.extend(fetch_paginated(f"{BASE_URL}/tournaments/{t_type}", HEADERS))

    for t in tournaments:
        if not is_relevant(t):
            continue
        _process_tournament(cursor, t, game_id, updated_since_param)

    mark_fetched(GAME_KEY, "update")


# ---------------------------------------------------------------------------
# Mode : full — tout (running + upcoming + past) (~100 req)
# ---------------------------------------------------------------------------

def run_full(cursor, game_id: int):
    print("\n[FULL] Fetch complet...")
    all_tournaments = []
    for t_type in ["upcoming", "running", "past"]:
        print(f"  Fetching {t_type} LoL tournaments...")
        all_tournaments.extend(fetch_paginated(f"{BASE_URL}/tournaments/{t_type}", HEADERS))

    for t in all_tournaments:
        if not is_relevant(t):
            continue
        _process_tournament(cursor, t, game_id)

    mark_fetched(GAME_KEY, "full")
    mark_fetched(GAME_KEY, "update")


# ---------------------------------------------------------------------------
# Traitement d'un tournoi
# ---------------------------------------------------------------------------

def _process_tournament(cursor, t: dict, game_id: int, extra_params: dict = {}):
    print(f"\n  Tournoi: {t['name']}")
    has_bracket = 1 if t.get("has_bracket") else 0
    tier        = t.get("tier")
    league_id   = t["league"]["id"] if t.get("league") else None
    serie_id    = t["serie"]["id"]  if t.get("serie")  else None

    cursor.execute("""
        INSERT INTO Tournament (
            api_id, name, slug, begin_at, end_at, location, logo_url,
            league_id, league_name, serie_id, serie_name, game_id,
            has_bracket, tier
        ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT(api_id) DO NOTHING
    """, (
        t["id"], t["name"], t["slug"], t.get("begin_at"), t.get("end_at"),
        t.get("location", ""), t.get("league", {}).get("image_url"),
        league_id, t["league"]["name"] if t.get("league") else None,
        serie_id,  t["serie"]["name"]  if t.get("serie")  else None,
        game_id, has_bracket, tier,
    ))
    cursor.execute("UPDATE Tournament SET has_bracket=%s, tier=%s WHERE api_id=%s",
                   (has_bracket, tier, t["id"]))

    cursor.execute("SELECT id FROM Tournament WHERE api_id=%s", (t["id"],))
    local_id = cursor.fetchone()[0]

    matches = fetch_paginated(
        f"{BASE_URL}/matches", HEADERS,
        params={"filter[tournament_id]": t["id"], **extra_params},
        max_pages=5,
    )

    bracket_map = {}
    if has_bracket and not extra_params:
        bdata = fetch(f"https://api.pandascore.co/tournaments/{t['id']}/brackets", HEADERS)
        if bdata:
            for bm in bdata:
                bracket_map[bm["id"]] = {
                    "prev": bm.get("previous_matches", []),
                    "name": bm.get("name", ""),
                }

    all_names = [m.get("name", "") for m in matches]
    fmt = detect_format(all_names)
    cursor.execute("UPDATE Tournament SET format=%s WHERE id=%s", (fmt, local_id))

    for match in matches:
        if len(match.get("opponents", [])) < 2:
            continue
        team1 = match["opponents"][0]["opponent"]
        team2 = match["opponents"][1]["opponent"]
        if not team1 or not team2:
            continue

        db_t1 = upsert_team(cursor, team1, game_id)
        db_t2 = upsert_team(cursor, team2, game_id)
        if not db_t1 or not db_t2:
            continue

        binfo  = bracket_map.get(match["id"], {})
        prev   = binfo.get("prev", [])
        bname  = binfo.get("name") or match.get("name", "")
        bracket_round = extract_bracket_round(bname)

        print(f"    {team1['name']} vs {team2['name']} | {match.get('status')} | {bracket_round}")
        upsert_match(cursor, match, league_id, local_id, db_t1, db_t2, team1, team2,
                     bracket_round,
                     prev[0] if len(prev) > 0 else None,
                     prev[1] if len(prev) > 1 else None)


# ---------------------------------------------------------------------------
# Entrée
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["live", "update", "full"], default="full")
    args = parser.parse_args()

    conn = get_conn()
    cursor = conn.cursor()
    try:
        cursor.execute("INSERT INTO Game (name, slug) VALUES (%s,%s) ON CONFLICT(slug) DO NOTHING",
                       ("League of Legends", "league-of-legends"))
        conn.commit()
        cursor.execute("SELECT id FROM Game WHERE slug='league-of-legends'")
        game_id = cursor.fetchone()[0]

        if args.mode == "live":
            run_live(cursor)
        elif args.mode == "update":
            run_update(cursor, game_id)
        else:
            run_full(cursor, game_id)

        conn.commit()
        print("\nDone.")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
