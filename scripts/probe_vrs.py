"""Probe api.blast.tv pour les VRS rankings."""
import json
import requests

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "application/json",
    "Origin": "https://blast.tv",
    "Referer": "https://blast.tv/",
}

def get(url, **kwargs):
    print(f"\nGET {url}")
    r = requests.get(url, headers=HEADERS, **kwargs)
    ct = r.headers.get("Content-Type", "")
    print(f"Status: {r.status_code}  Content-Type: {ct}")
    if "json" in ct and r.status_code == 200:
        print(json.dumps(r.json(), indent=2)[:1500])
    else:
        print(r.text[:300])
    return r

for url in [
    "https://api.blast.tv/valve-rankings",
    "https://api.blast.tv/v1/valve-rankings",
    "https://api.blast.tv/cs/valve-rankings",
    "https://api.blast.tv/cs/rankings/valve",
    "https://api.blast.tv/rankings",
    "https://api.blast.tv/v1/rankings",
    "https://data.blast.tv/valve-rankings",
    "https://data.blast.tv/cs/valve-rankings",
    "https://data.blast.tv/rankings/valve",
]:
    get(url)
