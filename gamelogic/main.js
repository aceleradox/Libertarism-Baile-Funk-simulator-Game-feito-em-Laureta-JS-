/* ============================================================
   MAIN.JS
   Inicializa renderer, cena, luzes, assets SVG, áudio, mundo,
   jogo e interface. Também controla o loop, a qualidade
   automática, o pointer lock e o inspetor de diagnóstico.
   ============================================================ */
import * as THREE from 'three';
import { DATA } from './data.js';
import { SettingsStore, applyRendererSettings, nextLowerPreset, shadowSize, detectLowEnd } from './config.js';
import { Assets } from './assets.js';
import { AudioManager } from './audio.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { bugHunt } from './bug-hunt.js';
import { IAAgentInspector } from './IA-agent-inspector.js';
import { LagDetector } from './lag-detector.js';

const bootMarkup = `
  <div class="boot" id="boot-fallback">
    <img class="boot-logo" src="src/designer/logo.svg" alt="">
    <div class="boot-title">LIBERTARISM</div>
    <div class="boot-sub">BAILE FUNK SIMULATOR</div>
    <div class="boot-bar"><i id="boot-fallback-bar"></i></div>
    <div id="boot-fallback-label" class="boot-label">Carregando o baile...</div>
    <div class="boot-note">Chrome, Edge ou Firefox • use fones • NTC é moeda fictícia</div>
  </div>
`;

function installFallbackBoot(progress, label) {
  const root = document.getElementById('ui-root');
  if (!root) return null;
  const el = document.createElement('div');
  el.innerHTML = bootMarkup.trim();
  const node = el.firstElementChild;
  root.appendChild(node);
  return {
    node,
    bar: node.querySelector('#boot-fallback-bar'),
    label: node.querySelector('#boot-fallback-label'),
    set(text, value) {
      if (text) this.label.textContent = text;
      if (typeof value === 'number') this.bar.style.width = `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
    },
    remove() { node.remove(); }
  };
}

function createRenderer(canvas, settings) {
  const g = settings.get('graphics');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: g.antialias !== false,
    // Em PCs fracos, "low-power" costuma escolher o vídeo integrado,
    // que costuma ser melhor que uma placa antiga e sem driver atual.
    // Também vale quando o usuário escolheu manualmente um preset leve.
    powerPreference: (detectLowEnd() || ['minimo', 'batata'].includes(g.preset)) ? 'low-power' : 'high-performance',
    alpha: false,
    stencil: false
  });
  renderer.setClearColor(0x0a0612, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = g.shadows !== 'off';
  renderer.shadowMap.type = g.shadows === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  return renderer;
}

function buildLights(scene, settings) {
  const hemi = new THREE.HemisphereLight(0xffd6ef, 0x241338, 0.7);
  hemi.position.set(0, 40, 0);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0x7a5ca0, 0.32);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffe6f4, 1.0);
  sun.position.set(42, 68, 28);
  sun.castShadow = settings.get('graphics.shadows', 'low') !== 'off';
  sun.shadow.mapSize.set(shadowSize(settings.get('graphics')), shadowSize(settings.get('graphics')));
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.025;
  sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight(0x7b4dff, 0.28);
  fill.position.set(-30, 22, -34);
  scene.add(fill);

  return { hemi, ambient, sun, fill };
}

async function boot() {
  const uiRoot = document.getElementById('ui-root');
  const canvas = document.getElementById('game-canvas');
  const fallback = installFallbackBoot();
  let settings = null;
  let renderer = null;
  let ui = null;
  let lagDetector = null;

  const fail = (err) => {
    console.error('[main] falha ao iniciar:', err);
    const msg = err?.message || String(err || 'erro desconhecido');
    if (ui?.showBootError) ui.showBootError(msg);
    else if (fallback) {
      fallback.label.innerHTML = `<b>Algo deu errado.</b><br>${msg}<br><small>Abra o console (F12) e recarregue.</small>`;
      fallback.bar.style.background = '#ff5d5d';
    }
  };

  try {
    bugHunt.install();

    /* ------------------ assets / configurações ------------------ */
    fallback?.set('Lendo configurações .sub15', 0.02);
    const assets = new Assets();
    await assets.init((label, value) => fallback?.set(label, value * 0.74));

    fallback?.set('Preparando opções', 0.76);
    settings = new SettingsStore();
    lagDetector = new LagDetector();

    /* ------------------ modo PS1 / retro ------------------ */
    // O build "ps1" (dist/ps1) marca <meta name="lbf-mode" content="ps1">.
    // Ele roda com aparência de console antigo: baixa resolução, sem sombras,
    // sem antialias e texturas duras (pixelated), mantendo 100% da jogabilidade
    // e continua 100% compatível com a engine Laureta JS.
    const buildMode = (document.querySelector('meta[name="lbf-mode"]')?.content || 'server').toLowerCase();
    const retro = buildMode === 'ps1' || document.querySelector('meta[name="lbf-retro"]') != null;
    if (retro) {
      document.body?.classList.add('lbf-retro');
      Object.assign(settings.data.graphics, {
        renderScale: 0.45,
        pixelRatioCap: 0.55,
        shadows: 'off',
        antialias: false,
        drawDistance: 72,
        maxNpcs: 8,
        particles: 0.08,
        fov: 70,
        anisotropy: 1,
        autoQuality: false,
        neonLights: true
      });
      settings.normalize();
      console.log('[laureta.js] modo PS1 ativo: baixa resolução, sem sombras, canvas pixelado.');
    }

    /* ------------------ renderer / cena ------------------ */
    fallback?.set('Montando o palco 3D', 0.8);
    renderer = createRenderer(canvas, settings);
    applyRendererSettings(renderer, null, settings.get('graphics'));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x140a24);
    scene.fog = new THREE.Fog(0x140a24, 22, settings.get('graphics.drawDistance', 125) || 125);

    const camera = new THREE.PerspectiveCamera(
      settings.get('graphics.fov', 76) || 76,
      Math.max(0.4, window.innerWidth / Math.max(1, window.innerHeight)),
      0.08,
      Math.max(80, settings.get('graphics.drawDistance', 180) || 180) + 60
    );
    camera.rotation.order = 'YXZ';

    const lights = buildLights(scene, settings);

    /* ------------------ áudio ------------------ */
    fallback?.set('Preparando o som', 0.84);
    const audio = new AudioManager(DATA.audio, settings, {
      onLibraryChange: () => ui?.renderAudio?.()
    });
    try { await audio.init(); } catch (e) { bugHunt.capture(e, { type: 'audio-init' }); }

    /* ------------------ jogo / interface ------------------ */
    fallback?.set('Construindo cidades e bailes', 0.9);
    const game = new Game({ scene, camera, renderer, assets, audio, settings, data: DATA });
    game.running = true;
    game.bindLights(lights);
    game.bugHunt = bugHunt;
    game.lagDetector = lagDetector;
    console.log(`[assets] .sub15 carregados: ${assets.config.loaded.length}, falhas: ${assets.config.failed.length}`);

    if (uiRoot) uiRoot.innerHTML = '';

    fallback?.set('Montando a interface', 0.96);
    ui = new UI({ game, audio, settings, assets, bugHunt, lagDetector });
    game.bindUI(ui);

    const inspector = new IAAgentInspector({
      game, ui, audio, settings, renderer, scene, camera, bugHunt, lagDetector
    }).start();
    game.inspector = inspector;

    fallback?.remove();
    if (!uiRoot?.contains(ui.bootEl)) {
      // caso o innerHTML tenha sido limpo antes da UI montar
      document.getElementById('ui-root')?.appendChild(ui.bootEl);
    }
    if (ui.bootEl) {
      ui.bootEl.classList.add('done', 'hidden');
    }

    /* ------------------ settings ↔ renderer/áudio ------------------ */
    settings.subscribe((data, path) => {
      if (path === 'reset' || String(path).startsWith('graphics')) {
        game.applyGraphics();
        applyShadowQuality(renderer, lights, data.graphics);
      }
      if (path === 'reset' || String(path).startsWith('audio')) {
        audio.applyVolumes();
      }
      ui.updateHud(game, true);
    });

    game.applyGraphics();
    applyShadowQuality(renderer, lights, settings.get('graphics'));
    audio.applyVolumes();
    audio.setToast?.((msg, type) => ui.toast(msg, type || 'info'));

    /* ------------------ menu inicial ------------------ */
    await ui.showStart();
    ui.setLoading('Pronto', 1);
    ui.hideLoading();
    requestAnimationFrame(() => ui.bootEl?.classList.add('hidden'));

    /* ------------------ input / pointer lock ------------------ */
    const lockOnClick = (event) => {
      if (event.target !== canvas) return;
      audio.unlock?.();
      if (ui.mode === 'playing' && !ui.modalId) ui.requestLock();
    };
    canvas.addEventListener('click', lockOnClick);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const unlockOnce = () => {
      audio.unlock?.();
      document.removeEventListener('pointerdown', unlockOnce, true);
      document.removeEventListener('keydown', unlockOnce, true);
    };
    document.addEventListener('pointerdown', unlockOnce, true);
    document.addEventListener('keydown', unlockOnce, true);

    let lockResumeTimer = 0;
    document.addEventListener('pointerlockchange', () => {
      const lost = !document.pointerLockElement;
      if (!lost) {
        clearTimeout(lockResumeTimer);
        return;
      }
      if (ui.mode !== 'playing' || ui.modalId) return;
      clearTimeout(lockResumeTimer);
      lockResumeTimer = setTimeout(() => {
        if (!document.pointerLockElement && ui.mode === 'playing' && !ui.modalId) ui.openPause();
      }, 180);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        game.input.clear();
        audio.pause?.();
      } else if (ui.mode === 'playing' && !ui.modalId) {
        audio.resume?.();
        ui.requestLock();
      }
    });

    window.addEventListener('blur', () => {
      game.input.clear();
      if (ui.mode === 'playing' && !ui.modalId) ui.openPause();
      audio.pause?.();
    });

    window.addEventListener('resize', () => {
      game.applyGraphics();
      renderer.setSize(window.innerWidth, window.innerHeight);
      ui.updateHud(game, true);
    });

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      bugHunt.contextLost = true;
      ui.toast('O contexto 3D foi perdido. Recarregue se a tela ficar preta.', 'error');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      bugHunt.contextLost = false;
      game.applyGraphics();
    });

    /* ------------------ loop principal ------------------ */
    let last = performance.now();
    let acc = 0;
    let fpsFrames = 0;
    let fpsClock = 0;
    let fps = 0;
    let perfClock = 0;
    let qualityClock = 0;
    let lowSamples = 0;
    let lastRenderMs = 0;

    function frame(now) {
      requestAnimationFrame(frame);
      const raw = (now - last) / 1000;
      last = now;
      acc += Math.min(raw, 0.25);

      const cap = Number(settings.get('graphics.fpsCap', 60)) || 0;
      const minInterval = cap > 0 ? 1 / cap : 0;
      // Alimenta o detector a cada rAF (mesmo quando o frame é pulado
      // pelo limite de FPS), para medir travadas reais do navegador.
      lagDetector?.frame(raw * 1000, lastRenderMs, cap);
      lastRenderMs = 0;
      if (acc < minInterval) return;

      const dt = Math.min(acc, 0.06);
      acc = 0;

      const renderStart = performance.now();
      game.update(dt);
      renderer.render(scene, camera);
      lastRenderMs = performance.now() - renderStart;

      fpsFrames++;
      fpsClock += dt;
      if (fpsClock >= 0.5) {
        fps = Math.round(fpsFrames / fpsClock);
        fpsFrames = 0;
        fpsClock = 0;
        bugHunt.addFps(fps);
      }

      perfClock += dt;
      if (perfClock > 0.35) {
        perfClock = 0;
        const info = renderer.info.render;
        ui.setPerf({
          fps,
          calls: info.calls,
          triangles: info.triangles,
          quality: settings.get('graphics.preset', 'medio')
        });
      }

      if (settings.get('graphics.autoQuality', false) && game.started && !game.paused) {
        qualityClock += dt;
        if (qualityClock >= 5) {
          qualityClock = 0;
          const avg = bugHunt.avgFps(80);
          if (avg && avg < 27) lowSamples++;
          else lowSamples = Math.max(0, lowSamples - 1);
          if (lowSamples >= 2) {
            lowSamples = 0;
            const current = settings.get('graphics.preset', 'medio');
            const lower = nextLowerPreset(current);
            if (lower) {
              settings.applyPreset(lower);
              game.applyGraphics();
              applyShadowQuality(renderer, lights, settings.get('graphics'));
              ui.toast(`Qualidade ajustada para ${DATA.graficos.presets[lower]?.rotulo || lower} para manter o jogo fluido.`, 'info');
            }
          }
        }
      }
    }
    requestAnimationFrame(frame);

    /* ------------------ atalho global de diagnóstico ------------------ */
    window.__LBF_GAME__ = game;
    window.__LBF_UI__ = ui;
    window.__LBF_AUDIO__ = audio;
    window.__LBF_LAG__ = lagDetector;
    window.__LBF_FIX_QUALITY__ = () => {
      settings.applyPreset('minimo');
      game.applyGraphics();
      applyShadowQuality(renderer, lights, settings.get('graphics'));
      return 'qualidade mínima aplicada';
    };
  } catch (err) {
    fail(err);
  }
}

function applyShadowQuality(renderer, lights, g) {
  if (!renderer || !lights?.sun) return;
  const on = g.shadows !== 'off';
  renderer.shadowMap.enabled = on;
  renderer.shadowMap.type = g.shadows === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  lights.sun.castShadow = on;
  const size = shadowSize(g);
  if (size > 0 && lights.sun.shadow.mapSize.x !== size) {
    lights.sun.shadow.mapSize.set(size, size);
    if (lights.sun.shadow.map) {
      lights.sun.shadow.map.dispose();
      lights.sun.shadow.map = null;
    }
  }
  renderer.shadowMap.needsUpdate = true;
}

boot();
