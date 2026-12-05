// Cliente do modo online: sala via /api/online + posições em tempo real por WebRTC.
// Topologia em malha (até 5 jogadores = no máximo 4 conexões por pessoa). Quem tem o
// id menor cria a oferta. Se a conexão direta não abrir, as posições vão pelo servidor.
const API = '/api/online';
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
const P2P_TIMEOUT = 9000;

async function call(op, body) {
  const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op, ...body }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
  return d;
}

// espera o ICE terminar (sem trickle: um sinal só por lado)
function gathered(pc, ms = 2500) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    const done = () => { pc.removeEventListener('icegatheringstatechange', chk); res(); };
    const chk = () => { if (pc.iceGatheringState === 'complete') done(); };
    pc.addEventListener('icegatheringstatechange', chk);
    setTimeout(done, ms);
  });
}

export class Online {
  constructor() {
    this.room = null;
    this.code = this.pid = this.secret = null;
    this.peers = new Map();       // pid → { pc, dc, open, born, offerer }
    this.firstSeen = new Map();   // pid → quando apareceu na sala
    this.tries = new Map();       // pid → tentativas seguidas de reabrir a conexão direta
    this.offset = 0;              // relógio do servidor − relógio local (ms)
    this.relay = false;           // manda posição pelo servidor (P2P falhou com alguém)
    this.lastState = null;
    this.onRoom = () => {};
    this.onState = () => {};      // (pid, state, viaRelay)
    this.onMsg = () => {};        // (pid, msg) eventos pelo data channel
    this.onError = () => {};
    this.char = 'rasta01';
    this.timer = null;
    this.busy = false;
  }

  get active() { return !!this.room; }
  get isHost() { return this.room && this.room.host === this.pid; }
  serverNow() { return Date.now() + this.offset; }
  me() { return this.room?.players.find((p) => p.id === this.pid) || null; }

  // relógio do servidor: amostras com ida-e-volta longa (rede ruim ou aba travada) valem pouco
  syncClock(sent, d) {
    const recv = Date.now();
    if (!d.now) return;
    const rtt = recv - sent;
    const est = d.now - (sent + recv) / 2;
    this.bestRtt = Math.min((this.bestRtt ?? Infinity) * 1.02 + 5, Infinity);
    if (!this.synced) { this.offset = est; this.synced = true; this.bestRtt = rtt; return; }
    if (rtt <= this.bestRtt * 1.5 + 40) {
      this.bestRtt = Math.min(this.bestRtt, rtt);
      this.offset = this.offset * 0.7 + est * 0.3;
    }
  }

  async create(name, char, fase) {
    const sent = Date.now();
    const d = await call('create', { name, char, fase });
    this.syncClock(sent, d);
    this.enter(d);
  }
  async join(code, name, char) {
    const sent = Date.now();
    const d = await call('join', { code, name, char });
    this.syncClock(sent, d);
    this.enter({ ...d, code: d.room.code });
  }
  enter(d) {
    this.code = d.code; this.pid = d.pid; this.secret = d.secret;
    this.setRoom(d.room);
    this.schedule(50);
  }
  auth() { return { code: this.code, pid: this.pid, secret: this.secret }; }

  async leave() {
    const a = this.auth();
    this.stop();
    if (a.code) call('leave', a).catch(() => {});
  }
  // usado no fechamento da aba: o navegador entrega mesmo saindo da página
  leaveBeacon() {
    if (!this.code) return;
    try { navigator.sendBeacon(API, JSON.stringify({ op: 'leave', ...this.auth() })); } catch { /* ok */ }
  }
  stop() {
    clearTimeout(this.timer); this.timer = null;
    for (const id of [...this.peers.keys()]) this.dropPeer(id);
    this.room = null; this.code = this.pid = this.secret = null; this.relay = false; this.firstSeen.clear(); this.tries.clear();
    this.onRoom(null);
  }

  // ---------- comandos do dono da sala ----------
  async host(op, extra = {}) {
    const sent = Date.now();
    const d = await call(op, { ...this.auth(), ...extra });
    this.syncClock(sent, d);
    if (d.room) this.setRoom(d.room);
    return d;
  }
  setFase(fase) { return this.host('config', { fase }); }
  start() { return this.host('start'); }
  toLobby() { return this.host('lobby'); }
  async finish(race, time) {
    this.broadcast({ k: 'fin', race, time });
    try { const d = await call('finish', { ...this.auth(), race, time }); if (d.room) this.setRoom(d.room); } catch (e) { console.warn('[online] chegada', e); }
  }

  // ---------- poll ----------
  schedule(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.poll(), ms);
  }
  pollInterval() {
    if (!this.room) return 1500;
    // pelo servidor cada poll já leva ~200 ms: esperar pouco entre eles dá ~3–4 posições/s em vez de ~2
    if (this.relay && this.room.status === 'race') return 90;
    if ([...this.peers.values()].some((p) => !p.open)) return 700; // ainda conectando
    return this.room.status === 'race' ? 2500 : 1200;
  }
  async poll() {
    if (!this.code || this.busy) return;
    this.busy = true;
    try {
      const sent = Date.now();
      const body = { ...this.auth(), char: this.char };
      if (this.relay && this.lastState && this.room?.status === 'race') body.st = this.lastState;
      const d = await call('poll', body);
      this.syncClock(sent, d);
      for (const m of d.msgs || []) this.onSignal(m.from, m.data);
      for (const [id, st] of Object.entries(d.states || {})) {
        const peer = this.peers.get(id);
        if (!peer || !peer.open) this.onState(id, st, true);
      }
      this.setRoom(d.room);
    } catch (e) {
      if (/não está nesta sala|não encontrada/i.test(e.message)) { this.onError(e.message); this.busy = false; this.stop(); return; }
      console.warn('[online] poll', e.message);
    }
    this.busy = false;
    if (this.code) this.schedule(this.pollInterval());
  }

  setRoom(room) {
    this.room = room;
    // conexões: cria com quem entrou, derruba quem saiu
    const ids = new Set(room.players.map((p) => p.id));
    for (const p of room.players) if (!this.firstSeen.has(p.id)) this.firstSeen.set(p.id, Date.now());
    for (const id of [...this.firstSeen.keys()]) if (!ids.has(id)) this.firstSeen.delete(id);
    for (const id of [...this.peers.keys()]) if (!ids.has(id)) this.dropPeer(id);
    for (const p of room.players) {
      if (p.id === this.pid || this.peers.has(p.id)) continue;
      if (this.pid < p.id) this.connect(p.id);
    }
    this.checkRelay();
    this.onRoom(room);
  }
  // relay ligado se alguém da sala está há mais de P2P_TIMEOUT sem conexão direta aberta
  checkRelay() {
    const now = Date.now(), was = this.relay;
    if (!this.room) { this.relay = false; return; }
    this.relay = this.room.players.some((p) => {
      if (p.id === this.pid) return false;
      const first = this.firstSeen.get(p.id) ?? now;
      const peer = this.peers.get(p.id);
      return !(peer && peer.open) && now - first > P2P_TIMEOUT;
    });
    // caiu agora no meio da corrida: começa a mandar pelo servidor já, sem esperar o poll lento agendado
    if (this.relay && !was && this.code && this.room.status === 'race' && !this.busy) this.schedule(0);
  }

  // ---------- WebRTC ----------
  newPeer(id, offerer) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const peer = { pc, dc: null, open: false, born: Date.now(), offerer, oid: '' };
    this.peers.set(id, peer);
    // caiu depois de aberta (troca de rede, Wi-Fi → 4G, NAT expirou): o relay cobre na hora e quem
    // oferece tenta reabrir a P2P com espera crescente; o outro lado só responde à nova oferta
    const lost = () => {
      if (peer.dead || this.peers.get(id) !== peer) return;
      peer.open = false; this.checkRelay();
      if (offerer) this.reconnect(id, peer);
    };
    const bind = (dc) => {
      peer.dc = dc;
      dc.onopen = () => { peer.open = true; this.tries.delete(id); this.checkRelay(); };
      dc.onclose = lost;
      dc.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.k === 'st') this.onState(id, m.s, false);
        else this.onMsg(id, m);
      };
    };
    if (offerer) bind(pc.createDataChannel('rx', { ordered: false, maxRetransmits: 0 }));
    else pc.ondatachannel = (e) => bind(e.channel);
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'failed' || st === 'closed') lost();
      // 'disconnected' às vezes volta sozinho: espera um pouco antes de desistir
      else if (st === 'disconnected') setTimeout(() => { if (pc.connectionState === 'disconnected') lost(); }, 3000);
    };
    // nova tentativa se não abrir a tempo (só quem oferece refaz)
    if (offerer) peer.retry = setTimeout(() => { if (!peer.open && this.peers.get(id) === peer && this.room) { this.dropPeer(id); this.connect(id); } }, P2P_TIMEOUT * 2);
    return peer;
  }
  reconnect(id, peer) {
    if (peer.reconn) return;
    peer.reconn = true;
    const n = this.tries.get(id) || 0;
    this.tries.set(id, n + 1);
    const wait = [800, 2500, 5000, 10000][Math.min(n, 3)];
    setTimeout(() => {
      if (this.peers.get(id) !== peer || !this.room?.players.some((p) => p.id === id)) return;
      this.dropPeer(id); this.connect(id);
    }, wait);
  }
  dropPeer(id) {
    const p = this.peers.get(id);
    if (!p) return;
    p.dead = true;
    clearTimeout(p.retry);
    try { p.dc && p.dc.close(); } catch { /* ok */ }
    try { p.pc.close(); } catch { /* ok */ }
    this.peers.delete(id);
  }
  async connect(id) {
    const peer = this.newPeer(id, true);
    peer.oid = Math.random().toString(36).slice(2, 10);
    try {
      await peer.pc.setLocalDescription(await peer.pc.createOffer());
      await gathered(peer.pc);
      if (this.peers.get(id) !== peer) return; // substituída enquanto juntava candidatos
      await call('signal', { ...this.auth(), to: id, data: { t: 'offer', oid: peer.oid, sdp: peer.pc.localDescription.sdp } });
    } catch (e) { console.warn('[online] oferta', e.message); }
  }
  async onSignal(from, data) {
    if (!data) return;
    try {
      if (data.t === 'offer') {
        this.dropPeer(from);
        const peer = this.newPeer(from, false);
        await peer.pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
        await peer.pc.setLocalDescription(await peer.pc.createAnswer());
        await gathered(peer.pc);
        if (this.peers.get(from) !== peer) return;
        await call('signal', { ...this.auth(), to: from, data: { t: 'answer', oid: data.oid, sdp: peer.pc.localDescription.sdp } });
      } else if (data.t === 'answer') {
        const peer = this.peers.get(from);
        if (peer && peer.offerer && peer.oid === data.oid && peer.pc.signalingState === 'have-local-offer') await peer.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
      }
    } catch (e) { console.warn('[online] sinal', e.message); }
  }

  // ---------- envio ----------
  sendState(st) {
    this.lastState = st;
    const msg = JSON.stringify({ k: 'st', s: st });
    for (const p of this.peers.values()) if (p.open) { try { p.dc.send(msg); } catch { /* ok */ } }
  }
  broadcast(m) {
    const msg = JSON.stringify(m);
    for (const p of this.peers.values()) if (p.open) { try { p.dc.send(msg); } catch { /* ok */ } }
  }
}
