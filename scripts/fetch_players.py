"""
fetch_players.py — récupère joueurs + coaches depuis PandaScore pour les équipes trackées

Enrichit la table Player avec :
  - pandascore_id, image_url, role (player / coach)
  - joueurs manquants (remplaçants, coaches)

Usage :
  python fetch_players.py           # CS2 + LoL + RL + Valorant
  python fetch_players.py --game cs
  python fetch_players.py --game lol
  python fetch_players.py --game rl
  python fetch_players.py --game val
"""

import argparse
import os

from dotenv import load_dotenv
from db import get_conn
from fetch_utils import fetch, make_headers

load_dotenv(os.path.join(os.path.dirname(__file__), "../.env"))

API_KEY = os.getenv("PANDASCORE_API_KEY")
HEADERS = make_headers(API_KEY)

GAMES = {
    "cs":  {"url_prefix": "https://api.pandascore.co/csgo",     "slug": "counter-strike"},
    "lol": {"url_prefix": "https://api.pandascore.co/lol",      "slug": "league-of-legends"},
    "rl":  {"url_prefix": "https://api.pandascore.co/rl",       "slug": "rocket-league"},
    "val": {"url_prefix": "https://api.pandascore.co/valorant", "slug": "valorant"},
}


def fetch_players_for_game(game_key: str):
    cfg = GAMES[game_key]

    conn = get_conn()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id FROM Game WHERE slug=%s", (cfg["slug"],))
        row = cursor.fetchone()
        if not row:
            print(f"Jeu '{cfg['slug']}' introuvable.")
            conn.close()
            return
        game_id = row[0]

        # Équipes trackées (celles qui ont des matchs ou un ranking)
        cursor.execute("""
            SELECT DISTINCT t.id, t.api_id, t.name
            FROM Team t
            WHERE t.game_id = %s
              AND t.api_id IS NOT NULL
              AND (
                EXISTS (SELECT 1 FROM Match m WHERE m.team1_id = t.id OR m.team2_id = t.id)
                OR EXISTS (SELECT 1 FROM Ranking r WHERE r.team_id = t.id)
              )
            ORDER BY t.name
        """, (game_id,))
        teams = cursor.fetchall()
        print(f"\n{len(teams)} équipes à traiter pour {game_key.upper()}")

        total_inserted = total_updated = 0

        for team_db_id, team_api_id, team_name in teams:
            data = fetch(
                f"{cfg['url_prefix']}/players",
                HEADERS,
                params={"filter[team_id]": team_api_id},
            )
            if not data or not isinstance(data, list):
                continue

            print(f"\n  {team_name} ({len(data)} personnes)")

            for p in data:
                pid       = p.get("id")
                nickname  = p.get("name") or p.get("slug") or ""
                if not nickname:
                    continue
                first     = p.get("first_name")
                last      = p.get("last_name")
                nat       = p.get("nationality")
                dob       = p.get("birthday")
                image     = p.get("image_url")
                role_raw  = (p.get("role") or "player").lower()
                # PandaScore retourne "Coach", "Player", etc.
                role = "coach" if "coach" in role_raw else "player"

                print(f"    [{role:6}] {nickname} ({nat})")

                # Cherche d'abord par pandascore_id, puis par blast_id ou nickname+team
                cursor.execute("SELECT id FROM Player WHERE pandascore_id=%s", (pid,))
                existing = cursor.fetchone()

                if not existing:
                    cursor.execute(
                        "SELECT id FROM Player WHERE team_id=%s AND LOWER(nickname)=LOWER(%s)",
                        (team_db_id, nickname)
                    )
                    existing = cursor.fetchone()

                if existing:
                    cursor.execute("""
                        UPDATE Player SET
                            pandascore_id=%s, nickname=%s, first_name=%s, last_name=%s,
                            nationality=%s, date_of_birth=%s, image_url=%s, role=%s, team_id=%s
                        WHERE id=%s
                    """, (pid, nickname, first, last, nat, dob, image, role, team_db_id, existing[0]))
                    total_updated += 1
                else:
                    cursor.execute("""
                        INSERT INTO Player
                            (pandascore_id, nickname, first_name, last_name,
                             nationality, date_of_birth, image_url, role, team_id, game_id)
                        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                        ON CONFLICT(pandascore_id) DO NOTHING
                    """, (pid, nickname, first, last, nat, dob, image, role, team_db_id, game_id))
                    total_inserted += 1

        conn.commit()
        print(f"\n→ {total_inserted} insérés, {total_updated} mis à jour")
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--game", choices=["cs", "lol", "rl", "val", "all"], default="all")
    args = parser.parse_args()

    games = ["cs", "lol", "rl", "val"] if args.game == "all" else [args.game]
    for g in games:
        fetch_players_for_game(g)
    print("\nDone.")


if __name__ == "__main__":
    main()
