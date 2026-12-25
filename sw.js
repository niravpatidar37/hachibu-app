// Keeps Hachibu working without a connection. build.js fills in the version and the file list.
// Each file comes with its fingerprint, so a half-updated web host can never mix two versions.
const VERSION = '3b9303ca834e';
const FILES = [["./","sha256-DXPna+g/bc/geMdQRc8V6+HKqp0XAJFEi9EOCMvLPzo="],["apple-touch-icon.png","sha256-zqzScsRlS5l+/0fCYffpaRr3cDFb4MibabEUh+BpZqY="],["cards.js","sha256-LR4JKrfXVIroFu/mgOxjfFrUBhqtJyhASYtxb8kUPvA="],["core.js","sha256-7KO9tbhxenLKUYBqA5+Q5fjSDXxG6UsAhzCaMcuykYI="],["craft.js","sha256-3Wf+NTBpZnr31HfejH1mrJ5qN9vocCV76VSDRB7h9rA="],["fonts/OFL.txt","sha256-DEcCL0pjtiz1jN3CPt2DA5jT5bBiRyOuXvN66BLySCA="],["fonts/pen-400.woff2","sha256-nkLAx+/SSDyU1nAnXX5Q4n5Bj6YFXl+oHZxrOD+T0hM="],["fonts/pen-600.woff2","sha256-QrzERrhj5+YdXc47Q4nuVxeDTpQHUvhOYy5dUqr65io="],["fonts/print-400.woff2","sha256-8XI0mwBnHZile6/XyyIxd2uzRA03Fbg4sQL9BhFRDng="],["fonts/print-500.woff2","sha256-ou080A2NSA0ikrgEfg4BRBt2PbeF39Wch1a2J4U+IuI="],["fonts/print-700.woff2","sha256-zd4ajhFte/sUItFIH/Sjrusy+W9PIypND6QbTqfWpVY="],["goals.js","sha256-zUg7U3mA48aUfPkKuDOfSETNspUGarsc+Oa3FD0DW9Y="],["icon-192.png","sha256-Fa3i1L3mp1EB9DmShfxqTFV5lKVjWpojgSp8PNeVHNk="],["icon-maskable.png","sha256-IfNCqDh/YIBHsPNW7ml85aqvDYRyE6UIYoyz7N2P3x4="],["icon.ico","sha256-dLWX26+WTb+67t5N1ET02mtE+mUmlAfyHZYj3n+oaU8="],["icon.png","sha256-+p4/cnkBdIE7mO2FTltr9AvYFFQEafrCWwhEi3ysAAg="],["index.html","sha256-DXPna+g/bc/geMdQRc8V6+HKqp0XAJFEi9EOCMvLPzo="],["ledger.js","sha256-+KEsGS4EJQwme+t8SZp4k+7nzcGxOSPktjpK5kXfNI8="],["lock.js","sha256-WGdLjemBZmfBX+dUL43Gjd6Gl63pyS6EFqmyGGI7UCw="],["main.js","sha256-vRzCtikcDGGaCtvhgwRy1d5J2P9bCNjJOIv/Vz5/ETI="],["manifest.webmanifest","sha256-Dy5C1ZWdvcL4tFXRw5hmq0/XlHZilfxpTmDyXUPP8Vo="],["setup.js","sha256-iNOlmXCaW1NfUwsUzE5JNUnbHYwpWHZwjc9jNllhM+c="],["store.js","sha256-j3JsIlhDRVYfPZfRLZcsZabnW3tjY70WF5aykq6csCE="],["style.css","sha256-IP4lLrWd555DgcXM9KLtVxl6Ko7mUWmZ/3lKUCCKioA="],["today.js","sha256-4Mh15vz2YO355xUtgLtBJjDLL8B0jv1CDN55Ca86n08="],["ui.js","sha256-wC6I9hbzWFID0Fw/IKrmvq1Bu4YD3Tr1p76zKGQfKPs="],["vault.js","sha256-TYd1MRoNKrFTIyyD5LEttXXoKJTqk3+5720Qa36P318="],["wants.js","sha256-6YI002qrudWPyZQW23tl9Cnj8g2l9Zurz0ztoYkMRi0="]];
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
