-- Migration 0004_site_analytics_config
--
-- Public analytics configuration for GET /api/_site/analytics-config.
-- The singleton row stores the Plausible script URL and data-domain, the
-- Cloudflare Web Analytics token, and an independent enable switch for each
-- vendor. These are public browser tag settings, not secrets.
--
-- Add-only and idempotent: re-running the migration never overwrites owner
-- edits. Apply it to the same D1 database as the existing site settings and
-- shipsite_events tables in preview and production.

CREATE TABLE IF NOT EXISTS site_analytics_config (
  id TEXT PRIMARY KEY CHECK (id = 'site'),
  plausible_src TEXT NOT NULL DEFAULT '',
  plausible_data_domain TEXT NOT NULL DEFAULT '',
  plausible_enabled INTEGER NOT NULL DEFAULT 0 CHECK (plausible_enabled IN (0, 1)),
  cloudflare_token TEXT NOT NULL DEFAULT '',
  cloudflare_enabled INTEGER NOT NULL DEFAULT 0 CHECK (cloudflare_enabled IN (0, 1))
);

INSERT OR IGNORE INTO site_analytics_config (
  id,
  plausible_src,
  plausible_data_domain,
  plausible_enabled,
  cloudflare_token,
  cloudflare_enabled
) VALUES (
  'site',
  'https://plausible.shipsolo.io/js/script.js',
  'pvfcalculator.com',
  1,
  '1290f712e1cf45e3bce683370c5c30ea',
  1
);
