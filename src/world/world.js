import * as THREE from 'three';
import { Chunk } from './chunk.js';
import { WorldGen } from './worldgen.js';
import { CHUNK_SIZE, CHUNK_HEIGHT, VIEW_DISTANCE, SEA_LEVEL } from './constants.js';
import { isSolid } from './blocks.js';

export class World {
  constructor(scene, atlas, seed, options = {}) {
    this.scene = scene;
    this.atlas = atlas;
    this.seed = seed;
    this.gen = new WorldGen(seed);
    this.chunks = new Map();
    this.dirty = new Set();
    this.chunkEdits = new Map();
    this.onEdit = null;
    this.maxLoadPerFrame = options.maxLoad ?? 3;
    this.maxBuildPerFrame = options.maxBuild ?? 3;

    this.materials = {
      opaque: new THREE.MeshLambertMaterial({
        map: atlas.texture,
        side: THREE.DoubleSide,
      }),
      transparent: new THREE.MeshLambertMaterial({
        map: atlas.texture,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    };

    this.spawn = new THREE.Vector3(8, 40, 8);
  }

  key(cx, cz) {
    return `${cx},${cz}`;
  }

  getChunk(cx, cz) {
    return this.chunks.get(this.key(cx, cz)) || null;
  }

  getBlock(wx, wy, wz) {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return 0;
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const c = this.chunks.get(this.key(cx, cz));
    if (!c || !c.generated) return 0;
    return c.getLocal(wx - cx * CHUNK_SIZE, wy, wz - cz * CHUNK_SIZE);
  }

  isSolidAt(wx, wy, wz) {
    return isSolid(this.getBlock(wx, wy, wz));
  }

  recordEdit(wx, wy, wz, id) {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const k = this.key(cx, cz);
    let m = this.chunkEdits.get(k);
    if (!m) {
      m = new Map();
      this.chunkEdits.set(k, m);
    }
    const lx = wx - cx * CHUNK_SIZE;
    const lz = wz - cz * CHUNK_SIZE;
    const idx = (wy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
    m.set(idx, id);
  }

  setBlock(wx, wy, wz, id, { broadcast = true, record = true } = {}) {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return;
    if (record) this.recordEdit(wx, wy, wz, id);

    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const c = this.getChunk(cx, cz);
    if (c && c.generated) {
      const lx = wx - cx * CHUNK_SIZE;
      const lz = wz - cz * CHUNK_SIZE;
      c.setLocal(lx, wy, lz, id);
      this.markDirty(cx, cz);
      if (lx === 0) this.markDirty(cx - 1, cz);
      if (lx === CHUNK_SIZE - 1) this.markDirty(cx + 1, cz);
      if (lz === 0) this.markDirty(cx, cz - 1);
      if (lz === CHUNK_SIZE - 1) this.markDirty(cx, cz + 1);
    }

    if (broadcast && this.onEdit) this.onEdit(wx, wy, wz, id);
  }

  markDirty(cx, cz) {
    const c = this.getChunk(cx, cz);
    if (c) {
      c.dirty = true;
      this.dirty.add(this.key(cx, cz));
    }
  }

  loadChunk(cx, cz, build = false) {
    const k = this.key(cx, cz);
    if (this.chunks.has(k)) return this.chunks.get(k);
    const c = new Chunk(this, cx, cz);
    c.generate();

    const edits = this.chunkEdits.get(k);
    if (edits) {
      for (const [idx, id] of edits) c.data[idx] = id;
    }

    this.chunks.set(k, c);
    this.scene.add(c.group);
    c.dirty = true;
    this.dirty.add(k);
    if (build) c.buildMesh();

    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.getChunk(cx + dx, cz + dz);
      if (n) {
        n.dirty = true;
        this.dirty.add(this.key(cx + dx, cz + dz));
      }
    }
    return c;
  }

  unloadChunk(cx, cz) {
    const k = this.key(cx, cz);
    const c = this.chunks.get(k);
    if (!c) return;
    c.dispose();
    this.chunks.delete(k);
    this.dirty.delete(k);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.getChunk(cx + dx, cz + dz);
      if (n) {
        n.dirty = true;
        this.dirty.add(this.key(cx + dx, cz + dz));
      }
    }
  }

  getSurfaceY(wx, wz) {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    if (!this.getChunk(cx, cz)) return SEA_LEVEL + 2;
    for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
      if (isSolid(this.getBlock(wx, y, wz))) return y + 1;
    }
    return 1;
  }

  findSpawn() {
    let best = null;
    for (let r = 0; r < 200 && !best; r += 4) {
      for (let a = 0; a < 360; a += 24) {
        const rad = (a * Math.PI) / 180;
        const x = Math.round(Math.cos(rad) * r);
        const z = Math.round(Math.sin(rad) * r);
        if (this.gen.heightAt(x, z) > SEA_LEVEL + 2) {
          best = { x, z };
          break;
        }
      }
    }
    if (!best) best = { x: 0, z: 0 };
    const cx = Math.floor(best.x / CHUNK_SIZE);
    const cz = Math.floor(best.z / CHUNK_SIZE);
    this.loadChunk(cx, cz, true);
    const y = this.getSurfaceY(best.x, best.z);
    this.spawn.set(best.x + 0.5, y + 0.05, best.z + 0.5);
    return this.spawn;
  }

  update(playerPos) {
    const centerX = Math.floor(playerPos.x / CHUNK_SIZE);
    const centerZ = Math.floor(playerPos.z / CHUNK_SIZE);
    const R = VIEW_DISTANCE;

    const needed = [];
    for (let dz = -R; dz <= R; dz++) {
      for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dz * dz > R * R + 1) continue;
        const cx = centerX + dx;
        const cz = centerZ + dz;
        if (!this.chunks.has(this.key(cx, cz))) needed.push({ cx, cz, d: dx * dx + dz * dz });
      }
    }
    needed.sort((a, b) => a.d - b.d);
    let loaded = 0;
    for (const n of needed) {
      if (loaded >= this.maxLoadPerFrame) break;
      this.loadChunk(n.cx, n.cz);
      loaded++;
    }

    if (this.dirty.size) {
      const list = [];
      for (const k of this.dirty) {
        const c = this.chunks.get(k);
        if (!c) {
          this.dirty.delete(k);
          continue;
        }
        const dx = c.cx - centerX;
        const dz = c.cz - centerZ;
        list.push({ c, d: dx * dx + dz * dz });
      }
      list.sort((a, b) => a.d - b.d);
      let built = 0;
      for (const item of list) {
        if (built >= this.maxBuildPerFrame) break;
        item.c.buildMesh();
        this.dirty.delete(this.key(item.c.cx, item.c.cz));
        built++;
      }
    }

    const far = (R + 2) * (R + 2);
    for (const c of Array.from(this.chunks.values())) {
      const dx = c.cx - centerX;
      const dz = c.cz - centerZ;
      if (dx * dx + dz * dz > far) this.unloadChunk(c.cx, c.cz);
    }
  }

  applyRemoteEdit(wx, wy, wz, id) {
    this.setBlock(wx, wy, wz, id, { broadcast: false });
  }

  serializeEdits() {
    const out = {};
    for (const [k, m] of this.chunkEdits) {
      const arr = [];
      for (const [idx, id] of m) arr.push(idx, id);
      out[k] = arr;
    }
    return out;
  }

  loadEdits(obj) {
    if (!obj) return;
    for (const k of Object.keys(obj)) {
      const arr = obj[k];
      const m = new Map();
      for (let i = 0; i < arr.length; i += 2) m.set(arr[i], arr[i + 1]);
      this.chunkEdits.set(k, m);
    }
  }

  dispose() {
    for (const c of this.chunks.values()) c.dispose();
    this.chunks.clear();
    this.dirty.clear();
  }
}
