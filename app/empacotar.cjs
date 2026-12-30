// Gera ../programa/Luz.exe
const { rm, cp } = require('node:fs/promises');
const path = require('node:path');
(async () => {
  const { packager } = await import('@electron/packager');
  const [out] = await packager({
    dir: __dirname, out: path.join(__dirname, 'build'), overwrite: true, name: 'Luz',
    platform: 'win32', arch: 'x64', asar: true, icon: path.join(__dirname, 'electron', 'icon.ico'),
    ignore: [/^\/(src|build|node_modules)($|\/)/, /^\/(index\.html|vite\.config\.js|empacotar\.cjs|package-lock\.json|\.gitignore)$/],
  });
  const target = path.join(__dirname, '..', 'programa');
  await rm(target, { recursive: true, force: true });
  await cp(out, target, { recursive: true });
  await rm(path.join(__dirname, 'build'), { recursive: true, force: true });
  console.log('Pronto:', path.join(target, 'Luz.exe'));
})().catch((e) => { console.error(e); process.exit(1); });
