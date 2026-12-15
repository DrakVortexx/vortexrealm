import * as THREE from 'three';
import { CHUNK_SIZE, CHUNK_HEIGHT } from './constants.js';
import { BLOCK_DEFS, isOpaque } from './blocks.js';

const FACES = [
  { kind: 'top', n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { kind: 'bottom', n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { kind: 'side', n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { kind: 'side', n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { kind: 'side', n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { kind: 'side', n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

const CORNER_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

function newArrays() {
  return { pos: [], nor: [], uv: [], idx: [] };
}

export class Chunk {
  constructor(world, cx, cz) {
    this.world = world;
    this.cx = cx;
    this.cz = cz;
    this.data = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * CHUNK_HEIGHT);
    this.generated = false;
    this.dirty = true;
    this.group = new THREE.Group();
    this.group.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
    this.meshes = [];
  }

  index(x, y, z) {
    return (y * CHUNK_SIZE + z) * CHUNK_SIZE + x;
  }

  inBounds(x, y, z) {
    return x >= 0 && x < CHUNK_SIZE && y >= 0 && y < CHUNK_HEIGHT && z >= 0 && z < CHUNK_SIZE;
  }

  getLocal(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    return this.data[this.index(x, y, z)];
  }

  setLocal(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
  }

  generate() {
    this.world.gen.generate(this);
    this.generated = true;
    this.dirty = true;
  }

  buildMesh() {
    this.clearMeshes();
    this.dirty = false;
    if (!this.generated) return;

    const atlas = this.world.atlas;
    const opaque = newArrays();
    const trans = newArrays();
    const world = this.world;
    const baseX = this.cx * CHUNK_SIZE;
    const baseZ = this.cz * CHUNK_SIZE;

    for (let y = 0; y < CHUNK_HEIGHT; y++) {
      for (let z = 0; z < CHUNK_SIZE; z++) {
        for (let x = 0; x < CHUNK_SIZE; x++) {
          const id = this.data[this.index(x, y, z)];
          if (id === 0) continue;
          const def = BLOCK_DEFS[id];
          if (!def) continue;
          const target = def.transparent ? trans : opaque;
          const wx = baseX + x;
          const wz = baseZ + z;

          for (let f = 0; f < FACES.length; f++) {
            const face = FACES[f];
            const nid = world.getBlock(wx + face.n[0], y + face.n[1], wz + face.n[2]);
            if (nid !== 0) {
              if (isOpaque(nid)) continue;
              if (nid === id) continue;
            }
            const tileName = def.tiles[face.kind];
            const tuv = atlas.uv[tileName] || atlas.uv.stone;
            const base = target.pos.length / 3;

            for (let i = 0; i < 4; i++) {
              const corner = face.c[i];
              target.pos.push(x + corner[0], y + corner[1], z + corner[2]);
              target.nor.push(face.n[0], face.n[1], face.n[2]);
              const cuv = CORNER_UV[i];
              target.uv.push(
                tuv.u0 + cuv[0] * (tuv.u1 - tuv.u0),
                tuv.v0 + cuv[1] * (tuv.v1 - tuv.v0),
              );
            }
            target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }

    this.addGeometry(opaque, this.world.materials.opaque);
    this.addGeometry(trans, this.world.materials.transparent);
  }

  addGeometry(arrays, material) {
    if (arrays.idx.length === 0) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arrays.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(arrays.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(arrays.uv, 2));
    geo.setIndex(arrays.idx);
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, material);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.group.add(mesh);
    this.meshes.push(mesh);
  }

  clearMeshes() {
    for (const mesh of this.meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.meshes.length = 0;
  }

  dispose() {
    this.clearMeshes();
    this.world.scene.remove(this.group);
    this.data = null;
  }
}
