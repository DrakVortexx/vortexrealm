import { B, IT, itemName } from '../world/blocks.js';

const P = B.PLANKS;
const S = IT.STICK;
const C = B.COBBLESTONE;

const KEY = { P, S, C };

function shaped(pattern) {
  return { pattern, key: KEY };
}

export const RECIPES = [
  {
    id: 'planks',
    name: 'Oak Planks',
    out: { id: B.PLANKS, count: 4 },
    ingredients: [{ id: B.WOOD, count: 1 }],
  },
  {
    id: 'sticks',
    name: 'Sticks',
    out: { id: IT.STICK, count: 4 },
    shaped: shaped(['P', 'P']),
  },
  {
    id: 'crafting_table',
    name: 'Crafting Table',
    out: { id: B.CRAFTING_TABLE, count: 1 },
    shaped: shaped(['PP', 'PP']),
  },
  {
    id: 'wood_pickaxe',
    name: 'Wooden Pickaxe',
    out: { id: IT.WOOD_PICKAXE, count: 1 },
    shaped: shaped(['PPP', '.S.', '.S.']),
  },
  {
    id: 'wood_axe',
    name: 'Wooden Axe',
    out: { id: IT.WOOD_AXE, count: 1 },
    shaped: shaped(['PP', 'PS', ' S']),
  },
  {
    id: 'wood_shovel',
    name: 'Wooden Shovel',
    out: { id: IT.WOOD_SHOVEL, count: 1 },
    shaped: shaped(['P', 'S', 'S']),
  },
  {
    id: 'stone_pickaxe',
    name: 'Stone Pickaxe',
    out: { id: IT.STONE_PICKAXE, count: 1 },
    shaped: shaped(['CCC', '.S.', '.S.']),
  },
  {
    id: 'stone_axe',
    name: 'Stone Axe',
    out: { id: IT.STONE_AXE, count: 1 },
    shaped: shaped(['CC', 'CS', ' S']),
  },
  {
    id: 'stone_shovel',
    name: 'Stone Shovel',
    out: { id: IT.STONE_SHOVEL, count: 1 },
    shaped: shaped(['C', 'S', 'S']),
  },
  {
    id: 'glass',
    name: 'Glass',
    out: { id: B.GLASS, count: 1 },
    ingredients: [{ id: B.SAND, count: 4 }],
  },
];

const patternCache = new Map();

function normalizePattern(recipe) {
  if (patternCache.has(recipe.id)) return patternCache.get(recipe.id);
  const raw = recipe.shaped.pattern;
  const width = Math.max(...raw.map((row) => row.length));
  const cells = raw.map((row) => row.replace(/ /g, '.').padEnd(width, '.').split(''));
  const rowEmpty = (row) => row.every((c) => c === '.');
  let r0 = 0;
  let r1 = cells.length - 1;
  while (r0 <= r1 && rowEmpty(cells[r0])) r0++;
  while (r1 >= r0 && rowEmpty(cells[r1])) r1--;
  const colEmpty = (c) => cells.every((row) => row[c] === '.');
  let c0 = 0;
  let c1 = width - 1;
  while (c0 <= c1 && colEmpty(c0)) c0++;
  while (c1 >= c0 && colEmpty(c1)) c1--;
  const rows = cells.slice(r0, r1 + 1).map((row) => row.slice(c0, c1 + 1));
  const out = { rows, height: rows.length, width: rows[0] ? rows[0].length : 0 };
  patternCache.set(recipe.id, out);
  return out;
}

function requiredMap(recipe) {
  const map = new Map();
  if (recipe.shaped) {
    const pat = normalizePattern(recipe);
    for (const row of pat.rows) {
      for (const ch of row) {
        if (ch === '.') continue;
        const id = recipe.shaped.key[ch];
        map.set(id, (map.get(id) || 0) + 1);
      }
    }
  } else {
    for (const ing of recipe.ingredients) {
      map.set(ing.id, (map.get(ing.id) || 0) + ing.count);
    }
  }
  return map;
}

export function recipeIngredients(recipe) {
  return [...requiredMap(recipe).entries()].map(([id, count]) => ({ id, count }));
}

function gridIdAt(grid, index) {
  const slot = grid[index];
  return slot ? slot.id : 0;
}

export function matchRecipe(grid) {
  const occupied = grid.map((slot) => (slot ? slot.id : 0));

  for (const recipe of RECIPES) {
    if (!recipe.shaped) {
      const need = requiredMap(recipe);
      const have = new Map();
      for (const id of occupied) {
        if (id) have.set(id, (have.get(id) || 0) + 1);
      }
      let ok = need.size === have.size;
      if (ok) {
        for (const [id, count] of need) {
          if ((have.get(id) || 0) !== count) {
            ok = false;
            break;
          }
        }
      }
      if (ok) return recipe;
      continue;
    }

    let minR = 3;
    let maxR = -1;
    let minC = 3;
    let maxC = -1;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (!occupied[r * 3 + c]) continue;
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
      }
    }
    if (maxR < 0) continue;

    const pat = normalizePattern(recipe);
    if (maxR - minR + 1 !== pat.height || maxC - minC + 1 !== pat.width) continue;

    let ok = true;
    for (let r = 0; r < pat.height && ok; r++) {
      for (let c = 0; c < pat.width; c++) {
        const ch = pat.rows[r][c];
        const expect = ch === '.' ? 0 : recipe.shaped.key[ch];
        const actual = occupied[(minR + r) * 3 + (minC + c)];
        if (expect !== actual) {
          ok = false;
          break;
        }
      }
    }
    if (ok) return recipe;
  }
  return null;
}

export function consumeGrid(grid) {
  for (let i = 0; i < grid.length; i++) {
    const slot = grid[i];
    if (!slot) continue;
    slot.count -= 1;
    if (slot.count <= 0) grid[i] = null;
  }
}

export function gridHasItems(grid) {
  return grid.some((slot) => !!slot);
}

export function returnGrid(inventory, grid) {
  for (let i = 0; i < grid.length; i++) {
    const slot = grid[i];
    if (!slot) continue;
    inventory.add(slot.id, slot.count);
    grid[i] = null;
  }
}

export function canFill(inventory, recipe) {
  if (!inventory) return false;
  for (const [id, count] of requiredMap(recipe)) {
    if (inventory.count(id) < count) return false;
  }
  return true;
}

export function fillGrid(inventory, recipe, grid) {
  if (gridHasItems(grid)) return false;
  if (!canFill(inventory, recipe)) return false;

  if (recipe.shaped) {
    const pat = normalizePattern(recipe);
    for (let r = 0; r < pat.height; r++) {
      for (let c = 0; c < pat.width; c++) {
        const ch = pat.rows[r][c];
        if (ch === '.') continue;
        const id = recipe.shaped.key[ch];
        if (inventory.remove(id, 1) < 1) return false;
        grid[r * 3 + c] = { id, count: 1 };
      }
    }
    return true;
  }

  let index = 0;
  for (const ing of recipe.ingredients) {
    for (let n = 0; n < ing.count; n++) {
      while (index < 9 && grid[index]) index++;
      if (index >= 9) return false;
      if (inventory.remove(ing.id, 1) < 1) return false;
      grid[index] = { id: ing.id, count: 1 };
      index++;
    }
  }
  return true;
}

export function canCraft(inventory, recipe) {
  return canFill(inventory, recipe);
}

export function craft(inventory, recipe) {
  if (!canCraft(inventory, recipe)) return false;
  for (const ing of recipeIngredients(recipe)) inventory.remove(ing.id, ing.count);
  inventory.add(recipe.out.id, recipe.out.count);
  return true;
}

export function recipeLabel(recipe) {
  return `${recipe.name} x${recipe.out.count}`;
}

export function ingredientLabel(ing) {
  return `${ing.count} ${itemName(ing.id)}`;
}
