'use client'

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GAMES, type GameSlug } from "@/lib/games";

const GAME_LIST = Object.entries(GAMES) as [GameSlug, typeof GAMES[GameSlug]][];

const TABS = [
  { key: "matches",     label: "Matchs",       path: (g: string) => `/${g}`,              games: null },
  { key: "tournaments", label: "Tournois",     path: (g: string) => `/${g}/tournaments`,  games: null },
  { key: "rankings",    label: "Rankings VRS", path: (_g: string) => `/rankings`,         games: ["cs2"] },
];

export default function GameTabs() {
  const pathname = usePathname();

  if (pathname.startsWith("/teams")) return null;

  const currentGame = GAME_LIST.find(([slug]) => pathname.startsWith(`/${slug}`));
  const isRankings = pathname.startsWith("/rankings");
  const gameSlug: GameSlug = currentGame?.[0] ?? "cs2";
  const activeTab = isRankings ? "rankings" : pathname.includes("/tournaments") ? "tournaments" : "matches";

  return (
    <div style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)" }}>
      <div className="max-w-5xl mx-auto px-6" style={{ display: "flex", gap: 2 }}>
        {TABS.filter(tab => !tab.games || tab.games.includes(gameSlug)).map(tab => {
          const isActive = tab.key === activeTab;
          return (
            <Link key={tab.key} href={tab.path(gameSlug)} style={{
              fontSize: 15, fontWeight: isActive ? 700 : 500,
              color: isActive ? "var(--text)" : "var(--text-muted)",
              padding: "10px 18px",
              borderBottom: isActive ? "2px solid var(--accent)" : "2px solid transparent",
              marginBottom: -1,
              textDecoration: "none", transition: "color 0.15s",
            }}>
              {tab.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
