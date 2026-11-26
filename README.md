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

## Staff accounts

Create staff from the `server` folder (service prefix A, C, R or P, then window number):

```
npm run user:create -- cashier1 <password> staff "Ana Cruz" C 1
npm run user:create -- admin <password> admin "BAO Admin"
```

Staff log in at http://localhost:5173/staff/login. Running the command again with the same username updates that account.

## API so far

| Method | Endpoint | Does |
|---|---|---|
| GET | /api/services | Public services with transaction types |
| POST | /api/tickets | Create a ticket `{clientType, serviceId, transactionTypeId, clientName, clientIdNo \| contactNo}` |
| GET | /api/tickets/:code | Status, position, now serving, estimated wait |
| GET | /api/queue/now-serving | Now serving + next 3 per service |
| POST | /api/auth/login | Staff login, returns JWT |
| GET | /api/staff/queue | My current client, waiting list, skipped, today's counts |
| POST | /api/staff/call-next | Call the next waiting ticket in my service |
| PATCH | /api/staff/tickets/:id | `{action}`: serve, skip, recall, requeue (skipped → 3 places back) |
| POST | /api/staff/tickets/:id/transfer | `{toServiceId}`: move client to another service, keeping their place |
| POST | /api/staff/walk-in | Add a walk-in (ignores cutoff) |

## Next sprints

Socket.IO and TV display (Sprint 3), PWA, push and rotating QR (4), admin screens and reports (5).
