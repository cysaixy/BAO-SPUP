# BAO Queuing System (PERN)

Web queue for the SPUP Business Affairs Office. Sprint 0–1 scaffold: database schema, services and tickets API, and the client "take a number" and ticket pages.

## Setup

1. Create a free PostgreSQL database (Supabase or Neon) and copy its connection string.
2. Server:
   ```
   cd server
   copy .env.example .env      # then paste DATABASE_URL
   npm install
   npm run db:migrate          # creates tables and seeds the 4 services
   npm run dev                 # http://localhost:4000
   ```
3. Client (new terminal):
   ```
   cd client
   npm install
   npm run dev                 # http://localhost:5173
   ```

## API so far

| Method | Endpoint | Does |
|---|---|---|
| GET | /api/services | Public services with transaction types |
| POST | /api/tickets | Create a ticket `{clientType, serviceId, transactionTypeId, clientName, clientIdNo \| contactNo}` |
| GET | /api/tickets/:code | Status, position, now serving, estimated wait |
| GET | /api/queue/now-serving | Now serving + next 3 per service |

## Next sprints

Staff login and call/serve/skip/transfer (Sprint 2), Socket.IO and TV display (3), PWA, push and rotating QR (4), reports (5).
