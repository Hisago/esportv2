'use client'

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GAMES, type GameSlug } from "@/lib/games";

const GAME_LIST = Object.entries(GAMES) as [GameSlug, typeof GAMES[GameSlug]][];

const ABBREV: Record<GameSlug, string> = {
  cs2: 'CS2',
  lol: 'LoL',
  rl:  'RL',
  val: 'VAL',
}

export default function NavClient() {
  const pathname = usePathname();
  const currentGame = GAME_LIST.find(([slug]) => pathname.startsWith(`/${slug}`));
  const gameSlug: GameSlug = currentGame?.[0] ?? "cs2";
  const isTeams    = pathname.startsWith("/teams");
  const isRankings = pathname.startsWith("/rankings");
  const isOnGame   = !isTeams && !isRankings;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      {GAME_LIST.map(([slug, info]) => {
        const isActive = isOnGame && slug === gameSlug;
        return (
          <Link key={slug} href={`/${slug}`} style={{
            display: "flex", alignItems: "center", gap: 10,
            fontSize: 15, fontWeight: isActive ? 700 : 500,
            color: isActive ? "var(--text)" : "var(--text-muted)",
            padding: "6px 14px 6px 6px", borderRadius: 9,
            textDecoration: "none", transition: "all 0.15s",
            background: isActive ? "rgba(255,255,255,0.05)" : "transparent",
            border: `1px solid ${isActive ? "var(--border)" : "transparent"}`,
          }} className="hover:bg-white/5">
            <div style={{
              width: 34, height: 34, borderRadius: 8, flexShrink: 0,
              background: isActive ? info.color + "22" : "var(--surface-2)",
              border: `1px solid ${isActive ? info.color + "55" : "var(--border)"}`,
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "all 0.15s",
            }}>
              <span style={{
                fontSize: 10, fontWeight: 900, letterSpacing: "-0.5px",
                color: isActive ? info.color : "var(--text-dim)",
              }}>
                {ABBREV[slug]}
              </span>
            </div>
            {info.label}
          </Link>
        );
      })}

      {/* Séparateur */}
      <div style={{ width: 1, height: 20, background: "var(--border)", margin: "0 4px" }} />

      {/* Équipes — global */}
      <Link href="/teams" style={{
        fontSize: 15, fontWeight: isTeams ? 600 : 500,
        color: isTeams ? "var(--text)" : "var(--text-muted)",
        padding: "6px 14px", borderRadius: 9,
        textDecoration: "none", transition: "all 0.15s",
        background: isTeams ? "rgba(255,255,255,0.05)" : "transparent",
        border: `1px solid ${isTeams ? "var(--border)" : "transparent"}`,
      }} className="hover:bg-white/5">
        Équipes
      </Link>
    </div>
  );
}
