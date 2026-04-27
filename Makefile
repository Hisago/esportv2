.PHONY: dev build start lint install db-init db-migrate db-migrate-pg \
        fetch-live fetch-update fetch-full \
        fetch-cs fetch-lol fetch-rl fetch-val fetch-all fetch-rankings

# --- Web ---
dev:
	cd web && npm run dev

build:
	cd web && npm run build

start:
	cd web && npm run start

lint:
	cd web && npm run lint

install:
	cd web && npm install

install-playwright:
	pip install playwright && playwright install chromium

# --- Database ---
db-init:
	python scripts/init_db.py

db-migrate:
	python scripts/migrate_db.py

db-migrate-pg:
	python scripts/migrate_sqlite_to_postgres.py

# --- Fetch : modes ---
# live   ~3 req/jeu  — matchs en cours uniquement (toutes les 2-5 min)
# update ~20 req/jeu — tournois actifs + à venir  (toutes les heures)
# full   ~100 req/jeu — tout + passés              (1x/semaine)

fetch-live:
	python scripts/fetch_cs.py --mode live
	python scripts/fetch_lol.py --mode live
	python scripts/fetch_rl.py --mode live
	python scripts/fetch_val.py --mode live

fetch-update:
	python scripts/fetch_cs.py --mode update
	python scripts/fetch_lol.py --mode update
	python scripts/fetch_rl.py --mode update
	python scripts/fetch_val.py --mode update

fetch-full:
	python scripts/fetch_cs.py --mode full
	python scripts/fetch_lol.py --mode full
	python scripts/fetch_rl.py --mode full
	python scripts/fetch_val.py --mode full

# Raccourcis par jeu
fetch-cs:
	python scripts/fetch_cs.py --mode full

fetch-lol:
	python scripts/fetch_lol.py --mode full

fetch-rl:
	python scripts/fetch_rl.py --mode full

fetch-val:
	python scripts/fetch_val.py --mode full

fetch-all: fetch-full

fetch-rankings:
	python scripts/fetch_rankings.py

fetch-players:
	python scripts/fetch_players.py
