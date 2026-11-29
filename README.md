# BAO Queuing System (PERN)

Web queue for the Business Affairs Office of St. Paul University Philippines. Clients scan a QR poster, take a number on their phone, and wait anywhere; staff call numbers from a dashboard; a TV shows who is being served.

## What's in it

| Screen | Address | Who |
|---|---|---|
| Take a number | `/` | Students, parents, employees, visitors |
| Ticket page (live position, alerts, calendar reminder, cancel) | `/t/<code>` | The client |
| Staff dashboard (call, serve, recall, skip, put back, transfer, walk-in, priority, break status, change password) | `/staff` | BAO staff |
| Admin (reports with ratings and departments, services, staff accounts, settings incl. priority lane and departments) | `/admin` | Administrator |
| TV "Now Serving" display | `/display` | BAO TV |
| QR poster to print | `/qr` | BAO entrance |
| Help guide | `/help` | Everyone |

Live updates use Socket.IO. Alerts use Web Push (installable PWA) plus an Add to Calendar reminder for every phone.

## Run it on your computer

1. Create a free PostgreSQL database (Supabase or Neon) and copy its connection string.
2. Server:
   ```
   cd server
   copy .env.example .env      # paste DATABASE_URL, set JWT_SECRET to a long random text
   npm install
   npm run push:keys           # adds the push-alert keys to .env
   npm run db:migrate          # creates/updates tables and seeds the 4 services
   npm run dev                 # http://localhost:4000
   ```
3. Client (new terminal):
   ```
   cd client
   npm install
   npm run dev                 # http://localhost:5173
   ```
4. Create the first admin, then make the other accounts from the Admin screen:
   ```
   cd server
   npm run user:create -- admin <password> admin "BAO Admin"
   ```

Set the database time zone once (Supabase SQL editor): `ALTER DATABASE postgres SET timezone TO 'Asia/Manila';`

## Tests (Sprint 6)

With the server running:

```
cd server
npm test                 # 19 API, live-update and feature tests on temporary test services (real queues are not touched)
npm run loadtest -- 200  # 200 people taking a number at the same moment: checks unique, consecutive numbers and speed
```

Last results: 19/19 tests passed; 200 simultaneous tickets in about 7 s with no duplicate numbers (100 in about 4 s after v0.4).

If a test run is interrupted, remove its temporary data with `node --env-file=.env test/cleanup-leftovers.js`.

## Put it online (free)

1. **API on Render**: New → Blueprint → this repository (uses `render.yaml`). Set `DATABASE_URL`, `CLIENT_ORIGIN` (your Vercel address) and the two `VAPID_*` keys from your `server/.env`.
2. **Client on Vercel**: import the repository, root directory `client`. Environment variables: `VITE_API_URL` = your Render address (e.g. `https://bao-queue-api.onrender.com`), `VITE_PUBLIC_URL` = your Vercel address (used by the QR poster).
3. Open `/qr` on the live site and print the poster.

Note: Render's free plan sleeps after 15 minutes without visits; the first visit after that takes up to a minute. Open the site before office hours.

## Main API

| Method | Endpoint | Does |
|---|---|---|
| GET | /api/services | Services and transactions clients can choose |
| POST | /api/tickets | Take a number |
| GET | /api/tickets/:code | Status, position, now serving, estimated wait |
| POST | /api/tickets/:code/cancel | Client gives up the number |
| POST | /api/tickets/:code/feedback | 1-5 star rating and comment, once, after being served |
| POST | /api/tickets/:code/push | Save the phone's alert subscription |
| GET | /api/tickets/:code/calendar.ics | Calendar reminder |
| GET | /api/queue/now-serving | TV display data (numbers only) |
| POST | /api/auth/login | Staff/admin login |
| POST | /api/auth/password | Change my own password |
| GET | /api/staff/queue | Dashboard data |
| POST | /api/staff/call-next | Call the next client |
| PATCH | /api/staff/tickets/:id | serve, skip, recall, requeue, priority |
| POST | /api/staff/status | My window: open, break or closed (shown on the TV) |
| POST | /api/staff/tickets/:id/transfer | Move client to another service, keeping their place |
| POST | /api/staff/walk-in | Add a client without a phone |
| GET/PATCH | /api/admin/services, /api/admin/settings | Manage services and office rules |
| GET/POST/PATCH | /api/admin/users | Manage staff accounts |
| GET | /api/admin/reports?from=&to= | Daily/period reports |

Realtime events: `queue:updated`, `ticket:called`, `ticket:near`, `ticket:transferred`.

## Office rules built in

- **Priority lane** (RA 9994, RA 10754): off by default. When the admin turns it on, senior citizens, PWDs and pregnant women can tick "priority" and are called before the regular line. Staff check the ID and can move a client back to the regular line.
- **Departments (Assessment only)**: clients pick their school/department. The admin can assign departments to each Assessment window; that window then calls only those departments.
- **Break status**: a window on break or closed is shown on the TV and is not counted in wait estimates. Windows reopen automatically on the next day, on login, or when calling a client.

## Privacy (RA 10173)

The TV shows numbers only. Client names, IDs, phone numbers and feedback comments are removed automatically after the retention period set in Admin → Office settings (default 30 days); counts stay for reports.
