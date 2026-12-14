import * as THREE from 'three';

/* Base estilo Unity: GameObject + Component. Usado por Player/NPC/Carro. */
export class Component {
  constructor(gameObject = null) { this.gameObject = gameObject; this.enabled = true; }
  start() {}
  update(_dt) {}
  dispose() {}
}

export class GameObject {
  constructor(name = 'GameObject', object3d = null) {
    this.name = name;
    this.object3d = object3d || new THREE.Group();
    this.object3d.name = name;
    this.components = [];
    this.children = [];
    this.active = true;
    this.started = false;
  }

  add(child) {
    if (child instanceof GameObject) {
      this.children.push(child);
      this.object3d.add(child.object3d);
    } else if (child?.isObject3D) {
      this.object3d.add(child);
    }
    return child;
  }

  addComponent(component) {
    component.gameObject = this;
    this.components.push(component);
    if (this.started) component.start();
    return component;
  }

  getComponent(type) { return this.components.find((c) => c instanceof type); }

  start() {
    this.started = true;
    this.components.forEach((c) => c.start());
  }

  update(dt) {
    if (!this.active) return;
    for (const c of this.components) if (c.enabled) c.update(dt);
    for (const child of this.children) child.update(dt);
  }

  setActive(v) {
    this.active = v;
    this.object3d.visible = v;
  }

  dispose() {
    this.components.forEach((c) => c.dispose());
    this.children.forEach((c) => c.dispose());
    this.object3d.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
        else o.material?.dispose?.();
      }
    });
    this.object3d.removeFromParent();
  }
}
