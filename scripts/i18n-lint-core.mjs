// Kern der Wörterbuch-Prüfung (von scripts/i18n-lint.mjs und src/i18n.test.ts benutzt).
// Jede Prüfung liefert Funde { check, lang, key, msg }.
export const PH = (s) => (s.match(/\{\d+\}/g) ?? []).sort().join(',')
export const TAGS = (s) => (s.match(/<\/?(b|strong|i|em|small|br)\s*\/?>/g) ?? []).map((x) => x.replace(/[\s/]/g, '')).sort().join(',')

/** Glossar-Regeln: Taucht `de` im deutschen Schlüssel auf, muss der Wert `need` enthalten und darf `ban` nicht enthalten. */
export const GLOSSARY = [
  { de: /Herd(?!e?nd|ent?ier)\w*|Herde\b/, en: { need: /\bpods?\b/i, ban: /\bherds?\b|\bclans?\b/i }, fr: { need: /clan/i, ban: /troupeau|\bhorde|\bharde|\bmeute|\bgousse/i } },
  { de: /\bUralte|Urkoloss/, en: { need: /ancient|primal coloss/i }, fr: { need: /ancien|primordia/i } },
  { de: /Leerenturm/, en: { need: /void tower/i }, fr: { need: /tour du néant/i, ban: /tour du vide/i } },
  { de: /\bRiss(?:es?|en)?\b/, en: { need: /rift/i }, fr: { need: /faille/i } },
  { de: /Tauchgang|Tauchgänge/, en: { need: /\bdives?\b|\bdiving\b/i }, fr: { need: /plong/i } },
  { de: /Walzeichen/, en: { need: /whale signs?/i }, fr: { need: /signes? de baleine/i } },
  { de: /Tiefenmarke/, en: { need: /depth marks?/i }, fr: { need: /marques? des abysses/i } },
  { de: /Chronit/, en: { need: /chronite/i, ban: /chronit(?!e)/i }, fr: { need: /chronite/i, ban: /chronit(?!e)/i } },
  { de: /Urkern/, en: { need: /primal cores?/i }, fr: { need: /noyaux? primordia/i } },
  { de: /Kommandant/, en: { need: /command/i }, fr: { need: /command/i } },
  { de: /Sammelangriff/, en: { need: /rally/i }, fr: { need: /assauts? collectifs?|attaques? group/i } },
  { de: /Herdenhilfe/, en: { need: /pod help/i, ban: /herd/i }, fr: { need: /aide du clan/i } },
  { de: /Relikt/, en: { need: /relics?/i }, fr: { need: /reliques?/i } },
  { de: /\bEcho\b/, en: { need: /echo/i }, fr: { need: /écho/i } },
  { de: /Kolossherz/, en: { need: /heart/i }, fr: { need: /cœur|coeur/i } },
]

// Häufige deutsche Wörter, die in en/fr-Werten nichts zu suchen haben (keine Wörter, die auch en/fr sind)
const DE_WORDS = new Set(('und oder nicht der die das den dem des ein eine einen einem einer ist sind wird werden haben mit für von aus bei nach auf über unter zum zur wenn aber auch noch nur dein deine deinen deiner dir dich euch eure eurer euren schon wieder mehr kein keine alle jede jeder jetzt heute gerade bitte kannst können musst sich sein seine ihr ihre ihren wurde wurden dass dann diese dieser dieses hier gegen doch sehr bis durch')
  .split(' '))
const FR_EN_OVERLAP = new Set(['die', 'des', 'bis', 'est', 'dem', 'den', 'mit', 'aus', 'bei', 'auf', 'hat', 'ist', 'sein', 'eine', 'ein', 'sind', 'wird', 'noch', 'nur', 'auch', 'hier', 'sich', 'dir', 'dich', 'ihr', 'doch', 'kein', 'alle', 'schon', 'gegen', 'durch'])

/** Worte, die bewusst auch im Zieltext stehen dürfen (Eigennamen u. Ä.) */
const NAME_OK = /Kolossmark|Seraph|Vorrh|Kaelum|Thalune|Vhaal|Ysra|Kor.thal|Hael Verran/g

export function germanWords(v, lang) {
  const clean = v.replace(/<[^>]+>/g, ' ').replace(NAME_OK, ' ')
  const hits = []
  for (const w of clean.toLowerCase().match(/[\p{L}]+/gu) ?? []) {
    if (!DE_WORDS.has(w)) continue
    if (lang === 'fr' && ['des', 'die', 'bis', 'hier'].includes(w)) continue
    if (lang === 'en' && ['die', 'bis', 'was'].includes(w)) continue
    if (lang === 'fr' && FR_EN_OVERLAP.has(w) && w !== 'und' && w !== 'nicht') continue
    hits.push(w)
  }
  // Umlaute/ß gibt es in en praktisch nie, in fr kommen ä ö ü ß nicht vor
  // LÖSCHEN muss der Spieler wörtlich tippen; alles andere mit ä ö ü ß wäre ein deutscher Rest
  if (/[äöüßÄÖÜ]/.test(clean.replace(/LÖSCHEN/g, ' '))) hits.push('Umlaut')
  return hits
}

/** Schlüssel, die wie Buttons/Chips aussehen: kurz, ohne Satzzeichen mitten drin */
const LENGTH_OK = new Set(['Warpfeldtheorie'])   // Glossar-Name, steht in Listen mit Platz
const buttonLike = (k) => !LENGTH_OK.has(k) && k.length <= 22 && !/[.!?:]\s/.test(k) && !/\{\d+\}.*\{\d+\}/.test(k)

const NS = '\u202f'
const outsideTags = (s, f) => s.split(/(<[^>]*>)/).map((p, i) => (i % 2 ? p : f(p))).join('')
const FR_CLAN = [[/\bde la Harde\b/g, 'du Clan'], [/\bde la harde\b/g, 'du clan'], [/\bà la harde\b/g, 'au clan'], [/\bta harde\b/g, 'ton clan'], [/\bTa harde\b/g, 'Ton clan'], [/\bla harde\b/g, 'le clan'], [/\bLa harde\b/g, 'Le clan'], [/\bune harde\b/g, 'un clan'], [/\bles hardes\b/g, 'les clans'], [/\bLes hardes\b/g, 'Les clans'], [/\bhardes\b/g, 'clans'], [/\bHarde\b/g, 'Clan'], [/\bharde\b/g, 'clan'], [/\bTour du Vide\b/g, 'Tour du Néant'], [/\bChronit\b/g, 'Chronite'], [/\bchronit\b/g, 'chronite']]
/** Gleicht einen neuen Wert an die Hausregeln an (Apostroph, französische Leerzeichen, Glossar-Standardfälle). Ändert nur Schreibweise, nie den Sinn. */
export function normalize(lang, key, v) {
  if (key === v) return v
  let o = v.replace(/(\p{L})'(\p{L})/gu, '$1’$2')
  if (lang === 'en') {
    o = o.replace(/\bChronit\b/g, 'Chronite')
    if (/Herd/.test(key)) o = o.replace(/\bHerds\b/g, 'Pods').replace(/\bherds\b/g, 'pods').replace(/\bHerd\b/g, 'Pod').replace(/\bherd\b/g, 'pod')
    return o
  }
  if (lang !== 'fr') return o   // es, pl, it: nur Apostrophe vereinheitlichen
  for (const [re, to] of FR_CLAN) o = o.replace(re, to)
  return outsideTags(o, (p) => p
    .replace(/"([^"\n]+)"/g, '«\u202f$1\u202f»')
    .replace(/«[ \u00a0\u202f]*([^»]*?)[ \u00a0\u202f]*»/g, '«\u202f$1\u202f»')
    .replace(/[ \u00a0]+([;:!?])(?=\s|$|[»<])/g, NS + '$1')
    .replace(/([\p{L}\p{N}»)”’%}.…])([;!?])(?=[ \n]|$)/gu, '$1' + NS + '$2')
    .replace(/([\p{L}»)”’%}])(:)(?=[ \n]|$)/gu, '$1' + NS + '$2'))
}

export function lint(en, fr, opts = {}) {
  const out = []
  const add = (check, lang, key, msg) => out.push({ check, lang, key, msg })
  for (const [lang, d] of [['en', en], ['fr', fr]]) {
    for (const [k, v] of Object.entries(d)) {
      if (typeof v !== 'string' || !v.trim()) { add('leer', lang, k, 'leerer Wert'); continue }
      if (PH(k) !== PH(v)) add('platzhalter', lang, k, `${PH(k) || '–'} ≠ ${PH(v) || '–'}`)
      else {
        // Reihenfolge/Anzahl: gleiche Menge reicht (Platzhalter dürfen wandern), aber Anzahl muss stimmen
        const a = (k.match(/\{\d+\}/g) ?? []).length, b = (v.match(/\{\d+\}/g) ?? []).length
        if (a !== b) add('platzhalter', lang, k, `Anzahl ${a} ≠ ${b}`)
      }
      if (TAGS(k) !== TAGS(v)) add('tags', lang, k, 'Tags passen nicht')
      const g = germanWords(v, lang)
      if (g.length >= (opts.deMin ?? 1) && v !== k) add('deutsch', lang, k, `deutsche Reste: ${[...new Set(g)].join(', ')}`)
      // Leerraum, Zahlen und Symbole müssen zum deutschen Text passen
      if (/ {2,}|\t/.test(v) && !/ {2,}|\t/.test(k)) add('leerraum', lang, k, 'doppelte Leerzeichen')
      if (v !== v.trim() && k === k.trim()) add('leerraum', lang, k, 'Leerraum am Rand')
      if (/\n/.test(k) !== /\n/.test(v)) add('leerraum', lang, k, 'Zeilenumbruch passt nicht')
      if (k !== v) {
        const nums = (s) => (s.replace(/\{\d+\}/g, '').replace(/(\d)[ \u00a0\u202f.,](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => x.replace(/[.,]/g, '')).sort().join(',')
        if (nums(k) !== nums(v) && !/Tsd\.|Mio\.|Mrd\.|Uhr|Pos1|-mal|\d\.\s|\d\.\d\d?\./.test(k)) add('zahlen', lang, k, `Zahlen ${nums(k) || '–'} ≠ ${nums(v) || '–'}`)
        const sym = (s) => (s.match(/[\u2600-\u27bf\u{1F300}-\u{1FAFF}★✴⧗◉➤→]/gu) ?? []).join('')
        if (sym(k) !== sym(v)) add('symbole', lang, k, `Symbole ${sym(k) || '–'} ≠ ${sym(v) || '–'}`)
      }
      // Länge
      const kl = k.replace(/<[^>]+>/g, '').length, vl = v.replace(/<[^>]+>/g, '').length
      if (buttonLike(k) && vl > Math.max(kl * 1.7 + 4, 26)) add('laenge', lang, k, `Button-artig: ${kl} → ${vl} Zeichen`)
      else if (kl >= 30 && vl > kl * 1.9) add('laenge', lang, k, `Text ${kl} → ${vl} Zeichen (zu lang?)`)
      else if (kl >= 40 && vl < kl * 0.3) add('laenge', lang, k, `Text ${kl} → ${vl} Zeichen (zu kurz?)`)
      // Glossar
      for (const r of GLOSSARY) {
        if (!r.de.test(k)) continue
        const rule = r[lang]
        if (rule.need && !rule.need.test(v)) add('glossar', lang, k, `fehlt: ${rule.need}`)
        if (rule.ban && rule.ban.test(v)) add('glossar', lang, k, `verboten: ${rule.ban}`)
      }
      // Typografie
      if (lang === 'fr' && k !== v) {
        if (/[^\s\u00a0\u202f][;:!?](\s|$)/.test(v.replace(/https?:\/\/\S+/g, '').replace(/\d:\d/g, '')) && !/[\u202f]/.test('')) {
          if (/[\p{L}\p{N}»)"”’%.][;!?]((?=\s)|$)/u.test(v) || /[\p{L}»)"”’%][:]((?=\s)|$)/u.test(v)) add('typo', lang, k, 'kein Leerzeichen vor : ; ! ?')
        }
        if (/ [;:!?](\s|$)/.test(v)) add('typo', lang, k, 'normales Leerzeichen vor : ; ! ? (schmales geschütztes nötig)')
        if (/"[^"]*"/.test(v.replace(/<[^>]*>/g, ''))) add('typo', lang, k, 'gerade Anführungszeichen statt « »')
        if (/«(?!\u00a0|\u202f)|(?<!\u00a0|\u202f)»/.test(v)) add('typo', lang, k, '« » ohne geschütztes Leerzeichen')
        if (/\p{L}'\p{L}/u.test(v)) add('typo', lang, k, 'gerader Apostroph (’ erwartet)')
        if (/\bvous\b|\bvotre\b|\bvos\b|\bvotre\b/i.test(v) && !/\btu\b|\bta\b|\bton\b|\btes\b/i.test(v) && /\bdein|\bdu\b|\bdir\b|\bdich\b/i.test(k)) add('ton', lang, k, 'vouvoiement bei „du“-Text')
      } else {
        if (/[«»]/.test(v)) add('typo', lang, k, '« » in Englisch')
        if (/\p{L}'\p{L}/u.test(v)) add('typo', lang, k, 'gerader Apostroph (’ erwartet)')
        if (/\u202f[;:!?]/.test(v)) add('typo', lang, k, 'Französische Leerzeichen in Englisch')
      }
    }
  }
  // Doppelte Werte für verschiedene Schlüssel sind oft ok; auffällig: gleicher Wert wie Schlüssel bei Text mit Leerzeichen
  for (const [lang, d] of [['en', en], ['fr', fr]]) {
    for (const [k, v] of Object.entries(d)) {
      if (k === v && /[A-Za-zÄÖÜäöüß]{4,}\s+[A-Za-zÄÖÜäöüß]{4,}/.test(k) && germanWords(k, 'de').length >= 2) add('unuebersetzt', lang, k, 'Wert ist gleich dem deutschen Schlüssel')
    }
  }
  return out
}
