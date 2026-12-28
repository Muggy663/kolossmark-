// Inhalte v0.104 (Paket r7): Begegnungen im Riss, Ehrentitel, Karrieren, Händlerangebote, Tagesmissions-Titel, Turm-Flavor.
// Reine Daten ohne neue Mechanik. Eingehängt in dungeon.ts (RIFT_EVENTS), titles.ts, careers.ts, content103q7.ts (TRADER_POOL), daily.ts und tower.ts.
import type { RiftEvent } from './dungeon'
import type { Career } from './careers'
import type { TitleDef } from './titles'
import type { TraderOffer } from './content103q7'
import type { DailyKey } from './daily'
import type { TowerRuleId } from './tower'

/* ---------- Begegnungen im Riss (Ereignisse zwischen den Akten) ---------- */
// Rahmen wie die bestehenden: Antwort a heilt nur, Antwort b tauscht Hülle gegen einen Vorteil. Heilung höchstens 20 %, Kosten höchstens 20 %.
export const RIFT_EVENTS_R7: RiftEvent[] = [
  { key: 'tauklied', name: 'Das Lied der Ältesten', text: 'Aus dem Rauschen steigt ein tiefer Ton, der nach Maren Tauk klingt. Sie hat ihn vor Jahren über den Nebel getragen. Hier unten sucht er immer noch nach vierzig Kolossen.', options: [
    { key: 'a', name: 'Mitsummen', desc: 'Alle +15 % Hülle.', fx: { heal: 0.15 } },
    { key: 'b', name: 'Die zweite Stimme singen', desc: 'Alle Fähigkeiten laden sich auf, alle verlieren 10 % Hülle.', fx: { recharge: true, hullCost: 0.1 } }] },
  { key: 'zahnflagge', name: 'Flagge der Kapitänin', text: 'Ein Wrack trägt eine zerfetzte Piratenflagge, das Zeichen von Rhosa Zahn. Wer so offen droht, lässt selten etwas zurück. Dieses Mal doch: eine Kiste, halb offen.', options: [
    { key: 'a', name: 'Die Flagge salutieren', desc: 'Alle +12 % Hülle.', fx: { heal: 0.12 } },
    { key: 'b', name: 'Die Kiste plündern', desc: 'Der nächste Gegner hat 12 % weniger Lebenskraft, alle verlieren 10 % Hülle.', fx: { foeHp: 0.88, hullCost: 0.1 } }] },
  { key: 'drenkarte', name: 'Orlos Karte', text: 'Zwischen zwei Felsen klemmt eine Karte in Orlo Drens Handschrift. Die Linien sind sauber, die Ränder zittrig. Eine Stelle ist doppelt unterstrichen.', options: [
    { key: 'a', name: 'Karte falten und weiterfliegen', desc: 'Alle +10 % Hülle.', fx: { heal: 0.1 } },
    { key: 'b', name: 'Der Markierung folgen', desc: 'Der nächste Gegner schlägt 12 % schwächer zu, alle verlieren 8 % Hülle.', fx: { foeAtk: 0.88, hullCost: 0.08 } }] },
  { key: 'calvanelog', name: 'Logbuchseite', text: 'Eine Seite treibt vorbei, beschrieben in kleiner, ruhiger Schrift: „Wir sollten nur zählen.“ Iria Calvanes Handschrift. Der Rest der Seite ist leer, als hätte sie aufgehört zu glauben, dass es jemand liest.', options: [
    { key: 'a', name: 'Die Seite bergen', desc: 'Alle +18 % Hülle.', fx: { heal: 0.18 } },
    { key: 'b', name: 'Laut vorlesen', desc: 'Alle Fähigkeiten laden sich auf, der nächste Gegner schlägt 8 % schwächer zu, alle verlieren 12 % Hülle.', fx: { recharge: true, foeAtk: 0.92, hullCost: 0.12 } }] },
  { key: 'luminfall', name: 'Lume im Lichtfall', text: 'Ein Lichtschleier fällt von oben in die Tiefe. Saia Lume hebt den Schild, als könne man ihn damit halten. Er wärmt, mehr nicht. Noch nicht.', options: [
    { key: 'a', name: 'Im Licht rasten', desc: 'Alle +20 % Hülle.', fx: { heal: 0.2 } },
    { key: 'b', name: 'Den Schleier umlenken', desc: 'Der nächste Gegner hat 18 % weniger Lebenskraft, alle verlieren 18 % Hülle.', fx: { foeHp: 0.82, hullCost: 0.18 } }] },
  { key: 'vellpeilung', name: 'Kira liest die Stille', text: 'Es wird still. Kira Vell hebt eine Hand und lauscht. Wo nichts rauscht, sagt sie, ist etwas, das nicht gefunden werden will. Sie zeigt nach links unten.', options: [
    { key: 'a', name: 'Abstand halten', desc: 'Alle +12 % Hülle.', fx: { heal: 0.12 } },
    { key: 'b', name: 'Der Stille folgen', desc: 'Der nächste Gegner schlägt 15 % schwächer zu, alle verlieren 14 % Hülle.', fx: { foeAtk: 0.85, hullCost: 0.14 } }] },
  { key: 'walgerippe', name: 'Walgerippe', text: 'Die Rippen eines uralten Wals spannen sich wie ein Dom durch den Riss. Zwischen den Knochen hängt Sternenstaub. Es riecht nach Regen, obwohl hier nie Regen fiel.', options: [
    { key: 'a', name: 'Im Schatten der Rippen ruhen', desc: 'Alle +14 % Hülle.', fx: { heal: 0.14 } },
    { key: 'b', name: 'Knochenstaub einatmen', desc: 'Alle Fähigkeiten laden sich auf, alle verlieren 12 % Hülle.', fx: { recharge: true, hullCost: 0.12 } }] },
  { key: 'dunnbake', name: 'Brak und die stumme Bake', text: 'Eine Bake am Rand ist erloschen. Brak Dunn klopft dreimal dagegen, wie bei einem alten Freund. Sie blinkt einmal. Er sagt, das heiße: noch nicht aufgeben.', options: [
    { key: 'a', name: 'Bake neu starten', desc: 'Alle +16 % Hülle.', fx: { heal: 0.16 } },
    { key: 'b', name: 'Ihren Takt übernehmen', desc: 'Der nächste Gegner hat 10 % weniger Lebenskraft und schlägt 10 % schwächer zu, alle verlieren 15 % Hülle.', fx: { foeHp: 0.9, foeAtk: 0.9, hullCost: 0.15 } }] },
]

/* ---------- Ehrentitel (alle an vorhandene Statistiken gebunden) ---------- */
const n = (v: number | undefined, goal: number): [number, number] => [Math.min(v ?? 0, goal), goal]
type Ctx = Parameters<TitleDef['progress']>[0]
const st = (c: Ctx) => c.stats as unknown as Record<string, number | undefined>
export const TITLES_R7: TitleDef[] = [
  { id: 'pluenderer', name: 'Plünderer der Leere', desc: '400 Raubzüge gewonnen', progress: (c) => n(st(c).raidsWon, 400) },
  { id: 'eisenherz', name: 'Eisenherz', desc: '100 Kommandanten besiegt', progress: (c) => n(st(c).pvpWon, 100) },
  { id: 'fernfahrer', name: 'Fernfahrer', desc: '100 Expeditionen abgeschlossen', progress: (c) => n(st(c).expeditions, 100) },
  { id: 'basarkoenig', name: 'König des Basars', desc: '200-mal mit den Nomaden gehandelt', progress: (c) => n(st(c).trades, 200) },
  { id: 'schatzhueter', name: 'Schatzhüter', desc: '500.000 Rohstoffe an den Herdenschatz gespendet', progress: (c) => n(st(c).donated, 500_000) },
  { id: 'zahnrivale', name: 'Rivale der Kapitänin', desc: '40 Wellen des Piraten-Mutterschiffs besiegt', progress: (c) => n(st(c).swarmWins, 40) },
  { id: 'stilleraugen', name: 'Stille Augen', desc: '200 Spionageflüge', progress: (c) => n(st(c).scouts, 200) },
  { id: 'abgrundlaeufer', name: 'Abgrundläufer', desc: 'Tiefe 20 im Riss erreicht', progress: (c) => n(st(c).diveBest, 20) },
  { id: 'turm100', name: 'Hüter der hundert Stufen', desc: 'Etage 100 im Leerenturm bezwungen', progress: (c) => n(st(c).towerFloor, 100) },
  { id: 'wellenreiter', name: 'Wellenreiter', desc: '25.000 Punkte gegen den Wochenwal gesammelt', progress: (c) => n(st(c).weeklyPoints, 25_000) },
  { id: 'uraltenbrecher', name: 'Uraltenbrecher', desc: '100 Angriffe auf Uralte', progress: (c) => n(st(c).bossHits, 100) },
  { id: 'echoseele', name: 'Echoseele', desc: '40-mal als Echo im Tauchgang der Herde mitgekämpft', progress: (c) => n(st(c).diveAssists, 40) },
]

/* ---------- Karrieren (neue Reihen, gleiche Belohnungsformel wie alle anderen) ---------- */
const nice = (x: number) => { if (x < 100) return Math.round(x); const p = Math.pow(10, Math.floor(Math.log10(x)) - 2); return Math.round(x / p) * p }
const geo = (base: number, growth: number) => (t: number) => nice(base * Math.pow(growth, t))
export const CAREERS_R7: Career[] = [
  { id: 'swarm', name: 'Mutterschiff-Jäger', icon: '☠', unit: 'Wellen', desc: 'Besiege Wellen des Piraten-Mutterschiffs.', target: geo(3, 2.1), value: (c) => st(c).swarmWins ?? 0 },
  { id: 'vorrh', name: 'Torgänger', icon: '🌀', unit: 'Siege', desc: 'Gewinne Kämpfe in Vorrh-12.', target: geo(5, 2), value: (c) => st(c).vorrhRaids ?? 0 },
  { id: 'pirates', name: 'Küstenwache', icon: '⚓', unit: 'Überfälle', desc: 'Wehre Piratenüberfälle ab.', target: geo(3, 2), value: (c) => st(c).piratesRepelled ?? 0 },
]

/* ---------- Händlerangebote (Kurs höchstens 1,15, wie die bestehenden) ---------- */
export const TRADER_R7: TraderOffer[] = [
  { id: 'ek2p', give: { erz: 5000, kristall: 5000 }, get: { plasma: 11000 }, text: 'Erz und Kristall gegen Plasma' },
  { id: 'kp2e', give: { kristall: 5000, plasma: 5000 }, get: { erz: 11000 }, text: 'Kristall und Plasma gegen Erz' },
  { id: 'ep2k', give: { erz: 5000, plasma: 5000 }, get: { kristall: 11000 }, text: 'Erz und Plasma gegen Kristall' },
  { id: 'p2c', give: { plasma: 25000, erz: 10000 }, get: { chronit: 6 }, text: 'Rohstoffe gegen Chronit' },
]

/* ---------- Tagesmissionen: zusätzliche Titel je Mission (gleiche Ziele, mehr Abwechslung) ---------- */
export const DAILY_TITLES_R7: Partial<Record<DailyKey, string[]>> = {
  builds: ['Steine und Sehnen', 'Gerüstzeit'],
  units: ['Nestwärme', 'Kinderstube'],
  research: ['Stille Formeln'],
  raids: ['Wilde Fährte', 'Schatten im Wasser'],
  battles: ['Ruhiger Zorn'],
  boss: ['Schatten der Uralten'],
  expeditions: ['Karte ohne Rand', 'Weit hinaus'],
  scouts: ['Leises Auge'],
  dives: ['Tiefenatem'],
  tower: ['Stufe um Stufe'],
  trades: ['Handschlag im Nebel'],
}

/* ---------- Leerenturm: Flavor je Regel und Wächter ---------- */
export const TOWER_FLAVOR_R7: Record<TowerRuleId, string[]> = {
  normal: ['Die Halle ist still. Dein Echo kommt zuerst an und wartet.', 'Auf dem Boden liegt Staub aus Sternenlicht. Er trägt keine Spuren.', 'Irgendwo tropft etwas, obwohl nichts fließt.'],
  panzer: ['Die Echos tragen Rüstung aus Erinnerung. Sie rostet nicht.', 'Jeder Schlag klingt hier eine Spur zu spät, als käme er von früher.', 'Hinter dem Panzer atmet etwas. Es zählt deine Schritte.'],
  schild: ['Der Ionensturm singt in den Wänden. Kira Vell würde sagen: Er singt falsch.', 'Funken laufen über das Glas. Kein Schild hält länger als ein Atemzug.', 'Der Sturm macht beide Seiten gleich verletzlich. Er hat keine Lieblinge.'],
  schwarm: ['Sie kommen wie Regen, leise, ohne Ende, aber jeder Tropfen ist klein.', 'Das Summen füllt die Halle. Man hört es zuerst in den Zähnen.', 'Ein Schwarm hat keinen Namen. Nur Gewicht.'],
  koloss: ['Etwas Großes rührt sich am Ende der Halle. Der Boden merkt es zuerst.', 'Die Schatten haben hier Rippen. Sie wirken sehr alt.', 'Es ist, als würde die Halle selbst den Atem anhalten.'],
  bollwerk: ['Türme wachsen aus den Wänden wie Zähne. Die Echos stehen dahinter und warten.', 'Hier hat jemand gebaut, der nie schlafen wollte. Orlo Dren hätte die Mauern gemocht.', 'Die Zinnen sind unberührt. Niemand hat je versucht, sie zu stürmen. Bis jetzt.'],
  nebel: ['Der Nebel schluckt Entfernungen. Dein erster Schuss ist ein Gebet.', 'Aus dem Grau leuchten Augen, die zu niemandem gehören.', 'Man sagt, im Nebel sieht jeder Wal sich selbst. Hier ist es nicht anders.'],
}
export const TOWER_GUARDIAN_FLAVOR_R7: string[] = [
  'Der Wächter erhebt sich langsam. Er hat Zeit. Er hatte schon immer Zeit.',
  'Auf dem Wächter liegen die Namen aller, die vor dir kamen. Einer leuchtet noch.',
  'Der Wächter fragt nichts. Er wartet, bis du fertig bist mit dem Zögern.',
  'Rhosa Zahn nannte so etwas einmal „gutes Handwerk“. Es war nicht als Kompliment gemeint.',
  'Aus der Brust des Wächters klingt ein Herzschlag, halb so schnell wie deiner.',
]
