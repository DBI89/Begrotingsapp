// Maakt de proefversie voor Claude: pagina zonder eigen html/head/body-tags plus het VBG-voorbeeld.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';

const html = await readFile('dist/begrotingsapp.html', 'utf8');
const title = html.match(/<title>[\s\S]*?<\/title>/)[0];
const head = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'))
  .replace(/<meta charset[^>]*>/, '').replace(/<meta name="viewport"[^>]*>/, '').replace(title, '');
const body = html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>'));
await mkdir('dist-artifact', { recursive: true });
await writeFile('dist-artifact/begrotingsapp.html', `${title}\n${head}\n${body}`);
await copyFile('voorbeelden/vbg-gemalen.begroting.json', 'dist-artifact/voorbeeld.begroting.json');
console.log('dist-artifact/ klaar');
