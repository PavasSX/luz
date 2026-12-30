import { useEffect, useRef, useState } from 'react';
import { Icon, Keys } from './App.jsx';

const api = window.luz;
const ROWS = [['toggle', 'Ligar ou desligar'], ['brighter', 'Mais brilho'], ['dimmer', 'Menos brilho']];
const MODIFIERS = ['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'];

function Field({ label, value, onSave }) {
  const [text, setText] = useState(value), [bad, setBad] = useState(false);
  useEffect(() => setText(value), [value]);
  const save = async () => { if (text !== value) setBad(!(await onSave(text))); };
  return (
    <label className="row">
      <span>{label}</span>
      <input value={text} aria-invalid={bad} spellCheck={false} maxLength={24}
        onChange={(e) => { setText(e.target.value); setBad(false); }}
        onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </label>
  );
}

export default function Settings({ cfg, onBack }) {
  const [active, setActive] = useState(null);
  const [badFile, setBadFile] = useState(false);
  const current = useRef(null);
  const stop = () => {
    if (current.current) { current.current = null; setActive(null); api.capture(false); }
  };
  const start = (action) => { current.current = action; setActive(action); api.capture(true); };

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat || MODIFIERS.includes(e.key)) return;
      if (e.key === 'Escape') return stop();
      const clear = e.code === 'Backspace' || e.code === 'Delete';
      current.current = null;
      setActive(null);
      api.setShortcut(active, clear ? null
        : { code: e.code, key: e.key, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey });
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', stop);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('blur', stop); };
  }, [active]);
  useEffect(() => stop, []);

  const usesNumpad = ROWS.some(([a]) => cfg.shortcuts[a]?.at(-1).startsWith('Num '));
  return (
    <div className="page" key="settings">
      <div className="panel-head">
        <button className="icon-button back" aria-label="Voltar" title="Voltar" onClick={onBack}><Icon d="M14.5 5.5L8 12l6.5 6.5" size={22} /></button>
        <h2>Ajustes</h2>
      </div>
      <div className="scroll">
        <h3>Atalhos</h3>
        <div className="group">
          {ROWS.map(([action, label]) => (
            <div className="row-wrap" key={action}>
              <div className="row">
                <span>{label}</span>
                <button className={`shortcut ${active === action ? 'listening' : ''}`} aria-label={`Trocar atalho: ${label}`}
                  onClick={() => (active === action ? stop() : start(action))}>
                  {active === action ? 'Aperte uma tecla' : cfg.shortcuts[action] ? <Keys keys={cfg.shortcuts[action]} /> : 'Definir'}
                </button>
              </div>
              {cfg.errors[action] && active !== action && <p className="problem">{cfg.errors[action]}</p>}
            </div>
          ))}
        </div>
        <p className="hint">
          {active ? 'Esc cancela. Delete remove o atalho.'
            : usesNumpad ? 'Deixe o Num Lock ligado. Com o Luz aberto, a tecla escolhida não digita o número.'
              : 'Clique para trocar. Uma tecla só do numpad também vale.'}
        </p>

        <h3>Geral</h3>
        <div className="group">
          <Field label="Nome" value={cfg.name} onSave={(v) => api.setSetting('name', v)} />
          <Field label="IP da lâmpada" value={cfg.ip} onSave={(v) => api.setSetting('ip', v)} />
          <label className="row">
            <span>Abrir com o Windows</span>
            <input type="checkbox" role="switch" className="switch" checked={cfg.autostart}
              onChange={(e) => api.setSetting('autostart', e.target.checked)} />
          </label>
          {!cfg.hasKey && (
            <button className="row action" onClick={async () => setBadFile(!(await api.chooseKeyFile()))}>Escolher devices.json</button>
          )}
        </div>
        {badFile && <p className="hint problem">Esse arquivo não tem a chave da lâmpada. Gere outro com o ObterChave.bat.</p>}
        <p className="hint">Fechar a janela mantém o Luz ao lado do relógio, com os atalhos ativos.</p>
        <button className="quit" onClick={() => api.window('quit')}>Sair do Luz</button>
      </div>
    </div>
  );
}
