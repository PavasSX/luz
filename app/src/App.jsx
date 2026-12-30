import { useEffect, useRef, useState } from 'react';
import { lightOf, brightnessOf, rgb, SCENES, sceneColor, sceneActive } from './light.js';
import Settings from './Settings.jsx';

const api = window.luz;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const Icon = ({ d, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const POWER = 'M12 3v8M6.3 6.8a8 8 0 1 0 11.4 0';
const SLIDERS = 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5M8 14.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5';
const SUN = 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2.5v1.5M12 20v1.5M2.5 12H4M20 12h1.5M5.3 5.3l1 1M17.7 17.7l1 1M5.3 18.7l1-1M17.7 6.3l1-1';

export const Keys = ({ keys }) => <span className="keys">{keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>;

/** Arrastar com captura do ponteiro; entrega a posicao relativa ao elemento. */
function useDrag(onMove) {
  const at = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    onMove((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  return {
    onPointerDown: (e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); at(e); } },
    onPointerMove: (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e); },
  };
}

function Brightness({ value, onChange, disabled }) {
  const drag = useDrag((x) => onChange(clamp(Math.round(x * 100), 1, 100)));
  const onKeyDown = (e) => {
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (step) { e.preventDefault(); onChange(clamp(value + step, 1, 100)); }
  };
  return (
    <div className="bright" role="slider" tabIndex={disabled ? -1 : 0} aria-label="Brilho" aria-valuemin={1}
      aria-valuemax={100} aria-valuenow={Math.round(value)} aria-disabled={disabled}
      onKeyDown={onKeyDown} {...drag}>
      <div className="bright-fill" style={{ width: `${value}%` }} />
      <span className="bright-icon"><Icon d={SUN} size={22} /></span>
      <span className="bright-value">{Math.round(value)}%</span>
    </div>
  );
}

/** Disco de cor. No branco, sobe para frio e desce para quente. */
function Disc({ s, onChange, disabled }) {
  const colour = s.mode === 'colour';
  const drag = useDrag((px, py) => {
    const x = px * 2 - 1, y = py * 2 - 1;
    if (!colour) return onChange({ temp: clamp((1 - y / 0.8) * 50, 0, 100) });
    const hue = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
    onChange({ hue: Math.min(359, hue), sat: clamp(Math.hypot(x, y) / 0.86, 0, 1) * 100 });
  });
  const a = s.hue * Math.PI / 180, r = s.sat / 100 * 0.86;
  const x = colour ? Math.sin(a) * r : 0;
  const y = colour ? -Math.cos(a) * r : (1 - s.temp / 50) * 0.8;
  const onKeyDown = (e) => {
    const step = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!step) return;
    e.preventDefault();
    if (colour) onChange({ hue: Math.min(359, (s.hue + step[0] * 6 + 360) % 360), sat: clamp(s.sat + step[1] * 5, 0, 100) });
    else onChange({ temp: clamp(s.temp + (step[0] + step[1]) * 5, 0, 100) });
  };
  return (
    <div className="disc-row">
      <div className={`disc ${colour ? 'disc-colour' : 'disc-white'}`} role="slider" tabIndex={disabled ? -1 : 0}
        aria-label={colour ? 'Cor' : 'Tom do branco'} aria-valuemin={0} aria-valuemax={colour ? 359 : 100}
        aria-valuenow={Math.round(colour ? s.hue : s.temp)} aria-disabled={disabled} onKeyDown={onKeyDown} {...drag}>
        <span className="picker" style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%`, background: rgb(lightOf(s)) }} />
      </div>
    </div>
  );
}

function Lamp({ s, onToggle }) {
  const ref = useRef(null), first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // o toque no interruptor balanca a luminaria uma vez
    ref.current.animate([0, 1.5, -1.1, 0.7, -0.3, 0].map((d) => ({ transform: `rotate(${d}deg)` })),
      { duration: 2200, easing: 'ease-in-out' });
  }, [s.on]);
  return (
    <div className="pendant" ref={ref}>
      <span className="cord" /><span className="cap" />
      <button className="globe" onClick={onToggle} disabled={!s.ready} aria-label={s.on ? 'Desligar a luz' : 'Ligar a luz'}>
        <span className="glass-off" /><span className="glass-on" /><span className="shine" />
      </button>
    </div>
  );
}

export default function App() {
  const [s, setS] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api.onState(setS);
    api.onSettings(setCfg);
    api.get().then((r) => { setS(r.state); setCfg(r.settings); });
  }, []);
  if (!s || !cfg) return null;

  const lit = s.on && s.ready;
  const level = brightnessOf(s);
  const change = (patch) => s.ready && api.change(patch);
  const toggle = () => change({ on: !s.on });
  const status = s.message || (!s.ready ? 'Conectando…' : s.on ? `Acesa em ${Math.round(level)}%` : 'Apagada');

  return (
    <main className={`room ${lit ? 'lit' : ''}`}
      style={{ '--light': lightOf(s).join(' '), '--glow': lit ? 0.3 + 0.7 * (level / 100) : 0, '--globe': lit ? 0.8 + 0.2 * (level / 100) : 0 }}>
      <div className="wall-light" /><div className="floor" /><div className="floor-light" />
      <header className="drag" />

      <section className="scene">
        <Lamp s={s} onToggle={toggle} />
        <div className="title">
          <h1>{cfg.name}</h1>
          <p className={s.message ? 'problem' : ''} role="status">{status}</p>
        </div>
        <button className="power" onClick={toggle} disabled={!s.ready}>
          <Icon d={POWER} size={20} />{s.on ? 'Desligar' : 'Ligar'}
          {cfg.shortcuts.toggle && !cfg.errors.toggle && <Keys keys={cfg.shortcuts.toggle} />}
        </button>
      </section>

      <div className="window-buttons">
        <button aria-label="Minimizar" title="Minimizar" onClick={() => api.window('minimize')}><Icon d="M6 12h12" size={16} /></button>
        <button aria-label="Fechar" title="Fechar" onClick={() => api.window('close')}><Icon d="M7 7l10 10M17 7L7 17" size={16} /></button>
      </div>

      <aside className="panel">
        {open ? <Settings cfg={cfg} onBack={() => setOpen(false)} /> : (
          <div className="page" key="controls">
            <div className="panel-head">
              <h2>Brilho</h2>
              <button className="icon-button" aria-label="Ajustes" title="Ajustes" onClick={() => setOpen(true)}><Icon d={SLIDERS} size={20} /></button>
            </div>
            <div className={`controls ${s.ready ? '' : 'off'}`}>
              <Brightness value={level} disabled={!s.ready} onChange={(v) => change({ brightness: v })} />
              <div className="segmented" data-mode={s.mode}>
                {[['white', 'Branco'], ['colour', 'Cor']].map(([m, label]) => (
                  <button key={m} aria-pressed={s.mode === m} disabled={!s.ready} onClick={() => change({ mode: m })}>{label}</button>
                ))}
              </div>
              <Disc s={s} disabled={!s.ready} onChange={change} />
              <div className="scenes">
                {SCENES.map((sc) => (
                  <button key={sc.name} aria-pressed={sceneActive(s, sc)} disabled={!s.ready} onClick={() => change(sc.patch)}>
                    <span style={{ '--c': sceneColor(sc), '--o': 0.35 + 0.65 * (sc.patch.brightness / 100) }} />{sc.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </aside>
    </main>
  );
}
