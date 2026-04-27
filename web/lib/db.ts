import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

// Convert SQLite-style ? placeholders to Postgres $1, $2, ...
function toPostgres(sql: string, params: unknown[]): { text: string; values: unknown[] } {
  let i = 1;
  const text = sql.replace(/\?/g, () => `$${i++}`);
  return { text, values: params };
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const { text, values } = toPostgres(sql, params);
  const result = await pool.query(text, values);
  return result.rows as T[];
}

export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | undefined> {
  const rows = await query<T>(sql, params);
  return rows[0];
}

export type Match = {
  id: number;
  api_id: number;
  date: string;
  status: string;
  match_type: string;
  stage: string | null;
  score_team1: number | null;
  score_team2: number | null;
  winner_api_id: number | null;
  team1_api_id: number;
  team2_api_id: number;
  team1_name: string;
  team1_logo: string | null;
  team2_name: string;
  team2_logo: string | null;
  tournament_name: string;
  tournament_logo: string | null;
  bracket_round: string | null;
  prev_match1_api_id: number | null;
  prev_match1_type: string | null;
  prev_match2_api_id: number | null;
  prev_match2_type: string | null;
};
