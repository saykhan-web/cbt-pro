const APP_CACHE = 'bu-banksoal-app-v47-subpath';
const CDN_CACHE = 'bu-banksoal-cdn-v47';

// Hitung root direktori secara dinamis dari lokasi sw.js agar kompatibel baik di root domain
// (Cloudflare Pages / Vercel: '/') maupun subpath (GitHub Pages: '/nama-repo/').
const APP_ROOT = new URL('./', self.location.href).pathname;
const OFFLINE_URL = new URL('./offline.html', self.location.href).pathname;
const resolveAppAsset = (assetPath) => {
    const clean = String(assetPath || '').replace(/^\/+/, '');
    return new URL(clean || './', self.location.href).pathname;
};

// Catatan Cloudflare Pages & GitHub Pages: precache APP_ROOT (200 OK non-redirect) agar
// navigasi PWA/Chrome tidak pernah kena ERR_FAILED maupun 404 pada subpath GitHub Pages.
const APP_SHELL_ASSETS = [
    './',
    './offline.html',
    './favicon.ico',
    './manifest.webmanifest',
    './styles/redesign.css',
    './styles/raport-pdf.css',
    './styles/sertifikat-pdf.css',
    './styles/jadwal-hadir-pdf.css',
    './js/gas-bridge.js',
    './js/pwa-shell.js',
    './js/raport-pdf.js',
    './js/sertifikat-pdf.js',
    './js/jadwal-hadir-pdf.js',
    './js/ljk-scanner.js',
    './js/lib/jspdf.umd.min.js',
    './js/lib/qrcode.min.js',
    './js/lib/jsQR.min.js',
    './assets/raport/logo-bu.png',
    './assets/raport/logo-kemenag.png',
    './assets/raport/watermark-bu.png',
    './assets/sertifikat/tpl10-marmer-ungu.webp',
    './assets/sertifikat/tpl11-zamrud-emas.webp',
    './assets/sertifikat/tpl12-toska-ungu.webp',
    './assets/sertifikat/tpl13-merah-putih.webp',
    './assets/sertifikat/tpl14-mandala-navy.webp',
    './assets/sertifikat/tpl15-heksagon-biru.webp',
    './assets/sertifikat/tpl16-poligon-toska.webp',
    './assets/sertifikat/tpl17-pastel-sutra.webp',
    './assets/sertifikat/tpl18-eksekutif-navy.webp',
    './assets/sertifikat/tpl19-navy-krem.webp',
    './assets/sertifikat/tpl20-nusantara-ungu.webp',
    './assets/sertifikat/tpl21-marun-emas.webp',
    './assets/sertifikat/tpl22-geometris-cyan.webp',
    './assets/sertifikat/tpl23-berlian-hijau.webp',
    './assets/sertifikat/tpl24-sutra-coklat.webp',
    './assets/sertifikat/tpl25-pita-merah.webp',
    './assets/sertifikat/tpl26-royal-halftone.webp',
    './assets/sertifikat/tpl27-ombak-biru.webp',
    './assets/sertifikat/tpl28-merah-perak.webp',
    './assets/sertifikat/tpl29-sutra-navy.webp',
    './assets/sertifikat/tpl30-hijau-emas.webp',
    './assets/sertifikat/tpl31-oranye-geometris.webp',
    './assets/sertifikat/tpl32-piala-juara.webp',
    './assets/sertifikat/tpl33-sutra-emas.webp',
    './assets/sertifikat/tpl34-sinar-merah.webp',
    './assets/sertifikat/tpl35-jaring-emas.webp',
    './assets/sertifikat/tpl36-navy-minimalis.webp',
    './assets/sertifikat/tpl37-terakota-emas.webp',
    './assets/sertifikat/tpl38-sutra-toska.webp',
    './assets/sertifikat/tpl39-ombak-cyan.webp',
    './assets/sertifikat/tpl40-kanvas-mahkota.webp',
    './assets/sertifikat/tpl41-zamrud-geometris.webp',
    './assets/sertifikat/tpl42-pita-emas.webp',
    './assets/sertifikat/tpl43-medali-surya.webp',
    './assets/sertifikat/tpl44-marun-floral.webp',
    './assets/sertifikat/tpl45-marmer-abu.webp',
    './assets/sertifikat/tpl46-filigri-krem.webp',
    './assets/sertifikat/tpl47-perak-eksekutif.webp',
    './assets/sertifikat/tpl48-kertas-artistik.webp',
    './assets/sertifikat/tpl49-ceria-pastel.webp',
    './assets/sertifikat/tpl50-semangat-nusantara.webp',
    './assets/sertifikat/tpl51-navy-krem-emas.webp',
    './assets/sertifikat/tpl52-mozaik-zamrud.webp',
    './assets/sertifikat/tpl53-royal-emas-gelap.webp',
    './assets/sertifikat/tpl54-geometris-biru.webp',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png',
    './icons/apple-touch-icon.png',
    './icons/favicon-64.png',
    './icons/logo-source.png'
].map(resolveAppAsset);

const CACHEABLE_CDN_HOSTS = [
    'cdn.jsdelivr.net',
    'cdnjs.cloudflare.com',
    'cdn.sheetjs.com',
    'unpkg.com',
    'fonts.googleapis.com',
    'fonts.gstatic.com'
];

async function sanitizeResponse(resp) {
    if (!resp) return resp;
    if (!resp.redirected) return resp;
    const body = await resp.blob();
    const headers = new Headers(resp.headers);
    return new Response(body, {
        status: resp.status,
        statusText: resp.statusText,
        headers: headers
    });
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(APP_CACHE)
            .then((cache) => Promise.all(
                APP_SHELL_ASSETS.map((assetUrl) =>
                    fetch(assetUrl, { cache: 'reload' })
                        .then((resp) => {
                            if (resp && resp.ok) {
                                return sanitizeResponse(resp).then((clean) => cache.put(assetUrl, clean));
                            }
                        })
                        .catch(() => {})
                )
            ))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    const keep = [APP_CACHE, CDN_CACHE];
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => !keep.includes(key)).map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);

    // Jangan pernah cache panggilan API live
    if (
        url.pathname.startsWith('/api/') ||
        url.hostname.includes('script.google.com') ||
        url.hostname.includes('script.googleusercontent.com')
    ) {
        return;
    }

    // Navigasi dokumen: selalu layani respons bersih (non-redirected) dari APP_ROOT
    // agar bebas ERR_FAILED di Cloudflare Pages maupun 404 di subpath GitHub Pages
    if (req.mode === 'navigate') {
        event.respondWith((async () => {
            const cache = await caches.open(APP_CACHE);
            const cachedRaw = await cache.match(APP_ROOT);
            const cachedClean = cachedRaw ? await sanitizeResponse(cachedRaw) : null;

            const networkPromise = fetch(APP_ROOT, { cache: 'no-cache' })
                .then(async (resp) => {
                    if (resp && resp.ok) {
                        const clean = await sanitizeResponse(resp);
                        await cache.put(APP_ROOT, clean.clone());
                        return clean;
                    }
                    if (cachedClean) return cachedClean;
                    // Fallback terakhir: coba fetch URL permintaan asli sebelum mengembalikan respons error
                    try {
                        const directResp = await fetch(req);
                        if (directResp && directResp.ok) {
                            return await sanitizeResponse(directResp);
                        }
                    } catch (_) {}
                    return resp;
                })
                .catch(async () => {
                    if (cachedClean) return cachedClean;
                    const offline = await cache.match(OFFLINE_URL);
                    return offline || new Response('Aplikasi sedang offline. Muat ulang saat internet tersedia.', {
                        status: 503,
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' }
                    });
                });

            if (cachedClean) {
                event.waitUntil(networkPromise.catch(() => {}));
                return cachedClean;
            }
            return networkPromise;
        })());
        return;
    }

    // Aset lokal: Cache-first dengan pembaruan latar belakang yang dijamin selesai via waitUntil
    if (url.origin === self.location.origin) {
        event.respondWith(
            caches.match(req).then((cached) => {
                const networkFetch = fetch(req)
                    .then(async (resp) => {
                        if (resp && resp.ok) {
                            const clean = await sanitizeResponse(resp);
                            const cache = await caches.open(APP_CACHE);
                            await cache.put(req, clean.clone());
                            return clean;
                        }
                        return resp;
                    })
                    .catch(() => cached);
                if (cached) {
                    event.waitUntil(networkFetch.catch(() => {}));
                    return cached;
                }
                return networkFetch;
            })
        );
        return;
    }

    // Library CDN berversi tetap: Cache-first instan
    if (CACHEABLE_CDN_HOSTS.some((host) => url.hostname === host)) {
        event.respondWith(
            caches.open(CDN_CACHE).then((cache) =>
                cache.match(req).then((cached) => {
                    if (cached) return cached;
                    return fetch(req).then((resp) => {
                        if (resp && (resp.ok || resp.type === 'opaque')) {
                            cache.put(req, resp.clone());
                        }
                        return resp;
                    });
                })
            )
        );
    }
});
