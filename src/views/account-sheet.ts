// Konto-Sheet (Passkey): anmelden, Konto anlegen, Passkey verloren; angemeldet Name, Sync, Passkeys, Wiederherstellungscode,
// Abmelden und Löschen. Eigenes Modul seit v13, damit es auch über anderen Seiten aufgeht (Ergebnis, Einladung, Challenge)
// ohne Umweg über das Profil – ein Routenwechsel schlösse das Sheet und verlöre den Link (?join=, #/challenge/…).
import { toast } from '../ui/toast.ts';
import { confirmDialog, openModal } from '../ui/modal.ts';
import { fmtIsoDate } from '../features/whats-new.ts';
import { t } from '../i18n/index.ts';
import { h, type Child } from '../ui/dom.ts';
import { button, icon, list, setButtonLabel, switchRow } from '../ui/kit.ts';
import { openSheet, type SheetHandle } from '../ui/sheet.ts';
import type { PasskeyInfo, RecoveryStatus } from '../vendor/auth.ts';
import * as acct from '../features/account.ts';
import { getSyncStatus, logoutAndForgetDevice, onSyncStatus, syncNow, syncStatusEntries } from '../features/sync.ts';
import { ACCOUNT_NAME_MAX as NAME_MAX, ACCOUNT_NAME_MIN as NAME_MIN, suggestAccountName } from '../core/account-name.ts';
import { getSettings } from '../data/storage.ts';
import { isNative } from '../platform/index.ts';

let uid = 0;
const nextId = (prefix: string): string => `acct-${prefix}-${++uid}`;

const acctDate = (iso: string): string => fmtIsoDate(iso.slice(0, 10));
/** Erstes Zeichen des Namens (auch Emoji) als Initiale. */
export const initial = (name: string): string => (Array.from(name.trim())[0] ?? '?').toLocaleUpperCase();

/** Rückmeldung im Konto-Sheet: Toasts lägen unter dem modalen Dialog. */
interface SheetCtx {
  say(text: string, tone: 'good' | 'bad'): void;
  addCleanup(fn: () => void): void;
}

/** Führt eine Konto-Aktion aus; Button zeigt Busy-Zustand, Fehler (außer Abbruch) gehen an `onError`. */
async function runBusy(btn: HTMLButtonElement, fn: () => Promise<void>, onError: (text: string) => void): Promise<boolean> {
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  try {
    await fn();
    return true;
  } catch (e) {
    const code = acct.errorCode(e);
    if (code !== 'cancelled') onError(t(`account.err.${code}`));
    return false;
  } finally {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
  }
}

/** Avatar-Kreis: Initiale bzw. Personen-Icon. */
export const avatar = (content: Child): HTMLElement => h('span', { class: 'prof-avatar', 'aria-hidden': 'true' }, content);

/** „🔑 Mit Passkey angemeldet“ */
export const passkeySub = (): HTMLElement => h('span', { class: 'prof-acct-sub' }, icon('key', 14), t('account.signedInWith'));

/** Inline-Formular zum Umbenennen (Anzeigename oder Passkey). Esc bricht ab, statt das Sheet zu schließen. */
function inlineEdit(o: {
  initial: string; label: string; validate: (v: string) => string | null;
  onSave: (v: string, btn: HTMLButtonElement) => void; onCancel: () => void;
}): HTMLFormElement {
  const input: HTMLInputElement = h('input', {
    class: 'prof-input', type: 'text', value: o.initial, maxlength: NAME_MAX, 'aria-label': o.label, autocomplete: 'off',
  });
  const err = h('p', { class: 'prof-err', role: 'alert' });
  const saveBtn = button({ label: t('account.save'), kind: 'soft', type: 'submit' });
  const form: HTMLFormElement = h('form', { class: 'prof-edit', novalidate: true },
    input, err, h('div', { class: 'prof-edit-actions' }, button({ label: t('account.cancel'), kind: 'quiet', onClick: o.onCancel }), saveBtn));
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const v = input.value.trim();
    const bad = o.validate(v);
    err.textContent = bad ?? '';
    input.setAttribute('aria-invalid', String(bad !== null));
    if (bad) { input.focus(); return; }
    o.onSave(v, saveBtn);
  });
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    o.onCancel();
  });
  setTimeout(() => { input.focus(); input.select(); }, 0);
  return form;
}

/** Bestätigung an Ort und Stelle (confirmDialog läge unter dem modalen Sheet). */
function confirmStrip(text: string, confirmLabel: string, onConfirm: (btn: HTMLButtonElement) => void, onCancel: () => void): HTMLElement {
  const cancel = button({ label: t('account.cancel'), kind: 'quiet', onClick: onCancel });
  const ok = button({ label: confirmLabel, tone: 'danger', onClick: () => onConfirm(ok) });
  const textId = nextId('confirm');
  setTimeout(() => cancel.focus(), 0);
  return h('div', { class: 'prof-confirm', role: 'group', 'aria-labelledby': textId },
    h('p', { class: 'prof-confirm-text', id: textId }, text),
    h('div', { class: 'prof-confirm-actions' }, cancel, ok));
}

/** Abmelden an Ort und Stelle: Schalter „Daten von diesem Gerät entfernen“ (A5); aus = Verhalten wie bisher. */
function logoutStrip(onConfirm: (forget: boolean, btn: HTMLButtonElement) => void, onCancel: () => void): HTMLElement {
  let forget = false;
  const cancel = button({ label: t('account.cancel'), kind: 'quiet', onClick: onCancel });
  const ok = button({ label: t('account.logout'), onClick: () => onConfirm(forget, ok) });
  const sw = switchRow({
    label: t('account.forgetDevice'), help: t('account.forgetDeviceHelp'), checked: false,
    onChange: (v) => {
      forget = v;
      ok.classList.toggle('danger', v);
      strip.classList.toggle('is-neutral', !v); // rot erst, wenn Daten entfernt werden
      setButtonLabel(ok, t(v ? 'account.logoutForget' : 'account.logout'));
    },
  });
  const textId = nextId('confirm');
  setTimeout(() => cancel.focus(), 0);
  const strip = h('div', { class: 'prof-confirm is-neutral', role: 'group', 'aria-labelledby': textId },
    h('p', { class: 'prof-confirm-text', id: textId }, t('account.logoutConfirm')),
    sw.el,
    h('div', { class: 'prof-confirm-actions' }, cancel, ok));
  return strip;
}

const subhead = (text: string): HTMLElement => h('h3', { class: 'prof-subhead' }, text);

/** Zeigt einen neuen Wiederherstellungscode einmalig an: Kopieren + Bestätigen (Top-Layer, auch über dem Sheet). `onClose` läuft danach. */
function showRecoveryCode(code: string, replaced = false, onClose?: () => void): void {
  const copy = (): void => {
    void navigator.clipboard?.writeText(code).then(
      () => toast(t('account.recovery.copied'), { kind: 'success' }),
      () => { /* Zwischenablage gesperrt: der Code lässt sich markieren */ });
  };
  openModal({
    title: t('account.recovery.modalTitle'),
    body: h('div', { class: 'prof-recovery' },
      replaced ? h('p', { class: 'prof-sheet-text' }, t('account.recovery.modalUsed')) : null,
      h('code', { class: 'prof-code' }, code),
      h('p', { class: 'prof-sheet-text' }, t('account.recovery.modalText'))),
    actions: [
      { label: t('account.recovery.copy'), onClick: copy, closes: false },
      { label: t('account.recovery.done'), primary: true },
    ],
    ...(onClose ? { onClose } : {}),
  });
}

/**
 * „Passkey verloren?“: mit dem Wiederherstellungscode einen neuen Passkey anlegen (Format prüft der Client genauer).
 * `onSignedIn` läuft nach dem Dialog mit dem neuen Code.
 */
function recoverForm(
  busy: (btn: HTMLButtonElement, fn: () => Promise<void>) => Promise<void>, submit: HTMLButtonElement, onSignedIn?: () => void,
): HTMLElement {
  const inputId = nextId('recovery');
  const input: HTMLInputElement = h('input', {
    class: 'prof-input', id: inputId, type: 'text', maxlength: 40, placeholder: t('account.recovery.placeholder'),
    autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go',
  });
  const err = h('p', { class: 'prof-err', role: 'alert' });
  const form: HTMLFormElement = h('form', { class: 'prof-form', novalidate: true },
    h('p', { class: 'prof-sheet-text' }, t('account.recovery.lostIntro')),
    h('label', { class: 'prof-field', for: inputId }, t('account.recovery.inputLabel')), input, err, submit);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const bad = input.value.replace(/[\s-]/g, '').length !== 20;
    err.textContent = bad ? t('account.recovery.invalidFormat') : '';
    input.setAttribute('aria-invalid', String(bad));
    if (bad) { input.focus(); return; }
    // Erfolg → angemeldet, das Sheet schließt sich; der neue Code erscheint danach im Dialog
    void busy(submit, async () => {
      const code = await acct.recover(input.value);
      toast(t('account.recovery.recovered'), { kind: 'success' });
      if (code) showRecoveryCode(code, true, onSignedIn);
      else onSignedIn?.();
    });
  });
  return h('details', { class: 'prof-lost' }, h('summary', null, t('account.recovery.lost')), form);
}

/** Wo das Sheet aufgeht (v13): bestimmt die Kontext-Zeile über der Einleitung. */
export type AccountReason = 'daily' | 'progress' | 'invite' | 'challenge';

export interface AccountSheetOptions {
  /** Kontext-Zeile über der Einleitung (nur abgemeldet) */
  reason?: AccountReason;
  /**
   * Nach Anmeldung bzw. Registrierung. Bei Registrierung erst, wenn der Dialog mit dem Wiederherstellungscode zu ist –
   * sonst läge, was folgt (Toast, Seitenwechsel), unter dem Dialog.
   */
  onSignedIn?: () => void;
}

/** Sheet-Inhalt abgemeldet: Konto erstellen oder mit Passkey anmelden. */
function signedOutContent(ctx: SheetCtx, o: AccountSheetOptions): Child[] {
  const inputId = nextId('name');
  const input: HTMLInputElement = h('input', {
    class: 'prof-input', id: inputId, type: 'text', maxlength: NAME_MAX, placeholder: t('account.namePlaceholder'),
    autocomplete: 'username', enterkeyhint: 'go', value: suggestAccountName(getSettings().duelName), // v13
  });
  const err = h('p', { class: 'prof-err', role: 'alert' });
  const create = button({ label: t('account.create'), kind: 'primary', full: true, cta: false, type: 'submit' });
  const login = button({ label: t('account.login'), icon: 'key', full: true });
  const recover = button({ label: t('account.recovery.submit'), full: true, type: 'submit' });
  const both = [create, login, recover];
  const busy = async (btn: HTMLButtonElement, fn: () => Promise<void>): Promise<void> => {
    for (const b of both) b.disabled = true;
    await runBusy(btn, fn, (m) => ctx.say(m, 'bad'));
    for (const b of both) b.disabled = false;
  };
  const form: HTMLFormElement = h('form', { class: 'prof-form', novalidate: true },
    h('label', { class: 'prof-field', for: inputId }, t('account.nameLabel')), input, err, create);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const v = input.value.trim();
    const bad = v.length < NAME_MIN || v.length > NAME_MAX;
    err.textContent = bad ? t('account.nameInvalid') : '';
    input.setAttribute('aria-invalid', String(bad));
    if (bad) { input.focus(); return; }
    // Erfolg → Kontozustand wechselt, das Sheet schließt sich; der Toast erscheint danach auf der Seite
    void busy(create, async () => {
      const code = await acct.register(v);
      toast(t('account.registered'), { kind: 'success', durationMs: 6000 });
      if (code) showRecoveryCode(code, false, o.onSignedIn);
      else {
        toast(t('account.recovery.missing'), { kind: 'error', durationMs: 8000 });
        o.onSignedIn?.();
      }
    });
  });
  login.addEventListener('click', () => {
    void busy(login, async () => {
      await acct.login();
      toast(t('account.loggedIn'), { kind: 'success' });
      o.onSignedIn?.();
    });
  });

  const controls = h('div', { class: 'prof-signin' }, form, h('p', { class: 'prof-or' }, h('span', null, t('account.or'))), login,
    recoverForm(busy, recover, o.onSignedIn));
  void acct.support().then((info) => {
    if (!info.webauthn && controls.isConnected) controls.replaceWith(h('p', { class: 'prof-sheet-text' }, t('account.unsupported')));
  }).catch(() => { /* Button-Aktionen melden Fehler selbst */ });
  return [
    o.reason ? h('p', { class: 'prof-sheet-text acct-reason' }, t(`account.reason.${o.reason}`)) : null, // v13
    // v13: In der App heißt der Passkey Face ID bzw. Touch ID
    h('p', { class: 'prof-sheet-text' }, t(isNative() ? 'account.introApp' : 'account.intro')),
    controls,
  ];
}

/** Sheet-Inhalt angemeldet: Name, Sync, Passkeys, Abmelden, Konto löschen (bisherige Logik, neu dargestellt). */
function signedInContent(ctx: SheetCtx, username: string): { nodes: Child[]; onUser(name: string): void } {
  let name = username;
  let editingName = false;
  let editingId: string | null = null;
  let confirmId: string | null = null;
  let passkeys: PasskeyInfo[] | null = null;
  let recovery: RecoveryStatus | null = null;
  const onError = (m: string): void => ctx.say(m, 'bad');

  // Name
  const head = list([]);
  function drawHead(): void {
    if (editingName) {
      head.replaceChildren(h('div', { class: 'prof-pad' }, inlineEdit({
        initial: name, label: t('account.nameLabel'),
        validate: (v) => (v.length < NAME_MIN || v.length > NAME_MAX ? t('account.nameInvalid') : null),
        onSave: (v, btn) => {
          void runBusy(btn, async () => {
            await acct.renameUser(v);
            name = v;
            editingName = false;
            drawHead();
            // Fokus auf „Ändern“ – sonst fällt er mit dem entfernten Formular aus dem Sheet
            head.querySelector<HTMLElement>('button')?.focus();
            ctx.say(t('account.renamed'), 'good');
          }, onError);
        },
        onCancel: () => { editingName = false; drawHead(); head.querySelector<HTMLElement>('button')?.focus(); },
      })));
      return;
    }
    const change = button({ label: t('account.change'), kind: 'link', onClick: () => { editingName = true; drawHead(); } });
    change.setAttribute('aria-label', `${t('account.change')}: ${t('account.nameLabel')}`);
    head.replaceChildren(h('div', { class: 'prof-acct' },
      avatar(initial(name)),
      h('span', { class: 'prof-acct-text' }, h('span', { class: 'prof-acct-name' }, name), passkeySub()),
      change));
  }

  // Sync
  const syncText = h('p', { class: 'prof-sync-text', role: 'status' });
  const drawSync = (): void => {
    syncText.textContent = syncStatusEntries(getSyncStatus()).map((e) => t(e.key, e.params)).join(' · ');
  };
  ctx.addCleanup(onSyncStatus(drawSync));
  const syncBtn = button({ label: t('account.sync.syncNow'), icon: 'sync', full: true });
  syncBtn.addEventListener('click', () => {
    void runBusy(syncBtn, async () => {
      const res = await syncNow();
      if (res.phase === 'idle') ctx.say(t('account.sync.syncDone'), 'good');
      else ctx.say(t(syncStatusEntries(res)[0]?.key ?? 'account.sync.failed'), 'bad');
    }, onError);
  });

  // Passkeys
  const pkList = h('div', { class: 'list', role: 'list', 'aria-label': t('account.passkeys') });
  const reload = async (): Promise<void> => {
    const [pk, rs] = await Promise.allSettled([acct.listPasskeys(), acct.recoveryStatus()]);
    if (pk.status === 'fulfilled') passkeys = pk.value;
    else { onError(t(`account.err.${acct.errorCode(pk.reason)}`)); passkeys = passkeys ?? []; }
    // Status unbekannt (z. B. Migration fehlt): wie „kein Code“ behandeln, Erstellen meldet dann den Fehler
    recovery = rs.status === 'fulfilled' ? rs.value : recovery ?? { exists: false, createdAt: null };
    drawPasskeys();
    drawRecovery(false);
  };
  const focusPk = (id: string): void => { pkList.querySelector<HTMLElement>(`[data-pk="${CSS.escape(id)}"] button:not(:disabled)`)?.focus(); };

  function passkeyItem(p: PasskeyInfo, last: boolean): HTMLElement {
    const label = p.name ?? t('account.passkeyFallback', { date: acctDate(p.createdAt) });
    const item = (...kids: Child[]): HTMLElement => h('div', { class: 'prof-pk', role: 'listitem', 'data-pk': p.id }, ...kids);
    if (editingId === p.id) {
      return item(h('div', { class: 'prof-pk-wide' }, inlineEdit({
        initial: p.name ?? '', label: t('account.renameAria'),
        validate: (v) => (v.length < 1 || v.length > NAME_MAX ? t('account.nameInvalid') : null),
        onSave: (v, btn) => {
          void runBusy(btn, async () => { await acct.renamePasskey(p.id, v); editingId = null; await reload(); focusPk(p.id); }, onError);
        },
        onCancel: () => { editingId = null; drawPasskeys(); focusPk(p.id); },
      })));
    }
    if (confirmId === p.id) {
      return item(h('div', { class: 'prof-pk-wide' }, confirmStrip(t('account.deletePasskeyConfirm'), t('account.delete'),
        (btn) => {
          void runBusy(btn, async () => {
            await acct.deletePasskey(p.id);
            confirmId = null;
            ctx.say(t('account.passkeyDeleted'), 'good');
            await reload();
            pkList.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
          }, onError);
        },
        () => { confirmId = null; drawPasskeys(); focusPk(p.id); })));
    }
    const rename = button({ label: t('account.rename'), kind: 'link', onClick: () => { editingId = p.id; confirmId = null; drawPasskeys(); } });
    rename.setAttribute('aria-label', `${t('account.renameAria')}: ${label}`);
    const del = button({
      label: t('account.delete'), kind: 'link', tone: 'danger',
      onClick: () => { confirmId = p.id; editingId = null; drawPasskeys(); },
    });
    del.setAttribute('aria-label', `${t('account.deleteAria')}: ${label}`);
    if (last) { del.disabled = true; del.title = t('account.lastPasskeyHint'); }
    const meta = [t('account.created', { date: acctDate(p.createdAt) }),
      p.lastUsedAt ? t('account.lastUsed', { date: acctDate(p.lastUsedAt) }) : null].filter(Boolean).join(' · ');
    return item(
      h('span', { class: 'prof-pk-icon' }, icon('key', 22)),
      h('div', { class: 'prof-pk-text' },
        h('p', { class: 'prof-pk-name' }, h('span', null, label), p.backedUp ? h('span', { class: 'prof-badge' }, t('account.synced')) : null),
        h('p', { class: 'prof-pk-sub' }, meta),
        last ? h('p', { class: 'prof-pk-sub' }, t('account.lastPasskeyHint')) : null),
      h('div', { class: 'prof-pk-actions' }, rename, del));
  }

  function drawPasskeys(): void {
    if (!passkeys) {
      pkList.replaceChildren(h('p', { class: 'prof-pad prof-sheet-text', role: 'listitem' }, t('account.loading')));
      return;
    }
    const pks = passkeys;
    pkList.replaceChildren(...pks.map((p) => passkeyItem(p, pks.length <= 1)));
  }

  const add = button({ label: t('account.addPasskey'), icon: 'key', full: true });
  add.addEventListener('click', () => {
    void runBusy(add, async () => { await acct.addPasskey(); ctx.say(t('account.passkeyAdded'), 'good'); await reload(); }, onError);
  });

  // Wiederherstellungscode: Status, Erstellen bzw. Erneuern (Erneuern macht den alten Code ungültig → Bestätigung)
  const recBox = h('div', { class: 'prof-recovery' });
  function drawRecovery(confirming: boolean): void {
    const status = recovery === null ? t('account.loading')
      : recovery.exists && recovery.createdAt ? t('account.recovery.statusSet', { date: acctDate(recovery.createdAt) })
        : t('account.recovery.statusNone');
    const create = (btn: HTMLButtonElement): void => {
      void runBusy(btn, async () => { showRecoveryCode(await acct.createRecoveryCode()); await reload(); }, onError);
    };
    let action: HTMLElement;
    if (confirming) {
      action = confirmStrip(t('account.recovery.renewConfirm'), t('account.recovery.renew'), create,
        () => { drawRecovery(false); recBox.querySelector<HTMLElement>('button')?.focus(); });
    } else {
      const btn = button({ label: t(recovery?.exists ? 'account.recovery.renew' : 'account.recovery.create'), icon: 'key', full: true });
      btn.disabled = recovery === null;
      btn.addEventListener('click', () => { if (recovery?.exists) drawRecovery(true); else create(btn); });
      action = btn;
    }
    recBox.replaceChildren(
      h('p', { class: recovery && !recovery.exists ? 'prof-sheet-text prof-warn' : 'prof-sheet-text' }, status),
      h('p', { class: 'prof-sheet-text' }, t('account.recovery.hint')),
      action);
  }

  // Abmelden (optional mit Entfernen der lokalen Daten, A5) / Konto löschen
  // (Erfolg → Kontozustand wechselt, das Sheet schließt sich)
  const footer = h('div', { class: 'prof-sheet-actions' });
  const signOut = async (forget: boolean): Promise<void> => {
    if (!forget) { await acct.logout(); toast(t('account.loggedOut'), { kind: 'info' }); return; }
    // Bleibt nach dem Sync etwas offen: zweite, deutliche Nachfrage (Dialog liegt im Top-Layer über dem Sheet)
    const done = await logoutAndForgetDevice({
      confirmLoss: (n) => confirmDialog(t('account.forgetLossText', { n }), {
        title: t('account.forgetLossTitle'), confirmLabel: t('account.forgetLossConfirm'), danger: true,
      }),
    });
    if (done) toast(t('account.loggedOutForgot'), { kind: 'info' });
  };
  function drawFooter(mode: 'idle' | 'logout' | 'delete'): void {
    if (mode === 'delete') {
      footer.replaceChildren(confirmStrip(t('account.deleteAccountConfirm'), t('account.deleteAccount'),
        (btn) => { void runBusy(btn, async () => { await acct.deleteAccount(); toast(t('account.accountDeleted'), { kind: 'info' }); }, onError); },
        () => { drawFooter('idle'); footer.querySelector<HTMLElement>('.danger')?.focus(); }));
      return;
    }
    if (mode === 'logout') {
      footer.replaceChildren(logoutStrip(
        (forget, btn) => { void runBusy(btn, () => signOut(forget), onError); },
        () => { drawFooter('idle'); footer.querySelector<HTMLElement>('button')?.focus(); }));
      return;
    }
    const out = button({ label: t('account.logout'), full: true, onClick: () => drawFooter('logout') });
    const del = button({ label: t('account.deleteAccount'), kind: 'quiet', icon: 'trash', full: true, tone: 'danger', onClick: () => drawFooter('delete') });
    footer.replaceChildren(out, del);
  }

  drawHead();
  drawSync();
  drawPasskeys();
  drawRecovery(false);
  drawFooter('idle');
  void reload();

  return {
    nodes: [
      head,
      subhead(t('account.syncTitle')), h('div', { class: 'list' }, h('div', { class: 'prof-sync-line' }, h('span', { class: 'prof-pk-icon' }, icon('sync', 22)), syncText)), syncBtn,
      subhead(t('account.passkeys')), pkList, h('p', { class: 'prof-sheet-text' }, t('account.addPasskeyHint')), add,
      subhead(t('account.recovery.title')), recBox,
      footer,
    ],
    onUser: (next) => {
      if (next === name && !editingName) return;
      name = next;
      editingName = false;
      drawHead();
    },
  };
}

/**
 * Modales Konto-Sheet über der aktuellen Seite; schließt sich, sobald sich der Anmeldezustand ändert (an-/abgemeldet,
 * gelöscht). Die Optionen gelten nur abgemeldet.
 */
export function openAccountSheet(o: AccountSheetOptions = {}): void {
  const st = acct.getAccountState();
  if (st.status !== 'signed-in' && st.status !== 'signed-out') return;
  const mode = st.status;
  const cleanups: Array<() => void> = [];
  const msg = h('p', { class: 'prof-msg', role: 'status', hidden: true });
  const ctx: SheetCtx = {
    say: (text, tone) => {
      msg.textContent = text;
      msg.className = `prof-msg is-${tone}`;
      msg.hidden = false;
    },
    addCleanup: (fn) => { cleanups.push(fn); },
  };
  let onUser: ((name: string) => void) | null = null;
  let nodes: Child[];
  if (st.status === 'signed-in') {
    const c = signedInContent(ctx, st.user.username);
    nodes = c.nodes;
    onUser = c.onUser;
  } else {
    nodes = signedOutContent(ctx, o);
  }
  let sheet: SheetHandle | null = null;
  ctx.addCleanup(acct.onAccountChange((s) => {
    if (s.status !== mode) { sheet?.close(); return; }
    if (s.status === 'signed-in') onUser?.(s.user.username);
  }));
  sheet = openSheet({
    title: t('account.title'),
    children: [msg, ...nodes],
    onClose: () => { for (const fn of cleanups.splice(0)) fn(); },
  });
}
