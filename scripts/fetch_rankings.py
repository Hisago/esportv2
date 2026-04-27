"""
fetch_rankings.py — récupère les rankings VRS CS2 via blast.tv (Playwright)

Playwright intercepte la requête JSON que la page fait à api.blast.tv,
ce qui donne les données fraîches sans avoir besoin d'authentification.

Premier lancement :
  pip install playwright
  playwright install chromium
"""

import os

from playwright.sync_api import sync_playwright
from db import get_conn


def scrape_vrs() -> list[dict]:
    rankings = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()

        # Intercepte toutes les réponses JSON pour capturer le payload rankings
        def on_response(response):
            if response.status != 200:
                return
            ct = response.headers.get("content-type", "")
            if "json" not in ct:
                return
            try:
                data = response.json()
                if not isinstance(data, list) or len(data) < 10:
                    return
                first = data[0]
                # Vérifie que c'est bien des rankings VRS
                if "points" in first and ("teamName" in first or "teamId" in first):
                    print(f"  ✓ JSON capturé depuis {response.url}")
                    rankings.extend(data)
            except Exception:
                pass

        page.on("response", on_response)

        print("  Chargement de blast.tv/cs/valve-rankings...")
        page.goto("https://blast.tv/cs/valve-rankings", wait_until="domcontentloaded", timeout=30000)

        # Attend que les données soient capturées (max 15s)
        page.wait_for_timeout(15000)

        browser.close()

    return rankings


def normalize(name: str) -> str:
    """Normalise pour la comparaison : lowercase, sans espaces ni tirets ni points."""
    import re
    return re.sub(r'[\s\-\.]', '', name.lower().strip())


def save_rankings(rankings: list[dict]):
    conn = get_conn()
    cursor = conn.cursor()

    cursor.execute("SELECT id FROM Game WHERE slug='counter-strike'")
    row = cursor.fetchone()
    if not row:
        print("Jeu CS2 introuvable en DB — lance d'abord make fetch-full.")
        conn.close()
        return
    game_id = row[0]

    cursor.execute("SELECT id, name, acronym FROM Team WHERE game_id=%s", (game_id,))
    try:
        db_teams: dict[str, int] = {}
        for db_id, name, acronym in cursor.fetchall():
            db_teams[normalize(name)] = db_id
            if acronym:
                db_teams.setdefault(normalize(acronym), db_id)

        inserted = updated = skipped = 0

        # Filtre vieux rosters + déduplique par équipe (garde le meilleur score)
        seen: dict[str, dict] = {}
        for entry in rankings:
            if entry.get("isOldRoster"):
                continue
            name = entry.get("teamName") or entry.get("name") or ""
            if not name:
                continue
            if name not in seen or entry.get("points", 0) > seen[name].get("points", 0):
                seen[name] = entry

        # Trie par points DESC → rang global
        sorted_rankings = sorted(seen.values(), key=lambda e: e.get("points", 0), reverse=True)

        for i, entry in enumerate(sorted_rankings):
            rank   = i + 1
            points = entry.get("points")
            name   = entry.get("teamName") or entry.get("name") or entry.get("team")

            if not rank or not name:
                continue

            key = normalize(name)
            team_db_id = db_teams.get(key)

            if not team_db_id:
                for db_name, db_id in db_teams.items():
                    if key in db_name or db_name in key:
                        team_db_id = db_id
                        break

            if not team_db_id:
                print(f"  #{rank:>3}  {name} ({points} pts) — non trouvé en DB")
                skipped += 1
                continue

            cursor.execute(
                "SELECT id FROM Ranking WHERE team_id=%s AND game_id=%s",
                (team_db_id, game_id)
            )
            region = entry.get("subCategory")

            if cursor.fetchone():
                cursor.execute(
                    "UPDATE Ranking SET rank=%s, points=%s, region=%s, updated_at=NOW() WHERE team_id=%s AND game_id=%s",
                    (rank, points, region, team_db_id, game_id)
                )
                updated += 1
            else:
                cursor.execute(
                    "INSERT INTO Ranking (team_id, game_id, rank, points, region, updated_at) VALUES (%s,%s,%s,%s,%s,NOW())",
                    (team_db_id, game_id, rank, points, region)
                )
                inserted += 1

            print(f"  #{rank:>3}  {name:<25} {points} pts")

            # Joueurs
            for player in entry.get("players", []):
                blast_id = player.get("id")
                nickname = player.get("nickname", "")
                if not nickname:
                    continue
                cursor.execute("""
                    INSERT INTO Player (blast_id, nickname, first_name, last_name, nationality, date_of_birth, team_id, game_id)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
                    ON CONFLICT(blast_id) DO UPDATE SET
                        nickname=EXCLUDED.nickname,
                        first_name=EXCLUDED.first_name,
                        last_name=EXCLUDED.last_name,
                        nationality=EXCLUDED.nationality,
                        team_id=EXCLUDED.team_id
                """, (
                    blast_id, nickname,
                    player.get("firstName"), player.get("lastName"),
                    player.get("nationality"), player.get("dateOfBirth"),
                    team_db_id, game_id,
                ))

        conn.commit()
        print(f"\n→ {inserted} insérés, {updated} mis à jour, {skipped} non trouvés")
    finally:
        conn.close()


def main():
    print("Scraping VRS rankings depuis blast.tv...")
    rankings = scrape_vrs()

    if not rankings:
        print("⚠ Aucune donnée interceptée — la page a peut-être changé.")
        return

    print(f"\n{len(rankings)} équipes récupérées\n")
    save_rankings(rankings)


if __name__ == "__main__":
    main()
