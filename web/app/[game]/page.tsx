import { query, type Match } from "@/lib/db";
import { GAMES, isValidGame } from "@/lib/games";
import { notFound } from "next/navigation";
import Link from "next/link";
import MatchesTabs from "@/components/MatchesTabs";

type MatchEx = Match & {
  bracket_round: string | null;
  tournament_slug: string | null;
  tournament_tier: string | null;
  league_name: string | null;
  serie_name: string | null;
};

async function getMatches(dbSlug: string): Promise<{ live: MatchEx[]; upcoming: MatchEx[]; recent: MatchEx[] }> {
  const sql = `
    SELECT
      m.id, m.api_id, m.date, m.status, m.match_type, m.stage,
      m.score_team1, m.score_team2, m.winner_api_id,
      m.team1_api_id, m.team2_api_id, m.bracket_round,
      t1.name AS team1_name, t1.logo_url AS team1_logo,
      t2.name AS team2_name, t2.logo_url AS team2_logo,
      tr.name AS tournament_name, tr.logo_url AS tournament_logo,
      tr.slug AS tournament_slug, tr.tier AS tournament_tier,
      tr.league_name AS league_name, tr.serie_name AS serie_name
    FROM Match m
    JOIN Team t1 ON t1.id = m.team1_id
    JOIN Team t2 ON t2.id = m.team2_id
    JOIN Tournament tr ON tr.id = m.tournament_id
    JOIN Game g ON g.id = tr.game_id
    WHERE g.slug = ? AND m.status = ?
    ORDER BY m.date ASC
    LIMIT 40
  `;

  const [live, upcoming, recent] = await Promise.all([
    query<MatchEx>(sql, [dbSlug, "running"]),
    query<MatchEx>(sql, [dbSlug, "not_started"]),
    query<MatchEx>(sql.replace("ASC", "DESC"), [dbSlug, "finished"]),
  ]);

  return { live, upcoming, recent };
}

type TGroup = {
  name: string;
  logo: string | null;
  slug: string | null;
  tier: string | null;
  serie_name: string | null;
  matches: MatchEx[];
};

function groupByLeague(matches: MatchEx[]): TGroup[] {
  const map = new Map<string, TGroup>();
  for (const m of matches) {
    // Group by league; fall back to tournament slug so distinct tournaments don't merge
    const key = m.league_name ?? m.tournament_slug ?? m.tournament_name ?? "Autre";
    if (!map.has(key)) map.set(key, {
      name: m.league_name ?? m.tournament_name ?? "Autre",
      logo: m.tournament_logo,
      slug: m.tournament_slug,
      tier: m.tournament_tier,
      serie_name: m.serie_name,
      matches: [],
    });
    map.get(key)!.matches.push(m);
  }
  return [...map.values()];
}

function formatTime(dateStr: string | null) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function formatDay(dateStr: string | null) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  const today = new Date();
  const tomorrow = new Date(); tomorrow.setDate(today.getDate() + 1);
  if (d.toDateString() === today.toDateString()) return "Aujourd'hui";
  if (d.toDateString() === tomorrow.toDateString()) return "Demain";
  return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
}

function formatDateFull(dateStr: string | null) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return `Aujourd'hui · ${formatTime(dateStr)}`;
  if (d.toDateString() === yesterday.toDateString()) return `Hier · ${formatTime(dateStr)}`;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

const TIER_COLOR: Record<string, string> = {
  s: "#f0a500", a: "#388bfd", b: "#3fb950", c: "#7d8590",
};

function TeamLogo({ logo, name, size = 38 }: { logo: string | null; name: string; size?: number }) {
  return (
    <div style={{
      width: size, height: size, flexShrink: 0,
      background: "var(--surface-2)", borderRadius: 8,
      display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
    }}>
      {logo
        ? <img src={logo} alt="" style={{ width: size - 10, height: size - 10, objectFit: "contain" }} />
        : <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-dim)" }}>{name.slice(0, 2).toUpperCase()}</span>
      }
    </div>
  );
}

function MatchRow({ match, live = false }: { match: MatchEx; live?: boolean }) {
  const isFinished = match.status === "finished";
  const t1Won = isFinished && match.winner_api_id === match.team1_api_id;
  const t2Won = isFinished && match.winner_api_id === match.team2_api_id;
  const label = match.bracket_round ?? match.stage ?? null;

  const timeLabel = live
    ? null
    : isFinished
      ? formatDateFull(match.date)
      : `${formatDay(match.date)} · ${formatTime(match.date)}`;

  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: "1fr 120px 1fr",
      alignItems: "center",
      gap: 12,
      padding: "16px 20px",
      background: live ? "rgba(248,81,73,0.03)" : "transparent",
    }}>
      {/* Team 1 — aligné à droite */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "flex-end", opacity: isFinished && !t1Won ? 0.38 : 1 }}>
        <span style={{
          fontSize: 16, fontWeight: t1Won ? 800 : 500,
          color: t1Won ? "var(--text)" : "var(--text-muted)",
          textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        }}>
          {match.team1_name}
        </span>
        <TeamLogo logo={match.team1_logo} name={match.team1_name} size={40} />
      </div>

      {/* Centre — score ou VS */}
      <div style={{ textAlign: "center" }}>
        {isFinished ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <span style={{ fontSize: 26, fontWeight: 900, fontVariantNumeric: "tabular-nums", color: t1Won ? "var(--win)" : "var(--text-muted)", lineHeight: 1 }}>
              {match.score_team1 ?? 0}
            </span>
            <span style={{ fontSize: 16, color: "var(--text-dim)", fontWeight: 300 }}>–</span>
            <span style={{ fontSize: 26, fontWeight: 900, fontVariantNumeric: "tabular-nums", color: t2Won ? "var(--win)" : "var(--text-muted)", lineHeight: 1 }}>
              {match.score_team2 ?? 0}
            </span>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: live ? 12 : 14, fontWeight: 700, color: live ? "#f85149" : "var(--text-dim)", letterSpacing: "0.06em" }}>
              {live ? "LIVE" : "VS"}
            </div>
            {match.match_type && (
              <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 2 }}>{match.match_type}</div>
            )}
          </div>
        )}
        {(label || timeLabel) && (
          <div style={{ marginTop: 5, fontSize: 11, color: "var(--text-dim)", lineHeight: 1.4 }}>
            {label && <div style={{ fontWeight: 600, color: "var(--text-muted)" }}>{label}</div>}
            {timeLabel && <div>{timeLabel}</div>}
          </div>
        )}
      </div>

      {/* Team 2 — aligné à gauche */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, opacity: isFinished && !t2Won ? 0.38 : 1 }}>
        <TeamLogo logo={match.team2_logo} name={match.team2_name} size={40} />
        <span style={{
          fontSize: 16, fontWeight: t2Won ? 800 : 500,
          color: t2Won ? "var(--text)" : "var(--text-muted)",
          whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        }}>
          {match.team2_name}
        </span>
      </div>
    </div>
  );
}

function TournamentGroup({ group, game, live = false }: { group: TGroup; game: string; live?: boolean }) {
  return (
    <div style={{
      background: "var(--surface)",
      border: `1px solid ${live ? "rgba(248,81,73,0.3)" : "var(--border)"}`,
      borderRadius: 12, overflow: "hidden",
    }}>
      {/* Header */}
      <div style={{
        display: "flex", alignItems: "center", gap: 10,
        padding: "10px 16px",
        borderBottom: "1px solid var(--border)",
        background: live ? "rgba(248,81,73,0.06)" : "var(--surface-2)",
      }}>
        {/* Live pulse */}
        {live && (
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#f85149", flexShrink: 0, boxShadow: "0 0 6px #f85149" }} />
        )}

        {group.logo && (
          <img src={group.logo} alt="" style={{ width: 18, height: 18, objectFit: "contain", opacity: 0.9, flexShrink: 0 }} />
        )}

        {group.tier && TIER_COLOR[group.tier] && (
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: TIER_COLOR[group.tier], flexShrink: 0, display: "inline-block" }} />
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: live ? "#ff7b73" : "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              {group.name}
            </span>
            {group.serie_name && (
              <span style={{ fontSize: 12, color: "var(--text-dim)" }}>· {group.serie_name}</span>
            )}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {live && (
            <span style={{
              fontSize: 11, fontWeight: 800, color: "#f85149",
              background: "rgba(248,81,73,0.15)", padding: "2px 8px",
              borderRadius: 20, letterSpacing: "0.08em",
            }}>LIVE</span>
          )}
          <span style={{ fontSize: 12, color: "var(--text-dim)" }}>
            {group.matches.length} match{group.matches.length > 1 ? "s" : ""}
          </span>
        </div>
      </div>

      {/* Rows */}
      {group.matches.map((m, i) => (
        <div key={m.id} style={{ borderBottom: i < group.matches.length - 1 ? "1px solid var(--border)" : "none" }}>
          <MatchRow match={m} live={live} />
        </div>
      ))}
    </div>
  );
}

function SectionTitle({ children, count, accent }: { children: React.ReactNode; count?: number; accent?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
      <div style={{ width: 3, height: 16, background: accent ?? "var(--accent)", borderRadius: 2 }} />
      <h2 style={{ fontSize: 14, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
        {children}
      </h2>
      {count !== undefined && count > 0 && (
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", background: "var(--surface-2)", padding: "2px 8px", borderRadius: 20 }}>
          {count}
        </span>
      )}
    </div>
  );
}

export default async function MatchesPage(props: PageProps<"/[game]">) {
  const { game } = await props.params;
  if (!isValidGame(game)) notFound();

  const { dbSlug } = GAMES[game];
  const { live, upcoming, recent } = await getMatches(dbSlug);
  const liveGroups     = groupByLeague(live);
  const upcomingGroups = groupByLeague(upcoming);
  const recentGroups   = groupByLeague(recent);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 36 }}>

      {/* LIVE */}
      {live.length > 0 && (
        <section>
          <SectionTitle count={live.length} accent="#f85149">En direct</SectionTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {liveGroups.map(g => <TournamentGroup key={g.slug ?? g.name} group={g} game={game} live />)}
          </div>
        </section>
      )}

      {/* À venir / Résultats — swipeable */}
      <MatchesTabs
        upcomingCount={upcoming.length}
        recentCount={recent.length}
        upcomingContent={
          upcomingGroups.length === 0
            ? <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Aucun match à venir.</p>
            : <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {upcomingGroups.map(g => <TournamentGroup key={g.slug ?? g.name} group={g} game={game} />)}
              </div>
        }
        recentContent={
          recentGroups.length === 0
            ? <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Aucun résultat récent.</p>
            : <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {recentGroups.map(g => <TournamentGroup key={g.slug ?? g.name} group={g} game={game} />)}
              </div>
        }
      />
    </div>
  );
}
