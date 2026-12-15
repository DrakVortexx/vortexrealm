import { Noise, hash2i, hash3i, hashToUnit } from '../engine/noise.js';
import { CHUNK_SIZE, CHUNK_HEIGHT, SEA_LEVEL } from './constants.js';
import { B } from './blocks.js';

export class WorldGen {
  constructor(seed) {
    this.seed = seed;
    this.noise = new Noise(seed);
  }

  heightAt(wx, wz) {
    const continent = this.noise.fbm2(wx * 0.0022 + 11.3, wz * 0.0022 - 7.7, 4);
    const hills = this.noise.fbm2(wx * 0.012 - 3.1, wz * 0.012 + 5.9, 4);
    const detail = this.noise.noise2(wx * 0.05, wz * 0.05);
    const h = 24 + continent * 14 + hills * 7 + detail * 1.5;
    return Math.max(2, Math.min(CHUNK_HEIGHT - 6, Math.floor(h)));
  }

  generate(chunk) {
    const { cx, cz } = chunk;
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    for (let x = 0; x < CHUNK_SIZE; x++) {
      for (let z = 0; z < CHUNK_SIZE; z++) {
        const wx = baseX + x;
        const wz = baseZ + z;
        const h = this.heightAt(wx, wz);
        const beach = h <= SEA_LEVEL + 1;

        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          let id = B.AIR;
          if (y === 0) {
            id = B.BEDROCK;
          } else if (y < h - 3) {
            id = B.STONE;
            const r = hashToUnit(hash3i(wx, y, wz, this.seed + 1));
            if (r < 0.012) id = B.COAL_ORE;
            else if (r < 0.02) id = B.IRON_ORE;
          } else if (y < h) {
            id = beach ? B.SAND : B.DIRT;
          } else if (y === h) {
            id = beach ? B.SAND : B.GRASS;
          } else if (y <= SEA_LEVEL) {
            id = B.WATER;
          }

          if (id !== B.AIR && id !== B.WATER && id !== B.BEDROCK && y > 1 && y < h - 2) {
            const cave = this.noise.noise3(wx * 0.05, y * 0.09, wz * 0.05);
            if (cave > 0.52) id = B.AIR;
          }

          chunk.setLocal(x, y, z, id);
        }

        this.maybeTree(chunk, x, z, h, wx, wz);
      }
    }
  }

  maybeTree(chunk, x, z, h, wx, wz) {
    if (x < 2 || x > CHUNK_SIZE - 3 || z < 2 || z > CHUNK_SIZE - 3) return;
    if (h <= SEA_LEVEL + 1) return;
    if (chunk.getLocal(x, h, z) !== B.GRASS) return;
    if (h + 7 >= CHUNK_HEIGHT) return;
    const r = hashToUnit(hash2i(wx, wz, this.seed + 55));
    if (r > 0.018) return;

    const trunkH = 4 + (hash2i(wx, wz, this.seed + 99) % 3);
    const topY = h + trunkH;
    for (let y = h + 1; y <= topY; y++) chunk.setLocal(x, y, z, B.WOOD);

    for (let dy = -2; dy <= 1; dy++) {
      const radius = dy <= -1 ? 2 : 1;
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          if (dx === 0 && dz === 0 && dy <= 0) continue;
          if (Math.abs(dx) === radius && Math.abs(dz) === radius && hash2i(wx + dx, wz + dz, 7) % 2 === 0) continue;
          const lx = x + dx;
          const lz = z + dz;
          const ly = topY + dy;
          if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) continue;
          if (ly < 0 || ly >= CHUNK_HEIGHT) continue;
          if (chunk.getLocal(lx, ly, lz) === B.AIR) chunk.setLocal(lx, ly, lz, B.LEAVES);
        }
      }
    }
  }
}
