// Öffentliche Seite „Was ist neu“ (kolossmark.de/neu): wird beim Bauen aus dem Changelog erzeugt.
// Ohne Anmeldung lesbar, schnell, teilbar und für Suchmaschinen sichtbar.
import { CHANGELOG } from '../src/shared/community'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const fmtDate = (d: string) => { const [y, m, t] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, t)).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) }

export function newsPage(limit = 25): string {
  const list = CHANGELOG.slice(0, limit)
  const latest = list[0]
  const entries = list.map((e) => `
    <article>
      <header><h2>Version ${esc(e.version)}</h2><time datetime="${esc(e.date)}">${esc(fmtDate(e.date))}</time></header>
      <ul>${e.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
    </article>`).join('')
  const desc = `Neu in Kolossmark ${latest.version}: ${latest.items[0].replace(/^\S+\s/, '').slice(0, 140)}…`
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>Was ist neu in Kolossmark</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="https://kolossmark.de/neu/" />
<link rel="icon" type="image/svg+xml" href="/icon.svg" />
<meta name="theme-color" content="#05061a" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Kolossmark" />
<meta property="og:locale" content="de_DE" />
<meta property="og:url" content="https://kolossmark.de/neu/" />
<meta property="og:title" content="Was ist neu in Kolossmark (Version ${esc(latest.version)})" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:image" content="https://kolossmark.de/og.jpg" />
<meta name="twitter:card" content="summary_large_image" />
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; font: 15px/1.6 Inter, 'Segoe UI', system-ui, sans-serif; color: #e8eeff;
    background: radial-gradient(ellipse at 20% -10%, rgba(80,60,180,0.45), transparent 55%), radial-gradient(ellipse at 90% 10%, rgba(20,110,170,0.35), transparent 50%), #04050c; }
  .wrap { max-width: 760px; margin: 0 auto; padding: 28px 18px 60px; }
  .top { display: flex; align-items: center; gap: 12px; margin-bottom: 26px; }
  .logo { width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; font-weight: 800; color: #06081a; text-decoration: none;
    background: linear-gradient(135deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 0 18px rgba(169,155,255,0.5); }
  .word { font-weight: 700; letter-spacing: 4px; font-size: 15px; color: #fff; text-decoration: none; }
  .play { margin-left: auto; padding: 8px 16px; border-radius: 12px; font-weight: 700; font-size: 14px; color: #06081a; text-decoration: none; background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6); }
  h1 { font-size: clamp(28px, 6vw, 42px); line-height: 1.1; margin: 0 0 8px; letter-spacing: -0.5px; }
  .lead { margin: 0 0 26px; color: #aab6dd; }
  article { margin: 0 0 16px; padding: 16px 18px; border-radius: 18px; border: 1px solid rgba(150,180,255,0.22);
    background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); box-shadow: 0 18px 50px rgba(0,0,0,0.35); }
  article:first-of-type { border-color: rgba(127,227,255,0.55); box-shadow: 0 0 30px rgba(127,227,255,0.15), 0 18px 50px rgba(0,0,0,0.35); }
  article header { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 6px; }
  h2 { margin: 0; font-size: 18px; color: #7fe3ff; }
  time { font-size: 12.5px; color: #aab6dd; }
  ul { margin: 0; padding-left: 0; list-style: none; display: grid; gap: 7px; }
  li { padding-left: 2px; color: #dfe6ff; }
  .cta { display: block; text-align: center; margin: 30px auto 0; max-width: 360px; padding: 14px 20px; border-radius: 16px; font-weight: 700; font-size: 16px; color: #06081a; text-decoration: none;
    background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 12px 34px rgba(140,160,255,0.4); }
  .foot { margin-top: 26px; text-align: center; font-size: 12px; color: #8590b8; }
  .foot a { color: #aab6dd; }
</style>
</head>
<body>
<div class="wrap">
  <div class="top"><a class="logo" href="/" aria-label="Kolossmark">K</a><a class="word" href="/">KOLOSSMARK</a><a class="play" href="/?von=neu">Jetzt spielen</a></div>
  <h1>Was ist neu</h1>
  <p class="lead">Kolossmark wird laufend weiterentwickelt. Hier stehen alle Neuerungen, die neueste oben.</p>
  ${entries}
  <a class="cta" href="/?von=neu">Kostenlos spielen auf kolossmark.de</a>
  <p class="foot">Kostenloses Weltraum-Strategiespiel im Browser · ohne Werbung, ohne Pay-to-Win · <a href="/">kolossmark.de</a></p>
</div>
</body>
</html>
`
}
