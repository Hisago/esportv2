"""
migrate_sqlite_to_postgres.py — copie le contenu de dev.db vers Postgres

Usage :
    python scripts/migrate_sqlite_to_postgres.py

Pré-requis :
    - DATABASE_URL défini dans .env
    - La DB Postgres doit être initialisée (make db-init)
    - dev.db doit exister à la racine du projet
"""

import os
import sqlite3

from dotenv import load_dotenv
from db import get_conn

load_dotenv(os.path.join(os.path.dirname(__file__), "../.env"))

SQLITE_PATH = os.path.join(os.path.dirname(__file__), "../dev.db")

TABLES = [
    "Game",
    "League",
    "Tournament",
    "Team",
    "Match",
    "Ranking",
    "Player",
]


def get_columns(sqlite_cursor, table: str) -> list[str]:
    sqlite_cursor.execute(f"PRAGMA table_info({table})")
    return [row[1] for row in sqlite_cursor.fetchall() if row[1] != "id"]


def migrate_table(sqlite_cursor, pg_cursor, table: str):
    cols = get_columns(sqlite_cursor, table)
    if not cols:
        print(f"  {table}: table vide ou inexistante dans SQLite — skip")
        return

    sqlite_cursor.execute(f"SELECT COUNT(*) FROM {table}")
    total = sqlite_cursor.fetchone()[0]
    if total == 0:
        print(f"  {table}: 0 lignes — skip")
        return

    col_list = ", ".join(cols)
    placeholders = ", ".join(["%s"] * len(cols))

    # Vide la table Postgres avant d'insérer
    pg_cursor.execute(f'TRUNCATE TABLE {table} RESTART IDENTITY CASCADE')

    sqlite_cursor.execute(f"SELECT id, {col_list} FROM {table}")
    rows = sqlite_cursor.fetchall()

    # Re-insert with explicit id to preserve foreign key references
    all_cols = "id, " + col_list
    all_placeholders = "%s, " + placeholders

    inserted = 0
    for row in rows:
        try:
            pg_cursor.execute(
                f'INSERT INTO {table} ({all_cols}) VALUES ({all_placeholders})',
                row,
            )
            inserted += 1
        except Exception as e:
            print(f"    WARN ligne {row[0]}: {e}")

    print(f"  {table}: {inserted}/{total} lignes migrées")


def fix_sequences(pg_cursor):
    """Remet les séquences SERIAL au bon niveau après insertion avec IDs explicites."""
    for table in TABLES:
        try:
            pg_cursor.execute(f"""
                SELECT setval(
                    pg_get_serial_sequence('{table}', 'id'),
                    COALESCE((SELECT MAX(id) FROM "{table}"), 0) + 1,
                    false
                )
            """)
        except Exception:
            pass  # table sans séquence


def main():
    if not os.path.exists(SQLITE_PATH):
        print(f"ERREUR: dev.db introuvable a {SQLITE_PATH}")
        return

    print(f"Source : {SQLITE_PATH}")
    print(f"Cible  : {os.getenv('DATABASE_URL', '(DATABASE_URL non definie)')}\n")

    sqlite_conn = sqlite3.connect(SQLITE_PATH)
    sqlite_cursor = sqlite_conn.cursor()

    pg_conn = get_conn()
    pg_cursor = pg_conn.cursor()

    try:
        for table in TABLES:
            migrate_table(sqlite_cursor, pg_cursor, table)

        print("\nCorrection des séquences...")
        fix_sequences(pg_cursor)

        pg_conn.commit()
        print("\nOK - Migration terminee.")
    except Exception as e:
        pg_conn.rollback()
        print(f"\nERREUR - rollback : {e}")
        raise
    finally:
        sqlite_conn.close()
        pg_conn.close()


if __name__ == "__main__":
    main()
