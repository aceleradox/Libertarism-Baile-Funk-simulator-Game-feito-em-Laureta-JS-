/* ============================================================
   UI.JS
   Menu inicial, HUD, modais (loja, inventário, garagem, jobs,
   viagem, celular, conversa, áudio e opções), avisos e balões.
   Tudo em DOM, sem frameworks, para rodar leve em qualquer PC.
   ============================================================ */
import { DATA } from './data.js';
import { QUALITY_ORDER, qualityLabel } from './config.js';
import { buildRadioShare } from './audio.js';
import { clamp, formatMoney, pick } from './utils.js';
import { limparNome } from './dialogos.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const money = (v) => formatMoney(v);
const ntc = (v) => `${Math.max(0, Math.floor(Number(v) || 0))} NTC`;

const NEED_META = [
  { key: 'energia', icon: '⚡', label: 'Energia' },
  { key: 'sede', icon: '💧', label: 'Sede' },
  { key: 'fome', icon: '🍽️', label: 'Fome' },
  { key: 'higiene', icon: '🚿', label: 'Higiene' },
  { key: 'social', icon: '💬', label: 'Social' },
  { key: 'alegria', icon: '😄', label: 'Alegria' }
];

const EFFECT_LABEL = {
  sede: 'Sede', energia: 'Energia', fome: 'Fome', higiene: 'Higiene',
  social: 'Social', alegria: 'Alegria'
};

const STYLE_LABEL = { funk: 'Funk', frevo: 'Frevo', casa: 'Casa', menu: 'Menu', auto: 'Auto' };

const ITEM_ICON = {
  gin: '🍸', whisky: '🥃', vodka: '🍾', cerveja: '🍺', energetico: '⚡', suco: '🧃',
  gelo: '🧊', coquetel: '🍹', agua: '💧', comida: '🍽️', lanche: '🥪', refeicao: '🍛',
  visual: '🕶️', frevo: '☂️', utilidade: '🥤', misto: '🍹', premium: '✨'
};

function iconFor(item) {
  if (!item) return '🎁';
  return ITEM_ICON[item.subcategoria] || ITEM_ICON[item.mistura] || (item.categoria === 'comida' ? '🍽️' : '🎁');
}

function effectText(effects = {}) {
  const parts = [];
  for (const [k, v] of Object.entries(effects || {})) {
    const n = Number(v) || 0;
    if (!n) continue;
    parts.push(`${EFFECT_LABEL[k] || k} ${n > 0 ? '+' : ''}${n}`);
  }
  return parts.slice(0, 4).join(' • ') || 'Sem efeito imediato';
}

function timeLabel(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch (_) { return ''; }
}

function styleTag(style) {
  return `<span class="tag tag-${esc(style || 'funk')}">${esc(STYLE_LABEL[style] || style || 'Funk')}</span>`;
}

function barColor(value) {
  if (value <= 22) return 'danger';
  if (value <= 45) return 'warn';
  return 'ok';
}

export class UI {
  constructor({ game, audio, settings, assets, bugHunt = null, lagDetector = null } = {}) {
    this.game = game;
    this.audio = audio;
    this.settings = settings;
    this.assets = assets;
    this.bugHunt = bugHunt;
    this.lagDetector = lagDetector;
    this.root = document.getElementById('ui-root');
    this.canvas = document.getElementById('game-canvas');
    this.mode = 'boot';
    this.modalId = null;
    this.modalData = {};
    this.bubbles = new Map();
    this.toasts = [];
    this.prompt = { label: '', key: '' };
    this.saveList = [];
    this.shopTab = 'bebida';
    this.shopMode = 'store';
    this.invFilter = 'todas';
    this.invFridge = false;
    this.settingsTab = 'graphics';
    this.audioTab = 'library';
    this.importStyle = 'auto';
    this.radioDraft = '';
    this.shareCode = '';
    this.phoneContactId = '';
    this.checkResults = null;
    this.perfVisible = false;
    this.hudRefs = {};
    this._lastHud = 0;
    this._build();
    this._bind();
    this.audio?.onChange?.(() => {
      if (this.modalId === 'audio') this.renderAudio();
      this.updateHud(this.game, true);
    });
  }

  /* ============================== SHELL ============================== */
  _build() {
    if (!this.root) throw new Error('UI: #ui-root não encontrado.');
    this.root.innerHTML = `
      <div id="boot" class="boot">
        <img class="boot-logo" src="src/designer/logo.svg" alt="">
        <div class="boot-title">LIBERTARISM</div>
        <div class="boot-sub">BAILE FUNK SIMULATOR</div>
        <div class="boot-bar"><i id="boot-bar"></i></div>
        <div id="boot-label" class="boot-label">Carregando o baile...</div>
        <div class="boot-note">Melhor no Chrome, Edge ou Firefox • use fones</div>
      </div>

      <div id="start-screen" class="screen start hidden">
        <div class="start-glow a"></div>
        <div class="start-glow b"></div>
        <div class="start-wrap">
          <div class="start-main">
            <div class="start-brand">
              <img src="src/designer/logo.svg" alt="" class="start-logo">
              <div>
                <div class="brand-kicker">SIMULADOR DE BAILE FUNK E FREVO</div>
                <h1>LIBERTARISM<span>BAILE FUNK</span></h1>
                <p class="brand-sub">Quatro cidades. Seis pistas. Um carro de som. Sua história começa na Vila Aurora.</p>
              </div>
            </div>
            <nav class="start-menu">
              <button class="menu-btn primary" data-action="newgame">
                <span class="menu-ic">▶</span>
                <span class="menu-txt"><strong>Novo Jogo</strong><small>começar do zero</small></span>
                <span class="menu-arrow">→</span>
              </button>
              <button class="menu-btn" data-action="load">
                <span class="menu-ic">💾</span>
                <span class="menu-txt"><strong>Carregar</strong><small id="start-last-save">nenhum save ainda</small></span>
                <span class="menu-arrow">→</span>
              </button>
              <button class="menu-btn" data-action="settings">
                <span class="menu-ic">⚙️</span>
                <span class="menu-txt"><strong>Opções</strong><small>áudio, gráficos e controles</small></span>
                <span class="menu-arrow">→</span>
              </button>
              <button class="menu-btn ghost" data-action="credits">
                <span class="menu-ic">✦</span>
                <span class="menu-txt"><strong>Créditos</strong><small>feito com Three.js e SVG</small></span>
                <span class="menu-arrow">→</span>
              </button>
            </nav>
            <div class="start-foot">
              <span>v1.0 • engine Laureta JS</span>
              <span>NTC é moeda fictícia: não é cripto e não vale dinheiro real.</span>
            </div>
          </div>
          <aside class="start-side">
            <section class="start-card">
              <h3>Como jogar</h3>
              <ul>
                <li><b>Explore</b> a cidade e entre nos bailes.</li>
                <li><b>Converse</b> com as pessoas e faça amizade.</li>
                <li><b>Convide</b> a galera para a revoada na sua casa.</li>
                <li><b>Compre</b> gins, energéticos, gelo e crie drinks.</li>
                <li><b>Invista</b> no carro de som e no seu estilo.</li>
                <li><b>Trabalhe</b> na distribuidora, em entregas ou como influencer.</li>
              </ul>
            </section>
            <section class="start-card small">
              <h3>Controles</h3>
              <div class="keys">
                <span><kbd>WASD</kbd> mover</span>
                <span><kbd>Shift</kbd> correr</span>
                <span><kbd>Mouse</kbd> olhar</span>
                <span><kbd>E</kbd> interagir</span>
                <span><kbd>V</kbd> 1ª/3ª pessoa</span>
                <span><kbd>K</kbd> voltar câmera</span>
                <span><kbd>Tab</kbd> celular</span>
                <span><kbd>I</kbd> inventário</span>
                <span><kbd>J</kbd> trabalhos</span>
                <span><kbd>M</kbd> mapa</span>
                <span><kbd>O</kbd> áudio</span>
                <span><kbd>G</kbd> som do carro</span>
                <span><kbd>Esc</kbd> pausa</span>
              </div>
            </section>
            <section class="start-card tiny">
              <h3>Dica da casa</h3>
              <p>O celular começa com uma mensagem da sua ex: <b>“up up up”</b>. Responde e vê no que dá.</p>
            </section>
          </aside>
        </div>
      </div>

      <div id="hud" class="hud hidden">
        <div class="hud-top">
          <div class="hud-chip loc">
            <span id="hud-city" class="chip-top">Vila Aurora</span>
            <strong id="hud-location">Praça da Vila</strong>
          </div>
          <div class="hud-chip clock">
            <span id="hud-day" class="chip-top">Dia 1</span>
            <strong id="hud-clock">20:00</strong>
          </div>
          <div class="hud-chip wallet">
            <span id="hud-money" class="money">R$ 350</span>
            <span id="hud-ntc" class="ntc">3 NTC</span>
          </div>
          <div class="hud-chip stats">
            <span id="hud-style">Estilo 12</span>
            <span id="hud-rep">Rep 0</span>
            <span id="hud-follow">0 seg.</span>
          </div>
          <div class="hud-actions">
            <button class="hud-btn" data-action="camera" title="Voltar para câmera (esconder seta)">🎯</button>
            <button class="hud-btn" data-action="phone" title="Celular (Tab)">📱<em id="hud-unread" class="badge hidden">0</em></button>
            <button class="hud-btn" data-action="inventory" title="Inventário (I)">🎒</button>
            <button class="hud-btn" data-action="jobs" title="Trabalhos (J)">💼</button>
            <button class="hud-btn" data-action="travel" title="Mapa (M)">🗺️</button>
            <button class="hud-btn" data-action="audio" title="Central de áudio (O)">🎵</button>
            <button class="hud-btn" data-action="pause" title="Pausa (Esc)">☰</button>
          </div>
        </div>
        <div class="hud-side">
          <div class="needs-box" id="hud-needs"></div>
          <div class="mode-flags" id="hud-flags"></div>
        </div>
        <div class="hud-hint" id="hud-hint">WASD mover • Shift correr • E interagir • Tab celular • K câmera</div>
      </div>

      <div id="prompt" class="prompt hidden">
        <kbd id="prompt-key">E</kbd>
        <span id="prompt-label"></span>
      </div>

      <div id="bubble-layer" class="bubble-layer"></div>
      <div id="toast-layer" class="toast-layer"></div>

      <div id="modal-layer" class="modal-layer hidden">
        <div class="modal-backdrop" data-action="closeModal"></div>
        <div id="modal" class="modal" role="dialog" aria-modal="true"></div>
      </div>

      <div id="perf" class="perf hidden"></div>
      <div id="fade" class="fade"></div>
    `;

    this.bootEl = this.root.querySelector('#boot');
    this.bootBar = this.root.querySelector('#boot-bar');
    this.bootLabel = this.root.querySelector('#boot-label');
    this.startEl = this.root.querySelector('#start-screen');
    this.startLastSave = this.root.querySelector('#start-last-save');
    this.hudEl = this.root.querySelector('#hud');
    this.promptEl = this.root.querySelector('#prompt');
    this.promptKey = this.root.querySelector('#prompt-key');
    this.promptLabel = this.root.querySelector('#prompt-label');
    this.bubbleLayer = this.root.querySelector('#bubble-layer');
    this.toastLayer = this.root.querySelector('#toast-layer');
    this.modalLayer = this.root.querySelector('#modal-layer');
    this.modalEl = this.root.querySelector('#modal');
    this.perfEl = this.root.querySelector('#perf');
    this.fadeEl = this.root.querySelector('#fade');

    this.hudRefs = {
      city: this.root.querySelector('#hud-city'),
      location: this.root.querySelector('#hud-location'),
      day: this.root.querySelector('#hud-day'),
      clock: this.root.querySelector('#hud-clock'),
      money: this.root.querySelector('#hud-money'),
      ntc: this.root.querySelector('#hud-ntc'),
      style: this.root.querySelector('#hud-style'),
      rep: this.root.querySelector('#hud-rep'),
      follow: this.root.querySelector('#hud-follow'),
      unread: this.root.querySelector('#hud-unread'),
      flags: this.root.querySelector('#hud-flags'),
      hint: this.root.querySelector('#hud-hint')
    };
    this._buildNeeds();
  }

  _buildNeeds() {
    const box = this.root.querySelector('#hud-needs');
    box.innerHTML = NEED_META.map((n) => `
      <div class="need" data-need="${n.key}">
        <span class="need-ic">${n.icon}</span>
        <div class="need-body">
          <div class="need-line"><span>${n.label}</span><b data-need-val="${n.key}">0</b></div>
          <div class="need-bar"><i data-need-bar="${n.key}"></i></div>
        </div>
      </div>
    `).join('');
    this.needBars = {};
    this.needVals = {};
    for (const n of NEED_META) {
      this.needBars[n.key] = box.querySelector(`[data-need-bar="${n.key}"]`);
      this.needVals[n.key] = box.querySelector(`[data-need-val="${n.key}"]`);
    }
  }

  /* ============================== EVENTS ============================== */
  _bind() {
    this.root.addEventListener('click', (event) => {
      const el = event.target.closest('[data-action]');
      if (!el) return;
      event.preventDefault();
      this._handleAction(el.dataset.action, el.dataset, el, event);
    });

    this.root.addEventListener('input', (event) => {
      const el = event.target;
      if (el.dataset.setting) {
        const value = el.type === 'range' ? Number(el.value) : (el.type === 'checkbox' ? el.checked : el.value);
        this.settings.set(el.dataset.setting, value);
        const out = this.modalEl.querySelector(`[data-out="${el.dataset.setting}"]`);
        if (out) out.textContent = this._formatSetting(el.dataset.setting, value);
        this._applySetting(el.dataset.setting);
      }
      if (el.id === 'radio-input') this.radioDraft = el.value;
      if (el.id === 'import-style') this.importStyle = el.value;
    });

    this.root.addEventListener('change', (event) => {
      const el = event.target;
      if (el.dataset.setting) {
        const value = el.type === 'checkbox' ? el.checked : (el.type === 'range' ? Number(el.value) : el.value);
        this.settings.set(el.dataset.setting, value);
        this._applySetting(el.dataset.setting);
      }
      if (el.dataset.audioFile) this._importFiles(el.files, '');
      if (el.dataset.audioFolder) this._importFiles(el.files, '');
      if (el.dataset.trackStyle) {
        this.audio.setStyle(el.dataset.trackStyle, el.value);
        this.renderAudio();
      }
    });

    this.root.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        const el = event.target;
        if (el.id === 'phone-input') { event.preventDefault(); this._sendMessage(); }
        else if (el.id === 'newgame-name') { event.preventDefault(); this._startNewGame(); }
        else if (el.id === 'ntc-amount') { event.preventDefault(); this._convertNtc(); }
        else if (el.id === 'radio-input') { event.preventDefault(); this._addRadio(); }
        else if (el.id === 'mix-name') { event.preventDefault(); }
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'F3') {
        event.preventDefault();
        this.togglePerf();
      }
      if (event.key === 'Escape' && this.modalId && this.modalId !== 'pause') {
        event.preventDefault();
        this.closeModal();
      }
    }, true);

    this.modalLayer.addEventListener('dragover', (event) => {
      if (this.modalId !== 'audio') return;
      event.preventDefault();
      this.modalLayer.classList.add('dragging');
    });
    this.modalLayer.addEventListener('dragleave', () => this.modalLayer.classList.remove('dragging'));
    this.modalLayer.addEventListener('drop', (event) => {
      if (this.modalId !== 'audio') return;
      event.preventDefault();
      this.modalLayer.classList.remove('dragging');
      const files = [...(event.dataTransfer?.files || [])].filter((f) => /audio|\.mp3|\.ogg|\.wav|\.m4a|\.aac|\.flac|\.opus/i.test(`${f.type} ${f.name}`));
      if (files.length) this._importFiles(files, 'arrastado');
      else this.toast('Solte arquivos de áudio (mp3, ogg, wav...).', 'warn');
    });

    document.addEventListener('pointerlockerror', () => {
      // O navegador pode bloquear o pointer lock; o jogo continua jogável.
    });
  }

  _handleAction(action, data, el, event) {
    const started = performance.now();
    try {
      return this._handleActionRaw(action, data, el, event);
    } finally {
      const ms = performance.now() - started;
      try { this.lagDetector?.action?.(action, ms); } catch (_) {}
    }
  }

  _handleActionRaw(action, data, el, event) {
    const g = this.game;
    switch (action) {
      /* menu inicial */
      case 'newgame': return this.openNewGame();
      case 'load': return this.openLoad();
      case 'settings': return this.openSettings();
      case 'credits': return this.openCredits();
      case 'startNew': return this._startNewGame();
      case 'loadSave': return this._loadSave(data.id);
      case 'deleteSave': return this._deleteSave(data.id);
      case 'exportSave': return g?.exportServer?.(data.id);
      case 'closeModal': return this.closeModal();
      case 'resume': return this._resume();
      case 'saveGame': return g?.saveGame?.({});
      case 'exitToMenu': return g?.exitToMenu?.();
      case 'pause': return this.openPause();

      /* HUD */
      case 'camera': return this.goCamera();
      case 'phone': return this.openPhone();
      case 'inventory': return this.openInventory();
      case 'jobs': return this.openJobs();
      case 'travel': return this.openTravel();
      case 'audio': return this.openAudio();
      case 'garage': return this.openGarage();

      /* opções */
      case 'settingsTab': this.settingsTab = data.tab; return this.renderSettings();
      case 'preset': this.settings.applyPreset(data.preset); g?.applyGraphics?.(); this.audio?.applyVolumes?.(); return this.renderSettings();
      case 'resetSettings': this.settings.reset(); g?.applyGraphics?.(); this.audio?.applyVolumes?.(); return this.renderSettings();

      /* loja */
      case 'shopTab': this.shopTab = data.tab; return this.renderShop();
      case 'buyItem': g?.buyItem?.(data.id, 1); return this.renderShop();
      case 'buyItem5': g?.buyItem?.(data.id, 5); return this.renderShop();

      /* inventário / drinks */
      case 'invFilter': this.invFilter = data.filter; return this.renderInventory();
      case 'useItem': g?.useItem?.(data.id); return this.refreshInventory();
      case 'openMixer': return this.openMixer();
      case 'makeDrink': return this._makeDrink();

      /* garagem */
      case 'buyCar': g?.buyCar?.(data.id); return this.renderGarage();
      case 'selectCar': g?.selectCar?.(data.id); return this.renderGarage();
      case 'buyUpgrade': g?.buyUpgrade?.(data.id); return this.renderGarage();

      /* trabalhos */
      case 'jobDistributor': g?.doDistributorShift?.(); return this._refreshJobsViews();
      case 'jobDelivery': g?.startDelivery?.(); return this._refreshJobsViews();
      case 'jobDeliver': g?.deliverJob?.(); return this._refreshJobsViews();
      case 'jobInfluencer': g?.doInfluencer?.(); return this._refreshJobsViews();
      case 'jobAdega': g?.doAdegaShift?.(); return this._refreshJobsViews();
      case 'jobMontagem': g?.doMontagemSom?.(); return this._refreshJobsViews();
      case 'convertNtc': return this._convertNtc();

      /* abas */
      case 'travelTab': this.travelTab = data.tab; return this.renderTravel();
      case 'phoneTab': this.phoneTab = data.tab; return this.renderPhone();

      /* viagem */
      case 'travelTo': g?.travelTo?.(data.city); return;
      case 'goVenue': return this._goVenue(data.city, data.venue);
      case 'goHome': return this._goHome();
      case 'openPhoneJobs': this.phoneTab = 'trabalhos'; return this.openPhone();
      case 'openTravelJobs': this.travelTab = 'trabalhos'; return this.openTravel();

      /* celular */
      case 'phoneContact': this.phoneContactId = data.id; g?.markRead?.(data.id); return this.renderPhone();
      case 'sendMessage': return this._sendMessage();
      case 'callContact': return this._callContact(data.id);

      /* conversa */
      case 'convAction': return this._conversationAction(data.act);
      case 'convLeave': return this.closeModal();

      /* áudio */
      case 'audioTab': this.audioTab = data.tab; return this.renderAudio();
      case 'audioToggle': this.audio?.toggle?.(); return this.renderAudio();
      case 'audioNext': this.audio?.next?.(); return this.renderAudio();
      case 'audioPrev': this.audio?.previous?.(); return this.renderAudio();
      case 'audioShuffle': this.audio?.setShuffle?.(!this.audio?.library?.shuffle); return this.renderAudio();
      case 'audioRepeat': {
        const order = ['all', 'one', 'none'];
        const cur = this.audio?.library?.repeat || 'all';
        this.audio?.setRepeat?.(order[(order.indexOf(cur) + 1) % order.length]);
        return this.renderAudio();
      }
      case 'playTrack': this.audio?.playTrack?.(this.audio.allTracks().find((t) => t.id === data.id), { force: true }); return this.renderAudio();
      case 'preferTrack': this.audio?.setPreferred?.(data.id); return this.renderAudio();
      case 'removeTrack': this.audio?.removeSource?.(data.id); this.toast('Faixa removida da biblioteca.', 'info'); return this.renderAudio();
      case 'addRadio': return this._addRadio();
      case 'playRadio': return this._playRadio(data.id);
      case 'removeRadio': this.audio?.removeSource?.(data.id); this.toast('Rádio removida.', 'info'); return this.renderAudio();
      case 'shareRadio': return this._shareRadio(data.id);
      case 'copyShare': return this._copyShare();
      case 'discoverAudio': return this._discoverAudio();
      case 'pickFiles': this.root.querySelector('#audio-file-input')?.click(); return;
      case 'pickFolder': this.root.querySelector('#audio-folder-input')?.click(); return;

      /* pausa / debug */
      case 'diagnostics': return this.openDiagnostics();
      case 'runChecks': return this._runChecks();
      case 'autoFix': return this._autoFix();
      case 'clearErrors': this.bugHunt?.clear?.(); this.checkResults = null; return this.renderDiagnostics();
      case 'closePerf': this.perfVisible = false; this.perfEl.classList.add('hidden'); return;

      default:
        return;
    }
  }

  _applySetting(path) {
    if (path.startsWith('graphics')) this.game?.applyGraphics?.();
    if (path.startsWith('audio')) this.audio?.applyVolumes?.();
    this.updateHud(this.game, true);
  }

  _formatSetting(path, value) {
    if (typeof value === 'boolean') return value ? 'ligado' : 'desligado';
    if (path.includes('Scale') || path.includes('particles')) return `${Math.round(Number(value) * 100)}%`;
    if (path.includes('Distance')) return `${Math.round(value)} m`;
    if (path.includes('fov')) return `${Math.round(value)}°`;
    if (path.includes('sensitivity')) return `${Number(value).toFixed(2)}x`;
    if (path.includes('anisotropy')) return `${Math.round(value)}x`;
    if (path.startsWith('audio')) return `${Math.round(Number(value) * 100)}%`;
    return String(value);
  }

  /* ============================== BOOT / START ============================== */
  setLoading(label, progress) {
    if (this.bootLabel && label) this.bootLabel.textContent = label;
    if (this.bootBar) this.bootBar.style.width = `${Math.round(clamp(progress, 0, 1) * 100)}%`;
  }

  hideLoading() {
    if (!this.bootEl) return;
    this.bootBar.style.width = '100%';
    this.bootLabel.textContent = 'Pronto. Bora pro baile.';
    setTimeout(() => this.bootEl.classList.add('done'), 260);
    setTimeout(() => this.bootEl.classList.add('hidden'), 800);
  }

  showBootError(message) {
    if (!this.bootEl) return;
    this.bootEl.classList.remove('hidden', 'done');
    this.bootLabel.innerHTML = `<b>Algo deu errado.</b><br>${esc(message)}<br><small>Tente recarregar. Se persistir, abra o console (F12).</small>`;
    this.bootBar.style.background = '#ff5d5d';
  }

  async showStart() {
    this.mode = 'start';
    this.exitLock();
    this._hideModal({ silent: true, resume: false });
    this.hudEl.classList.add('hidden');
    this.startEl.classList.remove('hidden');
    this.game?.setPaused?.(true);
    this.refreshSaveList();
    try { this.audio?.playContext?.('menu', { style: 'menu' }); } catch (_) {}
  }

  hideStart() {
    this.startEl.classList.add('hidden');
  }

  showHUD(visible = true) {
    this.hideStart();
    this.hudEl.classList.toggle('hidden', !visible);
    if (visible) {
      this.mode = 'playing';
      this.game?.setPaused?.(false);
      this.updateHud(this.game, true);
    }
  }

  async refreshSaveList() {
    try {
      this.saveList = (await this.game?.listServers?.()) || [];
    } catch (_) { this.saveList = []; }
    const last = this.saveList[0];
    if (this.startLastSave) {
      this.startLastSave.textContent = last
        ? `${last.nome || last.jogador || 'Save'} • Dia ${last.dia || 1}`
        : 'nenhum save ainda';
    }
    if (this.modalId === 'load') this.renderLoad();
  }

  async openNewGame() {
    this._showModal('newgame');
    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">Novo jogo</span><h2>Quem vai dominar a pista?</h2></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="modal-body">
        <label class="field">
          <span>Seu nome</span>
          <input id="newgame-name" maxlength="24" value="${esc(DATA.jogador?.nomePadrao || 'MC Novato')}" autocomplete="off">
        </label>
        <div class="info-grid">
          <div class="info-pill"><b>${money(DATA.jogo.inicio.dinheiro)}</b><span>dinheiro inicial</span></div>
          <div class="info-pill"><b>${ntc(DATA.jogo.inicio.ntc || 0)}</b><span>notoriedade</span></div>
          <div class="info-pill"><b>Foguetinho</b><span>seu primeiro carro</span></div>
        </div>
        <p class="muted">Você acorda na Vila Aurora com o celular apitando. A noite é sua: baile, frevo, resenha e muito som. NTC é uma moeda fictícia de jogo, sem valor real.</p>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" data-action="closeModal">Voltar</button>
        <button class="btn primary" data-action="startNew">Começar a noite</button>
      </div>
    `;
    setTimeout(() => this.modalEl.querySelector('#newgame-name')?.focus(), 60);
  }

  async _startNewGame() {
    const input = this.modalEl.querySelector('#newgame-name');
    const name = (input?.value || '').trim().slice(0, 24) || DATA.jogador?.nomePadrao || 'MC Novato';
    this.closeModal({ silent: true, resume: false });
    this.hideStart();
    try {
      this.audio?.unlock?.();
      await this.game?.newGame?.({ name });
      this.mode = 'playing';
      this.audio?.unlock?.();
      this.updateHud(this.game, true);
      this.toast('Novo jogo criado. Bem-vindo à Vila Aurora!', 'success');
      this.requestLock();
    } catch (e) {
      this.showBootError(e.message || String(e));
    }
  }

  async openLoad() {
    this._showModal('load');
    this.modalEl.innerHTML = `<div class="modal-loading"><div class="spinner"></div><p>Lendo saves...</p></div>`;
    await this.refreshSaveList();
    this.renderLoad();
  }

  renderLoad() {
    if (this.modalId !== 'load') return;
    const entries = this.saveList || [];
    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">Servidores locais</span><h2>Carregar jogo</h2></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="modal-body">
        ${entries.length ? `<div class="save-list">${entries.map((m) => `
          <article class="save-card">
            <div class="save-main">
              <strong>${esc(m.nome || m.jogador || 'Save')}</strong>
              <span>${esc(m.cidade || 'Vila Aurora')} • Dia ${m.dia || 1} • ${esc(m.local || '')}</span>
              <small>${money(m.dinheiro || 0)} • ${ntc(m.ntc || 0)} • Estilo ${Math.round(m.estilo || 0)} • ${m.origem || 'local'}</small>
            </div>
            <div class="save-actions">
              <button class="btn small primary" data-action="loadSave" data-id="${esc(m.id)}">Carregar</button>
              <button class="btn small ghost" data-action="exportSave" data-id="${esc(m.id)}" title="Exportar JSON">⬇</button>
              <button class="btn small danger" data-action="deleteSave" data-id="${esc(m.id)}" title="Excluir">🗑</button>
            </div>
          </article>
        `).join('')}</div>` : `
          <div class="empty-state">
            <div class="empty-ic">💾</div>
            <h3>Nenhum save ainda</h3>
            <p>Comece um novo jogo. O progresso é salvo no navegador e, no servidor local, também na pasta <code>servers/</code>.</p>
          </div>
        `}
      </div>
      <div class="modal-foot">
        <button class="btn ghost" data-action="closeModal">Voltar</button>
        <button class="btn primary" data-action="newgame">Novo jogo</button>
      </div>
    `;
  }

  async _loadSave(id) {
    if (!id) return;
    this.closeModal({ silent: true, resume: false });
    try {
      const ok = await this.game?.loadServer?.(id);
      if (ok) {
        this.hideStart();
        this.mode = 'playing';
        this.audio?.unlock?.();
        this.updateHud(this.game, true);
        this.requestLock();
      }
    } catch (e) {
      this.toast(`Não foi possível carregar: ${e.message || e}`, 'error');
    }
  }

  async _deleteSave(id) {
    if (!id) return;
    if (!window.confirm('Excluir este save? Essa ação não tem volta.')) return;
    await this.game?.deleteServer?.(id);
    this.toast('Save excluído.', 'info');
    await this.refreshSaveList();
  }

  /* ============================== MODAL HELPERS ============================== */
  _showModal(id, className = '') {
    this.modalId = id;
    this.modalLayer.classList.remove('hidden');
    this.modalEl.className = `modal ${className}`.trim();
    this.modalEl.innerHTML = '';
    this.exitLock();
    this.game?.setPaused?.(true);
  }

  _hideModal({ silent = false, resume = true } = {}) {
    if (!this.modalId) {
      this.modalLayer.classList.add('hidden');
      return;
    }
    const id = this.modalId;
    if (id === 'conversation') this.game?.closeConversation?.();
    this.modalId = null;
    this.modalData = {};
    this.modalEl.innerHTML = '';
    this.modalLayer.classList.add('hidden');
    if (resume && this.mode === 'playing') {
      this.game?.setPaused?.(false);
      if (!silent) this.requestLock();
    }
    if (!silent) this.audio?.sfx?.('ui_close');
  }

  closeModal(opts = {}) {
    this._hideModal(opts);
  }

  closeAll() {
    this._hideModal({ silent: true, resume: true });
  }

  isBlocking() {
    return this.modalId !== null || this.mode !== 'playing';
  }

  _resume() {
    this._hideModal({ silent: false, resume: true });
    this.updateHud(this.game, true);
  }

  exitLock() {
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (_) {}
  }

  goCamera() {
    if (!this.game?.started) return;
    this.closeAll();
    this.mode = 'playing';
    this.showHUD(true);
    this.game?.setPaused?.(false);
    this.requestLock();
    this.toast('Câmera ativa. Use o mouse para olhar.', 'good', 1400);
  }

  requestLock() {
    if (this.mode !== 'playing' || this.modalId) return;
    const canvas = this.canvas || document.querySelector('canvas');
    if (!canvas || document.pointerLockElement) return;
    try {
      const p = canvas.requestPointerLock?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }

  /* ============================== HUD ============================== */
  updateHud(game = this.game, force = false) {
    if (!game || !this.hudEl || this.hudEl.classList.contains('hidden')) return;
    const now = performance.now();
    if (!force && now - this._lastHud < 120) return;
    this._lastHud = now;
    const s = game.state;
    if (!s) return;
    const r = this.hudRefs;
    r.city.textContent = game.currentCity?.nome || 'Vila Aurora';
    r.location.textContent = game.locationLabel?.() || '—';
    r.day.textContent = `Dia ${s.day || 1}`;
    r.clock.textContent = game.clockLabel?.() || '--:--';
    r.money.textContent = money(s.money || 0);
    r.ntc.textContent = ntc(s.ntc || 0);
    r.style.textContent = `Estilo ${Math.round((game.computeStyle?.() || 0) * 10) / 10}`;
    r.rep.textContent = `Rep ${Math.round(s.reputation || 0)}`;
    r.follow.textContent = `${Math.round(s.followers || 0)} seg.`;

    const unread = game.unreadCount?.() || 0;
    r.unread.textContent = unread > 99 ? '99+' : String(unread);
    r.unread.classList.toggle('hidden', unread <= 0);

    for (const n of NEED_META) {
      const value = clamp(Number(s.needs?.[n.key]) || 0, 0, 100);
      const bar = this.needBars[n.key];
      const val = this.needVals[n.key];
      if (bar) {
        bar.style.width = `${value}%`;
        bar.dataset.level = barColor(value);
      }
      if (val) val.textContent = String(Math.round(value));
    }

    const flags = [];
    if (game.isDriving) flags.push('<span class="flag drive">🚗 Dirigindo</span>');
    if (s.party?.active) flags.push(`<span class="flag party">🎉 Revoada ${s.party.guests?.length || 0}</span>`);
    if (s.homeMusic) flags.push('<span class="flag music">🔊 Som da casa</span>');
    if (s.carMusic && !s.party?.active) flags.push('<span class="flag music">🚗 Som do carro</span>');
    if (s.jobs?.delivery) flags.push('<span class="flag delivery">📦 Entrega ativa</span>');
    if (game.venueIsOpen && game.currentVenue) flags.push('<span class="flag venue">🎶 Baile rolando</span>');
    if ((s.flags?.bebado || 0) > 55) flags.push('<span class="flag drunk">🥴 Alto astral</span>');
    if (s.needs?.energia <= 18) flags.push('<span class="flag tired">😴 Cansado</span>');
    r.flags.innerHTML = flags.join('');

    const loc = game.loc;
    let hint = 'WASD mover • Shift correr • E interagir • Tab celular • M mapa • K câmera';
    if (game.isDriving) hint = 'WASD dirigir • Shift acelerar • Space frear • G som • F buzina • E descer';
    else if (loc?.kind === 'venue') hint = 'E interagir • converse, dance, peça drink • Tab celular • Esc pausa';
    else if (loc?.kind === 'home') hint = 'Cama, chuveiro, geladeira e quintal • E interagir • Tab celular';
    r.hint.textContent = hint;
  }

  setPrompt(label, key = 'E') {
    if (!label) {
      this.promptEl.classList.add('hidden');
      return;
    }
    this.promptLabel.textContent = label;
    this.promptKey.textContent = key || 'E';
    this.promptEl.classList.remove('hidden');
  }

  refreshAll() {
    this.updateHud(this.game, true);
    const id = this.modalId;
    if (!id) return;
    if (id === 'shop') this.renderShop();
    else if (id === 'inventory') this.renderInventory();
    else if (id === 'garage') this.renderGarage();
    else if (id === 'jobs') this.renderJobs();
    else if (id === 'travel') this.renderTravel();
    else if (id === 'phone') this.renderPhone();
    else if (id === 'conversation') this.renderConversation();
    else if (id === 'audio') this.renderAudio();
    else if (id === 'settings') this.renderSettings();
    else if (id === 'load') this.renderLoad();
    else if (id === 'diagnostics') this.renderDiagnostics();
    else if (id === 'pause') this.renderPause();
  }

  setPerf(info = {}) {
    if (!this.perfEl) return;
    this.perfEl.classList.toggle('hidden', !this.perfVisible);
    if (!this.perfVisible) return;
    this.perfEl.innerHTML = `
      <b>${Math.round(info.fps || 0)} FPS</b>
      <span>${Math.round(info.calls || 0)} draws</span>
      <span>${Math.round((info.triangles || 0) / 1000)}k tris</span>
      <span>${esc(info.quality || '—')}</span>
      <button class="icon-btn tiny" data-action="closePerf">✕</button>
    `;
  }

  togglePerf() {
    this.perfVisible = !this.perfVisible;
    this.perfEl.classList.toggle('hidden', !this.perfVisible);
    if (this.perfVisible) this.setPerf({ fps: 0, calls: 0, triangles: 0, quality: qualityLabel(this.settings.get('graphics')) });
  }

  /* ============================== TOASTS / BUBBLES ============================== */
  toast(text, type = 'info') {
    if (!text || !this.toastLayer) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type || 'info'}`;
    const icons = { success: '✓', error: '✕', warn: '!', warning: '!', info: '✦', message: '💬' };
    el.innerHTML = `<span class="toast-ic">${icons[type] || '✦'}</span><span>${esc(text)}</span>`;
    this.toastLayer.appendChild(el);
    this.toasts.push(el);
    while (this.toasts.length > 5) this.toasts.shift()?.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 4200);
  }

  showBubble(npc, existingId, text, ms = 3600) {
    let id = existingId;
    let bubble = id ? this.bubbles.get(id) : null;
    if (!bubble) {
      if (!id) id = `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const el = document.createElement('div');
      el.className = 'npc-bubble';
      this.bubbleLayer.appendChild(el);
      bubble = { el, timer: null, npc };
      this.bubbles.set(id, bubble);
    }
    bubble.el.textContent = text;
    bubble.el.classList.remove('hidden');
    clearTimeout(bubble.timer);
    bubble.timer = setTimeout(() => this.removeBubble(id), ms);
    return id;
  }

  positionBubble(id, x, y, visible = true) {
    const bubble = this.bubbles.get(id);
    if (!bubble) return;
    bubble.el.style.left = `${Math.round(x)}px`;
    bubble.el.style.top = `${Math.round(y)}px`;
    bubble.el.classList.toggle('hidden', !visible);
  }

  removeBubble(id) {
    const bubble = this.bubbles.get(id);
    if (!bubble) return;
    clearTimeout(bubble.timer);
    bubble.el.remove();
    this.bubbles.delete(id);
  }

  updateBubbles() { /* NPCManager posiciona os balões a cada frame. */ }

  clearBubbles() {
    for (const id of [...this.bubbles.keys()]) this.removeBubble(id);
  }

  /* ============================== SETTINGS ============================== */
  openSettings() {
    this._showModal('settings', 'wide');
    this.renderSettings();
  }

  renderSettings() {
    if (this.modalId !== 'settings') return;
    const s = this.settings.snapshot();
    const g = s.graphics;
    const a = s.audio;
    const c = s.controls;
    const tabs = [
      ['graphics', 'Gráficos', '🖥️'],
      ['audio', 'Áudio', '🔊'],
      ['controls', 'Controles', '🖱️']
    ];
    const presets = QUALITY_ORDER.map((name) => {
      const p = DATA.graficos.presets[name];
      return `<button class="preset ${g.preset === name ? 'active' : ''}" data-action="preset" data-preset="${name}">
        <strong>${esc(p?.rotulo || name)}</strong>
        <small>${name === 'minimo' ? 'dual-core / 2 GB / vídeo antigo' : name === 'batata' ? 'para PCs muito fracos' : name === 'ultra' ? 'máximo visual' : name === 'baixo' ? 'leveza' : name === 'alto' ? 'bonito e fluido' : 'equilibrado'}</small>
      </button>`;
    }).join('');

    let body = '';
    if (this.settingsTab === 'graphics') {
      body = `
        <div class="preset-grid">${presets}</div>
        <div class="setting-group">
          <h3>Desempenho</h3>
          ${this._range('renderScale', 'Escala de renderização', g.renderScale, 0.4, 1.35, 0.05, 'Menor deixa mais leve.')}
          ${this._range('pixelRatioCap', 'Limite de pixel ratio', g.pixelRatioCap, 0.5, 2.5, 0.05, 'Reduz em telas de alta densidade.')}
          ${this._range('drawDistance', 'Distância de visão', g.drawDistance, 40, 260, 5, 'Mais longe = mais bonito e mais pesado.')}
          ${this._range('fov', 'Campo de visão', g.fov, 62, 100, 1, '')}
          ${this._range('fpsCap', 'Limite de FPS', g.fpsCap, 0, 120, 15, '0 = sem limite. 15 FPS é o modo sobrevivência.')}
        </div>
        <div class="setting-group">
          <h3>Qualidade</h3>
          ${this._range('maxNpcs', 'Máximo de pessoas', g.maxNpcs, 2, 32, 1, 'NPCs simultâneos nos bailes. 2 é o mínimo.')}
          ${this._range('particles', 'Partículas', g.particles, 0, 1, 0.05, '0 = desligadas.')}
          ${this._range('anisotropy', 'Nitidez de texturas', g.anisotropy, 1, 8, 1, '')}
          ${this._select('shadows', 'Sombras', g.shadows, [['off', 'Desligadas'], ['low', 'Baixas'], ['medium', 'Médias'], ['high', 'Altas']])}
          ${this._check('neonLights', 'Luzes neon', g.neonLights, 'Luzes coloridas dos bailes.')}
          ${this._check('autoQuality', 'Ajuste automático', g.autoQuality, 'Baixa a qualidade se o FPS cair.')}
        </div>
      `;
    } else if (this.settingsTab === 'audio') {
      body = `
        <div class="setting-group">
          <h3>Volumes</h3>
          ${this._range('master', 'Master', a.master, 0, 1, 0.01, 'Volume geral do jogo.')}
          ${this._range('music', 'Música', a.music, 0, 1, 0.01, 'Batidas geradas e MP3 importados.')}
          ${this._range('sfx', 'Efeitos', a.sfx, 0, 1, 0.01, 'Passos, portas, drinks e avisos.')}
          ${this._range('ui', 'Interface', a.ui, 0, 1, 0.01, 'Cliques e menus.')}
          ${this._range('ambient', 'Ambiente', a.ambient, 0, 1, 0.01, 'Multidão e rua.')}
        </div>
        <div class="setting-group">
          <h3>Música do jogo</h3>
          ${this._check('procedural', 'Batidas geradas', a.procedural, 'Funk, frevo, casa e menu sintetizados no navegador.')}
          <p class="muted">Os MP3 que você importar ficam salvos no navegador. A pasta <code>audio/</code> do projeto também é lida quando o jogo roda com servidor.</p>
          <button class="btn small" data-action="audio">Abrir central de áudio</button>
        </div>
      `;
    } else {
      body = `
        <div class="setting-group">
          <h3>Mouse</h3>
          ${this._range('sensitivity', 'Sensibilidade', c.sensitivity, 0.15, 4, 0.05, '')}
          ${this._check('invertY', 'Inverter eixo Y', c.invertY, 'Inverte o olhar vertical.')}
        </div>
        <div class="setting-group">
          <h3>Teclas</h3>
          <div class="keys big">
            <span><kbd>WASD</kbd> mover / dirigir</span>
            <span><kbd>Shift</kbd> correr / acelerar</span>
            <span><kbd>E</kbd> interagir</span>
            <span><kbd>V</kbd> primeira/terceira pessoa</span>
            <span><kbd>K</kbd> voltar para a câmera</span>
            <span><kbd>Tab</kbd> celular</span>
            <span><kbd>I</kbd> inventário</span>
            <span><kbd>J</kbd> trabalhos</span>
            <span><kbd>M</kbd> mapa / viagem</span>
            <span><kbd>O</kbd> central de áudio</span>
            <span><kbd>G</kbd> som do carro</span>
            <span><kbd>F</kbd> buzina</span>
            <span><kbd>Esc</kbd> pausa</span>
          </div>
        </div>
      `;
    }

    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">Opções</span><h2>Do PC fraquinho ao setup top</h2></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="tabs">
        ${tabs.map(([id, label, ic]) => `<button class="tab ${this.settingsTab === id ? 'active' : ''}" data-action="settingsTab" data-tab="${id}"><span>${ic}</span>${label}</button>`).join('')}
      </div>
      <div class="modal-body settings-body">${body}</div>
      <div class="modal-foot">
        <button class="btn ghost" data-action="resetSettings">Restaurar padrões</button>
        <button class="btn primary" data-action="closeModal">Pronto</button>
      </div>
    `;
  }

  _range(path, label, value, min, max, step, hint = '') {
    const full = path.includes('.') ? path : `graphics.${path}`;
    const isAudio = this.settingsTab === 'audio';
    const finalPath = isAudio && !path.includes('.') ? `audio.${path}` : (path.includes('.') ? path : (path === 'sensitivity' ? `controls.${path}` : (path === 'invertY' ? `controls.${path}` : full)));
    const v = value ?? min;
    return `<label class="range-row">
      <div class="range-head"><span>${esc(label)}</span><output data-out="${finalPath}">${this._formatSetting(finalPath, v)}</output></div>
      <input type="range" data-setting="${finalPath}" min="${min}" max="${max}" step="${step}" value="${v}">
      ${hint ? `<small>${esc(hint)}</small>` : ''}
    </label>`;
  }

  _check(path, label, value, hint = '') {
    const isAudio = this.settingsTab === 'audio';
    let finalPath = path;
    if (!path.includes('.')) {
      if (isAudio) finalPath = `audio.${path}`;
      else if (path === 'invertY') finalPath = `controls.${path}`;
      else finalPath = `graphics.${path}`;
    }
    return `<label class="check-row">
      <span><strong>${esc(label)}</strong>${hint ? `<small>${esc(hint)}</small>` : ''}</span>
      <input type="checkbox" data-setting="${finalPath}" ${value ? 'checked' : ''}>
    </label>`;
  }

  _select(path, label, value, options) {
    let finalPath = path.includes('.') ? path : `graphics.${path}`;
    return `<label class="select-row">
      <span>${esc(label)}</span>
      <select data-setting="${finalPath}">
        ${options.map(([v, l]) => `<option value="${esc(v)}" ${String(value) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}
      </select>
    </label>`;
  }

  /* ============================== SHOP ============================== */
  openShop({ mode = 'store' } = {}) {
    this.shopMode = mode;
    if (mode === 'bar') this.shopTab = 'bebida';
    this._showModal('shop', 'wide');
    this.renderShop();
  }

  renderShop() {
    if (this.modalId !== 'shop') return;
    const g = this.game;
    if (!g) return;
    const cat = this.shopTab;
    const items = (g.data.itens || []).filter((item) => {
      if (this.shopMode === 'bar') return item.categoria === 'bebida';
      if (cat === 'bebida') return item.categoria === 'bebida';
      if (cat === 'comida') return item.categoria === 'comida';
      if (cat === 'estilo') return item.categoria === 'item';
      if (cat === 'premium') return item.categoria === 'premium';
      return true;
    }).sort((a, b) => (a.preco || a.precoNtc || 0) - (b.preco || b.precoNtc || 0));

    const tabs = this.shopMode === 'bar'
      ? `<div class="tabs single"><button class="tab active">🍹 Bebidas do bar</button></div>`
      : `<div class="tabs">
          ${[
            ['bebida', '🍹 Bebidas'], ['comida', '🍽️ Comida'],
            ['estilo', '🕶️ Estilo'], ['premium', '✨ NTC']
          ].map(([id, label]) => `<button class="tab ${cat === id ? 'active' : ''}" data-action="shopTab" data-tab="${id}">${label}</button>`).join('')}
        </div>`;

    const moneyNow = g.state.money;
    const ntcNow = g.state.ntc;
    const cards = items.map((item) => {
      const price = item.precoNtc ? ntc(item.precoNtc) : money(item.preco || 0);
      const canBuy = item.precoNtc ? Math.floor(ntcNow) >= item.precoNtc : moneyNow >= (item.preco || 0);
      const owned = (g.state.owned || []).includes(item.id);
      return `<article class="item-card ${canBuy ? '' : 'cant'}">
        <div class="item-ic">${iconFor(item)}</div>
        <div class="item-main">
          <div class="item-title"><h4>${esc(item.nome)}</h4>${item.estilo ? `<span class="tag">Estilo +${item.estilo}</span>` : ''}</div>
          <p>${esc(item.descricao || '')}</p>
          <small>${esc(effectText(item.efeitos))}</small>
        </div>
        <div class="item-buy">
          <span class="price ${item.precoNtc ? 'price-ntc' : ''}">${price}</span>
          ${owned ? `<span class="tag ok">no look</span>` : `<button class="btn small ${canBuy ? 'primary' : ''}" data-action="buyItem" data-id="${esc(item.id)}">Comprar</button>`}
          ${!owned && !item.precoNtc && !item.estilo ? `<button class="btn tiny ghost" data-action="buyItem5" data-id="${esc(item.id)}">+5</button>` : ''}
        </div>
      </article>`;
    }).join('');

    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">${this.shopMode === 'bar' ? 'Bar do baile' : 'Mercado da Vila'}</span><h2>${this.shopMode === 'bar' ? 'Drinks e gelo' : 'Bebidas, comida e estilo'}</h2></div>
        <div class="head-money"><span>${money(g.state.money)}</span><span class="ntc">${ntc(g.state.ntc)}</span></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      ${tabs}
      <div class="modal-body shop-body">
        <div class="shop-grid">${cards || `<div class="empty-state"><div class="empty-ic">🛒</div><h3>Nada por aqui</h3><p>Volte mais tarde.</p></div>`}</div>
      </div>
      <div class="modal-foot">
        <span class="muted">Gin, whisky, vodka, energéticos, sucos, gelo saborizado e coquetéis. Beba com moderação no jogo.</span>
        <button class="btn ghost" data-action="inventory">Ver inventário</button>
      </div>
    `;
  }

  /* ============================== INVENTORY / MIXER ============================== */
  openInventory({ fridge = false } = {}) {
    this.invFridge = !!fridge;
    this._showModal('inventory', 'wide');
    this.renderInventory();
  }

  refreshInventory() {
    if (this.modalId === 'inventory') this.renderInventory();
    this.updateHud(this.game, true);
  }

  renderInventory() {
    if (this.modalId !== 'inventory') return;
    const g = this.game;
    if (!g) return;
    const all = (g.state.inventory || []).map((entry) => ({
      entry, def: g.itemDef(entry.id)
    })).filter((x) => x.def);
    const filtered = all.filter(({ def }) => {
      if (this.invFridge && !['bebida', 'comida'].includes(def.categoria)) return false;
      if (this.invFilter === 'todas') return true;
      if (this.invFilter === 'bebida') return def.categoria === 'bebida';
      if (this.invFilter === 'comida') return def.categoria === 'comida';
      if (this.invFilter === 'estilo') return ['item', 'premium'].includes(def.categoria);
      return true;
    });

    const hasMixer = (g.state.inventory || []).some(({ id }) => {
      const d = g.itemDef(id);
      return d && (d.mistura === 'espirito' || d.mistura === 'mixer');
    });

    const cards = filtered.map(({ entry, def }) => `
      <article class="item-card compact">
        <div class="item-ic">${iconFor(def)}</div>
        <div class="item-main">
          <div class="item-title"><h4>${esc(def.nome)}</h4><span class="qty">x${entry.qty}</span></div>
          <p>${esc(def.descricao || '')}</p>
          <small>${esc(effectText(def.efeitos))}${def.teor ? ` • teor ${def.teor}` : ''}</small>
        </div>
        <div class="item-buy">
          <button class="btn small primary" data-action="useItem" data-id="${esc(def.id)}">${['item', 'premium'].includes(def.categoria) && def.estilo ? 'Equipar' : 'Usar'}</button>
        </div>
      </article>
    `).join('');

    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">${this.invFridge ? 'Geladeira da casa' : 'Sua mochila'}</span><h2>${this.invFridge ? 'O que tem pra resenha?' : 'Inventário'}</h2></div>
        <div class="head-money"><span>${money(g.state.money)}</span><span class="ntc">${ntc(g.state.ntc)}</span></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="tabs">
        ${[
          ['todas', 'Tudo'], ['bebida', '🍹 Bebidas'], ['comida', '🍽️ Comida'], ['estilo', '🕶️ Estilo']
        ].map(([id, label]) => `<button class="tab ${this.invFilter === id ? 'active' : ''}" data-action="invFilter" data-filter="${id}">${label}</button>`).join('')}
      </div>
      <div class="modal-body">
        <div class="inventory-top">
          <p class="muted">Use bebidas para recuperar sede e alegria. Misture gin, whisky ou vodka com energético, suco e gelo saborizado.</p>
          <button class="btn small ${hasMixer ? 'primary' : 'ghost'}" data-action="openMixer" ${hasMixer ? '' : 'disabled'}>🍹 Montar drink</button>
        </div>
        <div class="shop-grid">${cards || `<div class="empty-state"><div class="empty-ic">🎒</div><h3>Mochila vazia</h3><p>Compre algo no mercado ou na geladeira da casa.</p></div>`}</div>
      </div>
      <div class="modal-foot">
        <span class="muted">Beba água entre os drinks. O jogo é uma ficção; na vida real, cuide-se.</span>
        <button class="btn ghost" data-action="closeModal">Fechar</button>
      </div>
    `;
  }

  openMixer() {
    this._showModal('mixer', 'wide');
    this.renderMixer();
  }

  renderMixer() {
    if (this.modalId !== 'mixer') return;
    const g = this.game;
    if (!g) return;
    const inv = (g.state.inventory || []).map((e) => ({ e, d: g.itemDef(e.id) })).filter((x) => x.d);
    const spirits = inv.filter(({ d }) => d.mistura === 'espirito');
    const mixers = inv.filter(({ d }) => d.mistura === 'mixer');
    const ices = inv.filter(({ d }) => d.mistura === 'gelo' || d.subcategoria === 'gelo');

    const opts = (list, current) => list.map(({ e, d }) => `<option value="${esc(d.id)}" ${current === d.id ? 'selected' : ''}>${esc(d.nome)} (x${e.qty})</option>`).join('');
    const first = (list) => list[0]?.d?.id || '';

    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">Balcão da resenha</span><h2>Montar drink</h2></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="modal-body">
        ${spirits.length && mixers.length ? `
          <div class="mixer-grid">
            <div class="ring">
              <div class="mixer-visual"><div class="glass" style="--c:${esc(ices[0]?.d?.cor || '#ff8ac8')}">🍹</div></div>
              <p class="muted">Escolha a base, o mixer e o gelo. O drink fica salvo no inventário com os efeitos somados.</p>
            </div>
            <div class="mixer-form">
              <label class="field"><span>Destilado</span><select id="mix-spirit">${opts(spirits, first(spirits))}</select></label>
              <label class="field"><span>Mixer</span><select id="mix-mixer">${opts(mixers, first(mixers))}</select></label>
              <label class="field"><span>Gelo saborizado (opcional)</span><select id="mix-ice"><option value="">Sem gelo</option>${opts(ices, first(ices))}</select></label>
              <div class="mixer-preview" id="mix-preview">Gin + energético + gelo = drink da casa.</div>
            </div>
          </div>
        ` : `<div class="empty-state"><div class="empty-ic">🍸</div><h3>Faltam ingredientes</h3><p>Você precisa de pelo menos um destilado (gin, whisky, vodka) e um mixer (energético ou suco). Gelo é opcional.</p><button class="btn primary" data-action="inventory">Voltar ao inventário</button></div>`}
      </div>
      <div class="modal-foot">
        <button class="btn ghost" data-action="inventory">Voltar</button>
        <button class="btn primary" data-action="makeDrink" ${spirits.length && mixers.length ? '' : 'disabled'}>Preparar drink</button>
      </div>
    `;
  }

  _makeDrink() {
    const spirit = this.modalEl.querySelector('#mix-spirit')?.value;
    const mixer = this.modalEl.querySelector('#mix-mixer')?.value;
    const ice = this.modalEl.querySelector('#mix-ice')?.value || '';
    const ok = this.game?.mixDrink?.(spirit, mixer, ice);
    if (ok) {
      this.openInventory();
      this.renderInventory();
    } else {
      this.renderMixer();
    }
  }

  /* ============================== GARAGE ============================== */
  openGarage() {
    this._showModal('garage', 'wide');
    this.renderGarage();
  }

  renderGarage() {
    if (this.modalId !== 'garage') return;
    const g = this.game;
    if (!g) return;
    const up = g.state.upgrades || {};
    const current = g.carDef || g.currentCarDef();
    const cars = (g.data.carros || []).map((car) => {
      const owned = g.ownsCar(car.id);
      const selected = g.state.currentCarId === car.id;
      return `<article class="car-card ${selected ? 'selected' : ''}">
        <div class="car-visual" style="--c:${esc(car.cor)};--c2:${esc(car.cor2)}">
          <span class="car-body">${car.tipo === 'van' ? '🚐' : car.tipo === 'pickup' ? '🛻' : car.tipo === 'suv' ? '🚙' : '🚗'}</span>
          <span class="car-neon" style="--n:${esc(car.neon)}"></span>
        </div>
        <div class="car-main">
          <h4>${esc(car.nome)}</h4>
          <p>${esc(car.descricao || '')}</p>
          <small>Som ${car.som} • Estilo ${car.estilo} • ${car.speakers} caixas • Vel ${car.velocidade}x</small>
        </div>
        <div class="car-buy">
          <span class="price">${owned ? (selected ? '<span class="tag ok">usando</span>' : 'na garagem') : money(car.preco)}</span>
          ${owned
            ? (selected ? '' : `<button class="btn small primary" data-action="selectCar" data-id="${esc(car.id)}">Usar</button>`)
            : `<button class="btn small ${g.state.money >= car.preco ? 'primary' : ''}" data-action="buyCar" data-id="${esc(car.id)}">Comprar</button>`}
        </div>
      </article>`;
    }).join('');

    const upgrades = (g.data.upgrades || []).map((upgrade) => {
      const level = up[upgrade.id] || 0;
      const max = level >= upgrade.max;
      const price = upgrade.precos[level] || 0;
      const dots = Array.from({ length: upgrade.max }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('');
      return `<article class="upgrade-card">
        <div class="upgrade-main">
          <h4>${esc(upgrade.nome)} <span class="lvl">${level}/${upgrade.max}</span></h4>
          <p>${esc(upgrade.descricao)}</p>
          <div class="dots">${dots}</div>
        </div>
        <div class="upgrade-buy">
          ${max ? `<span class="tag ok">máximo</span>` : `<span class="price">${money(price)}</span><button class="btn small primary" data-action="buyUpgrade" data-id="${esc(upgrade.id)}">Melhorar</button>`}
        </div>
      </article>`;
    }).join('');

    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">Garagem de som</span><h2>Seu paredão</h2></div>
        <div class="head-money"><span>${money(g.state.money)}</span><span class="ntc">${ntc(g.state.ntc)}</span></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="garage-hero">
        <div class="garage-car" style="--c:${esc(current.cor || '#ff2d95')};--c2:${esc(current.cor2 || '#7b2ff7')}">
          <span>${current.tipo === 'van' ? '🚐' : '🚗'}</span>
        </div>
        <div>
          <span class="eyebrow">Carro atual</span>
          <h3>${esc(current.nome)}</h3>
          <p class="muted">Som ${current.som} • Estilo ${current.estilo} • ${current.speakers} caixas • Velocidade ${current.velocidade}x</p>
        </div>
      </div>
      <div class="modal-body">
        <div class="section-title"><h3>Carros de som</h3><span class="muted">${g.state.garage.length} na garagem</span></div>
        <div class="car-list">${cars}</div>
        <div class="section-title"><h3>Melhorias</h3><span class="muted">valem para qualquer carro</span></div>
        <div class="upgrade-list">${upgrades}</div>
      </div>
      <div class="modal-foot">
        <span class="muted">Cada carro liga o som no baile, na rua e na revoada da sua casa.</span>
        <button class="btn ghost" data-action="closeModal">Fechar</button>
      </div>
    `;
  }

  /* ============================== JOBS / NTC ============================== */
  openJobs() {
    this._showModal('jobs', 'wide');
    this.renderJobs();
  }

  refreshJobs() {
    if (this.modalId === 'jobs') this.renderJobs();
  }

  _refreshJobsViews() {
    const id = this.modalId;
    if (id === 'jobs') this.renderJobs();
    else if (id === 'travel') this.renderTravel();
    else if (id === 'phone') this.renderPhone();
    this.updateHud(this.game, true);
    return this;
  }

  _jobCardsHtml(g) {
    const cfg = g.data.jogo.economia;
    const t = cfg.trabalhos || {};
    const dist = t.distributor || {};
    const del = t.delivery || {};
    const inf = t.influencer || {};
    const jobs = g.state.jobs || {};
    const abs = (g.state.day || 1) * 1440 + (g.state.clock || 0);
    const delivery = jobs.delivery;
    const remaining = delivery ? Math.max(0, Math.round(delivery.deadline - abs)) : 0;
    return `<div class="jobs-grid">
      <article class="job-card">
        <div class="job-ic">📦</div>
        <div class="job-main">
          <h4>${esc(dist.nome || 'Turno na Distribuidora')}</h4>
          <p>${esc(dist.descricao || '')}</p>
          <small>${money(dist.pagamento?.[0] || 0)}–${money(dist.pagamento?.[1] || 0)} • ${dist.minutos || 180} min • energia -${dist.energia || 26}</small>
          <small>${jobs.lastShiftDay === g.state.day ? 'Turno de hoje já feito.' : 'Disponível hoje.'}</small>
        </div>
        <button class="btn small ${jobs.lastShiftDay === g.state.day ? 'ghost' : 'primary'}" data-action="jobDistributor" ${jobs.lastShiftDay === g.state.day ? 'disabled' : ''}>Fazer turno</button>
      </article>

      <article class="job-card">
        <div class="job-ic">🛵</div>
        <div class="job-main">
          <h4>${esc(del.nome || 'Entregas')}</h4>
          <p>${esc(del.descricao || 'Aceite uma entrega e vá até a cidade marcada no mapa.')}</p>
          <small>${money(del.pagamento?.[0] || 0)}–${money(del.pagamento?.[1] || 0)} • ${jobs.deliveriesToday || 0}/${del.entregasPorDia || 4} hoje</small>
          ${delivery ? `<small class="warn-text">Entrega ativa: ${esc(g.data.cidades.find((c) => c.id === delivery.cityId)?.nome || delivery.cityId)} • ${remaining} min</small>` : ''}
        </div>
        ${delivery
          ? `<div class="job-actions"><button class="btn small primary" data-action="jobDeliver" ${remaining > 0 ? '' : 'disabled'}>Entregar</button><button class="btn small ghost" data-action="travel">Mapa</button></div>`
          : `<button class="btn small primary" data-action="jobDelivery" ${(jobs.deliveriesToday || 0) >= (del.entregasPorDia || 4) ? 'disabled' : ''}>Aceitar entrega</button>`}
      </article>

      <article class="job-card">
        <div class="job-ic">📸</div>
        <div class="job-main">
          <h4>${esc(inf.nome || 'Trabalho de Influencer')}</h4>
          <p>${esc(inf.descricao || 'Publique um story no baile e ganhe seguidores.')}</p>
          <small>Reputação mín. ${inf.requisitoReputacao || 8} • ${money(inf.pagamento?.[0] || 0)}–${money(inf.pagamento?.[1] || 0)} • cooldown ${Math.round((inf.cooldownSeg || 180) / 60)} min</small>
          <small>Seu perfil: ${Math.round(g.state.reputation || 0)} rep • ${Math.round(g.state.followers || 0)} seguidores</small>
        </div>
        <button class="btn small primary" data-action="jobInfluencer">Publicar story</button>
      </article>

      <article class="job-card">
        <div class="job-ic">🍺</div>
        <div class="job-main">
          <h4>${esc(t.adega?.nome || 'Turno na Adega')}</h4>
          <p>${esc(t.adega?.descricao || 'Atenda balcão e organize a adega.')}</p>
          <small>${money(t.adega?.pagamento?.[0] || 0)}–${money(t.adega?.pagamento?.[1] || 0)} • ${t.adega?.minutos || 120} min • energia -${t.adega?.energia || 18}</small>
          <small>${jobs.lastAdegaDay === g.state.day ? 'Turno de hoje já feito.' : 'Disponível em qualquer cidade (na adega).'}</small>
        </div>
        <button class="btn small ${jobs.lastAdegaDay === g.state.day ? 'ghost' : 'primary'}" data-action="jobAdega" ${jobs.lastAdegaDay === g.state.day ? 'disabled' : ''}>Fazer turno</button>
      </article>

      <article class="job-card">
        <div class="job-ic">🔊</div>
        <div class="job-main">
          <h4>${esc(t.montagem?.nome || 'Montagem de Som')}</h4>
          <p>${esc(t.montagem?.descricao || 'Monte caixas e cabos no baile.')}</p>
          <small>${money(t.montagem?.pagamento?.[0] || 0)}–${money(t.montagem?.pagamento?.[1] || 0)} • ${t.montagem?.minutos || 150} min • energia -${t.montagem?.energia || 24}</small>
          <small>${jobs.lastMontagemDay === g.state.day ? 'Montagem de hoje já feita.' : 'Disponível (ganha moral na cena).'}</small>
        </div>
        <button class="btn small ${jobs.lastMontagemDay === g.state.day ? 'ghost' : 'primary'}" data-action="jobMontagem" ${jobs.lastMontagemDay === g.state.day ? 'disabled' : ''}>Montar som</button>
      </article>
    </div>`;
  }

  renderJobs() {
    if (this.modalId !== 'jobs') return;
    const g = this.game;
    if (!g) return;
    const cfg = g.data.jogo.economia;
    const ntcCfg = cfg.ntc || {};
    const conv = ntcCfg.conversao || {};

    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">Corre e notoriedade</span><h2>Trabalhos & NTC</h2></div>
        <div class="head-money"><span>${money(g.state.money)}</span><span class="ntc">${ntc(g.state.ntc)}</span></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="modal-body">
        ${this._jobCardsHtml(g)}

        <section class="ntc-panel">
          <div class="ntc-head">
            <div><span class="eyebrow">Notoriety Coin</span><h3>${ntc(g.state.ntc || 0)}</h3></div>
            <span class="tag">moeda fictícia de jogo</span>
          </div>
          <p class="muted">NTC é ganho jogando: tempo de jogo, dança, revoada, amizades, carros e entregas. Não é criptomoeda e não vale dinheiro real. O limite diário é ${ntcCfg.limiteDiario || 40} NTC.</p>
          <div class="ntc-stats">
            <div><b>${Math.floor(g.state.ntcEarnedToday || 0)}</b><span>ganhos hoje</span></div>
            <div><b>${Math.floor(g.state.ntcTotal || 0)}</b><span>total histórico</span></div>
            <div><b>${conv.reaisPorNtc || 18}</b><span>R$ por NTC</span></div>
            <div><b>${g.state.ntcStreak || 0}</b><span>dias seguidos</span></div>
          </div>
          <div class="convert-row">
            <label class="field inline"><span>Converter NTC</span><input id="ntc-amount" type="number" min="${conv.ntcMinimo || 5}" max="${conv.maxPorVez || 200}" value="${Math.min(Math.floor(g.state.ntc || 0), conv.maxPorVez || 200) || conv.ntcMinimo || 5}"></label>
            <button class="btn small primary" data-action="convertNtc">Virar dinheiro</button>
          </div>
          <small class="muted">Mínimo ${conv.ntcMinimo || 5}, máximo ${conv.maxPorVez || 200} por conversão.</small>
        </section>
      </div>
      <div class="modal-foot"><button class="btn ghost" data-action="closeModal">Fechar</button></div>
    `;
  }

  _convertNtc() {
    const input = this.modalEl.querySelector('#ntc-amount');
    const amount = Number(input?.value) || 0;
    this.game?.convertNtc?.(amount);
    this._refreshJobsViews();
  }

  /* ============================== TRAVEL ============================== */
  openTravel() {
    this._showModal('travel', 'wide');
    this.renderTravel();
  }

  renderTravel() {
    if (this.modalId !== 'travel') return;
    const g = this.game;
    if (!g) return;
    const tab = this.travelTab || 'mapa';
    const passagem = g.data.jogo.economia.passagem || 30;
    const cities = this._citiesHtml(g);

    const body = tab === 'trabalhos'
      ? `<p class="muted">Empregos da noite. Você também pode fazer isso pelo celular (Tab) e pela mochila.</p>${this._jobCardsHtml(g)}`
      : `<p class="muted">Passagem custa ${money(passagem)} e leva 30 minutos de jogo. Cada cidade tem seus bailes, regras e horários.</p><div class="city-grid">${cities}</div>`;

    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">Mapa do circuito</span><h2>Para onde a noite vai?</h2></div>
        <div class="head-money"><span>${money(g.state.money)}</span><span class="ntc">${ntc(g.state.ntc)}</span></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="tabs">
        <button class="tab ${tab === 'mapa' ? 'active' : ''}" data-action="travelTab" data-tab="mapa"><span>🗺️</span>Cidades & Bailes</button>
        <button class="tab ${tab === 'trabalhos' ? 'active' : ''}" data-action="travelTab" data-tab="trabalhos"><span>💼</span>Trabalhos</button>
      </div>
      <div class="modal-body travel-body">${body}</div>
      <div class="modal-foot"><button class="btn ghost" data-action="closeModal">Fechar</button></div>
    `;
  }

  _citiesHtml(g) {
    const current = g.state.currentCityId;
    const passagem = g.data.jogo.economia.passagem || 30;
    return (g.data.cidades || []).map((city) => {
      const isCurrent = city.id === current;
      const venues = (g.data.venues || []).filter((v) => v.cidade === city.id);
      return `<article class="city-card ${isCurrent ? 'current' : ''}">
        <div class="city-head">
          <div><h3>${esc(city.nome)}</h3><p>${esc(city.descricao)}</p></div>
          ${isCurrent ? `<span class="tag ok">você está aqui</span>` : `<button class="btn small ${g.state.money >= passagem ? 'primary' : ''}" data-action="travelTo" data-city="${esc(city.id)}">${money(passagem)}</button>`}
        </div>
        <div class="venue-list">
          ${venues.map((v) => {
            const req = g.venueRequirementText ? g.venueRequirementText(v) : [];
            const open = g.venueIsOpen ? g.venueIsOpen(v) : true;
            const styleOk = (g.computeStyle?.() || 0) >= (v.estiloMin || 0);
            return `<div class="venue-row">
              <div class="venue-dot" style="--c:${esc(v.cor)}"></div>
              <div class="venue-main">
                <strong>${esc(v.nome)}</strong>
                <small>${v.tipo === 'frevo' ? 'Frevo' : 'Baile funk'} • ${open ? 'aberto' : `abre ${String(v.abre).padStart(2, '0')}h`} • estilo ${v.estiloMin} • ${v.entrada ? money(v.entrada) : 'grátis'}</small>
                ${req.length ? `<small class="warn-text">Precisa: ${esc(req.join(', '))}</small>` : ''}
                ${!styleOk ? `<small class="warn-text">Seu estilo ${g.computeStyle()} está abaixo do mínimo.</small>` : ''}
              </div>
              <button class="btn tiny primary" data-action="goVenue" data-city="${esc(city.id)}" data-venue="${esc(v.id)}">Ir</button>
            </div>`;
          }).join('')}
        </div>
        ${city.casa && isCurrent ? `<div class="city-extra"><button class="btn small" data-action="goHome">🏠 Ir para casa</button></div>` : ''}
        ${city.id === 'vila' && isCurrent ? `<div class="city-extra"><button class="btn small" data-action="garage">🔊 Garagem</button></div>` : ''}
      </article>`;
    }).join('');
  }

  async _goVenue(cityId, venueId) {
    const g = this.game;
    if (!g) return;
    if (cityId && cityId !== g.state.currentCityId) {
      const ok = g.travelTo?.(cityId);
      if (!ok) return;
    } else if (g.loc?.kind !== 'city') {
      g.setLocation?.(`city:${cityId}`);
    }
    this.closeModal({ silent: true, resume: false });
    g.enterVenue?.(venueId);
    this.updateHud(g, true);
    this.requestLock();
  }

  _goHome() {
    this.closeModal({ silent: true, resume: false });
    this.game?.enterHome?.();
    this.updateHud(this.game, true);
    this.requestLock();
  }

  /* ============================== PHONE ============================== */
  openPhone() {
    this._showModal('phone', 'phone-modal');
    const contacts = this.game?.state?.contacts || [];
    if (!this.phoneContactId || !contacts.some((c) => c.id === this.phoneContactId)) {
      const ex = contacts.find((c) => c.ex);
      const withUnread = contacts.find((c) => (this.game.state.unread?.[c.id] || 0) > 0);
      this.phoneContactId = withUnread?.id || ex?.id || contacts[0]?.id || '';
    }
    this.renderPhone();
  }

  refreshPhone() {
    if (this.modalId === 'phone') this.renderPhone();
    this.updateHud(this.game, true);
  }

  renderPhone() {
    if (this.modalId !== 'phone') return;
    const g = this.game;
    if (!g) return;
    const captured = this.modalEl.querySelector('#phone-input')?.value || '';
    const contacts = [...(g.state.contacts || [])].sort((a, b) => {
      const ua = g.state.unread?.[a.id] || 0;
      const ub = g.state.unread?.[b.id] || 0;
      if (ua !== ub) return ub - ua;
      const la = g.messagesFor(a.id).slice(-1)[0]?.at || 0;
      const lb = g.messagesFor(b.id).slice(-1)[0]?.at || 0;
      return lb - la;
    });
    const selected = contacts.find((c) => c.id === this.phoneContactId) || contacts[0];
    if (selected && selected.id !== this.phoneContactId) this.phoneContactId = selected.id;
    const messages = selected ? g.messagesFor(selected.id) : [];
    const tab = this.phoneTab || 'conversas';
    const heading = tab === 'conversas' ? (selected ? esc(limparNome(selected)) : 'Mensagens') : tab === 'trabalhos' ? 'Trabalhos & NTC' : 'Mapa do circuito';

    const chatLayout = `
      <div class="phone-layout">
        <aside class="contact-list">
          ${contacts.length ? contacts.map((c) => {
            const unread = g.state.unread?.[c.id] || 0;
            const last = g.messagesFor(c.id).slice(-1)[0];
            return `<button class="contact ${selected?.id === c.id ? 'active' : ''}" data-action="phoneContact" data-id="${esc(c.id)}">
              <span class="avatar">${esc((c.nome || '?').slice(0, 1).toUpperCase())}</span>
              <span class="contact-main">
                <strong>${esc(limparNome(c))}${c.ex ? ' <em class="ex-tag">Ex</em>' : ''}</strong>
                <small>${esc((last?.text || 'sem mensagens').slice(0, 28))}</small>
              </span>
              ${unread ? `<span class="unread">${unread}</span>` : ''}
            </button>`;
          }).join('') : `<div class="empty-state small"><p>Ninguém na agenda ainda. Converse com as pessoas nos bailes.</p></div>`}
        </aside>
        <section class="chat">
          ${selected ? `
            <div class="chat-head">
              <div><strong>${esc(selected.nome)}</strong><small>${esc(selected.personalidade || 'contato')}${selected.ex ? ' • ex' : ''}</small></div>
              <button class="btn small" data-action="callContact" data-id="${esc(selected.id)}">📞 Ligar</button>
            </div>
            <div class="chat-body" id="chat-body">
              ${messages.length ? messages.map((m) => `<div class="msg ${m.mine ? 'mine' : 'theirs'}"><p>${esc(m.text)}</p><small>${timeLabel(m.at)}</small></div>`).join('') : `<div class="chat-empty">Manda a primeira mensagem. Um “up up up” sempre funciona.</div>`}
            </div>
            <div class="chat-form">
              <input id="phone-input" maxlength="240" placeholder="Escreva uma mensagem..." value="${esc(captured)}" autocomplete="off">
              <button class="btn small primary" data-action="sendMessage">Enviar</button>
            </div>
          ` : `<div class="empty-state"><div class="empty-ic">📱</div><h3>Sem contatos</h3><p>Converse com as pessoas nos bailes para trocar contato.</p></div>`}
        </section>
      </div>`;

    const content = tab === 'conversas'
      ? chatLayout
      : tab === 'trabalhos'
        ? `<div class="modal-body">${this._jobCardsHtml(g)}</div>`
        : `<div class="modal-body travel-body"><p class="muted">Toque em “Ir” para viajar ou entrar no baile direto do celular.</p><div class="city-grid">${this._citiesHtml(g)}</div></div>`;

    this.modalEl.innerHTML = `
      <div class="modal-head phone-head">
        <div><span class="eyebrow">Celular</span><h2>${heading}</h2></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="tabs">
        <button class="tab ${tab === 'conversas' ? 'active' : ''}" data-action="phoneTab" data-tab="conversas"><span>💬</span>Conversas</button>
        <button class="tab ${tab === 'trabalhos' ? 'active' : ''}" data-action="phoneTab" data-tab="trabalhos"><span>💼</span>Trabalhos</button>
        <button class="tab ${tab === 'mapa' ? 'active' : ''}" data-action="phoneTab" data-tab="mapa"><span>🗺️</span>Mapa</button>
      </div>
      ${content}
    `;
    requestAnimationFrame(() => {
      const body = this.modalEl.querySelector('#chat-body');
      if (body) body.scrollTop = body.scrollHeight;
      const input = this.modalEl.querySelector('#phone-input');
      if (input && captured) { input.value = captured; input.focus(); }
    });
  }

  _sendMessage() {
    const input = this.modalEl.querySelector('#phone-input');
    const text = (input?.value || '').trim();
    if (!text || !this.phoneContactId) return;
    this.game?.sendMessage?.(this.phoneContactId, text);
    if (input) input.value = '';
    this.renderPhone();
  }

  _callContact(id) {
    const contact = this.game?.contactById?.(id);
    if (!contact) return;
    const result = this.game?.callContact?.(id);
    if (result?.line) this.toast(`${contact.nome}: ${result.line}`, result.accept ? 'success' : 'info');
    this.renderPhone();
  }

  phoneCallResult(contact, line, accept) {
    this.toast(`${contact?.nome || 'Contato'}: ${line}`, accept ? 'success' : 'info');
    this.updateHud(this.game, true);
  }

  /* ============================== CONVERSATION ============================== */
  openConversation() {
    this._showModal('conversation', 'conversation-modal');
    this.renderConversation();
  }

  renderConversation() {
    if (this.modalId !== 'conversation') return;
    const g = this.game;
    const p = g?.conversationPayload?.();
    if (!p) {
      this._hideModal({ silent: true, resume: true });
      return;
    }
    const affinity = Math.round(p.affinity || 0);
    this.modalEl.innerHTML = `
      <div class="conv-head">
        <div class="conv-avatar">${esc((p.nome || '?').slice(0, 1).toUpperCase())}</div>
        <div class="conv-id">
          <span class="eyebrow">Conversa no baile</span>
          <h2>${esc(p.nome)} ${p.apelido ? `<em class="ex-tag">${esc(p.apelido)}</em>` : ''}</h2>
          <small>${esc(p.personalidade || 'pessoa')}</small>
        </div>
        <button class="icon-btn" data-action="convLeave" aria-label="Sair">✕</button>
      </div>
      <div class="conv-body">
        <div class="affinity">
          <div class="affinity-head"><span>Química</span><b>${affinity}%</b></div>
          <div class="need-bar"><i style="width:${clamp(affinity, 0, 100)}%"></i></div>
          ${p.invited ? `<small class="ok-text">Convidada para a revoada ✔</small>` : ''}
        </div>
        <div class="speech"><p>“${esc(p.line || '...')}”</p></div>
        <div class="conv-actions">
          <button class="conv-btn" data-action="convAction" data-act="conversar"><b>💬 Conversar</b><small>conhecer melhor</small></button>
          <button class="conv-btn" data-action="convAction" data-act="elogiar"><b>✨ Elogiar</b><small>depende do estilo</small></button>
          <button class="conv-btn" data-action="convAction" data-act="dancar"><b>💃 Dançar</b><small>chamar pra pista</small></button>
          <button class="conv-btn" data-action="convAction" data-act="convidar"><b>🏠 Convidar</b><small>revoada na casa</small></button>
        </div>
        <div class="conv-offer">
          ${p.drinks?.length ? `
            <select id="conv-drink">${p.drinks.map((d) => `<option value="${esc(d.id)}">${esc(d.nome)} (x${d.qty})</option>`).join('')}</select>
            <button class="btn small" data-action="convAction" data-act="bebida">🍹 Oferecer drink</button>
          ` : `<small class="muted">Você não tem bebida para oferecer.</small>`}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" data-action="convLeave">Despedir</button>
        <button class="btn primary" data-action="convAction" data-act="despedir">Tchau!</button>
      </div>
    `;
  }

  _conversationAction(act) {
    const g = this.game;
    if (!g) return;
    const drinkId = this.modalEl.querySelector('#conv-drink')?.value || '';
    const result = g.conversationAction?.(act, { drinkId });
    if (!result) return;
    if (result.close) {
      this.closeModal({ silent: true, resume: true });
      if (result.text) this.toast(result.text, 'info');
      this.updateHud(g, true);
      return;
    }
    this.renderConversation();
    this.updateHud(g, true);
  }

  /* ============================== AUDIO CENTER ============================== */
  openAudio() {
    this._showModal('audio', 'wide audio-modal');
    this.renderAudio();
  }

  renderAudio() {
    if (this.modalId !== 'audio') return;
    const a = this.audio;
    if (!a) return;
    const info = a.currentInfo || {};
    const lib = a.library || {};
    const stats = a.stats?.() || {};
    const tabs = [
      ['library', '🎚️ Biblioteca'],
      ['import', '📥 Importar'],
      ['radio', '📡 Rádios']
    ];
    let body = '';
    if (this.audioTab === 'library') {
      const tracks = a.allTracks();
      const proc = tracks.filter((t) => t.kind === 'procedural');
      const imported = tracks.filter((t) => t.kind === 'imported');
      const servers = tracks.filter((t) => t.kind === 'server');
      const renderTrack = (t) => {
        const active = info.id === t.id;
        return `<div class="track ${active ? 'active' : ''}">
          <button class="track-play" data-action="playTrack" data-id="${esc(t.id)}">${active && info.playing ? '⏸' : '▶'}</button>
          <div class="track-main">
            <strong>${esc(t.nome)}</strong>
            <small>${t.kind === 'procedural' ? 'gerado pelo jogo' : t.kind === 'server' ? 'servidor / pasta' : (t.tamanhoTexto || t.storage || 'importado')} ${styleTag(t.style)}</small>
          </div>
          ${t.kind === 'procedural' ? '' : `
            <select class="mini-select" data-track-style="${esc(t.id)}">
              ${['funk', 'frevo', 'casa'].map((s) => `<option value="${s}" ${t.style === s ? 'selected' : ''}>${STYLE_LABEL[s]}</option>`).join('')}
            </select>
            <button class="btn tiny ghost" data-action="preferTrack" data-id="${esc(t.id)}" title="Tocar sempre que possível">Fixar</button>
            <button class="btn tiny danger" data-action="removeTrack" data-id="${esc(t.id)}" title="Remover">🗑</button>
          `}
        </div>`;
      };
      body = `
        <div class="audio-player">
          <div class="now">
            <span class="eyebrow">Tocando agora</span>
            <strong>${esc(info.nome || 'Nada tocando')}</strong>
            <small>${esc(info.kind || '—')} • ${styleTag(info.style)}${info.spatial < 1 ? ` • distância ${Math.round(info.spatial * 100)}%` : ''}</small>
          </div>
          <div class="player-btns">
            <button class="icon-btn" data-action="audioPrev" title="Anterior">⏮</button>
            <button class="icon-btn big" data-action="audioToggle" title="Play/Pause">${info.playing ? '⏸' : '▶'}</button>
            <button class="icon-btn" data-action="audioNext" title="Próxima">⏭</button>
          </div>
          <div class="player-toggles">
            <button class="chip-btn ${lib.shuffle ? 'on' : ''}" data-action="audioShuffle">🔀 Aleatório</button>
            <button class="chip-btn ${lib.repeat !== 'none' ? 'on' : ''}" data-action="audioRepeat">🔁 ${lib.repeat === 'one' ? 'Uma' : lib.repeat === 'none' ? 'Off' : 'Tudo'}</button>
          </div>
        </div>
        <div class="audio-stats">
          <span>${stats.tracks || 0} MP3 importados</span>
          <span>${stats.servers || 0} do servidor</span>
          <span>${stats.radios || 0} rádios</span>
          <span>${stats.audioContext === 'running' ? 'áudio ativo' : 'áudio suspenso'}</span>
        </div>
        <div class="section-title"><h3>Batidas geradas</h3><span class="muted">sempre disponíveis, sem internet</span></div>
        <div class="track-list">${proc.map(renderTrack).join('')}</div>
        <div class="section-title"><h3>Músicas importadas</h3><span class="muted">salvas no navegador</span></div>
        <div class="track-list">${imported.length ? imported.map(renderTrack).join('') : `<div class="empty-inline">Nenhum MP3 importado ainda. Vá em <b>Importar</b> e escolha vários arquivos ou uma pasta.</div>`}</div>
        <div class="section-title"><h3>Servidor / pasta audio</h3>
          <button class="btn tiny" data-action="discoverAudio">🔍 Escanear áudios</button>
        </div>
        <div class="track-list">${servers.length ? servers.map(renderTrack).join('') : `<div class="empty-inline">Nenhuma faixa encontrada. Coloque seus MP3 em <code>audio/</code> ou <code>audios/</code> (raiz do jogo), rode com servidor/webwinapp e clique em <b>Escanear áudios</b> — ou use <b>Importar</b>.</div>`}</div>
      `;
    } else if (this.audioTab === 'import') {
      body = `
        <div class="import-zone" id="audio-drop">
          <div class="drop-ic">📥</div>
          <h3>Arraste seus MP3 aqui</h3>
          <p>Pode selecionar <b>vários arquivos</b> de uma vez ou uma pasta inteira. Aceita mp3, ogg, wav, m4a, aac, flac, opus e webm.</p>
          <div class="import-actions">
            <label class="btn primary file-pick-btn" for="audio-file-input">Escolher arquivos</label>
            <label class="btn file-pick-btn" for="audio-folder-input">Importar pasta</label>
          </div>
          <label class="select-row compact"><span>Estilo das músicas</span>
            <select id="import-style">
              <option value="auto" ${this.importStyle === 'auto' ? 'selected' : ''}>Detectar automaticamente</option>
              <option value="funk" ${this.importStyle === 'funk' ? 'selected' : ''}>Funk</option>
              <option value="frevo" ${this.importStyle === 'frevo' ? 'selected' : ''}>Frevo</option>
              <option value="casa" ${this.importStyle === 'casa' ? 'selected' : ''}>Casa / resenha</option>
            </select>
          </label>
          <input id="audio-file-input" class="sr-file-input" type="file" accept="audio/*,.mp3,.ogg,.wav,.m4a,.aac,.flac,.opus,.webm" multiple data-audio-file="1">
          <input id="audio-folder-input" class="sr-file-input" type="file" multiple webkitdirectory directory data-audio-folder="1">
          <small>Arquivos pequenos ficam no localStorage; os maiores vão para o IndexedDB. Tudo persiste ao fechar o jogo.</small>
        </div>
        <div class="audio-note">
          <b>Dica:</b> a pasta <code>audio/</code> do projeto é compatível com <code>audios/</code>. Com o servidor ligado (ou o webwinapp/PS1), clique em <b>Escanear áudios</b> que o jogo procura os arquivos sozinho. No itch.io (sem backend), use a importação ou uma rádio online.
        </div>
        <div class="import-actions">
          <button class="btn primary" data-action="discoverAudio">🔍 Escanear áudios do servidor</button>
        </div>
        <div class="section-title"><h3>Últimas importações</h3></div>
        <div class="track-list">${(lib.imported || []).slice(0, 10).map((t) => `<div class="track"><span class="track-play">🎵</span><div class="track-main"><strong>${esc(t.nome)}</strong><small>${esc(t.tamanhoTexto || '')} • ${esc(t.storage || '')}</small></div></div>`).join('') || `<div class="empty-inline">Nada importado ainda.</div>`}</div>
      `;
    } else {
      const radios = (lib.radios || []);
      body = `
        <div class="radio-add">
          <div class="radio-add-main">
            <label class="field"><span>Link, token ou código de rádio</span>
              <input id="radio-input" placeholder="https://... | lbf1.xxxx | nome | url" value="${esc(this.radioDraft)}" autocomplete="off">
            </label>
            <label class="select-row compact"><span>Estilo</span>
              <select id="radio-style">
                <option value="funk">Funk</option>
                <option value="frevo">Frevo</option>
                <option value="casa">Casa / resenha</option>
              </select>
            </label>
          </div>
          <div class="radio-add-actions">
            <button class="btn primary" data-action="addRadio">Adicionar rádio</button>
            <button class="btn" data-action="discoverAudio">🔍 Escanear áudios</button>
          </div>
          <small class="muted">Aceita URL direta, JSON, código <code>lbf1.</code> e links com token. Rádios de funk, frevo e casa.</small>
        </div>
        ${this.shareCode ? `<div class="share-box"><div class="share-head"><b>Código para compartilhar</b><button class="btn tiny" data-action="copyShare">Copiar</button></div><textarea readonly rows="3">${esc(this.shareCode)}</textarea></div>` : ''}
        <div class="section-title"><h3>Estações</h3><span class="muted">${radios.filter((r) => r.url).length} online • ${radios.filter((r) => !r.url).length} internas</span></div>
        <div class="track-list">
          ${radios.map((r) => `<div class="track ${info.id === r.id ? 'active' : ''}">
            <button class="track-play" data-action="playRadio" data-id="${esc(r.id)}">▶</button>
            <div class="track-main"><strong>${esc(r.nome)}</strong><small>${r.url ? 'online' : 'batida interna'} ${styleTag(r.style || r.genero)}</small></div>
            ${r.url ? `<button class="btn tiny ghost" data-action="shareRadio" data-id="${esc(r.id)}">Compartilhar</button>` : ''}
            ${r.builtin ? `<span class="tag">interna</span>` : `<button class="btn tiny danger" data-action="removeRadio" data-id="${esc(r.id)}">🗑</button>`}
          </div>`).join('')}
        </div>
      `;
    }

    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">Música</span><h2>Central de áudio</h2></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="tabs">${tabs.map(([id, label]) => `<button class="tab ${this.audioTab === id ? 'active' : ''}" data-action="audioTab" data-tab="${id}">${label}</button>`).join('')}</div>
      <div class="modal-body audio-body">${body}</div>
      <div class="modal-foot">
        <span class="muted">O jogo nunca envia seus arquivos para lugar nenhum. Tudo fica no seu navegador.</span>
        <button class="btn ghost" data-action="closeModal">Fechar</button>
      </div>
    `;
  }

  async _importFiles(fileList, folder = '') {
    const files = [...(fileList || [])];
    // limpa inputs para permitir reimportar o mesmo arquivo
    const inFile = this.modalEl?.querySelector('#audio-file-input');
    const inFolder = this.modalEl?.querySelector('#audio-folder-input');
    if (inFile) inFile.value = '';
    if (inFolder) inFolder.value = '';
    if (!files.length) return;
    const style = this.modalEl?.querySelector('#import-style')?.value || this.importStyle || 'auto';
    try {
      this.toast(`Importando ${files.length} arquivo(s)...`, 'info');
      const result = await this.audio.importFiles(files, { style, folder });
      this.audioTab = 'library';
      this.renderAudio();
      const skipped = result.skipped?.length || 0;
      this.toast(`${result.added.length} música(s) importada(s).${skipped ? ` ${skipped} ignorada(s).` : ''}`, result.added.length ? 'success' : 'warn');
      if (skipped) this.toast(result.skipped[0], 'warn');
    } catch (e) {
      this.toast(e.message || 'Falha ao importar áudio.', 'error');
      this.renderAudio();
    }
  }

  _addRadio() {
    const input = this.modalEl.querySelector('#radio-input');
    const raw = (input?.value || '').trim();
    const style = this.modalEl.querySelector('#radio-style')?.value || 'funk';
    if (!raw) { this.toast('Cole um link, token ou código de rádio.', 'warn'); return; }
    try {
      const station = this.audio.addRadio(raw, { style });
      this.radioDraft = '';
      this.audioTab = 'radio';
      this.renderAudio();
      this.toast(`Rádio “${station.nome}” adicionada. Tocando...`, 'success');
      // tenta tocar automaticamente
      this._playRadio(station.id);
    } catch (e) {
      this.toast(e.message || 'Rádio inválida.', 'error');
    }
  }

  _playRadio(id) {
    const radio = this.audio.library.radios.find((r) => r.id === id);
    if (!radio) return;
    if (!radio.url) {
      this.audio.setPreferred('');
      this.audio.playProcedural?.(radio.style || radio.genero || 'funk');
      this.toast(`Batida interna: ${STYLE_LABEL[radio.style] || radio.style || 'funk'}.`, 'info');
    } else {
      this.audio.setPreferred(id);
      this.audio.playTrack(radio, { style: radio.style || 'funk', force: true });
      this.toast(`Tocando ${radio.nome}.`, 'success');
    }
    this.renderAudio();
  }

  async _discoverAudio() {
    this.toast('Escaneando audio/ e audios/...', 'info');
    try {
      const result = await this.audio.discoverServerFiles();
      this.audioTab = 'library';
      this.renderAudio();
      const n = result?.files || 0;
      const r = result?.radios || 0;
      if (n > 0) this.toast(`Encontrado: ${n} faixa(s)${r ? ` e ${r} rádio(s)` : ''}.`, 'success');
      else this.toast('Nenhum áudio em audio/ ou audios/. Coloque seus MP3 nessas pastas (rodando com servidor/webwinapp) ou use "Importar MP3".', 'warn');
    } catch (e) {
      this.toast(e.message || 'Sem servidor disponível. Use "Importar MP3" ou "Importar pasta".', 'warn');
    }
  }

  async _shareRadio(id) {
    const radio = this.audio.library.radios.find((r) => r.id === id) || this.audio.currentRadio?.();
    if (!radio?.url) { this.toast('Essa estação não tem URL para compartilhar.', 'warn'); return; }
    this.shareCode = buildRadioShare(radio);
    this.audioTab = 'radio';
    this.renderAudio();
    await this._copyShare(true);
  }

  async _copyShare(silent = false) {
    if (!this.shareCode) return;
    try {
      await navigator.clipboard.writeText(this.shareCode);
      if (!silent) this.toast('Código copiado.', 'success');
      else this.toast('Código de rádio copiado para a área de transferência.', 'success');
    } catch (_) {
      this.toast('Não foi possível copiar. Selecione o código manualmente.', 'warn');
    }
  }

  /* ============================== PAUSE ============================== */
  openPause() {
    if (this.mode !== 'playing') return;
    this._showModal('pause', 'pause-modal');
    this.renderPause();
  }

  renderPause() {
    if (this.modalId !== 'pause') return;
    const g = this.game;
    const s = g?.state || {};
    this.modalEl.innerHTML = `
      <div class="pause-wrap">
        <div class="pause-brand">
          <img src="src/designer/logo.svg" alt="">
          <div><span class="eyebrow">Pausa</span><h2>${esc(g?.serverName || s.playerName || 'Baile Funk')}</h2></div>
        </div>
        <p class="muted">${esc(g?.locationLabel?.() || '')} • Dia ${s.day || 1} • ${g?.clockLabel?.() || '--:--'}</p>
        <div class="pause-metrics">
          <div><b>${money(s.money || 0)}</b><span>dinheiro</span></div>
          <div><b>${ntc(s.ntc || 0)}</b><span>NTC</span></div>
          <div><b>${Math.round((g?.computeStyle?.() || 0) * 10) / 10}</b><span>estilo</span></div>
          <div><b>${Math.round(s.reputation || 0)}</b><span>reputação</span></div>
        </div>
        <div class="pause-actions">
          <button class="btn primary big" data-action="resume">▶ Continuar</button>
          <button class="btn" data-action="saveGame">💾 Salvar agora</button>
          <button class="btn" data-action="settings">⚙️ Opções</button>
          <button class="btn" data-action="audio">🎵 Central de áudio</button>
          <button class="btn" data-action="diagnostics">🩺 Diagnóstico</button>
          <button class="btn ghost" data-action="exitToMenu">Sair para o menu</button>
        </div>
        <small class="muted">Pressione Esc ou clique em “Continuar” para voltar ao jogo.</small>
      </div>
    `;
  }

  /* ============================== CREDITS / DIAGNOSTICS ============================== */
  openCredits() {
    this._showModal('credits');
    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">Créditos</span><h2>Libertarism Baile Funk Simulator</h2></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="modal-body credits-body">
        <p>Um simulador fictício de baile funk e frevo feito em JavaScript com Three.js, SVG e WebAudio.</p>
        <div class="credits-grid">
          <div><b>Engine</b><span>Laureta JS • Three.js</span></div>
          <div><b>Gráficos</b><span>SVG → 3D • texturas geradas</span></div>
          <div><b>Áudio</b><span>Batidas e efeitos sintetizados em JS</span></div>
          <div><b>Design</b><span>Paletas inspiradas em festas brasileiras</span></div>
        </div>
        <p class="muted">Nenhuma música ou imagem de terceiros é distribuída com o jogo. Os MP3 importados são escolhidos por você e ficam apenas no seu navegador. NTC não é criptomoeda e não possui valor real.</p>
        <p class="muted">Este é um trabalho de ficção. Respeite as pessoas, beba com moderação e cuide da sua saúde.</p>
      </div>
      <div class="modal-foot"><button class="btn primary" data-action="closeModal">Fechar</button></div>
    `;
  }

  openDiagnostics() {
    this._showModal('diagnostics', 'wide diagnostics-modal');
    this.renderDiagnostics();
  }

  renderDiagnostics() {
    if (this.modalId !== 'diagnostics') return;
    const snapshot = this.game?.debugSnapshot?.() || {};
    const stats = this.bugHunt?.stats?.() || {};
    const lag = this.lagDetector?.report?.() || null;
    const checks = this.checkResults;
    this.modalEl.innerHTML = `
      <div class="modal-head">
        <div><span class="eyebrow">IA-agent-inspector • bug-hunt</span><h2>Diagnóstico do jogo</h2></div>
        <button class="icon-btn" data-action="closeModal" aria-label="Fechar">✕</button>
      </div>
      <div class="modal-body diag-body">
        <div class="diag-stats">
          <div><b>${stats.errors || 0}</b><span>erros</span></div>
          <div><b>${stats.fps || 0}</b><span>FPS médio</span></div>
          <div><b>${stats.checks || 0}</b><span>checagens</span></div>
          <div><b>${stats.fixes || 0}</b><span>autofixes</span></div>
        </div>
        <div class="diag-actions">
          <button class="btn small primary" data-action="runChecks">Rodar checagens</button>
          <button class="btn small" data-action="autoFix">Aplicar autocorreção</button>
          <button class="btn small danger" data-action="clearErrors">Limpar erros</button>
        </div>
        ${checks ? `<div class="check-results">${checks.results.map((r) => `<div class="check ${r.ok ? 'ok' : 'fail'}"><b>${r.ok ? '✓' : '✕'} ${esc(r.name)}</b><span>${esc(r.description || '')}${r.error ? ` • ${esc(r.error)}` : ''} • ${r.ms}ms</span></div>`).join('')}</div>` : ''}
        ${lag ? `
          <div class="pre-block"><div class="pre-head"><b>Fluidez (lag detector)</b><span class="tag tag-${lag.severity === 'critico' || lag.severity === 'alto' ? 'funk' : 'menu'}">${esc(lag.severity)}</span></div>
            <div class="diag-stats">
              <div><b>${lag.fps}</b><span>FPS real</span></div>
              <div><b>${lag.stutters}</b><span>travadas</span></div>
              <div><b>${lag.avgRenderMs}ms</b><span>render médio</span></div>
              <div><b>${lag.maxActionMs}ms</b><span>pior ação</span></div>
            </div>
          </div>` : ''}
        <div class="pre-block"><div class="pre-head"><b>Estado do jogo</b></div><pre>${esc(JSON.stringify(snapshot, null, 2))}</pre></div>
        <div class="pre-block"><div class="pre-head"><b>Erros recentes</b></div><pre>${esc(JSON.stringify(this.bugHunt?.report?.().errors || [], null, 2))}</pre></div>
      </div>
      <div class="modal-foot"><span class="muted">F3 mostra o medidor de FPS. Atalho: diagnóstico pelo menu de pausa.</span><button class="btn ghost" data-action="closeModal">Fechar</button></div>
    `;
  }

  async _runChecks() {
    if (!this.bugHunt?.runChecks) { this.toast('bug-hunt indisponível.', 'warn'); return; }
    this.toast('Rodando checagens...', 'info');
    this.checkResults = await this.bugHunt.runChecks();
    this.renderDiagnostics();
    this.toast(`${this.checkResults.passed}/${this.checkResults.total} checagens ok.`, this.checkResults.failed ? 'warn' : 'success');
  }

  async _autoFix() {
    if (!this.bugHunt?.autoFix) { this.toast('bug-hunt indisponível.', 'warn'); return; }
    const applied = await this.bugHunt.autoFix();
    this.toast(`${applied.length} correção(ões) aplicada(s).`, applied.length ? 'success' : 'info');
    this.renderDiagnostics();
  }

  locationLabel() {
    return this.game?.locationLabel?.() || 'Vila Aurora';
  }
}

export default UI;
