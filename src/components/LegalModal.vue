<script setup lang="ts">
// Impressum, Datenschutzerklärung und Nutzungsbedingungen. Auch ohne Anmeldung erreichbar.
import { X } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted } from 'vue'
import { LEGAL_PAGES, LEGAL_STAND, OPERATOR, legalOpen, openLegal, closeLegal } from '../legal'
// Escape schließt das Rechtsfenster zuerst (es liegt oft über anderen Fenstern): Ereignis abfangen, damit nicht beide schließen
const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape' && legalOpen.value) { e.preventDefault(); closeLegal() } }
onMounted(() => window.addEventListener('keydown', onEsc, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onEsc, true))
</script>

<template>
  <div v-if="legalOpen" class="legal-back" @click.self="closeLegal">
    <div class="legal" role="dialog" aria-modal="true" :aria-label="LEGAL_PAGES.find((p) => p.key === legalOpen)?.title">
      <header>
        <nav>
          <button v-for="p in LEGAL_PAGES" :key="p.key" type="button" :class="{ on: legalOpen === p.key }" @click="openLegal(p.key)">{{ p.title }}</button>
        </nav>
        <button type="button" class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="closeLegal"><X :size="18" /></button>
      </header>
      <article v-if="legalOpen === 'impressum'">
        <h2>Impressum</h2>
        <p>Angaben gemäß § 5 DDG</p>
        <p><b>{{ OPERATOR.name }}</b><br />{{ OPERATOR.street }}<br />{{ OPERATOR.city }}<br />Deutschland</p>
        <h3>Kontakt</h3>
        <p>E-Mail: <a :href="'mailto:' + OPERATOR.mail">{{ OPERATOR.mail }}</a></p>
        <h3>Verantwortlich für den Inhalt (§ 18 Abs. 2 MStV)</h3>
        <p>{{ OPERATOR.name }}, Anschrift wie oben.</p>
        <h3>Hinweis zum Projekt</h3>
        <p>Kolossmark ist ein privates, kostenloses Hobbyprojekt ohne Gewinnabsicht. Es gibt keine Käufe und keine Werbung.</p>
        <h3>Haftung für Inhalte und Links</h3>
        <p>Als Betreiber bin ich für eigene Inhalte nach den allgemeinen Gesetzen verantwortlich. Inhalte, die Spieler selbst eingeben (Namen, Chatnachrichten, Feedback), gebe ich nicht vor. Auf Hinweise zu rechtswidrigen Inhalten hin entferne ich sie zeitnah. Bitte schreibe dazu an die E-Mail-Adresse oben.</p>
        <h3>Streitbeilegung</h3>
        <p>Ich bin nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>
      </article>
      <article v-else-if="legalOpen === 'datenschutz'">
        <h2>Datenschutzerklärung</h2>
        <p class="stand">{{ LEGAL_STAND }}</p>
        <h3>1. Verantwortlicher</h3>
        <p>{{ OPERATOR.name }}, {{ OPERATOR.street }}, {{ OPERATOR.city }}, E-Mail: <a :href="'mailto:' + OPERATOR.mail">{{ OPERATOR.mail }}</a></p>
        <h3>2. Welche Daten ich verarbeite und warum</h3>
        <p><b>Konto und Spiel.</b> Beim Registrieren speichere ich deine E-Mail-Adresse und ein Passwort (nur als Prüfwert, ich sehe dein Passwort nie). Mit der Anmeldung über Google erhalte ich deine E-Mail-Adresse und deinen Google-Namen. Im Spiel speichere ich deinen Spielernamen, deinen Spielstand, deine Flotten, Kampfberichte, Ranglisten-Werte, Feedback und Chatnachrichten in deiner Herde sowie den Zeitpunkt deiner letzten Anmeldung und die Art deines Geräts (z. B. „PC“ oder „Handy“). Damit erkenne ich, ob dein Konto gleichzeitig auf zwei Geräten läuft. Zweck ist der Betrieb des Spiels. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Nutzungsvertrag).</p>
        <p><b>Sichtbarkeit.</b> Dein Spielername, dein Koloss, deine Außenposten und deine Platzierung in den Ranglisten sind für andere Spieler sichtbar. Chatnachrichten sehen nur die Mitglieder deiner Herde. Bitte wähle deshalb einen Spielernamen, der nicht dein richtiger Name ist.</p>
        <p><b>Sicherheit.</b> Zum Schutz vor Missbrauch (Mehrfachanmeldungen, Angriffe) werden technische Zugriffsdaten wie IP-Adresse und Zeitpunkt kurzzeitig in Server-Protokollen gespeichert. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einem sicheren Betrieb).</p>
        <h3>3. Dienstleister</h3>
        <p><b>Google Firebase</b> (Hosting der Webseite, Authentication, Firestore-Datenbank, Cloud Functions, Cloud Messaging, App Check) von Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland. Datenbank und Funktionen laufen in der Region Frankfurt (europe-west3). Google kann Daten auch in die USA übermitteln, dabei gelten der EU-US Data Privacy Framework und Standardvertragsklauseln. Mit Google besteht ein Auftragsverarbeitungsvertrag.</p>
        <p><b>Hosting.</b> Die Webseite wird über Firebase Hosting ausgeliefert. Beim Aufruf verarbeitet Google technisch notwendig deine IP-Adresse und Zugriffsdaten (Art. 6 Abs. 1 lit. f DSGVO).</p>
        <p><b>Schutz vor Bots.</b> Firebase App Check prüft mit Google reCAPTCHA Enterprise, ob Anfragen von einem echten Browser kommen. Dabei werden technische Merkmale deines Browsers und Geräts sowie deine IP-Adresse an Google übermittelt. Zweck ist der Schutz des Spiels vor automatisierten Angriffen und Betrug, Rechtsgrundlage Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einem sicheren Betrieb).</p>
        <p><b>Domain.</b> Die Domain kolossmark.de ist bei der STRATO GmbH, Otto-Ostrowski-Straße 7, 10249 Berlin registriert. STRATO verwaltet nur den Namen und leitet ihn an Firebase weiter, Daten der Besucher erhält STRATO dabei nicht.</p>
        <p><b>Spenden.</b> Der Link „Spendier mir einen Kaffee“ führt zu PayPal (PayPal (Europe) S.à r.l. et Cie, S.C.A., 22-24 Boulevard Royal, L-2449 Luxemburg). Erst wenn du dort spendest, verarbeitet PayPal deine Daten nach seiner eigenen Datenschutzerklärung. Ich erhalte dabei nur, was PayPal mir zur Zahlung anzeigt (Name, E-Mail-Adresse, Betrag). Spenden sind freiwillig und bringen im Spiel keinen Vorteil.</p>
        <p>Die Schriften werden von meinem eigenen Server ausgeliefert. Es gibt keine Werbung, kein Tracking und keine Analyse-Dienste.</p>
        <h3>4. Lokaler Speicher und Benachrichtigungen</h3>
        <p>Die Seite speichert in deinem Browser nur technisch Erforderliches: deine Anmeldung, Einstellungen (z. B. Ton, Ansicht, Jagd-Filter) und einen Zwischenspeicher, damit das Spiel schneller lädt. Dafür ist nach § 25 Abs. 2 TDDDG keine Einwilligung nötig, deshalb gibt es kein Cookie-Banner. Push-Benachrichtigungen (z. B. bei Angriffen) sind freiwillig. Du kannst sie in den Browser-Einstellungen oder im Spiel jederzeit ausschalten.</p>
        <h3>5. Speicherdauer</h3>
        <p>Dein Konto bleibt bestehen, bis du es löschst. Ohne Anmeldung geht ein Koloss nach 14 Tagen in den Winterschlaf. Nach 90 Tagen wird der Spielstand archiviert (Koloss und Name verschwinden von der Karte) und zwölf Monate nach der Archivierung endgültig gelöscht. Beim Löschen entfernst du Spielstand, Koloss, Namen, Chatnachrichten, Feedback und Marktangebote. Kampfberichte, an denen andere Spieler beteiligt waren, bleiben für diese erhalten (mit deinem Spielernamen).</p>
        <h3>6. Deine Rechte</h3>
        <p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15 bis 21 DSGVO). Im Spiel findest du im Menü unter „Konto“ die Knöpfe <b>„Meine Daten herunterladen“</b> und <b>„Konto löschen“</b>. Für alles andere schreibe an {{ OPERATOR.mail }}. Du kannst dich außerdem bei einer Datenschutzbehörde beschweren, zum Beispiel bei der Landesbeauftragten für den Datenschutz Niedersachsen, Prinzenstraße 5, 30159 Hannover.</p>
        <h3>7. Alter</h3>
        <p>Kolossmark ist für Personen ab 16 Jahren gedacht. Jüngere dürfen nur mit Zustimmung der Eltern spielen.</p>
        <h3>8. Änderungen</h3>
        <p>Wenn sich das Spiel ändert (z. B. neue Dienste), passe ich diese Erklärung an.</p>
      </article>
      <article v-else>
        <h2>Nutzungsbedingungen</h2>
        <p class="stand">{{ LEGAL_STAND }}</p>
        <p>Kolossmark ist ein kostenloses Hobbyspiel. Mit der Registrierung erklärst du dich mit diesen Regeln einverstanden. Freiwillige Spenden sind willkommen, sie sind keine Bezahlung und bringen im Spiel keinen Vorteil.</p>
        <ul>
          <li>Du bist mindestens 16 Jahre alt, oder deine Eltern sind einverstanden.</li>
          <li>Ein Konto pro Person. Mehrere Konten, um sich selbst zu helfen, sind nicht erlaubt.</li>
          <li>Keine Beleidigungen, Hetze, Bedrohungen oder sonstigen rechtswidrigen Inhalte in Namen, Herdennamen, Chat und Feedback.</li>
          <li>Kein Ausnutzen von Fehlern, keine Bots, keine Angriffe auf die Technik. Fehler meldest du bitte über „Feedback“.</li>
          <li>Das Spiel ist ein Projekt in Entwicklung. Spielstände können zurückgesetzt werden, und es gibt keinen Anspruch auf ständige Verfügbarkeit.</li>
          <li>Verstöße können zu einer Verwarnung, zur Sperre von Namen oder zur Löschung des Kontos führen.</li>
        </ul>
        <p>Hinweise auf Verstöße schickst du an <a :href="'mailto:' + OPERATOR.mail">{{ OPERATOR.mail }}</a>.</p>
      </article>
    </div>
  </div>
</template>

<style scoped>
.legal-back { position: fixed; inset: 0; z-index: 400; background: rgba(2,3,10,0.72); backdrop-filter: blur(6px); display: grid; place-items: center; padding: 12px; }
.legal { width: min(720px, 100%); max-height: min(86vh, 100%); overflow: hidden; display: flex; flex-direction: column; border-radius: 18px; border: 1px solid var(--line); box-shadow: 0 18px 50px rgba(0,0,0,.5);
  background: linear-gradient(160deg, rgba(20,26,60,0.92), rgba(8,11,28,0.96)); color: var(--text); font: 14px/1.55 var(--font); }
header { display: flex; gap: 8px; align-items: center; justify-content: space-between; padding: 10px 12px; border-bottom: 1px solid var(--line); }
nav { display: flex; gap: 6px; flex-wrap: wrap; }
nav button { font-size: 12px; padding: 5px 10px; border-radius: 20px; }
nav button.on { border-color: var(--cyan); color: var(--cyan); }
.x { padding: 5px 7px; border-radius: 10px; }
article { overflow-y: auto; padding: 4px 18px 18px; -webkit-overflow-scrolling: touch; }
h2 { font-family: var(--display); font-size: 22px; margin: 14px 0 4px; }
h3 { font-family: var(--display); font-size: 15px; margin: 16px 0 2px; color: #fff; }
p, li { color: rgba(225,232,255,0.88); margin: 6px 0; }
ul { padding-left: 20px; }
a { color: var(--cyan); }
.stand { font-size: 12px; opacity: 0.6; }
</style>
