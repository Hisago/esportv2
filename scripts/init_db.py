from db import get_conn


def init():
    conn = get_conn()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Game (
            id   SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            slug TEXT UNIQUE NOT NULL
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS League (
            id      SERIAL PRIMARY KEY,
            api_id  INTEGER UNIQUE,
            name    TEXT,
            slug    TEXT,
            logo_url TEXT,
            game_id INTEGER REFERENCES Game(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Tournament (
            id              SERIAL PRIMARY KEY,
            api_id          INTEGER UNIQUE,
            name            TEXT,
            slug            TEXT,
            begin_at        TEXT,
            end_at          TEXT,
            location        TEXT,
            logo_url        TEXT,
            league_id       INTEGER,
            league_name     TEXT,
            league_logo_url TEXT,
            serie_id        INTEGER,
            serie_name      TEXT,
            game_id         INTEGER REFERENCES Game(id),
            has_bracket     INTEGER DEFAULT 0,
            tier            TEXT,
            format          TEXT
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Team (
            id       SERIAL PRIMARY KEY,
            api_id   INTEGER UNIQUE,
            name     TEXT,
            acronym  TEXT,
            slug     TEXT,
            logo_url TEXT,
            game_id  INTEGER REFERENCES Game(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Match (
            id                  SERIAL PRIMARY KEY,
            api_id              INTEGER UNIQUE,
            name                TEXT,
            league_id           INTEGER,
            tournament_id       INTEGER REFERENCES Tournament(id),
            team1_id            INTEGER REFERENCES Team(id),
            team2_id            INTEGER REFERENCES Team(id),
            team1_api_id        INTEGER,
            team2_api_id        INTEGER,
            date                TEXT,
            status              TEXT,
            match_type          TEXT,
            number_of_games     INTEGER,
            winner_api_id       INTEGER,
            score_team1         INTEGER,
            score_team2         INTEGER,
            slug                TEXT,
            stage               TEXT,
            bracket_round       TEXT,
            prev_match1_api_id  INTEGER,
            prev_match1_type    TEXT,
            prev_match2_api_id  INTEGER,
            prev_match2_type    TEXT
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Ranking (
            id         SERIAL PRIMARY KEY,
            team_id    INTEGER REFERENCES Team(id),
            game_id    INTEGER REFERENCES Game(id),
            rank       INTEGER,
            points     INTEGER,
            region     TEXT,
            updated_at TEXT
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS Player (
            id            SERIAL PRIMARY KEY,
            blast_id      TEXT UNIQUE,
            pandascore_id INTEGER UNIQUE,
            nickname      TEXT NOT NULL,
            first_name    TEXT,
            last_name     TEXT,
            nationality   TEXT,
            date_of_birth TEXT,
            image_url     TEXT,
            role          TEXT DEFAULT 'player',
            team_id       INTEGER REFERENCES Team(id),
            game_id       INTEGER REFERENCES Game(id)
        )
    """)

    conn.commit()
    conn.close()
    print("OK - Base de donnees Postgres initialisee.")


if __name__ == "__main__":
    init()
