/* Puts src/ and template/template.html into one file, index.html, that opens from disk without a server. No dependencies.
   It also writes the viewer alone into the skill, skills/saidwhere/assets/template.html, so the skill's pages look and work like this one */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { CREDIT, creditCss, DARK, LIGHT, LOOKS, NAME } from './src/brand.js';
import { promptBody } from './src/core.js';
import { FAMILIES, FONTS_MARK, fontFaces } from './src/fonts.js';
import { foot, services, SETTINGS_CSS } from './src/settings.js';
import { viewer } from './src/viewer.js';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
/* The logo's dark parts are drawn in currentColor. In the page that is the text color; the tab icon has no page around it, so it follows the browser's light or dark mode */
const INK = '<style>svg{color:#141414}@media(prefers-color-scheme:dark){svg{color:#f5f2ec}}</style>';
const inScript = s => s.replaceAll('<', '\\u003c');

const LOGO = existsSync(new URL('src/logo.svg', import.meta.url)) ? read('src/logo.svg').trim() : '';
const ICON = LOGO ? `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(LOGO.replace('>', '>' + INK))}">` : '<link rel="icon" href="data:,">';

const LAMEJS = `/* lamejs 1.2.7, a port of the LAME MP3 encoder (https://lame.sourceforge.net) to JavaScript, unchanged. License: LGPL-3.0, unlike the rest of this page.
   Its source: https://github.com/shijinyu/lamejs
   The text of the license, and how to put another version of it here: https://github.com/june-in-exile/saidwhere/tree/main/vendor/lamejs */`;

/* The viewer as the page uses and saves it */
const marked = () => viewer(read('template/template.html'), { logo: LOGO, icon: ICON });
export const adapted = () => marked().replace(FONTS_MARK, fontFaces);

/* The same viewer as the skill's page template. Its build.py fills in the title and the data */
export const forSkill = () => adapted().replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n<!-- Generated from the SaidWhere viewer. Changes made here are lost: make them in src/ or template/ and run "npm run build" -->\n');

export function build() {
  const template = marked();
  /* The input screen takes its colors from the template, so the two always match */
  const looks = template.match(/^(?::root,)?\[data-look=\w+\]\{[^}]*\}$/gm);
  const [light, dark] = ['LIGHT', 'DARK'].map(k => Object.fromEntries([...(template.match(new RegExp(`${k}=\\{([^}]*)\\}`))?.[1] ?? '').matchAll(/(\w+):'([^']+)'/g)].map(m => m.slice(1))));
  const count = Object.keys(light).length, circles = template.match(/#lm[^{}]*\{[^}]*\}/g);
  if (!count || count !== Object.keys(dark).length || looks?.length !== count * 2 || !circles) throw new Error('template.html: could not read the list of looks');

  const core = read('src/core.js').replace(/^export /gm, '');
  const tip = read('src/tips.js').replace(/^export /gm, '');
  const cards = read('src/cards.js').replace(/^export /gm, '');
  const rec = ['recorder', 'tape-store', 'podcast', 'split', 'edit'].map(f => read(`src/${f}.js`).replace(/^import .*\n/gm, '').replace(/^export /gm, '')).join('\n');
  const free = read('src/free.js').replace(/^import .*\n/gm, '').replace(/^export /gm, '');
  /* The free option's part of the page comes last: it uses what app.js sets up */
  const app = read('src/app.js').replace(/^import .*\n/gm, '') + '\n' + ['listen-page', 'record-page', 'history-page', 'podcast-page', 'cut-page', 'free-page'].map(f => read(`src/${f}.js`)).join('\n');
  if (/^\s*(?:import|export)\b/m.test(tip + core + cards + rec + free + app)) throw new Error('An import or export is left in the inlined script');
  /* The prompt files are the only source of the prompts. Their introduction, above the line, is for whoever reads the files */
  const prompts = Object.fromEntries(['new-summary', 'add-sources', 'summarize-selection'].map(k => [k, promptBody(read(`prompts/${k}.md`))]));
  const script = `"use strict";(()=>{\nconst TEMPLATE=${inScript(JSON.stringify(template))},LOOKS=${JSON.stringify([light, dark].map(o => Object.keys(o)))},COLORS=${JSON.stringify({ ...light, ...dark })},BASE=${JSON.stringify([LIGHT, DARK].map((o, k) => Object.entries(Object.values(LOOKS)[k]).find(e => e[1] === o)[0]))},PROMPTS=${inScript(JSON.stringify(prompts))};\n${tip}\n${core}\n${cards}\n${rec}\n${free}\n${app}\n})();`;
  if (/<\/script|<!--/i.test(script)) throw new Error('The script would end early inside HTML');

  /* Someone else's work under another license, so it stays in one piece that can be replaced, and says so itself */
  const mp3 = `\n${LAMEJS}\n${read('vendor/lamejs/lamejs.iife.js').trim()}\n${read('src/mp3-worker.js')}`;
  if (/<\/script|<!--/i.test(mp3)) throw new Error('The MP3 encoder would end early inside HTML');

  /* A second function of the same name silently takes the place of the first, everywhere */
  const names = [...script.matchAll(/^(?:async )?function (\w+)/gm)].map(m => m[1]), twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) throw new Error(`There are two functions called ${twice}`);

  /* The bar's buttons have the icons of the viewer's own */
  const glyph = id => template.match(new RegExp(`<button id="${id}"[^>]*>(<svg.*?</svg>)`))[1];
  new Script(script); // stops at a name that is there twice, which would leave the page dead
  const parts = { TOUR: read('src/tour.html').trim(), NAME, ICON, LOGO, CREDIT, EXPORT: glyph('down'), GEAR: glyph('gb'), SERVICES: services('svc'), FOOT: foot({ id: 'ckb', list: 'ckeys', hidden: true }), FONTS: fontFaces(), CSS: FAMILIES + '\n' + [...looks, ...circles].join('\n') + '\n' + creditCss(1000) + '\n' + read('src/app.css') + SETTINGS_CSS, MP3: mp3, SCRIPT: script };
  return read('src/app.html').replace(/\{\{(\w+)\}\}/g, (_, k) => parts[k]);
}

/* The skill's page template, inside this repository */
export const SKILL_TEMPLATE = fileURLToPath(new URL('skills/saidwhere/assets/template.html', import.meta.url));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.length > 2) { console.error('Usage: npm run build'); process.exit(1) }
  for (const [out, html] of [[fileURLToPath(new URL('index.html', import.meta.url)), build()], [SKILL_TEMPLATE, forSkill()]]) {
    writeFileSync(out, html);
    console.log(`${relative(process.cwd(), out)}, ${Math.round(html.length / 1024)} KB`);
  }
}
