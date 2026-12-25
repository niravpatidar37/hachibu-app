// Saving. With Hachibu.exe running, the ledger is a file on this PC. Without it (the page opened
// straight from a folder or a web host) the browser keeps the ledger instead.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Store = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const HOME = 'hachibu.ledger';
  const STRANDED = 'hachibu.stranded';
  const URL = '/api/ledger';

  function createStore({ Core, fetch, local, onChange, onStatus, wait }) {
    const store = { state: null, mode: 'disk', mutate, load, refresh, flush };
    let tag = null;        // the version this window is based on: a tag from the disk, or the text the browser holds
    let pending = [];      // changes made here that the disk has not confirmed yet
    let running = null;

    const fill = (doc) => {
      const blank = Core.newLedger();
      return { ...blank, ...doc, settings: { ...blank.settings, ...doc.settings }, invest: { ...blank.invest, ...doc.invest }, craft: { ...blank.craft, ...doc.craft }, goal: { ...blank.goal, ...doc.goal }, home: { ...blank.home, ...doc.home } };
    };

    async function read(headers) {
      const r = await fetch(URL, { cache: 'no-store', headers });
      if (r.status === 304 || (r.status === 204 && store.state && !tag)) return false;
      if (r.status !== 200 && r.status !== 204) throw new Error('no ledger service');
      const doc = r.status === 200 ? await r.json() : Core.newLedger();
      tag = r.status === 200 ? r.headers.get('ETag') : null;
      store.state = fill(doc);
      return true;
    }

    async function load() {
      try {
        await read();
      } catch {
        store.mode = 'browser';
        reread();
      }
      onStatus(store.mode === 'disk' ? 'saved' : 'browser');
      const left = store.mode === 'disk' && JSON.parse(local.getItem(STRANDED) || 'null');
      if (left) await mutate((L) => rescue(L, left));
    }

    function reread() {
      tag = local.getItem(HOME);
      store.state = fill(JSON.parse(tag || 'null') || Core.newLedger());
    }
    // Another window saved first: its version is loaded by now, so make our changes again on top.
    function replay() {
      for (const change of pending) { try { change(store.state); } catch { /* the line it changed was removed in the other window */ } }
      onChange();
    }

    // Changes that never reached the disk before the window closed. If nothing else was saved since,
    // take that copy whole; otherwise add its new lines to what is there now.
    function rescue(L, left) {
      if (left.tag === tag) { Object.assign(L, left.doc); return; }
      for (const list of ['entries', 'savings', 'wants']) {
        const have = new Set(L[list].map((x) => x.id));
        L[list].push(...left.doc[list].filter((x) => !have.has(x.id)));
      }
    }

    function mutate(change) {
      change(store.state);
      pending.push(change);
      onChange();
      return flush();
    }

    function flush() {
      running = running || push().finally(() => { running = null; });
      return running;
    }

    async function push() {
      while (pending.length) {
        const count = pending.length;
        if (store.mode === 'browser') {
          if (local.getItem(HOME) !== tag) { reread(); replay(); }
          const text = JSON.stringify(store.state);
          try { local.setItem(HOME, text); } catch { onStatus('full'); return; }
          tag = text; pending.splice(0, count);
          continue;
        }
        const body = JSON.stringify(store.state, null, 1);
        let r = null;
        try {
          r = await fetch(URL, { method: 'PUT', body, headers: { 'Content-Type': 'application/json', ...(tag ? { 'If-Match': tag } : { 'If-None-Match': '*' }) } });
          if (r.status === 412) {
            await read();
            replay();
            continue;
          }
        } catch { r = null; }
        if (!r || !r.ok) {
          local.setItem(STRANDED, JSON.stringify({ tag, doc: store.state }));
          onStatus('unsaved');
          wait(flush);
          return;
        }
        tag = r.headers.get('ETag');
        pending.splice(0, count);
        local.removeItem(STRANDED);
      }
      onStatus(store.mode === 'disk' ? 'saved' : 'browser');
    }

    // Called when the window comes back into view, in case another window wrote something.
    async function refresh() {
      if (pending.length) return;
      if (store.mode === 'browser') { if (local.getItem(HOME) !== tag) { reread(); onChange(); } return; }
      try { if (await read(tag ? { 'If-None-Match': tag } : {})) onChange(); } catch { /* the next save will notice */ }
    }

    return store;
  }

  return { createStore };
});
