/* What the build changes in the viewer's base, template/template.html. The result is both the summary screen here and, in skills/saidwhere/assets/template.html, the page of the skill.
   A quote that isn't in the transcript is one more reason for the viewer's own flag, see trace() in core.js. There is no second mark for it */
import { CREDIT, CREDIT_CSS, NAME, all, brand, part } from './brand.js';
import { FAMILIES, FONTS_MARK } from './fonts.js';
import { foot, services, SETTINGS_CSS } from './settings.js';
import { tips } from './tips.js';
import { readFileSync } from 'node:fs';

/* The cassette look */
const LOOK = readFileSync(new URL('viewer.css', import.meta.url), 'utf8');

const CSS = `
.why{grid-column:1/-1;margin:2px 0 0;height:22px;line-height:22px;font-size:13px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.alt{justify-self:start;min-width:160px;font-size:14px}
/* Title, time and attendees share one row when there is room, and on a phone the buttons stand beside the title. The attendees start at a fixed place, so editing the title moves nothing */
header{padding:5px 20px 5px 34px}
@media(min-width:901px){.hd{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:16px;align-items:center}#pe{margin-top:0}}
@media(max-width:1000px){header{padding:6px 14px 6px 34px}}@media(max-width:900px){#pe{margin-top:4px}}
@media(max-width:640px){header{padding:6px 14px;gap:4px 12px}.hd{display:contents}h1{flex:1 1 0}.tools{order:1}#pe{order:2;flex:0 0 100%;margin-top:0}#dm{left:auto;right:0}.tabs{padding:6px 14px}.tabs button{min-height:40px}}
#sw #au{margin-left:4px}/* On a phone the credit gets a line of its own, or it would squeeze the title */@media(max-width:640px){:root:not([data-in-app]) :is(.tools,#sw){display:contents}#sw>svg,#dw,#gp{order:1}#sw #au{order:3;margin:0 0 0 auto}}/* In between it stands under the name, so that title, time and attendees keep their one row */@media(min-width:641px) and (max-width:1359px){:root:not([data-in-app]) #sw{display:grid;grid-template-columns:auto auto;gap:0 6px;line-height:16px}#sw>svg{grid-row:span 2}#sw #au{margin:0}}
#sw{display:flex;align-items:center;gap:6px;margin-right:6px;color:var(--mut);font-size:14px;font-weight:650}#sw>svg{width:20px;height:20px;color:var(--ink)}[data-in-app] #sw,[data-in-app] :is(#down,#gb){display:none}@media(max-width:640px){#sw{margin:0}#sw>span{display:none}}
/* Around the viewer the bar has the two buttons, so here only the export menu and the list of shortcuts are left, right below them. The settings are a window in the middle. On a phone Export sits far left, so its menu stops 10px from the left edge */
[data-in-app] .tools{position:absolute;right:0;top:0;margin:0}[data-in-app] :is(#dm,#kl){position:fixed!important;inset:6px var(--gear) auto auto!important;margin:0}[data-in-app] #dm{right:min(var(--out),max(calc(100vw - 300px),10px))!important}
#dm{width:min(290px,calc(100vw - 20px))}
${SETTINGS_CSS}
#list .act button{min-height:32px;padding:3px 11px}
@media(min-width:641px){#fF>span::after{content:' flagged'}}
/* The same cards, boxes and corners as on the input screen, src/app.css */
button,.file{background:var(--field)}#pb .file,:where(#dm,#sm,#gm) button{background:none}:is(#dm,#gm,#kl,#sm){border-radius:12px;box-shadow:0 12px 32px #0003}/* In the export menu everything starts where the words of its entries do */
#dm .sg{margin:0 11px 6px}#ds{display:grid;gap:2px}#ds:empty{display:none}
.cl.on{border-radius:10px;border-bottom-color:transparent;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gfill) 45%,transparent)}
.q{border:1px solid var(--line)}.q.cur{border-color:var(--gfill);box-shadow:inset 0 0 0 1px var(--gfill)}
.warn{display:flex;gap:9px;border-radius:9px;padding:9px 11px}.warn::before{content:'';flex:none;width:18px;height:18px;margin-top:2px;background:currentColor;-webkit-mask:var(--info) center/contain no-repeat;mask:var(--info) center/contain no-repeat}
:root{--info:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='1.8' stroke-linecap='round'%3E%3Ccircle cx='12' cy='12' r='8.8'/%3E%3Cpath d='M12 11v5M12 7.8v.1'/%3E%3C/svg%3E")}
:is(#ask,#gl){border:1px solid var(--line);background:color-mix(in srgb,var(--card) 45%,var(--bg))}
/* An open menu is above the player, and scrolls in a low window */
header:has(:is(#dm,#kl):not([hidden])){z-index:19}#kl{max-height:calc(100dvh - 80px);overflow-y:auto}
/* Tooltips come from tips.js. Only the short message after an export is still drawn here */
[data-tip]:not(.said)::after{display:none!important}.said::after{font-size:13px;color:var(--bg)}
#dm small{min-height:44px}
/* The bar over selected words */
#qp{position:fixed;z-index:18;display:flex;align-items:center;box-sizing:border-box;max-width:calc(100vw - 16px);padding:4px;border:1px solid var(--line);border-radius:12px;background:var(--card);box-shadow:0 8px 24px #0003;font-size:15px}#qp[hidden]{display:none}
#qp button{flex:none;min-height:34px;padding:0 13px;border:0;border-radius:8px;background:none;font-size:15px}#qp button:hover:enabled{background:var(--soft)}#qp button:disabled{opacity:.45;cursor:default}#qp i{flex:none;width:1px;height:18px;margin:0 3px;background:var(--line)}
#qp textarea{width:300px;min-width:0;flex:1;max-height:140px;box-sizing:border-box;padding:6px 10px;border:0;outline:none;background:none;color:var(--ink);font:inherit;font-size:16px;line-height:1.4;resize:none;field-sizing:content}#qp:has(textarea:focus){border-color:var(--gfill)}#qp span{padding:6px 10px;max-width:320px;line-height:1.4}#qp .bad{color:var(--p)}
::highlight(taken){background-color:var(--mk)}
#tp{position:relative;flex:none;z-index:20}#tp[hidden]{display:none}#trk{padding:5px 10px;white-space:nowrap}#trm{position:absolute;bottom:calc(100% + 12px);right:0;width:300px;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:5px;box-shadow:0 8px 24px #343a3e26;display:grid}#trm[hidden]{display:none}#trm p{margin:2px 6px 6px;font-size:13px;line-height:1.4;color:var(--mut)}#trm .tr{display:flex;align-items:center;gap:6px}#trm button{flex:1;min-width:0;border:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#trm label{display:flex;align-items:center;gap:3px;color:var(--mut);font-size:13px}#trm input{width:64px;padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink);font:inherit;font-size:13px}#trm .tr>span{width:79px;font-size:13px;color:var(--mut);text-align:right;padding-right:6px}#trm button:hover{background:var(--soft)}#trm button[aria-pressed=false]{color:var(--mut);text-decoration:line-through}
#pb.bare{left:auto;right:20px;transform:none;width:auto;padding:0;gap:8px;border:0;background:none;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}#pb.bare :is(#fl,#rb){background:color-mix(in srgb,var(--card) var(--pa,30%),transparent);-webkit-backdrop-filter:blur(var(--pf,3px));backdrop-filter:blur(var(--pf,3px));box-shadow:0 4px 14px color-mix(in srgb,#343a3e33 var(--pa,30%),transparent)}#pb.bare>:not(#fl,#rb){display:none}#pb.bare.nr #fl{display:none}#rb{min-height:40px;align-items:center;gap:8px;padding:0 14px 0 10px;white-space:nowrap}#rb:not([hidden]){display:flex}#pb:not(.bare) #rb,#rb[hidden]{display:none}#rb svg{width:19px;height:19px}#pb:not(.bare) #fl span{display:none}#pb.bare #fl{width:auto;display:flex;align-items:center;gap:8px;padding:0 14px 0 10px;white-space:nowrap}
`;

/* Runs inside the viewer's own script, right after say() */
const TIPS = tips.toString(), CODE = String.raw`
/* Added by SaidWhere, see src/viewer.js.
   c.alt: [sentence, quote] for each quote that is in another sentence than the AI said */
const used=(c,k)=>c.c.findIndex(([i,q])=>i===c.alt[k][0]&&q===c.alt[k][1]);
const why=c=>V[c.id]?.u?'Unticked: the text changed':ed&&done(c)?'Changing the text clears the tick':'';
const under=(c,on)=>on&&why(c)?'<p class="why" role="status">'+why(c)+'</p>':'';
const notes=(n,c)=>{const b=n.querySelector('.why');if(b&&b.textContent!==why(c))b.textContent=why(c)};
const offers=c=>(c.alt||[]).map(([i],k)=>'<button class="alt" data-use="'+k+'">'+(used(c,k)<0?'Use '+(D.timed?tl(by[i]):'Sentence '+E(i))+' Instead':'Undo')+'</button>').join('');
/* Takes the offered sentence as a source, and a second time gives it back */
function use(c,k){if(!c?.alt?.[k])return;const at=used(c,k);if(at<0)c.c.push([...c.alt[k]]);else c.c.splice(at,1);keep();const n=used(c,k);pick(c,Math.max(0,n),n>=0);undo(at<0?'Added the source':'Removed the source')}
/* An opened point is not left under the player. When it is too tall for that, its first line stays in sight below the heading, which doesn't scroll away */
function above(c){const e=c&&$('c'+c.id),l=$('list'),p=$('pb').getBoundingClientRect();if(!e||!p.height)return;const b=e.getBoundingClientRect(),over=b.bottom+10-p.top;if(over>0)l.scrollTop+=Math.min(over,Math.max(0,b.top-l.getBoundingClientRect().top-($('top'+c.ti)?.offsetHeight||0)))}
/* An edit clears the tick, because the tick was for the old text. Typing the old text again, or Esc, brings it back */
function retext(value){const v=value.trim(),[x0,v0]=JSON.parse(e0),same=(sel.me?v:v||sel.x)===(v0?.fix??x0).trim(),u=v0==='ok'||v0?.k||v0?.u?{u:1}:{},put=o=>{if(Object.keys(o).length)V[sel.id]=o;else delete V[sel.id]};
  if(sel.me)sel.x=value;if(same){if(v0)V[sel.id]=v0;else delete V[sel.id]}else put(!sel.me&&v&&v!==sel.x?{fix:v,k:0,...u}:u);if(sel.me)store()}
/* Words selected in the transcript get a small bar: Summarize asks the AI, which also chooses the sources, and Write My Own takes the reader's text, with every selected sentence as a source. A page on its own has no AI, so there is only the second.
   at: null, or {q: the [sentence, words] selected, r: their range, m: 'pick', 'need', 'write', 'busy' or 'bad'} */
const QP=document.createElement('div');QP.id='qp';QP.hidden=true;QP.setAttribute('role','group');QP.setAttribute('aria-label','Selected Text');document.body.append(QP);
let taken=null,pressed=false,wait4=0;
const held=on=>{if(window.Highlight&&CSS.highlights){if(on)CSS.highlights.set('taken',new Highlight(on));else CSS.highlights.delete('taken')}};
/* Above the first selected line. When that is out of sight, below the last one, or at the top of the transcript */
function hover(){if(!taken||!taken.r.startContainer.isConnected)return;const r=taken.r.getBoundingClientRect(),b=$('tx').getBoundingClientRect(),p=$('s'+taken.q[0][0])?.querySelector('p').getBoundingClientRect(),w=QP.offsetWidth,h=QP.offsetHeight,end=Math.min(b.bottom,$('pb').getBoundingClientRect().top||b.bottom);
  if(!r.height)return;let y=r.top-h-6;if(y<b.top+4)y=r.bottom+6+h<end?Math.max(b.top+4,r.bottom+6):b.top+4;QP.style.top=Math.min(y,end-h-6)+'px';QP.style.left=Math.max(8,Math.min(innerWidth-w-8,Math.max(r.left,p?.left??0)))+'px'}
function bar(m,text=''){taken.m=m;const own='<button data-qp="write">Write My Own</button>',ai=window.saidwhere.condense,to=ai&&window.saidwhere.mind?.();
  QP.innerHTML=m==='pick'?(ai?'<button data-qp="ai" title="'+E(to?'The selected text goes to '+to:'Needs an AI service')+'">Summarize</button><i></i>':'')+own
    :m==='write'?'<textarea rows="1" aria-label="Your Point" placeholder="Write the point"></textarea><button data-qp="add" disabled>Add</button>'
    :m==='need'?'<span role="status">Summarize needs an AI service.</span><i></i><button data-qp="set">Set Up</button>'+own
    :m==='busy'?'<span role="status">Summarizing…</span><i></i><button data-qp="stop">Cancel</button>'
    :'<span class="bad" role="alert">'+E(text)+'</span><i></i><button data-qp="ai">Try Again</button>';
  QP.hidden=false;held(m==='pick'?null:taken.r);hover();if(m==='write')QP.firstChild.focus({preventScroll:true})}
const unbar=()=>{taken=null;QP.hidden=true;held(null)};
/* The bar waits until the selection is finished. Text that is being written, or a summary under way, is not given up for another selection */
/* Without a service the bar says so first, and only Set Up opens the settings */
function offerBar(){clearTimeout(wait4);wait4=setTimeout(()=>{if(pressed||taken&&taken.m!=='pick')return;const g=getSelection(),R=g.rangeCount&&!g.isCollapsed&&g.getRangeAt(0),q=R&&!link&&!dg&&$('seg').contains(R.startContainer)?picked():[];if(!q.length){if(taken)unbar();return}if(taken&&JSON.stringify(taken.q)===JSON.stringify(q)){hover();return}taken={q,r:R.cloneRange()};bar('pick')},120)}
/* A new point goes under the heading of the summary whose sources are nearest to it */
function nearest(q){const i=D.top.findIndex(t=>t.id==='hs'),l=i<0?D.top.filter(t=>t.id!=='hc'&&t.id!=='ha'):D.top.slice(i,i+1+kids(i)),a=q[0][0],z=q.at(-1)[0];let best=l[0]||D.top.at(-1),d=Infinity;
  for(const t of l)for(const c of t.claims)for(const[s]of c.c){const n=s<a?a-s:s>z?s-z:0;if(n<d){d=n;best=t}}
  if(!best){best={id:uid(),topic:LB.s,h:1,claims:[]};D.top.push(best)}return best}
function jot(o){unbar();if(ed)finish('blur');if(ren)named(true);getSelection().removeAllRanges();const t=nearest(o.c),c=Object.assign(fresh(t),o),y=$('tx').scrollTop;/* Like the point before it, but not a toggle: nothing is to go under it yet */if(c.n===3)delete c.n;t.claims.push(c);if(!c.f)flag=false;keep();mine=false;pick(c);$('tx').scrollTop=y;mine=true;tab(0);show();draw();undo('Added under “'+short(t.topic)+'”')}
async function sumUp(){const me=taken;if(!me)return;bar('busy');try{const o=await window.saidwhere.condense(me.q,()=>{if(taken===me)sumUp()});if(taken!==me)return;if(o)jot(o);else bar('pick')}catch(e){if(taken===me)bar('bad',e.message)}}
const written=()=>{const v=QP.querySelector('textarea')?.value.trim();if(v)jot({x:v,c:taken.q})};
document.addEventListener('selectionchange',offerBar);
document.addEventListener('pointerdown',e=>{if(QP.contains(e.target))return;pressed=true;if(taken&&(['bad','need'].includes(taken.m)||taken.m==='write'&&!QP.querySelector('textarea').value.trim()))unbar()},true);
for(const k of['pointerup','pointercancel'])addEventListener(k,()=>{pressed=false;offerBar()},true);
$('tx').addEventListener('scroll',()=>hover(),{passive:true});addEventListener('resize',()=>hover());
/* A press on a button leaves the words selected */
QP.onmousedown=e=>{if(!e.target.closest('textarea'))e.preventDefault()};
QP.onclick=e=>{const k=e.target.closest('[data-qp]')?.dataset.qp;if(k==='ai'&&!window.saidwhere.mind())bar('need');else if(k==='ai'||k==='set')sumUp();else if(k==='write')bar('write');else if(k==='add')written();else if(k==='stop'){window.saidwhere.uncondense();unbar();getSelection().removeAllRanges()}};
QP.oninput=()=>{QP.querySelector('[data-qp=add]').disabled=!QP.querySelector('textarea').value.trim();hover()};
QP.onkeydown=e=>{e.stopPropagation();if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'){e.preventDefault();if(taken?.m==='busy')window.saidwhere.uncondense();unbar();getSelection().removeAllRanges()}else if(e.key==='Enter'&&!e.shiftKey&&e.target.matches('textarea')){e.preventDefault();if(!e.repeat)written()}};
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||!taken||QP.contains(e.target))return;e.preventDefault();e.stopPropagation();if(taken.m==='busy')window.saidwhere.uncondense();unbar();getSelection().removeAllRanges()},true);
/* What only makes sense around the viewer, such as the AI services, goes from a saved file */
if(!('inApp' in document.documentElement.dataset))for(const x of document.querySelectorAll('.web'))x.remove();
(${TIPS})(document);
/* Escape closes an open menu, also one opened with the mouse from the bar outside, when nothing in it has the focus */
document.addEventListener('keydown',e=>{const d=!$('dm').hidden;if(e.key!=='Escape'||!d&&!$('gl').open||e.target.closest?.('#dw,#gp'))return;e.preventDefault();e.stopPropagation();if(d)$('down').onclick({detail:0});else settings(false,true)},true);
window.saidwhere={
  /* The sentences of the transcript that the reader corrected, as they read now */
  words:()=>Object.fromEntries(S.filter(s=>s.x!==s.x0).map(s=>[s.id,s.x])),
  /* The summary as it is now, for a file of its own: the points that the settings let through, with the edits as their text and the ticks. What was deleted or reworded isn't in it. The corrected sentences (words) go into its transcript, so the sources are given in those words too */
  snap(only){const v={},top=D.top.map(t=>({...t,claims:chosen(t.claims,only)})).filter((t,i,a)=>!only||t.claims.length||a.slice(i+1,i+1+kids(i)).some(t=>t.claims.length));
    for(const k in V)if(k[0]==='@'&&k!=='@title'&&!k.startsWith('@s'))v[k]=V[k];
    for(const t of top){for(const c of t.claims){c.x=say(c);c.c=c.c.map(q=>[q[0],qt(q)]);if(c.alt)c.alt=c.alt.map(q=>[q[0],qt(q)]);if(done(c))v[c.id]='ok';delete c.f0;delete c.alt0}if(t.o?.c){if(V[t.o.c.id])v[t.o.c.id]=V[t.o.c.id];const now=l=>l.map(q=>[q[0],qt(q)]),o=t.o.c;t.o={...t.o,c:{...o,c:now(o.c),...(o.alt?{alt:now(o.alt)}:{})}}}}
    return JSON.parse(JSON.stringify({title:val('t'),top,ticks:v}))},looked:null,save:null,full:null,changed:null,again(){store();save()},
  /* The title was changed outside. Without one it is what the page was made with */
  title(v){put('t',v||D.title);meta()},
  /* Undo and redo, for keys pressed in the bar outside */
  unkey:e=>unkey(e),
  /* Opens or closes the menu of 'down' or 'gb', and closes the other one; null closes both */
  menu(k,key){if(k!=='down'&&!$('dm').hidden)$('down').onclick({detail:1});if(k!=='gb'){settings(false);$('kl').hidden=true}if(k)$(k).onclick({detail:key?0:1})}};
`;

/* Reads the recording that saveHTML put at the end of the page, or, with data-src, a recording beside the page that streams as it plays (the hosted demo). Uint8Array.fromBase64 is newer than the rest, so atob stands in for it */
const REC = "addEventListener('DOMContentLoaded',()=>{const R=[...document.querySelectorAll('script.rec')];if(!R.length||!D.timed)return;const L=R.map(r=>{const d=r.dataset;if(d.src){r.remove();$('player').preload='metadata';return{url:d.src,name:d.name||'recording',type:d.type||'',off:+d.off||0,arrayBuffer:()=>fetch(d.src).then(x=>x.arrayBuffer())}}const s=r.textContent;r.remove();let b;if(Uint8Array.fromBase64)b=Uint8Array.fromBase64(s);else{const t=atob(s);b=new Uint8Array(t.length);for(let i=0;i<t.length;i++)b[i]=t.charCodeAt(i)}const f=new File([b],r.dataset.name||'recording',{type:r.dataset.type||''});f.off=+r.dataset.off||0;return f});$('aud').onchange({target:{files:L}})});\n";
/* Several tracks of one meeting (a microphone and the computer's sound, or one per person) play as one recording. The longest is the player itself, which the rest follow: play, pause, seek and speed. Each can be muted.
   off: how many seconds after the player a track starts, negative if it started before. A track is quiet before its start and after its end */
const TRACKS = "const TRK=[];async function tracks(L,p){const len=f=>new Promise(r=>{const a=new Audio(),u=f.url||URL.createObjectURL(f);a.preload='metadata';a.onloadedmetadata=a.onerror=()=>{const d=a.duration;a.removeAttribute('src');a.load();URL.revokeObjectURL(u);r(isFinite(d)?d:0)};a.src=u});const d=L.length>1?await Promise.all(L.map(len)):[0],o=L.map((f,i)=>[f,d[i]]).sort((a,b)=>b[1]-a[1]).map(x=>x[0]);for(const a of TRK.splice(0)){URL.revokeObjectURL(a.src);a.remove()}if(p.src)URL.revokeObjectURL(p.src);p.muted=false;p.src=o[0].url||URL.createObjectURL(o[0]);p.dataset.name=o[0].name;for(const f of o.slice(1)){const a=document.createElement('audio');a.preload='auto';a.src=f.url||URL.createObjectURL(f);a.dataset.name=f.name;a.off=+f.off||0;a.defaultPlaybackRate=a.playbackRate=p.playbackRate;(TRK.at(-1)||p).after(a);TRK.push(a)}window.saidwhere.recs=o;window.saidwhere.offs=()=>[0,...TRK.map(a=>a.off)];listed();return o[0]}\n"
  /* What the export menu says of the recordings. One that streams from the site has no size, and an exported page doesn't have it */
  + "const big=n=>n<1e6?Math.ceil(n/1000)+' kB':(n/1e6).toFixed(1)+' MB';function takes(note,none){const R=window.saidwhere.recs||[],In=R.some(r=>r.url)?[]:R,A=[$('player'),...TRK];$('ds').innerHTML=R.map((r,i)=>{const d=A[i]?.duration,s=[R.length>1?E(r.name):'',d>0&&isFinite(d)?T(Math.round(d)):'',r.size?big(r.size):''].filter(Boolean).join(' · ');return `<button data-f=\"rec${i}\"><span><b>${R.length>1?'Recording '+(i+1):'Recording'}</b><small>${s}</small></span></button>`}).join('');if(!$('dk'))return;$('dh').textContent=In.length?'Summary, transcript and recording in one file':'Summary and transcript in one file';const n=In.reduce((n,r)=>n+r.size*4/3,25e4);$('dk').textContent=note+(In.length&&!none?`. About ${big(n)}, because the recording is in it.${window.saidwhere.notice?.()||''}`:'')}\n"
  + "function takeRec(i){const r=window.saidwhere.recs[i];if(window.saidwhere.take&&!r.url){window.saidwhere.take(r);return}const a=document.createElement('a'),u=r.url||URL.createObjectURL(r);a.href=u;a.download=r.name;document.body.append(a);a.click();a.remove();if(!r.url)setTimeout(()=>URL.revokeObjectURL(u),10000);said($('down'),'Downloaded',true,DOWN,'Export')}\nconst align=(hard)=>{const p=$('player');for(const a of TRK){const t=p.currentTime-a.off,on=t>=0&&(!isFinite(a.duration)||t<a.duration);a.playbackRate=p.playbackRate;if(!on){if(!a.paused)a.pause();if(hard)a.currentTime=Math.max(0,Math.min(t,a.duration||0));continue}if(hard||a.paused||Math.abs(a.currentTime-t)>.3)a.currentTime=t;if(!p.paused&&a.paused)a.play().catch(()=>{})}};\n{const p=$('player');p.addEventListener('play',()=>align(true));p.addEventListener('seeked',()=>align(true));p.addEventListener('pause',()=>TRK.forEach(a=>a.pause()));p.addEventListener('ratechange',()=>TRK.forEach(a=>a.playbackRate=p.playbackRate));p.addEventListener('timeupdate',()=>{if(!p.paused)align(false)})}\nfunction listed(){const b=$('trk'),m=$('trm'),A=[$('player'),...TRK];$('tp').hidden=b.hidden=!TRK.length;m.hidden=true;b.setAttribute('aria-expanded','false');b.textContent=A.length+' tracks';m.innerHTML='<p>Click a track to mute it. Seconds: when it starts after the first one</p>'+A.map((a,i)=>{const n=E(a.dataset.name||'Track '+(i+1));return `<div class=\"tr\"><button data-i=\"${i}\" aria-pressed=\"${!a.muted}\" title=\"Click to mute or unmute\">${n}</button>`+(i?`<label><input type=\"number\" step=\"0.1\" data-i=\"${i}\" value=\"${a.off}\" aria-label=\"Start of ${n}, in seconds after the first track\">s</label>`:'<span>leads</span>')+'</div>'}).join('')}\n$('trk').onclick=()=>{const m=$('trm'),o=m.hidden;m.hidden=!o;$('trk').setAttribute('aria-expanded',o)};$('trm').onclick=e=>{const x=e.target.closest('button');if(!x)return;const a=[$('player'),...TRK][+x.dataset.i];a.muted=!a.muted;x.setAttribute('aria-pressed',!a.muted)};$('trm').oninput=e=>{const x=e.target.closest('input');if(!x)return;const v=parseFloat(x.value);TRK[+x.dataset.i-1].off=isFinite(v)?v:0;align(true)};document.addEventListener('pointerdown',e=>{if(!e.target.closest('#tp')){$('trm').hidden=true;$('trk').setAttribute('aria-expanded','false')}});\n";

/* What the reader changed is read back from the browser's storage. When the page was opened from disk, any other HTML file on the computer can have written there, and the viewer puts ids into its HTML. So it only comes back in the form that the viewer writes, with sources that are in this transcript (has). Otherwise null, and the summary is shown as the AI gave it. Runs inside the viewer */
export function sound(o, has) {
  const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x), str = x => typeof x === 'string', opt = (x, f) => x === undefined || x === null || f(x), id = x => str(x) && /^[A-Za-z0-9_-]+$/.test(x), level = x => Number.isSafeInteger(x) && x >= 0;
  const cites = l => Array.isArray(l) && l.every(q => Array.isArray(q) && q.length === 2 && Number.isSafeInteger(q[0]) && has(q[0]) && str(q[1]));
  const point = c => obj(c) && id(c.id) && str(c.x) && cites(c.c) && opt(c.alt, cites) && (c.alt0 === 0 || opt(c.alt0, cites)) && opt(c.f, str) && opt(c.f0, str) && opt(c.l, level) && opt(c.n, level) && opt(c.st, s => str(s) && /^[bius]{1,4}$/.test(s));
  const heading = t => obj(t) && id(t.id) && str(t.topic) && Array.isArray(t.claims) && t.claims.every(point) && opt(t.o, o => obj(o) && point(o.c) && obj(o.was) && Object.values(o.was).every(level));
  return obj(o) && Array.isArray(o.top) && o.top.every(heading) ? o : null;
}
/* The same for the ticks, the reworded points and the details. What has another form is left out */
export function ticks(V) {
  const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  return obj(V) ? Object.fromEntries(Object.entries(V).filter(([, v]) => ['string', 'number'].includes(typeof v) || obj(v) && ['undefined', 'string'].includes(typeof v.fix))) : null;
}

/* logo: an SVG, icon: a <link> for the tab, both '' when there is no logo */
export function viewer(template, { logo = '', icon = '' } = {}) {
  let h = brand(template);
  const sub = (from, to, n = 1) => { h = all(h, from, to, n) };
  /* Settings under the app's own name, so the input screen and the viewer share light and dark */
  sub("'meeting-trace:", "'saidwhere:", 6);
  /* Not everything with a transcript is a meeting, and who speaks in a podcast doesn't attend one */
  sub('Attendee Order', 'Order of People');
  sub('>Attendees</h3>', '>People</h3>');
  sub('Add Attendee', 'Add Person', 3);
  sub("'Attendees: '", "'People: '");
  sub("n:'與會人員'", "n:'參與者'");
  sub('Click to set the meeting time', 'Click to set the time');
  sub('aria-label="Meeting timeline.', 'aria-label="Timeline.');
  sub("(f==='md'?'minutes':'meeting')", "(f==='md'?'summary':'transcript')");
  sub('</style></head>', FAMILIES + CSS + CREDIT_CSS + '\n' + LOOK + '\n</style></head>');

  /* The tab icon, and a small logo with the name beside the header's buttons, where it takes no row of its own. The page around the viewer has both already */
  sub('<title>__TITLE__</title>', `<title>__TITLE__</title>\n${icon}\n<style>\n${FONTS_MARK}\n</style>`);
  sub('<div class="tools">', `<div class="tools"><span id="sw">${logo}<span>${NAME}</span>${CREDIT}</span>`);
  /* The bar's light/dark button and the colors in the settings are one choice */
  sub("x.setAttribute('aria-pressed',x.dataset.look===at)};put();", "x.setAttribute('aria-pressed',x.dataset.look===at);window.saidwhere.looked?.(at)};put();window.saidwhere.look=k=>{if(k!==at&&Object.hasOwn(N,k)){at=k;put()}};if(ld){ld.onclick=e=>{const x=e.target.closest('button');if(!x||x.getAttribute('aria-pressed')==='true')return;const a=Object.keys(LIGHT),b=Object.keys(DARK);at=a.includes(at)?b[a.indexOf(at)]:a[b.indexOf(at)];put();try{localStorage.setItem(LK,at)}catch(e){}};ld.onkeydown=$('so').onkeydown}");
  /* The settings only choose the color: ten of them, shown as they look in the current light or dark */
  sub('  m.innerHTML=Object.entries(N).map(([k,n])=>`<button data-look="${k}" aria-label="${n}"></button>`).join(\'\');\n', "  const ld=$('ld');let G;\n");
  sub('const put=()=>{R.dataset.look=at;', "const put=()=>{R.dataset.look=at;const g=Object.hasOwn(DARK,at)?DARK:LIGHT;if(g!==G){G=g;m.innerHTML=Object.entries(G).map(([k,n])=>`<button data-look=\"${k}\" aria-label=\"${n}\" data-tip=\"${n}\"></button>`).join('')}if(ld)for(const x of ld.children)x.setAttribute('aria-pressed',(x.dataset.ld==='dark')===(G===DARK));");
  sub('<div class="gs">', `<div class="gs">${services('sv')}`);
  sub('<div class="gf"><button id="kb" aria-controls="kl">Keyboard Shortcuts<kbd>?</kbd></button></div>', foot({ id: 'kb', list: 'kl' }));
  sub('<h3 id="g1">Appearance</h3>', '<h3 id="g1">Appearance</h3><div id="ld" class="sg" role="group" aria-label="Light or Dark"><button data-ld="light">Light</button><button data-ld="dark">Dark</button></div>');

  /* The transcript is on the dark shell of the cassette, in the dark look of the same hue. The player is there too, or on paper, as the settings say. It is solid unless the reader wants to see through it */
  sub("pc='same';try{", "pc='same';const pair=dark=>{const a=Object.keys(LIGHT),b=Object.keys(DARK),i=Math.max(a.indexOf(at),b.indexOf(at));return(dark?b:a)[i]};try{");
  sub("const tone=()=>{const a=Object.keys(LIGHT),b=Object.keys(DARK),c=pc==='contrast';if(c)$('pb').dataset.look=a.includes(at)?b[a.indexOf(at)]:a[b.indexOf(at)];else delete $('pb').dataset.look;", "const tone=()=>{$('pb').dataset.look=pair(pc!=='contrast');$('tx').dataset.look=pair(true);");
  sub('<button data-pc="same">Match</button><button data-pc="contrast">Contrast</button>', '<button data-pc="same">Dark</button><button data-pc="contrast">Light</button>');
  sub('step="5" value="30"', 'step="5" value="100"');
  /* Its key says what it does, and so does the button that folds the headings */
  sub("$('pp').setAttribute('aria-label',l);", "$('pp').setAttribute('aria-label',l);$('pp').dataset.name=p.paused?'Play':'Pause';");
  sub("b.title=l+' (Space)';b.setAttribute('aria-label',l)", "b.title=l+' (Space)';b.dataset.name=l;b.setAttribute('aria-label',l)");
  sub("b.dataset.tip=l;b.setAttribute('aria-label',l);", "b.dataset.name=l;b.setAttribute('aria-label',l);");
  sub("if(b.dataset.tip===l)return;", "if(b.dataset.name===l)return;");
  sub(' data-tip="Search Transcript"', '');
  /* The timeline is as wide as a ribbon where there is room, and a thread leads from the source that is open to its sentence */
  sub('width="16"', 'width="${ax}"', 4);
  sub("mw=M.clientWidth;if(!h)return;\n", "mw=M.clientWidth,ax=mw>70?42:16;if(!h)return;\n");
  sub("width=\"${qs&&k===qi?22:18}\" height=\"6\"", "width=\"${mw>70?mw:qs&&k===qi?22:18}\" height=\"6\"");
  sub('<text x="${mw-2}"', '<text x="${mw-(mw>70?7:2)}"');
  sub("M.innerHTML=g;\n}", `M.innerHTML=g;
  const b2=$('tx'),q=sel&&(sel.c[qi]||sel.c[0]),e=q&&mw>70&&$('s'+q[0]),y2=e?mid(e,b2)+18:-1,y1=e&&Y(by[q[0]].t,h);$('wire').style.left=b2.offsetLeft+'px';
  $('wire').innerHTML=y2>0&&y2<h?\`<path d="M0 \${y1}C24 \${y1} 20 \${y2} 44 \${y2}" fill="none" stroke="var(--red)" stroke-width="3"/>\`:''}`);
  sub('<section id="tx"', '<svg id="wire" aria-hidden="true"></svg><section id="tx"');
  /* Pressing the timeline draws it anew, so what was pressed may be gone from it by now */
  sub('e.target.closest(CTRL)||bar2(e)', 'e.composedPath().some(n=>n.matches?.(CTRL))||bar2(e)');
  /* A name stands above the first sentence of whoever begins to speak */
  sub("const b=back[s.id];\n", "const b=back[s.id],nw=s.w!==pw;pw=s.w;\n"); sub("let pa=null,h='';", "let pa=null,pw=null,h='';"); sub("${b?' c':''}${cur", "${b?' c':''}${nw?' nw':''}${cur");

  /* Every heading starts open, so that no flagged point is out of sight */
  sub('open=new Set(OPEN)', 'open=new Set(D.top.map(t=>t.id))');
  sub('if(go){goto(c.c[n][0]);nearby()}draw()}', 'if(go){goto(c.c[n][0]);nearby()}above(c);draw()}');
  /* The player grows when it plays, which can cover a point that was above it */
  sub('live();if(o)keepUp();railLater()}', "live();if(o){keepUp();if(sel&&$('c'+sel.id)?.getBoundingClientRect().top<$('pb').getBoundingClientRect().top)above(sel)}railLater()}");
  sub('<span class="dot" role="img" aria-label="Flagged"></span>', '<span class="dot" role="img" aria-label="Flagged" title="Flagged: open to see why"></span>');
  /* Without times a sentence or a source can only be read aloud, so there is nothing to ask, wherever it is clicked */
  sub('if(!D.timed){if(hard)need(s);return}', 'if(!D.timed){need(s);return}');
  /* Going on without audio is only for now. Kept, it would leave the times dead for good, with nothing to say why */
  sub("try{mute=!!localStorage.getItem(KEY+'-norec')}catch(e){}", '');
  sub("$('nr').onclick=()=>{$('ask').close();hush2(true);point(true)};", "$('nr').onclick=()=>{$('ask').close();point(true)};");
  /* The page around the viewer says where the ticks and edits are kept (bin). */
  /* A saved file starts with the summary as it was then (now), until the reader changes something in it. Without storage it still has that */
  sub("const KEY=D.key,", `const bin=()=>window.frameElement?.bin?.()||localStorage,got=k=>{try{return JSON.parse(bin().getItem(k))}catch(e){return null}},sound=${sound},ticks=${ticks},KEY=D.key,`);
  sub('const o=JSON.parse(localStorage.getItem(DOC));', 'const o=sound(got(DOC),i=>Object.hasOwn(by,i))||D.now?.[0];');
  sub('let V={};try{V=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){}', 'let V=ticks(got(KEY))||D.now?.[1]||{};');

  /* When the browser has no more room, the page around the viewer says so. It also notes when something was changed, not merely written once more */
  sub("const store=()=>{try{localStorage.setItem(DOC,JSON.stringify({top:D.top,v:3}))}catch(e){}}", "let sd=JSON.stringify(D.top);const store=()=>{const t=JSON.stringify(D.top);try{bin().setItem(DOC,JSON.stringify({top:D.top,v:3}));if(t!==sd){sd=t;window.saidwhere.changed?.()}}catch(e){window.saidwhere.full?.()}}");
  sub("const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(V))}catch(e){}};", "let sv=JSON.stringify(V);const save=()=>{const t=JSON.stringify(V);try{bin().setItem(KEY,t);if(t!==sv){sv=t;window.saidwhere.changed?.()}}catch(e){window.saidwhere.full?.()}};");

  /* The marks */
  sub(',say=c=>fix(c)||c.x;', ',say=c=>fix(c)||c.x;' + CODE);
  sub('${badge(c)}</span>`+', '${badge(c)}</span>`+under(c,on)+');
  sub('<p class="warn">${E(c.f)}</p>`:\'\'}', '<p class="warn">${E(c.f)}</p>`:\'\'}${offers(c)}');
  sub('${E(say(c).trim()?say(c):BLANK)}', "${E(say(c).trim()?say(c):c.me?BLANK:'(no text)')}");
  sub('y.textContent=v||BLANK;', "y.textContent=v||(c.me?BLANK:'(no text)');");
  sub("const mark=(c=sel)=>{const n=$('c'+c.id);save();commit();prog();if(!n)return;", "const mark=(c=sel)=>{const n=$('c'+c.id);save();commit();prog();if(!n)return;notes(n,c);");
  sub("if((i=g('x'))!==undefined)", "if((i=g('use'))!==undefined){use(c,+i);return true}\n  if((i=g('x'))!==undefined)");

  /* Merging keeps the offers of both points; Restore Original brings back what the point came with */
  sub("k2=done(t)&&done(c);if(c.f", "k2=done(t)&&done(c);if(c.alt){t.alt0??=t.alt||0;t.alt=[...t.alt||[],...c.alt]}if(c.f");
  sub('delete V[c.id];if(c.f0!==undefined)', 'delete V[c.id];if(c.alt0!==undefined){if(c.alt0)c.alt=c.alt0;else delete c.alt;delete c.alt0}if(c.f0!==undefined)');
  sub('delete n.f0;', 'delete n.f0;delete n.alt0;');

  /* The tick is cleared when the text changes, and the point says why */
  const typing = part(h, /if\(sel\.me\)\{sel\.x=e\.target\.value;.*?;mark\(\)\};$/m, 'the handler for typing in a point');
  sub(typing, 'retext(e.target.value);mark()};');
  sub('if(v?.fix)v.k=v.k?0:1;', 'if(v?.fix){v.k=v.k?0:1;delete v.u}');
  sub('if(c.me)c.x=t.topic;else', 'if(c.me){c.x=t.topic;delete V[c.id]}else');

  /* Export */
  /* The page is first, and has a page of the menu for itself. The recordings come last, one button for each (takes) */
  sub('<div data-p=""><button data-to="summary"', '<div data-p=""><button data-to="html" data-n="›" class="web"><span><b>HTML Page</b><small id="dh"></small></span></button><button data-to="summary"');
  sub('<small>Plain text or subtitles</small></span></button></div>', '<small>Plain text or subtitles</small></span></button><div id="ds"></div></div><div data-p="html" class="web" role="group" aria-label="HTML Page" hidden><button data-to="" class="bk" aria-label="Back from HTML Page">HTML Page</button><div id="xh" class="sg" role="group" aria-label="Which Points"><button data-xo="all">All</button><button data-xo="ok">Checked Only</button></div><button data-f="html">Download</button><small id="dk"></small></div>');
  sub("for(const x of m.querySelectorAll('[data-p=summary] [data-f]'))", "for(const x of m.querySelectorAll('[data-p=summary] [data-f],[data-p=html] [data-f]'))");
  sub("[$('so'),$('xo'),$('mx'),$('pc')]", "[$('so'),$('xo'),$('xh'),$('mx'),$('pc')].filter(Boolean)");
  /* Times that may be off are said to be so, here and in a page that was exported */
  sub('<div id="pe"></div></div>', '<div id="pe"></div><p id="drift" role="note" hidden></p></div>');
  sub('#pe{display:flex;', '#drift{margin-top:8px;font-size:14px;line-height:19px;color:var(--mut)}#pe{display:flex;');
  sub("$('gb').onclick=", "if(D.timing){$('drift').textContent=D.timing==='earlier'?'This transcript was made from an earlier download of the episode. If its ads have changed since, the times may be off.':'This is the show’s own transcript. If ads were added to the audio, the times may be off.';$('drift').hidden=false}$('gb').onclick=");
  sub("$('gb').onclick=", "if($('sv'))$('sv').onclick=()=>{settings(false);window.saidwhere.services?.()};if($('intro'))$('intro').onclick=()=>settings(false);$('gb').onclick=");
  sub("(only,f)=>f==='copy'?copy(only):", "(only,f)=>/^rec/.test(f)?takeRec(+f.slice(3)):f==='html'?window.saidwhere.save?.(only):f==='copy'?copy(only):");
  const note = part(h, /none=xo==='ok'&&!k;\$\('dn'\)\.textContent=none\?.*?;for\(/, 'the note in the export menu');
  sub(note, "z=C.filter(c=>c.f&&!done(c)&&say(c).trim()).length,none=xo==='ok'&&!k;note=none?'Nothing is checked yet. Choose All to export every point.':xo==='ok'?`${k} checked of ${n} points`:`All ${n} points${z?`, ${z} still flagged`:''}`;$('dn').textContent=note;takes(note,none);for(");

  /* Without a recording the player has nothing to play, so only the buttons to load one and to read the transcript aloud are left, in the corner. Reading aloud brings the whole bar back.
     Without times there can be no recording, so there is only the button to read aloud */
  sub('id="fl" data-tip="Load Recording">', 'id="fl">'); sub('<input type="file" id="aud"', '<span aria-hidden="true">Load Recording</span><input type="file" multiple id="aud"'); sub('<input type="file" id="aud2"', '<input type="file" multiple id="aud2"');
  /* The tracks button stands before the speed, and only shows when there are several */
  sub("e.target.closest?.('#fx,#sx,#find,#tn,#hd input')", "e.target.closest?.('#fx,#sx,#find,#tn,#hd input,#trm input,#qp')");
  sub('<div id="sp">', '<div id="tp" hidden><button id="trk" hidden aria-expanded="false" aria-controls="trm"></button><div id="trm" hidden></div></div><div id="sp">');
  sub("const B=$('pb');if(rk||", "const B=$('pb');B.classList.toggle('bare',!rk&&!$('player').src);if(rk||");
  /* The recording that plays is the one an exported page takes along */
  sub("e=>{const f=e.target.files[0];if(!f)return;const p=$('player');if(p.src)URL.revokeObjectURL(p.src);p.src=URL.createObjectURL(f);", "async e=>{const L=[...e.target.files];if(!L.length)return;const p=$('player'),f=await tracks(L,p);$('pb').classList.remove('bare');");
  /* A page exported with its recording has it at the end, in base64. It plays as if it had been loaded by hand */
  sub('\npick(null);\n}</script>', "\n$('pb').classList.toggle('bare',!$('player').src);pick(null);\n" + TRACKS + REC + "}</script>");
  /* The timeline counts minutes, and says so */
  sub('fill="var(--mut)">${m}</text>', 'fill="var(--mut)">${m}${D.timed?\'m\':\'\'}</text>');
  /* The times in the accent's color are of sentences the summary cites */
  sub(' title="\'+(dry()', ' title="\'+(b?\'Cited by the summary. \':\'\')+(dry()');
  return h;
}
