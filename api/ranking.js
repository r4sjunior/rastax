// Ranking global (top 10) — Vercel Function.
// GET  /api/ranking[?fase=N]  → { top: [...], config: { publishableKey } }
// POST /api/ranking[?fase=N]  → envia um tempo (requer sessão Clerk no header Authorization: Bearer <token>)
// A fase 1 usa as chaves antigas (o ranking de antes continua valendo); as outras têm sufixo :fN.
// Fases refeitas (história, desafios e bônus) usam ids novos 101–121 (sufixo :f101…:f121), então os tempos
// antigos (1–20) ficam guardados sem se misturar com os percursos novos.
// Ranking zerado de novo (fases com letras CRYPTORASTAS, pontos e desafios novos): ids 201–221.
// Os ids 101–121 continuam aceitos e guardados, só não aparecem mais no jogo.
import { createClerkClient, verifyToken } from '@clerk/backend';
import { Redis } from '@upstash/redis';

const FASES = 20;      // ids antigos
const FASES_V2 = 21;   // ids novos: 101–120 (fases) e 121 (bônus Alto Dourado)
const FASES_V3 = 21;   // ids atuais: 201–220 (fases) e 221 (bônus)
const sfx = (f) => (f > 1 ? `:f${f}` : '');
const BOARD = (f) => `rastax:rank:v1${sfx(f)}`;            // ZSET: membro = userId, score = tempo (menor é melhor)
const USER = (id, f) => `rastax:user:${id}${sfx(f)}`;      // HASH com nome, avatar e detalhes da melhor corrida
function faseOf(request, body) {
  const q = Number(new URL(request.url).searchParams.get('fase'));
  const n = Math.round(Number(body?.fase) || q || 1);
  if (n >= 101 && n <= 100 + FASES_V2) return n;
  if (n >= 201 && n <= 200 + FASES_V3) return n;
  return Math.min(FASES, Math.max(1, n));
}
const LIMIT = (id) => `rastax:rl:${id}`;   // trava anti-spam
const TOP_N = 10;
const MIN_TIME = 20;                       // segundos — abaixo disso não é uma corrida plausível
const MAX_TIME = 60 * 60;

const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY || '';
const secretKey = process.env.CLERK_SECRET_KEY || '';

let redis = null;
function db() {
  if (redis) return redis;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Redis não configurado (KV_REST_API_URL / KV_REST_API_TOKEN).');
  redis = new Redis({ url, token });
  return redis;
}

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...extra } });

async function readTop(f) {
  const r = db();
  const rows = await r.zrange(BOARD(f), 0, TOP_N - 1, { withScores: true }); // [id, score, id, score, ...]
  const ids = [];
  for (let i = 0; i < rows.length; i += 2) ids.push({ id: String(rows[i]), time: Number(rows[i + 1]) });
  if (!ids.length) return [];
  const p = r.pipeline();
  ids.forEach(({ id }) => p.hgetall(USER(id, f)));
  const infos = await p.exec();
  return ids.map(({ id, time }, i) => {
    const u = infos[i] || {};
    return { pos: i + 1, id, time, name: u.name || 'Rasta', avatar: u.avatar || '', seeds: Number(u.seeds) || 0, rank: u.rank || '' };
  });
}

export async function GET(request) {
  try {
    const top = await readTop(faseOf(request));
    return json({ top, config: { publishableKey } }, 200, { 'cache-control': 'public, s-maxage=10, stale-while-revalidate=30' });
  } catch (e) {
    return json({ top: [], config: { publishableKey }, error: String(e.message || e) }, 200, { 'cache-control': 'no-store' });
  }
}

export async function POST(request) {
  if (!secretKey) return json({ error: 'Clerk não configurado no servidor.' }, 503);
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Faça login para entrar no ranking.' }, 401);

  // 1) valida a sessão do Clerk
  let userId;
  try {
    const origin = request.headers.get('origin');
    const res = await verifyToken(token, { secretKey, ...(origin ? { authorizedParties: [origin] } : {}) });
    const claims = res && 'data' in res ? res.data : res;
    if (res?.errors?.length || !claims?.sub) throw new Error('token inválido');
    userId = claims.sub;
  } catch {
    return json({ error: 'Sessão inválida. Entre de novo.' }, 401);
  }

  // 2) valida a corrida
  let body;
  try { body = await request.json(); } catch { return json({ error: 'JSON inválido.' }, 400); }
  const time = Math.round(Number(body?.time) * 100) / 100;
  const seeds = Math.max(0, Math.min(999, Math.floor(Number(body?.seeds) || 0)));
  const rank = ['S', 'A', 'B', 'C'].includes(body?.rank) ? body.rank : '';
  if (!Number.isFinite(time) || time < MIN_TIME || time > MAX_TIME) return json({ error: 'Tempo fora do permitido.' }, 422);
  const f = faseOf(request, body);

  try {
    const r = db();
    // anti-spam: no máximo um envio a cada 10s por usuário
    const ok = await r.set(LIMIT(userId), 1, { nx: true, ex: 10 });
    if (!ok) return json({ error: 'Calma! Tente de novo em alguns segundos.' }, 429);

    // 3) dados públicos do jogador vindos do Clerk (nunca do cliente)
    const clerk = createClerkClient({ secretKey, publishableKey });
    const u = await clerk.users.getUser(userId);
    const name = (u.username || [u.firstName, u.lastName].filter(Boolean).join(' ') || 'Rasta').slice(0, 24);

    const prev = await r.zscore(BOARD(f), userId);
    const improved = prev == null || time < Number(prev);
    const p = r.pipeline();
    p.hset(USER(userId, f), improved
      ? { name, avatar: u.imageUrl || '', seeds, rank, at: Date.now() }
      : { name, avatar: u.imageUrl || '' });
    if (improved) p.zadd(BOARD(f), { score: time, member: userId });
    await p.exec();

    const best = improved ? time : Number(prev);
    const position = (await r.zrank(BOARD(f), userId)) + 1;
    return json({ improved, best, position, fase: f, top: await readTop(f) });
  } catch (e) {
    return json({ error: 'Falha ao salvar: ' + String(e.message || e) }, 500);
  }
}
