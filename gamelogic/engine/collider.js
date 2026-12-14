/* Colisores AABB simples e rápidos (x/z). */
export class CollisionWorld {
  constructor(bounds = { minX: -70, maxX: 70, minZ: -50, maxZ: 50 }) {
    this.bounds = bounds;
    this.boxes = [];
  }

  clear() { this.boxes.length = 0; }

  addBox(minX, minZ, maxX, maxZ, tag = '') {
    this.boxes.push({
      minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ), tag
    });
    return this;
  }

  addCentered(x, z, w, d, tag = '') {
    return this.addBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, tag);
  }

  addOffset(offset, x, z, w, d, tag = '') {
    return this.addCentered(offset[0] + x, offset[2] + z, w, d, tag);
  }

  resolve(pos, radius = 0.35) {
    let hit = false;
    const b = this.bounds;
    const cx = Math.max(b.minX + radius, Math.min(b.maxX - radius, pos.x));
    const cz = Math.max(b.minZ + radius, Math.min(b.maxZ - radius, pos.z));
    if (cx !== pos.x || cz !== pos.z) hit = true;
    pos.x = cx; pos.z = cz;
    for (let i = 0; i < this.boxes.length; i++) {
      const box = this.boxes[i];
      if (pos.x + radius <= box.minX || pos.x - radius >= box.maxX ||
          pos.z + radius <= box.minZ || pos.z - radius >= box.maxZ) continue;
      const dl = Math.abs(pos.x + radius - box.minX);
      const dr = Math.abs(box.maxX - (pos.x - radius));
      const dt = Math.abs(pos.z + radius - box.minZ);
      const db = Math.abs(box.maxZ - (pos.z - radius));
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) pos.x = box.minX - radius;
      else if (m === dr) pos.x = box.maxX + radius;
      else if (m === dt) pos.z = box.minZ - radius;
      else pos.z = box.maxZ + radius;
      hit = true;
    }
    return hit;
  }

  blocked(x, z, radius = 0.4) {
    const b = this.bounds;
    if (x - radius < b.minX || x + radius > b.maxX || z - radius < b.minZ || z + radius > b.maxZ) return true;
    for (const box of this.boxes) {
      if (x + radius <= box.minX || x - radius >= box.maxX ||
          z + radius <= box.minZ || z - radius >= box.maxZ) continue;
      return true;
    }
    return false;
  }

  clampToBounds(pos, radius = 0.35) {
    pos.x = Math.max(this.bounds.minX + radius, Math.min(this.bounds.maxX - radius, pos.x));
    pos.z = Math.max(this.bounds.minZ + radius, Math.min(this.bounds.maxZ - radius, pos.z));
  }
}

export function worldBoundsFor(offset, w = 140, d = 100) {
  return {
    minX: offset[0] - w / 2, maxX: offset[0] + w / 2,
    minZ: offset[2] - d / 2, maxZ: offset[2] + d / 2
  };
}
