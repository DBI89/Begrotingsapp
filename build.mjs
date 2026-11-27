// Bundelt de app (inclusief SheetJS) tot één zelfstandig HTML-bestand: dist/begrotingsapp.html
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const result = await build({
  entryPoints: ['src/app/main.js'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome110', 'edge110'],
  minify: process.env.DEBUG ? false : true,
  write: false,
  logLevel: 'warning',
});

const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = await readFile('src/app/styles.css', 'utf8');
const template = await readFile('src/app/index.html', 'utf8');
const html = template
  .replace('<!--APP_CSS-->', () => `<style>\n${css}\n</style>`)
  .replace('<!--APP_JS-->', () => `<script>\n${js}\n</script>`);

await mkdir('dist', { recursive: true });
await writeFile('dist/begrotingsapp.html', html);
console.log(`dist/begrotingsapp.html (${Math.round(html.length / 1024)} kB)`);
