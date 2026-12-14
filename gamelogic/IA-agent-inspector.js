/* ============================================================
   IA-AGENT-INSPECTOR.JS
   Inspetor estilo MCP: lista ferramentas, invoca ações seguras,
   registra checagens no bug-hunt e expõe um diagnóstico legível.
   Roda dentro do jogo, sem backend, útil para testar e depurar.
   ============================================================ */
import { bugHunt } from './bug-hunt.js';

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

export class IAAgentInspector {
  constructor(ctx = {}) {
    this.game = ctx.game || null;
    this.ui = ctx.ui || null;
    this.audio = ctx.audio || null;
    this.settings = ctx.settings || null;
    this.renderer = ctx.renderer || null;
    this.scene = ctx.scene || null;
    this.camera = ctx.camera || null;
    this.bugHunt = ctx.bugHunt || bugHunt;
    this.lagDetector = ctx.lagDetector || null;
    this.startedAt = Date.now();
    this.invocations = [];
    this.tools = new Map();
    this._registerTools();
  }

  attach(ctx = {}) {
    for (const key of ['game', 'ui', 'audio', 'settings', 'renderer', 'scene', 'camera', 'bugHunt', 'lagDetector']) {
      if (ctx[key]) this[key] = ctx[key];
    }
    return this;
  }

  /* --------------------------- ferramentas --------------------------- */
  _registerTools() {
    this.tool('snapshot', 'Retorna o estado resumido do jogo (jogador, local, dinheiro, NTC, necessidades, áudio).', {}, () => this.snapshot());

    this.tool('list_locations', 'Lista cidades, venues e interiores carregados no mundo.', {}, () => this.listLocations());

    this.tool('run_checks', 'Roda as checagens registradas no bug-hunt e devolve o resultado.', {}, () => this.runChecks());

    this.tool('auto_fix', 'Aplica as autocorreções seguras registradas no bug-hunt.', {}, async () => {
      const applied = await this.bugHunt.autoFix();
      return { applied };
    });

    this.tool('report', 'Relatório completo de erros, contexto compactado e ambiente.', {}, () => this.report());

    this.tool('set_quality', 'Troca o preset gráfico (ultra, alto, medio, baixo, batata, minimo).', {
      preset: { type: 'string', description: 'Nome do preset gráfico.' }
    }, ({ preset }) => this.setQuality(preset));

    this.tool('give_money', 'Adiciona dinheiro de jogo (somente para testes).', {
      amount: { type: 'number', description: 'Valor em R$.' }
    }, ({ amount }) => {
      if (!this.game?.started) return { ok: false, error: 'jogo não iniciado' };
      this.game.earnMoney(num(amount), { silent: true });
      this.ui?.updateHud?.(this.game, true);
      return { ok: true, money: Math.round(this.game.state.money) };
    });

    this.tool('give_item', 'Adiciona um item ao inventário (somente para testes).', {
      id: { type: 'string', description: 'ID do item em DATA.itens.' },
      qty: { type: 'number', description: 'Quantidade (padrão 1).' }
    }, ({ id, qty }) => {
      if (!this.game?.started) return { ok: false, error: 'jogo não iniciado' };
      if (!this.game.itemDef(id)) return { ok: false, error: `item inexistente: ${id}` };
      this.game.addItem(id, Math.max(1, Math.round(num(qty, 1))));
      this.ui?.refreshInventory?.();
      return { ok: true, item: id, qty: this.game.inventoryCount(id) };
    });

    this.tool('teleport', 'Teleporta o jogador para uma localização carregada.', {
      location: { type: 'string', description: 'Ex.: city:vila, venue:laje, home:vila.' }
    }, ({ location }) => {
      if (!this.game?.started) return { ok: false, error: 'jogo não iniciado' };
      if (!this.game.world?.locations?.has(location)) return { ok: false, error: `local inexistente: ${location}` };
      this.game.setLocation(location);
      return { ok: true, location, label: this.game.locationLabel() };
    });

    this.tool('audio_toggle', 'Liga/desliga a música do contexto atual.', {}, () => {
      this.audio?.toggle?.();
      return { ok: true, playing: !!this.audio?.playing, info: this.audio?.currentInfo || null };
    });

    this.tool('audio_play_style', 'Toca a batida procedural de um estilo (funk, frevo, casa, menu).', {
      style: { type: 'string', description: 'funk | frevo | casa | menu' }
    }, ({ style }) => {
      this.audio?.playProcedural?.(style || 'funk');
      return { ok: true, style, info: this.audio?.currentInfo || null };
    });

    this.tool('telemetry', 'Métricas do renderer (draw calls, triângulos, memórias).', {}, () => this.telemetry());

    this.tool('lag_report', 'Relatório de fluidez: FPS real, travadas, tempo de render e latência de ações da interface.', {}, () => this.lagDetector?.report?.() || { ok: false, error: 'lag detector indisponível' });

    this.tool('save', 'Salva o jogo atual.', {}, async () => ({ ok: await (this.game?.saveGame?.({ silent: true }) || false) }));

    this.tool('context', 'Contexto compactado do token-preserve para depuração e IA.', {
      maxTokens: { type: 'number', description: 'Orçamento de tokens.' }
    }, ({ maxTokens }) => this.bugHunt.tokens.context({ maxTokens: num(maxTokens, 2600) }));
  }

  tool(name, description, inputSchema, handler) {
    this.tools.set(name, { name, description, inputSchema: inputSchema || {}, handler });
    return this;
  }

  listTools() {
    return [...this.tools.values()].map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
  }

  async invoke(name, args = {}) {
    const tool = this.tools.get(name);
    if (!tool) return { ok: false, error: `ferramenta desconhecida: ${name}` };
    const t0 = performance.now();
    try {
      const result = await tool.handler(args || {});
      const entry = { name, args, ok: true, ms: Math.round((performance.now() - t0) * 10) / 10, at: Date.now() };
      this.invocations.push(entry);
      if (this.invocations.length > 80) this.invocations.splice(0, 40);
      return { ok: true, tool: name, result, ms: entry.ms };
    } catch (e) {
      this.bugHunt.capture(e, { type: 'inspector', tool: name });
      return { ok: false, tool: name, error: e?.message || String(e) };
    }
  }

  /* --------------------------- leituras --------------------------- */
  snapshot() {
    const g = this.game;
    if (!g) return { ok: false, error: 'jogo indisponível' };
    const s = g.state || {};
    return {
      ok: true,
      started: !!g.started,
      paused: !!g.paused,
      location: g.locationLabel?.() || '—',
      locationId: s.locationId,
      city: g.currentCity?.nome || s.currentCityId,
      day: s.day,
      clock: g.clockLabel?.(),
      money: Math.round(num(s.money)),
      ntc: Math.floor(num(s.ntc)),
      style: Math.round(num(g.computeStyle?.()) * 10) / 10,
      reputation: Math.round(num(s.reputation) * 10) / 10,
      followers: Math.round(num(s.followers)),
      needs: s.needs ? { ...s.needs } : {},
      driving: !!g.isDriving,
      npcs: g.npcs?.npcs?.length || 0,
      party: { active: !!s.party?.active, guests: s.party?.guests?.length || 0 },
      inventory: s.inventory?.length || 0,
      contacts: s.contacts?.length || 0,
      audio: this.audio?.stats?.() || null
    };
  }

  listLocations() {
    const world = this.game?.world;
    if (!world) return { ok: false, error: 'mundo indisponível' };
    const locations = [...world.locations.values()].map((loc) => ({
      id: loc.id,
      kind: loc.kind,
      label: loc.label,
      city: loc.cityId || null,
      visible: !!loc.group?.visible
    }));
    return { ok: true, total: locations.length, current: world.current?.id || null, locations };
  }

  telemetry() {
    const r = this.renderer;
    if (!r) return { ok: false, error: 'renderer indisponível' };
    return {
      ok: true,
      pixelRatio: r.getPixelRatio?.(),
      size: r.domElement ? { x: r.domElement.width, y: r.domElement.height } : null,
      calls: r.info?.render?.calls || 0,
      triangles: r.info?.render?.triangles || 0,
      geometries: r.info?.memory?.geometries || 0,
      textures: r.info?.memory?.textures || 0,
      programs: r.info?.programs?.length || 0,
      contextLost: r.getContext?.()?.isContextLost?.() || false
    };
  }

  setQuality(preset) {
    if (!this.settings || !preset) return { ok: false, error: 'preset inválido' };
    const ok = this.settings.applyPreset(preset);
    this.game?.applyGraphics?.();
    this.audio?.applyVolumes?.();
    return { ok: !!ok, preset, graphics: this.settings.snapshot().graphics };
  }

  async runChecks() {
    const summary = await this.bugHunt.runChecks();
    return summary;
  }

  report() {
    return {
      ...this.bugHunt.report(),
      inspector: {
        startedAt: this.startedAt,
        tools: this.tools.size,
        invocations: this.invocations.slice(-12),
        snapshot: this.snapshot()
      }
    };
  }

  /* --------------------------- checagens --------------------------- */
  installChecks() {
    if (this._checksInstalled) return this;
    this._checksInstalled = true;
    const reg = (name, fn, opts) => this.bugHunt.registerCheck(name, fn, opts);

    reg('canvas-webgl', () => {
      const canvas = this.renderer?.domElement;
      if (!canvas) return { ok: false, error: 'canvas ausente' };
      const gl = canvas.getContext?.('webgl2') || canvas.getContext?.('webgl');
      return { ok: !!gl, width: canvas.width, height: canvas.height };
    }, { critical: true, description: 'Canvas e contexto WebGL ativos.' });

    reg('assets-texturas', () => {
      const tx = this.game?.assets?.textures;
      if (!tx) return { ok: false, error: 'texturas não carregadas' };
      const count = tx.textures?.size ?? tx.cache?.size ?? null;
      return { ok: tx.ready !== false, count };
    }, { critical: true, description: 'Texturas SVG carregadas.' });

    reg('mundo-localizacoes', () => {
      const world = this.game?.world;
      if (!world) return { ok: false, error: 'mundo ausente' };
      const total = world.locations?.size || 0;
      return { ok: total >= 12, total, current: world.current?.id || null };
    }, { description: 'Cidades, bailes, casa e lojas construídos.' });

    reg('jogador-camera', () => {
      const p = this.game?.player;
      if (!p?.root || !p?.camera) return { ok: false, error: 'jogador ou câmera ausente' };
      return {
        ok: Number.isFinite(p.position?.x) && Number.isFinite(p.position?.z),
        x: Math.round(p.position.x * 10) / 10,
        z: Math.round(p.position.z * 10) / 10,
        thirdPerson: !!p.thirdPerson
      };
    }, { critical: true, description: 'Jogador e câmera em posição válida.' });

    reg('estado-economia', () => {
      const s = this.game?.state;
      if (!s) return { ok: false, error: 'estado ausente' };
      const ok = Number.isFinite(s.money) && s.money >= 0 && Number.isFinite(s.ntc) && s.ntc >= 0 && s.needs && Object.values(s.needs).every((v) => Number.isFinite(v));
      return { ok, money: Math.round(s.money), ntc: Math.floor(s.ntc) };
    }, { description: 'Dinheiro, NTC e necessidades com valores válidos.' });

    reg('interface-shell', () => {
      const root = document.getElementById('ui-root');
      const canvas = document.getElementById('game-canvas');
      return { ok: !!root && !!canvas, hud: !!root?.querySelector('#hud'), modal: !!root?.querySelector('#modal-layer') };
    }, { critical: true, description: 'Shell da interface montado.' });

    reg('audio-engine', () => {
      if (!this.audio) return { ok: false, error: 'áudio ausente' };
      const stats = this.audio.stats?.() || {};
      return { ok: true, context: stats.audioContext, tracks: stats.tracks, radios: stats.radios };
    }, { description: 'Motor de áudio disponível.' });

    reg('persistencia', () => {
      try {
        const k = '__lbf_probe__';
        localStorage.setItem(k, '1');
        localStorage.removeItem(k);
        return { ok: true, kind: 'localStorage' };
      } catch (_) {
        return { ok: false, error: 'localStorage bloqueado' };
      }
    }, { description: 'Armazenamento local acessível.' });

    reg('loop-rodando', () => {
      if (!this.game) return { ok: false, error: 'jogo ausente' };
      return { ok: !!this.game.running, started: !!this.game.started, paused: !!this.game.paused };
    }, { description: 'Loop principal ativo.' });
    return this;
  }

  /* --------------------------- instalação --------------------------- */
  start() {
    this.installChecks();
    this.bugHunt.install?.();
    if (typeof window !== 'undefined') {
      window.__IA_INSPECTOR__ = this;
      window.__BUG_HUNT__ = this.bugHunt;
      window.__LBF__ = {
        game: this.game,
        ui: this.ui,
        audio: this.audio,
        settings: this.settings,
        inspector: this,
        lagDetector: this.lagDetector,
        snapshot: () => this.snapshot(),
        lag: () => this.lagDetector?.report?.() || null,
        checks: () => this.runChecks(),
        report: () => this.report()
      };
    }
    this.bugHunt.registerFix?.('ui-lock', () => {
      if (this.ui?.exitLock && this.ui?.mode === 'playing' && !this.ui?.modalId) {
        this.ui.requestLock?.();
        return 'pointer lock solicitado novamente';
      }
      return null;
    });
    this.bugHunt.registerFix?.('audio-resume', async () => {
      if (this.audio?.ctx?.state === 'suspended') {
        await this.audio.unlock?.();
        return 'contexto de áudio retomado';
      }
      return null;
    });
    return this;
  }
}

export const iaInspector = new IAAgentInspector();
export default IAAgentInspector;
