import http from 'http';
import { WebSocketServer } from 'ws';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || process.env.SERVER_PORT) || 3000;
const SEED = Number(process.env.SEED) || 20260101;
const SAVE_FILE = path.join(__dirname, 'world.json');
const DIST_DIR = path.join(__dirname, '..', 'dist');
const DATABASE_URL = process.env.DATABASE_URL || '';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.woff': 'font/woff', '.woff2': 'font/woff2',
};

const SPAWN_RADIUS = 28;
const AFK_POS = { x: 0, y: 90, z: 0 };
const START_MONEY = 250;
const START_SHARDS = 0;
const SHARD_INTERVAL = 30000;

const SHOP_BUYS = {
  dirt: { item: 2, name: 'Dirt', price: 2 }, cobble: { item: 4, name: 'Cobblestone', price: 4 },
  sand: { item: 5, name: 'Sand', price: 5 }, wood: { item: 6, name: 'Oak Log', price: 8 },
  coal: { item: 12, name: 'Coal Ore', price: 15 }, iron: { item: 13, name: 'Iron Ore', price: 25 },
  glass: { item: 9, name: 'Glass', price: 12 }, crafting_table: { item: 14, name: 'Crafting Table', price: 40 },
  obsidian: { item: 16, name: 'Obsidian', price: 120 }, spawner: { item: 15, name: 'Spawner', price: 1500 },
};
const SHOP_SELLS = {
  dirt: { item: 2, name: 'Dirt', price: 1 }, cobble: { item: 4, name: 'Cobblestone', price: 2 },
  sand: { item: 5, name: 'Sand', price: 3 }, wood: { item: 6, name: 'Oak Log', price: 4 },
  planks: { item: 8, name: 'Planks', price: 1 }, coal: { item: 12, name: 'Coal Ore', price: 8 },
  iron: { item: 13, name: 'Iron Ore', price: 14 },
};
const ORDERS = [
  { id: 'sand', item: 5, name: 'Sand', reward: 5 },
  { id: 'cobble', item: 4, name: 'Cobblestone', reward: 3 },
  { id: 'iron', item: 13, name: 'Iron Ore', reward: 20 },
];
const SHARD_SHOP = {
  crystal: { item: 201, name: 'End Crystal', shards: 48 },
  totem: { item: 202, name: 'Totem of Undying', shards: 96 },
  gapple: { item: 203, name: 'Golden Apple', shards: 16 },
  obsidian: { item: 16, name: 'Obsidian x8', shards: 12, amount: 8 },
  spawner: { item: 15, name: 'Spawner', shards: 64 },
};

const players = new Map();
const edits = new Map(); // key "x,y,z" -> [x,y,z,id]
const profiles = new Map(); // name -> profile
const auctions = [];
let nextId = 1;
let nextAuctionId = 1;
let pool = null;

const dirtyProfiles = new Set();
const dirtyBlocks = new Set();
let auctionsDirty = false;
let metaDirty = false;

function nowIso() { return new Date().toISOString(); }

function makePool() {
  if (!DATABASE_URL) return null;
  const needsSsl = !/localhost|127\.0\.0\.1/.test(DATABASE_URL);
  return new Pool({
    connectionString: DATABASE_URL,
    ssl: needsSsl ? { rejectUnauthorized: false } : false,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
}

async function initDb() {
  if (!pool) return;
  await pool.query(`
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
      seller_name TEXT NOT NULL,
      item_id INTEGER NOT NULL,
      count INTEGER NOT NULL,
      price INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS auctions_created_idx ON auctions(created_at DESC);
    CREATE INDEX IF NOT EXISTS world_blocks_updated_idx ON world_blocks(updated_at DESC);
    CREATE INDEX IF NOT EXISTS accounts_last_seen_idx ON accounts(last_seen DESC);
  `);
}

function defaultProfile(name) {
  return {
    name,
    money: START_MONEY,
    shards: START_SHARDS,
    home: null,
    spawn: { x: 0.5, y: 90, z: 0.5 },
    pos: { x: 0.5, y: 90, z: 0.5 },
    yaw: 0, pitch: 0,
    gotKit: false,
    afk: false,
    inventory: [],
    lastSeen: nowIso(),
  };
}

function normalizeProfile(name, raw = {}) {
  const p = defaultProfile(name);
  p.money = Number.isFinite(Number(raw.money)) ? Number(raw.money) : p.money;
  p.shards = Number.isFinite(Number(raw.shards)) ? Number(raw.shards) : p.shards;
  p.home = raw.home && Number.isFinite(raw.home.x) && Number.isFinite(raw.home.y) && Number.isFinite(raw.home.z)
    ? { x: Number(raw.home.x), y: Number(raw.home.y), z: Number(raw.home.z) } : null;
  p.spawn = raw.spawn && Number.isFinite(raw.spawn.x) ? { x: Number(raw.spawn.x), y: Number(raw.spawn.y), z: Number(raw.spawn.z) } : p.spawn;
  p.pos = raw.pos && Number.isFinite(raw.pos.x) ? { x: Number(raw.pos.x), y: Number(raw.pos.y), z: Number(raw.pos.z) } : { ...p.spawn };
  p.yaw = Number.isFinite(Number(raw.yaw)) ? Number(raw.yaw) : 0;
  p.pitch = Number.isFinite(Number(raw.pitch)) ? Number(raw.pitch) : 0;
  p.gotKit = !!raw.gotKit;
  p.afk = !!raw.afk;
  p.inventory = Array.isArray(raw.inventory) ? raw.inventory.slice(0, 36).map(normalizeSlot) : [];
  p.lastSeen = raw.lastSeen || nowIso();
  return p;
}

function normalizeSlot(s) {
  if (!s || !Number.isInteger(s.id) || s.id <= 0) return null;
  const count = Math.max(1, Math.min(64, parseInt(s.count, 10) || 1));
  return { id: s.id, count };
}

function hydrateFromLegacy(raw) {
  if (!raw || typeof raw !== 'object') return;
  if (Array.isArray(raw.edits)) {
    for (const e of raw.edits) {
      if (!Array.isArray(e) || e.length < 4) continue;
      const [x, y, z, id] = e.map(Number);
      if (![x,y,z,id].every(Number.isInteger)) continue;
      edits.set(`${x},${y},${z}`, [x, y, z, id]);
    }
  }
  if (raw.profiles && typeof raw.profiles === 'object') {
    for (const [name, v] of Object.entries(raw.profiles)) {
      profiles.set(name, normalizeProfile(name, v));
      dirtyProfiles.add(name);
    }
  }
  if (Array.isArray(raw.auctions)) {
    auctions.length = 0;
    for (const a of raw.auctions) {
      if (!a) continue;
      const id = parseInt(a.id, 10);
      if (!Number.isFinite(id)) continue;
      auctions.push({ id, sellerName: String(a.sellerName || 'unknown'), item: parseInt(a.item,10)||0, count: parseInt(a.count,10)||1, price: parseInt(a.price,10)||0, createdAt: a.createdAt || nowIso() });
      nextAuctionId = Math.max(nextAuctionId, id + 1);
    }
  }
}

async function loadWorld() {
  if (pool) {
    await initDb();
    const metaRes = await pool.query('SELECT seed FROM world_meta WHERE id=$1', ['main']);
    if (!metaRes.rows[0]) {
      await pool.query('INSERT INTO world_meta (id, seed) VALUES ($1,$2) ON CONFLICT (id) DO NOTHING', ['main', SEED]);
      // import legacy file once if present
      if (fs.existsSync(SAVE_FILE)) {
        try { hydrateFromLegacy(JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8'))); console.log('Imported legacy world.json into memory; will flush to DB.'); } catch {}
      }
    }
    const [blockRes, acctRes, auctionRes] = await Promise.all([
      pool.query('SELECT x,y,z,block_id FROM world_blocks'),
      pool.query('SELECT * FROM accounts'),
      pool.query('SELECT id,seller_name,item_id,count,price,created_at FROM auctions ORDER BY created_at DESC'),
    ]);
    for (const row of blockRes.rows) edits.set(`${row.x},${row.y},${row.z}`, [Number(row.x), Number(row.y), Number(row.z), Number(row.block_id)]);
    for (const row of acctRes.rows) {
      profiles.set(row.name, normalizeProfile(row.name, {
        money: row.money, shards: row.shards,
        home: row.home_x == null ? null : { x: Number(row.home_x), y: Number(row.home_y), z: Number(row.home_z) },
        spawn: row.spawn_x == null ? null : { x: Number(row.spawn_x), y: Number(row.spawn_y), z: Number(row.spawn_z) },
        pos: row.spawn_x == null ? null : { x: Number(row.spawn_x), y: Number(row.spawn_y), z: Number(row.spawn_z) },
        yaw: row.yaw, pitch: row.pitch, gotKit: row.got_kit, afk: row.afk, inventory: row.inventory, lastSeen: row.last_seen,
      }));
    }
    auctions.length = 0;
    for (const row of auctionRes.rows) {
      auctions.push({ id: Number(row.id), sellerName: row.seller_name, item: Number(row.item_id), count: Number(row.count), price: Number(row.price), createdAt: row.created_at });
      nextAuctionId = Math.max(nextAuctionId, Number(row.id) + 1);
    }
    // if DB was empty but we imported legacy, mark dirty
    if (blockRes.rows.length === 0 && edits.size > 0) { for (const k of edits.keys()) dirtyBlocks.add(k); }
    if (acctRes.rows.length === 0 && profiles.size > 0) { for (const name of profiles.keys()) dirtyProfiles.add(name); }
    if (auctionRes.rows.length === 0 && auctions.length > 0) auctionsDirty = true;
    console.log(`Loaded from Supabase: ${edits.size} edits, ${profiles.size} profiles, ${auctions.length} auctions`);
    return;
  }
  try {
    if (fs.existsSync(SAVE_FILE)) {
      hydrateFromLegacy(JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8')));
      dirtyProfiles.clear(); dirtyBlocks.clear(); auctionsDirty = false;
      console.log(`Loaded ${edits.size} edits, ${profiles.size} profiles, ${auctions.length} auctions from ${SAVE_FILE}`);
    }
  } catch (err) { console.warn('Could not load save file:', err.message); }
}

function snapshotData() {
  const profObj = {};
  for (const [k, v] of profiles.entries()) profObj[k] = v;
  return { seed: SEED, edits: [...edits.values()], profiles: profObj, auctions };
}

async function saveWorld() {
  if (pool) {
    const profileNames = [...dirtyProfiles];
    const blockKeys = [...dirtyBlocks];
    const doAuctions = auctionsDirty;
    if (profileNames.length === 0 && blockKeys.length === 0 && !doAuctions) return;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const name of profileNames) {
        const p = profiles.get(name);
        if (!p) continue;
        await client.query(`
          INSERT INTO accounts (name,money,shards,home_x,home_y,home_z,spawn_x,spawn_y,spawn_z,yaw,pitch,got_kit,afk,inventory,updated_at,last_seen)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,NOW(),NOW())
          ON CONFLICT (name) DO UPDATE SET
            money=EXCLUDED.money, shards=EXCLUDED.shards,
            home_x=EXCLUDED.home_x, home_y=EXCLUDED.home_y, home_z=EXCLUDED.home_z,
            spawn_x=EXCLUDED.spawn_x, spawn_y=EXCLUDED.spawn_y, spawn_z=EXCLUDED.spawn_z,
            yaw=EXCLUDED.yaw, pitch=EXCLUDED.pitch, got_kit=EXCLUDED.got_kit, afk=EXCLUDED.afk,
            inventory=EXCLUDED.inventory, updated_at=NOW(), last_seen=NOW()
        `, [name, p.money, p.shards, p.home?.x ?? null, p.home?.y ?? null, p.home?.z ?? null, p.pos?.x ?? 0.5, p.pos?.y ?? 90, p.pos?.z ?? 0.5, p.yaw||0, p.pitch||0, !!p.gotKit, !!p.afk, JSON.stringify(p.inventory || [])]);
      }
      for (const key of blockKeys) {
        const e = edits.get(key);
        if (!e) continue;
        const [x,y,z,blockId] = e;
        await client.query(`
          INSERT INTO world_blocks (x,y,z,block_id,updated_at) VALUES ($1,$2,$3,$4,NOW())
          ON CONFLICT (x,y,z) DO UPDATE SET block_id=EXCLUDED.block_id, updated_at=NOW()
        `, [x,y,z,blockId]);
      }
      if (doAuctions) {
        await client.query('DELETE FROM auctions');
        for (const a of auctions) {
          await client.query(`INSERT INTO auctions (id,seller_name,item_id,count,price,created_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO UPDATE SET seller_name=EXCLUDED.seller_name,item_id=EXCLUDED.item_id,count=EXCLUDED.count,price=EXCLUDED.price`, [a.id, a.sellerName, a.item, a.count, a.price, a.createdAt || nowIso()]);
        }
      }
      await client.query('COMMIT');
      for (const name of profileNames) dirtyProfiles.delete(name);
      for (const key of blockKeys) dirtyBlocks.delete(key);
      if (doAuctions) auctionsDirty = false;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return;
  }

  if (dirtyProfiles.size === 0 && dirtyBlocks.size === 0 && !auctionsDirty && !metaDirty) return;
  fs.writeFileSync(SAVE_FILE, JSON.stringify(snapshotData()));
  dirtyProfiles.clear(); dirtyBlocks.clear(); auctionsDirty = false; metaDirty = false;
}

function markProfile(name) { if (name) dirtyProfiles.add(name); }
function markBlock(key) { if (key) dirtyBlocks.add(key); }
function markAuctions() { auctionsDirty = true; }

function getProfile(name) {
  let p = profiles.get(name);
  if (!p) { p = defaultProfile(name); profiles.set(name, p); markProfile(name); }
  return p;
}

function publicPlayer(p) { return { id: p.id, name: p.name, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, money: p.money, shards: p.shards, afk: !!p.afk }; }
function send(ws, obj) { if (ws.readyState === 1) try { ws.send(JSON.stringify(obj)); } catch { /* ignore */ } }
function broadcast(obj, except) { const data = JSON.stringify(obj); for (const p of players.values()) { if (p.ws !== except && p.ws.readyState === 1) { try { p.ws.send(data); } catch { /* ignore */ } } } }
function sys(p, text) { send(p.ws, { type: 'chat', system: true, text }); }
function broadcastSys(text) { broadcast({ type: 'chat', system: true, text }); }
function syncEconomy(p) { send(p.ws, { type: 'economy', money: p.money, shards: p.shards, afk: !!p.afk, home: p.home || null }); }
function inSpawn(x, z) { return Math.abs(x) <= SPAWN_RADIUS && Math.abs(z) <= SPAWN_RADIUS; }

function persistPlayerState(p) {
  if (!p.profile) return;
  p.profile.money = p.money;
  p.profile.shards = p.shards;
  p.profile.home = p.home || null;
  p.profile.pos = { x: p.x, y: p.y, z: p.z };
  p.profile.yaw = p.yaw;
  p.profile.pitch = p.pitch;
  p.profile.afk = !!p.afk;
  p.profile.lastSeen = nowIso();
  markProfile(p.name);
}

function giveStarterKit(p) {
  if (p.profile.gotKit) return;
  p.profile.gotKit = true;
  p.profile.inventory = [
    { id: 101, count: 1 }, { id: 103, count: 1 }, { id: 105, count: 1 }, { id: 14, count: 1 }, { id: 5, count: 16 }, { id: 6, count: 8 },
    null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null
  ];
  markProfile(p.name);
  send(p.ws, { type: 'inv', inventory: p.profile.inventory });
  sys(p, 'Starter kit granted.');
}

function handleCommand(p, raw) {
  const parts = raw.trim().slice(1).split(/\s+/);
  const cmd = (parts[0] || '').toLowerCase();
  const args = parts.slice(1);
  const profile = p.profile;

  if (cmd === 'help') { sys(p, 'Commands: /spawn /rtp /sethome /home /balance /shop /buy <item> [n] /sell <item> [n] /ah /ah sell <price> [n] /ah buy <id] /order list|<id> [n] /shardshop /shardbuy <item> /afk /pay <name> <amt>'); return; }
  if (cmd === 'spawn') { send(p.ws, { type: 'teleport', x: 0.5, y: 90, z: 0.5, reason: 'spawn' }); p.x = 0.5; p.y = 90; p.z = 0.5; persistPlayerState(p); sys(p, 'Teleported to spawn.'); return; }
  if (cmd === 'rtp') { const angle = Math.random() * Math.PI * 2; const dist = 120 + Math.floor(Math.random() * 380); const x = Math.round(Math.cos(angle) * dist) + 0.5; const z = Math.round(Math.sin(angle) * dist) + 0.5; send(p.ws, { type: 'teleport', x, y: 120, z, reason: 'rtp' }); p.x = x; p.y = 120; p.z = z; persistPlayerState(p); sys(p, `RTP: teleported to ${Math.floor(x)}, ${Math.floor(z)}. Use /sethome to stash.`); return; }
  if (cmd === 'sethome') { if (inSpawn(p.x, p.z)) { sys(p, 'You cannot sethome in spawn.'); return; } profile.home = { x: p.x, y: p.y, z: p.z }; p.home = profile.home; persistPlayerState(p); syncEconomy(p); sys(p, `Home set at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}.`); return; }
  if (cmd === 'home') { if (!profile.home) { sys(p, 'No home set. Use /sethome.'); return; } const h = profile.home; send(p.ws, { type: 'teleport', x: h.x, y: h.y, z: h.z, reason: 'home' }); p.x = h.x; p.y = h.y; p.z = h.z; persistPlayerState(p); sys(p, 'Teleported home.'); return; }
  if (cmd === 'balance' || cmd === 'bal' || cmd === 'money' || cmd === 'shards') { sys(p, `Balance: $${Math.floor(p.money)} | Shards: ${Math.floor(p.shards)}`); return; }
  if (cmd === 'shop') { sys(p, `Buy: ${Object.entries(SHOP_BUYS).map(([k,v]) => `${k} $${v.price}`).join(', ')}`); sys(p, `Sell: ${Object.entries(SHOP_SELLS).map(([k,v]) => `${k} $${v.price}`).join(', ')}`); sys(p, 'Use /buy <item> [amount] or /sell <item> [amount].'); return; }
  if (cmd === 'buy') { const key = (args[0] || '').toLowerCase(); const amt = Math.max(1, Math.min(64, parseInt(args[1] || '1', 10) || 1)); const entry = SHOP_BUYS[key]; if (!entry) { sys(p, 'Unknown item. Use /shop.'); return; } const cost = entry.price * amt; if (p.money < cost) { sys(p, `Not enough money. Need $${cost}.`); return; } p.money -= cost; persistPlayerState(p); send(p.ws, { type: 'give', item: entry.item, count: amt }); syncEconomy(p); sys(p, `Bought ${amt}x ${entry.name} for $${cost}.`); return; }
  if (cmd === 'sell') { const key = (args[0] || '').toLowerCase(); const amt = Math.max(1, Math.min(256, parseInt(args[1] || '1', 10) || 1)); const entry = SHOP_SELLS[key]; if (!entry) { sys(p, 'Unknown item. Use /shop.'); return; } p.pendingSell = { item: entry.item, count: amt, price: entry.price * amt, name: entry.name, token: Date.now() + Math.random() }; send(p.ws, { type: 'sell_request', item: entry.item, count: amt, price: entry.price * amt, name: entry.name, token: p.pendingSell.token }); return; }
  if (cmd === 'ah') {
    const sub = (args[0] || 'list').toLowerCase();
    if (sub === 'sell') { const price = Math.max(1, Math.min(1000000, parseInt(args[1] || '0', 10) || 0)); const amt = Math.max(1, Math.min(64, parseInt(args[2] || '1', 10) || 1)); if (!price) { sys(p, 'Usage: /ah sell <price> [amount] (sells selected hotbar item).'); return; } p.pendingAh = { price, count: amt, token: Date.now() + Math.random() }; send(p.ws, { type: 'ah_sell_request', count: amt, price, token: p.pendingAh.token }); return; }
    if (sub === 'buy') { const id = parseInt(args[1] || '0', 10); const idx = auctions.findIndex(a => a.id === id); if (idx < 0) { sys(p, 'Auction not found.'); return; } const a = auctions[idx]; if (p.money < a.price) { sys(p, `Need $${a.price}.`); return; } p.money -= a.price; const sellerProf = getProfile(a.sellerName); sellerProf.money = (Number(sellerProf.money) || 0) + a.price; markProfile(a.sellerName); auctions.splice(idx, 1); markAuctions(); persistPlayerState(p); send(p.ws, { type: 'give', item: a.item, count: a.count }); syncEconomy(p); for (const other of players.values()) if (other.name === a.sellerName) { other.money = Number(sellerProf.money); syncEconomy(other); sys(other, `Your auction #${id} sold for $${a.price}.`); } sys(p, `Bought auction #${id} for $${a.price}.`); return; }
    if (!auctions.length) { sys(p, 'Auction house is empty. Use /ah sell <price> [amount].'); return; }
    sys(p, 'AH: ' + auctions.slice(0, 8).map(a => `#${a.id} ${a.count}x item:${a.item} $${a.price} by ${a.sellerName}`).join(' | ')); return;
  }
  if (cmd === 'order' || cmd === 'orders') { const sub = (args[0] || 'list').toLowerCase(); if (sub === 'list') { sys(p, 'Orders: ' + ORDERS.map(o => `${o.id}: ${o.name} pays $${o.reward} each (/order ${o.id} <amount>)`).join(' | ')); return; } const order = ORDERS.find(o => o.id === sub); if (!order) { sys(p, 'Unknown order. Use /order list.'); return; } const amt = Math.max(1, Math.min(256, parseInt(args[1] || '1', 10) || 1)); p.pendingOrder = { item: order.item, count: amt, reward: order.reward * amt, name: order.name, token: Date.now() + Math.random() }; send(p.ws, { type: 'order_request', item: order.item, count: amt, reward: p.pendingOrder.reward, name: order.name, token: p.pendingOrder.token }); return; }
  if (cmd === 'shardshop') { sys(p, 'Shard shop: ' + Object.entries(SHARD_SHOP).map(([k,v]) => `${k} (${v.shards} shards)`).join(', ')); sys(p, 'Use /shardbuy <item>. Earn shards in /afk.'); return; }
  if (cmd === 'shardbuy') { const key = (args[0] || '').toLowerCase(); const entry = SHARD_SHOP[key]; if (!entry) { sys(p, 'Unknown shard item. Use /shardshop.'); return; } if (p.shards < entry.shards) { sys(p, `Need ${entry.shards} shards.`); return; } p.shards -= entry.shards; persistPlayerState(p); send(p.ws, { type: 'give', item: entry.item, count: entry.amount || 1 }); syncEconomy(p); sys(p, `Bought ${entry.name} for ${entry.shards} shards.`); return; }
  if (cmd === 'afk') { p.afk = !p.afk; if (p.afk) { p._prevPos = { x: p.x, y: p.y, z: p.z }; send(p.ws, { type: 'teleport', x: AFK_POS.x + 0.5, y: AFK_POS.y, z: AFK_POS.z + 0.5, reason: 'afk' }); sys(p, 'AFK mode enabled. You earn shards over time. Use /afk to leave.'); } else { const back = p._prevPos || { x: 0.5, y: 90, z: 0.5 }; send(p.ws, { type: 'teleport', x: back.x, y: back.y, z: back.z, reason: 'afk_leave' }); sys(p, 'AFK mode disabled.'); } persistPlayerState(p); syncEconomy(p); return; }
  if (cmd === 'pay') { const targetName = args[0]; const amt = Math.max(1, Math.floor(Number(args[1] || 0))); if (!targetName || !amt) { sys(p, 'Usage: /pay <name> <amount>'); return; } if (p.money < amt) { sys(p, 'Not enough money.'); return; } const target = [...players.values()].find(o => o.name.toLowerCase() === targetName.toLowerCase()); if (!target) { sys(p, 'Player not online.'); return; } p.money -= amt; target.money += amt; persistPlayerState(p); persistPlayerState(target); syncEconomy(p); syncEconomy(target); sys(p, `Paid $${amt} to ${target.name}.`); sys(target, `Received $${amt} from ${p.name}.`); return; }
  sys(p, `Unknown command: /${cmd}. Try /help`);
}


function serveStatic(req, res) {
  const rawPath = (req.url || '/').split('?')[0];
  let urlPath;
  try { urlPath = decodeURIComponent(rawPath); } catch { res.writeHead(400); res.end('Bad request'); return; }
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, seed: SEED, players: players.size, edits: edits.size, auctions: auctions.length, db: !!pool }));
    return;
  }
  const requested = urlPath === '/' ? '/index.html' : urlPath;
  const filePath = path.normalize(path.join(DIST_DIR, requested));
  const allowed = filePath === DIST_DIR || filePath.startsWith(DIST_DIR + path.sep);
  const sendIndex = () => {
    const indexPath = path.join(DIST_DIR, 'index.html');
    fs.readFile(indexPath, (err, data) => {
      if (err) { res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><meta charset="utf-8"><title>VortexRealm</title><body style="font-family:monospace;background:#0b1220;color:#dbe8ff;padding:40px"><h1>VortexRealm</h1><p>Client build not found. Run <code>npm run build</code> or <code>npm start</code>.</p></body>'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  };
  if (!allowed) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) { sendIndex(); return; }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const cache = urlPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end('Method Not Allowed'); return; }
  serveStatic(req, res);
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const id = nextId++;
  const player = { id, name: Vortexer, x: 0.5, y: 90, z: 0.5, yaw: 0, pitch: 0, ws, money: START_MONEY, shards: START_SHARDS, afk: false, profile: null, home: null, pendingSell: null, pendingOrder: null, pendingAh: null, invDirty: false };
  players.set(id, player);

  send(ws, { type: 'init', id, seed: SEED, edits: [...edits.values()], players: [...players.values()].filter((p) => p.id !== id).map(publicPlayer), spawnProtected: SPAWN_RADIUS });

  ws.on('message', (buf) => {
    let msg; try { msg = JSON.parse(buf.toString()); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'hello') {
      if (typeof msg.name === 'string') player.name = msg.name.slice(0, 24).replace(/[^\w \-]/g, '') || player.name;
      player.profile = getProfile(player.name);
      player.money = Number(player.profile.money) || START_MONEY;
      player.shards = Number(player.profile.shards) || START_SHARDS;
      player.home = player.profile.home || null;
      const pos = player.profile.pos || player.profile.spawn || { x: 0.5, y: 90, z: 0.5 };
      player.x = Number(pos.x) || 0.5; player.y = Number(pos.y) || 90; player.z = Number(pos.z) || 0.5;
      player.yaw = Number(player.profile.yaw) || 0; player.pitch = Number(player.profile.pitch) || 0;
      player.afk = !!player.profile.afk;
      if (!player.greeted) {
        player.greeted = true;
        giveStarterKit(player);
        broadcast({ type: 'join', player: publicPlayer(player) });
        broadcastSys(`${player.name} joined the Donut SMP realm.`);
      }
      send(ws, { type: 'inv', inventory: Array.isArray(player.profile.inventory) ? player.profile.inventory : [] });
      syncEconomy(player);
      send(ws, { type: 'teleport', x: player.x, y: player.y, z: player.z, reason: 'restore' });
      sys(player, 'Welcome to DonutSMP-in-a-browser! Use /help, /rtp to leave spawn, /shop, /ah, /order, /afk.');
      persistPlayerState(player);
      return;
    }

    if (msg.type === 'chat') {
      if (typeof msg.text !== 'string') return;
      const text = msg.text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 200);
      if (!text) return;
      const now = Date.now();
      if (now - (player.lastChat || 0) < 120) return;
      player.lastChat = now;
      if (text.startsWith('/')) { handleCommand(player, text); return; }
      broadcast({ type: 'chat', id, name: player.name, text, time: now });
      return;
    }

    if (msg.type === 'inv_sync') {
      if (!player.profile || !Array.isArray(msg.inventory)) return;
      player.profile.inventory = msg.inventory.slice(0, 36).map(normalizeSlot);
      markProfile(player.name);
      return;
    }

    if (msg.type === 'sell_confirm') {
      const p = player.pendingSell; if (!p || p.token !== msg.token) return;
      const count = Math.max(1, Math.min(256, parseInt(msg.count || p.count, 10) || p.count));
      player.money += Math.floor(p.price * (count / p.count));
      player.pendingSell = null;
      persistPlayerState(player); syncEconomy(player);
      sys(player, `Sold ${count}x ${p.name} for $${Math.floor(p.price * (count / p.count))}.`);
      return;
    }
    if (msg.type === 'sell_fail') { player.pendingSell = null; sys(player, 'Sell failed: not enough items.'); return; }

    if (msg.type === 'order_confirm') {
      const p = player.pendingOrder; if (!p || p.token !== msg.token) return;
      const count = Math.max(1, Math.min(256, parseInt(msg.count || p.count, 10) || p.count));
      const reward = Math.floor(p.reward * (count / p.count));
      player.money += reward; player.pendingOrder = null;
      persistPlayerState(player); syncEconomy(player);
      sys(player, `Order complete: delivered ${count}x ${p.name} for $${reward}.`);
      return;
    }
    if (msg.type === 'order_fail') { player.pendingOrder = null; sys(player, 'Order failed: missing items.'); return; }

    if (msg.type === 'ah_sell_confirm') {
      const p = player.pendingAh; if (!p || p.token !== msg.token) return;
      const item = parseInt(msg.item, 10); const count = Math.max(1, Math.min(64, parseInt(msg.count || p.count, 10) || p.count));
      if (!Number.isInteger(item) || item <= 0) { sys(player, 'AH sell failed: invalid item.'); return; }
      const a = { id: nextAuctionId++, sellerName: player.name, item, count, price: p.price, createdAt: nowIso() };
      auctions.unshift(a); if (auctions.length > 50) auctions.length = 50;
      player.pendingAh = null; markAuctions(); persistPlayerState(player);
      sys(player, `Listed auction #${a.id}: ${count}x item:${item} for $${p.price}.`);
      broadcastSys(`${player.name} listed ${count}x item:${item} on /ah for $${p.price} (id ${a.id}).`);
      return;
    }
    if (msg.type === 'ah_sell_fail') { player.pendingAh = null; sys(player, 'AH sell failed: no item to list.'); return; }

    if (msg.type === 'edit') {
      const { x, y, z, id: blockId } = msg;
      if (![x, y, z, blockId].every(Number.isInteger)) return;
      if (Math.abs(x) > 1e7 || Math.abs(z) > 1e7) return;
      if (y < 0 || y > 255) return;
      if (blockId < 0 || blockId > 255) return;
      if (inSpawn(x, z) && y >= 0) { sys(player, 'Spawn is protected.'); return; }
      const key = `${x},${y},${z}`;
      edits.set(key, [x, y, z, blockId]); markBlock(key);
      broadcast({ type: 'edit', x, y, z, id: blockId, from: id }, ws);
      return;
    }

    if (msg.type === 'move') {
      const { x, y, z, yaw, pitch } = msg;
      if (![x, y, z, yaw, pitch].every((n) => typeof n === 'number' && Number.isFinite(n))) return;
      player.x = Math.max(-1e6, Math.min(1e6, x)); player.y = Math.max(-100, Math.min(1000, y)); player.z = Math.max(-1e6, Math.min(1e6, z));
      player.yaw = yaw; player.pitch = pitch;
      if (player.profile) { player.profile.pos = { x: player.x, y: player.y, z: player.z }; player.profile.yaw = player.yaw; player.profile.pitch = player.pitch; }
      broadcast({ type: 'move', id, x: player.x, y: player.y, z: player.z, yaw, pitch }, ws);
      return;
    }

    if (msg.type === 'pvp_hit') {
      const targetId = parseInt(msg.targetId, 10);
      const dmg = Math.max(0.5, Math.min(8, Number(msg.damage) || 1));
      const target = players.get(targetId);
      if (!target || target.id === player.id) return;
      const dx = player.x - target.x, dy = player.y - target.y, dz = player.z - target.z;
      if (dx*dx+dy*dy+dz*dz > 36) return;
      if (inSpawn(target.x, target.z)) { sys(player, 'Cannot PvP in spawn.'); return; }
      send(target.ws, { type: 'pvp_damage', from: player.id, fromName: player.name, damage: dmg });
      return;
    }

    if (msg.type === 'state_sync') {
      if (player.profile && Array.isArray(msg.inventory)) player.profile.inventory = msg.inventory.slice(0, 36).map(normalizeSlot);
      if (Number.isFinite(msg.x)) { player.x = msg.x; player.y = msg.y; player.z = msg.z; }
      if (Number.isFinite(msg.yaw)) { player.yaw = msg.yaw; player.pitch = Number(msg.pitch) || 0; }
      persistPlayerState(player);
      return;
    }
  });

  ws.on('close', () => {
    persistPlayerState(player);
    players.delete(id);
    broadcast({ type: 'leave', id });
    broadcastSys(`${player.name} left the realm.`);
  });
  ws.on('error', () => {});
});

let saving = false;
async function saveWorldSafe() {
  if (saving) return;
  for (const p of players.values()) if (p.profile) { p.profile.pos = { x: p.x, y: p.y, z: p.z }; p.profile.yaw = p.yaw; p.profile.pitch = p.pitch; p.profile.money = p.money; p.profile.shards = p.shards; p.profile.home = p.home || p.profile.home; p.profile.afk = !!p.afk; markProfile(p.name); }
  saving = true;
  try { await saveWorld(); } finally { saving = false; }
}

setInterval(() => { saveWorldSafe().catch((err) => console.error('Save error:', err.message)); }, 10000);
setInterval(() => {
  for (const p of players.values()) {
    if (!p.profile) continue;
    const gain = p.afk ? 2 : 0;
    if (gain > 0) { p.shards += gain; p.profile.shards = p.shards; markProfile(p.name); syncEconomy(p); }
  }
}, SHARD_INTERVAL);

async function shutdown() {
  console.log('Shutting down, saving world...');
  try { await saveWorldSafe(); } catch (err) { console.error('Shutdown save failed:', err.message); }
  if (pool) await pool.end().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', () => { shutdown(); });
process.on('SIGTERM', () => { shutdown(); });

async function main() {
  pool = makePool();
  if (pool) console.log('DATABASE_URL detected: using Supabase/Postgres for persistence.');
  else console.log('DATABASE_URL not set: using local world.json file.');
  await loadWorld();
  const host = process.env.HOST || '0.0.0.0';
  server.listen(PORT, host, () => {
    const distReady = fs.existsSync(path.join(DIST_DIR, 'index.html'));
    console.log(`VortexRealm DonutSMP running at http://${host}:${PORT} (seed ${SEED})`);
    console.log(`  WS: ws://${host}:${PORT}/ws`);
    console.log(`  Client build: ${distReady ? 'found' : 'MISSING (run npm run build)'}`);
    console.log(`  Persistence: ${pool ? 'Supabase/Postgres' : 'local world.json'}`);
  });
}

main().catch((err) => { console.error('Fatal startup error:', err); process.exit(1); });

