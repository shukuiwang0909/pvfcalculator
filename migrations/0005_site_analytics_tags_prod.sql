-- Migration 0005_site_analytics_tags_prod
--
-- Stores the production public analytics configuration in the existing
-- D1-backed site_settings row under key "analyticsTags".
-- GET /api/_site/settings reads this row and returns it as analyticsTags, and
-- GET /api/_site/analytics-config uses it as the compatibility fallback when
-- site_analytics_config has no row. The values are public browser tag ids and
-- settings, not secrets.
--
-- Idempotent upsert in the same style as migrations/0003_site_analytics_tags.sql:
-- re-running the migration sets the analyticsTags row to exactly the supplied
-- object and never alters any other settings row or the schema. Apply it to
-- the same D1 database as the earlier migrations (binding `DB`, database
-- `pvfcalculator-events`) in preview and production.

INSERT INTO site_settings (key, value) VALUES (
  'analyticsTags',
  '{"ga4":"G-PKFFM8ZL3T","clarity":"ztem36rs3x","cloudflare":"1290f712e1cf45e3bce683370c5c30ea","plausible":{"src":"https://plausible.shipsolo.io/js/script.js","domain":"pvfcalculator.com"}}'
)
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
