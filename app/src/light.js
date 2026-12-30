const WARM = [255, 184, 96], COLD = [214, 232, 255];

export function hsv(h, s, v = 1) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}
export const white = (t) => WARM.map((a, i) => Math.round(a + (COLD[i] - a) * (t / 100)));
export const lightOf = (s) => (s.mode === 'colour' ? hsv(s.hue, s.sat / 100) : white(s.temp));
export const brightnessOf = (s) => (s.mode === 'colour' ? s.val : s.white);
export const rgb = (c) => `rgb(${c.join(' ')})`;

export const SCENES = [
  { name: 'Ler', patch: { mode: 'white', temp: 55, brightness: 100 } },
  { name: 'Relaxar', patch: { mode: 'white', temp: 0, brightness: 45 } },
  { name: 'Cinema', patch: { mode: 'colour', hue: 255, sat: 80, brightness: 25 } },
  { name: 'Dormir', patch: { mode: 'colour', hue: 16, sat: 95, brightness: 8 } },
];
export const sceneColor = ({ patch: p }) => rgb(p.mode === 'colour' ? hsv(p.hue, p.sat / 100) : white(p.temp));
export function sceneActive(s, { patch: p }) {
  const near = (a, b) => Math.abs(a - b) < 1.5;
  return s.on && s.mode === p.mode && near(brightnessOf(s), p.brightness)
    && (p.mode === 'white' ? near(s.temp, p.temp) : near(s.hue, p.hue) && near(s.sat, p.sat));
}
