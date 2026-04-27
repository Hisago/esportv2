import { query } from "@/lib/db";
import Link from "next/link";

type Tournament = {
  id: number;
  name: string;
  slug: string;
  begin_at: string | null;
  end_at: string | null;
  logo_url: string | null;
  league_logo_url: string | null;
  league_name: string | null;
  league_id: number | null;
  serie_name: string | null;
  location: string | null;
  tier: string | null;
  has_bracket: number;
  live_count: number;
  upcoming_count: number;
  total_matches: number;
};

type LeagueGroup = {
  league_name: string;
  league_id: number | null;
  logo: string | null;
  location: string | null;
  tournaments: Tournament[];
};

type Filter = "running" | "upcoming" | "past";
const PER_PAGE = 6;

async function getData(filter: Filter, page: number): Promise<{ groups: LeagueGroup[]; total: number }> {
  const now = new Date().toISOString();

  let where = "";
  const params: unknown[] = [];
  if (filter === "running") {
    where = "WHERE t.begin_at <= ? AND (t.end_at IS NULL OR t.end_at >= ?)";
    params.push(now, now);
  } else if (filter === "upcoming") {
    where = "WHERE t.begin_at > ?";
    params.push(now);
  } else {
    where = "WHERE t.end_at < ?";
    params.push(now);
  }

  const tournaments = await query<Tournament>(`
    SELECT t.*,
      (SELECT COUNT(*) FROM Match m WHERE m.tournament_id = t.id AND m.status = 'running') AS live_count,
      (SELECT COUNT(*) FROM Match m WHERE m.tournament_id = t.id AND m.status = 'not_started') AS upcoming_count,
      (SELECT COUNT(*) FROM Match m WHERE m.tournament_id = t.id) AS total_matches
    FROM Tournament t
    ${where}
    ORDER BY t.tier ASC, t.begin_at DESC
    LIMIT 200
  `, params);

  for (const t of tournaments) {
    t.live_count = Number(t.live_count);
    t.upcoming_count = Number(t.upcoming_count);
    t.total_matches = Number(t.total_matches);
  }

  const map = new Map<string, LeagueGroup>();
  for (const t of tournaments) {
    const key = t.league_name ?? "Autre";
    if (!map.has(key)) {
      map.set(key, {
        league_name: key,
        league_id: t.league_id,
        logo: t.league_logo_url ?? t.logo_url,
        location: t.location,
        tournaments: [],
      });
    }
    map.get(key)!.tournaments.push(t);
  }

  const all = [...map.values()];
  const total = all.length;
  const groups = all.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  return { groups, total };
}

function formatDateRange(begin: string | null, end: string | null) {
  const fmt = (d: string) =>
    new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  if (begin && end) return `${fmt(begin)} → ${fmt(end)}`;
  if (begin) return fmt(begin);
  return "";
}

function relativeDate(begin: string | null): string | null {
  if (!begin) return null;
  const diff = Math.ceil((new Date(begin).getTime() - Date.now()) / 86_400_000);
  if (diff <= 0) return null;
  if (diff === 1) return "Demain";
  if (diff <= 7) return `Dans ${diff}j`;
  return null;
}

const TIER_COLOR: Record<string, string> = {
  s: "#f0a500", a: "#388bfd", b: "#3fb950", c: "#7d8590",
};
const TIER_LABEL: Record<string, string> = {
  s: "S-Tier", a: "A-Tier", b: "B-Tier", c: "C-Tier",
};

const tabs: { key: Filter; label: string }[] = [
  { key: "running", label: "En cours" },
  { key: "upcoming", label: "À venir" },
  { key: "past", label: "Passés" },
];

function LeagueLogo({ name, logo }: { name: string; logo: string | null }) {
  const initials = name.split(" ").map(w => w[0]).join("").slice(0, 3).toUpperCase();
  return (
    <div style={{
      width: 44, height: 44, flexShrink: 0,
      background: "var(--surface-3, #21262d)", borderRadius: 10,
      display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
    }}>
      {logo
        ? <img src={logo} alt="" style={{ width: 34, height: 34, objectFit: "contain" }} />
        : <span style={{ fontSize: 12, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "-0.5px" }}>{initials}</span>
      }
    </div>
  );
}

export default async function TournamentsPage(props: PageProps<"/tournaments">) {
  const params = (await props.searchParams) as { filter?: Filter; page?: string };
  const filter = params.filter ?? "running";
  const page   = Math.max(1, parseInt(params.page ?? "1"));

  const { groups, total } = await getData(filter, page);
  const totalPages = Math.ceil(total / PER_PAGE);

  return (
    <div>
      <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 20, color: "var(--text)" }}>
        Tournois CS2
      </h1>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, marginBottom: 24, borderBottom: "1px solid var(--border)" }}>
        {tabs.map(tab => (
          <Link key={tab.key} href={`/tournaments?filter=${tab.key}`} style={{
            fontSize: 13, fontWeight: 500, padding: "8px 14px",
            borderBottom: filter === tab.key ? "2px solid var(--accent)" : "2px solid transparent",
            color: filter === tab.key ? "var(--text)" : "var(--text-muted)",
            marginBottom: -1, transition: "color 0.15s",
          }}>
            {tab.label}
          </Link>
        ))}
      </div>

      {groups.length === 0 ? (
        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Aucun tournoi.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {groups.map(group => {
            const hasLive = group.tournaments.some(t => t.live_count > 0);
            return (
              <div key={group.league_name} style={{
                background: "var(--surface)", border: "1px solid var(--border)",
                borderRadius: 12, overflow: "hidden",
                borderLeft: hasLive ? "3px solid #f85149" : "3px solid transparent",
              }}>
                {/* League header */}
                <div style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "14px 16px",
                  borderBottom: "1px solid var(--border)",
                  background: "var(--surface-2)",
                }}>
                  <LeagueLogo name={group.league_name} logo={group.logo} />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>
                        {group.league_name}
                      </span>
                      {hasLive && (
                        <span style={{
                          fontSize: 9, fontWeight: 800, color: "#f85149",
                          background: "rgba(248,81,73,0.12)", padding: "2px 7px",
                          borderRadius: 20, letterSpacing: "0.08em",
                        }}>LIVE</span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                      {group.tournaments.length} tournoi{group.tournaments.length > 1 ? "s" : ""}
                      {group.location && (
                        <span style={{ color: "var(--text-dim)" }}> · {group.location}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tournament rows */}
                {group.tournaments.map((t, i) => {
                  const isLast = i === group.tournaments.length - 1;
                  const rel = relativeDate(t.begin_at);
                  const showLocation = t.location && t.location !== group.location;

                  return (
                    <Link key={t.id} href={`/tournaments/${t.slug}`} style={{
                      display: "flex", alignItems: "center", gap: 12,
                      padding: "12px 16px",
                      borderBottom: isLast ? "none" : "1px solid var(--border)",
                      textDecoration: "none", transition: "background 0.15s",
                    }} className="hover:bg-white/2">

                      {/* Tournament logo */}
                      <div style={{
                        width: 32, height: 32, flexShrink: 0,
                        background: "var(--bg)", borderRadius: 7,
                        display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
                      }}>
                        {t.logo_url
                          ? <img src={t.logo_url} alt="" style={{ width: 24, height: 24, objectFit: "contain" }} />
                          : <span style={{ fontSize: 9, fontWeight: 700, color: "var(--text-dim)" }}>
                              {t.name.slice(0, 2).toUpperCase()}
                            </span>
                        }
                      </div>

                      {/* Info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>
                            {t.name}
                          </span>
                          {t.tier && TIER_COLOR[t.tier] && (
                            <span style={{
                              fontSize: 9, fontWeight: 700, letterSpacing: "0.05em",
                              color: TIER_COLOR[t.tier],
                              background: TIER_COLOR[t.tier] + "18",
                              padding: "1px 6px", borderRadius: 20,
                            }}>
                              {TIER_LABEL[t.tier]}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 3, display: "flex", gap: 8, alignItems: "center" }}>
                          {t.live_count > 0 && (
                            <span style={{ color: "#f85149", fontWeight: 700 }}>
                              {t.live_count} en direct
                            </span>
                          )}
                          {t.live_count === 0 && t.upcoming_count > 0 && (
                            <span>{t.upcoming_count} à venir</span>
                          )}
                          {t.live_count === 0 && t.upcoming_count === 0 && t.total_matches > 0 && (
                            <span>{t.total_matches} matchs</span>
                          )}
                          {t.serie_name && <span>{t.serie_name}</span>}
                          {showLocation && <span>{t.location}</span>}
                        </div>
                      </div>

                      {/* Date */}
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        {rel && (
                          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", marginBottom: 1 }}>
                            {rel}
                          </div>
                        )}
                        <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
                          {formatDateRange(t.begin_at, t.end_at)}
                        </span>
                      </div>

                      <svg width="14" height="14" fill="none" viewBox="0 0 24 24" style={{ color: "var(--text-dim)", flexShrink: 0 }}>
                        <path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 28 }}>
          {page > 1 && (
            <Link href={`/tournaments?filter=${filter}&page=${page - 1}`} style={{
              padding: "6px 14px", borderRadius: 6, fontSize: 13, fontWeight: 500,
              background: "var(--surface)", border: "1px solid var(--border)",
              color: "var(--text-muted)", textDecoration: "none",
            }}>← Précédent</Link>
          )}

          {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
            <Link key={p} href={`/tournaments?filter=${filter}&page=${p}`} style={{
              width: 32, height: 32, borderRadius: 6, fontSize: 13, fontWeight: 600,
              display: "flex", alignItems: "center", justifyContent: "center",
              background: p === page ? "var(--accent)" : "var(--surface)",
              border: `1px solid ${p === page ? "var(--accent)" : "var(--border)"}`,
              color: p === page ? "#fff" : "var(--text-muted)",
              textDecoration: "none",
            }}>{p}</Link>
          ))}

          {page < totalPages && (
            <Link href={`/tournaments?filter=${filter}&page=${page + 1}`} style={{
              padding: "6px 14px", borderRadius: 6, fontSize: 13, fontWeight: 500,
              background: "var(--surface)", border: "1px solid var(--border)",
              color: "var(--text-muted)", textDecoration: "none",
            }}>Suivant →</Link>
          )}
        </div>
      )}
    </div>
  );
}
