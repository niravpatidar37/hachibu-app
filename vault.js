// The lock. A passcode opens a random key, and that key opens the ledger, so changing the passcode
// never touches the ledger itself. Only standard parts that browsers ship: PBKDF2-SHA-256 to make
// guessing slow, AES-256-GCM to scramble the ledger and to notice if anyone changed it.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Vault = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const ROUNDS = 600000, MOST = 10000000; // OWASP's figure for PBKDF2-SHA-256, and the most a file may ask for
  const enc = new TextEncoder(), dec = new TextDecoder();
  const subtle = globalThis.crypto.subtle;
  const random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
  const unpack = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  function pack(buffer) {
    const bytes = new Uint8Array(buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  }
  // The label ties each scrambled piece to its job, so one can't be passed off as another.
  const gcm = (iv, label) => ({ name: 'AES-GCM', iv, additionalData: enc.encode('hachibu ' + label) });

  // ---------- the recovery code: 120 random bits, without letters that look like digits ----------
  const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const newCode = () => [...random(24)].map((b) => LETTERS[b % 32]).join('').match(/.{4}/g).join('-');
  const tidy = (secret, by) => (by === 'recovery' ? secret.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1') : secret.normalize('NFKC'));

  // ---------- the key, wrapped once for the passcode and once for the recovery code ----------
  async function wrapper(secret, by, salt, rounds) {
    const base = await subtle.importKey('raw', enc.encode(tidy(secret, by)), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  }
  async function wrap(key, secret, by, rounds) {
    const salt = random(16), iv = random(12);
    const wrapped = await subtle.wrapKey('raw', key, await wrapper(secret, by, salt, rounds), gcm(iv, by));
    return { by, rounds, salt: pack(salt), iv: pack(iv), key: pack(wrapped) };
  }
  async function unwrap(lock, secret, by, extractable) {
    const w = lock.keys.find((k) => k.by === by);
    if (!w || !secret || !(w.rounds > 0 && w.rounds <= MOST)) return null;
    try { return await subtle.unwrapKey('raw', unpack(w.key), await wrapper(secret, by, unpack(w.salt), w.rounds), gcm(unpack(w.iv), by), 'AES-GCM', extractable, ['encrypt', 'decrypt']); }
    catch { return null; } // the wrong secret, or a damaged key
  }

  const onlyDigits = (passcode) => /^\d+$/.test(passcode);
  // `digits` decides which keyboard the phone shows, `strong` whether copies may open with the passcode.
  const about = (passcode) => ({ digits: onlyDigits(passcode), strong: strong(passcode) });
  async function create(passcode, rounds = ROUNDS) {
    const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const code = newCode();
    return { code, lock: { ...about(passcode), kept: false, keys: [await wrap(key, passcode, 'passcode', rounds), await wrap(key, code, 'recovery', rounds)] } };
  }
  const unlock = (lock, secret, by) => unwrap(lock, secret, by, false);
  // wish: { passcode: 'the new one' } or { code: true } for a fresh recovery code. Null when the secret is wrong.
  async function change(lock, secret, by, wish) {
    const key = await unwrap(lock, secret, by, true);
    if (!key) return null;
    const what = wish.code ? 'recovery' : 'passcode', code = wish.code ? newCode() : undefined;
    const rounds = Math.max(...lock.keys.map((k) => k.rounds));
    const fresh = await wrap(key, code || wish.passcode, what, rounds);
    return { code, lock: { ...lock, ...(wish.code ? { kept: false } : about(wish.passcode)), keys: lock.keys.map((k) => (k.by === what ? fresh : k)) } };
  }

  // ---------- the ledger ----------
  // `v` and an empty `entries` keep it recognisable as a Hachibu file; everything real is in the box.
  async function seal(text, key, lock) {
    const iv = random(12);
    return { v: 1, entries: [], lock, iv: pack(iv), box: pack(await subtle.encrypt(gcm(iv, 'ledger'), key, enc.encode(text))) };
  }
  const open = async (doc, key) => dec.decode(await subtle.decrypt(gcm(unpack(doc.iv), 'ledger'), key, unpack(doc.box)));

  // A copy leaves the device, where anyone may try passcodes on it for years. So a short one can't open
  // it; the recovery code always can.
  const forCopy = (doc) => ({ ...doc, lock: { ...doc.lock, keys: doc.lock.keys.filter((k) => k.by === 'recovery' || doc.lock.strong) } });
  async function openWith(doc, secret) {
    for (const { by } of doc.lock.keys) {
      const key = await unlock(doc.lock, secret, by);
      if (key) return open(doc, key);
    }
    return null;
  }

  // ---------- passcodes ----------
  const COMMON = ['password', 'passcode', 'passwort', 'qwerty', 'qwertyuiop', 'hachibu', 'iloveyou', 'letmein', 'welcome', '112233', '159753', '147258'];
  function weak(passcode) {
    const p = passcode.toLowerCase(), steps = new Set([...p].slice(1).map((c, i) => c.charCodeAt(0) - p.charCodeAt(i)));
    if (p.length < 6) return 'short';
    if (steps.size === 1 && Math.abs([...steps][0]) <= 1) return 'easy'; // 111111, 123456, fedcba
    return /^(.{1,3})\1+$/.test(p) || COMMON.includes(p) || COMMON.includes(p.replace(/[^a-z]/g, '')) ? 'easy' : null; // 121212, abcabc, password12
  }
  // Digits alone, or a short word, fall to a fast computer.
  const strong = (passcode) => passcode.length >= 10 && !onlyDigits(passcode) && new Set(passcode).size >= 5;
  const waitAfter = (wrong) => (wrong < 5 ? 0 : Math.min(3600, 30 * 2 ** (wrong - 5))); // seconds

  return { ROUNDS, create, unlock, change, seal, open, forCopy, openWith, weak, strong, waitAfter };
});
