import * as THREE from 'three';
import { BLOCK_DEFS, ITEM_DEFS } from '../world/blocks.js';

const TILE = 16;
const COLUMNS = 6;
const ICON = 64;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));

function noiseFill(ctx, base, vary, rng, alpha = 1) {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const d = (rng() * 2 - 1) * vary;
      ctx.fillStyle = `rgba(${clamp255(base[0] + d)},${clamp255(base[1] + d)},${clamp255(base[2] + d)},${alpha})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function blobs(ctx, color, count, maxSize, rng) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = Math.floor(rng() * TILE);
    const y = Math.floor(rng() * TILE);
    const w = 1 + Math.floor(rng() * maxSize);
    const h = 1 + Math.floor(rng() * maxSize);
    ctx.fillRect(x, y, w, h);
  }
}

const TILE_PAINTERS = {
  grass_top(ctx, rng) {
    noiseFill(ctx, [95, 150, 55], 20, rng);
    blobs(ctx, 'rgba(70,120,40,0.55)', 18, 2, rng);
    blobs(ctx, 'rgba(130,185,80,0.5)', 12, 1, rng);
  },
  grass_side(ctx, rng) {
    noiseFill(ctx, [125, 88, 52], 16, rng);
    for (let x = 0; x < TILE; x++) {
      const depth = 2 + Math.floor(rng() * 4);
      for (let y = 0; y < depth; y++) {
        const d = (rng() * 2 - 1) * 18;
        ctx.fillStyle = `rgb(${clamp255(95 + d)},${clamp255(150 + d)},${clamp255(55 + d)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    blobs(ctx, 'rgba(80,60,35,0.5)', 10, 2, rng);
  },
  dirt(ctx, rng) {
    noiseFill(ctx, [125, 88, 52], 20, rng);
    blobs(ctx, 'rgba(90,62,36,0.6)', 16, 2, rng);
    blobs(ctx, 'rgba(150,110,70,0.4)', 10, 1, rng);
  },
  stone(ctx, rng) {
    noiseFill(ctx, [135, 135, 135], 16, rng);
    blobs(ctx, 'rgba(100,100,100,0.55)', 14, 2, rng);
    blobs(ctx, 'rgba(165,165,165,0.4)', 8, 1, rng);
  },
  cobblestone(ctx, rng) {
    noiseFill(ctx, [125, 125, 125], 14, rng);
    ctx.strokeStyle = 'rgba(70,70,70,0.8)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const x = Math.floor(rng() * TILE);
      const y = Math.floor(rng() * TILE);
      ctx.strokeRect(x + 0.5, y + 0.5, 3 + Math.floor(rng() * 4), 3 + Math.floor(rng() * 4));
    }
    blobs(ctx, 'rgba(150,150,150,0.5)', 10, 2, rng);
  },
  sand(ctx, rng) {
    noiseFill(ctx, [221, 205, 148], 14, rng);
    blobs(ctx, 'rgba(200,182,124,0.5)', 12, 1, rng);
    blobs(ctx, 'rgba(240,228,180,0.5)', 8, 1, rng);
  },
  wood_top(ctx, rng) {
    noiseFill(ctx, [170, 130, 80], 10, rng);
    ctx.strokeStyle = 'rgba(110,80,45,0.8)';
    for (let r = 6; r >= 1; r -= 2) {
      ctx.strokeRect(8 - r + 0.5, 8 - r + 0.5, r * 2, r * 2);
    }
    ctx.fillStyle = 'rgba(100,72,40,0.9)';
    ctx.fillRect(7, 7, 2, 2);
  },
  wood_side(ctx, rng) {
    noiseFill(ctx, [122, 84, 49], 12, rng);
    for (let x = 0; x < TILE; x += 3) {
      ctx.fillStyle = `rgba(90,62,35,${0.3 + rng() * 0.4})`;
      ctx.fillRect(x, 0, 1, TILE);
    }
    blobs(ctx, 'rgba(150,110,68,0.4)', 8, 1, rng);
  },
  leaves(ctx, rng) {
    noiseFill(ctx, [62, 122, 46], 22, rng);
    blobs(ctx, 'rgba(35,80,28,0.7)', 22, 2, rng);
    blobs(ctx, 'rgba(95,160,66,0.6)', 14, 1, rng);
  },
  planks(ctx, rng) {
    noiseFill(ctx, [182, 140, 84], 12, rng);
    ctx.fillStyle = 'rgba(120,88,50,0.7)';
    for (let y = 0; y < TILE; y += 4) ctx.fillRect(0, y, TILE, 1);
    for (let y = 0; y < TILE; y += 8) {
      const x = 3 + Math.floor(rng() * 10);
      ctx.fillRect(x, y, 1, 4);
    }
    blobs(ctx, 'rgba(210,168,110,0.4)', 10, 1, rng);
  },
  glass(ctx, rng) {
    ctx.clearRect(0, 0, TILE, TILE);
    ctx.fillStyle = 'rgba(200,230,255,0.22)';
    ctx.fillRect(0, 0, TILE, TILE);
    ctx.strokeStyle = 'rgba(230,245,255,0.85)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, TILE - 1, TILE - 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(3.5, 12.5);
    ctx.lineTo(11.5, 4.5);
    ctx.stroke();
    if (rng() > 0.4) {
      ctx.beginPath();
      ctx.moveTo(9.5, 13.5);
      ctx.lineTo(12.5, 10.5);
      ctx.stroke();
    }
  },
  water(ctx, rng) {
    ctx.clearRect(0, 0, TILE, TILE);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const d = (rng() * 2 - 1) * 12;
        ctx.fillStyle = `rgba(${clamp255(48 + d)},${clamp255(108 + d)},${clamp255(205 + d)},0.72)`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = 'rgba(120,175,250,0.35)';
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(Math.floor(rng() * TILE), Math.floor(rng() * TILE), 3 + Math.floor(rng() * 4), 1);
    }
  },
  bedrock(ctx, rng) {
    noiseFill(ctx, [55, 55, 55], 18, rng);
    blobs(ctx, 'rgba(25,25,25,0.8)', 18, 3, rng);
    blobs(ctx, 'rgba(95,95,95,0.6)', 10, 2, rng);
  },
  coal_ore(ctx, rng) {
    noiseFill(ctx, [135, 135, 135], 14, rng);
    blobs(ctx, 'rgba(30,30,30,0.9)', 8, 3, rng);
    blobs(ctx, 'rgba(60,60,60,0.7)', 6, 2, rng);
  },
  iron_ore(ctx, rng) {
    noiseFill(ctx, [135, 135, 135], 14, rng);
    blobs(ctx, 'rgba(200,160,120,0.9)', 8, 3, rng);
    blobs(ctx, 'rgba(160,120,85,0.8)', 6, 2, rng);
  },
  crafting_table_top(ctx, rng) {
    noiseFill(ctx, [160, 118, 66], 10, rng);
    ctx.strokeStyle = 'rgba(90,62,32,0.9)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo((i * TILE) / 3, 0);
      ctx.lineTo((i * TILE) / 3, TILE);
      ctx.moveTo(0, (i * TILE) / 3);
      ctx.lineTo(TILE, (i * TILE) / 3);
      ctx.stroke();
    }
    ctx.strokeRect(0.5, 0.5, TILE - 1, TILE - 1);
  },
  crafting_table_side(ctx, rng) {
    noiseFill(ctx, [150, 108, 60], 10, rng);
    ctx.fillStyle = 'rgba(110,78,42,0.8)';
    ctx.fillRect(0, 0, TILE, 4);
    ctx.fillStyle = 'rgba(90,62,32,0.8)';
    for (let x = 0; x < TILE; x += 4) ctx.fillRect(x, 4, 1, TILE - 4);
    ctx.fillStyle = 'rgba(200,200,200,0.85)';
    ctx.fillRect(4, 8, 4, 1);
    ctx.fillRect(10, 7, 1, 4);
  },
  obsidian(ctx, rng) {
    noiseFill(ctx, [28, 20, 44], 10, rng);
    blobs(ctx, 'rgba(60,40,90,0.7)', 10, 3, rng);
    blobs(ctx, 'rgba(10,8,18,0.8)', 12, 2, rng);
    blobs(ctx, 'rgba(90,60,130,0.25)', 6, 2, rng);
  },
  spawner(ctx, rng) {
    ctx.clearRect(0,0,TILE,TILE);
    noiseFill(ctx, [40, 45, 55], 12, rng);
    ctx.strokeStyle = 'rgba(120,140,160,0.9)';
    ctx.strokeRect(1.5,1.5,TILE-3,TILE-3);
    ctx.strokeStyle = 'rgba(20,25,30,0.9)';
    for (let i=4;i<TILE;i+=4){ ctx.beginPath(); ctx.moveTo(i,2); ctx.lineTo(i,14); ctx.stroke(); ctx.beginPath(); ctx.moveTo(2,i); ctx.lineTo(14,i); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,120,60,0.5)';
    ctx.fillRect(6,6,4,4);
  },
};

export const TILE_NAMES = Object.keys(TILE_PAINTERS);

function paintTile(name, index) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const rng = mulberry32(1000 + index * 7919);
  TILE_PAINTERS[name](ctx, rng);
  return canvas;
}

function drawFace(ctx, src, origin, u, v) {
  ctx.save();
  ctx.setTransform(u.x / TILE, u.y / TILE, v.x / TILE, v.y / TILE, origin.x, origin.y);
  ctx.drawImage(src, 0, 0);
  ctx.restore();
}

function fillQuad(ctx, points, color) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function makeBlockIcon(top, side) {
  const canvas = document.createElement('canvas');
  canvas.width = ICON;
  canvas.height = ICON;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const topA = { x: 12, y: 18 };
  const topB = { x: 32, y: 6 };
  const topC = { x: 52, y: 18 };
  const topD = { x: 32, y: 30 };
  const leftA = { x: 12, y: 18 };
  const leftB = { x: 32, y: 30 };
  const leftC = { x: 32, y: 54 };
  const leftD = { x: 12, y: 42 };
  const rightA = { x: 32, y: 30 };
  const rightB = { x: 52, y: 18 };
  const rightC = { x: 52, y: 42 };
  const rightD = { x: 32, y: 54 };

  const u = (a, b) => ({ x: b.x - a.x, y: b.y - a.y });

  drawFace(ctx, top, topA, u(topA, topB), u(topA, topD));
  drawFace(ctx, side, leftA, u(leftA, leftB), u(leftA, leftD));
  drawFace(ctx, side, rightA, u(rightA, rightB), u(rightA, rightD));

  fillQuad(ctx, [topA, topB, topC, topD], 'rgba(255,255,255,0.06)');
  fillQuad(ctx, [leftA, leftB, leftC, leftD], 'rgba(0,0,0,0.22)');
  fillQuad(ctx, [rightA, rightB, rightC, rightD], 'rgba(0,0,0,0.08)');

  ctx.strokeStyle = 'rgba(0,0,0,0.32)';
  ctx.lineWidth = 1;
  const outline = [topA, topB, topC, rightC, rightD, leftD, topA];
  ctx.beginPath();
  ctx.moveTo(outline[0].x, outline[0].y);
  for (let i = 1; i < outline.length; i++) ctx.lineTo(outline[i].x, outline[i].y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(topA.x, topA.y);
  ctx.lineTo(topD.x, topD.y);
  ctx.lineTo(topC.x, topC.y);
  ctx.moveTo(topD.x, topD.y);
  ctx.lineTo(rightD.x, rightD.y);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function toolIcon(tool, tier) {
  const canvas = document.createElement('canvas');
  canvas.width = ICON;
  canvas.height = ICON;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const head = tier >= 2 ? '#b9bcc2' : '#d3a866';
  const headDark = tier >= 2 ? '#666b73' : '#7d542f';
  const line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  ctx.strokeStyle = '#4b3320'; ctx.lineWidth = 9; line(20, 53, 43, 21);
  ctx.strokeStyle = '#9a6b3d'; ctx.lineWidth = 5; line(20, 53, 43, 21);
  ctx.strokeStyle = 'rgba(255,225,180,0.4)'; ctx.lineWidth = 1.5; line(22, 50, 41, 23);
  if (tool === 'pickaxe') {
    ctx.strokeStyle = headDark; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(11, 27); ctx.quadraticCurveTo(32, 5, 53, 27); ctx.stroke();
    ctx.strokeStyle = head; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(12, 26); ctx.quadraticCurveTo(32, 7, 52, 26); ctx.stroke();
  } else if (tool === 'axe') {
    ctx.fillStyle = headDark; ctx.beginPath(); ctx.moveTo(31, 9); ctx.lineTo(55, 16); ctx.lineTo(50, 38); ctx.lineTo(33, 29); ctx.closePath(); ctx.fill();
    ctx.fillStyle = head; ctx.beginPath(); ctx.moveTo(34, 12); ctx.lineTo(50, 17); ctx.lineTo(47, 33); ctx.lineTo(35, 27); ctx.closePath(); ctx.fill();
  } else if (tool === 'shovel') {
    ctx.fillStyle = headDark; roundRect(ctx, 37, 6, 19, 27, 7); ctx.fill();
    ctx.fillStyle = head; roundRect(ctx, 40, 9, 13, 21, 5); ctx.fill();
  } else if (tool === 'crystal') {
    ctx.clearRect(0,0,ICON,ICON);
    ctx.fillStyle = '#2b1240'; roundRect(ctx, 18, 40, 28, 10, 2); ctx.fill();
    ctx.fillStyle = '#5b2a7a'; ctx.fillRect(20,36,24,6);
    ctx.strokeStyle = '#e7b7ff'; ctx.fillStyle = '#c86dff'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(32,8); ctx.lineTo(46,24); ctx.lineTo(32,42); ctx.lineTo(18,24); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.moveTo(32,12); ctx.lineTo(32,38); ctx.moveTo(22,24); ctx.lineTo(42,24); ctx.stroke();
  } else if (tool === 'totem') {
    ctx.clearRect(0,0,ICON,ICON); ctx.fillStyle='#d6a84a'; roundRect(ctx,20,10,24,44,8); ctx.fill();
    ctx.fillStyle='#2a7a4a'; ctx.fillRect(26,20,4,8); ctx.fillRect(34,20,4,8);
    ctx.fillStyle='#6b3a1d'; ctx.fillRect(28,32,8,4);
  } else if (tool === 'food') {
    ctx.clearRect(0,0,ICON,ICON); ctx.fillStyle='#d94b2b'; ctx.beginPath(); ctx.arc(32,34,16,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#f4d35e'; ctx.fillRect(30,10,4,10); ctx.fillStyle='#6ab04c'; ctx.beginPath(); ctx.ellipse(36,12,6,3,0.4,0,Math.PI*2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(0.5,0.5,ICON-1,ICON-1);
  return canvas.toDataURL('image/png');
}

function buildIcons(tileCanvases) {
  const blockIcons = {};
  for (const key of Object.keys(BLOCK_DEFS)) {
    const def = BLOCK_DEFS[key];
    const top = tileCanvases[def.tiles.top];
    const side = tileCanvases[def.tiles.side] || top;
    if (top && side) blockIcons[def.id] = makeBlockIcon(top, side);
  }
  const toolIcons = {};
  for (const key of Object.keys(ITEM_DEFS)) {
    const def = ITEM_DEFS[key];
    if (def.usable === 'crystal') toolIcons[def.id] = toolIcon('crystal', 0);
    else if (def.usable === 'totem') toolIcons[def.id] = toolIcon('totem', 0);
    else if (def.usable === 'food') toolIcons[def.id] = toolIcon('food', 0);
    else toolIcons[def.id] = toolIcon(def.tool, def.tier || 0);
  }
  return { blockIcons, toolIcons, icons: { ...blockIcons, ...toolIcons } };
}

export function createAtlas() {
  const rows = Math.ceil(TILE_NAMES.length / COLUMNS);
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS * TILE;
  canvas.height = rows * TILE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const uv = {};
  const tileCanvases = {};
  TILE_NAMES.forEach((name, i) => {
    const col = i % COLUMNS;
    const row = Math.floor(i / COLUMNS);
    const tile = paintTile(name, i);
    tileCanvases[name] = tile;
    ctx.drawImage(tile, col * TILE, row * TILE);

    uv[name] = {
      u0: col / COLUMNS,
      u1: (col + 1) / COLUMNS,
      v0: 1 - (row + 1) / rows,
      v1: 1 - row / rows,
    };
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;

  return { texture, uv, canvas, tileCanvases, columns: COLUMNS, rows, ...buildIcons(tileCanvases) };
}

export function createCrackTextures(stages = 10) {
  const rng = mulberry32(424242);
  const segments = [];
  let x = 8;
  let y = 8;
  for (let i = 0; i < 22; i++) {
    const nx = Math.max(0, Math.min(TILE - 1, x + Math.round((rng() * 2 - 1) * 5)));
    const ny = Math.max(0, Math.min(TILE - 1, y + Math.round((rng() * 2 - 1) * 5)));
    segments.push([x + 0.5, y + 0.5, nx + 0.5, ny + 0.5]);
    x = nx;
    y = ny;
  }
  for (let i = 0; i < 14; i++) {
    const sx = Math.floor(rng() * TILE) + 0.5;
    const sy = Math.floor(rng() * TILE) + 0.5;
    const ex = Math.max(0, Math.min(TILE - 1, sx + Math.round((rng() * 2 - 1) * 4)));
    const ey = Math.max(0, Math.min(TILE - 1, sy + Math.round((rng() * 2 - 1) * 4)));
    segments.push([sx, sy, ex + 0.5, ey + 0.5]);
  }

  const textures = [];
  for (let s = 0; s < stages; s++) {
    const canvas = document.createElement('canvas');
    canvas.width = TILE;
    canvas.height = TILE;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, TILE, TILE);
    ctx.strokeStyle = 'rgba(8,8,8,0.72)';
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    const count = Math.max(2, Math.ceil(((s + 1) / stages) * segments.length));
    for (let i = 0; i < count; i++) {
      const [x0, y0, x1, y1] = segments[i];
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    textures.push(tex);
  }
  return textures;
}



