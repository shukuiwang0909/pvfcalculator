-- Migration 0002_site_settings
--
-- D1 key/value settings for the site, read by GET /api/_site/settings
-- (functions/api/_site/settings.ts). It lives in the same database as
-- `shipsite_events` (binding `DB`, database `pvfcalculator-events`).
--
-- Apply from the repository root, before the first deploy in each environment:
--
--   Preview:    npx wrangler d1 migrations apply pvfcalculator-events --remote --env preview
--   Production: npx wrangler d1 migrations apply pvfcalculator-events --remote
--
-- Add-only and idempotent: the table is created only if missing, and the
-- seeded analyticsTags row is inserted only when the key does not exist yet.
-- Existing owner edits to a stored key are never overwritten by a re-run.

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT OR IGNORE INTO site_settings (key, value) VALUES (
  'analyticsTags',
  '{"cloudflare":"1290f712e1cf45e3bce683370c5c30ea","plausible":{"src":"https://plausible.shipsolo.io/js/script.js","domain":"pvfcalculator.com"}}'
);
