// Erinnerung nach der ersten Runde anbieten (v13 E): Karte unter dem Ergebnis mit der Uhrzeit der Runde als Vorschlag.
// Wann sie erscheint, regelt core/nudge.ts (Paket 0); Uhrzeit und Ablauf stehen DOM-frei in core/reminder-offer.ts.
// Der Systemdialog für Mitteilungen kommt erst nach dem Tipp auf „Erinnere mich“, nie von selbst.
import { acceptReminder, clockLabel, enableOutcome, localMinutesOfDay, suggestReminderTime, type EnableOutcome } from '../core/reminder-offer.ts';
import { getLang, locale, t } from '../i18n/index.ts';
import { isNative } from '../platform/index.ts';
import { enablePush, getPushPrefs, setPushPrefs } from '../platform/reminders.ts';
import { h } from '../ui/dom.ts';
import { button } from '../ui/kit.ts';
import { nudgeCard, type NudgeCard } from '../ui/nudge.ts';
import { timeControl } from '../views/settings-reminders.ts';
import { markNudgeDone, registerNudge, type NudgeRound } from './nudge.ts';

/** Profil → Erinnerungen */
export const REMINDERS_HREF = '#/profil/erinnerungen';

const clock = (minutes: number): string => clockLabel(minutes, locale(getLang()));

/** Nach dem Tipp: Ergebnis von enablePush() in der Karte zeigen (gemerkt hat es acceptReminder). */
function showOutcome(card: NudgeCard, r: EnableOutcome, dailyAt: number): void {
  const { view } = enableOutcome(r);
  if (view === 'ok') {
    card.settle('check', t('nudge.reminder.okTitle', { time: clock(dailyAt) }), t('nudge.reminder.okText'),
      button({ label: t('nudge.reminder.okLink'), kind: 'link', href: REMINDERS_HREF }));
  } else if (view === 'denied') {
    card.settle('bell', t('nudge.reminder.deniedTitle'), t(isNative() ? 'nudge.reminder.deniedApp' : 'nudge.reminder.deniedWeb'));
  } else {
    card.settle('info', t('nudge.reminder.failTitle'), t('nudge.reminder.failText'));
  }
}

/** Karte „Morgen wieder?“ für dieses Ergebnis. */
export function reminderCard(round: NudgeRound): NudgeCard {
  let dailyAt = suggestReminderTime(localMinutesOfDay(round.startedAt));
  let busy = false;
  const offerText = (): string => t('nudge.reminder.text', { time: clock(dailyAt) });

  // „Andere Uhrzeit“: blendet das Zeitfeld aus dem Profil ein, der Text folgt der Auswahl
  const time = h('div', { class: 'nudge-time' });
  time.append(button({
    label: t('nudge.reminder.otherTime'), kind: 'link',
    onClick: () => {
      const control = timeControl(dailyAt, (v) => {
        dailyAt = v;
        const text = card.el.querySelector('.nudge-text');
        if (text) text.textContent = offerText();
      });
      time.replaceChildren(control);
      control.querySelector('input')?.focus();
    },
  }));

  const card: NudgeCard = nudgeCard({
    icon: 'bell',
    title: t('nudge.reminder.title'),
    text: offerText(),
    extra: time,
    primary: {
      label: t('nudge.reminder.enable'), icon: 'bell',
      onClick: (btn) => {
        if (busy) return;
        busy = true;
        // aria-disabled statt disabled: Der Fokus bleibt in der Karte und landet nach settle() auf dem neuen Inhalt
        btn.setAttribute('aria-disabled', 'true');
        btn.setAttribute('aria-busy', 'true');
        void acceptReminder(() => dailyAt, {
          enablePush, getPushPrefs, setPushPrefs, markDone: () => markNudgeDone('reminder'),
        }).then((r) => showOutcome(card, r, dailyAt));
      },
    },
    secondary: {
      label: t('nudge.reminder.noThanks'),
      onClick: () => {
        markNudgeDone('reminder');
        card.close();
      },
    },
  });
  return card;
}

/** Einmal beim Start (vor warmNudges): Karte anmelden. */
export function registerReminderNudge(): void {
  registerNudge('reminder', reminderCard);
}
