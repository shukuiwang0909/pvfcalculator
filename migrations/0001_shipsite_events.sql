-- shipsite_events: the site's own event table, read by Shipsite Studio (funnel and revenue)
-- and by QA on the preview. Rows are written only by the site's Worker
-- (POST /api/_site/events and the payment webhook).

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);

-- Funnel queries and the per-name time range reads.
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name_occurred_at
  ON shipsite_events (name, occurred_at);

-- Session-mode lookups (nothing is read in aggregate mode).
CREATE INDEX IF NOT EXISTS idx_shipsite_events_sid
  ON shipsite_events (sid);

-- Retention: rows older than 90 days are deleted by the Worker.
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred_at
  ON shipsite_events (occurred_at);
