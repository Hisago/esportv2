"""
db.py — connexion Postgres partagée pour les scripts Python

Usage :
    from db import get_conn

    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT ...")
    conn.commit()
    conn.close()
"""

import os
import psycopg2
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "../.env"))


def get_conn():
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL non définie dans .env")
    return psycopg2.connect(url)
