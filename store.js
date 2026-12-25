// Saving. With Hachibu.exe running, the ledger is a file on this PC. Without it (the page opened
// straight from a folder or a web host) the browser keeps the ledger instead. Once there is a
// passcode, everything is scrambled before it is written, wherever it goes.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Store = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const HOME = 'hachibu.ledger';
  const STRANDED = 'hachibu.stranded';
  const URL = '/api/ledger';

  function createStore({ Core, Vault, fetch, local, onChange, onStatus, wait }) {
    // `state` is the open ledger, or null while it is shut. `lock` is null when there is no passcode.
    const store = { state: null, mode: 'disk', get lock() { return (saved && saved.lock) || null; }, load, mutate, flush, refresh, unlock, shut, protect, rekey, tune, unprotect, erase, copy };
    let saved = null;      // the last saved version, still scrambled if there is a passcode
    let tag = null;        // which version that is: a tag from the disk, or the text the browser holds
    let key = null;        // opens it; only ever held in this page, and dropped when the ledger is shut
    let pending = [];      // changes made here that are not saved yet
    let waiting = false;   // a new try is already planned

    // Reading, saving and locking take turns, so none of them can overwrite another's work.
    let line = Promise.resolve();
    const inLine = (job) => { const done = line.then(job); line = done.catch(() => {}); return done; };

    const fill = (doc) => {
      const blank = Core.newLedger();
      return { ...blank, ...doc, settings: { ...blank.settings, ...doc.settings }, invest: { ...blank.invest, ...doc.invest }, craft: { ...blank.craft, ...doc.craft }, goal: { ...blank.goal, ...doc.goal }, home: { ...blank.home, ...doc.home }, car: { ...blank.car, ...doc.car }, credit: { ...blank.credit, ...doc.credit, reports: { ...blank.credit.reports, ...doc.credit?.reports } } };
    };
    const unscramble = (doc) => (!doc.box ? doc : key && Vault.open(doc, key).then(JSON.parse, () => null));

    // ---------- reading ----------
    // Puts a saved version on the screen, and makes the changes that are still waiting again on top.
    // Without the right key the ledger is shut, and those changes wait until it is opened.
    async function take(doc) {
      const plain = await unscramble(doc);
      saved = doc;
      if (!plain || !doc.box) key = null;
      store.state = plain ? fill(plain) : null;
      if (plain) for (const change of pending) { try { change(store.state); } catch { /* the line it changed was removed in the other window */ } }
    }
    async function read(headers) {
      const r = await fetch(URL, { cache: 'no-store', headers });
      if (r.status === 304 || (r.status === 204 && store.state && !tag)) return false;
      if (r.status !== 200 && r.status !== 204) throw new Error('no ledger service');
      const doc = r.status === 200 ? await r.json() : Core.newLedger();
      tag = r.status === 200 ? r.headers.get('ETag') : null;
      await take(doc);
      return true;
    }
    async function reread() {
      tag = local.getItem(HOME);
      await take(JSON.parse(tag || 'null') || Core.newLedger());
    }
    function load() {
      return inLine(async () => {
        try { await read(); } catch { store.mode = 'browser'; await reread(); }
        onStatus(store.mode === 'disk' ? 'saved' : 'browser');
        await pickUp();
      });
    }
    // Called when the window comes back into view, in case another window wrote something.
    function refresh() {
      return inLine(async () => {
        if (pending.length) return;
        if (store.mode === 'browser') { if (local.getItem(HOME) !== tag) { await reread(); onChange(); } return; }
        try { if (await read(tag ? { 'If-None-Match': tag } : {})) onChange(); } catch { /* the next save will notice */ }
      });
    }

    // Changes that never reached the disk before the window closed. If nothing else was saved since,
    // take that copy whole; otherwise add its new lines to what is there now.
    async function pickUp() {
      const left = store.mode === 'disk' && store.state && !pending.length && JSON.parse(local.getItem(STRANDED) || 'null');
      const doc = left && await unscramble(left.doc);
      if (!doc) return;
      const change = (L) => {
        if (left.tag === tag) { Object.assign(L, doc); return; }
        for (const list of ['entries', 'savings', 'wants']) {
          const have = new Set(L[list].map((x) => x.id));
          L[list].push(...doc[list].filter((x) => !have.has(x.id)));
        }
      };
      change(store.state);
      pending.push(change);
      await push();
    }

    // ---------- writing ----------
    function mutate(change) {
      if (store.state) change(store.state);
      pending.push(change);
      if (store.state) onChange();
      return flush();
    }
    function flush() { return inLine(() => push()); }

    // Writes what is waiting. `relock` is a change of lock to save along with it: { lock, key }, or both
    // null to take the passcode off. It only counts once it is saved: true if it was.
    async function push(relock) {
      const before = JSON.stringify(store.lock);
      let locked = false;
      while (store.state && (pending.length || relock)) {
        if (relock && JSON.stringify(store.lock) !== before) { relock = null; continue; } // changed in another window meanwhile, and that one counts
        const count = pending.length, to = relock || { lock: store.lock, key };
        const text = JSON.stringify(store.state), doc = to.lock ? await Vault.seal(text, to.key, to.lock) : JSON.parse(text);
        const body = store.mode === 'browser' ? JSON.stringify(doc) : JSON.stringify(doc, null, 1);

        if (store.mode === 'browser') {
          if (local.getItem(HOME) !== tag) { await reread(); onChange(); continue; } // another window saved first
          try { local.setItem(HOME, body); } catch {
            if (relock) { relock = null; continue; }
            onStatus('full');
            return false;
          }
          tag = body;
        } else {
          let r = null;
          try {
            r = await fetch(URL, { method: 'PUT', body, headers: { 'Content-Type': 'application/json', ...(tag ? { 'If-Match': tag } : { 'If-None-Match': '*' }) } });
            if (r.status === 412) { await read(); onChange(); continue; }
          } catch { r = null; }
          if (!r || !r.ok) {
            if (relock) { relock = null; continue; }
            try { local.setItem(STRANDED, JSON.stringify({ tag, doc })); } catch { /* no room: the change still waits in this window */ }
            onStatus('unsaved');
            if (!waiting) { waiting = true; wait(() => { waiting = false; return flush(); }); }
            return false;
          }
          tag = r.headers.get('ETag');
          local.removeItem(STRANDED);
        }
        saved = doc;
        if (relock) { key = relock.key; relock = null; locked = true; }
        pending.splice(0, count);
      }
      if (!pending.length) onStatus(store.mode === 'disk' ? 'saved' : 'browser');
      return locked;
    }

    // ---------- the passcode ----------
    // by: 'passcode' or 'recovery'. False when it is not the right one. On an open ledger it only checks.
    function unlock(secret, by) {
      return inLine(async () => {
        const found = store.lock && await Vault.unlock(store.lock, secret, by);
        if (!found) return false;
        if (store.state) return true;
        key = found;
        await take(saved);
        if (!store.state) throw new Error('The passcode is right, but the ledger is damaged.');
        await pickUp();
        await push();
        onChange();
        return true;
      });
    }
    function shut() {
      return inLine(async () => {
        if (!store.lock || !store.state) return;
        await push();
        key = null; store.state = null;
        onChange();
      });
    }
    // Gives the recovery code, or null when it could not be saved.
    function protect(passcode) {
      return inLine(async () => {
        const made = await Vault.create(passcode);
        return await push({ lock: made.lock, key: await Vault.unlock(made.lock, passcode, 'passcode') }) ? made.code : null;
      });
    }
    // wish: { passcode } or { code: true }. Gives { code } (only when a new one was asked for), or null.
    function rekey(secret, by, wish) {
      return inLine(async () => {
        const made = store.state && await Vault.change(store.lock, secret, by, wish);
        return made && await push({ lock: made.lock, key }) ? { code: made.code } : null;
      });
    }
    function tune(facts) { return inLine(() => push({ lock: { ...store.lock, ...facts }, key })); }
    function unprotect() { return inLine(() => push({ lock: null, key: null })); }
    // For when both the passcode and the recovery code are gone.
    function erase() {
      return inLine(async () => {
        pending = []; key = null; store.state = Core.newLedger();
        const done = await push({ lock: null, key: null });
        if (!done) store.state = null;
        onChange();
        return done;
      });
    }

    // The text of a copy to keep somewhere else, locked if the ledger is. What is saved already is ready
    // at once: a phone only opens its share sheet right after a tap.
    function copy() {
      const wrap = (doc) => JSON.stringify(doc.box ? Vault.forCopy(doc) : doc, null, 1);
      if (!pending.length) return Promise.resolve(wrap(saved.box ? saved : store.state));
      return inLine(async () => wrap(store.lock ? await Vault.seal(JSON.stringify(store.state), key, store.lock) : store.state));
    }

    return store;
  }

  return { createStore };
});
