import sqlite3
import os

DATABASE_PATH = os.path.join(os.path.dirname(__file__), "../dev.db")

def migrate():
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    # Add bracket fields to Match
    for col, typedef in [
        ("prev_match1_api_id", "INTEGER"),
        ("prev_match1_type",   "TEXT"),
        ("prev_match2_api_id", "INTEGER"),
        ("prev_match2_type",   "TEXT"),
        ("bracket_round",      "TEXT"),
    ]:
        try:
            cursor.execute(f"ALTER TABLE Match ADD COLUMN {col} {typedef}")
            print(f"+ Match.{col}")
        except sqlite3.OperationalError:
            print(f"= Match.{col} (exists)")

    # Add fields to Tournament
    for col, typedef in [
        ("has_bracket", "INTEGER DEFAULT 0"),
        ("tier",        "TEXT"),
        ("format",      "TEXT"),
    ]:
        try:
            cursor.execute(f"ALTER TABLE Tournament ADD COLUMN {col} {typedef}")
            print(f"+ Tournament.{col}")
        except sqlite3.OperationalError:
            print(f"= Tournament.{col} (exists)")

    # Add points to Ranking
    try:
        cursor.execute("ALTER TABLE Ranking ADD COLUMN points INTEGER")
        print("+ Ranking.points")
    except sqlite3.OperationalError:
        print("= Ranking.points (exists)")

    # Add region to Ranking
    try:
        cursor.execute("ALTER TABLE Ranking ADD COLUMN region TEXT")
        print("+ Ranking.region")
    except sqlite3.OperationalError:
        print("= Ranking.region (exists)")

    # Table Player
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Player (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            blast_id TEXT UNIQUE,
            pandascore_id INTEGER UNIQUE,
            nickname TEXT NOT NULL,
            first_name TEXT,
            last_name TEXT,
            nationality TEXT,
            date_of_birth TEXT,
            image_url TEXT,
            role TEXT DEFAULT 'player',
            team_id INTEGER REFERENCES Team(id),
            game_id INTEGER REFERENCES Game(id)
        )
    """)
    print("✓ Table Player")

    # Colonnes supplémentaires si table existante
    for col, typedef in [
        ("pandascore_id", "INTEGER"),
        ("image_url",     "TEXT"),
        ("role",          "TEXT DEFAULT 'player'"),
    ]:
        try:
            cursor.execute(f"ALTER TABLE Player ADD COLUMN {col} {typedef}")
            print(f"+ Player.{col}")
        except sqlite3.OperationalError:
            print(f"= Player.{col} (exists)")

    conn.commit()
    conn.close()
    print("Migration done.")

if __name__ == "__main__":
    migrate()
