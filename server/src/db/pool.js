import pg from 'pg';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Copy server/.env.example to server/.env.');
  process.exit(1);
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
  max: Number(process.env.DB_POOL_MAX) || 10,
  // Keep connections open between requests. Opening one to the database costs about 0.6 s (TLS + pooler login),
  // and pg's default closes them after 10 idle seconds, so a tap after a short pause felt slow.
  idleTimeoutMillis: 0,
  keepAlive: true,
  // The queue day comes from CURRENT_DATE, so every connection must use Manila time. Set it here too,
  // because a connection pooler (e.g. Supabase) can hand back a session opened before the database default changed.
  // onConnect finishes before the connection is used, so no other query runs alongside it.
  onConnect: (client) => client.query("SET TIME ZONE 'Asia/Manila'"),
});

// An idle connection the database or pooler drops is removed from the pool and replaced on the next query.
// Without this listener, that error would stop the server.
pool.on('error', (err) => console.error('Idle database connection closed:', err.message));
