/* The product name, the logo and the default colors. Change them here, then run `npm run build`.
   The logo is src/logo.svg: when that file exists, the build puts it beside the name and uses it as the tab icon. */
export const NAME = 'SaidWhere';
/* Who made it: beside the name, here and on every page that is saved or made with the skill. A line leads to the author the way one leads from a point to its source.
   In a narrower window it is one small line, without the drawing. Where that stands is up to the page */
const AUTHOR = 'june-in-exile';
export const CREDIT = `<a id="au" href="https://github.com/${AUTHOR}" target="_blank" rel="noopener"><span>built by</span> <svg viewBox="0 0 46 30" aria-hidden="true"><path d="M4 8C24 8 20 22 44 22" pathLength="1" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="4" cy="8" r="3.5" fill="currentColor"/></svg><b>${AUTHOR}</b></a>`;
/* small: the widest window, in px, that gets the small line */
export const creditCss = small => `#au{flex:none;display:flex;align-items:center;color:var(--mut);font-size:12px;font-weight:400;line-height:20px;text-decoration:none;white-space:nowrap}
#au span{translate:0 -7px}#au svg{flex:none;width:46px;height:30px;margin:0 2px 0 4px;color:var(--gfill)}#au b{translate:0 7px;padding:0 6px;border-radius:4px;background:var(--mk);color:var(--ink);font-size:13px;font-weight:700}#au:hover b{box-shadow:0 0 0 1px var(--gfill)}
@media(prefers-reduced-motion:no-preference){#au:hover path{stroke-dasharray:1;animation:au .45s ease-out}@keyframes au{from{stroke-dashoffset:1}}}
@media(max-width:${small}px){#au{display:block;line-height:15px}#au svg{display:none}#au :is(span,b){translate:none}#au b{padding:0 3px;border-radius:3px;font-size:12px}}`;

/* The brand colors, which are also the default look.
   #E85D04 is the brand orange. It glared on screen, so fills, lines and marks (gfill) use it with 15% less chroma (OKLCH), #DC6831, and every look does the same with its own accent. On white that reaches only 3.5:1, too little for text. g is the shade for text and small icons.
   p and pbg are for flagged points: blue, so a doubt is never mistaken for the accent, also for readers who can't tell red from green */
export const LIGHT = { bg: '#f7f7f9', card: '#ffffff', field: '#f4f5f8', ink: '#191a1e', mut: '#5b5e69', line: '#dfe1e7', g: '#b34700', gbg: '#ffeee3', gfill: '#dc6831', mk: '#fad1b0', p: '#1f5fa8', pbg: '#e5f0fc', soft: '#f0f1f5', on: '#ffffff' };
export const DARK = { bg: '#111215', card: '#1b1c20', field: '#25272e', ink: '#eeeff2', mut: '#a6a9b4', line: '#363943', g: '#ff8a3d', gbg: '#38220f', gfill: '#dc6831', mk: '#743f1d', p: '#8cc4ff', pbg: '#1a2d42', soft: '#25272d', on: '#141414' };
/* field: what can be typed in or pressed, on a card */
/* Beside a cool accent the flags are orange instead of blue */
const LIGHT_WARM = { p: LIGHT.g, pbg: LIGHT.gbg }, DARK_WARM = { p: DARK.g, pbg: DARK.gbg };

/* All looks, under the names the template gives them. They are one family: the same grays, and accents with the lightness and strength of the orange (in OKLCH), only in another hue.
   Yellow is lighter, because at the lightness of the orange it is brown */
export const LOOKS = {
  light: {
  clay: LIGHT,
  gold: { ...LIGHT, g: '#8b6703', gbg: '#f9f1e0', gfill: '#c69a39', mk: '#fbe0ad' },
  rose: { ...LIGHT, g: '#b43d5c', gbg: '#feedef', gfill: '#dd5e7c', mk: '#facdd3' },
  plum: { ...LIGHT, g: '#99489e', gbg: '#faedfb', gfill: '#bf68c4', mk: '#f0ccf1', ...LIGHT_WARM },
  indigo: { ...LIGHT, g: '#625dc4', gbg: '#eff0ff', gfill: '#817fed', mk: '#d4d7f9', ...LIGHT_WARM },
  blue: { ...LIGHT, g: '#0170c1', gbg: '#e8f3ff', gfill: '#338fe3', mk: '#c2ddf9', ...LIGHT_WARM },
  teal: { ...LIGHT, g: '#067a75', gbg: '#e1f7f5', gfill: '#369994', mk: '#a9e8e3', ...LIGHT_WARM },
  green: { ...LIGHT, g: '#0b7f29', gbg: '#e8f6e8', gfill: '#349e44', mk: '#c0e6c1' },
  olive: { ...LIGHT, g: '#667502', gbg: '#f0f4e3', gfill: '#839230', mk: '#d6e0b1' },
  gray: { ...LIGHT, g: '#6d6d6d', gbg: '#f1f1f1', gfill: '#8b8b8b', mk: '#d9d9d9' },
  },
  dark: {
  ember: DARK,
  dark: { ...DARK, g: '#f7b90b', gbg: '#32260a', gfill: '#e0af42', mk: '#624b17' },
  wine: { ...DARK, g: '#ff7f9b', gbg: '#3b1e23', gfill: '#dd5e7c', mk: '#763846' },
  dusk: { ...DARK, g: '#e286e7', gbg: '#332034', gfill: '#bf68c4', mk: '#673d6a', ...DARK_WARM },
  iris: { ...DARK, g: '#a1a3fe', gbg: '#24253e', gfill: '#817fed', mk: '#48487e', ...DARK_WARM },
  midnight: { ...DARK, g: '#68b3fe', gbg: '#15293d', gfill: '#3493e9', mk: '#24517d', ...DARK_WARM },
  lagoon: { ...DARK, g: '#07c7c0', gbg: '#032f2d', gfill: '#39a19c', mk: '#1b5a57', ...DARK_WARM },
  forest: { ...DARK, g: '#5dc96a', gbg: '#182e1a', gfill: '#3ea74d', mk: '#2b5b30' },
  moss: { ...DARK, g: '#b5cb38', gbg: '#262b0f', gfill: '#97a939', mk: '#4b5518' },
  graphite: { ...DARK, g: '#aeaeae', gbg: '#282828', gfill: '#8f8f8f', mk: '#4f4f4f' },
  },
};

/* Every replacement must hit the expected number of times, so a new version of the template can't drop one silently */
export function all(html, from, to, want) {
  const parts = html.split(from), n = parts.length - 1;
  if (n !== want) throw new Error(`template.html: expected ${JSON.stringify(from)} ${want} time(s), found it ${n} time(s)`);
  return parts.join(to);
}
const swap = (html, from, to) => all(html, from, to, 1);
/* A part of the template that is easier to find by its form */
export function part(html, re, what) { const m = html.match(re); if (!m) throw new Error(`template.html: ${what} is missing`); return m[0] }
const vars = (scheme, o) => `color-scheme:${scheme};` + Object.entries(o).map(([k, v]) => `--${k}:${v}`).join(';');

export function brand(template) {
  let h = template;
  for (const [scheme, looks] of Object.entries(LOOKS)) for (const [name, o] of Object.entries(looks)) {
    const found = part(h, new RegExp(`^(?::root,)?\\[data-look=${name}\\]\\{[^}]*\\}$`, 'm'), `the look ${name}`);
    for (const k of found.match(/--\w+(?=:)/g)) if (!Object.hasOwn(o, k.slice(2))) throw new Error(`template.html: the look ${name} sets ${k}, but src/brand.js doesn't`);
    h = swap(h, found, `[data-look=${name}]{${vars(scheme, o)}}`);
  }
  const names = h.match(/^\[data-look=(\w+)\]\{/gm).length, ours = Object.values(LOOKS).flatMap(Object.keys).length;
  if (names !== ours) throw new Error(`template.html has ${names} looks, src/brand.js has ${ours}`);
  /* The colors of a page without a look. Before all others: :root weighs as much as [data-look], so further down it would win over them */
  h = swap(h, '\n[data-look=gold]{', `\n:root{${vars('light', LIGHT)}}\n[data-look=gold]{`);
  /* The brand look comes first when nothing was chosen. The key has a name of its own, because gold and dark meant orange before */
  h = swap(h, "let at='gold';", "let at='clay';");
  h = swap(h, "LK='meeting-trace:look'", "LK='saidwhere:color'");
  /* What screen readers call them in the settings */
  h = swap(h, "clay:'Clay'", "clay:'Orange'");
  h = swap(h, "ember:'Ember'", "ember:'Dark orange'");
  /* A bug in the template: .cl reuses --p, the color of flagged points, for its padding. Inside a point the color is then lost, and with it the dot and the color of the doubt */
  h = all(h, '.cl{--p:', '.cl{--pad:', 2);
  h = all(h, '.und{--p:', '.und{--pad:', 2);
  h = all(h, 'calc(var(--p) + min(', 'calc(var(--pad) + min(', 8);
  /* The border of an empty tick box is a fixed beige in the template; here it is a neutral gray that also reaches 3:1 */
  return swap(h, '</style></head>', '.ck:not([aria-checked=true]){border-color:color-mix(in srgb,var(--mut) 85%,var(--card))}\n</style></head>');
}
