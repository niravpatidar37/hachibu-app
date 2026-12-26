// Keeps Hachibu working without a connection. build.js fills in the version and the file list.
// Each file comes with its fingerprint, so a half-updated web host can never mix two versions.
const VERSION = '90f97f9f1ba3';
const FILES = [["./","sha256-86eSCePtaD6muVG6gLVWd6WGx2iFGK2/7SJ8QqVXZTo="],["apple-touch-icon.png","sha256-zqzScsRlS5l+/0fCYffpaRr3cDFb4MibabEUh+BpZqY="],["bank.js","sha256-PBZw7SnQobpfOgV3NlEEsb74AaHcNj/e8fqjLMyZFVg="],["car.js","sha256-0XrF+zkJTZ4iSic6W0jGLq2JkdouHcEs7hgyQ/lX4R8="],["cards.js","sha256-epX05JDdNWqBq9/nx31zUSXCcbgUqbHL3jnbQoXGLYI="],["core.js","sha256-leoplSVi0vvz1jFwuTbFg2iJ2MB75DQI9NFnVEO5HSw="],["craft.js","sha256-3Wf+NTBpZnr31HfejH1mrJ5qN9vocCV76VSDRB7h9rA="],["credit.js","sha256-8f75MNeh3L3oVQxHAlR8JEVZY02Xn+v1F4SEo1vU++M="],["debts.js","sha256-Hqd5wAmgOrmGl6SWoSdRmNNBHBNQojxRv/hd4rlA8zY="],["fonts/OFL.txt","sha256-DEcCL0pjtiz1jN3CPt2DA5jT5bBiRyOuXvN66BLySCA="],["fonts/pen-400.woff2","sha256-cDW4Q1XcmpZGpbcMTFAxQjPa+JWCdq6zc8DUk3oBcTo="],["fonts/pen-600.woff2","sha256-DveC1ukqnT15vnf25/6j9QHadPCuuAwsHKY42TfLmZs="],["fonts/print-400.woff2","sha256-qtm8zT981u6tBsYNJVwpTEl/NTPxrKkCnpV6ntXIV9s="],["fonts/print-500.woff2","sha256-XIOib5dAl05Qyqny/ukIVd0qCjT5wwgNvOWrzAy/JC8="],["fonts/print-700.woff2","sha256-2Z8YLCP+1bWPb/3R06faIexLDBgCTGGfQ9OCVkyOHPI="],["goals.js","sha256-ZBzp3IPVm5JJs5fqdfIEv2awuecXFFqHCaOD3OraCsI="],["icon-192.png","sha256-Fa3i1L3mp1EB9DmShfxqTFV5lKVjWpojgSp8PNeVHNk="],["icon-maskable.png","sha256-IfNCqDh/YIBHsPNW7ml85aqvDYRyE6UIYoyz7N2P3x4="],["icon.ico","sha256-dLWX26+WTb+67t5N1ET02mtE+mUmlAfyHZYj3n+oaU8="],["icon.png","sha256-+p4/cnkBdIE7mO2FTltr9AvYFFQEafrCWwhEi3ysAAg="],["index.html","sha256-86eSCePtaD6muVG6gLVWd6WGx2iFGK2/7SJ8QqVXZTo="],["ledger.js","sha256-D8HXZ0MEEq304fGHbMinnSkVxVa3EloBOxLyO1dgKCo="],["lock.js","sha256-WGdLjemBZmfBX+dUL43Gjd6Gl63pyS6EFqmyGGI7UCw="],["main.js","sha256-ABOvVi5NjraMJ4CyvtaLCYg0mWuo3L4sm9TNy0pWzuE="],["manifest.webmanifest","sha256-mOIPMtFb4Q6q7xJDDwlQB8QB4KsP6CxWRi8UmuHqMjY="],["rules.js","sha256-s3g4qT0Hmvi9QapdMozAE3j7EDcWCM2/gpCr9fztzcE="],["setup.js","sha256-es4fWLwMiUBvYa8KAvXHSLNc8FSQ2tSguw/RMouT9JY="],["store.js","sha256-cuCKPkpfPR6hKxUrE3aAQsqaX4pqrhYKp9qNIvFly0c="],["style.css","sha256-F3Bi9Jec2oYaMhAB9mrVBTlRKSSrpSQ7GWK0DG5IxcE="],["taps.js","sha256-ikIDbNiXM4X/NXHvK5aLbkK51wLVstKYCgmM7i/MqxA="],["today.js","sha256-deuHwIhHzXDTE/s5gg9Fn2tCD6MNt2K9lGmAFfI+W/Y="],["ui.js","sha256-XHl21i+7uFjXTBFKYUdlXxJ7x0Z/DuIEJqEOA1/YVxQ="],["vault.js","sha256-TYd1MRoNKrFTIyyD5LEttXXoKJTqk3+5720Qa36P318="],["wants.js","sha256-Uiqb9G4UO1GWlFv8S7MzhK8meVMO8rZV7XU0aT8uDD0="]];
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
