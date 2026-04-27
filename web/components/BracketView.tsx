'use client'

export type BracketMatch = {
  id: number
  api_id: number
  name: string
  status: string
  match_type: string | null
  score_team1: number | null
  score_team2: number | null
  winner_api_id: number | null
  team1_api_id: number | null
  team2_api_id: number | null
  team1_name: string | null
  team1_logo: string | null
  team2_name: string | null
  team2_logo: string | null
  bracket_round: string | null
  prev_match1_api_id: number | null
  prev_match2_api_id: number | null
  prev_match1_type: string | null
  prev_match2_type: string | null
}

// ─── Layout ────────────────────────────────────────────────────────
const CARD_W = 210
const CARD_H = 94
const H_GAP  = 56
const V_GAP  = 16
const HDR_H  = 32

// ─── Classification ────────────────────────────────────────────────
type Side = 'upper' | 'lower' | 'final' | 'single'

function getSide(m: BracketMatch): Side {
  const r = (m.bracket_round ?? '').toLowerCase()
  if (r.includes('grand final') || r.includes('decider')) return 'final'
  if (r.includes('upper') || r.includes('winner')) return 'upper'
  if (r.includes('lower') || r.includes('elimination')) return 'lower'
  // Fallback: if receives a loser → lower bracket
  if (m.prev_match1_type === 'loser' || m.prev_match2_type === 'loser') return 'lower'
  return 'single'
}

function isDoubleElim(matches: BracketMatch[]): boolean {
  return matches.some(m => {
    const r = (m.bracket_round ?? '').toLowerCase()
    return r.includes('upper') || r.includes('lower') ||
           r.includes('winner') || r.includes('elimination') || r.includes('decider')
  })
}

// ─── Round ordering ────────────────────────────────────────────────
const ROUND_ORDER: Record<string, number> = {
  'Round of 32': 0, 'Round of 16': 1,
  'Quarterfinal': 2, 'Semifinal': 3, 'Finale': 5,
  'Upper Quarterfinal': 1, 'Upper Semifinal': 2, 'Upper Final': 3,
  'Lower Quarterfinal': 1, 'Lower Semifinal': 2, 'Lower Final': 3,
  'Upper Bracket': 1, 'Lower Bracket': 1,
  'Winners Match': 2, 'Elimination Match': 1,
}

function roundOrder(r: string | null) {
  if (!r) return 99
  for (const [k, v] of Object.entries(ROUND_ORDER))
    if (r.toLowerCase().includes(k.toLowerCase())) return v
  const m = r.match(/Round (\d+)/); return m ? +m[1] : 99
}

// 3rd Place is played at the same stage as the Final — merge into same column
function normalizeRound(r: string | null): string {
  if (!r) return 'Autre'
  if (r === '3rd Place') return 'Finale'
  if (r === 'Grand Final') return 'Finale'
  if (r === 'Final') return 'Finale'
  if (r === 'Decider Match') return 'Finale'
  return r
}

function groupByRound(matches: BracketMatch[]) {
  const map = new Map<string, BracketMatch[]>()
  for (const m of matches) {
    const k = normalizeRound(m.bracket_round)
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(m)
  }
  return [...map.entries()]
    .sort(([a], [b]) => roundOrder(a) - roundOrder(b))
    .map(([name, matches]) => ({ name, matches }))
}

// ─── Position calculation ──────────────────────────────────────────
type Pos = { x: number; y: number }

function computePositions(matches: BracketMatch[], rounds: ReturnType<typeof groupByRound>): Map<number, Pos> {
  const pos = new Map<number, Pos>()
  rounds.forEach((round, ri) => {
    const x = ri * (CARD_W + H_GAP)
    round.matches.forEach((match, mi) => {
      const srcs = [match.prev_match1_api_id, match.prev_match2_api_id]
        .filter((id): id is number => !!id && pos.has(id))
      let y: number
      if (srcs.length > 0) {
        const ys = srcs.map(id => pos.get(id)!.y + CARD_H / 2)
        y = ys.reduce((a, b) => a + b) / ys.length - CARD_H / 2
      } else {
        y = mi === 0 ? 0 : (pos.get(round.matches[mi - 1].api_id)?.y ?? 0) + CARD_H + V_GAP
      }
      // Évite le chevauchement avec le match précédent dans la même colonne
      if (mi > 0) {
        const prevY = pos.get(round.matches[mi - 1].api_id)?.y ?? 0
        y = Math.max(y, prevY + CARD_H + V_GAP)
      }
      pos.set(match.api_id, { x, y })
    })
  })
  return pos
}

// ─── Connector lines ───────────────────────────────────────────────
type Line = { x1: number; y1: number; x2: number; y2: number }

function buildLines(matches: BracketMatch[], positions: Map<number, Pos>): Line[] {
  const lines: Line[] = []
  for (const match of matches) {
    const dst = positions.get(match.api_id)
    if (!dst) continue
    const dstMidY = dst.y + CARD_H / 2
    for (const srcId of [match.prev_match1_api_id, match.prev_match2_api_id]) {
      if (!srcId) continue
      const src = positions.get(srcId)
      if (!src) continue
      const srcMidY  = src.y + CARD_H / 2
      const srcRight = src.x + CARD_W
      const midX     = srcRight + H_GAP / 2
      lines.push(
        { x1: srcRight, y1: srcMidY, x2: midX,    y2: srcMidY  },
        { x1: midX,     y1: srcMidY, x2: midX,    y2: dstMidY  },
        { x1: midX,     y1: dstMidY, x2: dst.x,   y2: dstMidY  },
      )
    }
  }
  return lines
}

// ─── Match card ────────────────────────────────────────────────────
function TeamRow({ name, logo, score, won, tbd, border }: {
  name: string | null; logo: string | null; score: number | null
  won: boolean; tbd: boolean; border: boolean
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '0 10px', height: 34,
      borderBottom: border ? '1px solid var(--border)' : 'none',
      background: won ? 'rgba(63,185,80,0.05)' : 'transparent',
      opacity: (!won && !tbd && score !== null) ? 0.4 : 1,
    }}>
      <div style={{
        width: 20, height: 20, flexShrink: 0,
        background: 'var(--surface-2)', borderRadius: 4,
        display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
      }}>
        {logo && !tbd
          ? <img src={logo} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
          : <span style={{ fontSize: 8, fontWeight: 700, color: 'var(--text-dim)' }}>
              {tbd ? '?' : name?.slice(0, 2).toUpperCase()}
            </span>
        }
      </div>
      <span style={{
        flex: 1, fontSize: 12, fontWeight: won ? 700 : 500,
        color: tbd ? 'var(--text-dim)' : won ? 'var(--text)' : 'var(--text-muted)',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 118,
      }}>
        {tbd ? 'TBD' : (name ?? 'TBD')}
      </span>
      {score !== null && (
        <span style={{ fontSize: 13, fontWeight: 800, minWidth: 12, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: won ? 'var(--win)' : 'var(--text-dim)' }}>
          {score}
        </span>
      )}
    </div>
  )
}

function MatchCard({ match }: { match: BracketMatch }) {
  const done  = match.status === 'finished'
  const live  = match.status === 'running'
  const t1Won = done && match.winner_api_id === match.team1_api_id
  const t2Won = done && match.winner_api_id === match.team2_api_id
  const hasScore = match.score_team1 !== null
  return (
    <div style={{
      width: CARD_W, height: CARD_H,
      background: 'var(--surface)',
      border: `1px solid ${live ? 'rgba(248,81,73,0.55)' : 'var(--border)'}`,
      borderRadius: 8, overflow: 'hidden', display: 'flex', flexDirection: 'column',
      boxShadow: live ? '0 0 12px rgba(248,81,73,0.1)' : 'none',
    }}>
      {live && <div style={{ height: 2, background: '#f85149', flexShrink: 0 }} />}
      <TeamRow name={match.team1_name} logo={match.team1_logo} score={hasScore ? match.score_team1 : null} won={t1Won} tbd={!match.team1_name} border />
      <TeamRow name={match.team2_name} logo={match.team2_logo} score={hasScore ? match.score_team2 : null} won={t2Won} tbd={!match.team2_name} border={false} />
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 10px', borderTop: '1px solid var(--border)' }}>
        <span style={{ fontSize: 9, color: 'var(--text-dim)' }}>{match.match_type ?? '—'}</span>
        {live && <span style={{ fontSize: 9, fontWeight: 800, color: '#f85149', letterSpacing: '0.08em' }}>LIVE</span>}
      </div>
    </div>
  )
}

// ─── Section (one bracket half) ────────────────────────────────────
function BracketSection({ title, matches }: { title: string; matches: BracketMatch[] }) {
  if (matches.length === 0) return null
  const rounds    = groupByRound(matches)
  const positions = computePositions(matches, rounds)
  const lines     = buildLines(matches, positions)
  const allPos    = Array.from(positions.values())
  const totalW    = rounds.length * (CARD_W + H_GAP) - H_GAP
  const totalH    = Math.max(...allPos.map(p => p.y + CARD_H), 0) + 8

  return (
    <div style={{ marginBottom: 32 }}>
      {/* Section label */}
      <div style={{
        fontSize: 11, fontWeight: 700, color: 'var(--text-muted)',
        textTransform: 'uppercase', letterSpacing: '0.1em',
        marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <div style={{ width: 3, height: 12, background: 'var(--accent)', borderRadius: 2 }} />
        {title}
      </div>

      <div style={{ position: 'relative', width: totalW, height: totalH + HDR_H }}>
        {/* Round headers */}
        {rounds.map((round, ri) => (
          <div key={round.name} style={{
            position: 'absolute', left: ri * (CARD_W + H_GAP), top: 0, width: CARD_W,
            textAlign: 'center', fontSize: 10, fontWeight: 700,
            color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.1em',
          }}>
            {round.name}
          </div>
        ))}

        {/* Lines */}
        <svg width={totalW} height={totalH} style={{ position: 'absolute', top: HDR_H, left: 0, pointerEvents: 'none', overflow: 'visible' }}>
          {lines.map((l, i) => (
            <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
              stroke="var(--border-hover)" strokeWidth={1.5} strokeLinecap="round" />
          ))}
        </svg>

        {/* Cards */}
        {matches.map(match => {
          const p = positions.get(match.api_id)
          if (!p) return null
          return (
            <div key={match.api_id} style={{ position: 'absolute', left: p.x, top: p.y + HDR_H }}>
              <MatchCard match={match} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Main ──────────────────────────────────────────────────────────
export default function BracketView({ matches }: { matches: BracketMatch[] }) {
  if (!matches.some(m => m.bracket_round)) return (
    <div style={{ padding: 40, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
      Données de bracket non disponibles.
    </div>
  )

  const double = isDoubleElim(matches)

  if (double) {
    const upper = matches.filter(m => getSide(m) === 'upper')
    const lower = matches.filter(m => getSide(m) === 'lower')
    const grand = matches.filter(m => getSide(m) === 'final')
    // Matches with no side classification go to upper by default
    const unclassified = matches.filter(m => getSide(m) === 'single')

    return (
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 24, overflowX: 'auto' }}>
        <BracketSection title="Upper Bracket" matches={[...unclassified, ...upper]} />
        {lower.length > 0 && (
          <>
            <div style={{ height: 1, background: 'var(--border)', margin: '8px 0 28px' }} />
            <BracketSection title="Lower Bracket" matches={lower} />
          </>
        )}
        {grand.length > 0 && (
          <>
            <div style={{ height: 1, background: 'var(--border)', margin: '8px 0 28px' }} />
            <BracketSection title="Grand Final" matches={grand} />
          </>
        )}
      </div>
    )
  }

  // Single elimination
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 24, overflowX: 'auto' }}>
      <BracketSection title="Bracket" matches={matches} />
    </div>
  )
}
