-- VortexRealm / DonutSMP schema for Supabase Postgres
-- Run this in the Supabase SQL editor (or psql) before/after deploy.

CREATE TABLE IF NOT EXISTS accounts (
  name TEXT PRIMARY KEY,
  money NUMERIC NOT NULL DEFAULT 250,
  shards NUMERIC NOT NULL DEFAULT 0,
  home_x DOUBLE PRECISION,
  home_y DOUBLE PRECISION,
  home_z DOUBLE PRECISION,
  spawn_x DOUBLE PRECISION,
  spawn_y DOUBLE PRECISION,
  spawn_z DOUBLE PRECISION,
  yaw DOUBLE PRECISION NOT NULL DEFAULT 0,
  pitch DOUBLE PRECISION NOT NULL DEFAULT 0,
  got_kit BOOLEAN NOT NULL DEFAULT FALSE,
  afk BOOLEAN NOT NULL DEFAULT FALSE,
  inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS world_meta (
  id TEXT PRIMARY KEY DEFAULT 'main',
  seed INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS world_blocks (
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  z INTEGER NOT NULL,
  block_id INTEGER NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (x, y, z)
);

CREATE TABLE IF NOT EXISTS auctions (
  id BIGINT PRIMARY KEY,
  seller_name TEXT NOT NULL REFERENCES accounts(name) ON DELETE CASCADE,
  item_id INTEGER NOT NULL,
  count INTEGER NOT NULL,
  price INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auctions_created_idx ON auctions(created_at DESC);
CREATE INDEX IF NOT EXISTS world_blocks_updated_idx ON world_blocks(updated_at DESC);
CREATE INDEX IF NOT EXISTS accounts_last_seen_idx ON accounts(last_seen DESC);
