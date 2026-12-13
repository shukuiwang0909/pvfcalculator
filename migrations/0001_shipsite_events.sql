-- Migration 0001_shipsite_events
--
-- D1 schema for the site's own event store, written by the Pages Function
-- functions/api/_site/events.ts (POST /api/_site/events) and by the Worker's
-- payment routes. Shipsite reads it on preview (QA) and in production (the
-- owner's data view).
--
-- Binding used by the Function: `DB` (wrangler.jsonc, database_name
-- "pvfcalculator-events"). The binding must stay in the config; never delete
-- it to make a deploy pass — apply this migration instead.
--
-- Apply from the repository root, before the first deploy in each environment:
--
--   Preview:    npx wrangler d1 migrations apply pvfcalculator-events --remote --env preview
--   Production: npx wrangler d1 migrations apply pvfcalculator-events --remote
--
-- If a Cloudflare Pages preview environment is backed by its own database,
-- substitute that database's name in the preview invocation (for example
-- `pvfcalculator-events-preview`); the DDL below is the same for both.
--
-- Add-only: this migration creates the table and its indexes idempotently. It
-- installs no deletion trigger; the 90-day cleanup is a separate, explicit
-- operation that requires the owner's consent.

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);

CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred_at
  ON shipsite_events (occurred_at);

CREATE INDEX IF NOT EXISTS idx_shipsite_events_name_occurred_at
  ON shipsite_events (name, occurred_at);
