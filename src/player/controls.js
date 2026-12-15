import * as THREE from 'three';
import { isSolid } from '../world/blocks.js';

const EYE_HEIGHT = 1.62;
const PLAYER_WIDTH = 0.6;
const PLAYER_HEIGHT = 1.8;
const HALF = PLAYER_WIDTH / 2;
const EPS = 1e-3;

export class PlayerControls {
  constructor(camera, domElement, world) {
    this.camera = camera;
    this.dom = domElement;
    this.world = world;

    camera.rotation.order = 'YXZ';

    this.pos = new THREE.Vector3(8, 40, 8);
    this.vel = new THREE.Vector3();
    this.spawn = new THREE.Vector3(8, 40, 8);

    this.yaw = 0;
    this.pitch = 0;
    this.sensitivity = 0.0022;

    this.grounded = false;
    this.flying = false;
    this.sprinting = false;
    this.inWater = false;
    this.mode = 'survival';

    this.health = 20;
    this.maxHealth = 20;
    this.hunger = 20;
    this.maxHunger = 20;
    this.drownTime = 0;
    this.maxAirY = this.pos.y;

    this.locked = false;
    this.keys = Object.create(null);
    this.lastSpace = 0;
    this.wantJump = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.dom.addEventListener('click', () => {
      if (!this.locked) this.requestLock();
    });

    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === this.dom;
      if (!this.locked && wasLocked) {
        this.keys = Object.create(null);
        this.wantJump = false;
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.yaw -= e.movementX * this.sensitivity;
      this.pitch -= e.movementY * this.sensitivity;
      const limit = Math.PI / 2 - 0.01;
      this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
    });

    document.addEventListener('keydown', (e) => {
      if (!this.locked) return;
      this.keys[e.code] = true;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && this.mode === 'creative') {
          const now = performance.now();
          if (now - this.lastSpace < 320) {
            this.flying = !this.flying;
            this.vel.y = 0;
          }
          this.lastSpace = now;
        }
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        e.preventDefault();
      }
    });

    document.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    window.addEventListener('blur', () => {
      this.keys = Object.create(null);
    });
  }

  requestLock() {
    if (!this.dom.requestPointerLock) return;
    try {
      const result = this.dom.requestPointerLock();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {
      /* pointer lock can be rejected (e.g. browser rules); the pause overlay handles retry */
    }
  }

  setSpawn(v) {
    this.spawn.copy(v);
    this.maxAirY = v.y;
  }

  getEyePosition(target = new THREE.Vector3()) {
    return target.set(this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z);
  }

  getForward(target = new THREE.Vector3()) {
    const cp = Math.cos(this.pitch);
    return target.set(
      -Math.sin(this.yaw) * cp,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cp,
    ).normalize();
  }

  teleport(v) {
    this.pos.copy(v);
    this.vel.set(0, 0, 0);
    this.maxAirY = v.y;
  }

  respawn() {
    this.teleport(this.spawn);
    this.health = this.maxHealth;
    this.hunger = this.maxHunger;
    this.drownTime = 0;
    this.flying = false;
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    if (dt <= 0) return;

    const waterBlock = this.world.getBlock(
      Math.floor(this.pos.x),
      Math.floor(this.pos.y + 0.9),
      Math.floor(this.pos.z),
    );
    this.inWater = waterBlock === 10;

    this.sprinting = !!this.keys.ShiftLeft || !!this.keys.ShiftRight;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    let f = 0;
    let s = 0;
    if (this.locked) {
      if (this.keys.KeyW) f += 1;
      if (this.keys.KeyS) f -= 1;
      if (this.keys.KeyD) s += 1;
      if (this.keys.KeyA) s -= 1;
    }

    const wish = new THREE.Vector3()
      .addScaledVector(forward, f)
      .addScaledVector(right, s);
    if (wish.lengthSq() > 0) wish.normalize();

    const speed = this.flying
      ? (this.sprinting ? 20 : 10)
      : (this.sprinting && f > 0 ? 6.4 : 4.3);

    const targetX = wish.x * speed;
    const targetZ = wish.z * speed;
    const control = this.flying ? 10 : this.inWater ? 7 : (this.grounded ? 16 : 3);
    const t = 1 - Math.exp(-control * dt);
    this.vel.x += (targetX - this.vel.x) * t;
    this.vel.z += (targetZ - this.vel.z) * t;

    const jump = !!this.keys.Space;
    this._waterStepUsed = false;

    if (this.flying) {
      let vy = 0;
      if (jump) vy += speed;
      if (this.keys.ControlLeft) vy -= speed;
      this.vel.y = vy;
    } else if (this.inWater) {
      this.vel.y -= 8 * dt;
      if (jump) this.vel.y = Math.min(this.vel.y + 40 * dt, 8.5);
      this.vel.y = Math.max(this.vel.y, -3.2);
    } else {
      this.vel.y -= 30 * dt;
      if (jump && this.grounded) {
        this.vel.y = 8.8;
        this.grounded = false;
        this.maxAirY = this.pos.y;
      }
      this.vel.y = Math.max(this.vel.y, -55);
    }

    const wasGrounded = this.grounded;
    this.moveWithCollisions(dt);

    if (!this.grounded && this.vel.y < 0) {
      this.maxAirY = Math.max(this.maxAirY, this.pos.y);
    }

    if (!wasGrounded && this.grounded && this.mode === 'survival' && !this.flying) {
      const fall = this.maxAirY - this.pos.y;
      if (fall > 3.5) {
        const dmg = (fall - 3.5) * 1.2;
        this.health = Math.max(0, this.health - dmg);
      }
      this.maxAirY = this.pos.y;
    }
    if (this.grounded) this.maxAirY = this.pos.y;

    this.updateSurvival(dt);

    if (this.pos.y < -30) this.respawn();
    if (this.health <= 0) this.respawn();

    this.camera.position.set(this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  updateSurvival(dt) {
    if (this.mode !== 'survival') {
      this.hunger = this.maxHunger;
      return;
    }

    const eyeBlock = this.world.getBlock(
      Math.floor(this.pos.x),
      Math.floor(this.pos.y + EYE_HEIGHT),
      Math.floor(this.pos.z),
    );
    if (eyeBlock === 10) {
      this.drownTime += dt;
      if (this.drownTime > 8) this.health = Math.max(0, this.health - dt * 2.5);
    } else {
      this.drownTime = 0;
    }

    const drain = (this.sprinting && (this.keys.KeyW || this.keys.KeyA || this.keys.KeyS || this.keys.KeyD)) ? 0.05 : 0.012;
    this.hunger = Math.max(0, this.hunger - drain * dt);

    if (this.hunger > 17 && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + dt * 0.6);
    }
  }

  collides(x, y, z) {
    const x0 = Math.floor(x - HALF + EPS);
    const x1 = Math.floor(x + HALF - EPS);
    const y0 = Math.floor(y + EPS);
    const y1 = Math.floor(y + PLAYER_HEIGHT - EPS);
    const z0 = Math.floor(z - HALF + EPS);
    const z1 = Math.floor(z + HALF - EPS);
    for (let bx = x0; bx <= x1; bx++) {
      for (let by = y0; by <= y1; by++) {
        for (let bz = z0; bz <= z1; bz++) {
          if (isSolid(this.world.getBlock(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  moveWithCollisions(dt) {
    this.grounded = false;
    const maxMove = Math.max(Math.abs(this.vel.x), Math.abs(this.vel.y), Math.abs(this.vel.z)) * dt;
    const steps = Math.min(10, Math.max(1, Math.ceil(maxMove / 0.35)));
    const sdt = dt / steps;

    for (let i = 0; i < steps; i++) {
      const nx = this.pos.x + this.vel.x * sdt;
      if (!this.collides(nx, this.pos.y, this.pos.z)) this.pos.x = nx;
      else if (!this._tryWaterStep(nx, this.pos.z)) this.vel.x = 0;

      const nz = this.pos.z + this.vel.z * sdt;
      if (!this.collides(this.pos.x, this.pos.y, nz)) this.pos.z = nz;
      else if (!this._tryWaterStep(this.pos.x, nz)) this.vel.z = 0;

      const ny = this.pos.y + this.vel.y * sdt;
      if (!this.collides(this.pos.x, ny, this.pos.z)) this.pos.y = ny;
      else {
        if (this.vel.y < 0) this.grounded = true;
        this.vel.y = 0;
      }
    }

    if (!this.grounded
      && this.collides(this.pos.x, this.pos.y - 0.03, this.pos.z)
      && !this.collides(this.pos.x, this.pos.y, this.pos.z)) {
      this.grounded = true;
    }
  }

  _tryWaterStep(nx, nz) {
    if (!this.inWater || !this.keys.Space || this._waterStepUsed) return false;
    const lifts = [0.6, 1.1, 1.6, 2.1];
    for (const lift of lifts) {
      const ly = this.pos.y + lift;
      if (this.collides(nx, ly, nz)) continue;
      this.pos.y = ly;
      this.pos.x = nx;
      this.pos.z = nz;
      this.vel.y = Math.max(this.vel.y, 2.4);
      this._waterStepUsed = true;
      return true;
    }
    return false;
  }

  getState() {
    return {
      pos: this.pos,
      health: this.health,
      maxHealth: this.maxHealth,
      hunger: this.hunger,
      maxHunger: this.maxHunger,
      flying: this.flying,
      mode: this.mode,
      grounded: this.grounded,
      inWater: this.inWater,
      locked: this.locked,
      yaw: this.yaw,
      pitch: this.pitch,
    };
  }
}
