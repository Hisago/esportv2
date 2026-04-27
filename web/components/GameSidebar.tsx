import { query } from "@/lib/db";
import { GAMES, isValidGame } from "@/lib/games";
import Link from "next/link";

type League = {
  league_name: string;
  logo: string | null;
  tier: string | null;
  live_count: number;
  best_slug: string | null;
};

async function getLeagues(dbSlug: string): Promise<League[]> {
  const now = new Date().toISOString();

  const rows = await query<League>(`
    SELECT
      t.league_name,
      MIN(COALESCE(t.league_logo_url, t.logo_url)) AS logo,
      MIN(t.tier) AS tier,
      SUM((SELECT COUNT(*) FROM match m WHERE m.tournament_id = t.id AND m.status = 'running')) AS live_count,
      (
        SELECT t2.slug FROM tournament t2
        JOIN game g2 ON g2.id = t2.game_id
        WHERE g2.slug = ? AND t2.league_name = t.league_name
          AND (t2.end_at IS NULL OR t2.end_at >= ?)
        ORDER BY
          (SELECT COUNT(*) FROM match m WHERE m.tournament_id = t2.id AND m.status = 'running') DESC,
          t2.begin_at DESC
        LIMIT 1
      ) AS best_slug
    FROM tournament t
    JOIN game g ON g.id = t.game_id
    WHERE g.slug = ?
      AND t.league_name IS NOT NULL
      AND (t.end_at IS NULL OR t.end_at >= ?)
    GROUP BY t.league_name
    ORDER BY MIN(t.tier) ASC, t.league_name ASC
  `, [dbSlug, now, dbSlug, now]);

  return rows.map(r => ({ ...r, live_count: Number(r.live_count) }));
}

const TIER_COLOR: Record<string, string> = {
  s: "#f0a500", a: "#388bfd", b: "#3fb950", c: "#7d8590",
};

export default async function GameSidebar({ game }: { game: string }) {
  if (!isValidGame(game)) return null;
  const { dbSlug } = GAMES[game];
  const leagues = await getLeagues(dbSlug);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.08em", padding: "0 8px", marginBottom: 10 }}>
        Ligues
      </div>

      {leagues.map(league => {
        const isLive = league.live_count > 0;
        return (
          <Link
            key={league.league_name}
            href={league.best_slug ? `/${game}/tournaments/${league.best_slug}` : `/${game}/tournaments`}
            style={{
              display: "flex", alignItems: "center", gap: 12,
              padding: "10px 12px", borderRadius: 9,
              textDecoration: "none", transition: "background 0.12s",
            }}
            className="hover:bg-white/5"
          >
            {/* Logo */}
            <div style={{
              width: 32, height: 32, flexShrink: 0, borderRadius: 8,
              background: "var(--surface-2)",
              display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
            }}>
              {league.logo
                ? <img src={league.logo} alt="" style={{ width: 24, height: 24, objectFit: "contain" }} />
                : league.tier && TIER_COLOR[league.tier]
                  ? <div style={{ width: 6, height: 6, borderRadius: "50%", background: TIER_COLOR[league.tier] }} />
                  : null
              }
            </div>

            {/* Nom */}
            <span style={{
              fontSize: 15, fontWeight: isLive ? 700 : 400,
              color: isLive ? "var(--text)" : "var(--text-muted)",
              flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}>
              {league.league_name}
            </span>

            {/* Badge LIVE */}
            {isLive && (
              <span style={{
                fontSize: 9, fontWeight: 800, color: "#f85149",
                background: "rgba(248,81,73,0.15)",
                padding: "2px 6px", borderRadius: 10,
                letterSpacing: "0.06em", flexShrink: 0,
              }}>LIVE</span>
            )}
          </Link>
        );
      })}

      {leagues.length === 0 && (
        <p style={{ fontSize: 12, color: "var(--text-dim)", padding: "4px 8px" }}>Aucune ligue active.</p>
      )}
    </div>
  );
}
