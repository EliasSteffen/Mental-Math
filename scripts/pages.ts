// Öffentliche Seiten der Website (auch für App Store Connect): /datenschutz, /hilfe, /neuigkeiten.
// Erzeugt dist/datenschutz.html, dist/hilfe.html, dist/neuigkeiten.html (Cloudflare Pages liefert sie ohne .html aus).
// Deutsch zuerst, Englisch darunter (#en). Läuft nach copy-static; Stil in public/css/pages.css (CSP: keine Inline-Styles).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RELEASES } from '../src/releases.ts';
import type { Release } from '../src/types.ts';
import { CONTACT, contactDisplay } from '../src/core/contact.ts';

const DIST: string = fileURLToPath(new URL('../dist/', import.meta.url));

/** Stand der Datenschutzerklärung – bei inhaltlichen Änderungen anpassen */
export const PRIVACY_DATE = { de: '6. Dezember 2026', en: 'December 6, 2026' };

/** Datenbank des selbst betriebenen Umami (Datenschutz §7) – bei einem Umzug hier anpassen. */
export const UMAMI_DB_HOSTING = { de: 'Neon (Neon, Inc., USA) auf Servern in der EU', en: 'Neon (Neon, Inc., USA) on servers in the EU' };
const SOURCE_URL = 'https://github.com/EliasSteffen/Mental-Math';

type Lang = 'de' | 'en';

export const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const NAV: Record<Lang, Array<[string, string]>> = {
  de: [['/neuigkeiten', 'Neuigkeiten'], ['/hilfe', 'Hilfe'], ['/datenschutz', 'Datenschutz']],
  en: [['/neuigkeiten#en', 'What’s new'], ['/hilfe#en', 'Help'], ['/datenschutz#en', 'Privacy']],
};

interface Page { slug: string; title: string; description: string; de: string; en: string }

export function layout(p: Page): string {
  const nav = NAV.de.map(([href, label]) =>
    `<a href="${href}"${href === `/${p.slug}` ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(p.title)} – Calchead</title>
<meta name="description" content="${esc(p.description)}">
<meta name="color-scheme" content="light dark">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="stylesheet" href="/css/pages.css">
</head>
<body>
<header class="top">
  <a class="brand" href="/"><img src="/icons/icon-192.png" alt="" width="36" height="36">Calchead</a>
  <nav aria-label="Seiten">${nav}</nav>
</header>
<main class="doc">
  <p class="switch"><a href="#en" hreflang="en">English version ↓</a></p>
  <article lang="de">${p.de}</article>
  <hr>
  <article lang="en" id="en">${p.en}</article>
</main>
<footer class="foot">
  <a href="/">Zur App · Open the app</a>
  <span>${esc(CONTACT.name)} · ${esc(contactDisplay())}</span>
</footer>
</body>
</html>
`;
}

/* ---------- Neuigkeiten ---------- */

function fmtDate(iso: string, lang: Lang): string {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-US', { dateStyle: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)));
}

function releaseList(releases: readonly Release[], lang: Lang): string {
  return releases.map((r) => `
    <section class="release">
      <h2><span class="ver">${esc(r.version)}</span> ${esc(r.title[lang])}</h2>
      <p class="date">${fmtDate(r.date, lang)}</p>
      <ul>${r.highlights.map((h) => `<li>${esc(h[lang])}</li>`).join('')}</ul>
    </section>`).join('');
}

export function releasesPage(releases: readonly Release[] = RELEASES): string {
  return layout({
    slug: 'neuigkeiten',
    title: 'Neuigkeiten',
    description: 'Was ist neu in Calchead? Alle Versionen mit ihren Neuerungen.',
    de: `<h1>Neuigkeiten</h1>
      <p class="lead">Was sich in Calchead geändert hat – die neueste Version zuerst. In der App unter Profil → Neuigkeiten.</p>
      ${releaseList(releases, 'de')}`,
    en: `<h1>What’s new</h1>
      <p class="lead">What has changed in Calchead – newest version first. In the app under Profile → What’s new.</p>
      ${releaseList(releases, 'en')}`,
  });
}

/* ---------- Hilfe ---------- */

export function helpPage(): string {
  return layout({
    slug: 'hilfe',
    title: 'Hilfe & Kontakt',
    description: 'Hilfe zu Calchead: Konto, Passkeys, Erinnerungen, Daten übertragen und löschen – und wie du mich erreichst.',
    de: `<h1>Hilfe &amp; Kontakt</h1>
      <p class="lead">Calchead (früher Mental Math) ist tägliches Kopfrechentraining, auch fürs Case Interview. Fragen, Fehler oder Ideen? Schreib mir.</p>
      <div class="contact"><strong>Kontakt</strong><span>${esc(CONTACT.name)}</span><span>E-Mail: ${esc(contactDisplay())}</span></div>
      <h2>Häufige Fragen</h2>
      <h3>Brauche ich ein Konto?</h3>
      <p>Nein. Alles funktioniert ohne Konto, deine Daten bleiben dann auf dem Gerät. Ein Konto brauchst du nur, wenn du mehrere Geräte synchronisieren oder gewertet in Ranglisten und Gruppen spielen willst.</p>
      <h3>Wie funktioniert die gewertete Daily Challenge?</h3>
      <p>Mit Konto bekommen alle am selben Tag (Mitternacht deutscher Zeit) dieselben 15 Aufgaben, und du hast genau einen Versuch. Er zählt ab „Start“ – wer abbricht oder die App schließt, hat ihn verbraucht. Danach siehst du deinen Platz in der Rangliste und kannst die Aufgaben ungewertet nachüben. Ohne Konto bleibt die Daily ungewertet.</p>
      <h3>Wie lade ich Freunde in eine Gruppe ein?</h3>
      <p>Tab Wettkampf → Gruppe erstellen, dann in der Gruppe „Einladen“. Andere treten mit dem Link oder dem sechsstelligen Code bei. Wer die Gruppe angelegt hat, kann dort eigene Wettbewerbe starten (1–7 Tage, Kategorie, Anzahl, Stufe).</p>
      <h3>Wie melde ich mich an?</h3>
      <p>Mit einem Passkey (Face ID, Touch ID oder Gerätecode), ohne E-Mail und Passwort: Profil (Emblem oben rechts) → Anmelden oder Konto erstellen.</p>
      <h3>Ich habe meinen Passkey verloren.</h3>
      <p>Beim Anlegen des Kontos zeigt die App einmalig einen Wiederherstellungscode. Damit legst du unter Profil → Daten &amp; Account → „Passkey verloren?“ einen neuen Passkey an.</p>
      <h3>Wie übertrage ich meine Daten auf ein neues Gerät?</h3>
      <p>Mit Konto: auf dem neuen Gerät anmelden, die Daten werden synchronisiert. Ohne Konto: Profil → Exportieren und auf dem neuen Gerät Profil → Importieren.</p>
      <h3>Die Erinnerungen kommen nicht an.</h3>
      <p>iPhone-App: Einstellungen → Calchead (in älteren Versionen „Mental Math“) → Mitteilungen erlauben. Website: Benachrichtigungen für die Seite im Browser erlauben; auf dem iPhone geht das nur, wenn die Website über Teilen → „Zum Home-Bildschirm“ installiert ist. Danach unter Profil → Erinnerungen einschalten und „Test-Benachrichtigung senden“ antippen.</p>
      <h3>Wie lösche ich meine Daten?</h3>
      <p>Profil → Alle Daten löschen entfernt alles auf dem Gerät. Mit Konto löscht Profil → Konto löschen außerdem Konto, Passkeys und synchronisierte Daten auf dem Server.</p>
      <h3>Was passiert bei „KI-Erklärung“?</h3>
      <p>Nur auf Knopfdruck wird die Aufgabe (ohne Namen oder Kontodaten) an eine KI geschickt, die sie anders erklärt. Details in der <a href="/datenschutz">Datenschutzerklärung</a>.</p>
      <h2>Mehr</h2>
      <p><a href="/neuigkeiten">Neuigkeiten</a> · <a href="/datenschutz">Datenschutz</a> · <a href="${SOURCE_URL}">Quellcode auf GitHub</a></p>`,
    en: `<h1>Help &amp; contact</h1>
      <p class="lead">Calchead (formerly Mental Math) is daily mental arithmetic training, for case interviews too. Questions, bugs or ideas? Write to me.</p>
      <div class="contact"><strong>Contact</strong><span>${esc(CONTACT.name)}</span><span>Email: ${esc(contactDisplay())}</span></div>
      <h2>FAQ</h2>
      <h3>Do I need an account?</h3>
      <p>No. Everything works without an account; your data then stays on your device. You only need an account to sync several devices or to play ranked on leaderboards and in groups.</p>
      <h3>How does the ranked daily challenge work?</h3>
      <p>With an account, everyone gets the same 15 tasks on the same day (midnight German time), and you have exactly one attempt. It counts from “Start” – quitting or closing the app uses it up. Afterwards you see your rank on the leaderboard and can practice the tasks unranked. Without an account the daily stays unranked.</p>
      <h3>How do I invite friends to a group?</h3>
      <p>Compete tab → Create group, then “Invite” in the group. Others join with the link or the six-character code. The person who created the group can start its own competitions there (1–7 days, category, number, level).</p>
      <h3>How do I sign in?</h3>
      <p>With a passkey (Face ID, Touch ID or device passcode) – no email, no password: Profile (emblem at the top right) → Sign in or create account.</p>
      <h3>I lost my passkey.</h3>
      <p>When you create your account, the app shows a recovery code once. Use it under Profile → Data &amp; account → “Lost your passkey?” to create a new passkey.</p>
      <h3>How do I move my data to a new device?</h3>
      <p>With an account: sign in on the new device and your data syncs. Without an account: Profile → Export, then Profile → Import on the new device.</p>
      <h3>Reminders don’t arrive.</h3>
      <p>iPhone app: Settings → Calchead (“Mental Math” in older versions) → allow notifications. Website: allow notifications for the site in your browser; on iPhone this only works once the website is installed via Share → “Add to Home Screen”. Then turn them on under Profile → Reminders and tap “Send test notification”.</p>
      <h3>How do I delete my data?</h3>
      <p>Profile → Delete all data removes everything on the device. With an account, Profile → Delete account also deletes your account, passkeys and synced data on the server.</p>
      <h3>What happens with “AI explanation”?</h3>
      <p>Only when you tap it, the task (no name or account data) is sent to an AI that explains it differently. Details in the <a href="/datenschutz#en">privacy policy</a>.</p>
      <h2>More</h2>
      <p><a href="/neuigkeiten#en">What’s new</a> · <a href="/datenschutz#en">Privacy</a> · <a href="${SOURCE_URL}">Source code on GitHub</a></p>`,
  });
}

/* ---------- Datenschutz ---------- */

export function privacyPage(): string {
  return layout({
    slug: 'datenschutz',
    title: 'Datenschutz',
    description: 'Datenschutzerklärung von Calchead, früher Mental Math (Website und iOS-App): welche Daten wann verarbeitet werden und wie du sie löschst.',
    de: `<h1>Datenschutzerklärung</h1>
      <p class="lead">Für die Website mental-math.elias-steffen.de und die iOS-App Calchead (im App Store „Calchead: Mental Math“, früher „Mental Math“). Kurz gesagt: Ohne Konto bleiben deine Trainingsdaten auf deinem Gerät. Es gibt kein Tracking und keine Werbung; wir zählen nur anonym, welche Bildschirme genutzt werden (abschaltbar, siehe Abschnitt 7).</p>
      <p class="date">Stand: ${PRIVACY_DATE.de}</p>

      <h2>1. Verantwortlicher</h2>
      <div class="contact"><span>${esc(CONTACT.name)}</span><span>E-Mail: ${esc(contactDisplay())}</span></div>

      <h2>2. Aufruf der Website und der App</h2>
      <p>Website und Server-Schnittstellen werden von Cloudflare, Inc. (101 Townsend St, San Francisco, CA 94107, USA) ausgeliefert. Dabei verarbeitet Cloudflare technisch notwendige Verbindungsdaten (IP-Adresse, Zeitpunkt, aufgerufene Adresse, Browser- bzw. App-Kennung), um die Inhalte auszuliefern und Angriffe abzuwehren. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (sicherer und stabiler Betrieb). Cloudflare kann Daten auch in den USA verarbeiten und ist nach dem EU-US Data Privacy Framework zertifiziert.</p>
      <p>Die iOS-App enthält alle Inhalte selbst und verbindet sich nur für die optionalen Funktionen unten mit dem Server. Für den Download aus dem App Store gelten die Datenschutzbestimmungen von Apple.</p>

      <h2>3. Daten auf deinem Gerät</h2>
      <p>Trainingsverlauf, Ergebnisse, Statistiken und Einstellungen speichert die App im Speicher deines Browsers bzw. der App auf deinem Gerät. Ohne Konto verlassen sie das Gerät nicht. Du kannst sie unter Profil exportieren, importieren und löschen; sie verschwinden auch, wenn du die App oder die Website-Daten im Browser löschst.</p>

      <h2>4. Konto und Synchronisierung (optional)</h2>
      <p>Wenn du ein Konto anlegst, speichern wir:</p>
      <ul>
        <li>deinen frei gewählten Benutzernamen (keine E-Mail-Adresse, kein Klarname nötig),</li>
        <li>für jeden Passkey den öffentlichen Schlüssel, seine Kennung und Zeitpunkte der Nutzung – der private Schlüssel bleibt auf deinem Gerät bzw. in deinem Passwortmanager (z. B. iCloud-Schlüsselbund), für den die Bestimmungen seines Anbieters gelten,</li>
        <li>Anmeldesitzungen und deinen Wiederherstellungscode nur als Hash-Wert,</li>
        <li>deine Trainingsdaten zur Synchronisierung zwischen deinen Geräten (Runden, Ergebnisse je Aufgabe mit Aufgabe, Antwort, Zeit und Punkten, Einstellungen) sowie eine zufällige Geräte-ID.</li>
      </ul>
      <p>Die Daten liegen bei Supabase, Inc. in einem Rechenzentrum in der EU. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung des Kontos, das du anlegst).</p>
      <p>Auf der Website hält ein technisch notwendiges Cookie („mm_rt“, HttpOnly, 30 Tage) deine Anmeldung; es dient keinem anderen Zweck (§ 25 Abs. 2 TDDDG). In der iOS-App liegt dieser Anmeldeschlüssel stattdessen im Schlüsselbund des Geräts.</p>
      <p>Unter Profil → Konto löschen löschst du dein Konto, deine Passkeys und alle synchronisierten Daten auf dem Server. Die Daten auf dem Gerät bleiben, bis du sie dort löschst.</p>
      <h3>Ranglisten, Wettbewerbe und Gruppen (optional, nur mit Konto)</h3>
      <p>Spielst du die Daily Challenge oder einen Wettbewerb gewertet, speichern wir zu deinem Konto: Beginn und Ende des Versuchs, deine Antworten mit der Zeit je Aufgabe sowie das Ergebnis (richtige Antworten, Punkte, Gesamtzeit). Für Ranglisten und Gruppen legst du einen öffentlichen Namen fest (3–20 Zeichen, frei wählbar, getrennt von deinem Benutzernamen). In globalen Ranglisten erscheint er nur, wenn du „In globalen Ranglisten zeigen“ einschaltest – sonst stehst du dort als „Anonym“. Mitglieder einer Gruppe, der du beitrittst, sehen deinen Namen und deine Ergebnisse in der Gruppen-Rangliste. Gruppen speichern Name, Einladungscode, wer sie angelegt hat und wer Mitglied ist.</p>
      <p>Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (die gewerteten Funktionen, die du nutzt). Versuche und Wettbewerbe werden rund 13 Monate nach ihrem Ende gelöscht. Den Namen und die Sichtbarkeit änderst du unter Wettkampf → Dein Name in Ranglisten; Gruppen verlässt du dort jederzeit. Mit dem Löschen des Kontos verschwinden auch Versuche, Name, Mitgliedschaften und von dir angelegte Gruppen.</p>

      <h2>5. Erinnerungen (optional)</h2>
      <p><strong>Website (Web Push):</strong> Wenn du Erinnerungen einschaltest, speichern wir auf dem Server dein Push-Abonnement (die Adresse beim Push-Dienst deines Browsers, z. B. Apple, Google oder Mozilla, mit den zugehörigen Schlüsseln), eine zufällige Geräte-ID, einen Hash-Wert eines Geräte-Geheimnisses, Zeitzone, Sprache, deine Erinnerungs-Einstellungen und einen knappen Lernstand (Serie, ob das Tagesziel erreicht ist, Zahl fälliger Wiederholungen, bis zu drei schwache Aufgabentypen). Zugestellt werden die Mitteilungen über den Push-Dienst des Browser-Herstellers. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du durch Ausschalten jederzeit widerrufen kannst; dabei wird das Abonnement auf dem Server gelöscht.</p>
      <p><strong>iOS-App:</strong> Die App plant Erinnerungen als lokale Mitteilungen auf deinem Gerät. Dafür werden keine Daten an uns gesendet.</p>

      <h2>6. KI-Erklärungen (optional)</h2>
      <p>Nur wenn du „KI-Erklärung“ antippst, schickt die App die Aufgabe (Aufgabentyp, Aufgabentext und Zahlen, richtiges Ergebnis, deine Antwort und die Sprache) über unseren Server an die Gemini API von Google (Google LLC). Name, Konto- oder Gerätedaten werden nicht übermittelt; Google erhält die Anfrage von unserem Server, nicht von deinem Gerät. Da die Erklärungen über das kostenlose Angebot der Gemini API laufen, kann Google die übermittelten Aufgabeninhalte nach eigenen Bedingungen auch zur Verbesserung seiner Dienste verwenden. Die Antwort speichert die App auf deinem Gerät zwischen.</p>
      <p>Um Missbrauch zu begrenzen, zählt unser Server die Anfragen je IP-Adresse; diese Zähler werden nach spätestens 24 Stunden gelöscht. Rechtsgrundlagen sind Art. 6 Abs. 1 lit. b DSGVO (du forderst die Erklärung an) und lit. f (Schutz vor Missbrauch).</p>

      <h2>7. Anonyme Nutzungsstatistik, keine Weitergabe</h2>
      <p>Wir zählen anonym, wie die App genutzt wird, damit wir sie verbessern können: welche Bildschirme aufgerufen werden (nur der Name, etwa „Lernen“, nie Inhalte oder Adressen mit Kennungen), welche Übungsarten gespielt werden (Modus, Kategorie, Zahl der Aufgaben, Trefferquote in Vierteln), welche Einstiege angetippt werden, grobe Schritte der Einführung, ob Erinnerungen ein- oder ausgeschaltet sind und geöffnet werden, ob etwas geteilt wurde, ob ein Konto angelegt oder gelöscht wurde, sowie technische Fehlermeldungen der App (gekürzte Fehlertexte ohne persönliche Daten). Dazu kommen Plattform (iOS, Web, installierte Web-App), App-Version und Sprache. Für Wiederkehr-Auswertungen berechnet das Gerät zwei grobe Werte aus dem lokal gespeicherten Verlauf: die Kalenderwoche des ersten Nutzungstags und die Zahl der Tage seitdem. Nicht erfasst werden Namen, Konto- oder Geräte-IDs, Gruppencodes, Links, Antworten oder Trainingsinhalte.</p>
      <p>Das geschieht nur mit deiner Einwilligung: Die App fragt dich einmal danach, und ohne dein Ja wird dafür nichts auf deinem Gerät gespeichert oder gesendet. Es gibt dafür keine Cookies und keine Kennung; bis zum Senden liegen die Ereignisse kurz im Speicher der App auf deinem Gerät. Die Ereignisse gehen gebündelt an unseren Server und von dort an eine selbst betriebene Instanz von Umami (Open Source), gehostet bei Vercel (Vercel Inc., USA); die Datenbank liegt bei ${UMAMI_DB_HOSTING.de}. Umami bildet aus IP-Adresse und Browser-Kennung einen regelmäßig wechselnden, nicht umkehrbaren Wert für die Sitzung und speichert nach eigenen Angaben keine IP-Adresse; unser Server reicht die IP-Adresse nur dafür durch und speichert sie nicht. Rechtsgrundlage ist deine Einwilligung (§ 25 Abs. 1 TDDDG, Art. 6 Abs. 1 lit. a DSGVO). <strong>Du kannst sie jederzeit widerrufen</strong> – oder später erteilen – unter Profil → Hilfe &amp; Datenschutz → „Anonyme Nutzungsstatistik“. Nach dem Widerruf wird nichts mehr gesendet und Gepuffertes gelöscht; was bis dahin gezählt wurde, bleibt davon unberührt.</p>
      <p>Wir verkaufen keine Daten und zeigen keine Werbung. Sonst gehen Daten nur an die oben genannten Dienstleister und nur für die genannten Zwecke.</p>

      <h2>8. Deine Rechte</h2>
      <p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit (z. B. über Profil → Exportieren) und Widerspruch sowie das Recht, eine Einwilligung jederzeit zu widerrufen. Schreib dazu an die oben genannte E-Mail-Adresse. Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, etwa der deines Wohnorts.</p>`,
    en: `<h1>Privacy policy</h1>
      <p class="lead">For the website mental-math.elias-steffen.de and the iOS app Calchead (“Calchead: Mental Math” in the App Store, formerly “Mental Math”). In short: without an account, your training data stays on your device. There is no tracking and no advertising; we only count anonymously which screens are used (can be switched off, see section 7).</p>
      <p class="date">Last updated: ${PRIVACY_DATE.en}</p>

      <h2>1. Controller</h2>
      <div class="contact"><span>${esc(CONTACT.name)}</span><span>Email: ${esc(contactDisplay())}</span></div>

      <h2>2. Using the website and the app</h2>
      <p>The website and server interfaces are delivered by Cloudflare, Inc. (101 Townsend St, San Francisco, CA 94107, USA). Cloudflare processes technically necessary connection data (IP address, time, requested address, browser or app identifier) to deliver content and fend off attacks. The legal basis is Art. 6(1)(f) GDPR (secure and stable operation). Cloudflare may also process data in the USA and is certified under the EU-US Data Privacy Framework.</p>
      <p>The iOS app contains all content itself and only connects to the server for the optional features below. Apple’s privacy terms apply to downloading from the App Store.</p>

      <h2>3. Data on your device</h2>
      <p>Training history, results, statistics and settings are stored in your browser’s or the app’s storage on your device. Without an account they never leave the device. You can export, import and delete them under Profile; they are also removed when you delete the app or the website data in your browser.</p>

      <h2>4. Account and sync (optional)</h2>
      <p>If you create an account, we store:</p>
      <ul>
        <li>the username you choose (no email address or real name needed),</li>
        <li>for each passkey its public key, identifier and times of use – the private key stays on your device or in your password manager (e.g. iCloud Keychain), whose provider’s terms apply,</li>
        <li>sign-in sessions and your recovery code only as hash values,</li>
        <li>your training data to sync between your devices (rounds, per-task results with task, answer, time and points, settings) and a random device ID.</li>
      </ul>
      <p>The data is stored with Supabase, Inc. in a data centre in the EU. The legal basis is Art. 6(1)(b) GDPR (providing the account you create).</p>
      <p>On the website, a strictly necessary cookie (“mm_rt”, HttpOnly, 30 days) keeps you signed in and serves no other purpose. In the iOS app, this sign-in key is kept in the device keychain instead.</p>
      <p>Profile → Delete account deletes your account, your passkeys and all synced data on the server. Data on your device stays until you delete it there.</p>
      <h3>Leaderboards, competitions and groups (optional, account only)</h3>
      <p>When you play the daily challenge or a competition ranked, we store with your account: start and end of the attempt, your answers with the time per task and the result (correct answers, points, total time). For leaderboards and groups you choose a public name (3–20 characters, freely chosen, separate from your username). On global leaderboards it only appears if you turn on “Show on global leaderboards” – otherwise you appear as “Anonymous”. Members of a group you join see your name and your results on the group leaderboard. Groups store their name, invite code, who created them and who is a member.</p>
      <p>The legal basis is Art. 6(1)(b) GDPR (the ranked features you use). Attempts and competitions are deleted about 13 months after they end. You change your name and visibility under Compete → Your name on leaderboards and can leave groups there at any time. Deleting your account also removes your attempts, name, memberships and groups you created.</p>

      <h2>5. Reminders (optional)</h2>
      <p><strong>Website (web push):</strong> When you turn reminders on, we store on the server your push subscription (the address at your browser’s push service, e.g. Apple, Google or Mozilla, with its keys), a random device ID, a hash of a device secret, time zone, language, your reminder settings and a brief learning status (streak, whether the daily goal is met, number of due reviews, up to three weak task types). Notifications are delivered through the browser vendor’s push service. The legal basis is your consent (Art. 6(1)(a) GDPR), which you can withdraw at any time by turning reminders off; the subscription is then deleted from the server.</p>
      <p><strong>iOS app:</strong> The app schedules reminders as local notifications on your device. No data is sent to us for this.</p>

      <h2>6. AI explanations (optional)</h2>
      <p>Only when you tap “AI explanation” does the app send the task (task type, task text and numbers, correct result, your answer and the language) via our server to Google’s Gemini API (Google LLC). No name, account or device data is transmitted; Google receives the request from our server, not from your device. Because the explanations use the free tier of the Gemini API, Google may also use the submitted task content to improve its services under its own terms. The app caches the answer on your device.</p>
      <p>To limit abuse, our server counts requests per IP address; these counters are deleted after 24 hours at the latest. The legal bases are Art. 6(1)(b) GDPR (you request the explanation) and Art. 6(1)(f) (abuse prevention).</p>

      <h2>7. Anonymous usage statistics, no sharing</h2>
      <p>We count anonymously how the app is used so we can improve it: which screens are opened (only the name, e.g. “Learn”, never content or addresses with identifiers), which kinds of practice are played (mode, category, number of tasks, accuracy in quarters), which entry points are tapped, coarse steps of the introduction, whether reminders are switched on, off or opened, whether something was shared, whether an account was created or deleted, and technical error messages from the app (shortened error texts without personal data). Platform (iOS, web, installed web app), app version and language are added. For return-rate analysis the device computes two coarse values from the locally stored history: the calendar week of the first day of use and the number of days since. Not recorded: names, account or device IDs, group codes, links, answers or training content.</p>
      <p>This only happens with your consent: the app asks you once, and without your yes nothing is stored on your device or sent for this. It uses no cookies and no identifier; until they are sent, the events are briefly kept in the app’s storage on your device. The events are sent in batches to our server and from there to a self-hosted instance of Umami (open source), hosted at Vercel (Vercel Inc., USA); the database is located at ${UMAMI_DB_HOSTING.en}. Umami derives a regularly rotating, irreversible session value from the IP address and browser string and, according to its own documentation, does not store the IP address; our server only passes the IP address along for that purpose and does not store it. The legal basis is your consent (Section 25(1) TDDDG, Art. 6(1)(a) GDPR). <strong>You can withdraw it at any time</strong> – or give it later – under Profile → Help &amp; privacy → “Anonymous usage statistics”. After withdrawal nothing more is sent and anything buffered is deleted; this does not affect what was counted before.</p>
      <p>We do not sell data and show no ads. Otherwise data only goes to the service providers named above and only for the purposes stated.</p>

      <h2>8. Your rights</h2>
      <p>You have the right of access, rectification, erasure, restriction of processing, data portability (e.g. via Profile → Export) and objection, and you can withdraw consent at any time. Write to the email address above. You can also lodge a complaint with a data protection supervisory authority, for example the one where you live.</p>`,
  });
}

function main(): void {
  writeFileSync(`${DIST}datenschutz.html`, privacyPage());
  writeFileSync(`${DIST}hilfe.html`, helpPage());
  writeFileSync(`${DIST}neuigkeiten.html`, releasesPage());
  console.log('pages: datenschutz.html, hilfe.html, neuigkeiten.html');
}

if (import.meta.main) main();
