import { query } from "@/lib/db";
import Link from "next/link";

type TeamRow = {
  name: string;
  slug: string;
  acronym: string | null;
  logo_url: string | null;
  game_slug: string;
  match_count: number;
};

type MergedTeam = {
  name: string;
  slug: string;
  acronym: string | null;
  logo_url: string | null;
  game_slugs: string[];
  total_matches: number;
};

const GAME_CONFIG: Record<string, { label: string; color: string }> = {
  "counter-strike":    { label: "CS2",      color: "#f0a500" },
  "league-of-legends": { label: "LoL",      color: "#c69b3a" },
  "rocket-league":     { label: "RL",       color: "#00a8e8" },
  "valorant":          { label: "Valorant", color: "#ff4655" },
};

async function getTeams(q?: string): Promise<MergedTeam[]> {
  const filter = q ? `AND (t.name LIKE ? OR t.acronym LIKE ?)` : "";
  const args   = q ? [`%${q}%`, `%${q}%`] : [];

  const rows = await query<TeamRow>(`
    SELECT
      t.name, t.slug, t.acronym, t.logo_url,
      g.slug AS game_slug,
      (SELECT COUNT(*) FROM Match m WHERE m.team1_id = t.id OR m.team2_id = t.id) AS match_count
    FROM Team t
    JOIN Game g ON g.id = t.game_id
    WHERE 1=1 ${filter}
    ORDER BY t.name ASC
  `, args);

  // Merge by name OR acronym OR org key (premier mot significatif du nom)
  // Ex: "Team Falcons", "Falcons Force", "Team Falcons VEGA" → org:"falcons" → fusionnés
  const IGNORE_WORDS = new Set(["team", "esports", "gaming", "club", "esport", "the"]);

  function orgKey(name: string): string | null {
    const words = name.toLowerCase().split(/[\s\-_.]+/);
    const sig = words.find(w => w.length >= 4 && !IGNORE_WORDS.has(w) && !/^\d+$/.test(w));
    return sig ? `org:${sig}` : null;
  }

  const map = new Map<string, MergedTeam>();
  const keyMap = new Map<string, string>();

  const resolve = (row: TeamRow): string => {
    const nameKey = `name:${row.name}`;
    const acrKey  = row.acronym ? `acr:${row.acronym}` : null;
    const oKey    = orgKey(row.name);
    const canonical = keyMap.get(nameKey)
      ?? (acrKey ? keyMap.get(acrKey) : undefined)
      ?? (oKey   ? keyMap.get(oKey)   : undefined);
    if (canonical) {
      if (!keyMap.has(nameKey)) keyMap.set(nameKey, canonical);
      if (acrKey && !keyMap.has(acrKey)) keyMap.set(acrKey, canonical);
      if (oKey   && !keyMap.has(oKey))   keyMap.set(oKey,   canonical);
      return canonical;
    }
    keyMap.set(nameKey, nameKey);
    if (acrKey) keyMap.set(acrKey, nameKey);
    if (oKey)   keyMap.set(oKey,   nameKey);
    return nameKey;
  };

  for (const row of rows) {
    const matchCount = Number(row.match_count);
    const key = resolve(row);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        name: row.name,
        slug: row.slug,
        acronym: row.acronym,
        logo_url: row.logo_url,
        game_slugs: [row.game_slug],
        total_matches: matchCount,
      });
    } else {
      if (!existing.game_slugs.includes(row.game_slug)) {
        existing.game_slugs.push(row.game_slug);
      }
      if (matchCount > existing.total_matches) {
        existing.name = row.name;
        existing.slug = row.slug;
        existing.logo_url = row.logo_url ?? existing.logo_url;
      }
      existing.total_matches += matchCount;
    }
  }

  return [...map.values()].sort((a, b) => b.total_matches - a.total_matches || a.name.localeCompare(b.name));
}

function TeamCard({ team }: { team: MergedTeam }) {
  return (
    <Link href={`/teams/${team.slug}`} style={{
      display: "flex", alignItems: "center", gap: 12,
      padding: "12px 14px", borderRadius: 10,
      background: "var(--surface)", border: "1px solid var(--border)",
      textDecoration: "none", transition: "border-color 0.15s",
    }} className="hover:border-white/20">
      {/* Logo */}
      <div style={{
        width: 44, height: 44, flexShrink: 0,
        background: "var(--surface-2)", borderRadius: 10,
        display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
      }}>
        {team.logo_url
          ? <img src={team.logo_url} alt="" style={{ width: 34, height: 34, objectFit: "contain" }} />
          : <span style={{ fontSize: 12, fontWeight: 800, color: "var(--text-dim)" }}>
              {(team.acronym ?? team.name).slice(0, 3).toUpperCase()}
            </span>
        }
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {team.name}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
          {team.game_slugs.map(g => {
            const cfg = GAME_CONFIG[g];
            if (!cfg) return null;
            return (
              <span key={g} style={{
                fontSize: 10, fontWeight: 700, letterSpacing: "0.04em",
                color: cfg.color, background: cfg.color + "18",
                border: `1px solid ${cfg.color}33`,
                padding: "1px 6px", borderRadius: 4,
              }}>
                {cfg.label}
              </span>
            );
          })}
          {team.total_matches > 0 && (
            <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
              {team.total_matches} matchs
            </span>
          )}
        </div>
      </div>

      <svg width="14" height="14" fill="none" viewBox="0 0 24 24" style={{ color: "var(--text-dim)", flexShrink: 0 }}>
        <path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  );
}

export default async function TeamsPage(props: PageProps<"/teams">) {
  const params = (await props.searchParams) as { q?: string };
  const q = params.q?.trim() || undefined;
  const teams = await getTeams(q);

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "32px 24px", display: "flex", flexDirection: "column", gap: 28 }}>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "var(--text)", marginBottom: 4, letterSpacing: "-0.3px" }}>Équipes</h1>
          <p style={{ fontSize: 14, color: "var(--text-muted)" }}>{teams.length} équipe{teams.length > 1 ? "s" : ""}</p>
        </div>

        <form method="get" action="/teams">
          <div style={{ display: "flex", gap: 8 }}>
            <input
              name="q"
              defaultValue={q ?? ""}
              placeholder="Rechercher une équipe…"
              style={{
                background: "var(--surface)", border: "1px solid var(--border)",
                borderRadius: 8, padding: "8px 14px",
                fontSize: 13, color: "var(--text)", outline: "none",
                width: 220,
              }}
            />
            <button type="submit" style={{
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "8px 14px",
              fontSize: 13, color: "var(--text-muted)", cursor: "pointer",
            }}>
              OK
            </button>
          </div>
        </form>
      </div>

      {q && (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
            Résultats pour <strong style={{ color: "var(--text)" }}>&ldquo;{q}&rdquo;</strong> — {teams.length} équipe{teams.length !== 1 ? "s" : ""}
          </span>
          <Link href="/teams" style={{ fontSize: 12, color: "var(--text-dim)", textDecoration: "none" }} className="hover:text-white">
            ✕ Effacer
          </Link>
        </div>
      )}

      {teams.length === 0 ? (
        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Aucune équipe trouvée.</p>
      ) : (
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: 8,
        }}>
          {teams.map(team => <TeamCard key={team.slug} team={team} />)}
        </div>
      )}
    </div>
  );
}
