/* The fonts, inside the page because nothing may be loaded. All three are under the SIL Open Font License, see vendor/fonts.
   Narrow: buttons, headings, times. Archivo: what is read at length. Gochi Hand: names, as if written on the label of a cassette. Chinese, Japanese and Korean fall back to the fonts of the device */
import { readFileSync } from 'node:fs';

const FACES = [['Archivo Narrow', 'archivo-narrow', 500], ['Archivo Narrow', 'archivo-narrow', 700], ['Archivo', 'archivo', 400], ['Archivo', 'archivo', 600], ['Gochi Hand', 'gochi-hand', 400]];
const data = f => readFileSync(new URL(`../vendor/fonts/${f}.woff2`, import.meta.url)).toString('base64');
/* Where the viewer's page has them. Inside index.html this mark stays, and app.js puts the page's own fonts there, so they are not in the file twice */
export const FONTS_MARK = '/*FONTS*/';
export const fontFaces = () => FACES.map(([name, file, weight]) => `@font-face{font-family:'${name}';font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${data(`${file}-${weight}`)}) format('woff2')}`).join('\n');
export const FAMILIES = `:root{--nar:"Archivo Narrow","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;--read:Archivo,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;--hand:"Gochi Hand","HanziPen TC","Kaiti TC",STKaiti,DFKai-SB,cursive}`;
