import { isSolid } from '../world/blocks.js';

export function raycastVoxel(world, origin, dir, maxDistance = 5.5) {
  const dx = dir.x;
  const dy = dir.y;
  const dz = dir.z;

  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;

  let tMaxX = stepX !== 0
    ? ((stepX > 0 ? (x + 1 - origin.x) : (origin.x - x)) / Math.abs(dx))
    : Infinity;
  let tMaxY = stepY !== 0
    ? ((stepY > 0 ? (y + 1 - origin.y) : (origin.y - y)) / Math.abs(dy))
    : Infinity;
  let tMaxZ = stepZ !== 0
    ? ((stepZ > 0 ? (z + 1 - origin.z) : (origin.z - z)) / Math.abs(dz))
    : Infinity;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  for (let i = 0; i < 512; i++) {
    const id = world.getBlock(x, y, z);
    if (id !== 0 && isSolid(id)) {
      return {
        x, y, z, id,
        distance: t,
        normal: { x: nx, y: ny, z: nz },
        place: { x: x + nx, y: y + ny, z: z + nz },
      };
    }

    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += tDeltaX;
      nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY <= tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += tDeltaY;
      nx = 0; ny = -stepY; nz = 0;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      nx = 0; ny = 0; nz = -stepZ;
    }

    if (t > maxDistance) break;
  }

  return null;
}
