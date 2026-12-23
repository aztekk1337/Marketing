CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hq_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS hq_sessions_expires ON hq_sessions(expires);
CREATE TABLE IF NOT EXISTS hq_login_limit (id INTEGER PRIMARY KEY CHECK(id=1), window INTEGER NOT NULL, attempts INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS atlas_cycle_outcomes (
  ticker TEXT PRIMARY KEY,
  asset TEXT NOT NULL,
  locked_call TEXT NOT NULL,
  action TEXT NOT NULL,
  prob_yes REAL,
  locked_at_ms INTEGER,
  close_time TEXT,
  outcome TEXT,
  resolved_at_ms INTEGER,
  updated_at_ms INTEGER NOT NULL,
  target_price REAL,
  call_ask REAL,
  call_ev REAL,
  replay_points TEXT
);
