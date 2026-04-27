export type GameSlug = 'cs2' | 'lol' | 'rl' | 'val'

export const GAMES: Record<GameSlug, { label: string; dbSlug: string; color: string }> = {
  cs2: { label: 'CS2',              dbSlug: 'counter-strike',    color: '#f0a500' },
  lol: { label: 'League of Legends', dbSlug: 'league-of-legends', color: '#c69b3a' },
  rl:  { label: 'Rocket League',    dbSlug: 'rocket-league',     color: '#00a8e8' },
  val: { label: 'Valorant',         dbSlug: 'valorant',          color: '#ff4655' },
}

export function isValidGame(slug: string): slug is GameSlug {
  return slug in GAMES
}
