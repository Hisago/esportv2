import { query, queryOne, type Match } from "@/lib/db";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { BracketMatch } from "@/components/BracketView";
import BracketView from "@/components/BracketView";

type Tournament = {
  id: number;
  name: string;
  slug: string;
  begin_at: string | null;
  end_at: string | null;
  logo_url: string | null;
  league_name: string | null;
  serie_name: string | null;
  location: string | null;
  has_bracket: number;
  tier: string | null;
  format: string | null;
};

type StandingRow = {
  team_name: string;
  team_logo: string | null;
  team_api_id: number;
  wins: number;
  losses: number;
};

async function getData(slug: string) {
  const tournament = await queryOne<Tournament>("SELECT * FROM Tournament WHERE slug = ?", [slug]);
  if (!tournament) return null;

  const [matches, standings] = await Promise.all([
    query<Match & BracketMatch>(`
      SELECT
        m.id, m.api_id, COALESCE(m.name, '') AS name, m.date, m.status, m.match_type, m.stage,
        m.score_team1, m.score_team2, m.winner_api_id,
        m.team1_api_id, m.team2_api_id,
        m.bracket_round,
        m.prev_match1_api_id, m.prev_match1_type,
        m.prev_match2_api_id, m.prev_match2_type,
        t1.name AS team1_name, t1.logo_url AS team1_logo,
        t2.name AS team2_name, t2.logo_url AS team2_logo,
        tr.name AS tournament_name, tr.logo_url AS tournament_logo
      FROM Match m
      JOIN Team t1 ON t1.id = m.team1_id
      JOIN Team t2 ON t2.id = m.team2_id
      LEFT JOIN Tournament tr ON tr.id = m.tournament_id
      WHERE m.tournament_id = ?
      ORDER BY m.date DESC
    `, [tournament.id]),
    query<StandingRow>(`
      SELECT
        t.name AS team_name,
        t.logo_url AS team_logo,
        t.api_id AS team_api_id,
        COUNT(CASE WHEN m.winner_api_id = t.api_id THEN 1 END) AS wins,
        COUNT(CASE WHEN m.winner_api_id IS NOT NULL AND m.winner_api_id != t.api_id THEN 1 END) AS losses
      FROM Match m
      JOIN Team t ON (t.id = m.team1_id OR t.id = m.team2_id)
      WHERE m.tournament_id = ? AND m.status = 'finished'
      GROUP BY t.id
      ORDER BY wins DESC, losses ASC
    `, [tournament.id]),
  ]);

  for (const s of standings) {
    s.wins = Number(s.wins);
    s.losses = Number(s.losses);
  }

  return { tournament, matches, standings };
}

function formatDateRange(begin: string | null, end: string | null) {
  if (!begin) return null;
  const b = new Date(begin);
  const e = end ? new Date(end) : null;
  const bStr = b.toLocaleDateString("fr-FR", { month: "short" });
  const eStr = e ? e.toLocaleDateString("fr-FR", { month: "short" }) : null;
  if (eStr && eStr !== bStr) return `${bStr} – ${eStr}`;
  return bStr;
}

function getTournamentStatus(begin: string | null, end: string | null): "live" | "upcoming" | "finished" {
  const now = Date.now();
  if (begin && new Date(begin).getTime() > now) return "upcoming";
  if (end && new Date(end).getTime() < now) return "finished";
  return "live";
}

function MatchRow({ match }: { match: Match & { bracket_round?: string | null } }) {
  const isFinished = match.status === "finished";
  const isLive = match.status === "running";
  const team1Won = match.winner_api_id === match.team1_api_id;
  const team2Won = match.winner_api_id === match.team2_api_id;

  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: "120px 1fr 90px 1fr 60px",
      alignItems: "center",
      gap: 12,
      padding: "12px 0",
      borderBottom: "1px solid var(--border)",
    }} className="last:border-0">
      <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.5 }}>
        {(match.bracket_round || match.stage) && (
          <div style={{ fontWeight: 500, marginBottom: 2 }}>{match.bracket_round || match.stage}</div>
        )}
        <div style={{ color: "var(--text-dim)" }}>
          {match.date ? new Date(match.date).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "flex-end", opacity: isFinished && !team1Won ? 0.35 : 1 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", textAlign: "right" }}>{match.team1_name}</span>
        <div style={{ width: 28, height: 28, background: "var(--surface-2)", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, overflow: "hidden" }}>
          {match.team1_logo
            ? <img src={match.team1_logo} alt="" style={{ width: 22, height: 22, objectFit: "contain" }} />
            : <span style={{ fontSize: 9, fontWeight: 700, color: "var(--text-muted)" }}>{match.team1_name?.slice(0, 2).toUpperCase()}</span>
          }
        </div>
      </div>

      <div style={{ textAlign: "center" }}>
        {isLive && <div style={{ fontSize: 10, fontWeight: 700, color: "var(--live)", marginBottom: 3, letterSpacing: "0.05em" }}>LIVE</div>}
        {isFinished ? (
          <span style={{ fontSize: 16, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
            <span style={{ color: team1Won ? "var(--win)" : "var(--text-muted)" }}>{match.score_team1 ?? 0}</span>
            <span style={{ color: "var(--text-dim)", margin: "0 4px" }}>–</span>
            <span style={{ color: team2Won ? "var(--win)" : "var(--text-muted)" }}>{match.score_team2 ?? 0}</span>
          </span>
        ) : (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.08em" }}>VS</div>
            {match.match_type && <div style={{ fontSize: 10, color: "var(--text-dim)" }}>{match.match_type}</div>}
          </div>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, opacity: isFinished && !team2Won ? 0.35 : 1 }}>
        <div style={{ width: 28, height: 28, background: "var(--surface-2)", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, overflow: "hidden" }}>
          {match.team2_logo
            ? <img src={match.team2_logo} alt="" style={{ width: 22, height: 22, objectFit: "contain" }} />
            : <span style={{ fontSize: 9, fontWeight: 700, color: "var(--text-muted)" }}>{match.team2_name?.slice(0, 2).toUpperCase()}</span>
          }
        </div>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{match.team2_name}</span>
      </div>

      <div style={{ textAlign: "right" }}>
        {match.status === "not_started" && <span style={{ fontSize: 10, color: "var(--text-dim)" }}>À venir</span>}
      </div>
    </div>
  );
}

const RANK_COLORS = ["#f0c040", "#a8b4c4", "#c07848"];
const RANK_BG = ["rgba(240,192,64,0.04)", "rgba(168,180,196,0.03)", "rgba(192,120,72,0.03)"];

export default async function TournamentPage(props: PageProps<"/tournaments/[slug]">) {
  const { slug } = await props.params;
  const { view = "standings" } = (await props.searchParams) as { view?: string };

  const data = await getData(slug);
  if (!data) notFound();

  const { tournament, matches, standings } = data;
  const hasBracket = tournament.has_bracket === 1 && matches.some(m => m.bracket_round);

  const live     = matches.filter(m => m.status === "running");
  const upcoming = matches.filter(m => m.status === "not_started");
  const finished = matches.filter(m => m.status === "finished");

  const status = getTournamentStatus(tournament.begin_at, tournament.end_at);
  const dateRange = formatDateRange(tournament.begin_at, tournament.end_at);

  const STATUS_LABEL: Record<string, string> = { live: "EN COURS", upcoming: "À VENIR", finished: "TERMINÉ" };
  const STATUS_COLOR: Record<string, string> = { live: "#3fb950", upcoming: "#388bfd", finished: "#7d8590" };

  const tabs = [
    { key: "standings", label: "Vue d'ensemble", sublabel: "CLASSEMENT" },
    { key: "list", label: "Saison régulière", sublabel: "MATCHS" },
    ...(hasBracket ? [{ key: "bracket", label: "Play-offs", sublabel: "BRACKET" }] : []),
  ];

  const activeView = tabs.find(t => t.key === view) ? view : "standings";

  // Compute rank accounting for ties
  const getRank = (i: number): number => {
    if (i === 0) return 1;
    const prev = standings[i - 1];
    const curr = standings[i];
    const prevRank = getRank(i - 1);
    return prev.wins === curr.wins && prev.losses === curr.losses ? prevRank : i + 1;
  };

  return (
    <div>
      {/* Back */}
      <Link href="/tournaments" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-muted)", marginBottom: 20, textDecoration: "none" }} className="hover:text-white">
        <svg width="14" height="14" fill="none" viewBox="0 0 24 24">
          <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Tournois
      </Link>

      {/* Hero banner */}
      <div style={{
        position: "relative",
        borderRadius: 16,
        overflow: "hidden",
        marginBottom: 2,
        minHeight: 220,
        background: "var(--surface)",
        border: "1px solid var(--border)",
        display: "flex",
        alignItems: "flex-end",
      }}>
        {/* Top accent line */}
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0, height: 3,
          background: `linear-gradient(90deg, ${STATUS_COLOR[status]}, ${STATUS_COLOR[status]}44, transparent)`,
        }} />

        {/* Background: large blurred logo */}
        {tournament.logo_url && (
          <div style={{ position: "absolute", inset: 0, display: "flex", justifyContent: "flex-end", alignItems: "center", overflow: "hidden", pointerEvents: "none" }}>
            <img src={tournament.logo_url} alt="" style={{
              height: "220%", width: "auto", objectFit: "contain",
              opacity: 0.07, filter: "blur(40px) saturate(0.3)",
              transform: "translateX(5%) translateY(-10%)",
            }} />
          </div>
        )}

        {/* Radial glow top-right */}
        <div style={{
          position: "absolute", inset: 0, pointerEvents: "none",
          background: `radial-gradient(ellipse 60% 80% at 85% 20%, ${STATUS_COLOR[status]}12 0%, transparent 65%)`,
        }} />

        {/* Main gradient: left opaque → right transparent */}
        <div style={{
          position: "absolute", inset: 0,
          background: "linear-gradient(100deg, var(--surface) 40%, rgba(16,20,26,0.7) 70%, transparent 100%)",
        }} />

        {/* Bottom fade */}
        <div style={{
          position: "absolute", bottom: 0, left: 0, right: 0, height: 100,
          background: "linear-gradient(to top, var(--surface) 20%, transparent)",
        }} />

        {/* Content row */}
        <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", flex: 1 }}>
          {/* Left: text */}
          <div style={{ padding: "40px 44px 36px", flex: 1, minWidth: 0 }}>
            {tournament.league_name && (
              <div style={{ fontSize: 11, fontWeight: 700, color: STATUS_COLOR[status], letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12, opacity: 0.85 }}>
                {tournament.league_name}{tournament.serie_name ? ` · ${tournament.serie_name}` : ""}
              </div>
            )}
            <h1 style={{ fontSize: 48, fontWeight: 900, color: "var(--text)", letterSpacing: "-2px", marginBottom: 20, lineHeight: 1.0 }}>
              {tournament.name}
            </h1>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{
                fontSize: 11, fontWeight: 700, letterSpacing: "0.1em",
                padding: "5px 12px", borderRadius: 6,
                background: STATUS_COLOR[status] + "22",
                color: STATUS_COLOR[status],
                border: `1px solid ${STATUS_COLOR[status]}55`,
              }}>
                {STATUS_LABEL[status]}
              </span>
              {dateRange && (
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)" }}>
                  <svg width="13" height="13" fill="none" viewBox="0 0 24 24">
                    <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.8"/>
                    <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                  </svg>
                  {dateRange}
                </span>
              )}
              {tournament.location && (
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)" }}>
                  <svg width="13" height="13" fill="none" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8"/>
                    <path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" stroke="currentColor" strokeWidth="1.8"/>
                  </svg>
                  {tournament.location.toUpperCase()}
                </span>
              )}
            </div>
          </div>

          {/* Right: logo with glow ring */}
          {tournament.logo_url && (
            <div style={{
              flexShrink: 0, paddingRight: 48, paddingBottom: 36,
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <div style={{
                width: 120, height: 120,
                borderRadius: "50%",
                background: `radial-gradient(circle, ${STATUS_COLOR[status]}18 0%, transparent 70%)`,
                border: `1px solid ${STATUS_COLOR[status]}33`,
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: `0 0 40px ${STATUS_COLOR[status]}22, 0 8px 32px rgba(0,0,0,0.5)`,
              }}>
                <img src={tournament.logo_url} alt="" style={{
                  width: 80, height: 80, objectFit: "contain",
                  filter: `drop-shadow(0 2px 16px ${STATUS_COLOR[status]}44)`,
                }} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 0, marginBottom: 28, borderBottom: "1px solid var(--border)" }}>
        {tabs.map(tab => {
          const isActive = activeView === tab.key;
          return (
            <Link key={tab.key} href={`/tournaments/${slug}?view=${tab.key}`} style={{
              display: "flex", flexDirection: "column", gap: 3,
              padding: "14px 28px 16px",
              position: "relative",
              textDecoration: "none",
              borderBottom: isActive ? "2px solid var(--accent)" : "2px solid transparent",
              marginBottom: -1,
            }}>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: isActive ? "var(--accent)" : "var(--text-dim)", textTransform: "uppercase" }}>
                {tab.sublabel}
              </span>
              <span style={{ fontSize: 15, fontWeight: 700, color: isActive ? "var(--text)" : "var(--text-muted)" }}>
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Content */}
      {activeView === "bracket" && hasBracket ? (
        <BracketView matches={matches} />

      ) : activeView === "standings" ? (
        standings.length > 0 ? (
          <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
            {/* Header */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "64px 1fr 200px 200px",
              padding: "11px 24px",
              borderBottom: "1px solid var(--border)",
              background: "var(--surface-2)",
            }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.08em" }}>#</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.08em" }}>Équipe</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.08em", textAlign: "center" }}>Victoires / Défaites</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.08em", textAlign: "center" }}>Win rate</div>
            </div>

            {/* Rows */}
            {standings.map((row, i) => {
              const total = row.wins + row.losses;
              const pct = total > 0 ? Math.round((row.wins / total) * 100) : 0;
              const rank = getRank(i);
              const rankColor = rank <= 3 ? RANK_COLORS[rank - 1] : null;
              const rowBg = rank <= 3 ? RANK_BG[rank - 1] : "transparent";
              const prevRank = i > 0 ? getRank(i - 1) : 0;
              const showRank = rank !== prevRank;

              return (
                <div key={row.team_api_id} style={{
                  display: "grid",
                  gridTemplateColumns: "64px 1fr 200px 200px",
                  alignItems: "center",
                  padding: "16px 24px",
                  borderBottom: i < standings.length - 1 ? "1px solid var(--border)" : "none",
                  borderLeft: rankColor ? `3px solid ${rankColor}` : "3px solid transparent",
                  background: rowBg,
                }}>
                  {/* Rank */}
                  <div style={{
                    fontSize: 18, fontWeight: 800,
                    color: rankColor ?? "var(--text-muted)",
                    fontVariantNumeric: "tabular-nums",
                    paddingLeft: 2,
                  }}>
                    {showRank ? rank : ""}
                  </div>

                  {/* Team */}
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{
                      width: 40, height: 40,
                      background: "var(--surface-2)", borderRadius: 8,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      overflow: "hidden", flexShrink: 0,
                      boxShadow: rankColor ? `0 0 0 1px ${rankColor}30` : "none",
                    }}>
                      {row.team_logo
                        ? <img src={row.team_logo} alt="" style={{ width: 32, height: 32, objectFit: "contain" }} />
                        : <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>{row.team_name.slice(0, 2).toUpperCase()}</span>
                      }
                    </div>
                    <span style={{ fontSize: 16, fontWeight: 700, color: "var(--text)" }}>{row.team_name}</span>
                  </div>

                  {/* W/L */}
                  <div style={{ textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
                    <span style={{ fontSize: 18, fontWeight: 800, color: "var(--win)" }}>{row.wins}</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text-dim)", margin: "0 8px" }}>V</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text-dim)", margin: "0 8px 0 0" }}>D</span>
                    <span style={{ fontSize: 18, fontWeight: 800, color: row.losses > 0 ? "var(--loss)" : "var(--text-muted)" }}>{row.losses}</span>
                  </div>

                  {/* Win rate */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 18, fontWeight: 800, color: pct >= 50 ? "var(--text)" : "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                      {total === 0 ? "—" : `${pct} %`}
                    </span>
                    {total > 0 && (
                      <div style={{ width: 80, height: 3, background: "var(--surface-2)", borderRadius: 99, overflow: "hidden" }}>
                        <div style={{
                          width: `${pct}%`, height: "100%", borderRadius: 99,
                          background: pct >= 50 ? "var(--win)" : "var(--loss)",
                        }} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ padding: "60px 0", textAlign: "center" }}>
            <p style={{ fontSize: 14, color: "var(--text-muted)" }}>Aucun résultat disponible pour ce tournoi.</p>
          </div>
        )

      ) : (
        <>
          {[
            { title: "En direct", list: live, color: "#f85149" },
            { title: "À venir", list: upcoming, color: "var(--accent)" },
            { title: "Résultats", list: finished, color: "var(--text-muted)" },
          ].map(({ title, list, color }) => list.length > 0 && (
            <section key={title} style={{ marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <div style={{ width: 3, height: 14, background: color, borderRadius: 2 }} />
                <h2 style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em" }}>{title}</h2>
                <span style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", background: "var(--surface-2)", padding: "2px 7px", borderRadius: 20 }}>{list.length}</span>
              </div>
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "0 16px" }}>
                {list.map(m => <MatchRow key={m.id} match={m} />)}
              </div>
            </section>
          ))}
          {matches.length === 0 && (
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Aucun match pour ce tournoi.</p>
          )}
        </>
      )}
    </div>
  );
}
