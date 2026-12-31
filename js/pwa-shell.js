(function () {
    'use strict';

    var THEME_KEY = 'bu_color_mode';
    var deferredInstallPrompt = null;

    function getStoredTheme() {
        try {
            var saved = localStorage.getItem(THEME_KEY);
            if (saved === 'light' || saved === 'dark') return saved;
        } catch (e) {}
        return 'light';
    }

    function applyColorMode(mode) {
        var resolved = mode === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', resolved);
        document.documentElement.setAttribute('data-bs-theme', resolved);

        var metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) {
            metaTheme.setAttribute('content', resolved === 'dark' ? '#0F1412' : '#12352C');
        }

        var labelText = resolved === 'dark' ? 'Mode Terang' : 'Mode Gelap';
        var iconClass = resolved === 'dark' ? 'bi-sun' : 'bi-moon';

        document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
            btn.setAttribute('aria-pressed', resolved === 'dark' ? 'true' : 'false');
            btn.setAttribute('aria-label', 'Beralih ke ' + labelText);
            var icon = btn.querySelector('i');
            if (icon) {
                icon.className = 'bi ' + iconClass;
                icon.setAttribute('aria-hidden', 'true');
            }
            var lbl = btn.querySelector('[data-theme-label]');
            if (lbl) {
                lbl.textContent = labelText;
            }
        });

        try {
            localStorage.setItem(THEME_KEY, resolved);
        } catch (e) {}
    }

    window.toggleColorMode = function () {
        var current = document.documentElement.getAttribute('data-theme') || 'light';
        applyColorMode(current === 'dark' ? 'light' : 'dark');
    };

    // Mobile Bottom Sheet (Secondary Navigation Drawer)
    var lastDrawerTrigger = null;

    window.openMobileDrawer = function (triggerEl) {
        var drawer = document.getElementById('mobileMoreDrawer');
        var backdrop = document.getElementById('mobileDrawerBackdrop');
        if (!drawer || !backdrop) return;

        lastDrawerTrigger = triggerEl || document.getElementById('mobileMoreButton');
        drawer.hidden = false;
        backdrop.hidden = false;
        drawer.classList.add('is-open');
        backdrop.classList.add('is-open');
        document.body.classList.add('drawer-open');

        if (lastDrawerTrigger) {
            lastDrawerTrigger.setAttribute('aria-expanded', 'true');
        }

        var closeBtn = drawer.querySelector('[data-drawer-close]');
        if (closeBtn) closeBtn.focus();
    };

    window.closeMobileDrawer = function () {
        var drawer = document.getElementById('mobileMoreDrawer');
        var backdrop = document.getElementById('mobileDrawerBackdrop');
        if (!drawer || !backdrop) return;

        drawer.classList.remove('is-open');
        backdrop.classList.remove('is-open');
        drawer.hidden = true;
        backdrop.hidden = true;
        document.body.classList.remove('drawer-open');

        if (lastDrawerTrigger) {
            lastDrawerTrigger.setAttribute('aria-expanded', 'false');
            lastDrawerTrigger.focus();
            lastDrawerTrigger = null;
        }
    };

    window.selectMobileDrawerMenu = function (menu) {
        window.closeMobileDrawer();
        if (typeof window.switchMenu === 'function') {
            window.switchMenu(menu);
        }
    };

    // Konfigurasi URL API Google Apps Script (berguna jika URL deployment baru berubah)
    window.openApiConfigDialog = function () {
        if (typeof Swal === 'undefined' || !window.BU_API) return;
        window.closeMobileDrawer();
        Swal.fire({
            title: 'Alamat Server Google Apps Script',
            html: '<p style="font-size:0.875rem;text-align:left;margin-bottom:8px;">Masukkan URL Web App Google Apps Script (diakhiri <code>/exec</code>) yang sudah memiliki endpoint <code>doPost</code>.</p>',
            input: 'url',
            inputValue: window.BU_API.getUrl(),
            inputLabel: 'URL Web App GAS',
            showCancelButton: true,
            showDenyButton: true,
            confirmButtonText: 'Simpan & Uji Koneksi',
            denyButtonText: 'Reset Default',
            cancelButtonText: 'Batal',
            preConfirm: function (val) {
                var cleanVal = String(val || '').trim();
                if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/i.test(cleanVal)) {
                    Swal.showValidationMessage('URL Web App GAS tidak valid. Harus berakhiran /exec.');
                    return false;
                }
                // Uji koneksi terlebih dahulu sebelum menyimpan & menghapus cache lokal
                return window.BU_API.ping(cleanVal).then(function () {
                    var saved = window.BU_API.setUrl(cleanVal);
                    if (!saved.ok) {
                        Swal.showValidationMessage(saved.message);
                        return false;
                    }
                    return true;
                }).catch(function (err) {
                    Swal.showValidationMessage(err.message);
                    return false;
                });
            }
        }).then(function (result) {
            if (result.isDenied) {
                window.BU_API.resetUrl();
                Swal.fire('Direset', 'URL API dikembalikan ke alamat default.', 'info');
            } else if (result.isConfirmed) {
                Swal.fire('Terhubung', 'Koneksi ke server Google Apps Script aktif.', 'success').then(function () {
                    if (typeof window.loadPortalGrid === 'function') {
                        window.loadPortalGrid();
                    }
                });
            }
        });
    };

    // PWA Install Prompt & Mandatory First-Open Gate
    var INSTALLED_KEY = 'bu_pwa_installed';
    var gateFallbackTimer = null;
    var gateTemporarilyDismissed = false;

    function isStandaloneMode() {
        try {
            if (window.matchMedia && (
                window.matchMedia('(display-mode: standalone)').matches ||
                window.matchMedia('(display-mode: minimal-ui)').matches ||
                window.matchMedia('(display-mode: fullscreen)').matches
            )) return true;
        } catch (e) {}
        if (window.navigator && window.navigator.standalone === true) return true;
        if (document.referrer && document.referrer.indexOf('android-app://') === 0) return true;
        return false;
    }

    function isMarkedInstalled() {
        try {
            return localStorage.getItem(INSTALLED_KEY) === '1';
        } catch (e) {
            return false;
        }
    }

    function setMarkedInstalled(val) {
        try {
            if (val) localStorage.setItem(INSTALLED_KEY, '1');
            else localStorage.removeItem(INSTALLED_KEY);
        } catch (e) {}
    }

    function isAppInstalled() {
        return isStandaloneMode() || isMarkedInstalled();
    }

    function detectPlatformEnv() {
        var ua = navigator.userAgent || '';
        var isIOS = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        var isInAppBrowser = /WhatsApp|FBAN|FBAV|Instagram|Line\/|MicroMessenger|TikTok/i.test(ua);
        return { isIOS: isIOS, isInAppBrowser: isInAppBrowser };
    }

    function updateInstallButtons(visible) {
        var shouldShow = Boolean(visible) && !isAppInstalled() && Boolean(deferredInstallPrompt);
        document.querySelectorAll('[data-pwa-install]').forEach(function (btn) {
            btn.hidden = !shouldShow;
            btn.classList.toggle('d-none', !shouldShow);
        });
    }

    function hidePwaGate() {
        var gate = document.getElementById('pwaInstallGate');
        if (!gate) return;
        gate.hidden = true;
        gate.classList.add('d-none');
        document.body.classList.remove('pwa-gate-open');
    }

    function setGateFeedback(msg, isWarn) {
        var el = document.getElementById('pwaGateFeedback');
        if (!el) return;
        if (!msg) {
            el.textContent = '';
            el.classList.add('d-none');
            return;
        }
        el.textContent = msg;
        el.classList.remove('d-none');
        el.classList.toggle('is-warn', Boolean(isWarn));
    }

    function renderPwaGateState() {
        var gate = document.getElementById('pwaInstallGate');
        if (!gate) return;

        // Jika sudah berjalan sebagai aplikasi terinstall (standalone) atau sudah ditandai terinstall, jangan tampilkan sama sekali
        if (isAppInstalled() || gateTemporarilyDismissed) {
            hidePwaGate();
            updateInstallButtons(false);
            return;
        }

        // Jangan tampilkan di lingkungan iframe GAS native atau halaman publik verifikasi QR (?verify=... / ?verify_raport=...)
        if (window.BU_API && window.BU_API.isNativeGas) {
            hidePwaGate();
            return;
        }
        try {
            var qsVerify = new URLSearchParams(window.location.search || '');
            var qVerify = qsVerify.get('verify') || qsVerify.get('verify_raport');
            if (qVerify && qVerify.trim()) {
                hidePwaGate();
                return;
            }
        } catch (e) {}

        var installBtn = document.getElementById('pwaGateInstallBtn');
        var guideEl = document.getElementById('pwaGateGuide');
        var fallbackBtn = document.getElementById('pwaGateFallbackBtn');
        var env = detectPlatformEnv();

        gate.hidden = false;
        gate.classList.remove('d-none');
        document.body.classList.add('pwa-gate-open');

        if (deferredInstallPrompt) {
            // Browser mendukung 1-klik install native (Chrome / Edge Android & Desktop): paksa install, sembunyikan tombol lewati
            if (installBtn) {
                installBtn.disabled = false;
                installBtn.classList.remove('d-none');
                installBtn.innerHTML = '<i class="bi bi-download" aria-hidden="true"></i><span>Install Aplikasi Sekarang</span>';
            }
            if (guideEl) guideEl.classList.add('d-none');
            if (fallbackBtn) fallbackBtn.classList.add('d-none');
            if (gateFallbackTimer) {
                clearTimeout(gateFallbackTimer);
                gateFallbackTimer = null;
            }
            return;
        }

        if (env.isInAppBrowser) {
            if (installBtn) installBtn.classList.add('d-none');
            if (guideEl) {
                guideEl.classList.remove('d-none');
                guideEl.innerHTML = '<strong>Buka di Chrome / Browser:</strong><ol class="mb-0 ps-3 mt-1"><li>Ketuk ikon <strong>titik tiga (&vellip;)</strong> di pojok kanan atas layar.</li><li>Pilih <strong>Buka di Chrome</strong> atau <strong>Buka di Browser</strong>.</li><li>Setelah terbuka di Chrome, klik <strong>Install Aplikasi Sekarang</strong>.</li></ol>';
            }
            if (fallbackBtn) fallbackBtn.classList.remove('d-none');
            return;
        }

        if (env.isIOS) {
            if (installBtn) installBtn.classList.add('d-none');
            if (guideEl) {
                guideEl.classList.remove('d-none');
                guideEl.innerHTML = '<strong>Cara Install di iPhone / iPad (Safari):</strong><ol class="mb-0 ps-3 mt-1"><li>Ketuk tombol <strong>Bagikan (Share)</strong> di bagian bawah layar Safari.</li><li>Gulir lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.</li><li>Ketuk <strong>Tambah</strong>, lalu buka aplikasi dari ikon di layar utama.</li></ol>';
            }
            if (fallbackBtn) fallbackBtn.classList.remove('d-none');
            return;
        }

        // Menunggu event beforeinstallprompt dari browser (maksimal 2.4 detik sebelum menampilkan panduan manual)
        if (installBtn) {
            installBtn.disabled = false;
            installBtn.classList.remove('d-none');
            installBtn.innerHTML = '<i class="bi bi-download" aria-hidden="true"></i><span>Install Aplikasi Sekarang</span>';
        }
        if (!gateFallbackTimer) {
            gateFallbackTimer = setTimeout(function () {
                if (deferredInstallPrompt || isAppInstalled()) return;
                if (guideEl) {
                    guideEl.classList.remove('d-none');
                    guideEl.innerHTML = '<strong>Cara Install Manual di Browser:</strong><ol class="mb-0 ps-3 mt-1"><li>Ketuk ikon menu browser (<strong>&vellip;</strong>) di pojok kanan atas, lalu pilih <strong>Install aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</li><li>Jika aplikasi sudah terpasang di perangkat Anda, buka langsung melalui ikon <strong>Bank Soal BU</strong> di layar utama.</li></ol>';
                }
                if (fallbackBtn) fallbackBtn.classList.remove('d-none');
            }, 2400);
        }
    }

    window.dismissPwaGateTemporarily = function () {
        // Hanya boleh lewat jika browser memang tidak menyediakan native install prompt
        if (deferredInstallPrompt) {
            setGateFeedback('Klik tombol "Install Aplikasi Sekarang" di atas untuk memasang aplikasi.', true);
            return;
        }
        gateTemporarilyDismissed = true;
        hidePwaGate();
    };

    window.triggerPwaInstall = function () {
        if (isAppInstalled()) {
            hidePwaGate();
            updateInstallButtons(false);
            return;
        }
        if (!deferredInstallPrompt) {
            var guideEl = document.getElementById('pwaGateGuide');
            var fallbackBtn = document.getElementById('pwaGateFallbackBtn');
            if (guideEl) {
                guideEl.classList.remove('d-none');
                guideEl.innerHTML = '<strong>Panduan Install Manual:</strong><ol class="mb-0 ps-3 mt-1"><li>Ketuk menu browser (<strong>&vellip;</strong>) lalu pilih <strong>Install aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</li><li>Jika sudah pernah terinstall, silakan buka langsung dari ikon <strong>Bank Soal BU</strong> di layar utama Anda.</li></ol>';
            }
            if (fallbackBtn) fallbackBtn.classList.remove('d-none');
            setGateFeedback('Browser belum memunculkan dialog install otomatis. Ikuti panduan singkat di atas.', true);
            return;
        }

        setGateFeedback('Menyiapkan jendela pemasangan aplikasi...', false);
        var promptEvt = deferredInstallPrompt;
        // Event BeforeInstallPrompt hanya boleh dipanggil 1x sesuai spesifikasi browser
        deferredInstallPrompt = null;
        try {
            promptEvt.prompt();
        } catch (err) {
            renderPwaGateState();
            var fbErr = document.getElementById('pwaGateFallbackBtn');
            if (fbErr) fbErr.classList.remove('d-none');
            setGateFeedback('Dialog install tidak dapat dibuka ulang. Gunakan panduan manual atau lanjutkan di browser.', true);
            return;
        }
        promptEvt.userChoice.then(function (choice) {
            if (choice && choice.outcome === 'accepted') {
                setMarkedInstalled(true);
                hidePwaGate();
                updateInstallButtons(false);
            } else {
                // Jangan kunci pengguna permanen bila batal install: tampilkan panduan & tombol lanjutkan di browser
                renderPwaGateState();
                var guideEl = document.getElementById('pwaGateGuide');
                var fallbackBtn = document.getElementById('pwaGateFallbackBtn');
                if (guideEl) {
                    guideEl.classList.remove('d-none');
                    guideEl.innerHTML = '<strong>Cara Install Kapan Saja:</strong><ol class="mb-0 ps-3 mt-1"><li>Ketuk menu browser (<strong>&vellip;</strong>) di pojok kanan atas lalu pilih <strong>Install aplikasi</strong>.</li><li>Atau lanjutkan terlebih dahulu di browser lewat tombol di bawah.</li></ol>';
                }
                if (fallbackBtn) fallbackBtn.classList.remove('d-none');
                setGateFeedback('Pemasangan dibatalkan. Anda dapat memasang dari menu browser atau melanjutkan di browser.', true);
            }
        }).catch(function () {
            renderPwaGateState();
            var fallbackBtn = document.getElementById('pwaGateFallbackBtn');
            if (fallbackBtn) fallbackBtn.classList.remove('d-none');
            setGateFeedback('Gagal membuka dialog install. Anda dapat melanjutkan di browser.', true);
        });
    };

    window.addEventListener('beforeinstallprompt', function (event) {
        event.preventDefault();
        deferredInstallPrompt = event;
        // Jika browser memicu beforeinstallprompt, berarti aplikasi belum terinstall di OS (misalnya habis di-uninstall)
        setMarkedInstalled(false);
        gateTemporarilyDismissed = false;
        updateInstallButtons(true);
        renderPwaGateState();
    });

    window.addEventListener('appinstalled', function () {
        deferredInstallPrompt = null;
        setMarkedInstalled(true);
        hidePwaGate();
        updateInstallButtons(false);
    });

    try {
        if (window.matchMedia) {
            var mqStandalone = window.matchMedia('(display-mode: standalone)');
            var onModeChange = function (e) {
                if (e.matches) {
                    setMarkedInstalled(true);
                    hidePwaGate();
                    updateInstallButtons(false);
                }
            };
            if (typeof mqStandalone.addEventListener === 'function') {
                mqStandalone.addEventListener('change', onModeChange);
            } else if (typeof mqStandalone.addListener === 'function') {
                mqStandalone.addListener(onModeChange);
            }
        }
    } catch (e) {}

    window.BU_PWA = {
        isInstalled: isAppInstalled,
        isStandalone: isStandaloneMode,
        refreshGate: renderPwaGateState
    };

    // Online/Offline Banner (real network state)
    function syncNetworkBanner() {
        var banner = document.getElementById('networkStatusBanner');
        if (!banner) return;
        var offline = navigator.onLine === false;
        banner.hidden = !offline;
    }

    window.addEventListener('online', syncNetworkBanner);
    window.addEventListener('offline', syncNetworkBanner);

    // Keyboard Escape closes drawer and AI chat dialog
    document.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape') return;
        var drawer = document.getElementById('mobileMoreDrawer');
        if (drawer && drawer.classList.contains('is-open')) {
            window.closeMobileDrawer();
            return;
        }
        var chatWin = document.getElementById('aiChatWindow');
        if (chatWin && chatWin.classList.contains('show') && typeof window.toggleAiChat === 'function') {
            window.toggleAiChat();
            var chatBtn = document.getElementById('aiChatTrigger');
            if (chatBtn) chatBtn.focus();
        }
    });

    // Register Service Worker (relatif ke direktori aktif agar aman di root domain maupun subpath GitHub Pages)
    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        if (window.BU_API && window.BU_API.isNativeGas) return;
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function (err) {
                console.warn('[PWA] Service worker registration failed:', err);
            });
        });
    }

    // Initialize early
    applyColorMode(getStoredTheme());
    document.addEventListener('DOMContentLoaded', function () {
        applyColorMode(getStoredTheme());
        syncNetworkBanner();
        if (isStandaloneMode()) {
            setMarkedInstalled(true);
        }
        updateInstallButtons(Boolean(deferredInstallPrompt));
        renderPwaGateState();
    });
    registerServiceWorker();
})();
