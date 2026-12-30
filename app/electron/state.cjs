// Traduz os campos da lampada (DPs) para valores faceis de usar na tela.
const POWER = '20', MODE = '21', BRIGHT = '22', TEMP = '23', COLOUR = '24';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const hex = (v) => Math.round(v).toString(16).padStart(4, '0');
const toBright = (p) => clamp(Math.round(10 + p * 9.9), 10, 1000);

const initial = () => ({
  on: false, mode: 'white', white: 100, temp: 0, hue: 30, sat: 100, val: 100,
  ready: false, message: '',
});

function applyDps(state, dps) {
  const s = { ...state, ready: true, message: '' };
  if (POWER in dps) s.on = !!dps[POWER];
  if (MODE in dps) s.mode = dps[MODE] === 'colour' ? 'colour' : 'white';
  if (BRIGHT in dps) s.white = clamp((dps[BRIGHT] - 10) / 9.9, 1, 100);
  if (TEMP in dps) s.temp = clamp(dps[TEMP] / 10, 0, 100);
  if (/^[0-9a-f]{12}$/i.test(dps[COLOUR] ?? '')) {
    const [h, sat, v] = [0, 4, 8].map((i) => parseInt(dps[COLOUR].slice(i, i + 4), 16));
    Object.assign(s, { hue: h % 360, sat: clamp(sat / 10, 0, 100), val: clamp(v / 10, 1, 100) });
  }
  return s;
}

/** Aplica um pedido da tela. Devolve o novo estado e o que enviar a lampada. */
function change(state, patch) {
  const s = { ...state };
  const num = (k, lo, hi) => {
    if (!Number.isFinite(patch[k])) return false;
    s[k] = clamp(patch[k], lo, hi);
    return true;
  };
  if (typeof patch.on === 'boolean') s.on = patch.on;
  if ((patch.mode === 'white' || patch.mode === 'colour') && patch.mode !== s.mode) {
    // trocar de modo mantem o mesmo brilho
    if (patch.mode === 'colour') s.val = s.white; else s.white = s.val;
    s.mode = patch.mode;
  }
  const light = [num('temp', 0, 100), num('hue', 0, 359), num('sat', 0, 100)].some(Boolean) || !!patch.mode;
  let bright = false;
  if (Number.isFinite(patch.brightness)) {
    s[s.mode === 'colour' ? 'val' : 'white'] = clamp(patch.brightness, 1, 100);
    bright = true;
  }
  if ((light || bright) && patch.on === undefined) s.on = true;

  const dps = {};
  if (s.on !== state.on || patch.on !== undefined) dps[POWER] = s.on;
  if (light) dps[MODE] = s.mode;
  if (light || bright) {
    if (s.mode === 'colour') dps[COLOUR] = hex(s.hue) + hex(s.sat * 10) + hex(s.val * 10);
    else {
      dps[BRIGHT] = toBright(s.white);
      if (light) dps[TEMP] = Math.round(s.temp * 10);
    }
  }
  return { state: s, dps };
}

const brightnessOf = (s) => (s.mode === 'colour' ? s.val : s.white);

module.exports = { initial, applyDps, change, brightnessOf };
