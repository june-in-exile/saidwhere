/* What the settings of the page (app.html) and of the viewer (viewer.js) have in common. They are two windows in two documents, so each puts these parts in itself.
   The shortcuts are not shared: every screen has its own list, and only the button that opens it is the same */
import { NAME } from './brand.js';

/* web: whether it only makes sense around the viewer, so that it goes from a saved file */
const only = (name, web) => `class="${name}${web ? ' web' : ''}"`;
export const services = (id, web = true) => `<button id="${id}" ${only('svc', web)}>AI Services</button>`;
export const foot = ({ id, list, hidden = false }) => `<div class="foot"><button id="${id}" class="skeys" aria-controls="${list}" aria-expanded="false"${hidden ? ' hidden' : ''}>Keyboard Shortcuts<kbd>?</kbd></button><a id="intro" ${only('about', true)} href="https://saidwhere.xyz/intro" target="_blank" rel="noopener" title="Opens the website in a new tab">What is ${NAME}? ↗</a></div>`;

/* Without a keyboard there is nothing to say about one. A foot that is then empty goes too */
export const SETTINGS_CSS = `.svc{display:flex;justify-content:space-between;align-items:center;width:100%;margin:0 0 18px;background:var(--field)}.svc::after{content:'›';font-size:18px;line-height:1;color:var(--mut)}
.foot{flex:none;display:flex;align-items:center;gap:16px;padding:10px 16px;border-top:1px solid var(--line)}.skeys{display:inline-flex;gap:10px;align-items:center;background:var(--field)}.skeys[hidden]{display:none}
.skeys kbd{display:inline-block;min-width:24px;box-sizing:border-box;text-align:center;font:600 13px/1.5 inherit;font-family:inherit;border:1px solid var(--line);border-bottom-width:2px;border-radius:6px;padding:1px 7px;background:var(--soft)}
.about{margin-left:auto;color:var(--mut);font-size:13px}.about:hover{color:var(--g)}
@media(hover:none){.skeys{display:none}.foot:not(:has(.about)){display:none}}`;
