import { query, queryOne } from "@/lib/db";
import { notFound } from "next/navigation";
import Link from "next/link";
import CollapsibleGroup from "@/components/CollapsibleGroup";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Team = {
  id: number;
  api_id: number;
  name: string;
  slug: string;
  acronym: string | null;
  logo_url: string | null;
  game_slug: string;
  rank: number | null;
  points: number | null;
  region: string | null;
};

type Player = {
  id: number;
  nickname: string;
  first_name: string | null;
  last_name: string | null;
  nationality: string | null;
  image_url: string | null;
  role: string | null;
  game_slug: string;
  team_id: number;
  team_name: string;
};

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

type Tab = "results" | "upcoming" | "live";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const TIER_COLOR: Record<string, string> = {
  s: "#f0a500", a: "#388bfd", b: "#3fb950", c: "#7d8590",
};

const GAME_CONFIG: Record<string, { label: string; color: string }> = {
  "counter-strike":    { label: "CS2",               color: "#f0a500" },
  "league-of-legends": { label: "League of Legends", color: "#c69b3a" },
  "rocket-league":     { label: "Rocket League",     color: "#00a8e8" },
  "valorant":          { label: "Valorant",          color: "#ff4655" },
};

const REGION_LABEL: Record<string, string> = {
  europe: "Europe", americas: "Amériques", asia: "Asie",
  oceania: "Océanie", cis: "CIS",
};

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

async function getData(slug: string) {
  const primary = await queryOne<Team>(`
    SELECT t.id, t.api_id, t.name, t.slug, t.acronym, t.logo_url,
           g.slug AS game_slug, r.rank, r.points, r.region
    FROM Team t
    JOIN Game g ON g.id = t.game_id
    LEFT JOIN Ranking r ON r.team_id = t.id AND r.game_id = t.game_id
    WHERE t.slug = ?
    LIMIT 1
  `, [slug]);

  if (!primary) return null;

  const IGNORE_WORDS_SQL = ["team", "esports", "gaming", "club", "esport", "the"];
  const orgWord = (name: string): string | null => {
    const words = name.toLowerCase().split(/[\s\-_.]+/);
    const sig = words.find(w => w.length >= 4 && !IGNORE_WORDS_SQL.includes(w) && !/^\d+$/.test(w));
    return sig ?? null;
  };
  const primaryOrgWord = orgWord(primary.name);

  const others = await query<Team>(`
    SELECT t.id, t.api_id, t.name, t.slug, t.acronym, t.logo_url,
           g.slug AS game_slug, r.rank, r.points, r.region
    FROM Team t
    JOIN Game g ON g.id = t.game_id
    LEFT JOIN Ranking r ON r.team_id = t.id AND r.game_id = t.game_id
    WHERE t.id != ?
      AND (
        t.name = ?
        OR (? IS NOT NULL AND ? != '' AND t.acronym = ?)
        OR (? IS NOT NULL AND LOWER(t.name) LIKE '%' || ? || '%')
      )
  `, [
    primary.id,
    primary.name,
    primary.acronym, primary.acronym, primary.acronym,
    primaryOrgWord, primaryOrgWord ?? "",
  ]);

  const allTeams = [primary, ...others];
  const allIds = allTeams.map(t => t.id);
  const allApiIds = new Set(allTeams.map(t => t.api_id));

  const ph = allIds.map(() => "?").join(",");
  const [players, matches] = await Promise.all([
    query<Player>(`
      SELECT p.id, p.nickname, p.first_name, p.last_name, p.nationality, p.image_url, p.role,
             g.slug AS game_slug, t.id AS team_id, t.name AS team_name
      FROM Player p
      JOIN Team t ON t.id = p.team_id
      JOIN Game g ON g.id = t.game_id
      WHERE p.team_id IN (${ph})
      ORDER BY g.slug ASC, t.name ASC, CASE WHEN p.role = 'coach' THEN 1 ELSE 0 END, p.nickname ASC
    `, allIds),
    query<MatchRow>(`
      SELECT
        m.id, m.date, m.status, m.match_type, m.stage,
        m.score_team1, m.score_team2, m.winner_api_id,
        m.team1_api_id, m.team2_api_id, m.bracket_round,
        t1.name AS team1_name, t1.logo_url AS team1_logo,
        t2.name AS team2_name, t2.logo_url AS team2_logo,
        tr.name AS tournament_name, tr.logo_url AS tournament_logo,
        tr.slug AS tournament_slug, tr.tier AS tournament_tier,
        tr.league_name, tr.serie_name,
        g.slug AS game_slug
      FROM Match m
      JOIN Team t1 ON t1.id = m.team1_id
      JOIN Team t2 ON t2.id = m.team2_id
      JOIN Tournament tr ON tr.id = m.tournament_id
      JOIN Game g ON g.id = tr.game_id
      WHERE m.team1_id IN (${ph}) OR m.team2_id IN (${ph})
      ORDER BY m.date DESC
    `, [...allIds, ...allIds]),
  ]);

  const seen = new Set<number>();
  const uniqueMatches = matches.filter(m => {
    if (seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  });

  const live     = uniqueMatches.filter(m => m.status === "running");
  const upcoming = uniqueMatches.filter(m => m.status === "not_started");
  const results  = uniqueMatches.filter(m => m.status === "finished");

  return { primary, allTeams, allApiIds, players, live, upcoming, results };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function FlagImg({ code, size = 16 }: { code: string | null; size?: number }) {
  if (!code || code.length !== 2) return null;
  return (
    <img
      src={`https://flagcdn.com/w40/${code.toLowerCase()}.png`}
      alt={code}
      width={Math.round(size * 1.5)}
      height={size}
      style={{ objectFit: "cover", borderRadius: 2, display: "block", flexShrink: 0 }}
    />
  );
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
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// ---------------------------------------------------------------------------
// Composants
// ---------------------------------------------------------------------------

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

function MatchItem({ match, highlightIds, live = false }: { match: MatchRow; highlightIds: Set<number>; live?: boolean }) {
  const isFinished = match.status === "finished";
  const t1Won = isFinished && match.winner_api_id === match.team1_api_id;
  const t2Won = isFinished && match.winner_api_id === match.team2_api_id;
  const isT1  = highlightIds.has(match.team1_api_id);
  const isT2  = highlightIds.has(match.team2_api_id);
  const label = match.bracket_round ?? match.stage ?? null;
  const timeLabel = live ? null : isFinished ? formatDateFull(match.date) : formatTime(match.date);

  return (
    <div style={{
      display: "grid", gridTemplateColumns: "1fr 130px 1fr",
      alignItems: "center", gap: 12, padding: "16px 22px",
      background: live ? "rgba(248,81,73,0.03)" : "transparent",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "flex-end", opacity: isFinished && !t1Won ? 0.35 : 1 }}>
        <span style={{ fontSize: 15, fontWeight: isT1 || t1Won ? 700 : 500, color: isT1 ? "var(--text)" : "var(--text-muted)", textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {match.team1_name}
        </span>
        <TeamLogo logo={match.team1_logo} name={match.team1_name} />
      </div>

      <div style={{ textAlign: "center" }}>
        {isFinished ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <span style={{ fontSize: 24, fontWeight: 900, fontVariantNumeric: "tabular-nums", color: t1Won ? "var(--win)" : "var(--text-muted)", lineHeight: 1 }}>{match.score_team1 ?? 0}</span>
            <span style={{ fontSize: 13, color: "var(--text-dim)", fontWeight: 300 }}>–</span>
            <span style={{ fontSize: 24, fontWeight: 900, fontVariantNumeric: "tabular-nums", color: t2Won ? "var(--win)" : "var(--text-muted)", lineHeight: 1 }}>{match.score_team2 ?? 0}</span>
          </div>
        ) : (
          <div style={{ fontSize: live ? 12 : 13, fontWeight: 700, color: live ? "#f85149" : "var(--text-dim)", letterSpacing: "0.08em" }}>
            {live ? "LIVE" : "VS"}
            {match.match_type && <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 2 }}>{match.match_type}</div>}
          </div>
        )}
        {(label || timeLabel) && (
          <div style={{ marginTop: 4, fontSize: 11, color: "var(--text-dim)", lineHeight: 1.4 }}>
            {label && <div style={{ fontWeight: 600, color: "var(--text-muted)" }}>{label}</div>}
            {timeLabel && <div>{timeLabel}</div>}
          </div>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12, opacity: isFinished && !t2Won ? 0.35 : 1 }}>
        <TeamLogo logo={match.team2_logo} name={match.team2_name} />
        <span style={{ fontSize: 15, fontWeight: isT2 || t2Won ? 700 : 500, color: isT2 ? "var(--text)" : "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {match.team2_name}
        </span>
      </div>
    </div>
  );
}

type Group = {
  key: string; league_name: string; serie_name: string | null;
  logo: string | null; tier: string | null; tournament_slug: string | null;
  game_slug: string; matches: MatchRow[];
};

function groupMatches(matches: MatchRow[]): Group[] {
  const map = new Map<string, Group>();
  for (const m of matches) {
    const league = m.league_name ?? m.tournament_name ?? "Autre";
    const key = `${m.game_slug}::${league}::${m.tournament_slug}`;
    if (!map.has(key)) map.set(key, { key, league_name: league, serie_name: m.serie_name, logo: m.tournament_logo, tier: m.tournament_tier, tournament_slug: m.tournament_slug, game_slug: m.game_slug, matches: [] });
    map.get(key)!.matches.push(m);
  }
  return [...map.values()];
}

function MatchGroup({ group, highlightIds, live = false }: { group: Group; highlightIds: Set<number>; live?: boolean }) {
  const gameCfg = GAME_CONFIG[group.game_slug];
  return (
    <div style={{ background: "var(--surface)", border: `1px solid ${live ? "rgba(248,81,73,0.35)" : "var(--border)"}`, borderRadius: 14, overflow: "hidden" }}>
      <CollapsibleGroup defaultOpen header={
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 44px 11px 16px", borderBottom: "1px solid var(--border)", background: live ? "rgba(248,81,73,0.06)" : "var(--surface-2)" }}>
          {live && <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#f85149", flexShrink: 0, boxShadow: "0 0 8px #f85149" }} />}
          {group.logo && (
            <div style={{ width: 26, height: 26, background: "var(--bg)", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", flexShrink: 0 }}>
              <img src={group.logo} alt="" style={{ width: 20, height: 20, objectFit: "contain" }} />
            </div>
          )}
          {group.tier && TIER_COLOR[group.tier] && <span style={{ width: 5, height: 5, borderRadius: "50%", background: TIER_COLOR[group.tier], flexShrink: 0, display: "inline-block" }} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: live ? "#ff7b73" : "var(--text)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{group.league_name}</div>
            {group.serie_name && <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 1 }}>{group.serie_name}</div>}
          </div>
          {gameCfg && (
            <span style={{ fontSize: 10, fontWeight: 700, color: gameCfg.color, background: gameCfg.color + "18", border: `1px solid ${gameCfg.color}33`, padding: "2px 7px", borderRadius: 4 }}>
              {gameCfg.label}
            </span>
          )}
          {group.tournament_slug && (
            <Link href={`/tournaments/${group.tournament_slug}`} style={{ fontSize: 12, color: "var(--text-dim)", textDecoration: "none" }} className="hover:text-white">Voir →</Link>
          )}
        </div>
      }>
        {group.matches.map((m, i) => (
          <div key={m.id} style={{ borderBottom: i < group.matches.length - 1 ? "1px solid var(--border)" : "none" }}>
            <MatchItem match={m} highlightIds={highlightIds} live={live} />
          </div>
        ))}
      </CollapsibleGroup>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const TABS: { key: Tab; label: string }[] = [
  { key: "results",  label: "Résultats" },
  { key: "upcoming", label: "À venir"   },
  { key: "live",     label: "En direct" },
];

export default async function TeamPage(props: PageProps<"/teams/[slug]">) {
  const { slug } = await props.params;
  const params   = (await props.searchParams) as { game?: string; tab?: Tab; squad?: string };

  const data = await getData(slug);
  if (!data) notFound();

  const { primary, allTeams, allApiIds, players, live, upcoming, results } = data;

  // Unique games (deduplicated)
  const uniqueGames = allTeams.reduce<{ game_slug: string }[]>((acc, t) => {
    if (!acc.find(x => x.game_slug === t.game_slug)) acc.push({ game_slug: t.game_slug });
    return acc;
  }, []);

  // Active game tab
  const activeGame = uniqueGames.find(g => g.game_slug === params.game) ? params.game! : primary.game_slug;
  const tab: Tab   = params.tab ?? "results";

  // Filter everything to the active game
  const gameLive     = live.filter(m => m.game_slug === activeGame);
  const gameUpcoming = upcoming.filter(m => m.game_slug === activeGame);
  const gameResults  = results.filter(m => m.game_slug === activeGame);
  const gamePlayers  = players.filter(p => p.game_slug === activeGame);

  const activeTeam = allTeams.find(t => t.game_slug === activeGame) ?? primary;
  const activeApiId = activeTeam.api_id;

  const activeMatches = tab === "live" ? gameLive : tab === "upcoming" ? gameUpcoming : gameResults;
  const groups = groupMatches(activeMatches);
  const counts: Record<Tab, number> = { live: gameLive.length, upcoming: gameUpcoming.length, results: gameResults.length };

  // Group players by sub-team within the active game
  const rostersByTeam = new Map<number, { team_name: string; players: Player[]; coaches: Player[] }>();
  for (const p of gamePlayers) {
    if (!rostersByTeam.has(p.team_id)) {
      rostersByTeam.set(p.team_id, { team_name: p.team_name, players: [], coaches: [] });
    }
    const entry = rostersByTeam.get(p.team_id)!;
    if (p.role === "coach") entry.coaches.push(p);
    else entry.players.push(p);
  }

  // Active squad (sub-team) within the active game
  const squads = [...rostersByTeam.entries()];
  const activeSquadId = squads.find(([id]) => String(id) === params.squad)?.[0] ?? squads[0]?.[0];
  const activeRoster = activeSquadId != null ? rostersByTeam.get(activeSquadId) : undefined;

  const gameCfg = GAME_CONFIG[activeGame];
  const w = gameResults.filter(m => m.winner_api_id === activeApiId).length;
  const l = gameResults.filter(m => m.winner_api_id !== null && m.winner_api_id !== activeApiId).length;
  const winRate = w + l > 0 ? Math.round((w / (w + l)) * 100) : null;

  const gameUrl = (game: string) => `/teams/${slug}?game=${game}`;
  const squadUrl = (squadId: number) => `/teams/${slug}?game=${activeGame}&squad=${squadId}`;
  const tabUrl = (t: Tab) => `/teams/${slug}?game=${activeGame}${activeSquadId != null ? `&squad=${activeSquadId}` : ""}&tab=${t}`;

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "32px 24px", display: "flex", flexDirection: "column", gap: 24 }}>

      {/* ── Header ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <div style={{
          width: 80, height: 80, flexShrink: 0,
          background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 18,
          display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
        }}>
          {primary.logo_url
            ? <img src={primary.logo_url} alt="" style={{ width: 60, height: 60, objectFit: "contain" }} />
            : <span style={{ fontSize: 20, fontWeight: 900, color: "var(--text-muted)" }}>{(primary.acronym ?? primary.name).slice(0, 3).toUpperCase()}</span>
          }
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <h1 style={{ fontSize: 28, fontWeight: 900, color: "var(--text)", letterSpacing: "-0.5px" }}>{primary.name}</h1>
            {primary.acronym && <span style={{ fontSize: 15, color: "var(--text-dim)" }}>{primary.acronym}</span>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
            {primary.rank && (
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", background: "var(--surface)", border: "1px solid var(--border)", padding: "2px 9px", borderRadius: 20, display: "inline-flex", alignItems: "center", gap: 5 }}>
                #{primary.rank} VRS
                {primary.points && <span style={{ color: "var(--text-dim)", fontWeight: 500 }}>· {primary.points.toLocaleString("fr-FR")} pts</span>}
              </span>
            )}
            {primary.region && REGION_LABEL[primary.region] && (
              <span style={{ fontSize: 12, color: "var(--text-dim)" }}>{REGION_LABEL[primary.region]}</span>
            )}
          </div>
        </div>

        <Link href="/teams" style={{ fontSize: 13, color: "var(--text-muted)", textDecoration: "none", padding: "6px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", flexShrink: 0 }} className="hover:text-white">
          ← Équipes
        </Link>
      </div>

      {/* ── Game tabs ── */}
      {uniqueGames.length > 1 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {uniqueGames.map(({ game_slug }) => {
            const cfg = GAME_CONFIG[game_slug];
            const isActive = game_slug === activeGame;
            return (
              <Link key={game_slug} href={gameUrl(game_slug)} style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "8px 16px", borderRadius: 10,
                border: `1px solid ${isActive ? (cfg?.color ?? "var(--accent)") + "55" : "var(--border)"}`,
                background: isActive ? (cfg?.color ?? "var(--accent)") + "14" : "var(--surface)",
                textDecoration: "none", transition: "all 0.15s",
              }}>
                <span style={{ fontSize: 13, fontWeight: isActive ? 700 : 500, color: isActive ? (cfg?.color ?? "var(--text)") : "var(--text-muted)" }}>
                  {cfg?.label ?? game_slug}
                </span>
                {live.filter(m => m.game_slug === game_slug).length > 0 && (
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#f85149", boxShadow: "0 0 5px #f85149", display: "inline-block" }} />
                )}
              </Link>
            );
          })}
        </div>
      )}

      {/* ── Stats du jeu actif ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        {gameLive.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, background: "rgba(248,81,73,0.1)", border: "1px solid rgba(248,81,73,0.25)", borderRadius: 8, padding: "6px 12px" }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#f85149", boxShadow: "0 0 6px #f85149" }} />
            <span style={{ fontSize: 13, fontWeight: 700, color: "#f85149" }}>{gameLive.length} en direct</span>
          </div>
        )}
        {gameResults.length > 0 && (
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>{gameResults.length} matchs joués</span>
        )}
        {winRate !== null && (
          <span style={{ fontSize: 13, fontWeight: 700, color: winRate >= 50 ? "var(--win)" : "var(--text-muted)" }}>
            {w}V / {l}D · {winRate}%
          </span>
        )}
        {gameUpcoming.length > 0 && (
          <span style={{ fontSize: 12, color: "var(--text-dim)" }}>{gameUpcoming.length} à venir</span>
        )}
      </div>

      {/* ── Roster ── */}
      {rostersByTeam.size > 0 && activeRoster && (
        <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>

          {/* Sous-onglets squad (seulement si plusieurs sous-équipes) */}
          {squads.length > 1 && (
            <div style={{ display: "flex", gap: 0, borderBottom: "1px solid var(--border)" }}>
              {squads.map(([id, roster]) => {
                const isActive = id === activeSquadId;
                return (
                  <Link key={id} href={squadUrl(id)} style={{
                    fontSize: 13, fontWeight: isActive ? 600 : 400,
                    color: isActive ? "var(--text)" : "var(--text-muted)",
                    padding: "8px 16px",
                    borderBottom: isActive ? `2px solid ${gameCfg?.color ?? "var(--accent)"}` : "2px solid transparent",
                    marginBottom: -1, textDecoration: "none", transition: "color 0.15s",
                    whiteSpace: "nowrap",
                  }}>
                    {roster.team_name}
                    <span style={{ marginLeft: 6, fontSize: 11, color: "var(--text-dim)" }}>{roster.players.length}</span>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Joueurs */}
          {activeRoster.players.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
              {activeRoster.players.map(p => (
                <div key={p.id} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
                  {/* Photo + drapeau en overlay */}
                  <div style={{ position: "relative", width: "100%", aspectRatio: "1/1", background: "var(--surface-2)", overflow: "hidden" }}>
                    {p.image_url
                      ? <img src={p.image_url} alt={p.nickname} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} />
                      : (
                        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          {p.nationality
                            ? <img src={`https://flagcdn.com/w80/${p.nationality.toLowerCase()}.png`} alt={p.nationality} style={{ width: 48, opacity: 0.4 }} />
                            : <span style={{ fontSize: 32, color: "var(--text-dim)", fontWeight: 700 }}>?</span>
                          }
                        </div>
                      )
                    }
                    {/* Drapeau en bas à gauche */}
                    {p.nationality && (
                      <div style={{
                        position: "absolute", bottom: 8, left: 8,
                        borderRadius: 3, overflow: "hidden",
                        boxShadow: "0 2px 6px rgba(0,0,0,0.7)",
                        lineHeight: 0, border: "1px solid rgba(255,255,255,0.15)",
                      }}>
                        <FlagImg code={p.nationality} size={18} />
                      </div>
                    )}
                  </div>
                  {/* Infos */}
                  <div style={{ padding: "10px 12px" }}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.2px", marginBottom: 3 }}>
                      {p.nickname}
                    </div>
                    {(p.first_name || p.last_name) && (
                      <div style={{ fontSize: 11, color: "var(--text-dim)" }}>
                        {[p.first_name, p.last_name].filter(Boolean).join(" ")}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Staff */}
          {activeRoster.coaches.length > 0 && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <div style={{ width: 3, height: 14, background: "var(--border)", borderRadius: 2 }} />
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.1em" }}>Staff</span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {activeRoster.coaches.map(p => (
                  <div key={p.id} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "10px 14px", display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ position: "relative", flexShrink: 0 }}>
                      {p.image_url
                        ? <img src={p.image_url} alt={p.nickname} style={{ width: 36, height: 36, borderRadius: "50%", objectFit: "cover", objectPosition: "top" }} />
                        : <div style={{ width: 36, height: 36, borderRadius: "50%", background: "var(--surface-2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <FlagImg code={p.nationality} size={14} />
                          </div>
                      }
                      {p.nationality && p.image_url && (
                        <div style={{ position: "absolute", bottom: -1, right: -1, borderRadius: 2, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.5)", lineHeight: 0 }}>
                          <FlagImg code={p.nationality} size={10} />
                        </div>
                      )}
                    </div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>{p.nickname}</div>
                      <div style={{ fontSize: 11, color: "var(--text-dim)" }}>Coach</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Matchs ── */}
      <div>
        <div style={{ display: "flex", gap: 4, borderBottom: "1px solid var(--border)", marginBottom: 20 }}>
          {TABS.map(t => (
            <Link key={t.key} href={tabUrl(t.key)} style={{
              fontSize: 13, fontWeight: 500, padding: "8px 14px",
              borderBottom: tab === t.key ? "2px solid var(--accent)" : "2px solid transparent",
              color: tab === t.key ? "var(--text)" : "var(--text-muted)",
              marginBottom: -1, transition: "color 0.15s", textDecoration: "none",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              {t.key === "live" && gameLive.length > 0 && (
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#f85149", display: "inline-block", boxShadow: "0 0 5px #f85149" }} />
              )}
              {t.label}
              {counts[t.key] > 0 && (
                <span style={{ fontSize: 11, fontWeight: 700, background: tab === t.key ? "var(--accent)" : "var(--surface-2)", color: tab === t.key ? "#fff" : "var(--text-muted)", padding: "1px 7px", borderRadius: 20 }}>
                  {counts[t.key]}
                </span>
              )}
            </Link>
          ))}
        </div>

        {groups.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
            {tab === "live" ? "Aucun match en direct." : tab === "upcoming" ? "Aucun match à venir." : "Aucun résultat."}
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {groups.map(g => <MatchGroup key={g.key} group={g} highlightIds={allApiIds} live={tab === "live"} />)}
          </div>
        )}
      </div>
    </div>
  );
}
