-- Migration 0003_site_analytics_tags
--
-- Stores the site's public analytics configuration in the existing D1-backed
-- site_settings table. GET /api/_site/settings reads this row and returns it
-- as analyticsTags. The upsert is idempotent and ensures an existing row has
-- exactly the supplied Cloudflare token and Plausible source/domain.

INSERT INTO site_settings (key, value) VALUES (
  'analyticsTags',
  '{"cloudflare":"1290f712e1cf45e3bce683370c5c30ea","plausible":{"src":"https://plausible.shipsolo.io/js/script.js","domain":"pvfcalculator.com"}}'
)
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
