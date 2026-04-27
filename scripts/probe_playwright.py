"""Log toutes les requêtes JSON faites par blast.tv pour trouver l'endpoint rankings."""
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()

    def on_response(response):
        if response.status != 200:
            return
        ct = response.headers.get("content-type", "")
        if "json" not in ct:
            return
        try:
            data = response.json()
            size = len(data) if isinstance(data, list) else "obj"
            print(f"  [{response.status}] {response.url}  → {size}")
        except Exception:
            pass

    page.on("response", on_response)
    print("Chargement...")
    page.goto("https://blast.tv/cs/valve-rankings", wait_until="networkidle", timeout=30000)
    browser.close()
