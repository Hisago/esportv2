import { query } from "@/lib/db";
import { GAMES, type GameSlug } from "@/lib/games";
import Link from "next/link";
import CollapsibleGroup from "@/components/CollapsibleGroup";

type MatchRow = {
  id: number;
  date: string | null;
  status: string;
  match_type: string | null;
  stage: string | null;
  score_team1: number | null;
  score_team2: number | null;
  winner_api_id: number | null;
  team1_api_id: number;
  team2_api_id: number;
  bracket_round: string | null;
  team1_name: string;
  team1_logo: string | null;
  team2_name: string;
  team2_logo: string | null;
  tournament_name: string;
  tournament_logo: string | null;
  tournament_slug: string | null;
  tournament_tier: string | null;
  league_name: string | null;
  serie_name: string | null;
  game_slug: string;
};

async function getTodayMatches(): Promise<{ live: MatchRow[]; upcoming: MatchRow[]; recent: MatchRow[] }> {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const baseQuery = `
    SELECT
      m.id, m.date, m.status, m.match_type, m.stage,
      m.score_team1, m.score_team2, m.winner_api_id,
      m.team1_api_id, m.team2_api_id, m.bracket_round,
      t1.name AS team1_name, t1.logo_url AS team1_logo,
      t2.name AS team2_name, t2.logo_url AS team2_logo,
      tr.name AS tournament_name, tr.logo_url AS tournament_logo,
      tr.slug AS tournament_slug, tr.tier AS tournament_tier,
      tr.league_name AS league_name, tr.serie_name AS serie_name,
      g.slug AS game_slug
    FROM Match m
    JOIN Team t1 ON t1.id = m.team1_id
    JOIN Team t2 ON t2.id = m.team2_id
    JOIN Tournament tr ON tr.id = m.tournament_id
    JOIN Game g ON g.id = tr.game_id
    WHERE m.status = ?
    ORDER BY m.date ASC
  `;

  const todayQuery = `
    SELECT
      m.id, m.date, m.status, m.match_type, m.stage,
      m.score_team1, m.score_team2, m.winner_api_id,
      m.team1_api_id, m.team2_api_id, m.bracket_round,
      t1.name AS team1_name, t1.logo_url AS team1_logo,
      t2.name AS team2_name, t2.logo_url AS team2_logo,
      tr.name AS tournament_name, tr.logo_url AS tournament_logo,
      tr.slug AS tournament_slug, tr.tier AS tournament_tier,
      tr.league_name AS league_name, tr.serie_name AS serie_name,
      g.slug AS game_slug
    FROM Match m
    JOIN Team t1 ON t1.id = m.team1_id
    JOIN Team t2 ON t2.id = m.team2_id
    JOIN Tournament tr ON tr.id = m.tournament_id
    JOIN Game g ON g.id = tr.game_id
    WHERE m.status = ? AND m.date >= ? AND m.date <= ?
    ORDER BY m.date ASC
  `;

  const [live, upcoming, recent] = await Promise.all([
    query<MatchRow>(baseQuery, ["running"]),
    query<MatchRow>(todayQuery, ["not_started", todayStart.toISOString(), todayEnd.toISOString()]),
    query<MatchRow>(todayQuery.replace("ASC", "DESC"), ["finished", todayStart.toISOString(), todayEnd.toISOString()]),
  ]);

  return { live, upcoming, recent };
}

type Group = {
  game_slug: string;
  league_name: string;
  serie_name: string | null;
  logo: string | null;
  tier: string | null;
  tournament_slug: string | null;
  matches: MatchRow[];
};

function groupMatches(matches: MatchRow[]): Group[] {
  const map = new Map<string, Group>();
  for (const m of matches) {
    const league = m.league_name ?? m.tournament_name ?? "Autre";
    const key = `${m.game_slug}::${league}`;
    if (!map.has(key)) map.set(key, {
      game_slug: m.game_slug,
      league_name: league,
      serie_name: m.serie_name,
      logo: m.tournament_logo,
      tier: m.tournament_tier,
      tournament_slug: m.tournament_slug,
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

const GAME_CONFIG: Record<string, { label: string; color: string; abbrev: string }> = {
  "counter-strike": { label: "CS2",              color: "#f0a500", abbrev: "CS2" },
  "league-of-legends": { label: "League of Legends", color: "#c69b3a", abbrev: "LoL" },
};

function GameBadge({ gameSlug }: { gameSlug: string }) {
  const cfg = GAME_CONFIG[gameSlug];
  if (!cfg) return null;
  return (
    <div style={{
      display: "inline-flex", alignItems: "center",
      fontSize: 11, fontWeight: 800, letterSpacing: "0.04em",
      color: cfg.color, background: cfg.color + "18",
      border: `1px solid ${cfg.color}33`,
      padding: "3px 9px", borderRadius: 20,
    }}>
      {cfg.abbrev}
    </div>
  );
}

function TeamLogo({ logo, name, size = 44 }: { logo: string | null; name: string; size?: number }) {
  return (
    <div style={{
      width: size, height: size, flexShrink: 0,
      background: "var(--surface-2)", borderRadius: 10,
      display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
    }}>
      {logo
        ? <img src={logo} alt="" style={{ width: size - 12, height: size - 12, objectFit: "contain" }} />
        : <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)" }}>{name.slice(0, 2).toUpperCase()}</span>
      }
    </div>
  );
}

function MatchItem({ match, live = false }: { match: MatchRow; live?: boolean }) {
  const isFinished = match.status === "finished";
  const t1Won = isFinished && match.winner_api_id === match.team1_api_id;
  const t2Won = isFinished && match.winner_api_id === match.team2_api_id;
  const label = match.bracket_round ?? match.stage ?? null;
  const timeLabel = live ? null : isFinished
    ? formatDateFull(match.date)
    : formatTime(match.date);

  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: "1fr 130px 1fr",
      alignItems: "center",
      gap: 12,
      padding: "18px 22px",
      background: live ? "rgba(248,81,73,0.03)" : "transparent",
    }}>
      {/* Team 1 */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "flex-end", opacity: isFinished && !t1Won ? 0.35 : 1 }}>
        <span style={{
          fontSize: 16, fontWeight: t1Won ? 800 : 500,
          color: t1Won ? "var(--text)" : "var(--text-muted)",
          textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        }}>{match.team1_name}</span>
        <TeamLogo logo={match.team1_logo} name={match.team1_name} />
      </div>

      {/* Centre */}
      <div style={{ textAlign: "center" }}>
        {isFinished ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <span style={{ fontSize: 28, fontWeight: 900, fontVariantNumeric: "tabular-nums", color: t1Won ? "var(--win)" : "var(--text-muted)", lineHeight: 1 }}>
              {match.score_team1 ?? 0}
            </span>
            <span style={{ fontSize: 16, color: "var(--text-dim)", fontWeight: 300 }}>–</span>
            <span style={{ fontSize: 28, fontWeight: 900, fontVariantNumeric: "tabular-nums", color: t2Won ? "var(--win)" : "var(--text-muted)", lineHeight: 1 }}>
              {match.score_team2 ?? 0}
            </span>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: live ? 12 : 13, fontWeight: 700, color: live ? "#f85149" : "var(--text-dim)", letterSpacing: "0.08em" }}>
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

      {/* Team 2 */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, opacity: isFinished && !t2Won ? 0.35 : 1 }}>
        <TeamLogo logo={match.team2_logo} name={match.team2_name} />
        <span style={{
          fontSize: 16, fontWeight: t2Won ? 800 : 500,
          color: t2Won ? "var(--text)" : "var(--text-muted)",
          whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        }}>{match.team2_name}</span>
      </div>
    </div>
  );
}

function GroupCard({ group, live = false }: { group: Group; live?: boolean }) {
  const gameSlug = (Object.entries(GAMES) as [GameSlug, typeof GAMES[GameSlug]][])
    .find(([, v]) => v.dbSlug === group.game_slug)?.[0];

  return (
    <div style={{
      background: "var(--surface)",
      border: `1px solid ${live ? "rgba(248,81,73,0.35)" : "var(--border)"}`,
      borderRadius: 14, overflow: "hidden",
    }}>
      <CollapsibleGroup
        defaultOpen
        header={
          <div style={{
            display: "flex", alignItems: "center", gap: 10,
            padding: "12px 44px 12px 18px",
            borderBottom: "1px solid var(--border)",
            background: live ? "rgba(248,81,73,0.06)" : "var(--surface-2)",
          }}>
            {live && <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#f85149", flexShrink: 0, boxShadow: "0 0 8px #f85149" }} />}
            {group.logo && (
              <div style={{ width: 28, height: 28, background: "var(--bg)", borderRadius: 7, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", flexShrink: 0 }}>
                <img src={group.logo} alt="" style={{ width: 22, height: 22, objectFit: "contain" }} />
              </div>
            )}
            {group.tier && TIER_COLOR[group.tier] && (
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: TIER_COLOR[group.tier], flexShrink: 0, display: "inline-block" }} />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: live ? "#ff7b73" : "var(--text)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {group.league_name}
              </div>
              {group.serie_name && (
                <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 1 }}>{group.serie_name}</div>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              {live && (
                <span style={{ fontSize: 11, fontWeight: 800, color: "#f85149", background: "rgba(248,81,73,0.15)", padding: "3px 9px", borderRadius: 20, letterSpacing: "0.08em" }}>LIVE</span>
              )}
              <GameBadge gameSlug={group.game_slug} />
              {gameSlug && group.tournament_slug && (
                <Link href={`/${gameSlug}/tournaments/${group.tournament_slug}`} style={{ fontSize: 12, color: "var(--text-dim)", textDecoration: "none" }} className="hover:text-white">
                  Voir →
                </Link>
              )}
            </div>
          </div>
        }
      >
        {/* Matches */}
        {group.matches.map((m, i) => (
          <div key={m.id} style={{ borderBottom: i < group.matches.length - 1 ? "1px solid var(--border)" : "none" }}>
            <MatchItem match={m} live={live} />
          </div>
        ))}
      </CollapsibleGroup>
    </div>
  );
}

function SectionTitle({ children, count, accent }: { children: React.ReactNode; count?: number; accent?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
      <div style={{ width: 3, height: 18, background: accent ?? "var(--accent)", borderRadius: 2 }} />
      <h2 style={{ fontSize: 14, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
        {children}
      </h2>
      {count !== undefined && count > 0 && (
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", background: "var(--surface-2)", padding: "2px 9px", borderRadius: 20 }}>
          {count}
        </span>
      )}
    </div>
  );
}

export default async function HomePage() {
  const { live, upcoming, recent } = await getTodayMatches();
  const liveGroups     = groupMatches(live);
  const upcomingGroups = groupMatches(upcoming);
  const recentGroups   = groupMatches(recent);

  const today = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  const games = new Set([...live, ...upcoming, ...recent].map(m => m.game_slug)).size;

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "32px 24px", display: "flex", flexDirection: "column", gap: 36 }}>

      {/* Hero header */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "var(--text)", marginBottom: 4, letterSpacing: "-0.3px" }}>Aujourd'hui</h1>
          <p style={{ fontSize: 14, color: "var(--text-muted)" }}>{today}</p>
        </div>

        {/* Stats pills */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {live.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, background: "rgba(248,81,73,0.1)", border: "1px solid rgba(248,81,73,0.25)", borderRadius: 20, padding: "6px 14px" }}>
              <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#f85149", boxShadow: "0 0 6px #f85149" }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: "#f85149" }}>{live.length} en direct</span>
            </div>
          )}
          <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 20, padding: "6px 14px" }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>{upcoming.length + recent.length} matchs</span>
          </div>
          <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 20, padding: "6px 14px" }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>{games} jeu{games > 1 ? "x" : ""}</span>
          </div>
        </div>
      </div>

      {/* LIVE */}
      {liveGroups.length > 0 && (
        <section>
          <SectionTitle count={live.length} accent="#f85149">En direct</SectionTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {liveGroups.map(g => <GroupCard key={`${g.game_slug}::${g.league_name}`} group={g} live />)}
          </div>
        </section>
      )}

      {/* À venir */}
      <section>
        <SectionTitle count={upcoming.length}>Matchs du jour</SectionTitle>
        {upcomingGroups.length === 0
          ? <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Aucun match prévu aujourd'hui.</p>
          : <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {upcomingGroups.map(g => <GroupCard key={`${g.game_slug}::${g.league_name}`} group={g} />)}
            </div>
        }
      </section>

      {/* Résultats */}
      <section>
        <SectionTitle count={recent.length}>Résultats du jour</SectionTitle>
        {recentGroups.length === 0
          ? <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Aucun résultat aujourd'hui.</p>
          : <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {recentGroups.map(g => <GroupCard key={`${g.game_slug}::${g.league_name}`} group={g} />)}
            </div>
        }
      </section>
    </div>
  );
}
