import{i as e,n as t,s as n,t as r}from"./useThemeClasses-BShFo365.js";import{D as i,k as a}from"./index-kFg9C4qG.js";import{n as o}from"./useDocumentTitle-Ccyfjjac.js";import{n as s}from"./ErrorBanner-ChFKOs2x.js";import{t as c}from"./Models-DCCNKZGZ.js";import{i as l,r as u,t as d}from"./bomTree-B5F0XAZg.js";import{n as f,r as p,t as m}from"./ImageLightbox-CS_nwMIr.js";var h=n(e(),1),g=14,_=12,v=4,y=10,b=28,x=22,S=4,C=18,w={boxNumber:13.6,boxName:11.5,partNumber:12,partName:12,qty:12},T=(e,t)=>e.length*w[t]*.56;function E(e,t){return!e.catalogNumber==!t.catalogNumber?e.catalogNumber.localeCompare(t.catalogNumber,void 0,{numeric:!0})||e.name.localeCompare(t.name,void 0,{numeric:!0}):e.catalogNumber?-1:1}function D(e,t){let n=(e??``).trim();return n===t.trim()?``:n}var O=e=>e>1?`×${e}`:``;function k(e,t,n){return{...e,boxCx:e.boxCx+t,boxes:e.boxes.map(e=>({...e,x:e.x+t,y:e.y+n})),parts:e.parts.map(e=>({...e,x:e.x+t,y:e.y+n})),lines:e.lines.map(([e,r,i,a])=>[e+t,r+n,i+t,a+n])}}function A(e){let t=(n,r,i)=>{let a=d(e,n),o=i.length!==0&&u(a),s=a&&!o&&!i.includes(n);return{id:n,catalogNumber:a?.catalogNumber?.trim()||``,name:a?.name||(a?``:n),quantity:r,bought:o,missing:!a,imageSrc:p(a),parts:s?(a.parts||[]).map(t=>{let n=e.parts.get(t.partID);return{id:t.partID,catalogNumber:n?.catalogNumber?.trim()||``,name:n?.name||t.partID,quantity:t.quantity??1,purchased:c(n),imageSrc:p(n)}}):[],subs:s?(a.subAssemblies||[]).map(e=>t(e.bomID,e.quantity??1,[...i,n])):[]}};return t(e.rootId,1,[])}function j(e,t={}){let n=t.measure??T,r=t.assemblyImages?52:46,i=t.partImages?32:22,a=0,o=(e,r,i,a)=>{let o=a?48:0;if(!t.longNames)return 184+o;let s=O(i),c=n(e||r,`boxNumber`)+(s?n(` ${s}`,`boxNumber`):0),l=e&&r?n(r,`boxName`):0;return Math.max(184,Math.ceil(20+o+Math.max(c,l)+6))},s=e=>{let r=[e.catalogNumber?n(e.catalogNumber,`partNumber`):0,e.name?n(e.name,`partName`):0,e.quantity>1?n(O(e.quantity),`qty`):0].filter(e=>e>0),i=Math.ceil(r.reduce((e,t)=>e+t,0)+6*(r.length-1)+6);return t.longNames?i:Math.min(200,i)},c=(e,t,n,r,a)=>{let o=e=>n+e*i+i/2;return e.forEach((e,n)=>{r.push([t,o(n),t+_,o(n)]),a.push({...e,x:t+_+v,y:o(n)-i/2})}),{lastRowY:o(e.length-1),bottom:n+e.length*i}},l=e=>16+Math.max(...e.map(e=>e.w+(e.imageSrc?34:0))),u=(e,n)=>{let d=e.catalogNumber.trim(),f=D(e.name,d),p=e.quantity,m=t.assemblyImages?e.imageSrc:``,h={key:`b${a++}`,bomId:e.id,x:0,y:0,w:o(d,f,p,!!m),h:r,catalogNumber:d,name:f,quantity:p,root:n,bought:!n&&e.bought,missing:e.missing,imageSrc:m},_=e.parts.map(e=>{let n=e.catalogNumber.trim(),r={key:`p${a++}`,partId:e.id,x:0,y:0,w:0,h:i,catalogNumber:n,name:D(e.name,n),quantity:e.quantity,purchased:e.purchased,imageSrc:t.partImages?e.imageSrc:``};return{...r,w:s(r)}}).filter(e=>!(t.hidePurchased&&e.purchased)).sort((e,t)=>Number(e.purchased)-Number(t.purchased)||E(e,t)),v=[...e.subs].sort((e,t)=>E({catalogNumber:e.catalogNumber.trim(),name:e.name},{catalogNumber:t.catalogNumber.trim(),name:t.name})).map(e=>u(e,!1)),w=[],T=[h],O=[];if(v.length===0){let e=r,t=h.w;if(_.length>0){let n=c(_,g,r+y,w,O);w.push([g,r,g,n.lastRowY]),e=n.bottom,t=Math.max(t,g+l(_))}return{width:t,height:e,boxCx:h.w/2,boxes:T,parts:O,lines:w}}let A=r+44,j=_.length>0&&!n,M=_.length>0&&n,N=j?0+l(_)+b:M?30:0,P=N,F=v.map(e=>{let t=k(e,N,A);return N+=e.width+b,t}),I=N-b,L=(F[0].boxCx+F[F.length-1].boxCx)/2;h.x=Math.max(P,L-h.w/2);let R=h.x+h.w/2,z=r+x;w.push([R,r,R,z]);let B=[R,...F.map(e=>e.boxCx)];w.push([Math.min(...B),z,Math.max(...B),z]);for(let e of F)w.push([e.boxCx,z,e.boxCx,A]),T.push(...e.boxes),O.push(...e.parts),w.push(...e.lines);let V=A+Math.max(...v.map(e=>e.height)),H=V,U=Math.max(I,h.x+h.w);if(_.length>0){let e=j?0:S,t=j?r+y:V+C;w.push([e,r/2,h.x,r/2]);let n=c(_,e,t,w,O);w.push([e,r/2,e,n.lastRowY]),H=Math.max(H,n.bottom),U=Math.max(U,e+l(_))}return{width:U,height:H,boxCx:R,boxes:T,parts:O,lines:w}},d=u(e,!0);return{width:d.width,height:d.height,boxes:d.boxes,parts:d.parts,lines:d.lines}}var M=`/*
 * The assembly tree diagram (AssemblyTreePage.tsx). Colours come from the
 * shared Table's theme variables (css/table.css, .table-theme-vars), as in
 * the extension panel, so it follows the site's light / dark theme. Font
 * sizes match the measuring in AssemblyTreePage.tsx (FONTS).
 */

.assembly-tree-viewport {
  overflow: auto;
  max-height: calc(100vh - 150px);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-main);
  cursor: grab;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  touch-action: none;
}

.assembly-tree-viewport:active {
  cursor: grabbing;
}

.assembly-tree-canvas {
  position: relative;
  transform-origin: 0 0;
  user-select: none;
}

.assembly-tree-lines {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.assembly-tree-lines line {
  stroke: var(--text-subdued);
  stroke-width: 1.25;
  shape-rendering: crispEdges;
}

/* A box: its text, then its image on the right (padding and gap: assemblyTreeLayout.ts). */
.assembly-tree-box {
  position: absolute;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: var(--bg-surface);
  color: var(--text-main);
  text-decoration: none;
  cursor: pointer;
  box-shadow: 0 1px 2px var(--shadow-color);
  transition: background-color 120ms ease, border-color 120ms ease;
}

.assembly-tree-box:hover {
  background: var(--bg-surface-hover);
  border-color: var(--btn-primary-bg);
}

.assembly-tree-box.is-root {
  border: 2px solid var(--btn-primary-bg);
}

.assembly-tree-box.is-bought,
.assembly-tree-box.is-missing {
  border-style: dashed;
  color: var(--text-muted);
}

.assembly-tree-box-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
}

.assembly-tree-box .assembly-tree-number {
  font-weight: 600;
  font-size: 13.6px;
  color: var(--text-heading);
}

.assembly-tree-box.is-bought .assembly-tree-number,
.assembly-tree-box.is-missing .assembly-tree-number {
  color: var(--text-muted);
}

.assembly-tree-box .assembly-tree-name {
  font-size: 11.52px;
  color: var(--text-muted);
}

.assembly-tree-box-text > span,
.assembly-tree-part-text > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* A part: its text (number, name, quantity; gap: PART_TEXT_GAP), then its image. */
.assembly-tree-part {
  position: absolute;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  font-size: 12px;
  color: var(--text-main);
  white-space: nowrap;
}

.assembly-tree-part-text {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
}

.assembly-tree-part .assembly-tree-number {
  flex-shrink: 0;
  font-weight: 600;
}

.assembly-tree-part .assembly-tree-name {
  min-width: 0;
  color: var(--text-muted);
}

/* Bought parts: greyed, and italic too (not by colour alone). */
.assembly-tree-part.is-purchased,
.assembly-tree-part.is-purchased .assembly-tree-number,
.assembly-tree-part.is-purchased .assembly-tree-name {
  color: var(--text-subdued);
  font-weight: 400;
  font-style: italic;
}

.assembly-tree-qty {
  flex-shrink: 0;
  font-weight: 400;
  color: var(--text-subdued);
}

.assembly-tree-image {
  flex-shrink: 0;
  overflow: hidden;
  border-radius: 4px;
  background: var(--bg-main);
}

/* A click enlarges it (ImageLightbox). */
.assembly-tree-image {
  cursor: zoom-in;
}

/* Not a link (a missing assembly; any box in the panel). */
.assembly-tree-box.is-static {
  cursor: default;
}

.assembly-tree-box.is-static:hover {
  background: var(--bg-surface);
  border-color: var(--border-color);
}

.assembly-tree-box.is-root.is-static:hover {
  border-color: var(--btn-primary-bg);
}

.assembly-tree-counts {
  opacity: 0.75;
}

/* In the extension panel: below its header, at sidebar width. */
.assembly-tree-viewport.in-panel {
  max-height: calc(100vh - 210px);
  min-height: 240px;
}

.assembly-tree-image img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

.tree-btn {
  min-width: 28px;
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid #3f3f46;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.tree-btn:hover {
  background: rgba(127, 127, 127, 0.15);
}

body.light-theme-active .tree-btn {
  border-color: #d4d4d8;
}
`,N=96/25.4,P=297*N,F=210*N,I=8*N,L=44,R=1e4,z=e=>e.replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]);function B(e,t){let n=e>=t,r=(n?P:F)-2*I,i=(n?F:P)-2*I-L;return{landscape:n,scale:Math.min(1,r/e,i/t)*.98}}async function V({canvas:e,width:t,height:n,title:r,subtitle:i}){let{landscape:a,scale:o}=B(t,n),s=e.cloneNode(!0);s.style.transform=`scale(${o})`,s.querySelectorAll(`img`).forEach(e=>e.setAttribute(`loading`,`eager`));let c=`<!doctype html>
<html><head><meta charset="utf-8">
<title>${z(r)}</title>
<style>
${M}
  @page { size: A4 ${a?`landscape`:`portrait`}; margin: ${I/N}mm; }
  html, body { margin: 0; background: #fff; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  /* Print colours: dark on white (the screen's theme variables, redefined). */
  .print-tree {
    --bg-main: #fff; --bg-surface: #fff; --bg-surface-hover: #fff;
    --text-main: #111; --text-heading: #000; --text-muted: #444; --text-subdued: #666;
    --border-color: #333; --btn-primary-bg: #1e40af; --shadow-color: transparent;
    width: ${t*o}px; height: ${n*o}px; overflow: hidden;
  }
  .print-tree .assembly-tree-lines line { stroke: #333; }
  .print-heading { height: ${L}px; box-sizing: border-box; }
  .print-heading h1 { font-size: 16pt; margin: 0; }
  .print-heading div { font-size: 9pt; color: #555; }
</style></head>
<body>
  <div class="print-heading"><h1>${z(r)}</h1>${i?`<div>${z(i)}</div>`:``}</div>
  <div class="print-tree">${s.outerHTML}</div>
</body></html>`,l=document.createElement(`iframe`);l.setAttribute(`aria-hidden`,`true`),l.style.cssText=`position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;`,document.body.appendChild(l);let u=l.contentWindow,d=l.contentDocument;if(!u||!d)throw l.remove(),Error(`The browser didn't allow the print frame`);d.open(),d.write(c),d.close(),await Promise.race([Promise.all(Array.from(d.images,e=>e.complete?void 0:new Promise(t=>{e.addEventListener(`load`,()=>t(),{once:!0}),e.addEventListener(`error`,()=>t(),{once:!0})}))),new Promise(e=>setTimeout(e,R))]);let f=document.title;document.title=r;let p=!1,m=()=>{p||(p=!0,document.title=f,l.remove())};u.addEventListener(`afterprint`,()=>setTimeout(m,0)),u.focus(),u.print(),setTimeout(m,6e4)}var H=t(),U=.1,W=2,G=24,K=e=>Math.min(W,Math.max(U,Math.round(e*100)/100)),q=`demacia-bom:assembly-tree`,J={hidePurchased:!0,longNames:!1,assemblyImages:!1,partImages:!1},Y=[[`hidePurchased`,`Hide standard parts`],[`longNames`,`Long names`],[`assemblyImages`,`Assembly images`],[`partImages`,`Part images`]];function X(){let e={...J};try{let t=JSON.parse(localStorage.getItem(q)||`{}`);for(let[n]of Y){let r=t?.[n];typeof r==`boolean`&&(e[n]=r)}}catch{}return e}var Z=`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`,Q={boxNumber:`600 13.6px ${Z}`,boxName:`400 11.52px ${Z}`,partNumber:`600 12px ${Z}`,partName:`400 12px ${Z}`,qty:`400 12px ${Z}`},$=null;function ee(e,t){$??=document.createElement(`canvas`);let n=$.getContext(`2d`);return n?(n.font=Q[t],n.measureText(e).width):e.length*7}function te({input:e,printTitle:t,boxHref:n,boxLinkHint:r,viewportClassName:i=``}){let[a,o]=(0,h.useState)(X),[c,l]=(0,h.useState)(null),[u,d]=(0,h.useState)(null),[p,g]=(0,h.useState)(!1),[_,v]=(0,h.useState)(null),y=(0,h.useRef)(null),b=(0,h.useRef)(null),x=(0,h.useRef)(null),S=(e,t)=>{o(n=>{let r={...n,[e]:t};try{localStorage.setItem(q,JSON.stringify(r))}catch{}return r})},C=(0,h.useMemo)(()=>j(e,{...a,measure:ee}),[e,a]),w=C.width+48,T=C.height+48,E=()=>{let e=y.current?.clientWidth??w;return K(Math.floor(Math.min(1,e/w)*100)/100)};(0,h.useEffect)(()=>{c===null&&l(E())},[C]);let D=c??1;(0,h.useEffect)(()=>{let e=y.current;if(!e)return;let t=e=>{e.ctrlKey&&(e.preventDefault(),l(t=>K((t??1)*(e.deltaY<0?1.1:1/1.1))))};return e.addEventListener(`wheel`,t,{passive:!1}),()=>e.removeEventListener(`wheel`,t)},[]);let k=e=>{if(e.button!==0||e.target.closest(`a, .assembly-tree-image`))return;let t=y.current;t&&(x.current={x:e.clientX,y:e.clientY,left:t.scrollLeft,top:t.scrollTop},t.setPointerCapture(e.pointerId))},A=e=>{let t=y.current;!x.current||!t||(t.scrollLeft=x.current.left-(e.clientX-x.current.x),t.scrollTop=x.current.top-(e.clientY-x.current.y))},M=()=>{x.current=null},N=(0,h.useMemo)(()=>[...new Set([...C.boxes,...C.parts].map(e=>e.imageSrc).filter(Boolean))],[C]),P=(e,t)=>{e.preventDefault(),e.stopPropagation(),d(t)},F=`${C.boxes.length} assemblies, ${C.parts.length} parts${a.hidePurchased?` (standard parts hidden)`:``}`;return(0,H.jsxs)(`div`,{className:`assembly-tree-view space-y-2`,children:[(0,H.jsxs)(`div`,{className:`assembly-tree-controls flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs`,children:[(0,H.jsx)(`span`,{className:`assembly-tree-counts mr-auto`,children:F}),Y.map(([e,t])=>(0,H.jsxs)(`label`,{className:`flex items-center gap-1.5 mr-1 cursor-pointer select-none`,children:[(0,H.jsx)(`input`,{type:`checkbox`,checked:a[e],onChange:t=>S(e,t.target.checked)}),t]},e)),(0,H.jsxs)(`span`,{className:`flex items-center gap-1`,children:[(0,H.jsx)(`button`,{type:`button`,className:`tree-btn`,onClick:()=>l(K(D/1.25)),"aria-label":`Zoom out`,children:`−`}),(0,H.jsxs)(`span`,{className:`w-10 text-center tabular-nums`,children:[Math.round(D*100),`%`]}),(0,H.jsx)(`button`,{type:`button`,className:`tree-btn`,onClick:()=>l(K(D*1.25)),"aria-label":`Zoom in`,children:`+`}),(0,H.jsx)(`button`,{type:`button`,className:`tree-btn`,onClick:()=>l(E()),children:`Fit`}),(0,H.jsx)(`button`,{type:`button`,className:`tree-btn`,onClick:()=>l(1),children:`100%`})]}),(0,H.jsx)(`button`,{type:`button`,onClick:async()=>{if(b.current){g(!0),v(null);try{await V({canvas:b.current,width:w,height:T,title:t,subtitle:`${F} · ${new Date().toLocaleDateString(`en-GB`)}`})}catch(e){v(e?.message||String(e))}finally{g(!1)}}},disabled:p,title:`Print the tree as shown on one page, or choose Save as PDF in the print window`,className:`px-3 py-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md font-semibold`,children:p?`Preparing…`:`Print / PDF`})]}),(0,H.jsx)(m,{src:u,images:N,onClose:()=>d(null)}),_&&(0,H.jsxs)(s,{onDismiss:()=>v(null),children:[`Couldn't print the assembly tree: `,_]}),(0,H.jsx)(`div`,{ref:y,className:`table-theme-vars assembly-tree-viewport ${i}`,onPointerDown:k,onPointerMove:A,onPointerUp:M,onPointerCancel:M,children:(0,H.jsx)(`div`,{style:{width:w*D,height:T*D},children:(0,H.jsxs)(`div`,{ref:b,className:`assembly-tree-canvas`,style:{width:w,height:T,transform:`scale(${D})`},children:[(0,H.jsx)(`svg`,{className:`assembly-tree-lines`,width:w,height:T,"aria-hidden":`true`,children:C.lines.map(([e,t,n,r],i)=>(0,H.jsx)(`line`,{x1:e+G,y1:t+G,x2:n+G,y2:r+G},i))}),C.boxes.map(e=>{let t=e.missing?null:n?.(e.bomId)??null,i={className:`assembly-tree-box${e.root?` is-root`:``}${e.bought?` is-bought`:``}${e.missing?` is-missing`:``}${t?``:` is-static`}`,style:{left:e.x+G,top:e.y+G,width:e.w,height:e.h,padding:`4px 10px`,gap:8},title:[e.catalogNumber,e.name,e.bought?`Bought whole`:``,e.missing?`Not in the database`:t?r??``:``].filter(Boolean).join(`
`)},a=(0,H.jsxs)(H.Fragment,{children:[(0,H.jsxs)(`span`,{className:`assembly-tree-box-text`,children:[(0,H.jsxs)(`span`,{className:`assembly-tree-number`,children:[e.catalogNumber||e.name||`No catalog #`,e.quantity>1&&(0,H.jsxs)(`span`,{className:`assembly-tree-qty`,children:[` `,O(e.quantity)]})]}),e.catalogNumber&&e.name&&(0,H.jsx)(`span`,{className:`assembly-tree-name`,children:e.name}),e.missing&&(0,H.jsx)(`span`,{className:`assembly-tree-name`,children:`Not in the database`})]}),e.imageSrc&&(0,H.jsx)(`span`,{className:`assembly-tree-image`,style:{width:40,height:40},title:`Click to enlarge image`,onClick:t=>P(t,e.imageSrc),children:(0,H.jsx)(f,{src:e.imageSrc,alt:``,loading:`lazy`,draggable:!1})})]});return t?(0,H.jsx)(`a`,{href:t,draggable:!1,...i,children:a},e.key):(0,H.jsx)(`div`,{...i,children:a},e.key)}),C.parts.map(e=>(0,H.jsxs)(`div`,{className:`assembly-tree-part${e.purchased?` is-purchased`:``}`,style:{left:e.x+G,top:e.y+G,height:e.h},title:[e.catalogNumber,e.name,O(e.quantity)].filter(Boolean).join(`  `),children:[(0,H.jsxs)(`span`,{className:`assembly-tree-part-text`,style:{width:e.w},children:[e.catalogNumber&&(0,H.jsx)(`span`,{className:`assembly-tree-number`,children:e.catalogNumber}),e.name&&(0,H.jsx)(`span`,{className:`assembly-tree-name`,children:e.name}),e.quantity>1&&(0,H.jsx)(`span`,{className:`assembly-tree-qty`,children:O(e.quantity)})]}),e.imageSrc&&(0,H.jsx)(`span`,{className:`assembly-tree-image`,style:{width:28,height:28,marginLeft:6},title:`Click to enlarge image`,onClick:t=>P(t,e.imageSrc),children:(0,H.jsx)(f,{src:e.imageSrc,alt:``,loading:`lazy`,draggable:!1})})]},e.key))]})})})]})}var ne=e=>`#/bom/${encodeURIComponent(e)}`;function re(){let{bomId:e=``}=a(),t=r(),[n,c]=(0,h.useState)(null),[u,d]=(0,h.useState)(null);o(n?`Tree: ${n.root.catalogNumber||n.root.name||e}`:null),(0,h.useEffect)(()=>{let t=!1;return l(e).then(e=>{t||c(e)}).catch(e=>{t||d(e?.message||String(e))}),()=>{t=!0}},[e]);let f=(0,h.useMemo)(()=>n?A(n):null,[n]),p=n?.root.catalogNumber||``,m=n?.root.name&&n.root.name!==p?n.root.name:``;return(0,H.jsx)(`div`,{className:`min-h-screen p-4 sm:p-6 ${t.page}`,children:(0,H.jsxs)(`div`,{className:`space-y-3`,children:[(0,H.jsxs)(`div`,{children:[(0,H.jsx)(`h1`,{className:`text-2xl font-bold tracking-tight`,children:n?p||m||e:`Assembly tree`}),n&&(0,H.jsxs)(`p`,{className:`text-xs ${t.textMuted}`,children:[m?`${m} · `:``,(0,H.jsx)(i,{to:`/bom/${encodeURIComponent(e)}`,className:`underline`,children:`BOM table`})]})]}),u&&(0,H.jsx)(s,{title:`Couldn't load the assembly tree`,children:u}),!n&&!u&&(0,H.jsx)(`p`,{className:t.textMuted,children:`Loading…`}),f&&(0,H.jsx)(te,{input:f,printTitle:`${[p,m].filter(Boolean).join(` `)||e} - assembly tree`,boxHref:ne,boxLinkHint:`Open its BOM`})]})})}export{re as default};