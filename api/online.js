// Salas do modo online (até 5 jogadores) — Vercel Function + Upstash Redis.
// O servidor só cuida de sala, presença, sinalização WebRTC e resultados; as posições
// em tempo real vão direto entre os navegadores (data channel). Se o P2P falhar com
// alguém, o cliente manda a posição junto do "poll" (relay) num ritmo menor.
//
// POST /api/online  { op, ... }
//   create { name, char }                  → { code, pid, secret, room }
//   join   { code, name, char }            → { pid, secret, room }
//   poll   { code, pid, secret, char?, st? } → { room, msgs, states, now }
//   signal { code, pid, secret, to, data } → { ok }
//   config { code, pid, secret, fase }     (só o dono da sala)
//   start  { code, pid, secret }           (só o dono) → corrida começa em 6 s
//   lobby  { code, pid, secret }           (só o dono) → volta para a sala
//   finish { code, pid, secret, race, time }
//   leave  { code, pid, secret }
import { Redis } from '@upstash/redis';

const MAX_PLAYERS = 5;
const TTL = 60 * 60;          // sala some depois de 1 h sem uso
const STALE = 45000;          // jogador some se ficar 45 s sem poll (celular lento montando a fase)
const START_DELAY = 6000;     // contagem regressiva
const ROOM = (c) => `rastax:room:${c}`;
const INBOX = (c, p) => `rastax:sig:${c}:${p}`;
const FASES = 24;             // 20 fases + bônus Alto Dourado (n 21) + fases de deslize 22–23 + BLOCKCHAIN (n 24) (o cliente só deixa o dono escolher o bônus se tiver liberado)

let redis = null;
function db() {
  if (redis) return redis;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Redis não configurado (KV_REST_API_URL / KV_REST_API_TOKEN).');
  redis = new Redis({ url, token });
  return redis;
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randStr(n, alpha = ALPHA) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  let s = '';
  for (const x of b) s += alpha[x % alpha.length];
  return s;
}
const cleanName = (s) => String(s || '').replace(/[<>&"'\u0000-\u001f]/g, '').trim().slice(0, 16) || 'Rasta';
const cleanChar = (c) => (/^rasta0[1-8]$/.test(c) ? c : 'rasta01');
const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// lê a sala inteira: meta, jogadores, chegadas e estados de relay
async function load(r, code) {
  const h = await r.hgetall(ROOM(code));
  if (!h || !h.meta) return null;
  const room = { code, meta: h.meta, players: {}, fins: {}, states: {} };
  for (const [k, v] of Object.entries(h)) {
    if (k.startsWith('p:')) room.players[k.slice(2)] = v;
    else if (k.startsWith('f:')) room.fins[k.slice(2)] = v;
    else if (k.startsWith('s:')) room.states[k.slice(2)] = v;
  }
  return room;
}

// visão pública (sem os segredos)
function view(room) {
  const m = room.meta;
  const players = Object.entries(room.players)
    .map(([id, p]) => {
      const f = room.fins[id];
      return { id, name: p.name, char: p.char, slot: p.slot, host: id === m.host, joined: p.joined, finish: f && f.race === m.race ? f.time : null };
    })
    .sort((a, b) => a.slot - b.slot);
  return { code: room.code, host: m.host, fase: m.fase, status: m.status, race: m.race, startAt: m.startAt, players };
}

// remove quem sumiu e passa a sala adiante se o dono saiu
async function prune(r, room, now) {
  const gone = Object.entries(room.players).filter(([, p]) => now - p.seen > STALE).map(([id]) => id);
  if (!gone.length && room.players[room.meta.host]) return room;
  const p = r.pipeline();
  for (const id of gone) { delete room.players[id]; delete room.states[id]; p.hdel(ROOM(room.code), `p:${id}`, `s:${id}`, `f:${id}`); p.del(INBOX(room.code, id)); }
  const left = Object.entries(room.players).sort((a, b) => a[1].joined - b[1].joined);
  if (!left.length) { p.del(ROOM(room.code)); await p.exec(); return null; }
  if (!room.players[room.meta.host]) { room.meta.host = left[0][0]; p.hset(ROOM(room.code), { meta: room.meta }); }
  await p.exec();
  return room;
}

function auth(room, pid, secret) {
  const pl = room && room.players[pid];
  return pl && pl.secret === secret ? pl : null;
}

export async function POST(request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'JSON inválido.' }, 400); }
  const op = b?.op;
  const now = Date.now();
  try {
    const r = db();

    if (op === 'create') {
      const pid = randStr(10), secret = randStr(20);
      const fase = Math.min(FASES, Math.max(1, Math.round(num(b.fase, 1))));
      for (let i = 0; i < 6; i++) {
        const code = randStr(4);
        const meta = { host: pid, fase, status: 'lobby', race: 0, startAt: 0, created: now };
        const ok = await r.hsetnx(ROOM(code), 'meta', meta);
        if (!ok) continue;
        const player = { name: cleanName(b.name), char: cleanChar(b.char), secret, slot: 0, joined: now, seen: now };
        const p = r.pipeline();
        p.hset(ROOM(code), { [`p:${pid}`]: player });
        p.expire(ROOM(code), TTL);
        await p.exec();
        const room = { code, meta, players: { [pid]: player }, fins: {}, states: {} };
        return json({ code, pid, secret, room: view(room), now });
      }
      return json({ error: 'Não deu para criar a sala, tente de novo.' }, 503);
    }

    const code = cleanCode(b.code);
    if (code.length !== 4) return json({ error: 'Código da sala inválido.' }, 400);
    let room = await load(r, code);
    if (room) room = await prune(r, room, now);
    if (!room) return json({ error: 'Sala não encontrada (ou já fechou).' }, 404);

    if (op === 'join') {
      const n = Object.keys(room.players).length;
      if (n >= MAX_PLAYERS) return json({ error: `Sala cheia (máximo ${MAX_PLAYERS}).` }, 409);
      if (room.meta.status === 'race') return json({ error: 'Corrida em andamento — espere acabar e tente de novo.' }, 409);
      const used = new Set(Object.values(room.players).map((p) => p.slot));
      let slot = 0;
      while (used.has(slot)) slot++;
      const pid = randStr(10), secret = randStr(20);
      const player = { name: cleanName(b.name), char: cleanChar(b.char), secret, slot, joined: now, seen: now };
      const p = r.pipeline();
      p.hset(ROOM(code), { [`p:${pid}`]: player });
      p.expire(ROOM(code), TTL);
      await p.exec();
      room.players[pid] = player;
      return json({ pid, secret, room: view(room), now });
    }

    const pid = String(b.pid || '');
    const me = auth(room, pid, String(b.secret || ''));
    if (!me) return json({ error: 'Você não está nesta sala.' }, 403);
    const isHost = room.meta.host === pid;

    if (op === 'poll') {
      me.seen = now;
      if (b.char) me.char = cleanChar(b.char);
      const p = r.pipeline();
      p.hset(ROOM(code), { [`p:${pid}`]: me, ...(b.st ? { [`s:${pid}`]: { ...b.st, t: now } } : {}) });
      p.expire(ROOM(code), TTL);
      p.lrange(INBOX(code, pid), 0, -1);
      p.del(INBOX(code, pid));
      const res = await p.exec();
      const msgs = res[2] || [];
      // estados de relay recentes dos outros (só de quem está mandando por aqui)
      const states = {};
      for (const [id, st] of Object.entries(room.states)) if (id !== pid && now - st.t < 3000) states[id] = st;
      return json({ room: view(room), msgs, states, now });
    }

    if (op === 'signal') {
      const to = String(b.to || '');
      if (!room.players[to]) return json({ error: 'Jogador não está na sala.' }, 404);
      const raw = JSON.stringify(b.data || null);
      if (raw.length > 12000) return json({ error: 'Sinal grande demais.' }, 413);
      const p = r.pipeline();
      p.rpush(INBOX(code, to), { from: pid, data: b.data });
      p.expire(INBOX(code, to), 120);
      await p.exec();
      return json({ ok: true });
    }

    if (op === 'config' || op === 'start' || op === 'lobby') {
      if (!isHost) return json({ error: 'Só o dono da sala pode fazer isso.' }, 403);
      const m = room.meta;
      if (op === 'config') {
        if (m.status !== 'lobby') return json({ error: 'Espere a corrida acabar.' }, 409);
        m.fase = Math.min(FASES, Math.max(1, Math.round(num(b.fase, m.fase))));
      } else if (op === 'start') {
        if (m.status === 'race' && now < m.startAt) return json({ room: view(room), now });
        m.status = 'race'; m.race += 1; m.startAt = now + START_DELAY;
      } else {
        m.status = 'lobby';
      }
      await r.hset(ROOM(code), { meta: m });
      return json({ room: view(room), now });
    }

    if (op === 'finish') {
      const m = room.meta;
      const claimed = Math.round(num(b.time) * 100) / 100;
      // o relógio do servidor manda: o tempo não passa do decorrido e não fica mais de 3 s abaixo dele
      // (folga da latência). Antes só o limite de cima era checado e dava para mandar um tempo menor.
      const elapsed = (now - m.startAt) / 1000;
      if (m.status !== 'race' || num(b.race) !== m.race || !(claimed > 5) || claimed > elapsed + 2) return json({ error: 'Chegada inválida.' }, 422);
      const time = Math.round(Math.max(claimed, elapsed - 3) * 100) / 100;
      if (!room.fins[pid] || room.fins[pid].race !== m.race) {
        room.fins[pid] = { race: m.race, time };
        await r.hset(ROOM(code), { [`f:${pid}`]: room.fins[pid] });
      }
      // todos chegaram → sala volta para o lobby sozinha
      const all = Object.keys(room.players).every((id) => room.fins[id] && room.fins[id].race === m.race);
      if (all) { m.status = 'lobby'; await r.hset(ROOM(code), { meta: m }); }
      return json({ room: view(room), now });
    }

    if (op === 'leave') {
      delete room.players[pid];
      const p = r.pipeline();
      p.hdel(ROOM(code), `p:${pid}`, `s:${pid}`, `f:${pid}`);
      p.del(INBOX(code, pid));
      await p.exec();
      await prune(r, room, now);
      return json({ ok: true });
    }

    return json({ error: 'Operação desconhecida.' }, 400);
  } catch (e) {
    return json({ error: 'Falha no servidor: ' + String(e.message || e) }, 500);
  }
}
