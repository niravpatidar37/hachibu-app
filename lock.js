// The passcode: choosing one, opening the ledger with it, and getting back in without it.
'use strict';

// A phone's own password manager may fill this in, guarded by Face ID or a fingerprint. A PC is often
// shared, so its browser must not offer to remember it: there it is a plain field that shows dots.
const touch = matchMedia('(pointer: coarse)').matches;
function secret(label, auto) {
  const input = h('input', { maxlength: 200, autocapitalize: 'off', spellcheck: 'false', ...(touch ? { type: 'password', autocomplete: auto } : { type: 'text', class: 'dots', autocomplete: 'off' }) });
  const el = field(label, input);
  el.input = input;
  return el;
}
// Tells a phone's password manager whose passcode this is.
const owner = () => touch && h('input', { type: 'text', autocomplete: 'username', value: 'Hachibu', hidden: true, 'aria-hidden': 'true', tabindex: -1 });
const alertLine = () => h('p', { class: 'oops', role: 'alert' });
// Working out a key takes a moment on purpose, so the button says what is going on.
async function busy(button, words, job) {
  const was = button.textContent;
  button.disabled = true; button.textContent = words;
  try { return await job(); } finally { button.disabled = false; button.textContent = was; }
}
const gate = (title, text, ...kids) => h('section', { class: 'part gate' }, h('h1', null, title), text && h('p', { class: 'sub' }, text), kids);

// ---------- choosing one ----------
const WEAK = { short: 'Use at least 6 characters.', easy: 'That is one of the first anyone would try. Pick another one.' };
function newPasscode(label) {
  const one = secret(label, 'new-password'), two = secret('The same again', 'new-password');
  const hint = h('p', { class: 'sub small', 'aria-live': 'polite' });
  const show = () => {
    const p = one.input.value;
    hint.textContent = !p ? 'At least 6 characters. Numbers are quick to type, a few words are much harder to guess.'
      : WEAK[Vault.weak(p)] || (Vault.strong(p) ? 'Strong. Copies you save elsewhere will open with it too.' : 'Fine against someone who picks up this device. A few words would also stop someone who copies the file and lets a computer guess.');
  };
  one.input.addEventListener('input', show); show();
  const el = h('div', { class: 'stack' }, one, hint, two);
  el.read = (oops) => {
    const p = one.input.value, weak = Vault.weak(p), same = p === two.input.value;
    one.input.classList.toggle('bad', !!weak); two.input.classList.toggle('bad', !weak && !same);
    oops.textContent = weak ? WEAK[weak] : same ? '' : 'The two are not the same.';
    if (weak || !same) { (weak ? one : two).input.focus(); return null; }
    return p;
  };
  return el;
}
const notSaved = () => (App.store.mode === 'disk' ? 'Hachibu is closed, so this could not be saved. Open it from the desktop icon, then try again.' : 'This could not be saved, because the device is out of space.');

App.pages.choose = () => {
  const pick = newPasscode('Passcode'), oops = alertLine(), go_ = h('button', { class: 'go' }, 'Lock my ledger');
  const submit = async () => {
    const p = pick.read(oops);
    if (!p) return;
    const code = await busy(go_, 'Locking…', () => App.store.protect(p));
    if (!code) { oops.textContent = notSaved(); return; }
    App.code = code; App.newer = App.choosing = false;
    draw();
  };
  return gate('Choose a passcode', 'It scrambles your whole ledger, so nobody else who uses this device can read it.',
    form(submit, owner(), pick, App.store.mode === 'disk' && h('p', { class: 'sub small' }, 'The daily copies made before now are removed, because anyone could read them.'), oops,
      h('div', { class: 'line' }, go_, App.choosing && h('button', { type: 'button', class: 'quiet', onclick: () => { App.choosing = false; draw(); } }, 'Not now'))));
};

// ---------- the recovery code ----------
// Shown until its owner says it is saved. If the page closes before that, the next unlock makes a new one.
async function newCode(passcode) {
  App.code = (await App.store.rekey(passcode, 'passcode', { code: true }))?.code;
  App.newer = true;
  return !!App.code;
}
App.pages.code = () => {
  if (!App.code) return gate('Making your recovery code…');
  const kept = h('input', { type: 'checkbox', onchange: () => { go_.disabled = !kept.checked; } });
  const go_ = h('button', { type: 'button', class: 'go', disabled: true, onclick: () => busy(go_, 'Opening…', async () => { await App.store.tune({ kept: true }); App.code = null; draw(); window.scrollTo(0, 0); }) }, 'Open my ledger');
  const copied = h('button', { type: 'button', class: 'alt', onclick: () => navigator.clipboard.writeText(App.code).then(() => { copied.textContent = 'Copied'; }, () => { copied.textContent = 'Write it down by hand'; }) }, 'Copy it');
  return gate('Save your recovery code', 'If you forget the passcode, this is the only other way in. Nobody can reset it for you, and it is shown only now.',
    h('p', { class: 'code' }, App.code.match(/.{9}(?=-|$)/g).map((x) => h('span', null, x))), copied,
    h('p', { class: 'sub small' }, App.newer && 'This is a new code. The one before it no longer opens this ledger. ', 'A password manager is a good place for it, or paper.'),
    h('label', { class: 'tick' }, kept, 'I saved it somewhere other than this device'), go_);
};

// ---------- the closed ledger ----------
const TRIES = 'hachibu.tries';
const tries = () => JSON.parse(localStorage.getItem(TRIES) || 'null') || { wrong: 0, until: 0 };
App.pages.locked = () => {
  const box = secret('Passcode', 'current-password'), oops = alertLine(), go_ = h('button', { class: 'go' }, 'Open');
  if (App.store.lock.digits) box.input.inputMode = 'numeric';
  const rest = () => {
    const s = Math.min(3600, Math.ceil((tries().until - Date.now()) / 1000));
    go_.disabled = s > 0;
    go_.textContent = s > 0 ? `Wait ${s < 90 ? count(s, 'second') : count(Math.ceil(s / 60), 'minute')}` : 'Open';
    if (s > 0) setTimeout(() => { if (go_.isConnected) rest(); }, 1000);
  };
  const submit = async () => {
    const p = box.input.value;
    if (!p || go_.disabled) return;
    let right;
    try { right = await busy(go_, 'Opening…', () => App.store.unlock(p, 'passcode')); }
    catch { oops.textContent = 'The passcode is right, but this ledger is damaged. Erase it under “Forgot it?” and restore a copy.'; return; }
    if (right) {
      localStorage.removeItem(TRIES);
      if (!App.store.lock.kept && !App.code) { await newCode(p); draw(); }
      return;
    }
    const wrong = tries().wrong + 1, wait = Vault.waitAfter(wrong);
    localStorage.setItem(TRIES, JSON.stringify({ wrong, until: Date.now() + wait * 1000 }));
    oops.textContent = wait ? 'That is not the passcode either. The wait gets longer each time.' : 'That is not the passcode.';
    box.input.value = ''; box.input.focus();
    rest();
  };
  rest();
  return h('section', { class: 'part gate cover' }, stamp('八分', true), h('h1', null, 'Your ledger is locked'),
    form(submit, owner(), box, oops,
      h('div', { class: 'line' }, go_, h('button', { type: 'button', class: 'quiet', onclick: forgotCard }, 'Forgot it?'))));
};

function forgotCard() {
  const code = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 60 });
  const pick = newPasscode('New passcode'), oops = alertLine(), go_ = h('button', { class: 'go' }, 'Set the new passcode');
  openCard('Get back in', [form(async () => {
    const p = code.value.trim() ? pick.read(oops) : null;
    if (!code.value.trim()) { oops.textContent = 'Type your recovery code first.'; code.focus(); }
    if (!p) return;
    const done = await busy(go_, 'Opening…', async () => {
      if (!await App.store.unlock(code.value, 'recovery').catch(() => false)) return 'wrong';
      if (!App.store.lock.kept) await App.store.tune({ kept: true }); // they have it, clearly
      return await App.store.rekey(code.value, 'recovery', { passcode: p }) ? 'ok' : 'unsaved';
    });
    if (done === 'wrong') { oops.textContent = 'That is not the recovery code for this ledger.'; code.focus(); return; }
    localStorage.removeItem(TRIES);
    closeCard(); draw();
    toast(done === 'ok' ? 'New passcode set.' : notSaved());
  }, field('Recovery code', code, 'Six groups of four, the way you saved it. Capitals don’t matter.'), pick, oops, go_),
  h('h2', { style: 'margin-top:28px' }, 'No recovery code either?'),
  h('p', null, 'Then nobody can open this ledger, not even whoever made the app. You can erase it and start again, or restore a copy you saved.'),
  h('button', { type: 'button', class: 'alt', onclick: eraseCard }, 'Erase it')]);
}
function eraseCard() {
  const oops = alertLine();
  openCard('Erase this ledger?', [h('p', null, 'Every line in it is gone for good.'), oops,
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'go', onclick: async () => {
      if (!await App.store.erase()) { oops.textContent = notSaved(); return; }
      localStorage.removeItem(TRIES); App.page = 'today'; App.code = null; closeCard(); draw();
    } }, 'Erase it'), h('button', { type: 'button', class: 'alt', onclick: closeCard }, 'Keep it'))]);
}

// ---------- in Settings ----------
function lockPart() {
  const head = h('h2', { style: 'margin-top:28px' }, 'Passcode');
  if (!App.store.lock) return [head, h('p', { class: 'sub small' }, 'There is none, so anyone who uses this device can read your ledger.'),
    h('button', { type: 'button', class: 'go', onclick: () => { closeCard(); App.choosing = true; draw(); window.scrollTo(0, 0); } }, 'Choose a passcode')];
  return [head, h('p', { class: 'sub small' }, 'Closing Hachibu always locks it. If you only switch to something else, lock it:'),
    choices([[0, 'Right away'], [2, 'After 2 minutes'], [15, 'After 15 minutes']], App.state().settings.lockAfter, (v) => change((L) => { L.settings.lockAfter = v; }), 'When to lock'),
    h('div', { class: 'line' }, h('button', { type: 'button', class: 'alt', onclick: () => App.store.shut() }, 'Lock now'),
      h('button', { type: 'button', class: 'alt', onclick: changeCard }, 'Change it'),
      h('button', { type: 'button', class: 'alt', onclick: () => proveCard('New recovery code', 'The old code stops opening this ledger. Copies you saved before still open with the old one.', 'Make a new code', newCode) }, 'New recovery code'),
      h('button', { type: 'button', class: 'quiet', onclick: () => proveCard('Remove the passcode?', 'Anyone who uses this device will be able to read your ledger.', 'Remove it', async () => { change((L) => { L.settings.open = true; }); return App.store.unprotect(); }) }, 'Remove it'))];
}
// Someone who finds the ledger open must not be able to change its lock, so the passcode is asked again.
function proveCard(title, text, label, job) {
  const box = secret('Your passcode', 'current-password'), oops = alertLine(), go_ = h('button', { class: 'go' }, label);
  if (App.store.lock.digits) box.input.inputMode = 'numeric';
  openCard(title, [h('p', null, text), form(async () => {
    const done = await busy(go_, 'One moment…', async () => (await App.store.unlock(box.input.value, 'passcode') ? job(box.input.value) : 'wrong'));
    if (done === true) { closeCard(); draw(); window.scrollTo(0, 0); return; }
    oops.textContent = done === 'wrong' ? 'That is not the passcode.' : notSaved();
    box.input.select();
  }, box, oops, go_)]);
}
function changeCard() {
  const box = secret('Passcode now', 'current-password'), pick = newPasscode('New passcode'), oops = alertLine(), go_ = h('button', { class: 'go' }, 'Change it');
  if (App.store.lock.digits) box.input.inputMode = 'numeric';
  openCard('Change your passcode', [form(async () => {
    const p = pick.read(oops);
    if (!p) return;
    const done = await busy(go_, 'One moment…', async () => (await App.store.unlock(box.input.value, 'passcode') ? !!await App.store.rekey(box.input.value, 'passcode', { passcode: p }) : 'wrong'));
    if (done === true) { closeCard(); toast('Passcode changed. Your recovery code is still the same.'); return; }
    oops.textContent = done === 'wrong' ? 'The passcode now is not right.' : notSaved();
  }, box, pick, oops, go_)]);
}
