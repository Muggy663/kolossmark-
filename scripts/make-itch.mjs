// Erzeugt die Dateien für itch.io: itch/kolossmark-itch.zip (kleine Startseite mit Knopf zu kolossmark.de)
// und itch/cover.png (630×500, Titelbild). Aufruf: node scripts/make-itch.mjs
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
mkdirSync('itch/launcher', { recursive: true })
const img = (f) => 'data:image/jpeg;base64,' + readFileSync(f).toString('base64')
// Startseite im itch.io-Fenster: Bild, kurzer Satz, Merkmale, großer Knopf (öffnet kolossmark.de im neuen Tab).
// Sprache nach dem Browser (Deutsch, Französisch, sonst Englisch), wie im Spiel selbst.
const launcher = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kolossmark</title><style>
html,body{margin:0;height:100%;background:#04050c;color:#eef3ff;font-family:Inter,'Segoe UI',system-ui,sans-serif;overflow:hidden}
.bg{position:fixed;inset:0;background:url(bg.jpg) center/cover;filter:saturate(1.1)}
.veil{position:fixed;inset:0;background:linear-gradient(90deg,rgba(4,5,12,.94) 0%,rgba(4,5,12,.72) 48%,rgba(4,5,12,.1) 100%)}
.box{position:relative;height:100%;display:flex;flex-direction:column;justify-content:center;padding:0 6%;max-width:540px}
h1{margin:0 0 8px;font-size:clamp(20px,5vw,34px);line-height:1.1}
h1 em{font-style:normal;background:linear-gradient(90deg,#7fe3ff,#a99bff,#ff9be6);-webkit-background-clip:text;color:transparent}
p{margin:0 0 10px;font-size:clamp(12px,2.6vw,15px);color:#cfd8f5;line-height:1.5}
ul{margin:0 0 16px;padding:0;list-style:none;font-size:clamp(11px,2.4vw,14px);color:#cfd8f5;line-height:1.6}
li::before{content:'✦ ';color:#a99bff}
a{align-self:flex-start;display:inline-block;padding:12px 22px;border-radius:14px;font-weight:700;font-size:clamp(13px,2.8vw,16px);color:#06081a;text-decoration:none;background:linear-gradient(100deg,#7fe3ff,#a99bff 55%,#ff9be6);box-shadow:0 10px 30px rgba(140,160,255,.4)}
a:hover{filter:brightness(1.08)}
small{display:block;margin-top:10px;color:#8f9ac0;font-size:11px}
@media (max-height:360px){ul{display:none}}
</style></head><body><div class="bg"></div><div class="veil"></div><div class="box">
<h1 id="h"></h1><p id="p"></p><ul id="u"></ul>
<a id="a" href="https://kolossmark.de/?von=itch" target="_blank" rel="noopener"></a>
<small id="s"></small>
</div><script>
var T={
en:{h:'Build a city on the back of a <em>star whale</em>.',p:'Free space strategy in your browser. No ads, no pay-to-win.',
u:['Your whale drifts through a star system, its orbit decides what you mine','Breed swarms, raid wild whales, hunt ancient ones with your herd','Short sessions: progress continues while you are away'],
a:'Play now on kolossmark.de',s:'Opens in a new tab. Nothing to download. English, Deutsch, Français.'},
de:{h:'Deine Stadt auf dem Rücken eines <em>Sternenwals</em>.',p:'Kostenloses Weltraum-Strategiespiel im Browser. Ohne Werbung, ohne Pay-to-Win.',
u:['Dein Wal zieht durch ein Sternsystem, seine Bahn bestimmt, was du abbaust','Züchte Schwärme, überfalle wilde Wale, jage mit deiner Herde Uralte','Kurze Runden: Es geht weiter, während du weg bist'],
a:'Jetzt spielen auf kolossmark.de',s:'Öffnet sich in einem neuen Tab. Kein Download. Deutsch, English, Français.'},
fr:{h:'Bâtis une ville sur le dos d\\u2019une <em>baleine stellaire</em>.',p:'Jeu de stratégie spatiale gratuit dans le navigateur. Sans pub, sans pay-to-win.',
u:['Ta baleine dérive dans un système stellaire, son orbite décide de ce que tu extrais','Élève des essaims, pille des baleines sauvages, chasse les Anciens avec ta horde','Parties courtes : tout continue pendant ton absence'],
a:'Jouer sur kolossmark.de',s:'S\\u2019ouvre dans un nouvel onglet. Rien à télécharger. Français, English, Deutsch.'}};
var L='en',ls=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''];
for(var i=0;i<ls.length;i++){var k=(ls[i]||'').slice(0,2).toLowerCase();if(T[k]){L=k;break}}
var t=T[L];document.documentElement.lang=L;
document.getElementById('h').innerHTML=t.h;document.getElementById('p').textContent=t.p;
document.getElementById('u').innerHTML=t.u.map(function(x){return '<li>'+x+'</li>'}).join('');
document.getElementById('a').textContent=t.a;document.getElementById('s').textContent=t.s;
</script></body></html>`
writeFileSync('itch/launcher/index.html', launcher)
writeFileSync('itch/launcher/bg.jpg', readFileSync('public/shots/stadt.jpg'))
// Titelbild 630×500
const cover = `<!doctype html><html><body style="margin:0;width:630px;height:500px;overflow:hidden;font-family:'Segoe UI',Inter,sans-serif;background:#04050c">
<div style="position:absolute;inset:0;background:url(${img('public/shots/stadt.jpg')}) 62% 50%/auto 120%"></div>
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,5,12,0) 30%,rgba(4,5,12,.88) 72%,#04050c 100%)"></div>
<div style="position:absolute;left:34px;right:34px;bottom:30px;color:#eef3ff">
<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><div style="width:44px;height:44px;border-radius:13px;display:grid;place-items:center;font-weight:800;font-size:23px;color:#06081a;background:linear-gradient(135deg,#7fe3ff,#a99bff 55%,#ff9be6);box-shadow:0 0 24px rgba(169,155,255,.6)">K</div>
<div style="font-weight:700;letter-spacing:7px;font-size:24px">KOLOSSMARK</div></div>
<div style="font-size:34px;font-weight:700;line-height:1.08">Deine Stadt auf dem Rücken eines <span style="background:linear-gradient(90deg,#7fe3ff,#a99bff,#ff9be6);-webkit-background-clip:text;color:transparent">Sternenwals</span>.</div>
</div></body></html>`
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 630, height: 500 } })
await p.setContent(cover, { waitUntil: 'load' }); await p.screenshot({ path: 'itch/cover.png' }); await b.close()
console.log('itch/launcher und itch/cover.png geschrieben')
