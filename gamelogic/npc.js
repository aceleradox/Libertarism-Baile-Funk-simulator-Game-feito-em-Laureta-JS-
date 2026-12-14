import * as THREE from 'three';
import { buildCharacter } from './engine/prefab.js';
import { CHATTER } from './dialogos.js';
import { chance, clamp, pick, rand, uid } from './utils.js';

/* ============================================================
   NPC.JS
   Pessoas nos bailes, frevos, ruas e na revoada da casa.
   - modelos arredondados
   - conversas e dança
   - papo entre elas com gírias ("nossa juro", "vei juroo"...)
   ============================================================ */

const CHAT_COOLDOWN = [7, 15];

export class NPCManager {
  constructor({ scene, camera, renderer, assets, audio, world, state, ui, game }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.assets = assets;
    this.audio = audio;
    this.world = world;
    this.state = state;
    this.ui = ui;
    this.game = game;
    this.meshCtx = { mesh: assets.mesh, textures: assets.textures, clips: assets.clips };
    this.npcs = [];
    this.groupKey = '';
    this.chatTimer = 4;
    this.bubbleTick = 0;
    this.danceStyle = 'funk';
    this.center = new THREE.Vector3();
    this.radius = 14;
    this.spawnedIds = new Set();
  }

  clear() {
    for (const npc of this.npcs) {
      npc.root?.removeFromParent();
      npc.bubbleId && this.ui?.removeBubble?.(npc.bubbleId);
    }
    this.npcs = [];
    this.groupKey = '';
    this.spawnedIds.clear();
  }

  _makeNpc(profile, { woman = true, position, style = 'funk', role = 'festeiro' } = {}) {
    const scaledProfile = {
      ...profile,
      roupa: profile.roupa || pick(['#ff2d95', '#00e5ff', '#ffd166', '#7b2ff7', '#38b000']),
      roupaTipo: profile.roupaTipo || (woman ? 'cropped' : 'camiseta')
    };
    const root = buildCharacter(this.meshCtx, scaledProfile, !woman, { castShadow: false });
    root.position.set(position.x, 0, position.z);
    root.rotation.y = rand(0, Math.PI * 2);
    this.scene.add(root);
    const bubbleAnchor = new THREE.Vector3(position.x, 2.2, position.z);
    // bebida na mão (visual)
    let drink = null;
    if (Math.random() < 0.55) {
      drink = this._attachDrink(root, woman);
    }
    const npc = {
      id: `${profile.id || 'npc'}_${uid('n').slice(-4)}`,
      profile: scaledProfile,
      woman,
      role,
      root,
      animator: root.userData.animator,
      home: new THREE.Vector3(position.x, 0, position.z),
      pos: new THREE.Vector3(position.x, 0, position.z),
      target: new THREE.Vector3(position.x, 0, position.z),
      state: ((style === 'funk' || style === 'frevo') && Math.random() < 0.45) ? 'dance' : 'idle',
      timer: rand(0.6, 4),
      speed: rand(1.2, 2.1),
      style,
      affinity: this.state.relationships?.[profile.id]?.affinity || 0,
      bubbleId: null,
      bubbleAnchor,
      chatCooldown: rand(...CHAT_COOLDOWN),
      dancePhase: rand(0, 10),
      talkPhase: rand(0, 10),
      talking: false,
      marker: null,
      drink
    };
    this.npcs.push(npc);
    return npc;
  }

  _attachDrink(root, woman = true) {
    const rig = root?.userData?.rig;
    const hand = rig?.armR || root;
    const g = new THREE.Group();
    const cupColor = pick(['#ff2d95', '#00e5ff', '#ffd166', '#39ff88', '#ffffff', '#7b2ff7']);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.85 }));
    cup.position.y = 0.08;
    g.add(cup);
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.1, 8), new THREE.MeshBasicMaterial({ color: cupColor }));
    liquid.position.y = 0.09;
    g.add(liquid);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    straw.position.set(0.02, 0.16, 0);
    straw.rotation.z = -0.2;
    g.add(straw);
    // posiciona na mão direita
    if (rig?.armR) {
      g.position.set(0, -0.38, 0.08);
      rig.armR.add(g);
    } else {
      const side = woman ? 0.34 : 0.38;
      g.position.set(side, 1.05, 0.22);
      root.add(g);
    }
    return g;
  }

  _pickWoman(used, style) {
    const pool = (this.game?.data?.mulheres || []).filter((w) => !used.has(w.id));
    const list = pool.length ? pool : (this.game?.data?.mulheres || []);
    const preferred = list.filter((w) => w.musica === style);
    return pick(preferred.length ? preferred : list);
  }

  _pickMan(used) {
    const pool = (this.game?.data?.homens || []).filter((m) => !used.has(m.id));
    const list = pool.length ? pool : (this.game?.data?.homens || []);
    return pick(list);
  }

  spawnVenue(venue, { center, radius = 12, count = 10, style = 'funk' } = {}) {
    const key = `venue:${venue.id}`;
    if (this.groupKey === key) return this.npcs;
    this.clear();
    this.groupKey = key;
    this.center.set(center.x, 0, center.z);
    this.radius = radius;
    this.danceStyle = style;
    const womenCount = Math.max(3, Math.round(count * 0.7));
    const menCount = Math.max(1, count - womenCount);
    const used = new Set();
    for (let i = 0; i < womenCount; i++) {
      const w = this._pickWoman(used, style);
      used.add(w.id);
      this._makeNpc(w, { woman: true, position: this._randomPoint(3.5, radius), style });
    }
    const usedMen = new Set();
    for (let i = 0; i < menCount; i++) {
      const m = this._pickMan(usedMen);
      usedMen.add(m.id);
      this._makeNpc(m, { woman: false, position: this._randomPoint(4, radius), style, role: 'festeiro' });
    }
    return this.npcs;
  }

  spawnCity(city, { center, radius = 18, count = 4 } = {}) {
    const key = `city:${city.id}`;
    if (this.groupKey === key) return this.npcs;
    this.clear();
    this.groupKey = key;
    this.center.set(center.x, 0, center.z);
    this.radius = radius;
    this.danceStyle = 'funk';
    const used = new Set();
    for (let i = 0; i < count; i++) {
      const useWoman = i % 2 === 0;
      const profile = useWoman ? this._pickWoman(used, 'funk') : this._pickMan(used);
      used.add(profile.id);
      this._makeNpc(profile, { woman: useWoman, position: this._randomPoint(4, radius), style: 'funk', role: 'passante' });
    }
    return this.npcs;
  }

  spawnParty(guests = [], { center, style = 'casa' } = {}) {
    const key = `party:${guests.map((g) => g.id).join(',')}`;
    if (this.groupKey === key) return this.npcs;
    this.clear();
    this.groupKey = key;
    this.center.set(center.x, 0, center.z);
    this.radius = 7;
    this.danceStyle = style;
    const used = new Set();
    for (const g of guests) {
      const profile = (this.game?.data?.mulheres || []).find((w) => w.id === g.id);
      if (!profile || used.has(profile.id)) continue;
      used.add(profile.id);
      this._makeNpc(profile, { woman: true, position: this._randomPoint(2.6, 7), style: 'funk', role: 'convidada' });
    }
    return this.npcs;
  }

  spawnStaff(profiles = [], { center, radius = 5, style = 'funk' } = {}) {
    const key = `staff:${profiles.map((p) => p.id).join(',')}`;
    if (this.groupKey === key) return this.npcs;
    this.clear();
    this.groupKey = key;
    this.center.set(center.x, 0, center.z);
    this.radius = radius;
    this.danceStyle = style;
    for (const p of profiles) {
      this._makeNpc(p, { woman: p.sexo !== 'm', position: this._randomPoint(2, radius), style, role: 'trabalho' });
    }
    return this.npcs;
  }

  _randomPoint(min = 3, max = 12) {
    const a = rand(0, Math.PI * 2);
    const r = rand(min, max);
    return new THREE.Vector3(this.center.x + Math.cos(a) * r, 0, this.center.z + Math.sin(a) * r);
  }

  nearest(position, maxDist = 3.2) {
    let best = null, bd = maxDist;
    for (const npc of this.npcs) {
      const d = npc.pos.distanceTo(position);
      if (d < bd) { bd = d; best = npc; }
    }
    return best;
  }

  update(dt, player, { paused = false } = {}) {
    if (paused) return;
    for (const npc of this.npcs) {
      this._updateOne(npc, dt, player);
    }
    this.chatTimer -= dt;
    if (this.chatTimer <= 0) {
      this.chatTimer = rand(...CHAT_COOLDOWN);
      this._chatter();
    }
    this.bubbleTick += dt;
    if (this.bubbleTick > 0.08) {
      this.bubbleTick = 0;
      this.updateBubbles();
    }
  }

  _updateOne(npc, dt, player) {
    const distToPlayer = npc.pos.distanceTo(player.position);
    npc.chatCooldown -= dt;
    npc.talkPhase += dt * 4.2;

    // Perto do jogador: encara e, se estiver conversando, gesticula com os braços.
    if (distToPlayer < 2.2) {
      npc.state = 'idle';
      const angle = Math.atan2(player.position.x - npc.pos.x, player.position.z - npc.pos.z);
      npc.root.rotation.y = angle;
      npc.animator?.setClip('idle');
      npc.animator?.update(dt, { speed: 0.8, intensity: npc.talking ? 0.18 : 0.3 });
      if (npc.talking) this._applyTalkGesture(npc, dt);
      npc.bubbleAnchor.set(npc.pos.x, 2.1, npc.pos.z);
      return;
    }

    // Em conversa entre NPCs (balão recente), faz gesto leve.
    const chatting = npc.chatCooldown > 4.8;

    if (npc.state === 'dance') {
      npc.dancePhase += dt;
      npc.animator?.setClip(npc.style === 'frevo' ? 'danca_frevo' : 'danca_funk');
      npc.animator?.update(dt, { speed: 1.05, intensity: 0.75 });
      // reforço procedural para a dança ficar visível mesmo com clipes simples
      const rig = npc.root?.userData?.rig;
      if (rig?.hips) rig.hips.position.y = (rig.hips.userData.baseY ?? rig.hips.position.y) + Math.abs(Math.sin(npc.dancePhase * 6)) * 0.035;
      if (rig?.torso) rig.torso.rotation.y = Math.sin(npc.dancePhase * 4) * 0.18;
      if (rig?.armL) { rig.armL.rotation.z = 0.45 + Math.sin(npc.dancePhase * 6) * 0.45; rig.armL.rotation.x = -0.35; }
      if (rig?.armR) { rig.armR.rotation.z = -0.45 - Math.sin(npc.dancePhase * 6 + 1) * 0.45; rig.armR.rotation.x = -0.35; }
      if (rig?.head) { rig.head.rotation.y = Math.sin(npc.dancePhase * 2.5) * 0.18; rig.head.rotation.x = Math.sin(npc.dancePhase * 5) * 0.04; }
      npc.timer -= dt;
      if (npc.timer <= 0) {
        const party = (this.groupKey||'').startsWith('venue') || (this.groupKey||'').startsWith('home');
        npc.state = chance(party ? 0.55 : 0.25) ? 'dance' : 'idle';
        npc.timer = rand(party ? 1.6 : 1.0, party ? 5.0 : 3.5);
        npc.target.copy(this._randomPoint(2, this.radius * 0.8));
      }
    } else if (npc.state === 'walk') {
      const dir = npc.target.clone().sub(npc.pos);
      const dist = dir.length();
      if (dist < 0.35) {
        const party = (this.groupKey||'').startsWith('venue') || (this.groupKey||'').startsWith('home');
        npc.state = chance(party ? 0.78 : 0.45) ? 'dance' : 'idle';
        npc.timer = rand(1.2, 4.5);
      } else {
        dir.normalize();
        const next = npc.pos.clone().addScaledVector(dir, npc.speed * dt);
        const resolved = this.world?.collide?.(next.clone(), 0.3);
        if (resolved) { next.x = resolved.x; next.z = resolved.z; }
        npc.pos.copy(next);
        npc.root.position.set(npc.pos.x, 0, npc.pos.z);
        npc.root.rotation.y = Math.atan2(dir.x, dir.z);
        npc.animator?.setClip('andar');
        npc.animator?.update(dt, { speed: 1.05, intensity: 0.62 });
      }
    } else {
      npc.timer -= dt;
      npc.animator?.setClip('idle');
      npc.animator?.update(dt, { speed: 0.9, intensity: chatting ? 0.16 : 0.3 });
      if (chatting) this._applyTalkGesture(npc, dt, 0.55);
      if (npc.timer <= 0) {
        const party = (this.groupKey||'').startsWith('venue') || (this.groupKey||'').startsWith('home');
        if (chance(party ? 0.45 : 0.72)) {
          npc.state = 'walk';
          npc.target.copy(this._randomPoint(2, this.radius * 0.85));
          npc.timer = rand(2.2, 6.5);
        } else if (this.danceStyle === 'frevo' || chance(0.6)) {
          npc.state = 'dance';
          npc.timer = rand(2.5, 7);
        } else {
          npc.state = 'idle';
          npc.timer = rand(1.2, 3.5);
        }
      }
    }
    npc.bubbleAnchor.set(npc.pos.x, 2.12, npc.pos.z);
  }

  _applyTalkGesture(npc, dt, strength = 1) {
    const rig = npc.root?.userData?.rig;
    if (!rig) return;
    const t = npc.talkPhase || 0;
    const s = strength;
    // gestos de conversa: braços sobem/descem alternados, leve balanço
    if (rig.armL) {
      rig.armL.rotation.x += (-0.42 + Math.sin(t) * 0.28) * s;
      rig.armL.rotation.z += (0.18 + Math.sin(t * 0.7) * 0.08) * s;
    }
    if (rig.armR) {
      rig.armR.rotation.x += (-0.34 + Math.sin(t + 1.2) * 0.32) * s;
      rig.armR.rotation.z += (-0.16 - Math.sin(t * 0.8 + 0.4) * 0.08) * s;
    }
    if (rig.head) {
      rig.head.rotation.y += Math.sin(t * 0.6) * 0.06 * s;
      rig.head.rotation.x += Math.sin(t * 0.9) * 0.03 * s;
    }
    if (rig.torso) {
      rig.torso.rotation.y += Math.sin(t * 0.5) * 0.04 * s;
      rig.torso.rotation.z += Math.sin(t * 0.8) * 0.02 * s;
    }
  }

  _chatter() {
    if (this.npcs.length < 2) return;
    const npc = pick(this.npcs);
    if (npc.chatCooldown > 0) return;
    // conversa entre duas pessoas próximas, com gíria + resposta normal
    let other = null;
    for (const n of this.npcs) {
      if (n !== npc && n.pos.distanceTo(npc.pos) < 4.5) { other = n; break; }
    }
    const slang = pick(CHATTER.slang);
    const normal = pick(CHATTER.normal);
    this._say(npc, chance(0.6) ? slang : normal);
    if (other) {
      setTimeout(() => {
        if (!this.npcs.includes(other)) return;
        this._say(other, chance(0.5) ? pick(CHATTER.slang) : pick(CHATTER.normal));
      }, 900 + Math.random() * 900);
    }
  }

  _say(npc, text) {
    if (!this.ui?.showBubble) return;
    npc.chatCooldown = rand(...CHAT_COOLDOWN);
    npc.bubbleId = this.ui.showBubble(npc, npc.bubbleId, text, 3600);
  }

  updateBubbles() {
    if (!this.camera || !this.renderer) return;
    const w = this.renderer.domElement.clientWidth;
    const h = this.renderer.domElement.clientHeight;
    for (const npc of this.npcs) {
      if (!npc.bubbleId) continue;
      const v = npc.bubbleAnchor.clone().project(this.camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.3 && Math.abs(v.y) < 1.3;
      this.ui.positionBubble(npc.bubbleId, (v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h, visible);
    }
  }

  sayToPlayer(npc, text) {
    this._say(npc, text);
  }

  setTalking(npc, on) {
    if (!npc) return;
    if (on) npc.animator?.setClip('idle');
    npc.talking = on;
  }

  makeDance(npc) {
    if (!npc) return;
    npc.state = 'dance';
    npc.timer = rand(4, 8);
    npc.animator?.setClip(this.danceStyle === 'frevo' ? 'danca_frevo' : 'danca_funk');
  }

  get women() { return this.npcs.filter((n) => n.woman); }
  get men() { return this.npcs.filter((n) => !n.woman); }
}
