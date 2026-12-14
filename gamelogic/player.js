import * as THREE from 'three';
import { buildCharacter } from './engine/prefab.js';
import { clamp, lerp } from './utils.js';

/* ============================================================
   PLAYER.JS
   Entrada de teclado/mouse, jogador em primeira ou terceira
   pessoa e direção do carro de som.
   ============================================================ */

export class Input {
  constructor() {
    this.keys = new Set();
    this.just = new Set();
    this.enabled = true;
    this.lookX = 0;
    this.lookY = 0;
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.mobile = { x: 0, y: 0 };
    this.buttons = new Set();
    this.installed = false;
  }

  install(target = document) {
    if (this.installed) return this;
    this.installed = true;
    target.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (!this.keys.has(e.code)) this.just.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => this.keys.clear());
    target.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (document.pointerLockElement) {
        this.lookX += e.movementX || 0;
        this.lookY += e.movementY || 0;
      } else if (this.dragging) {
        this.lookX += e.clientX - this.lastX;
        this.lookY += e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      }
    });
    target.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.button !== 0) return;
      if (e.target?.closest?.('.modal, .panel, .menu')) return;
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    target.addEventListener('mouseup', () => { this.dragging = false; });
    return this;
  }

  down(code) { return this.keys.has(code); }
  pressed(code) { return this.just.has(code); }
  consume(code) {
    if (!this.just.has(code)) return false;
    this.just.delete(code);
    return true;
  }

  takeLook(sensitivity = 1) {
    const x = this.lookX * 0.0021 * sensitivity;
    const y = this.lookY * 0.0021 * sensitivity;
    this.lookX = 0; this.lookY = 0;
    return { x, y };
  }

  moveVector() {
    let x = 0, z = 0;
    if (this.down('KeyW') || this.down('ArrowUp')) z -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) z += 1;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    x += this.mobile.x;
    z += this.mobile.y;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x, z };
  }

  endFrame() { this.just.clear(); }
  setMobile(x, y) { this.mobile.x = clamp(x, -1, 1); this.mobile.y = clamp(typeof y === 'number' ? y : 0, -1, 1); }
  clear() { this.keys.clear(); this.just.clear(); this.lookX = 0; this.lookY = 0; this.mobile.x = 0; this.mobile.y = 0; }
}

export class Player {
  constructor({ scene, camera, assets, state, audio, world, input, settings }) {
    this.scene = scene;
    this.camera = camera;
    this.assets = assets;
    this.state = state;
    this.audio = audio;
    this.world = world;
    this.input = input;
    this.settings = settings;
    this.meshCtx = { mesh: assets.mesh, textures: assets.textures, clips: assets.clips };
    this.root = null;
    this.rig = null;
    this.animator = null;
    this.position = new THREE.Vector3(0, 0, 0);
    this.velocity = new THREE.Vector3();
    this.yaw = Math.PI;
    this.pitch = 0;
    this.thirdPerson = false;
    this.enabled = true;
    this.danceTime = 0;
    this.danceStyle = 'funk';
    this.stepTimer = 0;
    this.bob = 0;
    this.lastSafe = new THREE.Vector3();
    this.cameraTarget = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    this.eyeHeight = 1.66;
    this.radius = 0.34;
    this.walkSpeed = 4.2;
    this.runSpeed = 7.1;
    this.alturaBase = 1;
    this.build();
  }

  build() {
    const profile = {
      ...(this.state.appearance || {}),
      nome: this.state.playerName || 'MC Novato',
      altura: this.state.appearance?.altura || 1.74,
      roupa: this.state.appearance?.roupa || '#ff2d95',
      roupaTipo: this.state.appearance?.roupaTipo || 'camiseta',
      cabelo: this.state.appearance?.cabelo || 'curto',
      corCabelo: this.state.appearance?.corCabelo || '#150f0c',
      pele: this.state.appearance?.pele || '#8d5524',
      sexo: 'm'
    };
    const old = this.root;
    if (old) { old.removeFromParent(); }
    this.root = buildCharacter(this.meshCtx, profile, true, { castShadow: true });
    this.root.name = 'jogador';
    this.root.position.copy(this.position);
    this.rig = this.root.userData.rig;
    this.animator = this.root.userData.animator;
    this.eyeHeight = this.root.userData.eyeHeight || 1.66;
    this.root.visible = true;
    this.scene.add(this.root);
    this.setThirdPerson(this.thirdPerson);
  }

  setAppearance(appearance) {
    this.state.appearance = { ...(this.state.appearance || {}), ...appearance };
    this.build();
  }

  spawnAt(x, z, yaw = Math.PI) {
    this.position.set(x, 0, z);
    this.yaw = yaw;
    this.pitch = 0;
    if (this.root) {
      this.root.position.set(x, 0, z);
      this.root.rotation.y = yaw + Math.PI;
    }
    this.updateCamera(0, true);
  }

  teleport(x, z, yaw = this.yaw) {
    this.spawnAt(x, z, yaw);
  }

  setEnabled(v) {
    this.enabled = v;
    if (!v) this.input.clear();
  }

  setThirdPerson(v) {
    this.thirdPerson = !!v;
    if (this.root) this.root.visible = !this.thirdPerson ? false : true;
    if (!this.thirdPerson && this.root) this.root.visible = false;
    this.updateCamera(0, true);
  }

  toggleView() {
    this.setThirdPerson(!this.thirdPerson);
    return this.thirdPerson;
  }

  dance(style = 'funk', seconds = 6) {
    this.danceStyle = style === 'frevo' ? 'frevo' : 'funk';
    this.danceTime = seconds;
    this.animator?.setClip(this.danceStyle === 'frevo' ? 'danca_frevo' : 'danca_funk');
    this.audio?.sfx('dance');
  }

  update(dt) {
    if (!this.enabled) { this.updateCamera(dt); return; }
    const look = this.input.takeLook(this.settings?.get?.('controls.sensitivity', 1) || 1);
    const invertY = this.settings?.get?.('controls.invertY', false) === true;
    this.yaw -= look.x;
    this.pitch = clamp(this.pitch - (invertY ? -look.y : look.y), -1.25, 1.2);

    if (this.danceTime > 0) {
      this.danceTime -= dt;
      if (this.danceTime <= 0) this.animator?.setClip('idle');
      this.updateCamera(dt);
      return;
    }

    const move = this.input.moveVector();
    const running = this.input.down('ShiftLeft') || this.input.down('ShiftRight');
    const speed = running ? this.runSpeed : this.walkSpeed;
    const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    // Converte o movimento local (A/D = X, W/S = Z) para o mundo
    // respeitando o yaw da câmera. A fórmula anterior invertia o eixo X:
    // depois de virar, W andava para o lado e A/D trocavam de direção.
    const dx = move.x * cos + move.z * sin;
    const dz = -move.x * sin + move.z * cos;
    this.velocity.set(dx * speed, 0, dz * speed);
    const moving = Math.hypot(dx, dz) > 0.01;
    if (moving) {
      this.tmp.copy(this.position).addScaledVector(this.velocity, dt);
      if (this.world?.collide) {
        const resolved = this.world.collide(this.tmp, this.radius);
        if (resolved) {
          // desliza em vez de travar na parede
          this.tmp.x = resolved.x;
          this.tmp.z = resolved.z;
        }
      }
      this.position.x = this.tmp.x;
      this.position.z = this.tmp.z;
      this.root.rotation.y = Math.atan2(dx, dz);
      this.animator?.setClip(running ? 'andar' : 'andar');
      this.animator?.update(dt, { speed: running ? 1.65 : 1.05, intensity: 0.55 });
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = running ? 0.28 : 0.42;
        this.audio?.sfx('step', { volume: 0.55 });
      }
      this.bob += dt * (running ? 13 : 9);
    } else {
      this.animator?.setClip('idle');
      this.animator?.update(dt, { speed: 1, intensity: 0.36 });
      this.bob += dt * 2;
    }
    if (this.root) this.root.position.copy(this.position);
    this.updateCamera(dt);
  }

  updateCamera(dt, snap = false) {
    if (!this.camera) return;
    const eye = this.eyeHeight;
    if (this.thirdPerson) {
      const dist = 4.2;
      const target = this.tmp.set(this.position.x, eye * 0.86, this.position.z);
      const cam = new THREE.Vector3(
        this.position.x + Math.sin(this.yaw) * dist,
        eye + 1.25 - Math.sin(this.pitch) * dist * 0.55,
        this.position.z + Math.cos(this.yaw) * dist
      );
      const floor = this.world?.heightAt?.(cam.x, cam.z);
      if (typeof floor === 'number') cam.y = Math.max(cam.y, floor + 0.45);
      if (snap) this.camera.position.copy(cam);
      else this.camera.position.lerp(cam, 1 - Math.pow(0.001, dt));
      this.cameraTarget.lerp(target, snap ? 1 : 1 - Math.pow(0.0005, dt));
      this.camera.lookAt(this.cameraTarget);
      if (this.root) this.root.visible = true;
    } else {
      const bob = Math.sin(this.bob) * 0.035;
      const x = this.position.x;
      const z = this.position.z;
      const y = eye + bob;
      if (snap) this.camera.position.set(x, y, z);
      else this.camera.position.lerp(new THREE.Vector3(x, y, z), 1 - Math.pow(0.00001, dt));
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = Math.sin(this.bob * 0.5) * 0.003;
      if (this.root) this.root.visible = false;
    }
  }

  get forward() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  interactRay() {
    return this.forward;
  }
}

/* ============================================================
   CARRO DE SOM
   ============================================================ */
export class CarController {
  constructor({ scene, camera, assets, audio, world, input, state, settings, ui }) {
    this.scene = scene;
    this.camera = camera;
    this.assets = assets;
    this.audio = audio;
    this.world = world;
    this.input = input;
    this.state = state;
    this.settings = settings;
    this.ui = ui;
    this.carRoot = null;
    this.carData = null;
    this.driving = false;
    this.speed = 0;
    this.yaw = 0;
    this.steer = 0;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.savedPos = new THREE.Vector3();
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.radius = 1.35;
    this.sfxTimer = 0;
  }

  bind(carRoot, carDef) {
    this.carRoot = carRoot;
    this.carData = carRoot?.userData?.car || null;
    this.carDef = carDef;
    if (carRoot) {
      carRoot.userData.driving = false;
      this.yaw = carRoot.rotation.y || 0;
    }
  }

  enter(player) {
    if (!this.carRoot) return false;
    this.driving = true;
    this.speed = 0;
    this.savedPos.copy(player.position);
    if (player.root) player.root.visible = false;
    this.yaw = this.carRoot.rotation.y || 0;
    this.carRoot.userData.driving = true;
    this.audio?.unlock?.();
    this.audio?.sfx('car_door');
    this.audio?.sfx('car_start');
    this.audio?.startEngine();
    this.camera.rotation.set(0, this.yaw, 0, 'YXZ');
    return true;
  }

  exit(player) {
    if (!this.driving) return false;
    this.driving = false;
    this.carRoot.userData.driving = false;
    this.audio?.stopEngine();
    this.audio?.sfx('car_door');
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(2);
    player.position.set(this.carRoot.position.x + side.x, 0, this.carRoot.position.z + side.z);
    if (this.world?.collide) {
      const r = this.world.collide(player.position.clone(), 0.35);
      if (r) { player.position.x = r.x; player.position.z = r.z; }
    }
    if (player.root) { player.root.position.copy(player.position); player.root.visible = player.thirdPerson; }
    player.yaw = this.yaw + Math.PI;
    player.updateCamera(0, true);
    return true;
  }

  update(dt, player) {
    if (!this.driving || !this.carRoot) return;
    const move = this.input.moveVector();
    const boost = this.input.down('ShiftLeft') || this.input.down('ShiftRight');
    const maxSpeed = 13.5 * (this.carDef?.velocidade || 1) * (boost ? 1.35 : 1);
    const throttle = -move.z;
    // A = esquerda, D = direita (invertido por pedido do jogador).
    const steerInput = -move.x;
    const accel = throttle * (boost ? 11 : 7.2);
    if (throttle !== 0) this.speed += accel * dt;
    else this.speed *= Math.pow(0.12, dt);
    if (this.input.down('Space')) this.speed *= Math.pow(0.01, dt);
    this.speed = clamp(this.speed, -maxSpeed * 0.42, maxSpeed);
    this.steer = lerp(this.steer, steerInput, 1 - Math.pow(0.0008, dt));
    const turn = this.steer * (0.9 + Math.min(1, Math.abs(this.speed) / maxSpeed) * 1.5) * dt * (this.speed < 0 ? -1 : 1);
    this.yaw += turn * (Math.abs(this.speed) > 0.2 ? 1 : 0.35);
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const next = this.carRoot.position.clone().addScaledVector(forward, this.speed * dt);
    if (this.world?.collideCar) {
      const r = this.world.collideCar(next, this.radius);
      if (r?.hit) {
        this.speed *= r.bounce ?? -0.18;
        if (r.x != null) next.x = r.x;
        if (r.z != null) next.z = r.z;
      }
    }
    this.carRoot.position.x = next.x;
    this.carRoot.position.z = next.z;
    this.carRoot.position.y = this.world?.heightAt?.(next.x, next.z) || 0;
    this.carRoot.rotation.y = this.yaw;
    const wheels = this.carData?.wheels || [];
    for (const w of wheels) w.rotation.x += this.speed * dt * 2.2;
    if (this.carData?.speakers) {
      const now = performance.now();
      const playing = this.audio?.playing && this.audio.context.type === 'car';
      const pulse = playing ? 1 + Math.sin(now * 0.006) * 0.03 : 1;
      const loud = playing ? 1 + (this.audio?.level || 0.6) * 0.5 : 1;
      for (const sp of this.carData.speakers) {
        if (sp.cone) sp.cone.scale.setScalar(pulse * loud);
        if (sp.ring) sp.ring.scale.setScalar(playing ? 1 + Math.sin(now * 0.004) * 0.05 : 1);
      }
    }
    // neon do paredão piscando (mais forte com o som tocando)
    if (this.carData?.neonMats) {
      const now = performance.now();
      const playing = this.audio?.playing && this.audio.context.type === 'car';
      this.carData.neonMats.forEach((mat, i) => {
        if (!mat || !mat.transparent) return;
        mat.opacity = playing
          ? 0.3 + Math.abs(Math.sin(now * 0.006 + i * 1.7)) * 0.45
          : 0.14 + Math.abs(Math.sin(now * 0.0022 + i * 1.3)) * 0.12;
      });
    }
    this.audio?.updateEngine(this.speed);
    this.updateCamera(dt, player);
    this.sfxTimer -= dt;
    if (Math.abs(this.speed) > maxSpeed * 0.85 && this.sfxTimer <= 0) {
      this.sfxTimer = 2.6;
      this.audio?.sfx('crowd', { volume: 0.2 });
    }
  }

  updateCamera(dt, player) {
    if (!this.carRoot || !this.camera) return;
    const look = this.input.takeLook(0.8);
    this.lookYaw = clamp(this.lookYaw - look.x, -1.5, 1.5);
    this.lookPitch = clamp(this.lookPitch + look.y, -0.5, 0.55);
    const back = 7.2 + Math.min(2.2, Math.abs(this.speed) * 0.12);
    const angle = this.yaw + this.lookYaw;
    const target = new THREE.Vector3(
      this.carRoot.position.x - Math.sin(angle) * back,
      this.carRoot.position.y + 3.2 + this.lookPitch * 3,
      this.carRoot.position.z - Math.cos(angle) * back
    );
    if (dt <= 0) this.camPos.copy(target);
    else this.camPos.lerp(target, 1 - Math.pow(0.0007, dt));
    this.camera.position.copy(this.camPos);
    this.camLook.lerp(new THREE.Vector3(this.carRoot.position.x, this.carRoot.position.y + 1.3, this.carRoot.position.z), dt <= 0 ? 1 : 1 - Math.pow(0.0005, dt));
    this.camera.lookAt(this.camLook);
  }

  horn() { this.audio?.sfx('horn'); }
}
