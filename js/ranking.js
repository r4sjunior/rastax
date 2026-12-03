// Ranking global top 10 + login via Clerk (sem build: o clerk-js é carregado do Frontend API da instância).
const API = '/api/ranking';
const PENDING = 'rastax.pendingRun';
let fase = 1;               // cada fase tem o seu TOP 10
const url = (n = fase) => (n > 1 ? `${API}?fase=${n}` : API);

let clerk = null;
let ready = null;
let lastTop = [];
const listeners = new Set();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function frontendApiFrom(pk) {
  // pk_test_<base64("xxx.clerk.accounts.dev$")>
  try { return atob(pk.split('_').slice(2).join('_')).replace(/\$$/, ''); } catch { return ''; }
}

function loadScript(src, pk) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true; s.crossOrigin = 'anonymous';
    s.setAttribute('data-clerk-publishable-key', pk);
    s.onload = resolve; s.onerror = () => reject(new Error('falha ao carregar o Clerk'));
    document.head.appendChild(s);
  });
}

function emit() { listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }

export function setFase(n) {
  if (n === fase) return;
  fase = n; lastTop = [];
  emit();
}

async function fetchTop() {
  const r = await fetch(url(), { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

/** Inicializa ranking + Clerk. Nunca rejeita: sem backend o jogo segue normal. */
export function initRanking() {
  if (ready) return ready;
  ready = (async () => {
    let data;
    try { data = await fetchTop(); } catch { return { online: false }; }
    lastTop = data.top || [];
    emit();
    const pk = data.config?.publishableKey;
    const fapi = pk && frontendApiFrom(pk);
    if (!fapi) return { online: true, auth: false };
    try {
      // clerk-js v6 não traz mais as telas de login: a UI vem do pacote @clerk/ui (window.__internal_ClerkUICtor)
      await Promise.all([
        loadScript(`https://${fapi}/npm/@clerk/ui@1/dist/ui.browser.js`, pk),
        loadScript(`https://${fapi}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, pk),
      ]);
      clerk = window.Clerk;
      await clerk.load({
        ui: { ClerkUI: window.__internal_ClerkUICtor },
        appearance: { variables: { colorPrimary: '#ffc61a', colorText: '#1a1020' } },
      });
      clerk.addListener(() => { emit(); flushPending(); });
      flushPending();
      emit();
      return { online: true, auth: true };
    } catch (e) {
      console.warn('[ranking]', e);
      return { online: true, auth: false };
    }
  })();
  return ready;
}

export const onRankingChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const currentUser = () => clerk?.user || null;
export const authAvailable = () => !!clerk;
export const topCache = () => lastTop;

export function signIn() {
  if (!clerk) return;
  try { clerk.openSignIn({}); } catch (e) {
    console.warn('[ranking] modal indisponível, indo para a página de login', e);
    clerk.redirectToSignIn({ signInForceRedirectUrl: location.href, signUpForceRedirectUrl: location.href });
  }
}
export function signOut() { clerk?.signOut(); }
export function openProfile() { clerk?.openUserProfile(); }

export async function refreshTop() {
  try { const d = await fetchTop(); lastTop = d.top || []; emit(); } catch { /* offline */ }
  return lastTop;
}

// ---------- anti-fraude: ticket no começo da corrida, resultado assinado na chegada ----------
let ticket = null; // { fase, tk }
/** Pede ao servidor o ticket da corrida que está começando (sem login; falha em silêncio se offline). */
export async function startTicket(n) {
  ticket = null;
  try {
    const r = await fetch(`${API}?op=ticket&fase=${n}`, { headers: { accept: 'application/json' }, cache: 'no-store' });
    const d = await r.json();
    if (r.ok && d.ticket) ticket = { fase: n, tk: d.ticket };
  } catch { /* offline: a corrida não vai para o ranking */ }
}
// na chegada: o servidor confere o tempo e devolve o resultado assinado
async function stampRun(run) {
  if (!ticket || ticket.fase !== run.fase) return null;
  const tk = ticket.tk; ticket = null;
  try {
    const r = await fetch(`${API}?op=stamp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket: tk, time: run.time }) });
    const d = await r.json().catch(() => ({}));
    return r.ok && d.stamp ? d.stamp : { error: d.error || 'HTTP ' + r.status };
  } catch { return null; }
}

/**
 * Envia uma corrida. Sem login, guarda para enviar assim que o jogador entrar.
 * Retorna { status: 'saved'|'pending'|'offline'|'error', ... }.
 */
export async function submitRun(run) {
  await initRanking();
  if (!clerk) return { status: 'offline' };
  // o resultado é carimbado pelo servidor já na chegada (vale mesmo se o login vier depois)
  if (!run.stamp) {
    const st = await stampRun(run);
    if (!st) return { status: 'error', error: 'Sem conexão com o ranking nesta corrida.' };
    if (st.error) return { status: 'error', error: st.error };
    run = { ...run, stamp: st };
  }
  if (!clerk.user) {
    try { sessionStorage.setItem(PENDING, JSON.stringify(run)); } catch { /* sem storage */ }
    return { status: 'pending' };
  }
  try {
    const token = await clerk.session.getToken();
    const r = await fetch(url(run.fase || 1), { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(run) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return { status: 'error', error: d.error || 'HTTP ' + r.status };
    if ((run.fase || 1) === fase) lastTop = d.top || lastTop;
    emit();
    return { status: 'saved', ...d };
  } catch (e) {
    return { status: 'error', error: String(e.message || e) };
  }
}

let flushing = false;
async function flushPending() {
  if (flushing || !clerk?.user) return;
  let run = null;
  try { run = JSON.parse(sessionStorage.getItem(PENDING) || 'null'); } catch { /* ok */ }
  if (!run) return;
  flushing = true;
  try { sessionStorage.removeItem(PENDING); } catch { /* ok */ }
  const res = await submitRun(run);
  flushing = false;
  listeners.forEach((fn) => { try { fn(res); } catch { /* ok */ } });
}

export function hasPending() {
  try { return !!sessionStorage.getItem(PENDING); } catch { return false; }
}

/** Renderiza a lista top 10 dentro de `el`. */
export function renderBoard(el, fmt) {
  const me = clerk?.user?.id;
  if (!lastTop.length) { el.innerHTML = '<li class="empty">Ninguém no ranking ainda. Seja o primeiro!</li>'; return; }
  el.innerHTML = lastTop.map((r) => `
    <li class="${r.id === me ? 'me' : ''}">
      <span class="pos p${r.pos}">${r.pos}</span>
      ${r.avatar ? `<img src="${esc(r.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<i class="noav"></i>'}
      <span class="nm">${esc(r.name)}</span>
      ${r.rank ? `<span class="rk r${esc(r.rank)}">${esc(r.rank)}</span>` : ''}
      <b class="tm">${fmt(r.time)}</b>
    </li>`).join('');
}
