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

/* The brand colors, which are also the default look: a cassette of the seventies, cream paper in front of a colored wall.
   g is the red for text and small icons, gfill the same for fills, lines and marks. mk marks words.
   p and pbg are for flagged points: the blue of a ballpoint, so a doubt is never mistaken for the accent, also for readers who can't tell red from green. What a person wrote has that blue too (pen).
   home and wall: what the home page and the other pages stand in front of, with onhome and onwall for what is written on them */
export const LIGHT = { bg: '#fffaf0', card: '#fffaf0', field: '#f6ecd8', ink: '#2b211c', mut: '#665849', line: '#d5c9b4', g: '#b82b14', gbg: '#fde6d8', gfill: '#d0351c', mk: '#ffdb7d', p: '#1d3f9a', pbg: '#e3e9f8', soft: '#f6ecd8', on: '#ffffff', pen: '#1d3f9a', home: '#f6b62d', onhome: '#2b211c', wall: '#0c7c78', onwall: '#ffffff' };
export const DARK = { bg: '#2a221d', card: '#2a221d', field: '#3a3029', ink: '#fbf1df', mut: '#c0b09f', line: '#54473d', g: '#ff8a73', gbg: '#4a2a22', gfill: '#e8563c', mk: '#7a5511', p: '#9db8ff', pbg: '#2a3352', soft: '#3a3029', on: '#1b1411', pen: '#9db8ff', home: '#17110e', onhome: '#fbf1df', wall: '#0a3534', onwall: '#fbf1df' };
/* field: what can be typed in or pressed, on a card */
/* Beside a cool accent the flags are orange instead of blue */
const LIGHT_WARM = { p: LIGHT.g, pbg: LIGHT.gbg }, DARK_WARM = { p: DARK.g, pbg: DARK.gbg };

/* All looks, under the names the template gives them. They are one family: the same grays, and accents with the lightness and strength of the orange (in OKLCH), only in another hue.
   Yellow is lighter, because at the lightness of the orange it is brown */
export const LOOKS = {
  light: {
  clay: LIGHT,
  gold: { ...LIGHT, g: '#836002', gbg: '#f9f1e0', gfill: '#c69a39', mk: '#fbe0ad', home: '#fbe0ad', wall: '#836002' },
  rose: { ...LIGHT, g: '#b43d5c', gbg: '#feedef', gfill: '#dd5e7c', mk: '#facdd3', home: '#facdd3', wall: '#b43d5c' },
  plum: { ...LIGHT, g: '#99489e', gbg: '#faedfb', gfill: '#bf68c4', mk: '#f0ccf1', home: '#f0ccf1', wall: '#99489e', ...LIGHT_WARM },
  indigo: { ...LIGHT, g: '#625dc4', gbg: '#eff0ff', gfill: '#807eeb', mk: '#d4d7f9', home: '#d4d7f9', wall: '#625dc4', ...LIGHT_WARM },
  blue: { ...LIGHT, g: '#016dbb', gbg: '#e8f3ff', gfill: '#338fe3', mk: '#c2ddf9', home: '#c2ddf9', wall: '#016dbb', ...LIGHT_WARM },
  teal: { ...LIGHT, g: '#067873', gbg: '#e1f7f5', gfill: '#369994', mk: '#a9e8e3', home: '#a9e8e3', wall: '#067873', ...LIGHT_WARM },
  green: { ...LIGHT, g: '#0b7c28', gbg: '#e8f6e8', gfill: '#349e44', mk: '#c0e6c1', home: '#c0e6c1', wall: '#0b7c28' },
  olive: { ...LIGHT, g: '#637102', gbg: '#f0f4e3', gfill: '#839230', mk: '#d6e0b1', home: '#d6e0b1', wall: '#637102' },
  gray: { ...LIGHT, g: '#6b6b6b', gbg: '#f1f1f1', gfill: '#8a8a8a', mk: '#d9d9d9', home: '#d9d9d9', wall: '#6b6b6b' },
  },
  dark: {
  ember: DARK,
  dark: { ...DARK, g: '#f7b90b', gbg: '#32260a', gfill: '#e0af42', mk: '#624b17', wall: '#32260a' },
  wine: { ...DARK, g: '#ff7f9b', gbg: '#3b1e23', gfill: '#dd5e7c', mk: '#763846', wall: '#3b1e23' },
  dusk: { ...DARK, g: '#e286e7', gbg: '#332034', gfill: '#bf68c4', mk: '#673d6a', wall: '#332034', ...DARK_WARM },
  iris: { ...DARK, g: '#a1a3fe', gbg: '#24253e', gfill: '#817fed', mk: '#48487e', wall: '#24253e', ...DARK_WARM },
  midnight: { ...DARK, g: '#68b3fe', gbg: '#15293d', gfill: '#3493e9', mk: '#24517d', wall: '#15293d', ...DARK_WARM },
  lagoon: { ...DARK, g: '#07c7c0', gbg: '#032f2d', gfill: '#39a19c', mk: '#1b5a57', wall: '#032f2d', ...DARK_WARM },
  forest: { ...DARK, g: '#5dc96a', gbg: '#182e1a', gfill: '#3ea74d', mk: '#2b5b30', wall: '#182e1a' },
  moss: { ...DARK, g: '#b5cb38', gbg: '#262b0f', gfill: '#97a939', mk: '#4b5518', wall: '#262b0f' },
  graphite: { ...DARK, g: '#aeaeae', gbg: '#282828', gfill: '#8f8f8f', mk: '#4f4f4f', wall: '#282828' },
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
  h = swap(h, "clay:'Clay'", "clay:'Cassette'");
  h = swap(h, "ember:'Ember'", "ember:'Dark cassette'");
  /* A bug in the template: .cl reuses --p, the color of flagged points, for its padding. Inside a point the color is then lost, and with it the dot and the color of the doubt */
  h = all(h, '.cl{--p:', '.cl{--pad:', 2);
  h = all(h, '.und{--p:', '.und{--pad:', 2);
  h = all(h, 'calc(var(--p) + min(', 'calc(var(--pad) + min(', 8);
  /* The border of an empty tick box is a fixed beige in the template; here it is a neutral gray that also reaches 3:1 */
  return swap(h, '</style></head>', '.ck:not([aria-checked=true]){border-color:color-mix(in srgb,var(--mut) 85%,var(--card))}\n</style></head>');
}
