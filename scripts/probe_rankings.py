"""Script temporaire pour trouver l'endpoint rankings PandaScore."""
import os, json
import requests
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "../.env"))
API_KEY = os.getenv("PANDASCORE_API_KEY")
HEADERS = {"Authorization": f"Bearer {API_KEY}"}

def get(url, params={}):
    r = requests.get(url, headers=HEADERS, params=params)
    print(f"\n{'='*60}")
    print(f"GET {url}  {params}")
    print(f"Status: {r.status_code}")
    try:
        data = r.json()
        print(json.dumps(data[0] if isinstance(data, list) else data, indent=2)[:800])
        print(f"  ... ({len(data)} items)" if isinstance(data, list) else "")
    except:
        print(r.text[:400])

# Endpoints candidates
get("https://api.pandascore.co/csgo/rankings")
get("https://api.pandascore.co/rankings", {"filter[videogame_id]": "csgo"})
get("https://api.pandascore.co/rankings", {"filter[videogame_title]": "cs-go"})

# Champs dispo sur un team CS2
r = requests.get("https://api.pandascore.co/csgo/teams", headers=HEADERS, params={"per_page": 1})
if r.status_code == 200 and r.json():
    print("\n\n=== FIELDS ON /csgo/teams ===")
    print(list(r.json()[0].keys()))
