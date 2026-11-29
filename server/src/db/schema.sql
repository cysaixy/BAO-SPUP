-- BAO Queuing System schema (plan v2). Safe to re-run.

CREATE TABLE IF NOT EXISTS services (
  id                  SERIAL PRIMARY KEY,
  name                TEXT NOT NULL UNIQUE,
  prefix              CHAR(1) NOT NULL UNIQUE,
  description         TEXT,
  avg_service_minutes NUMERIC(5,2) NOT NULL DEFAULT 5,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  public_kiosk        BOOLEAN NOT NULL DEFAULT TRUE,
  cutoff_time         TIME NOT NULL DEFAULT '16:30'
);

CREATE TABLE IF NOT EXISTS transaction_types (
  id          SERIAL PRIMARY KEY,
  service_id  INT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  avg_minutes NUMERIC(5,2),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (service_id, name)
);

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  full_name     TEXT NOT NULL,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('staff','admin')),
  service_id    INT REFERENCES services(id),
  window_no     INT
);

CREATE TABLE IF NOT EXISTS daily_counters (
  service_id  INT NOT NULL REFERENCES services(id),
  queue_date  DATE NOT NULL,
  last_number INT NOT NULL,
  PRIMARY KEY (service_id, queue_date)
);

CREATE TABLE IF NOT EXISTS tickets (
  id                  SERIAL PRIMARY KEY,
  ticket_code         TEXT NOT NULL UNIQUE,
  service_id          INT NOT NULL REFERENCES services(id),
  transaction_type_id INT REFERENCES transaction_types(id),
  queue_number        INT NOT NULL,
  client_type         TEXT NOT NULL CHECK (client_type IN ('student','employee','visitor')),
  client_id_no        TEXT,
  client_name         TEXT NOT NULL,
  contact_no          TEXT,
  status              TEXT NOT NULL DEFAULT 'waiting'
                      CHECK (status IN ('waiting','called','served','skipped','cancelled','transferred')),
  transferred_from_id INT REFERENCES tickets(id),
  sort_time           TIMESTAMPTZ NOT NULL DEFAULT now(),
  queue_date          DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  called_at           TIMESTAMPTZ,
  served_at           TIMESTAMPTZ,
  served_by           INT REFERENCES users(id),
  window_no           INT,
  UNIQUE (service_id, queue_date, queue_number)
);

-- One active ticket per person per service
CREATE UNIQUE INDEX IF NOT EXISTS one_active_ticket_per_service
  ON tickets (client_type, client_id_no, service_id)
  WHERE status IN ('waiting','called') AND client_id_no IS NOT NULL;

CREATE INDEX IF NOT EXISTS tickets_queue_order
  ON tickets (service_id, queue_date, status, sort_time);

CREATE TABLE IF NOT EXISTS qr_tokens (
  token      TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id        SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  endpoint  TEXT NOT NULL,
  keys      JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  id                  INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  open_time           TIME NOT NULL DEFAULT '08:00',
  grace_minutes       INT NOT NULL DEFAULT 10,
  alert_threshold     INT NOT NULL DEFAULT 5,
  data_retention_days INT NOT NULL DEFAULT 30
);

-- v0.3 additions (safe to re-run)
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS near_notified_at TIMESTAMPTZ;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS anonymized BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS push_sub_unique ON push_subscriptions (ticket_id, endpoint);
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS display_notice TEXT NOT NULL
  DEFAULT 'Numbers are given in order of arrival. Some clients took a number earlier and will return when called.';

-- v0.4 additions: priority lane, department (Assessment), window break status, feedback
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS is_priority BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS department TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS rating SMALLINT CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS feedback TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS rated_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS departments TEXT[];
ALTER TABLE users ADD COLUMN IF NOT EXISTS window_status TEXT NOT NULL DEFAULT 'open'
  CHECK (window_status IN ('open','break','closed'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS status_changed_at TIMESTAMPTZ;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS priority_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS departments TEXT[] NOT NULL DEFAULT ARRAY[
  'SITE - School of Information Technology and Engineering',
  'SNAHS - School of Nursing and Allied Health Sciences',
  'SBAHM - School of Business, Accountancy and Hospitality Management',
  'SASTE - School of Arts, Sciences and Teacher Education',
  'SOM - School of Medicine',
  'Graduate School',
  'Basic Education Unit'];
-- Which services ask the client for their department (only Assessment, set once when the column is added)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'services' AND column_name = 'ask_department') THEN
    ALTER TABLE services ADD COLUMN ask_department BOOLEAN NOT NULL DEFAULT FALSE;
    UPDATE services SET ask_department = TRUE WHERE prefix = 'A';
  END IF;
END $$;

-- Seed data
INSERT INTO settings (id) VALUES (1) ON CONFLICT DO NOTHING;

INSERT INTO services (name, prefix, description, avg_service_minutes, public_kiosk, ask_department) VALUES
  ('Assessment', 'A', 'Statement of Account, clearance, exam permit, enrollment assessment', 5, TRUE, TRUE),
  ('Cashiering', 'C', 'Registration fee, tuition, down payment, other fees', 3, TRUE, FALSE),
  ('Check Requisition & Releasing', 'R', 'Verification and release of approved checks', 6, TRUE, FALSE),
  ('Payroll', 'P', 'Payroll, benefits and deduction concerns (employees)', 8, TRUE, FALSE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO transaction_types (service_id, name)
SELECT s.id, t.name FROM services s
JOIN (VALUES
  ('A','Enrollment assessment'), ('A','Statement of Account'), ('A','Clearance'), ('A','Examination permit'),
  ('C','Registration fee'), ('C','Down payment'), ('C','Tuition payment'), ('C','Other fees'),
  ('R','Check release'), ('R','Check requisition follow-up'),
  ('P','Payroll concern'), ('P','Benefits'), ('P','Deductions')
) AS t(prefix, name) ON t.prefix = s.prefix
ON CONFLICT (service_id, name) DO NOTHING;
