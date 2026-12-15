export const MONEY_NAME = '$';
export const START_MONEY = 250;
export const START_SHARDS = 0;
export const AFK_SHARD_RATE = 1;
export const AFK_INTERVAL_MS = 30000;

export const SHOP_BUYS = [
  { id: 'dirt', item: 2, name: 'Dirt', price: 2 },
  { id: 'cobble', item: 4, name: 'Cobblestone', price: 4 },
  { id: 'sand', item: 5, name: 'Sand', price: 5 },
  { id: 'wood', item: 6, name: 'Oak Log', price: 8 },
  { id: 'iron', item: 13, name: 'Iron Ore', price: 25 },
  { id: 'coal', item: 12, name: 'Coal Ore', price: 15 },
  { id: 'glass', item: 9, name: 'Glass', price: 12 },
  { id: 'craft', item: 14, name: 'Crafting Table', price: 40 },
  { id: 'obsidian', item: 16, name: 'Obsidian', price: 120 },
];

export const SHOP_SELLS = [
  { id: 'dirt', item: 2, name: 'Dirt', price: 1 },
  { id: 'cobble', item: 4, name: 'Cobblestone', price: 2 },
  { id: 'sand', item: 5, name: 'Sand', price: 3 },
  { id: 'wood', item: 6, name: 'Oak Log', price: 4 },
  { id: 'planks', item: 8, name: 'Oak Planks', price: 1 },
  { id: 'coal', item: 12, name: 'Coal Ore', price: 8 },
  { id: 'iron', item: 13, name: 'Iron Ore', price: 14 },
];

export const SHARD_SHOP = [
  { id: 'spawner', name: 'Spawner Shard Pack', price: 64, type: 'block', item: 15, amount: 1 },
  { id: 'crystal', name: 'End Crystal', price: 48, type: 'item', item: 201, amount: 1 },
  { id: 'totem', name: 'Totem of Undying', price: 96, type: 'item', item: 202, amount: 1 },
  { id: 'gapple', name: 'Golden Apple', price: 16, type: 'item', item: 203, amount: 1 },
  { id: 'obsidian', name: 'Obsidian x8', price: 12, type: 'block', item: 16, amount: 8 },
];

export const DEFAULT_ORDERS = [
  { id: 'order_sand', name: 'Sand Delivery', item: 5, itemName: 'Sand', reward: 5, unit: 1 },
  { id: 'order_cobble', name: 'Cobble Delivery', item: 4, itemName: 'Cobblestone', reward: 3, unit: 1 },
  { id: 'order_iron', name: 'Iron Delivery', item: 13, itemName: 'Iron Ore', reward: 20, unit: 1 },
];

export function formatMoney(n) { return `$${Math.floor(n).toLocaleString()}`; }
