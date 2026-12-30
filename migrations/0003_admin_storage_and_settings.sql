-- POM POM GROUP — Additive Migration: Media Storage, Multi-Part Videos, Banners & App Settings
-- Safe and repeatable. Does NOT delete, truncate, or modify existing user or video records.

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('video', 'thumbnail', 'banner', 'logo')),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  total_chunks INTEGER NOT NULL DEFAULT 1,
  uploaded_chunks INTEGER NOT NULL DEFAULT 0,
  storage_backend TEXT NOT NULL DEFAULT 'd1' CHECK (storage_backend IN ('d1', 'r2')),
  r2_key TEXT,
  status TEXT NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading', 'ready', 'failed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_media_assets_type_status ON media_assets(asset_type, status);
CREATE INDEX IF NOT EXISTS idx_media_assets_owner ON media_assets(owner_user_id);

CREATE TABLE IF NOT EXISTS media_chunks (
  asset_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  data BLOB NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (asset_id, chunk_index),
  FOREIGN KEY (asset_id) REFERENCES media_assets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS video_parts (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL,
  part_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  media_asset_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (video_id, part_number),
  FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_video_parts_video ON video_parts(video_id, part_number);

CREATE TABLE IF NOT EXISTS site_banners (
  id TEXT PRIMARY KEY,
  title_en TEXT NOT NULL,
  title_bn TEXT NOT NULL,
  subtitle_en TEXT NOT NULL DEFAULT '',
  subtitle_bn TEXT NOT NULL DEFAULT '',
  image_asset_id TEXT,
  image_url TEXT NOT NULL,
  link_to TEXT NOT NULL DEFAULT '/',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_site_banners_order ON site_banners(sort_order ASC);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
