-- Migration 0002_site_analytics_config
--
-- D1 schema for the site's own analytics configuration, read by
-- functions/api/_site/analytics-config.ts (GET /api/_site/analytics-config)
-- and updated through the same route by an administrator when the Pages
-- environment provides ANALYTICS_CONFIG_TOKEN or SITE_ADMIN_TOKEN.
--
-- Add-only: this migration creates the table idempotently and seeds the values
-- stored in Shipsite's site settings (analyticsTags) once. It installs no
-- deletion trigger and stores no visitor data here.
--
-- Apply from the repository root, before deploying:
--
--   Preview:    npx wrangler d1 migrations apply pvfcalculator-events --remote --env preview
--   Production: npx wrangler d1 migrations apply pvfcalculator-events --remote

CREATE TABLE IF NOT EXISTS site_analytics_config (
  id TEXT PRIMARY KEY,
  plausible_src TEXT NOT NULL,
  data_domain TEXT NOT NULL,
  cloudflare_token TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO site_analytics_config
  (id, plausible_src, data_domain, cloudflare_token, enabled, updated_at)
VALUES (
  'default',
  'https://plausible.shipsolo.io/js/script.js',
  'pvfcalculator.com',
  '1290f712e1cf45e3bce683370c5c30ea',
  1,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);
