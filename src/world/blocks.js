export const B = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  SAND: 5,
  WOOD: 6,
  LEAVES: 7,
  PLANKS: 8,
  GLASS: 9,
  WATER: 10,
  BEDROCK: 11,
  COAL_ORE: 12,
  IRON_ORE: 13,
  CRAFTING_TABLE: 14,
  SPAWNER: 15,
  OBSIDIAN: 16,
};

function def(id, name, tiles, opts = {}) {
  const t = typeof tiles === 'string'
    ? { top: tiles, bottom: tiles, side: tiles }
    : { top: tiles.top, bottom: tiles.bottom ?? tiles.top, side: tiles.side ?? tiles.top };
  return {
    id,
    name,
    tiles: t,
    color: opts.color ?? '#888888',
    solid: opts.solid ?? true,
    opaque: opts.opaque ?? true,
    transparent: opts.transparent ?? false,
    hardness: opts.hardness ?? 1,
    tool: opts.tool ?? null,
    drop: opts.drop ?? id,
  };
}

export const BLOCK_DEFS = {
  [B.GRASS]: def(B.GRASS, 'Grass Block', { top: 'grass_top', side: 'grass_side', bottom: 'dirt' }, {
    color: '#67a83e', hardness: 0.6, tool: 'shovel',
  }),
  [B.DIRT]: def(B.DIRT, 'Dirt', 'dirt', { color: '#8a5a34', hardness: 0.5, tool: 'shovel' }),
  [B.STONE]: def(B.STONE, 'Stone', 'stone', {
    color: '#8f8f8f', hardness: 1.5, tool: 'pickaxe', drop: B.COBBLESTONE,
  }),
  [B.COBBLESTONE]: def(B.COBBLESTONE, 'Cobblestone', 'cobblestone', {
    color: '#7d7d7d', hardness: 2, tool: 'pickaxe',
  }),
  [B.SAND]: def(B.SAND, 'Sand', 'sand', { color: '#e3d59a', hardness: 0.5, tool: 'shovel' }),
  [B.WOOD]: def(B.WOOD, 'Oak Log', { top: 'wood_top', side: 'wood_side', bottom: 'wood_top' }, {
    color: '#7a5230', hardness: 2, tool: 'axe',
  }),
  [B.LEAVES]: def(B.LEAVES, 'Leaves', 'leaves', { color: '#3f7a2e', hardness: 0.25, tool: 'axe' }),
  [B.PLANKS]: def(B.PLANKS, 'Oak Planks', 'planks', { color: '#b58a4f', hardness: 2, tool: 'axe' }),
  [B.GLASS]: def(B.GLASS, 'Glass', 'glass', {
    color: '#cfe9ff', solid: true, opaque: false, transparent: true, hardness: 0.3,
  }),
  [B.WATER]: def(B.WATER, 'Water', 'water', {
    color: '#3d6fd4', solid: false, opaque: false, transparent: true, hardness: 0,
  }),
  [B.BEDROCK]: def(B.BEDROCK, 'Bedrock', 'bedrock', { color: '#2c2c2c', hardness: Infinity }),
  [B.COAL_ORE]: def(B.COAL_ORE, 'Coal Ore', 'coal_ore', {
    color: '#4d4d4d', hardness: 3, tool: 'pickaxe',
  }),
  [B.IRON_ORE]: def(B.IRON_ORE, 'Iron Ore', 'iron_ore', {
    color: '#a98a6b', hardness: 3, tool: 'pickaxe',
  }),
  [B.CRAFTING_TABLE]: def(B.CRAFTING_TABLE, 'Crafting Table', {
    top: 'crafting_table_top', side: 'crafting_table_side', bottom: 'planks',
  }, { color: '#9c7038', hardness: 2.5, tool: 'axe' }),
  [B.SPAWNER]: def(B.SPAWNER, 'Spawner', { top: 'spawner', side: 'spawner', bottom: 'spawner' }, {
    color: '#4b5563', hardness: 4, tool: 'pickaxe', transparent: true, opaque: false,
  }),
  [B.OBSIDIAN]: def(B.OBSIDIAN, 'Obsidian', 'obsidian', {
    color: '#2a1f3d', hardness: 8, tool: 'pickaxe',
  }),
};

export const IT = {
  WOOD_PICKAXE: 101,
  STONE_PICKAXE: 102,
  WOOD_AXE: 103,
  STONE_AXE: 104,
  WOOD_SHOVEL: 105,
  STONE_SHOVEL: 106,
  STICK: 107,
  END_CRYSTAL: 201,
  TOTEM: 202,
  GOLDEN_APPLE: 203,
};

export const ITEM_DEFS = {
  [IT.WOOD_PICKAXE]: { id: IT.WOOD_PICKAXE, name: 'Wooden Pickaxe', tool: 'pickaxe', tier: 1, max: 1, color: '#b58a4f' },
  [IT.STONE_PICKAXE]: { id: IT.STONE_PICKAXE, name: 'Stone Pickaxe', tool: 'pickaxe', tier: 2, max: 1, color: '#8f8f8f' },
  [IT.WOOD_AXE]: { id: IT.WOOD_AXE, name: 'Wooden Axe', tool: 'axe', tier: 1, max: 1, color: '#b58a4f' },
  [IT.STONE_AXE]: { id: IT.STONE_AXE, name: 'Stone Axe', tool: 'axe', tier: 2, max: 1, color: '#8f8f8f' },
  [IT.WOOD_SHOVEL]: { id: IT.WOOD_SHOVEL, name: 'Wooden Shovel', tool: 'shovel', tier: 1, max: 1, color: '#b58a4f' },
  [IT.STONE_SHOVEL]: { id: IT.STONE_SHOVEL, name: 'Stone Shovel', tool: 'shovel', tier: 2, max: 1, color: '#8f8f8f' },
  [IT.STICK]: { id: IT.STICK, name: 'Stick', tool: null, tier: 0, max: 64, color: '#7a5230' },
  [IT.END_CRYSTAL]: { id: IT.END_CRYSTAL, name: 'End Crystal', tool: null, tier: 0, max: 16, color: '#d58cff', usable: 'crystal' },
  [IT.TOTEM]: { id: IT.TOTEM, name: 'Totem of Undying', tool: null, tier: 0, max: 1, color: '#f2c14e', usable: 'totem' },
  [IT.GOLDEN_APPLE]: { id: IT.GOLDEN_APPLE, name: 'Golden Apple', tool: null, tier: 0, max: 16, color: '#f5d76e', usable: 'food' },
};

export function isBlockItem(id) {
  return id > 0 && id < 100 && !!BLOCK_DEFS[id];
}

export function isItem(id) {
  return isBlockItem(id) || !!ITEM_DEFS[id];
}

export function itemName(id) {
  if (isBlockItem(id)) return BLOCK_DEFS[id].name;
  if (ITEM_DEFS[id]) return ITEM_DEFS[id].name;
  return 'Unknown';
}

export function itemColor(id) {
  if (isBlockItem(id)) return BLOCK_DEFS[id].color;
  if (ITEM_DEFS[id]) return ITEM_DEFS[id].color;
  return '#555';
}

export function itemMaxStack(id) {
  if (!isBlockItem(id) && ITEM_DEFS[id]) return ITEM_DEFS[id].max ?? 64;
  return 64;
}

export function getFaceTile(id, face) {
  const d = BLOCK_DEFS[id];
  if (!d) return 'stone';
  return d.tiles[face] ?? d.tiles.side;
}

export function isSolid(id) {
  const d = BLOCK_DEFS[id];
  return !!d && d.solid;
}

export function isTransparent(id) {
  const d = BLOCK_DEFS[id];
  return !d || d.transparent;
}

export function isOpaque(id) {
  const d = BLOCK_DEFS[id];
  return !!d && d.opaque;
}

export const DEFAULT_HOTBAR = [
  B.GRASS, B.DIRT, B.STONE, B.COBBLESTONE, B.SAND,
  B.WOOD, B.PLANKS, B.GLASS, B.CRAFTING_TABLE,
];

export const STARTING_TOOLS = [IT.WOOD_PICKAXE, IT.WOOD_AXE, IT.WOOD_SHOVEL];
