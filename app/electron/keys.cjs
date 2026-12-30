// Converte a tecla pressionada na tela em um atalho global do Electron.
const NUMPAD = {
  NumpadAdd: ['numadd', 'Num +'], NumpadSubtract: ['numsub', 'Num −'],
  NumpadMultiply: ['nummult', 'Num *'], NumpadDivide: ['numdiv', 'Num /'],
  NumpadDecimal: ['numdec', 'Num ,'],
};
for (let i = 0; i <= 9; i++) NUMPAD[`Numpad${i}`] = [`num${i}`, `Num ${i}`];
const NAMED = {
  ArrowUp: ['Up', '↑'], ArrowDown: ['Down', '↓'], ArrowLeft: ['Left', '←'], ArrowRight: ['Right', '→'],
  Space: ['Space', 'Espaço'], Home: ['Home', 'Home'], End: ['End', 'End'],
  PageUp: ['PageUp', 'Page Up'], PageDown: ['PageDown', 'Page Down'],
  Insert: ['Insert', 'Insert'], ScrollLock: ['Scrolllock', 'Scroll Lock'],
};
const ALONE = new Set(['Insert', 'ScrollLock']);

function fromKey({ code = '', key = '', ctrl, alt, shift, meta }) {
  let main, alone = false;
  if (NUMPAD[code]) { main = NUMPAD[code]; alone = true; }
  else if (/^F([1-9]|1\d|2[0-4])$/.test(code)) { main = [code, code]; alone = true; }
  else if (NAMED[code]) { main = NAMED[code]; alone = ALONE.has(code); }
  else if (/^Digit\d$/.test(code)) main = [code.slice(5), code.slice(5)];
  else if (/^[a-z]$/i.test(key)) main = [key.toUpperCase(), key.toUpperCase()];
  else if (/^Key[A-Z]$/.test(code)) main = [code.slice(3), code.slice(3)];
  else if (code === 'NumpadEnter') return { error: 'O Enter do numpad não pode ser usado: o Windows não o separa do Enter comum.' };
  else return { error: 'Essa tecla não pode ser usada.' };
  if (!alone && !ctrl && !alt && !meta)
    return { error: 'Sozinha, essa tecla deixaria de funcionar nos outros programas. Use o numpad, F1 a F24 ou combine com Ctrl ou Alt.' };
  const mods = [[ctrl, 'Control', 'Ctrl'], [alt, 'Alt', 'Alt'], [shift, 'Shift', 'Shift'], [meta, 'Super', 'Win']].filter((m) => m[0]);
  return {
    accelerator: [...mods.map((m) => m[1]), main[0]].join('+'),
    keys: [...mods.map((m) => m[2]), main[1]],
  };
}
module.exports = { fromKey };
