// Keeps Hachibu working without a connection. build.js fills in the version and the file list.
// Each file comes with its fingerprint, so a half-updated web host can never mix two versions.
const VERSION = '58f8ffc93818';
const FILES = [["./","sha256-yp0m4c6tlscvPES4HePrt3fx5c1tNz7E8T5G3c8tuvM="],["apple-touch-icon.png","sha256-zqzScsRlS5l+/0fCYffpaRr3cDFb4MibabEUh+BpZqY="],["cards.js","sha256-e6S6t1jZY1xca6V+WBjHqUu4FeGsKvcCvR8ueKeaWzM="],["core.js","sha256-Zjt/fjFy3A7u9mSmDlremBtxaR4sPDrTVk8MhkPCXvE="],["craft.js","sha256-3Wf+NTBpZnr31HfejH1mrJ5qN9vocCV76VSDRB7h9rA="],["debts.js","sha256-oeAv0ThulvebhUrfDGOEEPbD49Sa2dVjV4cKJhaVy5M="],["fonts/OFL.txt","sha256-DEcCL0pjtiz1jN3CPt2DA5jT5bBiRyOuXvN66BLySCA="],["fonts/pen-400.woff2","sha256-xlbv87MJZpgXYb7qOPR/heP7QBgANrtdITYxQtQ7TPA="],["fonts/pen-600.woff2","sha256-YSVXDu5yZspAVvg20KjHm/1s2z2i3r0l5OtyZ5eREpM="],["fonts/print-400.woff2","sha256-oyZJ/X+g5mnEe7RPw35pTjJBJZFlxvv+JR4uVErsICM="],["fonts/print-500.woff2","sha256-9jl52RnH1U7O1Be3mSMVs48i22C/Zrz8iSvKihGMPNg="],["fonts/print-700.woff2","sha256-B+ugMwOScMc1CgnDQqjLrUo72Ysi3CJryXtB0GLDpFk="],["goals.js","sha256-nGVippWGR7XZ4oEX+L5gtFIjrQJKRhUCjxqVa14FUm8="],["icon-192.png","sha256-Fa3i1L3mp1EB9DmShfxqTFV5lKVjWpojgSp8PNeVHNk="],["icon-maskable.png","sha256-IfNCqDh/YIBHsPNW7ml85aqvDYRyE6UIYoyz7N2P3x4="],["icon.ico","sha256-dLWX26+WTb+67t5N1ET02mtE+mUmlAfyHZYj3n+oaU8="],["icon.png","sha256-+p4/cnkBdIE7mO2FTltr9AvYFFQEafrCWwhEi3ysAAg="],["index.html","sha256-yp0m4c6tlscvPES4HePrt3fx5c1tNz7E8T5G3c8tuvM="],["ledger.js","sha256-8BSXMcUTmiulZS+aOqFZHViCByWA7auJKB6WaYMIGd0="],["lock.js","sha256-WGdLjemBZmfBX+dUL43Gjd6Gl63pyS6EFqmyGGI7UCw="],["main.js","sha256-XyRdt8PG/yq5fQM6j8/TJLo9gzb0F1TxihQTg8MdPZE="],["manifest.webmanifest","sha256-mOIPMtFb4Q6q7xJDDwlQB8QB4KsP6CxWRi8UmuHqMjY="],["rules.js","sha256-j/u3NGslXBLVI0AJ+n886xtBtqYsLovC299G/XPJ1cE="],["setup.js","sha256-otrySeoVcqpErpOp/KLXs4yPFvuljTAfPid2/EYPGbs="],["store.js","sha256-j3JsIlhDRVYfPZfRLZcsZabnW3tjY70WF5aykq6csCE="],["style.css","sha256-8kmum36jA8NXJo+pPCYbDQfHV4KhToA20AgPbUly9GE="],["today.js","sha256-T8/Kb+srNZ7wDcI/9apxt/b75y31bXXXf3F+ZD7dwdc="],["ui.js","sha256-Spl/f5TM2YEj7eZZiG5O9r+EDKminHZuLAtuN9EjyCc="],["vault.js","sha256-TYd1MRoNKrFTIyyD5LEttXXoKJTqk3+5720Qa36P318="],["wants.js","sha256-mUspJi0fpgC6K+cfWWq3XhnLIqZmF0xFQ9euoEuXM9M="]];
const CACHE = 'hachibu-' + VERSION;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map(([file, integrity]) => new Request(file, { cache: 'reload', integrity })))));
});
self.addEventListener('activate', (e) => {
  const old = (name) => name.startsWith('hachibu-') && name !== CACHE;
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter(old).map((name) => caches.delete(name)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
