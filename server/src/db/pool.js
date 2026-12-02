import pg from 'pg';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Copy server/.env.example to server/.env.');
  process.exit(1);
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
  max: Number(process.env.DB_POOL_MAX) || 10,
  // The queue day comes from CURRENT_DATE, so every connection must use Manila time. Set it here too,
  // because a connection pooler (e.g. Supabase) can hand back a session opened before the database default changed.
  // onConnect finishes before the connection is used, so no other query runs alongside it.
  onConnect: (client) => client.query("SET TIME ZONE 'Asia/Manila'"),
});
