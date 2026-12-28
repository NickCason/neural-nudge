// A plain file server for tests and previews: node tools/serve.mjs <folder> <port>
// DIAG=1: a page asked for with ?diag tells how it fared and sends a picture of itself, for browsers on other machines; with &run it first runs local/run.js.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const [root = 'dist', port = 5348] = process.argv.slice(2)
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', webp: 'image/webp', ico: 'image/x-icon', jpg: 'image/jpeg', avif: 'image/avif', mp3: 'audio/mpeg', woff2: 'font/woff2', hdr: 'application/octet-stream', svg: 'image/svg+xml' }
// What the page tells when it was asked for with ?diag=<seconds>: how fast, which card, what went wrong, and a photograph of its picture.
// What a page tells when it was asked for with ?diag=<seconds>: how fast, which card, what went wrong, and a photograph.
const DIAG = `<script>window.__bad=[];addEventListener('error',e=>__bad.push(String(e.message||'did not load').slice(0,2500)),true);addEventListener('unhandledrejection',e=>__bad.push(String(e.reason&&e.reason.message||e.reason).slice(0,2500)));
addEventListener('load',()=>{const Q=new URLSearchParams(location.search),post=(b)=>fetch('/diag',{method:'POST',body:b}),T0=performance.now();let up=0;const look=()=>{if((window.ready||(window.ui&&ui.live&&ui.ready))&&!up)up=Math.round(performance.now()-T0);if(!up)setTimeout(look,30)};look();
for(const at of [400,3000,9000,20000,40000])setTimeout(()=>post(JSON.stringify({at,ready:!!(window.ready||(window.ui&&ui.live&&ui.ready)),up,steps:window.__steps,bad:__bad})),at);
if(Q.has('run')){import('/run.js');return}
setTimeout(async()=>{const go=document.querySelector(".nudge,#go");const ev=(t)=>go&&go.dispatchEvent(new PointerEvent(t,{pointerId:1,bubbles:true}));if(go){go.setPointerCapture=()=>{};ev('pointerdown')}const ms=[];for(let i=0;i<30;i++){const t=performance.now();await new Promise(r=>requestAnimationFrame(r));ms.push(performance.now()-t)}ev('pointerup');await new Promise(r=>setTimeout(r,900));const g=window.scene&&scene.gl,c=document.querySelector('canvas');if(c)post(c.toDataURL('image/jpeg',.88));ms.sort((a,b)=>a-b);
post(JSON.stringify({ua:navigator.userAgent.slice(-28),win:[innerWidth,innerHeight,devicePixelRatio],readyAfter:up,frame:+ms[15].toFixed(1),slow:+ms[28].toFixed(1),gpu:g&&g.getParameter(g.RENDERER),err:g&&g.getError(),stats:window.stats&&stats(),bad:__bad}))},+(Q.get('diag')||8)*1000)})</script>`

http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), diag = process.env.DIAG
  if (diag && u.pathname === '/run.js') return void r.writeHead(200, { 'content-type': 'text/javascript' }).end(fs.readFileSync('local/run.js'))
  if (diag && q.method === 'POST' && u.pathname === '/diag') {
    let b = ''
    q.on('data', (d) => (b += d))
    q.on('end', () => { if (b.startsWith('data:image')) { fs.writeFileSync('scratch-win.jpg', Buffer.from(b.split(',')[1], 'base64')); console.log('picture', b.length) } else console.log('DIAG', b); r.writeHead(204).end() })
    return
  }
  let p = path.join(root, decodeURIComponent(path.posix.normalize(u.pathname)))
  if (!p.startsWith(path.normalize(root))) return void r.writeHead(403).end()
  if (p.endsWith('/')) p += 'index.html'
  fs.readFile(p, (e, d) => {
    if (e) return void r.writeHead(e.code === 'EISDIR' ? 301 : 404, e.code === 'EISDIR' ? { location: u.pathname + '/' } : {}).end()
    if (diag && u.searchParams.has('diag') && p.endsWith('index.html')) d = String(d).replace('<head>', '<head>' + DIAG)
    r.writeHead(200, { 'content-type': TYPE[path.extname(p).slice(1)] || 'application/octet-stream', 'cache-control': /assets\//.test(p) ? 'max-age=31536000, immutable' : 'no-cache' }).end(d)
  })
}).listen(+port, '127.0.0.1', () => console.log(`${root} on ${port}`))
