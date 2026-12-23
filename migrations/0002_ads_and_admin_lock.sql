-- POM POM GROUP — Additive Migration: 11 Platform Ad URLs & Video Ad Assignment
-- Safe and repeatable. Does NOT delete or overwrite existing user or video records.
-- Note: Adding `assigned_ad_urls_json` to `videos` is guarded in worker/index.ts via PRAGMA table_info(videos).
-- If applying manually on an older D1 database where `assigned_ad_urls_json` does not exist yet, run once:
--   ALTER TABLE videos ADD COLUMN assigned_ad_urls_json TEXT NOT NULL DEFAULT '[]';

INSERT OR IGNORE INTO advertisements (
  id, group_id, sort_order, title_en, title_bn, network_name, target_url,
  enabled, required_ads, countdown_seconds, unlock_duration_minutes
) VALUES
  ('ad-pool-01', 'grp-standard', 1, 'Sponsor Link 01', 'স্পনসর লিংক ০১', 'arwf.org', 'https://arwf.org/4/268e1645e2ede4000fc61453e86fca74', 1, 5, 5, 60),
  ('ad-pool-02', 'grp-standard', 2, 'Sponsor Link 02', 'স্পনসর লিংক ০২', 'auctionr.org', 'https://auctionr.org/4/931f2541af80c6c6e5d06dd24fcadfb4', 1, 5, 5, 60),
  ('ad-pool-03', 'grp-standard', 3, 'Sponsor Link 03', 'স্পনসর লিংক ০৩', 'auctionr.org', 'https://auctionr.org/4/9d52a84cdfb6ee6230ce78f4c984391c', 1, 5, 5, 60),
  ('ad-pool-04', 'grp-standard', 4, 'Sponsor Link 04', 'স্পনসর লিংক ০৪', 'asiafilm.org', 'https://asiafilm.org/4/2c1e1bb91c12e81780e7491f051473df', 1, 5, 5, 60),
  ('ad-pool-05', 'grp-standard', 5, 'Sponsor Link 05', 'স্পনসর লিংক ০৫', 'auctionr.org', 'https://auctionr.org/4/1a25dcded776850c679bf930fef410ce', 1, 5, 5, 60),
  ('ad-pool-06', 'grp-standard', 6, 'Sponsor Link 06', 'স্পনসর লিংক ০৬', 'asiafilm.org', 'https://asiafilm.org/4/c133f85ee844bb9b38d4ba07495b9f30', 1, 5, 5, 60),
  ('ad-pool-07', 'grp-standard', 7, 'Sponsor Link 07', 'স্পনসর লিংক ০৭', 'asiafilm.org', 'https://asiafilm.org/4/3bd80e4a46fc298c2401cc0798e0e870', 1, 5, 5, 60),
  ('ad-pool-08', 'grp-standard', 8, 'Sponsor Link 08', 'স্পনসর লিংক ০৮', 'asiafilm.org', 'https://asiafilm.org/4/4afe6519d68bdd1362edcd80ecfa3057', 1, 5, 5, 60),
  ('ad-pool-09', 'grp-standard', 9, 'Sponsor Link 09', 'স্পনসর লিংক ০৯', 'asiafilm.org', 'https://asiafilm.org/4/0c01dd0141ed410962c5b4a9eb0a86c8', 1, 5, 5, 60),
  ('ad-pool-10', 'grp-standard', 10, 'Sponsor Link 10', 'স্পনসর লিংক ১০', 'auctionr.org', 'https://auctionr.org/4/93b175fb00b5407f2dfa6456ae852e7c', 1, 5, 5, 60),
  ('ad-pool-11', 'grp-standard', 11, 'Sponsor Link 11', 'স্পনসর লিংক ১১', 'asiafilm.org', 'https://asiafilm.org/4/2f2c61836d6e9328ab3485b65d8b3fae', 1, 5, 5, 60);
