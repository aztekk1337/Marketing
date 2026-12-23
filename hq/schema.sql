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
  replay_points TEXT,
  paper_stake REAL,
  paper_contracts INTEGER,
  paper_fee REAL,
  paper_pnl REAL
);
CREATE TABLE IF NOT EXISTS atlas_paper_account (
  id INTEGER PRIMARY KEY CHECK (id=1),
  starting_balance REAL DEFAULT 500,
  reset_at_ms INTEGER,
  enabled INTEGER DEFAULT 1,
  sizing_mode TEXT DEFAULT 'kelly',
  fixed_stake REAL DEFAULT 25
);
CREATE TABLE IF NOT EXISTS fomo_paper_account (
  id INTEGER PRIMARY KEY CHECK (id=1),
  starting_balance REAL NOT NULL,
  cash REAL NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS fomo_paper_positions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mint TEXT NOT NULL,
  symbol TEXT NOT NULL,
  pair_address TEXT,
  status TEXT NOT NULL,
  entry_usd REAL NOT NULL,
  entry_price REAL NOT NULL,
  tokens REAL NOT NULL,
  entry_fee_usd REAL NOT NULL,
  current_price REAL,
  exit_price REAL,
  exit_fee_usd REAL,
  pnl_usd REAL,
  exit_reason TEXT,
  safety_note TEXT,
  quote_source TEXT,
  opened_at_ms INTEGER NOT NULL,
  closed_at_ms INTEGER
);
CREATE TABLE IF NOT EXISTS fomo_paper_rejections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mint TEXT NOT NULL,
  symbol TEXT NOT NULL,
  reason TEXT NOT NULL,
  checked_at_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS atlas_background_run (
  id INTEGER PRIMARY KEY CHECK (id=1),
  last_run_ms INTEGER NOT NULL,
  summary TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS atlas_discord_state (
  id INTEGER PRIMARY KEY CHECK (id=1),
  last_hourly_ms INTEGER,
  last_error_fp TEXT,
  last_error_ms INTEGER,
  unhealthy INTEGER DEFAULT 0,
  cooldown_until_ms INTEGER
);
