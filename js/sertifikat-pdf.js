/**
 * E-Sertifikat Otomatis & Verifikasi QR Digital (A4 Landscape 297mm x 210mm)
 * Template 1: Sertifikat Penghargaan Hijau Zamrud & Emas
 * Template 2: Sertifikat Tahfidz Al-Qur'an Bingkai Geometris Hijau
 * Dinamis untuk semua instansi (PONPES, MTs, dan instansi kustom).
 */
(function () {
    'use strict';

    var DEFAULT_LOGO = '/cbt-pro/icons/logo-source.png';
    var svgUidCounter = 0;

    var PRESET_PRESTASI = {
        juara_kelas: {
            label: 'Juara / Peringkat Kelas',
            judul: 'SERTIFIKAT',
            subjudul: 'PENGHARGAAN PRESTASI',
            intro: 'Dengan bangga dipersembahkan kepada:',
            asText: 'sebagai',
            defaultGelar: 'Juara Pertama',
            defaultDeskripsi: 'Atas prestasi gemilangnya meraih {GELAR} di Kelas {KELAS} pada {KATEGORI_LENGKAP} ({SEMESTER_LABEL}) Tahun Pelajaran {TAHUN} di {NAMA_LEMBAGA} dengan nilai rata-rata {RATA_RATA}. Semoga prestasi ini menjadi motivasi untuk terus berilmu dan berakhlak mulia.'
        },
        tahfidz: {
            label: 'Tahfidz Al-Qur\'an',
            judul: 'SERTIFIKAT',
            subjudul: 'TAHFIDZ AL-QUR\'AN',
            intro: 'Diberikan kepada:',
            asText: 'atas capaian',
            defaultGelar: 'Hafizh Al-Qur\'an',
            defaultCapaian: 'Al-Qur\'an 3 Juz (Juz 28-30)',
            defaultDeskripsi: 'Atas keberhasilannya dalam menyelesaikan hafalan {CAPAIAN} di {NAMA_LEMBAGA} pada Semester {SEMESTER_LABEL} Tahun Pelajaran {TAHUN}. Semoga Allah SWT senantiasa menjaga hafalannya dan menjadikannya keberkahan.'
        },
        teladan: {
            label: 'Santri / Siswa Teladan',
            judul: 'SERTIFIKAT',
            subjudul: 'PENGHARGAAN KETELADANAN',
            intro: 'Dengan bangga dipersembahkan kepada:',
            asText: 'sebagai',
            defaultGelar: 'Santri Teladan',
            defaultDeskripsi: 'Atas keteladanan akhlak, kedisiplinan, serta dedikasi yang sangat baik di Kelas {KELAS} pada Semester {SEMESTER_LABEL} Tahun Pelajaran {TAHUN} di {NAMA_LEMBAGA}. Semoga senantiasa menjadi inspirasi kebaikan bagi sesama.'
        },
        kelulusan: {
            label: 'Kelulusan / Khataman',
            judul: 'SERTIFIKAT',
            subjudul: 'KELULUSAN & KHATAMAN',
            intro: 'Diberikan kepada:',
            asText: 'dengan predikat',
            defaultGelar: 'Lulus Dengan Baik',
            defaultDeskripsi: 'Telah menyelesaikan seluruh rangkaian pembelajaran dan ujian pada jenjang Kelas {KELAS} Tahun Pelajaran {TAHUN} di {NAMA_LEMBAGA}. Semoga ilmu yang diperoleh membawa keberkahan dan kemanfaatan bagi agama dan bangsa.'
        },
        kustom: {
            label: 'Penghargaan Kustom',
            judul: 'SERTIFIKAT',
            subjudul: 'PENGHARGAAN',
            intro: 'Dengan bangga dipersembahkan kepada:',
            asText: 'sebagai',
            defaultGelar: 'Peserta Terbaik',
            defaultDeskripsi: 'Atas partisipasi aktif dan capaian membanggakan pada kegiatan {NAMA_LEMBAGA} Tahun Pelajaran {TAHUN}. Semoga menjadi langkah awal menuju kesuksesan yang lebih tinggi.'
        }
    };

    function esc(val) {
        return String(val === null || val === undefined ? '' : val)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function toRomanMonth(m) {
        var romans = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
        return romans[Number(m)] || 'I';
    }

    function formatIndoDate(raw) {
        var months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        if (!raw) {
            var now = new Date();
            return now.getDate() + ' ' + months[now.getMonth()] + ' ' + now.getFullYear();
        }
        var s = String(raw).trim();
        var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (iso) {
            var mi = parseInt(iso[2], 10) - 1;
            return parseInt(iso[3], 10) + ' ' + (months[mi] || iso[2]) + ' ' + iso[1];
        }
        var dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if (dmy) {
            var dmyMonth = parseInt(dmy[2], 10) - 1;
            if (dmyMonth >= 0 && dmyMonth < 12) {
                return parseInt(dmy[1], 10) + ' ' + months[dmyMonth] + ' ' + dmy[3];
            }
        }
        var d = new Date(s);
        if (!isNaN(d.getTime())) {
            return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
        }
        return s;
    }

    function formatNomorPreview(formatTpl, seqNum, instansiCode, tanggalRaw) {
        var tpl = String(formatTpl || '{NO}/SERT-{INSTANSI}/{BULAN_ROMAWI}/{TAHUN}').trim();
        var d = new Date();
        if (tanggalRaw && /^\d{4}-\d{2}-\d{2}/.test(String(tanggalRaw))) {
            var p = String(tanggalRaw).slice(0, 10).split('-');
            d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
        }
        var numStr = String(Math.max(0, Number(seqNum) || 0));
        var noPadded = numStr.length < 3 ? ('000' + numStr).slice(-3) : numStr;
        var inst = String(instansiCode || 'PONPES').trim().toUpperCase();
        var month = d.getMonth() + 1;
        return tpl
            .replace(/\{NO\}/gi, noPadded)
            .replace(/\{INSTANSI\}/gi, inst)
            .replace(/\{BULAN_ROMAWI\}/gi, toRomanMonth(month))
            .replace(/\{BULAN\}/gi, ('0' + month).slice(-2))
            .replace(/\{TAHUN\}/gi, String(d.getFullYear()));
    }

    function rankToGelar(rank) {
        var n = parseInt(rank, 10);
        if (n === 1) return 'Juara Pertama';
        if (n === 2) return 'Juara Kedua';
        if (n === 3) return 'Juara Ketiga';
        if (n > 3) return 'Peringkat ke-' + n;
        return 'Peserta Berprestasi';
    }

    function resolveInstitutionDefaults(settings, instansiCode, instansiMeta) {
        var s = settings || {};
        var code = String(instansiCode || s.instansi || 'PONPES').trim().toUpperCase();
        var isPonpes = code === 'PONPES';
        var defaultNama = (instansiMeta && instansiMeta.nama)
            || s.namaMadrasah
            || (isPonpes ? (s.raportNamaPondok || 'Pondok Pesantren / Madrasah') : (code === 'MTS' ? 'Madrasah Tsanawiyah' : code));
        var logoUrl = s.sertifikatLogoUrl || s.raportLogoKiriUrl || (instansiMeta && instansiMeta.logoUrl) || DEFAULT_LOGO;
        var kota = s.tempatTtdRaport || s.raportSubLokasi || 'Panca Mukti';
        var tanggalCetak = s.tanggalRaport || new Date().toISOString().slice(0, 10);

        var pimpinanNama = isPonpes
            ? (s.pimpinanPondokNama || s.kepalaSekolahNama || '-')
            : (s.kepalaSekolahNama || s.pimpinanPondokNama || '-');
        var pimpinanNip = isPonpes
            ? (s.pimpinanPondokNip || s.kepalaSekolahNip || '')
            : (s.kepalaSekolahNip || s.pimpinanPondokNip || '');
        var pimpinanJabatan = isPonpes
            ? (s.raportJabatanPimpinan || 'Pimpinan Pondok')
            : (code === 'MTS' ? 'Kepala Madrasah' : 'Kepala Sekolah');

        return {
            code: code,
            isPonpes: isPonpes,
            namaLembaga: defaultNama,
            logoUrl: logoUrl,
            kota: kota,
            tanggalCetak: tanggalCetak,
            pimpinanNama: pimpinanNama,
            pimpinanNip: pimpinanNip,
            pimpinanJabatan: pimpinanJabatan,
            waliKelasMap: s.waliKelas || {}
        };
    }

    function lookupWaliKelas(waliMap, kelas) {
        if (!kelas || !waliMap || typeof waliMap !== 'object') return { nama: '', nip: '' };
        if (waliMap[kelas]) return waliMap[kelas];
        var target = String(kelas).trim().toLowerCase();
        var keys = Object.keys(waliMap);
        for (var i = 0; i < keys.length; i++) {
            if (String(keys[i]).trim().toLowerCase() === target) {
                return waliMap[keys[i]] || { nama: '', nip: '' };
            }
        }
        return { nama: '', nip: '' };
    }

    function lookupPerClassLeftTtd(perKelasMap, kelas) {
        if (!perKelasMap || typeof perKelasMap !== 'object' || !kelas) return null;
        if (perKelasMap[kelas]) return perKelasMap[kelas];
        var target = String(kelas).trim().toLowerCase();
        var keys = Object.keys(perKelasMap);
        for (var i = 0; i < keys.length; i++) {
            if (String(keys[i]).trim().toLowerCase() === target) {
                return perKelasMap[keys[i]];
            }
        }
        return null;
    }

    function resolveSigners(settings, instansiCode, kelas, instansiMeta) {
        var s = settings || {};
        var inst = resolveInstitutionDefaults(s, instansiCode, instansiMeta);
        var waliObj = lookupWaliKelas(inst.waliKelasMap, kelas);
        var perClassKiri = lookupPerClassLeftTtd(s.sertifikatTtdKiriPerKelas, kelas);

        var kiriSrc = (perClassKiri && perClassKiri.source) ? perClassKiri.source : (s.sertifikatTtdKiriSource || 'wali_kelas');
        var kiriNama = kiriSrc === 'custom'
            ? ((perClassKiri && perClassKiri.nama) || s.sertifikatTtdKiriNama || waliObj.nama || '-')
            : (waliObj.nama || (perClassKiri && perClassKiri.nama) || '-');
        var kiriJabatan = kiriSrc === 'custom'
            ? ((perClassKiri && perClassKiri.jabatan) || s.sertifikatTtdKiriJabatan || (kelas ? ('Wali Kelas ' + kelas) : 'Wali Kelas'))
            : (kelas ? ('Wali Kelas ' + kelas) : 'Wali Kelas');
        var kiriNip = kiriSrc === 'custom'
            ? ((perClassKiri && perClassKiri.nip) || s.sertifikatTtdKiriNip || '')
            : (waliObj.nip || (perClassKiri && perClassKiri.nip) || '');
        var kiriImg = (perClassKiri && perClassKiri.img) ? perClassKiri.img : (s.sertifikatTtdKiriImg || '');

        var kananSrc = s.sertifikatTtdKananSource || 'pimpinan';
        var kananNama = kananSrc === 'custom'
            ? (s.sertifikatTtdKananNama || inst.pimpinanNama)
            : (inst.pimpinanNama || '-');
        var kananJabatan = kananSrc === 'custom'
            ? (s.sertifikatTtdKananJabatan || inst.pimpinanJabatan)
            : inst.pimpinanJabatan;
        var kananNip = kananSrc === 'custom'
            ? (s.sertifikatTtdKananNip || '')
            : (inst.pimpinanNip || '');

        return {
            kiri: {
                nama: kiriNama,
                jabatan: kiriJabatan,
                nip: kiriNip && kiriNip !== '-' ? kiriNip : '',
                img: kiriImg
            },
            kanan: {
                nama: kananNama,
                jabatan: kananJabatan,
                nip: kananNip && kananNip !== '-' ? kananNip : '',
                img: s.sertifikatTtdKananImg || ''
            },
            stempelImg: s.sertifikatStempelImg || '',
            modeTtd: s.sertifikatTtdMode || 'qr'
        };
    }

    function fillTemplateTokens(text, ctx) {
        var semLabel = String(ctx.semester) === '1' ? 'Ganjil' : (String(ctx.semester) === '2' ? 'Genap' : String(ctx.semester || ''));
        var katCode = String(ctx.kategoriUjian || 'PAS').trim().toUpperCase();
        var katMap = {
            PTS: 'Ujian Tengah Semester',
            PAS: 'Ujian Akhir Semester',
            UAS: 'Ujian Akhir Semester',
            PAT: 'Penilaian Akhir Tahun'
        };
        var katFull = katMap[katCode] || katCode;
        return String(text || '')
            .replace(/\{NAMA\}/gi, ctx.namaSiswa || '')
            .replace(/\{NIS\}/gi, ctx.nis || '-')
            .replace(/\{KELAS\}/gi, ctx.kelas || '')
            .replace(/\{INSTANSI\}/gi, ctx.instansi || '')
            .replace(/\{NAMA_LEMBAGA\}/gi, ctx.namaLembaga || '')
            .replace(/\{SEMESTER\}/gi, String(ctx.semester || ''))
            .replace(/\{SEMESTER_LABEL\}/gi, semLabel)
            .replace(/\{TAHUN\}/gi, ctx.tahunPelajaran || '')
            .replace(/\{KATEGORI\}/gi, katCode)
            .replace(/\{KATEGORI_LENGKAP\}/gi, katFull)
            .replace(/\{PERINGKAT\}/gi, ctx.peringkat ? String(ctx.peringkat) : '-')
            .replace(/\{RATA_RATA\}/gi, ctx.rataRata ? Number(ctx.rataRata).toFixed(2) : '-')
            .replace(/\{GELAR\}/gi, ctx.gelar || '')
            .replace(/\{CAPAIAN\}/gi, ctx.capaian || '');
    }

    function isPublicVerifyHost(loc) {
        if (!loc || loc.protocol !== 'https:') return false;
        var host = String(loc.hostname || '').toLowerCase();
        if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') return false;
        if (/\.googleusercontent\.com$|\.google\.com$/i.test(host)) return false;
        if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host)) return false;
        return true;
    }

    function buildVerifyUrl(kodeVerifikasi) {
        var origin = (typeof window !== 'undefined' && window.location && window.location.origin && /^https?:/i.test(window.location.origin)) ? window.location.origin : '';
        var baseDir = '/';
        try {
            if (isPublicVerifyHost(window.location)) {
                origin = window.location.origin;
                baseDir = String(window.location.pathname || '/').replace(/\/[^/]*$/, '/');
            }
        } catch (e) {}
        var code = encodeURIComponent(String(kodeVerifikasi || 'PRATINJAU'));
        return origin + baseDir + '?verify=' + code;
    }

    function isQrReady() {
        return typeof window.QRCode === 'function';
    }

    function generateQrDataUrl(text) {
        try {
            if (typeof window.QRCode !== 'function') return '';
            var host = document.createElement('div');
            host.style.position = 'fixed';
            host.style.left = '-9999px';
            host.style.top = '-9999px';
            document.body.appendChild(host);
            new window.QRCode(host, {
                text: String(text || ''),
                width: 180,
                height: 180,
                colorDark: '#123828',
                colorLight: '#FFFFFF',
                correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
            });
            var dataUrl = '';
            var canvas = host.querySelector('canvas');
            if (canvas && typeof canvas.toDataURL === 'function') {
                dataUrl = canvas.toDataURL('image/png');
            } else {
                var img = host.querySelector('img');
                if (img && img.src) dataUrl = img.src;
            }
            if (host.parentNode) host.parentNode.removeChild(host);
            return dataUrl;
        } catch (e) {
            return '';
        }
    }

    // ---------------- VECTOR SVG BACKGROUNDS ----------------

    function getTemplate1BgSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        return '' +
        '<svg class="bu-cert-bg-svg" width="1122" height="794" viewBox="0 0 1122 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<pattern id="' + p + '_T1Lattice" width="46" height="46" patternUnits="userSpaceOnUse">' +
              '<path d="M23 0 L46 23 L23 46 L0 23 Z" fill="none" stroke="#C7A24B" stroke-width="1" opacity="0.55"/>' +
              '<path d="M23 7 L39 23 L23 39 L7 23 Z" fill="none" stroke="#C7A24B" stroke-width="0.7" opacity="0.45"/>' +
              '<rect x="17" y="17" width="12" height="12" fill="none" stroke="#C7A24B" stroke-width="0.75" opacity="0.45"/>' +
              '<path d="M0 0 L12 12 M46 0 L34 12 M0 46 L12 34 M46 46 L34 34" stroke="#C7A24B" stroke-width="0.7" opacity="0.4"/>' +
            '</pattern>' +
            '<linearGradient id="' + p + '_T1Gold" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#E4C678"/>' +
              '<stop offset="50%" stop-color="#C59D42"/>' +
              '<stop offset="100%" stop-color="#9E7928"/>' +
            '</linearGradient>' +
            '<linearGradient id="' + p + '_T1Green" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#174D36"/>' +
              '<stop offset="100%" stop-color="#0B2A1D"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<rect width="1122" height="794" fill="#F5F2E8"/>' +
          // Kisi geometris emas kanan atas & kiri bawah
          '<path d="M715 0 L1122 0 L1122 365 Q1025 355 965 280 Q890 190 795 145 Q735 110 715 0 Z" fill="url(#' + p + '_T1Lattice)"/>' +
          '<path d="M0 430 Q95 445 160 520 Q235 605 330 655 Q395 690 420 794 L0 794 Z" fill="url(#' + p + '_T1Lattice)"/>' +
          // Bayangan panel lembut (aman untuk html2canvas & cetak tanpa feDropShadow)
          '<rect x="74" y="57" width="974" height="688" fill="#10291D" opacity="0.08"/>' +
          '<rect x="76" y="54" width="970" height="686" fill="#FCFBF7"/>' +
          '<path d="M168 68 L954 68 Q962 128 1030 140 L1030 654 Q962 666 954 726 L168 726 Q160 666 92 654 L92 140 Q160 128 168 68 Z" fill="#FCFBF7" stroke="#DFC78B" stroke-width="1.6"/>' +
          // Lengkungan organik hijau zamrud + lis emas kiri-atas
          '<path d="M0 0 L345 0 Q275 42 225 104 Q165 180 128 245 Q65 275 0 345 Z" fill="url(#' + p + '_T1Green)"/>' +
          '<path d="M345 0 Q275 42 225 104 Q165 180 128 245 Q65 275 0 345" fill="none" stroke="url(#' + p + '_T1Gold)" stroke-width="5.5"/>' +
          '<path d="M0 0 L195 0 Q145 48 92 58 Q48 118 0 185 Z" fill="#1E5D42" opacity="0.55"/>' +
          // Ornamen bunga kelopak kiri atas
          '<g transform="translate(42,42)">' +
            '<path d="M0 0 C22 -28 58 -24 72 -4 C54 14 26 16 0 0 Z" fill="#F2EFE6" stroke="#C59D42" stroke-width="1.5"/>' +
            '<path d="M0 0 C-22 28 -24 58 -4 72 C14 54 16 26 0 0 Z" fill="#F2EFE6" stroke="#C59D42" stroke-width="1.5"/>' +
            '<g fill="#19523A" stroke="#E4C678" stroke-width="1.4">' +
              '<ellipse cx="0" cy="-22" rx="8" ry="16"/>' +
              '<ellipse cx="0" cy="22" rx="8" ry="16"/>' +
              '<ellipse cx="-22" cy="0" rx="16" ry="8"/>' +
              '<ellipse cx="22" cy="0" rx="16" ry="8"/>' +
              '<ellipse cx="-16" cy="-16" rx="7" ry="14" transform="rotate(-45 -16 -16)"/>' +
              '<ellipse cx="16" cy="-16" rx="7" ry="14" transform="rotate(45 16 -16)"/>' +
              '<ellipse cx="-16" cy="16" rx="7" ry="14" transform="rotate(45 -16 16)"/>' +
              '<ellipse cx="16" cy="16" rx="7" ry="14" transform="rotate(-45 16 16)"/>' +
            '</g>' +
            '<circle cx="0" cy="0" r="9" fill="#E6C56E" stroke="#9B7524" stroke-width="1.5"/>' +
          '</g>' +
          // Lengkungan organik hijau zamrud + lis emas kanan-bawah
          '<path d="M1122 794 L777 794 Q847 752 897 690 Q957 614 994 549 Q1057 519 1122 449 Z" fill="url(#' + p + '_T1Green)"/>' +
          '<path d="M777 794 Q847 752 897 690 Q957 614 994 549 Q1057 519 1122 449" fill="none" stroke="url(#' + p + '_T1Gold)" stroke-width="5.5"/>' +
          '<g transform="translate(1078,750)">' +
            '<path d="M0 0 C-22 28 -58 24 -72 4 C-54 -14 -26 -16 0 0 Z" fill="#F2EFE6" stroke="#C59D42" stroke-width="1.5"/>' +
            '<path d="M0 0 C22 -28 24 -58 4 -72 C-14 -54 -16 -26 0 0 Z" fill="#F2EFE6" stroke="#C59D42" stroke-width="1.5"/>' +
            '<g fill="#19523A" stroke="#E4C678" stroke-width="1.4">' +
              '<ellipse cx="0" cy="-22" rx="8" ry="16"/>' +
              '<ellipse cx="0" cy="22" rx="8" ry="16"/>' +
              '<ellipse cx="-22" cy="0" rx="16" ry="8"/>' +
              '<ellipse cx="22" cy="0" rx="16" ry="8"/>' +
              '<ellipse cx="-16" cy="-16" rx="7" ry="14" transform="rotate(-45 -16 -16)"/>' +
              '<ellipse cx="16" cy="-16" rx="7" ry="14" transform="rotate(45 16 -16)"/>' +
              '<ellipse cx="-16" cy="16" rx="7" ry="14" transform="rotate(45 -16 16)"/>' +
              '<ellipse cx="16" cy="16" rx="7" ry="14" transform="rotate(-45 16 16)"/>' +
            '</g>' +
            '<circle cx="0" cy="0" r="9" fill="#E6C56E" stroke="#9B7524" stroke-width="1.5"/>' +
          '</g>' +
        '</svg>';
    }

    function getTemplate1MedalSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        return '' +
        '<svg width="64" height="76" viewBox="0 0 80 96" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<linearGradient id="' + p + '_MedalGold" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#F6E19C"/>' +
              '<stop offset="45%" stop-color="#D4AA47"/>' +
              '<stop offset="100%" stop-color="#9A7221"/>' +
            '</linearGradient>' +
            '<linearGradient id="' + p + '_MedalGreen" x1="0" y1="0" x2="0" y2="1">' +
              '<stop offset="0%" stop-color="#1E6045"/>' +
              '<stop offset="100%" stop-color="#0F3727"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<polygon points="24,56 36,56 30,92 22,84 14,92" fill="url(#' + p + '_MedalGold)" stroke="#9A7221" stroke-width="1"/>' +
          '<polygon points="44,56 56,56 66,92 58,84 50,92" fill="url(#' + p + '_MedalGold)" stroke="#9A7221" stroke-width="1"/>' +
          '<circle cx="40" cy="38" r="29" fill="url(#' + p + '_MedalGold)" stroke="#8F691D" stroke-width="1.6"/>' +
          '<circle cx="40" cy="38" r="23" fill="url(#' + p + '_MedalGreen)" stroke="#F6E19C" stroke-width="1.4"/>' +
          '<polygon points="40,21 44.6,31.5 56,32.7 47.4,40.3 49.8,51.5 40,45.8 30.2,51.5 32.6,40.3 24,32.7 35.4,31.5" fill="url(#' + p + '_MedalGold)"/>' +
        '</svg>';
    }

    function getTemplate2BgSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        return '' +
        '<svg class="bu-cert-bg-svg" width="1122" height="794" viewBox="0 0 1122 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            // Watermark halus bintang Islami di seluruh area dalam
            '<pattern id="' + p + '_T2Watermark" width="64" height="64" patternUnits="userSpaceOnUse">' +
              '<path d="M32 4 L40 24 L60 32 L40 40 L32 60 L24 40 L4 32 L24 24 Z" fill="none" stroke="#184D38" stroke-width="0.9" opacity="0.065"/>' +
              '<circle cx="32" cy="32" r="10" fill="none" stroke="#184D38" stroke-width="0.7" opacity="0.055"/>' +
            '</pattern>' +
            // Pola bingkai bintang geometris hijau penuh di sekeliling sisi
            '<pattern id="' + p + '_T2BorderPattern" width="38" height="38" patternUnits="userSpaceOnUse">' +
              '<rect width="38" height="38" fill="#174D38"/>' +
              '<polygon points="19,2 24,14 36,19 24,24 19,36 14,24 2,19 14,14" fill="#FFFFFF" opacity="0.92"/>' +
              '<polygon points="19,6 22.5,15.5 32,19 22.5,22.5 19,32 15.5,22.5 6,19 15.5,15.5" fill="#2A6D53"/>' +
              '<circle cx="19" cy="19" r="3.4" fill="#F2F6F4"/>' +
              '<circle cx="0" cy="0" r="3.2" fill="#E6EEEA"/>' +
              '<circle cx="38" cy="0" r="3.2" fill="#E6EEEA"/>' +
              '<circle cx="0" cy="38" r="3.2" fill="#E6EEEA"/>' +
              '<circle cx="38" cy="38" r="3.2" fill="#E6EEEA"/>' +
            '</pattern>' +
            // Clip path area dalam dengan sudut melengkung ke dalam (inverted corner notch)
            '<clipPath id="' + p + '_T2InnerClip">' +
              '<path d="M126 38 L996 38 Q996 108 1068 108 L1068 686 Q996 686 996 756 L126 756 Q126 686 54 686 L54 108 Q126 108 126 38 Z"/>' +
            '</clipPath>' +
          '</defs>' +
          // Dasar bingkai geometris hijau
          '<rect width="1122" height="794" fill="url(#' + p + '_T2BorderPattern)"/>' +
          // Bidang putih dalam + watermark bintang lembut
          '<path d="M126 38 L996 38 Q996 108 1068 108 L1068 686 Q996 686 996 756 L126 756 Q126 686 54 686 L54 108 Q126 108 126 38 Z" fill="#FFFFFF"/>' +
          '<rect width="1122" height="794" fill="url(#' + p + '_T2Watermark)" clip-path="url(#' + p + '_T2InnerClip)"/>' +
          // Garis pinggir dalam ganda elegan
          '<path d="M126 38 L996 38 Q996 108 1068 108 L1068 686 Q996 686 996 756 L126 756 Q126 686 54 686 L54 108 Q126 108 126 38 Z" fill="none" stroke="#184D38" stroke-width="2.6"/>' +
          '<path d="M134 48 L988 48 Q988 118 1058 118 L1058 676 Q988 676 988 746 L134 746 Q134 676 64 676 L64 118 Q134 118 134 48 Z" fill="none" stroke="#9DB9AC" stroke-width="1.2"/>' +
          // Ornamen garis vertikal + belah ketupat sisi KIRI
          '<g stroke="#184D38" fill="#184D38">' +
            '<line x1="48" y1="210" x2="48" y2="584" stroke-width="1.4"/>' +
            '<circle cx="48" cy="204" r="3"/>' +
            '<circle cx="48" cy="590" r="3"/>' +
            '<rect x="44" y="290" width="8" height="44" rx="2" fill="#2A6D53"/>' +
            '<rect x="44" y="460" width="8" height="44" rx="2" fill="#2A6D53"/>' +
            '<polygon points="48,370 68,397 48,424 28,397" fill="#174D38" stroke="#FFFFFF" stroke-width="2"/>' +
            '<circle cx="48" cy="397" r="4.5" fill="#FFFFFF"/>' +
          '</g>' +
          // Ornamen garis vertikal + belah ketupat sisi KANAN
          '<g stroke="#184D38" fill="#184D38">' +
            '<line x1="1074" y1="210" x2="1074" y2="584" stroke-width="1.4"/>' +
            '<circle cx="1074" cy="204" r="3"/>' +
            '<circle cx="1074" cy="590" r="3"/>' +
            '<rect x="1070" y="290" width="8" height="44" rx="2" fill="#2A6D53"/>' +
            '<rect x="1070" y="460" width="8" height="44" rx="2" fill="#2A6D53"/>' +
            '<polygon points="1074,370 1094,397 1074,424 1054,397" fill="#174D38" stroke="#FFFFFF" stroke-width="2"/>' +
            '<circle cx="1074" cy="397" r="4.5" fill="#FFFFFF"/>' +
          '</g>' +
        '</svg>';
    }

    function getTemplate3BgSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        // Satu sudut barok emas + lengkungan biru royal, dicerminkan 4x agar 100% simetris
        var cornerGroup = '' +
            // Lengkungan biru royal klasik di sudut luar
            '<path d="M22 22 C44 26 62 34 72 52 C52 56 36 44 22 22 Z" fill="url(#' + p + '_T3Blue)"/>' +
            '<path d="M28 58 C42 46 58 44 74 48 C58 64 46 72 30 78 Z" fill="url(#' + p + '_T3Blue)"/>' +
            '<path d="M26 254 C18 164 28 96 64 60 C102 24 174 18 258 26 C244 44 222 52 192 50 C134 46 92 64 70 94 C48 124 44 184 54 228 C48 242 38 250 26 254 Z" fill="url(#' + p + '_T3Blue)"/>' +
            '<path d="M40 236 C34 166 42 108 72 76 C104 44 164 38 238 42" fill="none" stroke="#FCF9F0" stroke-width="2.2" opacity="0.88"/>' +
            // Ukiran barok emas klasik di dalam sudut
            '<g fill="url(#' + p + '_T3Gold)" stroke="#9A7422" stroke-width="0.9">' +
              // Kelopak utama diagonal menghadap ke tengah
              '<path d="M96 96 C116 86 144 96 164 126 C142 134 114 124 96 96 Z"/>' +
              '<path d="M96 96 C86 116 96 144 126 164 C134 142 124 114 96 96 Z"/>' +
              '<path d="M114 114 C136 112 162 128 176 162 C142 160 120 142 114 114 Z" fill="url(#' + p + '_T3GoldSoft)"/>' +
              '<path d="M114 114 C112 136 128 162 162 176 C160 142 142 120 114 114 Z" fill="url(#' + p + '_T3GoldSoft)"/>' +
              '<ellipse cx="136" cy="136" rx="14" ry="8" transform="rotate(45 136 136)" fill="#F7E8B5" stroke="#9E7621" stroke-width="1"/>' +
              // Sulur atas menjalar ke kanan
              '<path d="M74 86 C86 58 122 50 162 56 C188 60 206 72 214 90 C200 84 184 82 168 90 C152 98 142 84 124 80 C106 76 88 80 74 86 Z"/>' +
              '<path d="M188 62 C208 56 232 62 242 80 C248 92 242 108 228 112 C216 115 204 106 206 95 C208 86 218 84 224 90 C228 94 225 102 218 102" fill="none" stroke="url(#' + p + '_T3Gold)" stroke-width="4.2" stroke-linecap="round"/>' +
              '<path d="M150 68 C166 78 182 96 176 118 C170 134 152 136 146 126" fill="none" stroke="#B68B2D" stroke-width="2.4" stroke-linecap="round"/>' +
              // Sulur kiri menjalar ke bawah
              '<path d="M86 74 C58 86 50 122 56 162 C60 188 72 206 90 214 C84 200 82 184 90 168 C98 152 84 142 80 124 C76 106 80 88 86 74 Z"/>' +
              '<path d="M62 188 C56 208 62 232 80 242 C92 248 108 242 112 228 C115 216 106 204 95 206 C86 208 84 218 90 224 C94 228 102 225 102 218" fill="none" stroke="url(#' + p + '_T3Gold)" stroke-width="4.2" stroke-linecap="round"/>' +
              '<path d="M68 150 C78 166 96 182 118 176 C134 170 136 152 126 146" fill="none" stroke="#B68B2D" stroke-width="2.4" stroke-linecap="round"/>' +
              // Daun aksen mengkilap
              '<circle cx="96" cy="96" r="7.5" fill="#F8EBBE" stroke="#9A7422" stroke-width="1.2"/>' +
              '<path d="M168 168 C176 158 190 156 198 162 C192 174 180 180 168 168 Z"/>' +
              '<path d="M126 176 C138 172 152 178 158 190 C146 194 134 188 126 176 Z"/>' +
              '<path d="M176 126 C172 138 178 152 190 158 C194 146 188 134 176 126 Z"/>' +
            '</g>';

        var sideScroll = '' +
            '<g fill="url(#' + p + '_T3Gold)" stroke="#9A7422" stroke-width="0.75">' +
              '<path d="M64 316 C78 328 84 344 74 358 C66 368 58 360 64 350 C70 342 74 334 64 316 Z"/>' +
              '<path d="M64 478 C78 466 84 450 74 436 C66 426 58 434 64 444 C70 452 74 460 64 478 Z"/>' +
              '<path d="M64 360 C82 366 94 380 94 397 C94 414 82 428 64 434 C76 422 80 410 74 397 C80 384 76 372 64 360 Z"/>' +
              '<polygon points="64,386 78,397 64,408 54,397" fill="#F5E4A4" stroke="#9A7422" stroke-width="1"/>' +
              '<circle cx="88" cy="397" r="3.5" fill="#C99E3D"/>' +
              '<circle cx="78" cy="368" r="2.5" fill="#DFC06B"/>' +
              '<circle cx="78" cy="426" r="2.5" fill="#DFC06B"/>' +
            '</g>';

        return '' +
        '<svg class="bu-cert-bg-svg" width="1122" height="794" viewBox="0 0 1122 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<linearGradient id="' + p + '_T3Gold" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#F2DC8E"/>' +
              '<stop offset="42%" stop-color="#CCA041"/>' +
              '<stop offset="75%" stop-color="#E4C46D"/>' +
              '<stop offset="100%" stop-color="#9A7320"/>' +
            '</linearGradient>' +
            '<linearGradient id="' + p + '_T3GoldSoft" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#F7E9B8"/>' +
              '<stop offset="55%" stop-color="#D7AF52"/>' +
              '<stop offset="100%" stop-color="#AC832A"/>' +
            '</linearGradient>' +
            '<linearGradient id="' + p + '_T3Blue" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#2450A3"/>' +
              '<stop offset="55%" stop-color="#193B7E"/>' +
              '<stop offset="100%" stop-color="#10295B"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<rect width="1122" height="794" fill="#FCF9F0"/>' +
          // Bingkai garis ganda emas di sisi-sisi
          '<rect x="54" y="54" width="1014" height="686" fill="none" stroke="url(#' + p + '_T3Gold)" stroke-width="2.4"/>' +
          '<rect x="61" y="61" width="1000" height="672" fill="none" stroke="#DEC171" stroke-width="1"/>' +
          // Ornamen sulur vertikal sisi kiri & kanan
          sideScroll +
          '<g transform="translate(1122,0) scale(-1,1)">' + sideScroll + '</g>' +
          // 4 sudut barok emas + lengkungan biru royal simetris
          '<g>' + cornerGroup + '</g>' +
          '<g transform="translate(1122,0) scale(-1,1)">' + cornerGroup + '</g>' +
          '<g transform="translate(0,794) scale(1,-1)">' + cornerGroup + '</g>' +
          '<g transform="translate(1122,794) scale(-1,-1)">' + cornerGroup + '</g>' +
        '</svg>';
    }

    function getTemplate3DividerSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        return '' +
        '<svg class="bu-cert-t3-divider-svg" width="520" height="22" viewBox="0 0 520 22" xmlns="http://www.w3.org/2000/svg">' +
          '<line x1="0" y1="11" x2="212" y2="11" stroke="#C59B3E" stroke-width="1.6"/>' +
          '<line x1="308" y1="11" x2="520" y2="11" stroke="#C59B3E" stroke-width="1.6"/>' +
          '<line x1="244" y1="11" x2="276" y2="11" stroke="#C59B3E" stroke-width="1.2"/>' +
          '<g fill="#C59B3E" stroke="#9B7421" stroke-width="0.6">' +
            '<path d="M214 11 C222 4 232 4 238 11 C232 18 222 18 214 11 Z"/>' +
            '<circle cx="238" cy="6" r="2.2"/>' +
            '<circle cx="238" cy="16" r="2.2"/>' +
            '<path d="M306 11 C298 4 288 4 282 11 C288 18 298 18 306 11 Z"/>' +
            '<circle cx="282" cy="6" r="2.2"/>' +
            '<circle cx="282" cy="16" r="2.2"/>' +
            '<polygon points="260,6 266,11 260,16 254,11" fill="#E3C269"/>' +
          '</g>' +
        '</svg>';
    }

    function getTemplate4BgSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        var leafArt = '' +
            '<g fill="none" stroke="#DFC06B" stroke-width="1.25" stroke-linecap="round" opacity="0.92">' +
              // Ranting & daun atas
              '<path d="M0 375 C28 360 44 330 62 292"/>' +
              '<path d="M62 292 C52 260 66 232 82 218 C92 240 88 274 62 292 Z"/>' +
              '<path d="M62 292 C72 268 78 244 82 218"/>' +
              '<path d="M44 332 C22 308 16 276 26 254 C46 272 52 304 44 332 Z"/>' +
              '<path d="M44 332 C36 304 30 280 26 254"/>' +
              // Daun tengah kanan
              '<path d="M48 348 C68 332 94 334 106 350 C92 368 68 368 48 348 Z"/>' +
              '<path d="M48 348 C72 346 90 348 106 350"/>' +
              // Ranting & daun bawah menjuntai
              '<path d="M46 352 C52 396 64 434 92 482"/>' +
              '<path d="M62 394 C86 404 102 426 98 468 C74 456 58 426 62 394 Z"/>' +
              '<path d="M62 394 C78 424 88 446 98 468"/>' +
              '<path d="M46 376 C22 388 10 412 14 438 C36 428 48 404 46 376 Z"/>' +
              '<path d="M46 376 C32 402 22 420 14 438"/>' +
            '</g>';

        var waveRibbon = '' +
            '<path d="M778 0 C852 54 912 118 982 178 C1032 220 1078 242 1122 246 L1122 0 Z" fill="#1F346B"/>' +
            '<path d="M812 0 C888 58 948 122 1018 168 C1058 194 1092 204 1122 206 L1122 0 Z" fill="#2A4485" opacity="0.72"/>' +
            '<path d="M792 0 C868 58 936 130 1014 176 C1058 202 1094 210 1122 212 L1122 192 C1088 188 1052 178 1012 152 C944 108 884 48 824 0 Z" fill="url(#' + p + '_T4Gold)"/>' +
            '<path d="M884 0 C946 42 1012 88 1122 106 L1122 92 C1022 76 960 34 908 0 Z" fill="url(#' + p + '_T4Gold)" opacity="0.92"/>' +
            '<path d="M962 0 C1018 32 1068 48 1122 52 L1122 0 Z" fill="#132350" opacity="0.75"/>';

        return '' +
        '<svg class="bu-cert-bg-svg" width="1122" height="794" viewBox="0 0 1122 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<radialGradient id="' + p + '_T4NavyBg" cx="50%" cy="46%" r="68%">' +
              '<stop offset="0%" stop-color="#172D64"/>' +
              '<stop offset="55%" stop-color="#0D1C44"/>' +
              '<stop offset="100%" stop-color="#060F2A"/>' +
            '</radialGradient>' +
            '<linearGradient id="' + p + '_T4Gold" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#F8E59D"/>' +
              '<stop offset="45%" stop-color="#D4AA47"/>' +
              '<stop offset="78%" stop-color="#F0D47A"/>' +
              '<stop offset="100%" stop-color="#A67D24"/>' +
            '</linearGradient>' +
            '<linearGradient id="' + p + '_T4Bracket" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#FCEB9F"/>' +
              '<stop offset="50%" stop-color="#D8AF4B"/>' +
              '<stop offset="100%" stop-color="#B08427"/>' +
            '</linearGradient>' +
          '</defs>' +
          // Dasar Navy Royal
          '<rect width="1122" height="794" fill="url(#' + p + '_T4NavyBg)"/>' +
          // Watermark halus perisai + karangan daun salam di tengah
          '<g opacity="0.11" transform="translate(561,395)">' +
            '<path d="M0 -180 L130 -145 L130 -15 C130 92 68 158 0 198 C-68 158 -130 92 -130 -15 L-130 -145 Z" fill="#6F8CD4" stroke="#9CB5EC" stroke-width="4"/>' +
            '<path d="M0 -158 L108 -128 L108 -18 C108 74 56 132 0 168 C-56 132 -108 74 -108 -18 L-108 -128 Z" fill="none" stroke="#B7CBFA" stroke-width="2"/>' +
            '<path d="M-148 148 C-214 78 -226 -42 -176 -142" fill="none" stroke="#A8BFF2" stroke-width="5" stroke-linecap="round"/>' +
            '<path d="M148 148 C214 78 226 -42 176 -142" fill="none" stroke="#A8BFF2" stroke-width="5" stroke-linecap="round"/>' +
            '<g fill="#9BB4EB">' +
              '<ellipse cx="-186" cy="-98" rx="18" ry="8" transform="rotate(-35 -186 -98)"/>' +
              '<ellipse cx="-198" cy="-42" rx="19" ry="8" transform="rotate(-15 -198 -42)"/>' +
              '<ellipse cx="-198" cy="18" rx="19" ry="8" transform="rotate(10 -198 18)"/>' +
              '<ellipse cx="-184" cy="76" rx="19" ry="8" transform="rotate(30 -184 76)"/>' +
              '<ellipse cx="-156" cy="128" rx="18" ry="8" transform="rotate(48 -156 128)"/>' +
              '<ellipse cx="186" cy="-98" rx="18" ry="8" transform="rotate(35 186 -98)"/>' +
              '<ellipse cx="198" cy="-42" rx="19" ry="8" transform="rotate(15 198 -42)"/>' +
              '<ellipse cx="198" cy="18" rx="19" ry="8" transform="rotate(-10 198 18)"/>' +
              '<ellipse cx="184" cy="76" rx="19" ry="8" transform="rotate(-30 184 76)"/>' +
              '<ellipse cx="156" cy="128" rx="18" ry="8" transform="rotate(-48 156 128)"/>' +
            '</g>' +
          '</g>' +
          // Bingkai garis emas utama
          '<rect x="58" y="64" width="1006" height="666" fill="none" stroke="url(#' + p + '_T4Gold)" stroke-width="2.2"/>' +
          // Siku emas tebal kiri-atas & kanan-bawah
          '<polygon points="44,50 152,50 152,78 74,78 74,158 44,158" fill="url(#' + p + '_T4Bracket)"/>' +
          '<polygon points="1078,744 970,744 970,716 1048,716 1048,636 1078,636" fill="url(#' + p + '_T4Bracket)"/>' +
          // Gelombang pita sutra navy-emas kanan-atas & kiri-bawah
          '<g>' + waveRibbon + '</g>' +
          '<g transform="translate(1122,794) scale(-1,-1)">' + waveRibbon + '</g>' +
          // Ranting daun garis emas kiri & kanan
          '<g transform="translate(0,40)">' + leafArt + '</g>' +
          '<g transform="translate(1122,95) scale(-1,1)">' + leafArt + '</g>' +
        '</svg>';
    }

    function getTemplate4SwirlSvg(isRight) {
        return '<svg class="bu-cert-t4-swirl' + (isRight ? ' is-right' : '') + '" width="78" height="22" viewBox="0 0 78 22" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M74 11 C58 11 50 4 38 7 C28 9 24 17 14 15 C6 13 4 5 11 4 C16 3 18 9 13 11" fill="none" stroke="#DFC06B" stroke-width="1.5" stroke-linecap="round"/>' +
          '<path d="M62 11 C54 17 44 18 36 13" fill="none" stroke="#DFC06B" stroke-width="1.2" stroke-linecap="round"/>' +
          '<circle cx="74" cy="11" r="2" fill="#F2D77E"/>' +
        '</svg>';
    }

    function getTemplate4MedalSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        return '' +
        '<svg width="78" height="90" viewBox="0 0 96 112" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<radialGradient id="' + p + '_T4Seal" cx="42%" cy="38%" r="62%">' +
              '<stop offset="0%" stop-color="#FFF2B8"/>' +
              '<stop offset="38%" stop-color="#E5BE5C"/>' +
              '<stop offset="72%" stop-color="#BA8E2E"/>' +
              '<stop offset="100%" stop-color="#F2D67B"/>' +
            '</radialGradient>' +
            '<linearGradient id="' + p + '_T4Rib" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#F7E197"/>' +
              '<stop offset="50%" stop-color="#C89B39"/>' +
              '<stop offset="100%" stop-color="#9A711D"/>' +
            '</linearGradient>' +
          '</defs>' +
          // Pita bawah medali emas
          '<polygon points="28,68 45,68 37,108 27,98 15,107" fill="url(#' + p + '_T4Rib)" stroke="#8F6719" stroke-width="1"/>' +
          '<polygon points="51,68 68,68 81,107 69,98 59,108" fill="url(#' + p + '_T4Rib)" stroke="#8F6719" stroke-width="1"/>' +
          // Tepi bergigi 12 kelopak medali
          '<g fill="url(#' + p + '_T4Rib)" stroke="#9C7320" stroke-width="0.8">' +
            '<circle cx="48" cy="12" r="9"/><circle cx="65" cy="16" r="9"/><circle cx="77" cy="29" r="9"/>' +
            '<circle cx="81" cy="46" r="9"/><circle cx="77" cy="63" r="9"/><circle cx="65" cy="75" r="9"/>' +
            '<circle cx="48" cy="79" r="9"/><circle cx="31" cy="75" r="9"/><circle cx="19" cy="63" r="9"/>' +
            '<circle cx="15" cy="46" r="9"/><circle cx="19" cy="29" r="9"/><circle cx="31" cy="16" r="9"/>' +
          '</g>' +
          '<circle cx="48" cy="46" r="32" fill="url(#' + p + '_T4Seal)" stroke="#FFF0B2" stroke-width="1.6"/>' +
          // Efek sinar metalik tipis
          '<g stroke="#FFF4C2" stroke-width="1.2" opacity="0.45">' +
            '<line x1="48" y1="18" x2="48" y2="74"/><line x1="20" y1="46" x2="76" y2="46"/>' +
            '<line x1="28" y1="26" x2="68" y2="66"/><line x1="68" y1="26" x2="28" y2="66"/>' +
          '</g>' +
          '<circle cx="48" cy="46" r="24" fill="none" stroke="#9B721F" stroke-width="1.3" opacity="0.7"/>' +
          '<circle cx="48" cy="46" r="21" fill="none" stroke="#FFF2B8" stroke-width="1" opacity="0.7"/>' +
        '</svg>';
    }

    function getTemplate5BgSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        return '' +
        '<svg class="bu-cert-bg-svg" width="1122" height="794" viewBox="0 0 1122 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<linearGradient id="' + p + '_T5Purple" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#4B3B8A"/>' +
              '<stop offset="55%" stop-color="#3A2B6F"/>' +
              '<stop offset="100%" stop-color="#2D205A"/>' +
            '</linearGradient>' +
            '<linearGradient id="' + p + '_T5Blue" x1="0" y1="1" x2="1" y2="0">' +
              '<stop offset="0%" stop-color="#4274C4"/>' +
              '<stop offset="100%" stop-color="#6195DE"/>' +
            '</linearGradient>' +
            '<linearGradient id="' + p + '_T5SoftPill" x1="0" y1="1" x2="1" y2="0">' +
              '<stop offset="0%" stop-color="#8CB2E8" stop-opacity="0.72"/>' +
              '<stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.96"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<rect width="1122" height="794" fill="#FFFFFF"/>' +
          // -------- ORNAMEN GEOMETRIS KIRI --------
          '<polygon points="0,0 14,0 198,794 0,794" fill="url(#' + p + '_T5Purple)"/>' +
          // Lingkaran halus dekorasi kiri
          '<circle cx="52" cy="390" r="108" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity="0.28"/>' +
          '<circle cx="52" cy="390" r="92" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.32"/>' +
          '<circle cx="52" cy="390" r="76" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.36"/>' +
          // Kapsul diagonal kiri (sudut -45deg)
          '<g transform="rotate(-45 80 420)">' +
            '<rect x="-90" y="135" width="230" height="24" rx="12" fill="url(#' + p + '_T5Blue)"/>' +
            '<rect x="-40" y="170" width="160" height="18" rx="9" fill="#5D4BA0"/>' +
            '<rect x="-120" y="295" width="330" height="82" rx="41" fill="url(#' + p + '_T5Blue)"/>' +
            '<rect x="-70" y="425" width="290" height="56" rx="28" fill="#5386D3"/>' +
            '<rect x="-120" y="515" width="240" height="34" rx="17" fill="url(#' + p + '_T5SoftPill)"/>' +
            '<rect x="-50" y="575" width="250" height="64" rx="32" fill="#4C7EC9"/>' +
          '</g>' +
          '<circle cx="48" cy="378" r="38" fill="#5A90DB" opacity="0.72"/>' +
          '<circle cx="46" cy="654" r="76" fill="#4E82CE" opacity="0.88"/>' +
          '<circle cx="118" cy="708" r="46" fill="#5F94DF" opacity="0.85"/>' +
          '<circle cx="38" cy="186" r="42" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity="0.5"/>' +
          '<circle cx="38" cy="186" r="31" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.45"/>' +
          '<circle cx="38" cy="186" r="20" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.4"/>' +
          // Lingkaran konsentris halus bawah-kiri
          '<circle cx="112" cy="598" r="96" fill="none" stroke="#CBD5E1" stroke-width="1.1" opacity="0.45"/>' +
          '<circle cx="112" cy="598" r="72" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity="0.45"/>' +
          // -------- ORNAMEN GEOMETRIS KANAN (tetap rapi di margin kanan, tidak menyentuh teks tengah) --------
          '<polygon points="942,0 1122,0 1122,794 1102,794" fill="url(#' + p + '_T5Purple)"/>' +
          '<circle cx="1064" cy="116" r="132" fill="none" stroke="#CBD5E1" stroke-width="1.1" opacity="0.45"/>' +
          '<circle cx="1064" cy="116" r="108" fill="none" stroke="#FFFFFF" stroke-width="1.1" opacity="0.35"/>' +
          '<circle cx="1076" cy="408" r="84" fill="none" stroke="#FFFFFF" stroke-width="1.1" opacity="0.42"/>' +
          '<circle cx="1076" cy="408" r="68" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.38"/>' +
          '<circle cx="1076" cy="408" r="52" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.35"/>' +
          // Kapsul diagonal kanan (sudut -45deg, digeser ke kanan agar area teks tengah lapang)
          '<g transform="rotate(-45 1085 390)">' +
            '<rect x="1030" y="95" width="280" height="68" rx="34" fill="url(#' + p + '_T5Blue)"/>' +
            '<rect x="1065" y="180" width="240" height="34" rx="17" fill="url(#' + p + '_T5SoftPill)"/>' +
            '<rect x="985" y="232" width="280" height="52" rx="26" fill="#4B7EC9"/>' +
            '<rect x="1000" y="352" width="290" height="78" rx="39" fill="url(#' + p + '_T5Blue)"/>' +
            '<rect x="1030" y="460" width="220" height="32" rx="16" fill="#5D4BA0"/>' +
            '<rect x="955" y="508" width="250" height="42" rx="21" fill="#5386D3"/>' +
            '<rect x="975" y="574" width="200" height="20" rx="10" fill="#473884"/>' +
          '</g>' +
          '<circle cx="1066" cy="410" r="44" fill="#5A90DB" opacity="0.72"/>' +
          '<circle cx="964" cy="744" r="22" fill="#558AD6"/>' +
          '<circle cx="1064" cy="642" r="56" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity="0.5"/>' +
          '<circle cx="1064" cy="642" r="42" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.45"/>' +
          '<circle cx="1064" cy="642" r="28" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.4"/>' +
        '</svg>';
    }

    function getTemplate6BgSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        // Satu set ornamen sudut atas-kiri (kubah teal + pola bintang + mandala + 2 lentera gantung), dicerminkan untuk kanan-atas
        var topArchLeft = '' +
            // Mandala kelopak halus mengintip dari balik kubah
            '<g transform="translate(274,10)" fill="none" stroke="#7E9184" stroke-width="1.35" opacity="0.88">' +
              '<circle cx="0" cy="0" r="44"/>' +
              '<circle cx="0" cy="0" r="32"/>' +
              '<circle cx="0" cy="0" r="20"/>' +
              '<g stroke-width="1.2">' +
                '<path d="M-92 0 C-74 36 -44 52 0 52 C44 52 74 36 92 0"/>' +
                '<path d="M-76 28 C-56 68 -24 88 0 98 C24 88 56 68 76 28"/>' +
                '<path d="M-54 10 C-46 46 -28 72 0 84 C28 72 46 46 54 10"/>' +
                '<path d="M-82 0 L-62 44 M-56 20 L-36 74 M-26 32 L-14 88 M0 32 L0 96 M26 32 L14 88 M56 20 L36 74 M82 0 L62 44"/>' +
              '</g>' +
              '<g fill="#7E9184" opacity="0.32">' +
                '<ellipse cx="-48" cy="48" rx="14" ry="7" transform="rotate(-45 -48 48)"/>' +
                '<ellipse cx="0" cy="64" rx="14" ry="7" transform="rotate(90 0 64)"/>' +
                '<ellipse cx="48" cy="48" rx="14" ry="7" transform="rotate(45 48 48)"/>' +
              '</g>' +
            '</g>' +
            // Lentera gantung garis tipis kiri (besar + kecil)
            '<g stroke="#7A8D81" fill="none" stroke-width="1.35" stroke-linecap="round">' +
              // Tali & bintang
              '<line x1="46" y1="158" x2="46" y2="236"/>' +
              '<line x1="138" y1="126" x2="138" y2="178"/>' +
              '<line x1="94" y1="142" x2="94" y2="244" stroke-width="0.9" opacity="0.7"/>' +
              '<polygon points="94,244 97,251 104,251 98,255 100,262 94,258 88,262 90,255 84,251 91,251" fill="#FCFBF6" stroke="#7A8D81" stroke-width="1.1"/>' +
              // Lentera gantung BESAR
              '<circle cx="46" cy="240" r="4"/>' +
              '<path d="M22 268 Q46 244 70 268 Z" fill="#FCFBF6"/>' +
              '<rect x="18" y="268" width="56" height="6" rx="2" fill="#FCFBF6"/>' +
              '<rect x="20" y="274" width="52" height="58" fill="#FCFBF6"/>' +
              '<path d="M28 332 L28 288 Q46 274 64 288 L64 332" stroke-width="1.2"/>' +
              '<path d="M36 286 L56 322 M56 286 L36 322 M28 304 L64 304" stroke-width="0.85" opacity="0.7"/>' +
              '<path d="M18 332 L74 332 L62 356 Q46 372 30 356 Z" fill="#FCFBF6"/>' +
              '<line x1="46" y1="364" x2="46" y2="378"/>' +
              // Lentera gantung KECIL
              '<circle cx="138" cy="182" r="3"/>' +
              '<path d="M122 200 Q138 184 154 200 Z" fill="#FCFBF6"/>' +
              '<rect x="120" y="200" width="36" height="44" fill="#FCFBF6"/>' +
              '<path d="M126 244 L126 212 Q138 202 150 212 L150 244"/>' +
              '<path d="M120 244 L156 244 L148 258 Q138 268 128 258 Z" fill="#FCFBF6"/>' +
              '<line x1="138" y1="264" x2="138" y2="274"/>' +
            '</g>' +
            // Kubah bertingkat hijau toska gelap + pola bintang + lis emas
            '<path d="M0 0 L262 0 C244 48 206 78 158 88 L158 138 C98 144 44 166 0 208 Z" fill="#0F2629"/>' +
            '<path d="M0 0 L226 0 C208 38 172 62 128 70 L128 112 C80 118 36 138 0 174 Z" fill="url(#' + p + '_T6StarPat)"/>' +
            '<path d="M226 0 C208 38 172 62 128 70 L128 112 C80 118 36 138 0 174" fill="none" stroke="#DFD096" stroke-width="2.2"/>' +
            '<path d="M262 0 C244 48 206 78 158 88 L158 138 C98 144 44 166 0 208" fill="none" stroke="#DFD096" stroke-width="3.2"/>';

        // Lentera cat air hijau-emas di sudut bawah-kiri, dicerminkan untuk kanan-bawah
        var bottomLanternLeft = '' +
            '<g transform="translate(18,548)">' +
              // Sapuan cat air sage lembut di belakang lentera
              '<circle cx="66" cy="148" r="82" fill="#D4DDD7" opacity="0.52"/>' +
              '<circle cx="122" cy="182" r="58" fill="#DCE4DE" opacity="0.48"/>' +
              '<circle cx="34" cy="196" r="56" fill="#C7D4CD" opacity="0.45"/>' +
              // Cincin & puncak lentera
              '<circle cx="66" cy="14" r="7" fill="none" stroke="#123438" stroke-width="3.2"/>' +
              '<path d="M56 22 Q66 14 76 22 L72 34 L60 34 Z" fill="#123438"/>' +
              // Kubah atas lentera
              '<path d="M24 88 C28 46 48 32 66 32 C84 32 104 46 108 88 Z" fill="url(#' + p + '_T6LanternTeal)" stroke="#0D2528" stroke-width="2"/>' +
              '<path d="M36 86 C40 54 52 40 66 40 C80 40 92 54 96 86" fill="none" stroke="#80B3B0" stroke-width="1.2" opacity="0.6"/>' +
              '<rect x="16" y="86" width="100" height="12" rx="4" fill="#102C30" stroke="#0B1E21" stroke-width="1.6"/>' +
              // Badan kaca lentera bercahaya emas hangat
              '<rect x="22" y="98" width="88" height="114" fill="#102D31" stroke="#0B1E21" stroke-width="2"/>' +
              // 3 panel kaca bercahaya
              '<path d="M28 206 L28 124 Q36 108 44 124 L44 206 Z" fill="url(#' + p + '_T6Glow)"/>' +
              '<path d="M49 206 L49 118 Q66 102 83 118 L83 206 Z" fill="url(#' + p + '_T6Glow)"/>' +
              '<path d="M88 206 L88 124 Q96 108 104 124 L104 206 Z" fill="url(#' + p + '_T6Glow)"/>' +
              // Bayangan bukit/arsiran lembut di dasar kaca
              '<path d="M28 206 L28 176 Q48 164 66 180 Q84 166 104 178 L104 206 Z" fill="#1F585C" opacity="0.52"/>' +
              // Kisi tipis kaca
              '<path d="M49 156 L83 156 M66 112 L66 206" stroke="#123438" stroke-width="1.3" opacity="0.55"/>' +
              // Alas bawah lentera
              '<rect x="16" y="212" width="100" height="12" rx="3" fill="#0F2A2D" stroke="#091B1D" stroke-width="1.6"/>' +
              '<rect x="22" y="224" width="88" height="7" rx="2" fill="#1B484D"/>' +
            '</g>';

        return '' +
        '<svg class="bu-cert-bg-svg" width="1122" height="794" viewBox="0 0 1122 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<pattern id="' + p + '_T6StarPat" width="44" height="44" patternUnits="userSpaceOnUse">' +
              '<rect width="44" height="44" fill="#1F4A4D"/>' +
              '<polygon points="22,2 27,15 40,22 27,29 22,42 17,29 4,22 17,15" fill="none" stroke="#538282" stroke-width="1.2" opacity="0.75"/>' +
              '<polygon points="22,8 26,18 36,22 26,26 22,36 18,26 8,22 18,18" fill="none" stroke="#75A3A1" stroke-width="0.9" opacity="0.6"/>' +
              '<line x1="0" y1="0" x2="44" y2="44" stroke="#3B6B6D" stroke-width="0.7" opacity="0.5"/>' +
              '<line x1="44" y1="0" x2="0" y2="44" stroke="#3B6B6D" stroke-width="0.7" opacity="0.5"/>' +
            '</pattern>' +
            '<linearGradient id="' + p + '_T6LanternTeal" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#276267"/>' +
              '<stop offset="55%" stop-color="#143D41"/>' +
              '<stop offset="100%" stop-color="#0B2326"/>' +
            '</linearGradient>' +
            '<radialGradient id="' + p + '_T6Glow" cx="50%" cy="42%" r="65%">' +
              '<stop offset="0%" stop-color="#FFF7C8"/>' +
              '<stop offset="55%" stop-color="#F0D889"/>' +
              '<stop offset="100%" stop-color="#8BB1A9"/>' +
            '</radialGradient>' +
          '</defs>' +
          '<rect width="1122" height="794" fill="#FCFBF6"/>' +
          // Kubah, mandala, dan lentera gantung atas (kiri & kanan simetris)
          '<g>' + topArchLeft + '</g>' +
          '<g transform="translate(1122,0) scale(-1,1)">' + topArchLeft + '</g>' +
          // Lentera cat air bawah (kiri & kanan simetris)
          '<g>' + bottomLanternLeft + '</g>' +
          '<g transform="translate(1122,0) scale(-1,1)">' + bottomLanternLeft + '</g>' +
        '</svg>';
    }

    function getTemplate6MedalSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        return '' +
        '<svg width="82" height="82" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<radialGradient id="' + p + '_T6MedalGold" cx="44%" cy="42%" r="58%">' +
              '<stop offset="0%" stop-color="#FFF5C8"/>' +
              '<stop offset="40%" stop-color="#DFB868"/>' +
              '<stop offset="72%" stop-color="#B0843B"/>' +
              '<stop offset="100%" stop-color="#EBD08A"/>' +
            '</radialGradient>' +
          '</defs>' +
          // Kelopak bergelombang 8 sudut hijau toska tua + lis emas tipis
          '<path d="M50 4 C58 4 64 13 72 16 C80 19 88 22 90 30 C92 38 89 44 92 50 C89 56 92 62 90 70 C88 78 80 81 72 84 C64 87 58 96 50 96 C42 96 36 87 28 84 C20 81 12 78 10 70 C8 62 11 56 8 50 C11 44 8 38 10 30 C12 22 20 19 28 16 C36 13 42 4 50 4 Z" fill="#2A5153" stroke="#DFC883" stroke-width="1.5"/>' +
          '<path d="M50 9 C57 9 62 17 69 20 C76 23 83 25 85 32 C87 39 84 44 87 50 C84 56 87 61 85 68 C83 75 76 77 69 80 C62 83 57 91 50 91 C43 91 38 83 31 80 C24 77 17 75 15 68 C13 61 16 56 13 50 C16 44 13 39 15 32 C17 25 24 23 31 20 C38 17 43 9 50 9 Z" fill="none" stroke="#E8D498" stroke-width="1.1" opacity="0.85"/>' +
          // Cakram emas metalik sunburst di tengah
          '<circle cx="50" cy="50" r="30" fill="url(#' + p + '_T6MedalGold)" stroke="#FFF0B8" stroke-width="1.6"/>' +
          '<g stroke="#FFF6D2" stroke-width="1.2" opacity="0.48">' +
            '<line x1="50" y1="22" x2="50" y2="78"/><line x1="22" y1="50" x2="78" y2="50"/>' +
            '<line x1="30" y1="30" x2="70" y2="70"/><line x1="70" y1="30" x2="30" y2="70"/>' +
          '</g>' +
          '<circle cx="50" cy="50" r="23" fill="none" stroke="#9B7228" stroke-width="1" opacity="0.65"/>' +
        '</svg>';
    }

    function getTemplate6SparkleSvg() {
        return '<svg class="bu-cert-t6-sparkle" width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z" fill="#DFC372"/>' +
        '</svg>';
    }

    function getTemplate7BgSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        var waveTopRight = '' +
            '<path d="M625 0 C678 68 746 108 824 94 C894 82 938 118 968 188 C1002 268 1044 334 1122 356 L1122 0 Z" fill="#4E3416"/>' +
            '<path d="M662 0 C714 66 778 96 854 84 C918 74 962 114 988 188 C1016 266 1054 328 1122 346 L1122 0 Z" fill="url(#' + p + '_T7Bronze)"/>' +
            '<path d="M662 0 C714 66 778 96 854 84 C918 74 962 114 988 188 C1016 266 1054 328 1122 346 L1122 0 Z" fill="url(#' + p + '_T7Dots)" opacity="0.55"/>' +
            '<path d="M742 0 C802 48 866 56 932 62 C994 68 1042 122 1068 202 C1086 258 1102 296 1122 312 L1122 0 Z" fill="url(#' + p + '_T7GoldWave)"/>' +
            '<path d="M846 0 C922 34 992 48 1052 102 C1086 132 1108 168 1122 204 L1122 0 Z" fill="#3F2910" opacity="0.82"/>' +
            '<path d="M926 0 C988 22 1048 54 1122 124 L1122 0 Z" fill="url(#' + p + '_T7Dots)" opacity="0.65"/>';

        return '' +
        '<svg class="bu-cert-bg-svg" width="1122" height="794" viewBox="0 0 1122 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<pattern id="' + p + '_T7Geo" width="66" height="66" patternUnits="userSpaceOnUse">' +
              '<path d="M33 4 L41 25 L62 33 L41 41 L33 62 L25 41 L4 33 L25 25 Z" fill="none" stroke="#C9A243" stroke-width="1" opacity="0.11"/>' +
              '<rect x="19" y="19" width="28" height="28" fill="none" stroke="#C9A243" stroke-width="0.8" opacity="0.09"/>' +
              '<circle cx="33" cy="33" r="6" fill="none" stroke="#C9A243" stroke-width="0.7" opacity="0.09"/>' +
            '</pattern>' +
            '<pattern id="' + p + '_T7Dots" width="8" height="8" patternUnits="userSpaceOnUse">' +
              '<circle cx="4" cy="4" r="1.4" fill="#F8E29B"/>' +
            '</pattern>' +
            '<linearGradient id="' + p + '_T7Bronze" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#8A612B"/>' +
              '<stop offset="48%" stop-color="#C89F45"/>' +
              '<stop offset="100%" stop-color="#5E3F1A"/>' +
            '</linearGradient>' +
            '<linearGradient id="' + p + '_T7GoldWave" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#F1D583"/>' +
              '<stop offset="50%" stop-color="#B98D36"/>' +
              '<stop offset="100%" stop-color="#765120"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<rect width="1122" height="794" fill="#FFFEFA"/>' +
          '<rect width="1122" height="794" fill="url(#' + p + '_T7Geo)"/>' +
          // Taburan kilau emas halus kiri & kanan
          '<g fill="#D8B24E" opacity="0.45">' +
            '<circle cx="118" cy="340" r="2.2"/><circle cx="136" cy="368" r="1.5"/><circle cx="96" cy="396" r="2.6"/><circle cx="152" cy="412" r="1.8"/>' +
            '<circle cx="122" cy="438" r="1.4"/><circle cx="164" cy="382" r="2"/><circle cx="108" cy="462" r="2.2"/><circle cx="144" cy="486" r="1.6"/>' +
            '<circle cx="984" cy="296" r="2.2"/><circle cx="1012" cy="332" r="1.7"/><circle cx="956" cy="348" r="2.4"/><circle cx="998" cy="378" r="1.5"/>' +
            '<circle cx="968" cy="412" r="2"/><circle cx="1024" cy="402" r="1.8"/><circle cx="944" cy="388" r="1.4"/>' +
          '</g>' +
          // Bingkai garis ganda emas
          '<rect x="78" y="64" width="966" height="666" fill="none" stroke="#DEC06B" stroke-width="1.2"/>' +
          '<rect x="88" y="74" width="946" height="646" fill="none" stroke="#BA9132" stroke-width="3.2"/>' +
          // Gelombang sutra perunggu-emas kanan-atas & kiri-bawah
          '<g>' + waveTopRight + '</g>' +
          '<g transform="translate(1122,794) scale(-1,-1)">' + waveTopRight + '</g>' +
        '</svg>';
    }

    function getTemplate7TrophySvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        return '' +
        '<svg width="86" height="72" viewBox="0 0 112 92" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<linearGradient id="' + p + '_T7Trophy" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#F6E299"/>' +
              '<stop offset="48%" stop-color="#C69A3B"/>' +
              '<stop offset="100%" stop-color="#76521E"/>' +
            '</linearGradient>' +
          '</defs>' +
          // Karangan daun salam kiri & kanan
          '<g fill="url(#' + p + '_T7Trophy)">' +
            '<path d="M44 76 C22 68 12 46 22 20" fill="none" stroke="#8F6726" stroke-width="2"/>' +
            '<path d="M68 76 C90 68 100 46 90 20" fill="none" stroke="#8F6726" stroke-width="2"/>' +
            '<ellipse cx="22" cy="28" rx="8" ry="3.5" transform="rotate(-35 22 28)"/>' +
            '<ellipse cx="18" cy="40" rx="8.5" ry="3.6" transform="rotate(-12 18 40)"/>' +
            '<ellipse cx="20" cy="53" rx="8.5" ry="3.6" transform="rotate(14 20 53)"/>' +
            '<ellipse cx="27" cy="65" rx="8" ry="3.5" transform="rotate(34 27 65)"/>' +
            '<ellipse cx="38" cy="73" rx="7.5" ry="3.2" transform="rotate(48 38 73)"/>' +
            '<ellipse cx="90" cy="28" rx="8" ry="3.5" transform="rotate(35 90 28)"/>' +
            '<ellipse cx="94" cy="40" rx="8.5" ry="3.6" transform="rotate(12 94 40)"/>' +
            '<ellipse cx="92" cy="53" rx="8.5" ry="3.6" transform="rotate(-14 92 53)"/>' +
            '<ellipse cx="85" cy="65" rx="8" ry="3.5" transform="rotate(-34 85 65)"/>' +
            '<ellipse cx="74" cy="73" rx="7.5" ry="3.2" transform="rotate(-48 74 73)"/>' +
          '</g>' +
          // Piala emas tengah
          '<path d="M40 24 L72 24 L68 48 C66 56 62 60 56 60 C50 60 46 56 44 48 Z" fill="url(#' + p + '_T7Trophy)" stroke="#7B5620" stroke-width="1"/>' +
          '<rect x="52.5" y="60" width="7" height="12" fill="url(#' + p + '_T7Trophy)"/>' +
          '<path d="M43 72 L69 72 L72 78 L40 78 Z" fill="url(#' + p + '_T7Trophy)" stroke="#7B5620" stroke-width="0.9"/>' +
        '</svg>';
    }

    function getTemplate8BgSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        function hexPoints(cx, cy, r) {
            var pts = [];
            for (var i = 0; i < 6; i++) {
                var a = (Math.PI / 3) * i;
                pts.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1));
            }
            return pts.join(' ');
        }
        return '' +
        '<svg class="bu-cert-bg-svg" width="1122" height="794" viewBox="0 0 1122 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<linearGradient id="' + p + '_T8HexBlue" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#3C6196"/>' +
              '<stop offset="55%" stop-color="#223B66"/>' +
              '<stop offset="100%" stop-color="#132342"/>' +
            '</linearGradient>' +
            '<pattern id="' + p + '_T8Hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
              '<line x1="0" y1="0" x2="0" y2="6" stroke="#3B598A" stroke-width="1.3" opacity="0.55"/>' +
            '</pattern>' +
            '<radialGradient id="' + p + '_T8Seal" cx="44%" cy="38%" r="62%">' +
              '<stop offset="0%" stop-color="#FFF4BE"/>' +
              '<stop offset="40%" stop-color="#E7C25D"/>' +
              '<stop offset="75%" stop-color="#B98D2D"/>' +
              '<stop offset="100%" stop-color="#F1D57A"/>' +
            '</radialGradient>' +
            '<linearGradient id="' + p + '_T8Rib" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#F6E198"/>' +
              '<stop offset="55%" stop-color="#CDA23F"/>' +
              '<stop offset="100%" stop-color="#9A721E"/>' +
            '</linearGradient>' +
          '</defs>' +
          // Bingkai tepi luar biru abu lembut + bidang putih utama
          '<rect width="1122" height="794" fill="#DCE4F2"/>' +
          '<rect x="28" y="28" width="1066" height="738" fill="#FFFFFF"/>' +
          // Watermark medali besar krem-emas lembut di tengah belakang
          '<g opacity="0.28" transform="translate(561,340)">' +
            '<polygon points="-78,125 -15,125 -52,295 -96,255 -148,292" fill="#EFE4C0"/>' +
            '<polygon points="15,125 78,125 148,292 96,255 52,295" fill="#EFE4C0"/>' +
            '<circle cx="0" cy="0" r="158" fill="#F6EED3" stroke="#E8D8A6" stroke-width="12" stroke-dasharray="18 8"/>' +
            '<circle cx="0" cy="0" r="126" fill="#FAF4DF" stroke="#E7D6A2" stroke-width="3"/>' +
          '</g>' +
          // Garis siku geometris bersilang kiri-atas & kanan-bawah
          '<g stroke="#3A598B" stroke-width="6.5" fill="none">' +
            '<path d="M28 54 L164 54 M52 38 L52 192"/>' +
            '<path d="M28 74 L132 74 M74 54 L74 138"/>' +
            '<path d="M1094 740 L958 740 M1070 756 L1070 602"/>' +
            '<path d="M1094 720 L990 720 M1048 740 L1048 656"/>' +
          '</g>' +
          // Kumpulan Heksagon Biru Baja Kanan-Atas
          '<g>' +
            '<polygon points="' + hexPoints(924, 18, 62) + '" fill="url(#' + p + '_T8HexBlue)"/>' +
            '<polygon points="' + hexPoints(822, 34, 34) + '" fill="#1C3156"/>' +
            '<polygon points="' + hexPoints(1042, 74, 78) + '" fill="url(#' + p + '_T8HexBlue)"/>' +
            '<polygon points="' + hexPoints(1062, 128, 36) + '" fill="url(#' + p + '_T8Hatch)"/>' +
            '<polygon points="' + hexPoints(926, 134, 34) + '" fill="#1B3054"/>' +
            '<polygon points="' + hexPoints(960, 146, 22) + '" fill="url(#' + p + '_T8Hatch)"/>' +
            '<polygon points="' + hexPoints(1028, 214, 54) + '" fill="url(#' + p + '_T8HexBlue)"/>' +
            '<polygon points="' + hexPoints(1056, 246, 30) + '" fill="url(#' + p + '_T8Hatch)"/>' +
            '<polygon points="' + hexPoints(1078, 314, 34) + '" fill="#1A2E52"/>' +
          '</g>' +
          // Kumpulan Heksagon Biru Baja Kiri-Bawah
          '<g>' +
            '<polygon points="' + hexPoints(44, 502, 34) + '" fill="#1A2E52"/>' +
            '<polygon points="' + hexPoints(92, 608, 56) + '" fill="url(#' + p + '_T8HexBlue)"/>' +
            '<polygon points="' + hexPoints(64, 578, 32) + '" fill="url(#' + p + '_T8Hatch)"/>' +
            '<polygon points="' + hexPoints(190, 668, 34) + '" fill="#1B3054"/>' +
            '<polygon points="' + hexPoints(158, 660, 22) + '" fill="url(#' + p + '_T8Hatch)"/>' +
            '<polygon points="' + hexPoints(78, 728, 78) + '" fill="url(#' + p + '_T8HexBlue)"/>' +
            '<polygon points="' + hexPoints(288, 764, 36) + '" fill="#243F6D"/>' +
            '<polygon points="' + hexPoints(372, 788, 26) + '" fill="#2E4E82"/>' +
          '</g>' +
          // Medali Emas Sunburst di Kiri-Atas (persis referensi 1:1)
          '<g transform="translate(88,128)">' +
            '<polygon points="32,88 54,88 42,146 28,132 14,144" fill="url(#' + p + '_T8Rib)" stroke="#9A721E" stroke-width="1"/>' +
            '<polygon points="62,88 84,88 102,144 88,132 74,146" fill="url(#' + p + '_T8Rib)" stroke="#9A721E" stroke-width="1"/>' +
            '<g fill="url(#' + p + '_T8Rib)" stroke="#9E7620" stroke-width="0.9">' +
              '<circle cx="58" cy="14" r="11"/><circle cx="80" cy="20" r="11"/><circle cx="96" cy="36" r="11"/>' +
              '<circle cx="102" cy="58" r="11"/><circle cx="96" cy="80" r="11"/><circle cx="80" cy="96" r="11"/>' +
              '<circle cx="58" cy="102" r="11"/><circle cx="36" cy="96" r="11"/><circle cx="20" cy="80" r="11"/>' +
              '<circle cx="14" cy="58" r="11"/><circle cx="20" cy="36" r="11"/><circle cx="36" cy="20" r="11"/>' +
            '</g>' +
            '<circle cx="58" cy="58" r="41" fill="url(#' + p + '_T8Seal)" stroke="#FFF2BA" stroke-width="2"/>' +
            '<g stroke="#FFF6CB" stroke-width="1.5" opacity="0.5">' +
              '<line x1="58" y1="22" x2="58" y2="94"/><line x1="22" y1="58" x2="94" y2="58"/>' +
              '<line x1="32" y1="32" x2="84" y2="84"/><line x1="84" y1="32" x2="32" y2="84"/>' +
            '</g>' +
            '<circle cx="58" cy="58" r="31" fill="none" stroke="#9B7220" stroke-width="1.4" opacity="0.68"/>' +
          '</g>' +
        '</svg>';
    }

    function getTemplate9BgSvg(uid) {
        var p = uid || ('cs' + (++svgUidCounter));
        var cornerArch = '' +
            '<path d="M0 0 L176 0 C158 26 144 34 124 32 C108 58 88 72 60 72 C46 92 38 118 40 152 C22 158 10 166 0 176 Z" fill="url(#' + p + '_T9Lattice)"/>' +
            '<path d="M176 0 C158 26 144 34 124 32 C108 58 88 72 60 72 C46 92 38 118 40 152 C22 158 10 166 0 176" fill="none" stroke="#C6A043" stroke-width="2.8"/>' +
            '<path d="M188 0 C172 30 154 42 130 40 C114 68 92 82 66 82 C54 100 48 124 50 160 C28 168 14 176 0 188" fill="none" stroke="#DFC57E" stroke-width="1.1"/>';

        var goldLanternPair = '' +
            // Lentera besar kiri
            '<g>' +
              '<line x1="228" y1="0" x2="228" y2="62" stroke="#D4A633" stroke-width="1.8"/>' +
              '<circle cx="228" cy="66" r="5" fill="none" stroke="#C69420" stroke-width="2"/>' +
              '<path d="M196 106 C198 84 214 72 228 72 C242 72 258 84 260 106 Z" fill="url(#' + p + '_T9Gold)"/>' +
              '<rect x="198" y="106" width="60" height="8" rx="3" fill="#B8871B"/>' +
              '<rect x="202" y="114" width="52" height="58" fill="url(#' + p + '_T9Gold)"/>' +
              '<path d="M208 168 L208 128 Q216 118 224 128 L224 168 Z" fill="#FFFDF4"/>' +
              '<path d="M232 168 L232 128 Q240 118 248 128 L248 168 Z" fill="#FFFDF4"/>' +
              '<polygon points="198,172 258,172 246,188 228,198 210,188" fill="url(#' + p + '_T9Gold)"/>' +
              // Lentera kecil samping
              '<line x1="286" y1="0" x2="286" y2="34" stroke="#D4A633" stroke-width="1.4"/>' +
              '<circle cx="286" cy="38" r="3.5" fill="none" stroke="#C69420" stroke-width="1.6"/>' +
              '<path d="M266 62 C268 48 278 42 286 42 C294 42 304 48 306 62 Z" fill="url(#' + p + '_T9Gold)"/>' +
              '<rect x="270" y="62" width="32" height="36" fill="url(#' + p + '_T9Gold)"/>' +
              '<rect x="275" y="68" width="9" height="24" rx="4" fill="#FFFDF4"/>' +
              '<rect x="288" y="68" width="9" height="24" rx="4" fill="#FFFDF4"/>' +
              '<polygon points="268,98 304,98 286,112" fill="url(#' + p + '_T9Gold)"/>' +
            '</g>';

        var sideMandala = '' +
            '<g transform="translate(0,397)" fill="none" stroke="#DEC78D" stroke-width="1.35" opacity="0.62">' +
              '<circle cx="0" cy="0" r="34"/><circle cx="0" cy="0" r="56"/><circle cx="0" cy="0" r="82"/><circle cx="0" cy="0" r="106"/>' +
              '<path d="M0 -116 Q38 -96 56 -64 Q92 -52 114 -16 Q114 16 92 52 Q56 64 38 96 Q16 112 0 116"/>' +
              '<path d="M0 -82 L76 -42 M0 -48 L96 -14 M0 0 L108 0 M0 48 L96 14 M0 82 L76 42" opacity="0.7"/>' +
            '</g>';

        return '' +
        '<svg class="bu-cert-bg-svg" width="1122" height="794" viewBox="0 0 1122 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<pattern id="' + p + '_T9BgPat" width="56" height="56" patternUnits="userSpaceOnUse">' +
              '<path d="M28 4 L35 21 L52 28 L35 35 L28 52 L21 35 L4 28 L21 21 Z" fill="none" stroke="#D5C598" stroke-width="0.9" opacity="0.16"/>' +
            '</pattern>' +
            '<pattern id="' + p + '_T9Lattice" width="28" height="28" patternUnits="userSpaceOnUse">' +
              '<rect width="28" height="28" fill="#FAF5E6"/>' +
              '<path d="M14 0 L28 14 L14 28 L0 14 Z" fill="none" stroke="#CBA344" stroke-width="0.95" opacity="0.7"/>' +
              '<circle cx="14" cy="14" r="4" fill="none" stroke="#CBA344" stroke-width="0.8" opacity="0.65"/>' +
            '</pattern>' +
            '<linearGradient id="' + p + '_T9Gold" x1="0" y1="0" x2="1" y2="1">' +
              '<stop offset="0%" stop-color="#FCE88A"/>' +
              '<stop offset="50%" stop-color="#DCA92B"/>' +
              '<stop offset="100%" stop-color="#B07D15"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<rect width="1122" height="794" fill="#FDFCF9"/>' +
          '<rect width="1122" height="794" fill="url(#' + p + '_T9BgPat)"/>' +
          // Watermark Rehal / Mushaf Al-Qur'an terbuka di tengah belakang (persis referensi 1:1)
          '<g opacity="0.075" transform="translate(561,404)" fill="#8B8273">' +
            // Siluet rehal bersilang
            '<path d="M-360 -230 Q-310 -250 -250 -220 L0 -80 L250 -220 Q310 -250 360 -230 L340 20 L160 110 L320 210 L260 255 L0 115 L-260 255 L-320 210 L-160 110 L-340 20 Z"/>' +
            // Halaman mushaf terbuka
            '<path d="M-275 -188 Q-140 -220 0 -170 Q140 -220 275 -188 L262 66 Q132 34 0 82 Q-132 34 -262 66 Z" fill="#FFFFFF" stroke="#8B8273" stroke-width="6"/>' +
            '<line x1="0" y1="-170" x2="0" y2="82" stroke="#8B8273" stroke-width="5"/>' +
          '</g>' +
          // 4 sudut bingkai kubah emas simetris
          '<g>' + cornerArch + '</g>' +
          '<g transform="translate(1122,0) scale(-1,1)">' + cornerArch + '</g>' +
          '<g transform="translate(0,794) scale(1,-1)">' + cornerArch + '</g>' +
          '<g transform="translate(1122,794) scale(-1,-1)">' + cornerArch + '</g>' +
          // Mandala lembut kiri & kanan
          '<g>' + sideMandala + '</g>' +
          '<g transform="translate(1122,0) scale(-1,1)">' + sideMandala + '</g>' +
          // Sepasang lentera emas gantung kiri-atas & kanan-atas
          '<g>' + goldLanternPair + '</g>' +
          '<g transform="translate(1122,0) scale(-1,1)">' + goldLanternPair + '</g>' +
        '</svg>';
    }

    function getTemplate9YearLaurelSvg(yearText) {
        var yr = esc(yearText || String(new Date().getFullYear()));
        return '' +
        '<svg width="86" height="72" viewBox="0 0 110 92" xmlns="http://www.w3.org/2000/svg">' +
          '<g fill="#2E3631">' +
            '<path d="M44 76 C22 68 12 44 24 18" fill="none" stroke="#2E3631" stroke-width="2"/>' +
            '<path d="M66 76 C88 68 98 44 86 18" fill="none" stroke="#2E3631" stroke-width="2"/>' +
            '<ellipse cx="24" cy="24" rx="7.5" ry="3.2" transform="rotate(-38 24 24)"/>' +
            '<ellipse cx="19" cy="36" rx="8" ry="3.3" transform="rotate(-14 19 36)"/>' +
            '<ellipse cx="20" cy="49" rx="8" ry="3.3" transform="rotate(12 20 49)"/>' +
            '<ellipse cx="26" cy="61" rx="7.8" ry="3.2" transform="rotate(32 26 61)"/>' +
            '<ellipse cx="36" cy="71" rx="7.2" ry="3" transform="rotate(48 36 71)"/>' +
            '<ellipse cx="86" cy="24" rx="7.5" ry="3.2" transform="rotate(38 86 24)"/>' +
            '<ellipse cx="91" cy="36" rx="8" ry="3.3" transform="rotate(14 91 36)"/>' +
            '<ellipse cx="90" cy="49" rx="8" ry="3.3" transform="rotate(-12 90 49)"/>' +
            '<ellipse cx="84" cy="61" rx="7.8" ry="3.2" transform="rotate(-32 84 61)"/>' +
            '<ellipse cx="74" cy="71" rx="7.2" ry="3" transform="rotate(-48 74 71)"/>' +
          '</g>' +
          '<text x="55" y="52" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="18" font-weight="800" fill="#232B27">' + yr + '</text>' +
        '</svg>';
    }

    function imgCorsAttr(src) {
        return (src && /^data:/i.test(String(src))) ? '' : ' crossorigin="anonymous"';
    }

    // ---------------- RENDER SIGNATURE VISUALS ----------------

    function buildSignerVisualHtml(signer, modeTtd, isPrimarySigner, stempelImg, qrDataUrl) {
        var showImg = (modeTtd === 'gambar' || modeTtd === 'gambar_qr');
        var showQrInSigner = (modeTtd === 'qr' && isPrimarySigner);

        if (showQrInSigner) {
            return '' +
                '<div class="bu-cert-sig-visual">' +
                    (stempelImg ? '<img class="bu-cert-stamp-img" src="' + esc(stempelImg) + '"' + imgCorsAttr(stempelImg) + ' alt="Stempel">' : '') +
                    '<div class="bu-cert-qr-box">' +
                        '<div class="bu-cert-qr-frame">' +
                            (qrDataUrl
                                ? '<img src="' + esc(qrDataUrl) + '" alt="QR Tanda Tangan Digital">'
                                : '<span class="bu-cert-qr-fallback">QR Belum Siap</span>') +
                        '</div>' +
                        '<div class="bu-cert-qr-caption">TTD Elektronik · Scan Verifikasi</div>' +
                    '</div>' +
                '</div>';
        }

        if (showImg) {
            return '' +
                '<div class="bu-cert-sig-visual">' +
                    (isPrimarySigner && stempelImg ? '<img class="bu-cert-stamp-img" src="' + esc(stempelImg) + '"' + imgCorsAttr(stempelImg) + ' alt="Stempel">' : '') +
                    (signer.img ? '<img class="bu-cert-sig-img" src="' + esc(signer.img) + '"' + imgCorsAttr(signer.img) + ' alt="Tanda Tangan">' : '') +
                '</div>';
        }

        // Mode basah (ruang bersih untuk tanda tangan manual)
        return '<div class="bu-cert-sig-visual"></div>';
    }

    function buildCenterVerificationHtml(templateId, modeTtd, qrDataUrl, isPreview, uid, yearLabel) {
        var showCenterQr = (modeTtd === 'gambar_qr');
        if (showCenterQr) {
            return '' +
                '<div class="bu-cert-t1-medal-col">' +
                    '<div class="bu-cert-qr-box">' +
                        '<div class="bu-cert-qr-frame is-compact">' +
                            (qrDataUrl
                                ? '<img src="' + esc(qrDataUrl) + '" alt="QR Verifikasi Sertifikat">'
                                : '<span class="bu-cert-qr-fallback">QR Belum Siap</span>') +
                        '</div>' +
                        '<div class="bu-cert-qr-caption">' + (isPreview ? 'Pratinjau QR Verifikasi' : 'Pindai Cek Keabsahan') + '</div>' +
                    '</div>' +
                '</div>';
        }
        if (templateId === 'template1') {
            return '<div class="bu-cert-t1-medal-col">' + getTemplate1MedalSvg(uid) + '</div>';
        }
        if (templateId === 'template4') {
            return '<div class="bu-cert-t1-medal-col">' + getTemplate4MedalSvg(uid) + '</div>';
        }
        if (templateId === 'template6') {
            return '<div class="bu-cert-t1-medal-col">' + getTemplate6MedalSvg(uid) + '</div>';
        }
        if (templateId === 'template7') {
            return '<div class="bu-cert-t1-medal-col">' + getTemplate7TrophySvg(uid) + '</div>';
        }
        if (templateId === 'template9') {
            return '<div class="bu-cert-t1-medal-col">' + getTemplate9YearLaurelSvg(yearLabel) + '</div>';
        }
        // Template 2, 3, 5, & 8: kolom tengah bersih bila tidak mode gambar_qr
        return '<div class="bu-cert-t1-medal-col"></div>';
    }

    function formatCertDescHtml(descText, rataRata) {
        var safe = esc(descText || '');
        if (!safe) return '';
        var matched = false;
        // Tebalkan angka rata-rata pada frasa seperti "nilai rata-rata 94.50" atau "rata-rata: 94,50"
        safe = safe.replace(/(rata[\s-]*rata(?:\s+nilai)?\s*(?::\s*)?)(\d+(?:[.,]\d+)?)/gi, function (_m, prefix, num) {
            matched = true;
            return prefix + '<strong class="bu-cert-avg-highlight">' + num + '</strong>';
        });
        if (!matched && rataRata !== undefined && rataRata !== null && String(rataRata).trim() !== '') {
            var numVal = Number(rataRata);
            var candidates = [];
            if (!isNaN(numVal) && numVal > 0) {
                candidates.push(numVal.toFixed(2));
                candidates.push(numVal.toFixed(2).replace('.', ','));
                candidates.push(String(numVal));
            } else {
                candidates.push(String(rataRata).trim());
            }
            for (var i = 0; i < candidates.length; i++) {
                var token = candidates[i];
                if (!token) continue;
                var escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                var rx = new RegExp('(^|[^0-9])(' + escapedToken + ')(?![0-9])');
                if (rx.test(safe)) {
                    safe = safe.replace(rx, '$1<strong class="bu-cert-avg-highlight">$2</strong>');
                    break;
                }
            }
        }
        return safe;
    }

    // ---------------- BUILD SINGLE CERTIFICATE HTML ----------------

    function buildCertificateSheetHtml(cert) {
        var uid = 'cs' + (++svgUidCounter);
        var validTpls = {
            template1: true, template2: true, template3: true, template4: true, template5: true,
            template6: true, template7: true, template8: true, template9: true,
            template10: true, template11: true, template12: true, template13: true, template14: true,
            template15: true, template16: true, template17: true, template18: true, template19: true, template20: true,
            template21: true, template22: true, template23: true, template24: true, template25: true,
            template26: true, template27: true, template28: true, template29: true, template30: true,
            template31: true, template32: true, template33: true, template34: true, template35: true,
            template36: true, template37: true, template38: true, template39: true, template40: true,
            template41: true, template42: true, template43: true, template44: true, template45: true,
            template46: true, template47: true, template48: true, template49: true, template50: true,
            template51: true, template52: true, template53: true, template54: true
        };
        var tpl = validTpls[cert.template] ? cert.template : 'template1';
        var nameStr = String(cert.namaSiswa || '-');
        var nameSizeClass = nameStr.length > 32 ? ' is-xlong' : (nameStr.length > 23 ? ' is-long' : '');
        var logoSrc = cert.logoUrl || DEFAULT_LOGO;
        var modeTtd = cert.modeTtd || 'qr';
        var verifyUrl = buildVerifyUrl(cert.kodeVerifikasi || 'PRATINJAU');
        var qrDataUrl = (modeTtd === 'qr' || modeTtd === 'gambar_qr') ? generateQrDataUrl(verifyUrl) : '';
        var tglFormatted = formatIndoDate(cert.tanggalCetak);
        var yearMatch = String(tglFormatted || '').match(/(\d{4})/);
        var yearLabel = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
        var kotaTgl = (cert.kotaCetak ? (cert.kotaCetak + ', ') : '') + tglFormatted;
        var descHtml = formatCertDescHtml(cert.deskripsi || '', cert.rataRata);

        var kiri = cert.ttdKiri || { nama: '-', jabatan: 'Wali Kelas', nip: '', img: '' };
        var kanan = cert.ttdKanan || { nama: '-', jabatan: 'Pimpinan Pondok', nip: '', img: '' };

        var kiriVisual = buildSignerVisualHtml(kiri, modeTtd, false, cert.stempelImg, qrDataUrl);
        var kananVisual = buildSignerVisualHtml(kanan, modeTtd, true, cert.stempelImg, qrDataUrl);
        var centerHtml = buildCenterVerificationHtml(tpl, modeTtd, qrDataUrl, Boolean(cert.isPreview), uid, yearLabel);

        var footerStrip = (modeTtd === 'qr' || modeTtd === 'gambar_qr')
            ? '<div class="bu-cert-verify-strip"><span>Kode Verifikasi: <strong>' + esc(cert.kodeVerifikasi || 'PRATINJAU') + '</strong></span><span>Verifikasi resmi: ' + esc(verifyUrl.replace(/^https?:\/\//i, '')) + '</span></div>'
            : '';

        if (tpl === 'template1') {
            return '' +
            '<section class="bu-cert-sheet bu-cert-t1">' +
              getTemplate1BgSvg(uid) +
              '<div class="bu-cert-t1-top-meta">' +
                '<div class="bu-cert-t1-nomor">Nomor: ' + esc(cert.nomorSertifikat || '-') + '</div>' +
                '<div class="bu-cert-t1-brand">' +
                  '<div class="bu-cert-t1-brand-ring"><img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'"></div>' +
                  '<div class="bu-cert-t1-brand-name">' + esc(cert.namaLembaga || '') + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="bu-cert-layer">' +
                '<div class="bu-cert-t1-header">' +
                  '<h1 class="bu-cert-t1-title">' + esc(cert.judul || 'SERTIFIKAT') + '</h1>' +
                  '<div class="bu-cert-t1-subtitle">' + esc(cert.subjudul || 'PENGHARGAAN') + '</div>' +
                '</div>' +
                '<div>' +
                  '<div class="bu-cert-t1-intro">' + esc(cert.intro || 'Dengan bangga dipersembahkan kepada:') + '</div>' +
                  '<div class="bu-cert-t1-name-wrap">' +
                    '<div class="bu-cert-t1-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
                    '<div class="bu-cert-t1-divider">' +
                      '<span class="bu-cert-t1-divider-dot"></span>' +
                      '<span class="bu-cert-t1-divider-line"></span>' +
                      '<span class="bu-cert-t1-divider-dot"></span>' +
                    '</div>' +
                  '</div>' +
                  (cert.gelar ? (
                    '<div class="bu-cert-t1-as">' + esc(cert.asText || 'sebagai') + '</div>' +
                    '<div class="bu-cert-t1-badge">' + esc(cert.gelar) + '</div>'
                  ) : '') +
                  '<p class="bu-cert-t1-desc">' + descHtml + '</p>' +
                '</div>' +
                '<div class="bu-cert-t1-footer">' +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                    kiriVisual +
                    '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                    (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
                  '</div>' +
                  centerHtml +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                    kananVisual +
                    '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                    (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              footerStrip +
            '</section>';
        }

        if (tpl === 'template3') {
            return '' +
            '<section class="bu-cert-sheet bu-cert-t3">' +
              getTemplate3BgSvg(uid) +
              '<div class="bu-cert-layer">' +
                '<div class="bu-cert-t3-head">' +
                  '<div class="bu-cert-t3-logo-ring"><img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'"></div>' +
                  '<div class="bu-cert-t3-org-name">' + esc(cert.namaLembaga || '') + '</div>' +
                  '<h1 class="bu-cert-t3-title">' + esc(cert.judul || 'SERTIFIKAT') + '</h1>' +
                  getTemplate3DividerSvg(uid) +
                  '<div class="bu-cert-t3-nomor">Nomor: ' + esc(cert.nomorSertifikat || '-') + (cert.subjudul ? ' · ' + esc(cert.subjudul) : '') + '</div>' +
                '</div>' +
                '<div class="bu-cert-t3-body">' +
                  '<div class="bu-cert-t3-intro">' + esc(cert.intro || 'Diberikan Kepada:') + '</div>' +
                  '<div class="bu-cert-t3-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
                  '<div class="bu-cert-t3-name-rule"><span></span><i></i><span></span></div>' +
                  (cert.gelar ? (
                    '<div class="bu-cert-t3-as">' + esc(cert.asText || 'sebagai') + '</div>' +
                    '<div class="bu-cert-t3-gelar">' + esc(cert.gelar) + '</div>'
                  ) : '') +
                  '<p class="bu-cert-t3-desc">' + descHtml + '</p>' +
                '</div>' +
                '<div class="bu-cert-t3-footer">' +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                    kiriVisual +
                    '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                    (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
                  '</div>' +
                  centerHtml +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                    kananVisual +
                    '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                    (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              footerStrip +
            '</section>';
        }

        if (tpl === 'template4') {
            return '' +
            '<section class="bu-cert-sheet bu-cert-t4">' +
              getTemplate4BgSvg(uid) +
              '<div class="bu-cert-t4-top-meta">' +
                '<div class="bu-cert-t4-brand">' +
                  '<div class="bu-cert-t4-logo-ring"><img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'"></div>' +
                  '<div class="bu-cert-t4-org-name">' + esc(cert.namaLembaga || '') + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="bu-cert-layer">' +
                '<div class="bu-cert-t4-header">' +
                  '<h1 class="bu-cert-t4-title">' + esc(cert.judul || 'SERTIFIKAT') + '</h1>' +
                  '<div class="bu-cert-t4-subtitle-row">' +
                    getTemplate4SwirlSvg(false) +
                    '<div class="bu-cert-t4-subtitle">' + esc(cert.subjudul || 'APRESIASI') + '</div>' +
                    getTemplate4SwirlSvg(true) +
                  '</div>' +
                  '<div class="bu-cert-t4-nomor">Nomor: ' + esc(cert.nomorSertifikat || '-') + '</div>' +
                '</div>' +
                '<div class="bu-cert-t4-body">' +
                  '<div class="bu-cert-t4-intro">' + esc(cert.intro || 'Sertifikat ini dengan bangga dipersembahkan kepada:') + '</div>' +
                  '<div class="bu-cert-t4-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
                  '<div class="bu-cert-t4-name-line"></div>' +
                  (cert.gelar ? '<div class="bu-cert-t4-badge">' + esc(cert.gelar) + '</div>' : '') +
                  '<p class="bu-cert-t4-desc">' + descHtml + '</p>' +
                '</div>' +
                '<div class="bu-cert-t4-footer">' +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                    kiriVisual +
                    '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                    (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
                  '</div>' +
                  centerHtml +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                    kananVisual +
                    '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                    (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              footerStrip +
            '</section>';
        }

        if (tpl === 'template5') {
            return '' +
            '<section class="bu-cert-sheet bu-cert-t5">' +
              getTemplate5BgSvg(uid) +
              '<div class="bu-cert-layer">' +
                '<div class="bu-cert-t5-topbar">' +
                  '<div class="bu-cert-t5-brand">' +
                    '<div class="bu-cert-t5-logo-ring"><img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'"></div>' +
                    '<div class="bu-cert-t5-org-name">' + esc(cert.namaLembaga || '') + '</div>' +
                  '</div>' +
                  '<div class="bu-cert-t5-head-center">' +
                    '<h1 class="bu-cert-t5-title">' + esc(cert.judul || 'SERTIFIKAT') + '</h1>' +
                    (cert.subjudul ? '<div class="bu-cert-t5-subtitle">' + esc(cert.subjudul) + '</div>' : '') +
                  '</div>' +
                  '<div class="bu-cert-t5-nomor-wrap">' +
                    '<div class="bu-cert-t5-nomor">Nomor:<br><strong>' + esc(cert.nomorSertifikat || '-') + '</strong></div>' +
                  '</div>' +
                '</div>' +
                '<div class="bu-cert-t5-body">' +
                  '<div class="bu-cert-t5-intro">' + esc(cert.intro || 'diberikan kepada:') + '</div>' +
                  '<div class="bu-cert-t5-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
                  '<div class="bu-cert-t5-name-bar"></div>' +
                  (cert.gelar ? (
                    '<div class="bu-cert-t5-as">' + esc(cert.asText || 'sebagai') + '</div>' +
                    '<div class="bu-cert-t5-gelar">' + esc(cert.gelar) + '</div>'
                  ) : '') +
                  '<p class="bu-cert-t5-desc">' + descHtml + '</p>' +
                '</div>' +
                '<div class="bu-cert-t5-footer">' +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                    kiriVisual +
                    '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                    (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
                  '</div>' +
                  centerHtml +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                    kananVisual +
                    '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                    (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              footerStrip +
            '</section>';
        }

        if (tpl === 'template6') {
            return '' +
            '<section class="bu-cert-sheet bu-cert-t6">' +
              getTemplate6BgSvg(uid) +
              '<div class="bu-cert-layer">' +
                '<div class="bu-cert-t6-header">' +
                  '<div class="bu-cert-t6-brand">' +
                    '<img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'">' +
                    '<span>' + esc(cert.namaLembaga || '') + '</span>' +
                  '</div>' +
                  '<h1 class="bu-cert-t6-title">' + esc(cert.judul || 'SERTIFIKAT') + '</h1>' +
                  '<div class="bu-cert-t6-subtitle">' + esc(cert.subjudul || 'PENGHARGAAN') + '</div>' +
                  '<div class="bu-cert-t6-nomor">Nomor: ' + esc(cert.nomorSertifikat || '-') + '</div>' +
                '</div>' +
                '<div class="bu-cert-t6-body">' +
                  '<div class="bu-cert-t6-intro">' + esc(cert.intro || 'Dengan bangga dipersembahkan kepada:') + '</div>' +
                  '<div class="bu-cert-t6-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
                  '<div class="bu-cert-t6-name-rule"><span></span><i></i><span></span></div>' +
                  (cert.gelar ? (
                    '<div class="bu-cert-t6-as">' + esc(cert.asText || 'sebagai') + '</div>' +
                    '<div class="bu-cert-t6-gelar-row">' +
                      getTemplate6SparkleSvg() +
                      '<span class="bu-cert-t6-gelar">' + esc(cert.gelar) + '</span>' +
                      getTemplate6SparkleSvg() +
                    '</div>'
                  ) : '') +
                  '<p class="bu-cert-t6-desc">' + descHtml + '</p>' +
                '</div>' +
                '<div class="bu-cert-t6-footer">' +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                    kiriVisual +
                    '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                    (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
                  '</div>' +
                  centerHtml +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                    kananVisual +
                    '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                    (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              footerStrip +
            '</section>';
        }

        if (tpl === 'template7') {
            return '' +
            '<section class="bu-cert-sheet bu-cert-t7">' +
              getTemplate7BgSvg(uid) +
              '<div class="bu-cert-t7-top-brand">' +
                '<div class="bu-cert-t7-logo-ring"><img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'"></div>' +
                '<div class="bu-cert-t7-org-name">' + esc(cert.namaLembaga || '') + '</div>' +
              '</div>' +
              '<div class="bu-cert-layer">' +
                '<div class="bu-cert-t7-header">' +
                  '<h1 class="bu-cert-t7-title">' + esc(cert.judul || 'PIAGAM') + '</h1>' +
                  '<div class="bu-cert-t7-subtitle-pill">- ' + esc(cert.subjudul || 'PENGHARGAAN') + ' -</div>' +
                  '<div class="bu-cert-t7-nomor">Nomor: ' + esc(cert.nomorSertifikat || '-') + '</div>' +
                '</div>' +
                '<div class="bu-cert-t7-body">' +
                  '<div class="bu-cert-t7-intro">' + esc(cert.intro || 'diberikan kepada:') + '</div>' +
                  '<div class="bu-cert-t7-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
                  '<div class="bu-cert-t7-name-line"></div>' +
                  (cert.gelar ? '<div class="bu-cert-t7-gelar">' + esc(cert.gelar) + '</div>' : '') +
                  '<p class="bu-cert-t7-desc">' + descHtml + '</p>' +
                '</div>' +
                '<div class="bu-cert-t7-footer">' +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                    kiriVisual +
                    '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                    (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
                  '</div>' +
                  centerHtml +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                    kananVisual +
                    '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                    (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              footerStrip +
            '</section>';
        }

        if (tpl === 'template8') {
            return '' +
            '<section class="bu-cert-sheet bu-cert-t8">' +
              getTemplate8BgSvg(uid) +
              '<div class="bu-cert-layer">' +
                '<div class="bu-cert-t8-header">' +
                  '<div class="bu-cert-t8-brand">' +
                    '<img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'">' +
                    '<span>' + esc(cert.namaLembaga || '') + '</span>' +
                  '</div>' +
                  '<h1 class="bu-cert-t8-title">' + esc(cert.judul || 'SERTIFIKAT') + '</h1>' +
                  '<div class="bu-cert-t8-subtitle">' + esc(cert.subjudul || 'PENGHARGAAN') + '</div>' +
                  '<div class="bu-cert-t8-nomor">Nomor: ' + esc(cert.nomorSertifikat || '-') + '</div>' +
                '</div>' +
                '<div class="bu-cert-t8-body">' +
                  '<div class="bu-cert-t8-intro">' + esc(cert.intro || 'DENGAN BANGGA DIBERIKAN KEPADA') + '</div>' +
                  '<div class="bu-cert-t8-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
                  '<div class="bu-cert-t8-name-line"></div>' +
                  (cert.gelar ? (
                    '<div class="bu-cert-t8-as">' + esc(cert.asText || 'Sebagai') + '</div>' +
                    '<div class="bu-cert-t8-gelar">' + esc(cert.gelar) + '</div>'
                  ) : '') +
                  '<p class="bu-cert-t8-desc">' + descHtml + '</p>' +
                '</div>' +
                '<div class="bu-cert-t8-footer">' +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                    kiriVisual +
                    '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                    (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
                  '</div>' +
                  centerHtml +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                    kananVisual +
                    '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                    (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              footerStrip +
            '</section>';
        }

        if (tpl === 'template9') {
            return '' +
            '<section class="bu-cert-sheet bu-cert-t9">' +
              getTemplate9BgSvg(uid) +
              '<div class="bu-cert-layer">' +
                '<div class="bu-cert-t9-header">' +
                  '<div class="bu-cert-t9-brand">' +
                    '<img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'">' +
                    '<span>' + esc(cert.namaLembaga || '') + '</span>' +
                  '</div>' +
                  '<h1 class="bu-cert-t9-title">' + esc(cert.judul || 'SERTIFIKAT') + '</h1>' +
                  '<div class="bu-cert-t9-subtitle">' + esc(cert.subjudul || 'PENGHARGAAN') + '</div>' +
                  '<div class="bu-cert-t9-nomor">Nomor: ' + esc(cert.nomorSertifikat || '-') + '</div>' +
                '</div>' +
                '<div class="bu-cert-t9-body">' +
                  '<div class="bu-cert-t9-intro">' + esc(cert.intro || 'Dengan bangga dipersembahkan kepada:') + '</div>' +
                  '<div class="bu-cert-t9-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
                  '<div class="bu-cert-t9-name-line"></div>' +
                  (cert.gelar ? (
                    '<div class="bu-cert-t9-as">' + esc(cert.asText || 'Sebagai') + '</div>' +
                    '<div class="bu-cert-t9-badge">' + esc(cert.gelar) + '</div>'
                  ) : '') +
                  '<p class="bu-cert-t9-desc">' + descHtml + '</p>' +
                '</div>' +
                '<div class="bu-cert-t9-footer">' +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                    kiriVisual +
                    '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                    (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
                  '</div>' +
                  centerHtml +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                    kananVisual +
                    '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                    (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              footerStrip +
            '</section>';
        }

        var pptxMap = {
            template10: { cls: 'bu-cert-t10', bg: '/cbt-pro/assets/sertifikat/tpl10-marmer-ungu.webp', topBrandCorner: true, nomorCorner: true },
            template11: { cls: 'bu-cert-t11', bg: '/cbt-pro/assets/sertifikat/tpl11-zamrud-emas.webp', topBrandCorner: false, nomorCorner: false },
            template12: { cls: 'bu-cert-t12', bg: '/cbt-pro/assets/sertifikat/tpl12-toska-ungu.webp', topBrandCorner: false, nomorCorner: false },
            template13: { cls: 'bu-cert-t13', bg: '/cbt-pro/assets/sertifikat/tpl13-merah-putih.webp', topBrandCorner: false, nomorCorner: false },
            template14: { cls: 'bu-cert-t14', bg: '/cbt-pro/assets/sertifikat/tpl14-mandala-navy.webp', topBrandCorner: true, nomorCorner: false },
            template15: { cls: 'bu-cert-t15', bg: '/cbt-pro/assets/sertifikat/tpl15-heksagon-biru.webp', topBrandCorner: true, nomorCorner: true },
            template16: { cls: 'bu-cert-t16', bg: '/cbt-pro/assets/sertifikat/tpl16-poligon-toska.webp', topBrandCorner: false, nomorCorner: false },
            template17: { cls: 'bu-cert-t17', bg: '/cbt-pro/assets/sertifikat/tpl17-pastel-sutra.webp', topBrandCorner: false, nomorCorner: false },
            template18: { cls: 'bu-cert-t18', bg: '/cbt-pro/assets/sertifikat/tpl18-eksekutif-navy.webp', topBrandCorner: false, nomorCorner: false },
            template19: { cls: 'bu-cert-t19', bg: '/cbt-pro/assets/sertifikat/tpl19-navy-krem.webp', topBrandCorner: false, nomorCorner: false },
            template20: { cls: 'bu-cert-t20', bg: '/cbt-pro/assets/sertifikat/tpl20-nusantara-ungu.webp', topBrandCorner: false, nomorCorner: false },
            template21: { cls: 'bu-cert-t21', bg: '/cbt-pro/assets/sertifikat/tpl21-marun-emas.webp', topBrandCorner: false, nomorCorner: false },
            template22: { cls: 'bu-cert-t22', bg: '/cbt-pro/assets/sertifikat/tpl22-geometris-cyan.webp', topBrandCorner: false, nomorCorner: false },
            template23: { cls: 'bu-cert-t23', bg: '/cbt-pro/assets/sertifikat/tpl23-berlian-hijau.webp', topBrandCorner: false, nomorCorner: false },
            template24: { cls: 'bu-cert-t24', bg: '/cbt-pro/assets/sertifikat/tpl24-sutra-coklat.webp', topBrandCorner: true, nomorCorner: true },
            template25: { cls: 'bu-cert-t25', bg: '/cbt-pro/assets/sertifikat/tpl25-pita-merah.webp', topBrandCorner: false, nomorCorner: false },
            template26: { cls: 'bu-cert-t26', bg: '/cbt-pro/assets/sertifikat/tpl26-royal-halftone.webp', topBrandCorner: false, nomorCorner: false },
            template27: { cls: 'bu-cert-t27', bg: '/cbt-pro/assets/sertifikat/tpl27-ombak-biru.webp', topBrandCorner: false, nomorCorner: false },
            template28: { cls: 'bu-cert-t28', bg: '/cbt-pro/assets/sertifikat/tpl28-merah-perak.webp', topBrandCorner: false, nomorCorner: false },
            template29: { cls: 'bu-cert-t29', bg: '/cbt-pro/assets/sertifikat/tpl29-sutra-navy.webp', topBrandCorner: false, nomorCorner: false },
            template30: { cls: 'bu-cert-t30', bg: '/cbt-pro/assets/sertifikat/tpl30-hijau-emas.webp', topBrandCorner: false, nomorCorner: false },
            template31: { cls: 'bu-cert-t31', bg: '/cbt-pro/assets/sertifikat/tpl31-oranye-geometris.webp', topBrandCorner: false, nomorCorner: false },
            template32: { cls: 'bu-cert-t32', bg: '/cbt-pro/assets/sertifikat/tpl32-piala-juara.webp', topBrandCorner: false, nomorCorner: false },
            template33: { cls: 'bu-cert-t33', bg: '/cbt-pro/assets/sertifikat/tpl33-sutra-emas.webp', topBrandCorner: false, nomorCorner: false },
            template34: { cls: 'bu-cert-t34', bg: '/cbt-pro/assets/sertifikat/tpl34-sinar-merah.webp', topBrandCorner: false, nomorCorner: false },
            template35: { cls: 'bu-cert-t35', bg: '/cbt-pro/assets/sertifikat/tpl35-jaring-emas.webp', topBrandCorner: false, nomorCorner: false },
            template36: { cls: 'bu-cert-t36', bg: '/cbt-pro/assets/sertifikat/tpl36-navy-minimalis.webp', topBrandCorner: false, nomorCorner: false },
            template37: { cls: 'bu-cert-t37', bg: '/cbt-pro/assets/sertifikat/tpl37-terakota-emas.webp', topBrandCorner: false, nomorCorner: false },
            template38: { cls: 'bu-cert-t38', bg: '/cbt-pro/assets/sertifikat/tpl38-sutra-toska.webp', topBrandCorner: false, nomorCorner: false },
            template39: { cls: 'bu-cert-t39', bg: '/cbt-pro/assets/sertifikat/tpl39-ombak-cyan.webp', topBrandCorner: false, nomorCorner: false },
            template40: { cls: 'bu-cert-t40', bg: '/cbt-pro/assets/sertifikat/tpl40-kanvas-mahkota.webp', topBrandCorner: false, nomorCorner: false },
            template41: { cls: 'bu-cert-t41', bg: '/cbt-pro/assets/sertifikat/tpl41-zamrud-geometris.webp', topBrandCorner: false, nomorCorner: false },
            template42: { cls: 'bu-cert-t42', bg: '/cbt-pro/assets/sertifikat/tpl42-pita-emas.webp', topBrandCorner: false, nomorCorner: false },
            template43: { cls: 'bu-cert-t43', bg: '/cbt-pro/assets/sertifikat/tpl43-medali-surya.webp', topBrandCorner: false, nomorCorner: false },
            template44: { cls: 'bu-cert-t44', bg: '/cbt-pro/assets/sertifikat/tpl44-marun-floral.webp', topBrandCorner: false, nomorCorner: false },
            template45: { cls: 'bu-cert-t45', bg: '/cbt-pro/assets/sertifikat/tpl45-marmer-abu.webp', topBrandCorner: false, nomorCorner: false },
            template46: { cls: 'bu-cert-t46', bg: '/cbt-pro/assets/sertifikat/tpl46-filigri-krem.webp', topBrandCorner: false, nomorCorner: false },
            template47: { cls: 'bu-cert-t47', bg: '/cbt-pro/assets/sertifikat/tpl47-perak-eksekutif.webp', topBrandCorner: false, nomorCorner: false },
            template48: { cls: 'bu-cert-t48', bg: '/cbt-pro/assets/sertifikat/tpl48-kertas-artistik.webp', topBrandCorner: false, nomorCorner: false },
            template49: { cls: 'bu-cert-t49', bg: '/cbt-pro/assets/sertifikat/tpl49-ceria-pastel.webp', topBrandCorner: false, nomorCorner: false },
            template50: { cls: 'bu-cert-t50', bg: '/cbt-pro/assets/sertifikat/tpl50-semangat-nusantara.webp', topBrandCorner: false, nomorCorner: false },
            template51: { cls: 'bu-cert-t51', bg: '/cbt-pro/assets/sertifikat/tpl51-navy-krem-emas.webp', topBrandCorner: false, nomorCorner: false },
            template52: { cls: 'bu-cert-t52', bg: '/cbt-pro/assets/sertifikat/tpl52-mozaik-zamrud.webp', topBrandCorner: false, nomorCorner: false },
            template53: { cls: 'bu-cert-t53', bg: '/cbt-pro/assets/sertifikat/tpl53-royal-emas-gelap.webp', topBrandCorner: false, nomorCorner: false },
            template54: { cls: 'bu-cert-t54', bg: '/cbt-pro/assets/sertifikat/tpl54-geometris-biru.webp', topBrandCorner: false, nomorCorner: false }
        };

        if (pptxMap[tpl]) {
            var pm = pptxMap[tpl];
            var cornerBrandHtml = pm.topBrandCorner
                ? '<div class="bu-cert-pptx-top-corner">' +
                    '<div class="bu-cert-pptx-brand">' +
                      '<div class="bu-cert-pptx-logo-ring"><img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'"></div>' +
                      '<div class="bu-cert-pptx-org-name">' + esc(cert.namaLembaga || '') + '</div>' +
                    '</div>' +
                    (pm.nomorCorner ? '<div class="bu-cert-pptx-nomor-corner">Nomor: ' + esc(cert.nomorSertifikat || '-') + '</div>' : '') +
                  '</div>'
                : '';
            var inlineBrandHtml = !pm.topBrandCorner
                ? '<div class="bu-cert-pptx-inline-brand">' +
                    '<img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'">' +
                    '<span>' + esc(cert.namaLembaga || '') + '</span>' +
                  '</div>'
                : '';
            var inlineNomorHtml = !pm.nomorCorner
                ? '<div class="bu-cert-pptx-nomor">Nomor: ' + esc(cert.nomorSertifikat || '-') + '</div>'
                : '';

            return '' +
            '<section class="bu-cert-sheet bu-cert-pptx ' + pm.cls + '">' +
              '<img class="bu-cert-bg-img" src="' + esc(pm.bg) + '" crossorigin="anonymous" alt="">' +
              cornerBrandHtml +
              '<div class="bu-cert-layer">' +
                '<div class="bu-cert-pptx-header">' +
                  inlineBrandHtml +
                  '<h1 class="bu-cert-pptx-title">' + esc(cert.judul || 'SERTIFIKAT') + '</h1>' +
                  '<div class="bu-cert-pptx-subtitle">' + esc(cert.subjudul || 'PENGHARGAAN') + '</div>' +
                  inlineNomorHtml +
                '</div>' +
                '<div class="bu-cert-pptx-body">' +
                  '<div class="bu-cert-pptx-intro">' + esc(cert.intro || 'Dengan bangga dipersembahkan kepada:') + '</div>' +
                  '<div class="bu-cert-pptx-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
                  '<div class="bu-cert-pptx-name-rule"></div>' +
                  (cert.gelar ? (
                    '<div class="bu-cert-pptx-as">' + esc(cert.asText || 'sebagai') + '</div>' +
                    '<div class="bu-cert-pptx-badge">' + esc(cert.gelar) + '</div>'
                  ) : '') +
                  '<p class="bu-cert-pptx-desc">' + descHtml + '</p>' +
                '</div>' +
                '<div class="bu-cert-pptx-footer">' +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                    kiriVisual +
                    '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                    (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
                  '</div>' +
                  centerHtml +
                  '<div class="bu-cert-sig-col">' +
                    '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                    '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                    kananVisual +
                    '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                    (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              footerStrip +
            '</section>';
        }

        // TEMPLATE 2: TAHFIDZ GEOMETRIS HIJAU
        return '' +
        '<section class="bu-cert-sheet bu-cert-t2">' +
          getTemplate2BgSvg(uid) +
          '<div class="bu-cert-layer">' +
            '<div class="bu-cert-t2-topbar">' +
              '<div class="bu-cert-t2-org">' +
                '<img src="' + esc(logoSrc) + '"' + imgCorsAttr(logoSrc) + ' alt="Logo" onerror="this.src=\'/icons/logo-source.png\'">' +
                '<div class="bu-cert-t2-org-name">' + esc(cert.namaLembaga || '') + '</div>' +
              '</div>' +
              '<div class="bu-cert-t2-basmalah">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</div>' +
              '<div class="bu-cert-t2-nomor">Nomor: ' + esc(cert.nomorSertifikat || '-') + '</div>' +
            '</div>' +
            '<div>' +
              '<div class="bu-cert-t2-header">' +
                '<h1 class="bu-cert-t2-title">' + esc(cert.judul || 'SERTIFIKAT') + '</h1>' +
                '<div class="bu-cert-t2-subtitle">' + esc(cert.subjudul || 'TAHFIDZ AL-QUR\'AN') + '</div>' +
              '</div>' +
              '<div class="bu-cert-t2-intro">' + esc(cert.intro || 'Diberikan kepada:') + '</div>' +
              '<div class="bu-cert-t2-name' + nameSizeClass + '">' + esc(nameStr) + '</div>' +
              (cert.gelar && cert.jenisPrestasi !== 'tahfidz' ? '<div class="bu-cert-t2-badge-pill">' + esc(cert.gelar) + '</div>' : '') +
              '<p class="bu-cert-t2-desc">' + descHtml + '</p>' +
            '</div>' +
            '<div class="bu-cert-t2-footer">' +
              '<div class="bu-cert-sig-col">' +
                '<div class="bu-cert-sig-date is-spacer" aria-hidden="true">&nbsp;</div>' +
                '<div class="bu-cert-sig-role">' + esc(kiri.jabatan || '') + '</div>' +
                kiriVisual +
                '<div class="bu-cert-sig-name">' + esc(kiri.nama || '-') + '</div>' +
                (kiri.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kiri.nip) + '</div>' : '') +
              '</div>' +
              centerHtml +
              '<div class="bu-cert-sig-col">' +
                '<div class="bu-cert-sig-date">' + esc(kotaTgl) + '</div>' +
                '<div class="bu-cert-sig-role">' + esc(kanan.jabatan || '') + '</div>' +
                kananVisual +
                '<div class="bu-cert-sig-name">' + esc(kanan.nama || '-') + '</div>' +
                (kanan.nip ? '<div class="bu-cert-sig-nip">NIP. ' + esc(kanan.nip) + '</div>' : '') +
              '</div>' +
            '</div>' +
          '</div>' +
          footerStrip +
        '</section>';
    }

    // ---------------- PREVIEW MODAL & VECTOR / AUTO PDF EXPORT ----------------

    function waitImagesFallback(container) {
        var imgs = Array.prototype.slice.call(container.querySelectorAll('img'));
        return Promise.all(imgs.map(function (img) {
            if (img.complete) return Promise.resolve();
            return new Promise(function (resolve) {
                img.addEventListener('load', resolve, { once: true });
                img.addEventListener('error', resolve, { once: true });
                setTimeout(resolve, 4000);
            });
        }));
    }

    function openCertificatePreview(certs, metaTitle) {
        if (!Array.isArray(certs) || certs.length === 0) return;
        var isPreviewOnly = certs.every(function (c) { return Boolean(c && c.isPreview); });
        var fileSlug = String(metaTitle || 'Sertifikat').replace(/[^a-zA-Z0-9]+/g, '_');
        var buildFresh = function () {
            return certs.map(buildCertificateSheetHtml);
        };
        var docSpec = {
            title: metaTitle || 'E-Sertifikat',
            fileName: 'E-Sertifikat_' + fileSlug + '.pdf',
            orientation: 'landscape',
            hideExportActions: isPreviewOnly,
            pagesHtml: buildFresh(),
            buildFreshPagesHtml: buildFresh
        };
        var metaText = isPreviewOnly
            ? (certs.length + ' halaman A4 Landscape (297 x 210 mm) · Mode Pratinjau')
            : (certs.length + ' halaman A4 Landscape (297 x 210 mm) · Siap cetak atau unduh PDF');

        // Gunakan infrastruktur modal + cetak vektor + unduh PDF milik BU_RAPORT_PDF yang teruji
        if (window.BU_RAPORT_PDF && typeof window.BU_RAPORT_PDF.openCustomPreview === 'function') {
            window.BU_RAPORT_PDF.openCustomPreview(docSpec, metaText, metaTitle || 'Pratinjau E-Sertifikat (A4 Landscape)');
            return;
        }

        // Fallback cetak vektor langsung bila modal tidak tersedia
        printCertificatesVector(docSpec.buildFreshPagesHtml());
    }

    function printCertificatesVector(pagesHtml) {
        if (window.BU_RAPORT_PDF && typeof window.BU_RAPORT_PDF.printCustomPagesVector === 'function') {
            return window.BU_RAPORT_PDF.printCustomPagesVector({
                orientation: 'landscape',
                pagesHtml: pagesHtml
            });
        }
        var styleId = 'buDynamicPrintPageStyle';
        var st = document.getElementById(styleId);
        if (!st) {
            st = document.createElement('style');
            st.id = styleId;
            document.head.appendChild(st);
        }
        st.textContent = '@media print { @page { size: A4 landscape; margin: 0; } }';

        var host = document.getElementById('buRaportPrintHost');
        if (!host) {
            host = document.createElement('div');
            host.id = 'buRaportPrintHost';
            document.body.appendChild(host);
        }
        host.innerHTML = pagesHtml.join('');
        var fontReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        return fontReady.then(function () {
            return waitImagesFallback(host);
        }).then(function () {
            document.body.classList.add('bu-printing-raport');
            var cleaned = false;
            var cleanup = function () {
                if (cleaned) return;
                cleaned = true;
                document.body.classList.remove('bu-printing-raport');
                window.removeEventListener('afterprint', cleanup);
                window.removeEventListener('focus', onFocusBack);
                host.innerHTML = '';
            };
            var onFocusBack = function () { setTimeout(cleanup, 600); };
            window.addEventListener('afterprint', cleanup);
            setTimeout(function () {
                window.addEventListener('focus', onFocusBack, { once: true });
            }, 1200);
            window.print();
        });
    }

    function downloadActiveCertPdf() {
        var doc = window.__BU_ACTIVE_CERT_DOC;
        if (!doc || !window.BU_RAPORT_PDF || typeof window.BU_RAPORT_PDF.exportCustomPagesToPdf !== 'function') return false;
        if (typeof window.startLoadingWithProgress === 'function') {
            window.startLoadingWithProgress('Menyusun file PDF E-Sertifikat A4 Landscape...');
        }
        window.BU_RAPORT_PDF.exportCustomPagesToPdf(doc, function (pct, msg) {
            if (typeof window.updateProgress === 'function') window.updateProgress(pct, msg);
        }).then(function (info) {
            if (typeof window.endLoading === 'function') window.endLoading();
            if (typeof Swal !== 'undefined') {
                Swal.fire('PDF Sertifikat Siap', 'File ' + info.fileName + ' (' + info.pageCount + ' halaman A4 Landscape) berhasil diunduh.', 'success');
            }
        }).catch(function (err) {
            if (typeof window.endLoading === 'function') window.endLoading();
            if (typeof Swal !== 'undefined') {
                Swal.fire('Gagal Membuat PDF', (err && err.message) || String(err), 'error');
            }
        });
        return true;
    }

    function printActiveCertVector() {
        var doc = window.__BU_ACTIVE_CERT_DOC;
        if (!doc || !Array.isArray(doc.pagesHtml)) return false;
        printCertificatesVector(typeof doc.buildFreshPagesHtml === 'function' ? doc.buildFreshPagesHtml() : doc.pagesHtml);
        return true;
    }

    window.BU_SERTIFIKAT_PDF = {
        PRESET_PRESTASI: PRESET_PRESTASI,
        isQrReady: isQrReady,
        formatIndoDate: formatIndoDate,
        formatNomorPreview: formatNomorPreview,
        rankToGelar: rankToGelar,
        resolveInstitutionDefaults: resolveInstitutionDefaults,
        resolveSigners: resolveSigners,
        fillTemplateTokens: fillTemplateTokens,
        buildVerifyUrl: buildVerifyUrl,
        generateQrDataUrl: generateQrDataUrl,
        buildCertificateSheetHtml: buildCertificateSheetHtml,
        openCertificatePreview: openCertificatePreview,
        printCertificatesVector: printCertificatesVector,
        downloadActiveCertPdf: downloadActiveCertPdf,
        printActiveCertVector: printActiveCertVector
    };
})();
