-- Migration 0006_site_analytics_tags_prod_seed
--
-- Ensures the production public analytics configuration is stored in the
-- existing D1-backed site_settings row under key "analyticsTags".
-- GET /api/_site/settings reads this row and returns it as analyticsTags, and
-- GET /api/_site/analytics-config uses it as its primary configuration source.
-- These are public browser tag ids and settings, not secrets.
--
-- Idempotent upsert beside migrations/0001-0005: re-running sets the
-- analyticsTags row to exactly the supplied object without altering any other
-- settings row or the schema. Apply to the same D1 database as the earlier
-- migrations in preview and production.

INSERT INTO site_settings (key, value) VALUES (
  'analyticsTags',
  '{"ga4":"G-PKFFM8ZL3T","clarity":"ztem36rs3x","cloudflare":"1290f712e1cf45e3bce683370c5c30ea","plausible":{"src":"https://plausible.shipsolo.io/js/script.js","domain":"pvfcalculator.com"}}'
)
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
