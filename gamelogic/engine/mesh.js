import * as THREE from 'three';

/* ============================================================
   MESH.JS
   Fábrica de malhas/materiais compartilhados. Tudo que é estático
   reutiliza geometria e material; isso mantém o jogo leve.
   ============================================================ */
export class MeshFactory {
  constructor(textures, { anisotropy = 2 } = {}) {
    this.textures = textures;
    this.geometries = new Map();
    this.materials = new Map();
    this.anisotropy = anisotropy;
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    this.sphereGeo = new THREE.SphereGeometry(1, 16, 12);
    this.lowSphereGeo = new THREE.SphereGeometry(1, 10, 8);
  }

  material(opts = {}) {
    const o = {
      color: '#ffffff', map: null, repeat: [1, 1], basic: false, emissive: null,
      emissiveIntensity: 0.9, opacity: 1, transparent: false, side: THREE.FrontSide,
      alphaTest: 0, depthWrite: true, toneMapped: true, blending: THREE.NormalBlending,
      flatShading: false, vertexColors: false
    };
    Object.assign(o, opts);
    const key = `${o.basic ? 'b' : 'l'}|${o.color}|${o.map || ''}|${o.repeat.join(',')}|${o.emissive || ''}|${o.emissiveIntensity}|${o.opacity}|${o.transparent}|${o.side}|${o.alphaTest}|${o.depthWrite}|${o.toneMapped}|${o.blending}|${o.flatShading}|${o.vertexColors}`;
    if (this.materials.has(key)) return this.materials.get(key);
    const params = {
      color: new THREE.Color(o.color),
      transparent: o.transparent || o.opacity < 1,
      opacity: o.opacity,
      side: o.side,
      alphaTest: o.alphaTest,
      depthWrite: o.depthWrite,
      blending: o.blending,
      vertexColors: o.vertexColors
    };
    if (!o.basic) params.flatShading = o.flatShading;
    if (o.map) params.map = this.textures.clone(o.map, o.repeat[0], o.repeat[1]);
    let mat;
    if (o.basic) {
      mat = new THREE.MeshBasicMaterial({ ...params, toneMapped: o.toneMapped });
    } else {
      mat = new THREE.MeshLambertMaterial({ ...params, emissive: new THREE.Color(o.emissive || '#000000'), emissiveIntensity: o.emissiveIntensity });
    }
    mat.name = key.slice(0, 48);
    this.materials.set(key, mat);
    return mat;
  }

  geo(key, make) {
    if (!this.geometries.has(key)) this.geometries.set(key, make());
    return this.geometries.get(key);
  }

  mesh(geometry, material, { position, rotation, scale, cast = false, receive = false, name } = {}) {
    const m = new THREE.Mesh(geometry, material);
    if (position) m.position.set(...position);
    if (rotation) m.rotation.set(...rotation);
    if (scale) (typeof scale === 'number' ? m.scale.setScalar(scale) : m.scale.set(...scale));
    m.castShadow = cast;
    m.receiveShadow = receive;
    if (name) m.name = name;
    return m;
  }

  box(w, h, d, opts = {}, place = {}) {
    return this.mesh(this.boxGeo, this.material(opts), { ...place, scale: [w, h, d] });
  }

  plane(w, h, opts = {}, place = {}) {
    return this.mesh(this.planeGeo, this.material(opts), { ...place, scale: [w, h, 1] });
  }

  ground(w, d, texture, repeat = [w / 8, d / 8], color = '#ffffff') {
    const mat = this.material({ map: texture, repeat, color });
    return this.mesh(this.planeGeo, mat, { rotation: [-Math.PI / 2, 0, 0], scale: [w, d, 1], receive: true });
  }

  cylinder(rTop, rBottom, h, segments = 10, opts = {}, place = {}) {
    const geo = this.geo(`cyl:${rTop}:${rBottom}:${h}:${segments}`, () => new THREE.CylinderGeometry(rTop, rBottom, h, segments));
    return this.mesh(geo, this.material(opts), place);
  }

  cone(r, h, segments = 10, opts = {}, place = {}) {
    const geo = this.geo(`cone:${r}:${h}:${segments}`, () => new THREE.ConeGeometry(r, h, segments));
    return this.mesh(geo, this.material(opts), place);
  }

  sphere(r = 1, opts = {}, place = {}, low = false) {
    return this.mesh(low ? this.lowSphereGeo : this.sphereGeo, this.material(opts), { ...place, scale: typeof r === 'number' ? [r, r, r] : r });
  }

  capsule(radius, length, radial = 8, cap = 3, opts = {}, place = {}) {
    const geo = this.geo(`cap:${radius}:${length}:${radial}:${cap}`, () => new THREE.CapsuleGeometry(radius, length, cap, radial));
    return this.mesh(geo, this.material(opts), place);
  }

  torus(radius = 1, tube = 0.05, radial = 8, tubular = 24, opts = {}, place = {}) {
    const geo = this.geo(`tor:${radius}:${tube}:${radial}:${tubular}`, () => new THREE.TorusGeometry(radius, tube, radial, tubular));
    return this.mesh(geo, this.material(opts), place);
  }

  glow(color, w, h, opacity = 0.25) {
    return this.plane(w, h, {
      color, basic: true, transparent: true, opacity, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false
    });
  }

  sign(texture, w, h, place = {}) {
    if (!texture) return null;
    return this.plane(w, h, {
      map: texture,
      basic: true,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide
    }, place);
  }

  group(name = 'group', position = null) {
    const g = new THREE.Group();
    g.name = name;
    if (position) g.position.set(...position);
    return g;
  }

  setShadows(object, cast = false, receive = false) {
    object.traverse((o) => {
      if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; }
    });
    return object;
  }

  dispose() {
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.geometries.clear(); this.materials.clear();
  }

  stats() {
    return { geometries: this.geometries.size, materials: this.materials.size };
  }
}
