// Preferências do jogador (painel CONFIGURAÇÕES), salvas no localStorage.
// A qualidade gráfica continua em js/quality.js (chave própria); aqui fica o resto.
const KEY = 'rastax.config';

export const DEFAULTS = {
  geral: 100,      // volume geral (%)
  musica: 100,     // volume da música (%)
  efeitos: 100,    // volume dos efeitos (%)
  sens: 100,       // sensibilidade da câmera (%): mouse, toque e analógico
  invY: false,     // inverter o eixo vertical da câmera
  tremor: true,    // tremor de câmera e luz pulsando na batida
  fps: false,      // medidor de FPS na tela
  vibrar: true,    // vibração no celular (Android)
  botoes: 100,     // tamanho dos botões de toque (%)
};
// limites dos controles deslizantes (o que vier do storage fora disso é corrigido)
export const RANGES = { geral: [0, 100], musica: [0, 100], efeitos: [0, 100], sens: [30, 250], botoes: [80, 140] };

export function loadSettings() {
  let v = {};
  try { v = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { v = {}; }
  const out = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) {
    if (!(k in v)) continue;
    if (typeof DEFAULTS[k] === 'boolean') out[k] = !!v[k];
    else if (Number.isFinite(Number(v[k]))) { const [a, b] = RANGES[k]; out[k] = Math.min(b, Math.max(a, Math.round(Number(v[k])))); }
  }
  return out;
}
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sem storage: vale só nesta sessão */ } }
