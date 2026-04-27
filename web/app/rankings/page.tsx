import { query } from "@/lib/db";
import Link from "next/link";

type RankRow = {
  rank: number;
  points: number;
  region: string | null;
  name: string;
  slug: string;
  acronym: string | null;
  logo_url: string | null;
};

const REGIONS: { key: string; label: string; color: string }[] = [
  { key: "all",      label: "Tous",     color: "var(--accent)" },
  { key: "europe",   label: "Europe",   color: "#388bfd" },
  { key: "americas", label: "Amériques",color: "#3fb950" },
  { key: "asia",     label: "Asie",     color: "#f0a500" },
  { key: "oceania",  label: "Océanie",  color: "#a371f7" },
  { key: "cis",      label: "CIS",      color: "#e85d04" },
];

const REGION_COLOR: Record<string, string> = {
  europe:   "#388bfd",
  americas: "#3fb950",
  asia:     "#f0a500",
  oceania:  "#a371f7",
  cis:      "#e85d04",
};

const REGION_LABEL: Record<string, string> = {
  europe:   "EU",
  americas: "AM",
  asia:     "AS",
  oceania:  "OC",
  cis:      "CIS",
};

async function getRankings(region?: string): Promise<RankRow[]> {
  const params: unknown[] = [];
  let regionClause = "";
  if (region && region !== "all") {
    regionClause = "AND r.region = ?";
    params.push(region);
  }

  return query<RankRow>(`
    SELECT r.rank, r.points, r.region,
           t.name, t.slug, t.acronym, t.logo_url
    FROM Ranking r
    JOIN Team t ON t.id = r.team_id
    JOIN Game g ON g.id = r.game_id
    WHERE g.slug = 'counter-strike' ${regionClause}
    ORDER BY r.rank ASC
  `, params);
}

function getRankColor(rank: number): string {
  if (rank === 1) return "#f0a500";
  if (rank === 2) return "#adb5bd";
  if (rank === 3) return "#cd7f32";
  if (rank <= 10) return "var(--text-muted)";
  return "var(--text-dim)";
}

export default async function RankingsPage(props: PageProps<"/rankings">) {
  const params = (await props.searchParams) as { region?: string };
  const region = params.region ?? "all";

  const [rankings, counts] = await Promise.all([
    getRankings(region),
    query<{ region: string; cnt: number }>(`
      SELECT r.region, COUNT(*) as cnt
      FROM Ranking r
      JOIN Game g ON g.id = r.game_id
      WHERE g.slug = 'counter-strike' AND r.region IS NOT NULL
      GROUP BY r.region
    `),
  ]);
  const countMap: Record<string, number> = {};
  for (const c of counts) countMap[c.region] = Number(c.cnt);
  const totalCount = Object.values(countMap).reduce((a, b) => a + b, 0);

  const top1 = rankings[0];

  return (
    <div style={{ maxWidth: 860, margin: "0 auto", padding: "32px 24px", display: "flex", flexDirection: "column", gap: 28 }}>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "var(--text)", marginBottom: 4, letterSpacing: "-0.3px" }}>
            Rankings VRS
          </h1>
          <p style={{ fontSize: 14, color: "var(--text-muted)" }}>
            Valve Regional Standings · CS2
            {top1?.points && (
              <span style={{ color: "var(--text-dim)", marginLeft: 8 }}>
                · calculé au {new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
              </span>
            )}
          </p>
        </div>

        <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 20, padding: "6px 14px" }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>
            {region === "all" ? totalCount : (countMap[region] ?? 0)} équipes
          </span>
        </div>
      </div>

      {/* Tabs régions */}
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid var(--border)" }}>
        {REGIONS.filter(r => r.key === "all" || countMap[r.key] > 0).map(r => {
          const isActive = region === r.key;
          const count = r.key === "all" ? totalCount : countMap[r.key];
          return (
            <Link key={r.key} href={`/rankings?region=${r.key}`} style={{
              fontSize: 13, fontWeight: isActive ? 600 : 500,
              color: isActive ? "var(--text)" : "var(--text-muted)",
              padding: "8px 14px", textDecoration: "none",
              borderBottom: isActive ? `2px solid ${r.color}` : "2px solid transparent",
              marginBottom: -1, transition: "color 0.15s",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              {r.label}
              {count > 0 && (
                <span style={{
                  fontSize: 11, fontWeight: 700,
                  background: isActive ? r.color + "22" : "var(--surface-2)",
                  color: isActive ? r.color : "var(--text-dim)",
                  padding: "1px 7px", borderRadius: 20,
                }}>{count}</span>
              )}
            </Link>
          );
        })}
      </div>

      {/* Liste */}
      {rankings.length === 0 ? (
        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
          Aucune donnée — lance <code>make fetch-rankings</code>.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {rankings.map((team, i) => {
            const rankColor = getRankColor(team.rank);
            const regionColor = team.region ? REGION_COLOR[team.region] : undefined;
            const regionLabel = team.region ? REGION_LABEL[team.region] : null;
            const isTop3 = team.rank <= 3;

            return (
              <Link key={team.slug} href={`/teams/${team.slug}`} style={{
                display: "flex", alignItems: "center", gap: 14,
                padding: "12px 16px", borderRadius: 10,
                background: isTop3 ? "var(--surface)" : "transparent",
                border: `1px solid ${isTop3 ? "var(--border)" : "transparent"}`,
                textDecoration: "none", transition: "background 0.15s",
              }} className="hover:bg-white/3">

                {/* Rank */}
                <div style={{
                  width: 36, textAlign: "right", flexShrink: 0,
                  fontSize: isTop3 ? 20 : 15,
                  fontWeight: 800,
                  color: rankColor,
                  fontVariantNumeric: "tabular-nums",
                }}>
                  {team.rank}
                </div>

                {/* Logo */}
                <div style={{
                  width: isTop3 ? 44 : 36, height: isTop3 ? 44 : 36, flexShrink: 0,
                  background: "var(--surface-2)", borderRadius: 8,
                  display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
                }}>
                  {team.logo_url
                    ? <img src={team.logo_url} alt="" style={{ width: isTop3 ? 34 : 26, height: isTop3 ? 34 : 26, objectFit: "contain" }} />
                    : <span style={{ fontSize: 10, fontWeight: 800, color: "var(--text-dim)" }}>
                        {(team.acronym ?? team.name).slice(0, 3).toUpperCase()}
                      </span>
                  }
                </div>

                {/* Nom */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span style={{
                    fontSize: isTop3 ? 16 : 14,
                    fontWeight: isTop3 ? 700 : 500,
                    color: "var(--text)",
                  }}>
                    {team.name}
                  </span>
                  {team.acronym && (
                    <span style={{ fontSize: 12, color: "var(--text-dim)", marginLeft: 6 }}>
                      {team.acronym}
                    </span>
                  )}
                </div>

                {/* Région */}
                {regionLabel && region === "all" && (
                  <div style={{
                    fontSize: 10, fontWeight: 800, letterSpacing: "0.05em",
                    color: regionColor, background: regionColor + "18",
                    border: `1px solid ${regionColor}33`,
                    padding: "2px 8px", borderRadius: 20, flexShrink: 0,
                  }}>
                    {regionLabel}
                  </div>
                )}

                {/* Points */}
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div style={{
                    fontSize: isTop3 ? 16 : 14,
                    fontWeight: 700,
                    color: isTop3 ? "var(--text)" : "var(--text-muted)",
                    fontVariantNumeric: "tabular-nums",
                  }}>
                    {team.points.toLocaleString("fr-FR")}
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-dim)", marginTop: 1 }}>pts</div>
                </div>

                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" style={{ color: "var(--text-dim)", flexShrink: 0 }}>
                  <path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
