import { itemMaxStack } from '../world/blocks.js';

export class Inventory {
  constructor(size = 36) {
    this.size = size;
    this.slots = new Array(size).fill(null);
  }

  count(id) {
    let total = 0;
    for (const slot of this.slots) if (slot && slot.id === id) total += slot.count;
    return total;
  }

  has(id, count = 1) {
    return this.count(id) >= count;
  }

  add(id, count = 1) {
    if (!id || count <= 0) return count;
    const max = itemMaxStack(id);
    let remaining = count;

    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      const slot = this.slots[i];
      if (slot && slot.id === id && slot.count < max) {
        const space = max - slot.count;
        const take = Math.min(space, remaining);
        slot.count += take;
        remaining -= take;
      }
    }

    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      if (!this.slots[i]) {
        const take = Math.min(max, remaining);
        this.slots[i] = { id, count: take };
        remaining -= take;
      }
    }

    return remaining;
  }

  remove(id, count = 1) {
    let remaining = count;
    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      const slot = this.slots[i];
      if (slot && slot.id === id) {
        const take = Math.min(slot.count, remaining);
        slot.count -= take;
        remaining -= take;
        if (slot.count <= 0) this.slots[i] = null;
      }
    }
    return count - remaining;
  }

  removeAt(index, count = 1) {
    const slot = this.slots[index];
    if (!slot) return null;
    const take = Math.min(slot.count, count);
    slot.count -= take;
    const removed = { id: slot.id, count: take };
    if (slot.count <= 0) this.slots[index] = null;
    return removed;
  }

  swap(a, b) {
    if (a < 0 || b < 0 || a >= this.slots.length || b >= this.slots.length) return;
    const tmp = this.slots[a];
    this.slots[a] = this.slots[b];
    this.slots[b] = tmp;
  }

  get(index) {
    return this.slots[index] || null;
  }

  canAdd(id) {
    const max = itemMaxStack(id);
    for (const slot of this.slots) {
      if (!slot) return true;
      if (slot.id === id && slot.count < max) return true;
    }
    return false;
  }

  clear() {
    this.slots.fill(null);
  }

  toJSON() {
    return this.slots.map((s) => (s ? { id: s.id, count: s.count } : null));
  }

  load(data) {
    this.clear();
    if (!Array.isArray(data)) return;
    for (let i = 0; i < Math.min(this.size, data.length); i++) {
      const s = data[i];
      if (s && Number.isInteger(s.id) && s.id > 0) this.slots[i] = { id: s.id, count: Math.max(1, Math.min(64, parseInt(s.count, 10) || 1)) };
    }
  }
}

