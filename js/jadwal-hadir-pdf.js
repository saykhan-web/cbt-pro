(function () {
    'use strict';

    var HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];
    var BULAN_ID = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];

    var DEFAULT_KETENTUAN_JADWAL = [
        'Peserta didik wajib hadir di ruang ujian paling lambat 15 menit sebelum ujian dimulai.',
        'Peserta didik membawa alat tulis sendiri dan kartu peserta ujian selama pelaksanaan berlangsung.',
        'Dilarang bekerja sama, menyontek, atau membawa catatan yang tidak diizinkan selama ujian.',
        'Jika berhalangan hadir karena sakit atau keperluan mendesak, wali wajib melapor kepada panitia/wali kelas.',
        'Peserta didik yang terlambat hanya diperbolehkan mengikuti ujian sesuai sisa waktu yang tersedia.',
        'Ketentuan tambahan lainnya akan disampaikan oleh panitia ujian madrasah/sekolah.'
    ];

    var DEFAULT_KETERANGAN_HADIR = [
        'Dibuat rangkap sesuai kebutuhan panitia ujian, wali kelas, dan arsip madrasah.',
        'Pengawas ruang menyilang nama peserta yang tidak hadir dan mencatat alasannya pada kolom Ket.',
        'Kolom Nilai dapat diisi langsung oleh pengawas/korektor atau dicetak otomatis dari Data Nilai.'
    ];

    function esc(str) {
        return String(str === null || str === undefined ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function parseIsoDate(dateStr) {
        var s = String(dateStr || '').trim();
        var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (!m) return null;
        var y = parseInt(m[1], 10);
        var mo = parseInt(m[2], 10) - 1;
        var d = parseInt(m[3], 10);
        var dt = new Date(y, mo, d);
        if (isNaN(dt.getTime())) return null;
        return dt;
    }

    function formatHariTanggalIndonesia(dateStr) {
        var dt = parseIsoDate(dateStr);
        if (!dt) return String(dateStr || '-');
        return HARI_ID[dt.getDay()] + ', ' + dt.getDate() + ' ' + BULAN_ID[dt.getMonth()] + ' ' + dt.getFullYear();
    }

    function formatHariOnly(dateStr) {
        var dt = parseIsoDate(dateStr);
        if (!dt) return '-';
        return HARI_ID[dt.getDay()];
    }

    function formatTanggalOnly(dateStr) {
        var dt = parseIsoDate(dateStr);
        if (!dt) return String(dateStr || '-');
        return String(dt.getDate()).padStart(2, '0') + ' ' + BULAN_ID[dt.getMonth()] + ' ' + dt.getFullYear();
    }

    function getKategoriFullTitle(kategoriUjian) {
        var k = String(kategoriUjian || 'PAS').trim().toUpperCase();
        if (k === 'PTS' || k === 'UTS') return 'PENILAIAN TENGAH SEMESTER (PTS)';
        if (k === 'PAS' || k === 'UAS') return 'PENILAIAN AKHIR SEMESTER (PAS)';
        return 'UJIAN ' + k;
    }

    function getSemesterLabel(semester) {
        var s = String(semester || '1').trim();
        if (s === '2' || s.toLowerCase() === 'genap') return 'GENAP';
        return 'GANJIL';
    }

    function getPimpinanInfo(sekolah, instansi) {
        var s = sekolah || {};
        var isPonpes = String(instansi || 'PONPES').trim().toUpperCase() === 'PONPES';
        var nama = (isPonpes ? (s.pimpinanPondokNama || s.kepalaSekolahNama) : (s.kepalaSekolahNama || s.pimpinanPondokNama)) || 'Pimpinan Lembaga';
        var nip = (isPonpes ? (s.pimpinanPondokNip || s.kepalaSekolahNip) : (s.kepalaSekolahNip || s.pimpinanPondokNip)) || '';
        var jabatan = s.raportJabatanPimpinan || (isPonpes ? 'Pimpinan Pondok' : 'Kepala Sekolah / Madrasah');
        return { nama: nama, nip: nip, jabatan: jabatan };
    }

    function resolveLogoPair(sekolah, instansiMeta) {
        var s = sekolah || {};
        var defaults = (window.BU_RAPORT_PDF && window.BU_RAPORT_PDF.ASSET_DEFAULTS) || {
            logoKiri: './assets/raport/logo-kemenag.png',
            logoKanan: './assets/raport/logo-bu.png'
        };
        var kiri = (s.raportLogoKiriUrl && String(s.raportLogoKiriUrl).trim()) || defaults.logoKiri;
        var kanan = (s.raportLogoKananUrl && String(s.raportLogoKananUrl).trim())
            || (s.sertifikatLogoUrl && String(s.sertifikatLogoUrl).trim())
            || (instansiMeta && instansiMeta.logoUrl && String(instansiMeta.logoUrl).trim())
            || defaults.logoKanan;
        return { kiri: kiri, kanan: kanan };
    }

    function parseLineList(rawText, fallbackArr) {
        var lines = String(rawText || '')
            .split(/\r?\n/)
            .map(function (l) { return l.replace(/^\s*\d+[\.\)]\s*/, '').trim(); })
            .filter(Boolean);
        return lines.length ? lines : fallbackArr.slice();
    }

    /**
     * Build 1:1 A4 Portrait HTML pages for Jadwal Ujian (matching reference template).
     * Automatically splits across pages if there are many schedule rows (> 16 rows/page).
     */
    function buildJadwalPages(opts) {
        var o = opts || {};
        var rows = Array.isArray(o.rows) ? o.rows.slice() : [];
        var sekolah = o.sekolah || {};
        var instansiMeta = o.instansiMeta || {};
        var filters = o.filters || {};
        var cfg = o.config || {};

        var selectedClasses = Array.isArray(o.selectedClasses) && o.selectedClasses.length
            ? o.selectedClasses.slice()
            : (Array.isArray(o.kelasList) && o.kelasList.length ? o.kelasList.slice() : ['Semua Kelas']);
        var mergedSingleCol = Boolean(o.mergedSingleCol) || selectedClasses.length <= 1;

        var yayasan = cfg.yayasan || sekolah.raportYayasan || 'YAYASAN PENDIDIKAN ISLAM';
        var lembaga = cfg.lembaga || sekolah.raportNamaPondok || sekolah.namaMadrasah || instansiMeta.nama || 'MADRASAH / PONDOK PESANTREN';
        var alamat = cfg.alamat || sekolah.alamatMadrasah || '';
        var telpWeb = cfg.jadwalTelpWeb !== undefined ? cfg.jadwalTelpWeb : (sekolah.jadwalTelpWeb || '');
        var showLogoKop = Boolean(cfg.showLogoKop);
        var logos = resolveLogoPair(sekolah, instansiMeta);

        var headerBg = cfg.jadwalHeaderColor || sekolah.jadwalHeaderColor || '#70C8F5';
        var subjudul = String(cfg.jadwalSubjudul !== undefined ? cfg.jadwalSubjudul : (sekolah.jadwalSubjudul || '')).trim();
        var katTitle = getKategoriFullTitle(filters.kategoriUjian);
        var semLabel = getSemesterLabel(filters.semester);
        var tp = filters.tahunPelajaran || sekolah.tahunPelajaranAktif || '2026/2027';

        var tempat = sekolah.tempatTtdRaport || sekolah.raportSubLokasi || 'Kota';
        var tglCetakRaw = cfg.jadwalTanggalCetak || sekolah.jadwalTanggalCetak || sekolah.tanggalRaport || new Date().toISOString().slice(0, 10);
        var tglCetakStr = parseIsoDate(tglCetakRaw) ? formatTanggalOnly(tglCetakRaw) : tglCetakRaw;
        var pimpinan = getPimpinanInfo(sekolah, o.instansi);
        var showTtdImg = Boolean(cfg.showTtdImg);
        var ttdImg = showTtdImg ? (sekolah.sertifikatTtdKananImg || '') : '';
        var stampImg = showTtdImg ? (sekolah.sertifikatStempelImg || '') : '';
        var ketentuanLines = parseLineList(
            cfg.jadwalKetentuan !== undefined ? cfg.jadwalKetentuan : sekolah.jadwalKetentuan,
            DEFAULT_KETENTUAN_JADWAL
        );

        // Sort & group rows by tanggal
        rows.sort(function (a, b) {
            if (a.tanggal !== b.tanggal) return String(a.tanggal || '') < String(b.tanggal || '') ? -1 : 1;
            return (parseInt(a.jamKe, 10) || 0) - (parseInt(b.jamKe, 10) || 0);
        });

        var dayGroups = [];
        var dayMap = {};
        rows.forEach(function (r) {
            var key = String(r.tanggal || 'Tanpa Tanggal').trim();
            if (!dayMap[key]) {
                dayMap[key] = { tanggal: key, items: [] };
                dayGroups.push(dayMap[key]);
            }
            dayMap[key].items.push(r);
        });

        // Paginate day groups cleanly so no single day gets awkwardly split (max ~15 session rows per page)
        var MAX_ROWS_PER_PAGE = 15;
        var pageGroupChunks = [];
        var currentChunk = [];
        var currentRowCount = 0;

        dayGroups.forEach(function (grp, gIdx) {
            grp.dayNo = gIdx + 1;
            if (currentChunk.length > 0 && currentRowCount + grp.items.length > MAX_ROWS_PER_PAGE) {
                pageGroupChunks.push(currentChunk);
                currentChunk = [];
                currentRowCount = 0;
            }
            currentChunk.push(grp);
            currentRowCount += grp.items.length;
        });
        if (currentChunk.length > 0 || pageGroupChunks.length === 0) {
            pageGroupChunks.push(currentChunk);
        }

        var mapelColWidthPct = 50;
        var perClassWidth = mergedSingleCol
            ? mapelColWidthPct
            : Math.max(10, Math.floor((mapelColWidthPct / selectedClasses.length) * 10) / 10);

        var theadHtml = mergedSingleCol
            ? '<tr>' +
                '<th style="width:6%;">NO.</th>' +
                '<th style="width:22%;">HARI / TANGGAL</th>' +
                '<th style="width:7%;">JAM KE-</th>' +
                '<th style="width:15%;">WAKTU</th>' +
                '<th style="width:50%;">MATA PELAJARAN</th>' +
              '</tr>'
            : '<tr>' +
                '<th rowspan="2" style="width:6%;">NO.</th>' +
                '<th rowspan="2" style="width:22%;">HARI / TANGGAL</th>' +
                '<th rowspan="2" style="width:7%;">JAM KE-</th>' +
                '<th rowspan="2" style="width:15%;">WAKTU</th>' +
                '<th colspan="' + selectedClasses.length + '">MATA PELAJARAN</th>' +
              '</tr><tr>' +
                selectedClasses.map(function (kls) {
                    return '<th style="width:' + perClassWidth + '%;">' + esc(kls) + '</th>';
                }).join('') +
              '</tr>';

        return pageGroupChunks.map(function (chunk, pageIdx) {
            var isLastPage = pageIdx === pageGroupChunks.length - 1;
            var tbodyHtml = '';

            if (!chunk.length) {
                var totalCols = mergedSingleCol ? 5 : (4 + selectedClasses.length);
                tbodyHtml = '<tr><td colspan="' + totalCols + '" style="padding:18px;color:#555;">Belum ada baris jadwal ujian yang ditambahkan.</td></tr>';
            } else {
                chunk.forEach(function (grp) {
                    var rowSpan = grp.items.length;
                    var dayText = formatHariTanggalIndonesia(grp.tanggal);
                    grp.items.forEach(function (item, iIdx) {
                        var mapelByKelas = item.mapelByKelas || {};
                        var trClass = iIdx === 0 ? ' class="jdh-day-start"' : '';
                        var dayCells = iIdx === 0
                            ? '<td rowspan="' + rowSpan + '" class="jdh-cell-no">' + grp.dayNo + '</td>' +
                              '<td rowspan="' + rowSpan + '" class="jdh-cell-day">' + esc(dayText) + '</td>'
                            : '';

                        var mapelCells = '';
                        if (mergedSingleCol) {
                            var firstCls = selectedClasses[0];
                            var mVal = mapelByKelas[firstCls];
                            if (!mVal) {
                                var vals = Object.keys(mapelByKelas).map(function (k) { return mapelByKelas[k]; }).filter(Boolean);
                                mVal = vals[0] || '-';
                            }
                            mapelCells = '<td>' + esc(mVal) + '</td>';
                        } else {
                            mapelCells = selectedClasses.map(function (kls) {
                                return '<td>' + esc(mapelByKelas[kls] || '-') + '</td>';
                            }).join('');
                        }

                        tbodyHtml += '<tr' + trClass + '>' +
                            dayCells +
                            '<td class="jdh-cell-jam">' + esc(item.jamKe || (iIdx + 1)) + '</td>' +
                            '<td class="jdh-cell-waktu">' + esc(item.waktu || '-') + '</td>' +
                            mapelCells +
                        '</tr>';
                    });
                });
            }

            var kopLogoLeft = showLogoKop ? '<img class="jdh-jadwal-kop-logo" src="' + esc(logos.kiri) + '" alt="">' : '';
            var kopLogoRight = showLogoKop ? '<img class="jdh-jadwal-kop-logo" src="' + esc(logos.kanan) + '" alt="">' : '';

            var footerHtml = isLastPage
                ? '<div class="jdh-jadwal-sign-wrap">' +
                    '<div class="jdh-jadwal-sign-box">' +
                        '<div>' + esc(tempat) + ', ' + esc(tglCetakStr) + '</div>' +
                        '<div>' + esc(pimpinan.jabatan) + '</div>' +
                        '<div class="jdh-jadwal-sign-space">' +
                            (stampImg ? '<img class="jdh-jadwal-stamp-img" src="' + esc(stampImg) + '" alt="">' : '') +
                            (ttdImg ? '<img class="jdh-jadwal-sign-img" src="' + esc(ttdImg) + '" alt="">' : '') +
                        '</div>' +
                        '<div class="jdh-jadwal-sign-name">' + esc(pimpinan.nama) + '</div>' +
                        (pimpinan.nip && pimpinan.nip !== '-' ? '<div class="jdh-jadwal-sign-nip">NIP. ' + esc(pimpinan.nip) + '</div>' : '') +
                    '</div>' +
                  '</div>' +
                  '<div class="jdh-jadwal-ketentuan">' +
                    '<div class="jdh-jadwal-ketentuan-title">Ketentuan pelaksanaan:</div>' +
                    '<ol>' + ketentuanLines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' +
                  '</div>'
                : '<div style="margin-top:auto;text-align:right;font-size:8pt;color:#444;">Halaman ' + (pageIdx + 1) + ' dari ' + pageGroupChunks.length + '</div>';

            return '<div class="jdh-page jdh-jadwal-page" style="--jdh-header-bg:' + esc(headerBg) + ';">' +
                '<div class="jdh-jadwal-kop">' +
                    kopLogoLeft +
                    '<div class="jdh-jadwal-kop-text">' +
                        '<div class="jdh-jadwal-kop-yayasan">' + esc(yayasan) + '</div>' +
                        '<div class="jdh-jadwal-kop-lembaga">' + esc(lembaga) + '</div>' +
                        (alamat ? '<div class="jdh-jadwal-kop-alamat">' + esc(alamat) + '</div>' : '') +
                        (telpWeb ? '<div class="jdh-jadwal-kop-kontak">' + esc(telpWeb) + '</div>' : '') +
                    '</div>' +
                    kopLogoRight +
                '</div>' +
                '<div class="jdh-jadwal-title-block">' +
                    '<div class="jdh-jadwal-title-main">JADWAL ' + esc(katTitle) + ' ' + esc(semLabel) +
                        (subjudul ? ' <span class="jdh-jadwal-title-sub">' + esc(subjudul) + '</span>' : '') +
                    '</div>' +
                    '<div class="jdh-jadwal-title-main">TAHUN PELAJARAN ' + esc(tp) + '</div>' +
                '</div>' +
                '<div class="jdh-jadwal-table-frame">' +
                    '<table class="jdh-jadwal-table">' +
                        '<thead>' + theadHtml + '</thead>' +
                        '<tbody>' + tbodyHtml + '</tbody>' +
                    '</table>' +
                '</div>' +
                footerHtml +
            '</div>';
        });
    }

    /**
     * Build 1:1 A4 Portrait HTML pages for Daftar Hadir Peserta + Kolom Nilai
     * (matching reference template + user-requested Nilai column).
     * Supports 1 session or batch of sessions (all subjects in schedule).
     */
    function buildDaftarHadirPages(opts) {
        var o = opts || {};
        var sekolah = o.sekolah || {};
        var instansiMeta = o.instansiMeta || {};
        var filters = o.filters || {};
        var students = Array.isArray(o.students) ? o.students : [];
        var gradesByMapel = o.gradesByMapel || {};
        var includeNilai = Boolean(o.includeNilai);
        var sessions = Array.isArray(o.sessions) && o.sessions.length ? o.sessions : [{}];

        var logos = resolveLogoPair(sekolah, instansiMeta);
        var katTitle = getKategoriFullTitle(filters.kategoriUjian);
        var semLabel = getSemesterLabel(filters.semester);
        var tp = filters.tahunPelajaran || sekolah.tahunPelajaranAktif || '2026/2027';

        var kotaKab = o.kotaKab || sekolah.hadirKotaKab || sekolah.raportKabupaten || sekolah.tempatTtdRaport || '-';
        var kodeKota = o.kodeKota || sekolah.hadirKodeKota || ('SMT ' + (filters.semester || '1'));
        var namaLembaga = o.namaLembaga || sekolah.raportNamaPondok || sekolah.namaMadrasah || instansiMeta.nama || '-';
        var kodeSekolah = o.kodeSekolah || sekolah.hadirKodeSekolah || sekolah.nsm || '-';
        var footerBarText = sekolah.raportYayasan || namaLembaga || 'LEMBAGA PENDIDIKAN';

        var labelKiri = o.labelKiri || sekolah.hadirLabelKiri || 'Pengawas I';
        var labelKanan = o.labelKanan || sekolah.hadirLabelKanan || 'Pengawas II';
        var namaKiri = String(o.namaKiri || '').trim();
        var nipKiri = String(o.nipKiri || '').trim();
        var namaKanan = String(o.namaKanan || '').trim();
        var nipKanan = String(o.nipKanan || '').trim();
        var keteranganLines = parseLineList(
            o.keterangan !== undefined ? o.keterangan : sekolah.hadirKeterangan,
            DEFAULT_KETERANGAN_HADIR
        );

        var ROWS_PER_PAGE = 25;
        var allPages = [];

        sessions.forEach(function (sess) {
            var mapelName = String(sess.mapel || '-').trim();
            var kelasName = String(sess.kelas || filters.kelas || '-').trim();
            var ruangName = String(sess.ruang || o.ruang || '').trim();
            var ruangDisplay = ruangName ? (kelasName + ' / ' + ruangName) : kelasName;
            var hariStr = sess.tanggal ? formatHariOnly(sess.tanggal) : (sess.hari || '-');
            var tglStr = sess.tanggal ? formatTanggalOnly(sess.tanggal) : '-';
            var sesiStr = String(sess.jamKe || sess.sesi || '1').trim();
            var pukulStr = String(sess.waktu || sess.pukul || '-').trim();

            var mapelGradeMap = includeNilai ? (gradesByMapel[mapelName.toLowerCase()] || {}) : {};

            // Split students into pages of 25 rows (exact match with Image 2!)
            var totalStudents = students.length;
            var pageCount = Math.max(1, Math.ceil(totalStudents / ROWS_PER_PAGE));

            for (var pIdx = 0; pIdx < pageCount; pIdx++) {
                var startIdx = pIdx * ROWS_PER_PAGE;
                var slice = students.slice(startIdx, startIdx + ROWS_PER_PAGE);
                var isLastSessionPage = pIdx === pageCount - 1;

                var rowsHtml = '';
                if (!slice.length) {
                    rowsHtml = '<tr><td colspan="6" style="text-align:center;padding:18px;color:#555;">Belum ada siswa aktif terdaftar pada kelas ' + esc(kelasName) + '.</td></tr>';
                } else {
                    slice.forEach(function (stu, idx) {
                        var nomor = startIdx + idx + 1;
                        var idCode = stu.nisn || stu.nis || stu.id || '-';
                        var isOdd = (nomor % 2) === 1;
                        var ttdClass = isOdd ? 'jdh-hadir-col-ttd jdh-ttd-odd' : 'jdh-hadir-col-ttd jdh-ttd-even';
                        var nilaiVal = '';
                        if (includeNilai) {
                            var foundScore = mapelGradeMap[String(stu.nama || '').trim().toLowerCase()];
                            if (foundScore !== undefined && foundScore !== null && foundScore !== '') {
                                nilaiVal = String(foundScore);
                            }
                        }

                        rowsHtml += '<tr>' +
                            '<td class="jdh-hadir-col-no">' + nomor + '</td>' +
                            '<td class="jdh-hadir-col-nis">' + esc(idCode) + '</td>' +
                            '<td class="jdh-hadir-col-nama">' + esc(stu.nama) + '</td>' +
                            '<td class="' + ttdClass + '">' + nomor + '.</td>' +
                            '<td class="jdh-hadir-col-nilai">' + esc(nilaiVal) + '</td>' +
                            '<td class="jdh-hadir-col-ket"></td>' +
                        '</tr>';
                    });
                }

                var bottomBlockHtml = isLastSessionPage
                    ? '<div class="jdh-hadir-bottom">' +
                        '<div class="jdh-hadir-notes">' +
                            '<div class="jdh-hadir-notes-title">Keterangan :</div>' +
                            '<ol>' + keteranganLines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' +
                        '</div>' +
                        '<div class="jdh-hadir-footer-grid">' +
                            '<div class="jdh-hadir-rekap-box">' +
                                '<div class="jdh-hadir-rekap-row"><span>Jumlah Peserta yang Seharusnya Hadir</span><span>: <span class="jdh-hadir-rekap-val">' + totalStudents + '</span> orang</span></div>' +
                                '<div class="jdh-hadir-rekap-row"><span>Jumlah Peserta yang Tidak Hadir</span><span>: <span class="jdh-hadir-rekap-val">&nbsp;</span> orang</span></div>' +
                                '<div class="jdh-hadir-rekap-row is-bold"><span>Jumlah Peserta Hadir</span><span>: <span class="jdh-hadir-rekap-val">&nbsp;</span> orang</span></div>' +
                            '</div>' +
                            '<div class="jdh-hadir-signers">' +
                                '<div class="jdh-hadir-signer-col">' +
                                    '<div class="jdh-hadir-signer-role">' + esc(labelKiri) + '</div>' +
                                    '<div class="jdh-hadir-signer-name">( ' + esc(namaKiri || '....................................') + ' )</div>' +
                                    '<div class="jdh-hadir-signer-nip">NIP. ' + esc(nipKiri) + '</div>' +
                                '</div>' +
                                '<div class="jdh-hadir-signer-col">' +
                                    '<div class="jdh-hadir-signer-role">' + esc(labelKanan) + '</div>' +
                                    '<div class="jdh-hadir-signer-name">( ' + esc(namaKanan || '....................................') + ' )</div>' +
                                    '<div class="jdh-hadir-signer-nip">NIP. ' + esc(nipKanan) + '</div>' +
                                '</div>' +
                            '</div>' +
                        '</div>' +
                      '</div>'
                    : '<div class="jdh-hadir-page-num">Bersambung ke halaman berikutnya (Halaman ' + (pIdx + 1) + ' dari ' + pageCount + ')</div>';

                var pageHtml = '<div class="jdh-page jdh-hadir-page">' +
                    '<div class="jdh-hadir-kop">' +
                        '<div class="jdh-hadir-logo-box"><img src="' + esc(logos.kiri) + '" alt=""></div>' +
                        '<div class="jdh-hadir-kop-center">' +
                            '<div class="jdh-hadir-kop-title">DAFTAR HADIR PESERTA</div>' +
                            '<div class="jdh-hadir-kop-title">' + esc(katTitle) + ' ' + esc(semLabel) + '</div>' +
                            '<div class="jdh-hadir-kop-title">TAHUN PELAJARAN ' + esc(tp) + '</div>' +
                        '</div>' +
                        '<div class="jdh-hadir-logo-box"><img src="' + esc(logos.kanan) + '" alt=""></div>' +
                    '</div>' +
                    '<div class="jdh-hadir-meta-grid">' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">KOTA/KABUPATEN</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(kotaKab) + '</span></div>' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl-sm">SEMESTER</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(kodeKota) + '</span></div>' +

                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">SEKOLAH/MADRASAH</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(namaLembaga) + '</span></div>' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl-sm">NSM / KODE</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(kodeSekolah) + '</span></div>' +

                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">KELAS / RUANG</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(ruangDisplay) + '</span></div>' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl-sm">SESI / JAM</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(sesiStr) + '</span></div>' +

                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">HARI</span><span class="jdh-hadir-meta-colon">:</span><div class="jdh-hadir-meta-split"><span class="jdh-hadir-meta-val">' + esc(hariStr) + '</span><span>TANGGAL :</span><span class="jdh-hadir-meta-val">' + esc(tglStr) + '</span></div></div>' +
                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl-sm">PUKUL</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(pukulStr) + '</span></div>' +

                        '<div class="jdh-hadir-meta-row"><span class="jdh-hadir-meta-lbl">MATA PELAJARAN</span><span class="jdh-hadir-meta-colon">:</span><span class="jdh-hadir-meta-val">' + esc(mapelName) + '</span></div>' +
                        '<div></div>' +
                    '</div>' +
                    '<table class="jdh-hadir-table">' +
                        '<thead><tr>' +
                            '<th class="jdh-hadir-col-no">No.</th>' +
                            '<th class="jdh-hadir-col-nis">NIS / NISN</th>' +
                            '<th class="jdh-hadir-col-nama">Nama Peserta</th>' +
                            '<th class="jdh-hadir-col-ttd">Tanda Tangan</th>' +
                            '<th class="jdh-hadir-col-nilai">Nilai</th>' +
                            '<th class="jdh-hadir-col-ket">Ket</th>' +
                        '</tr></thead>' +
                        '<tbody>' + rowsHtml + '</tbody>' +
                    '</table>' +
                    bottomBlockHtml +
                    '<div class="jdh-hadir-bottom-bar">' +
                        '<div class="jdh-hadir-bar-sq"></div>' +
                        '<div class="jdh-hadir-bar-center">' + esc(footerBarText) + '</div>' +
                        '<div class="jdh-hadir-bar-sq"></div>' +
                    '</div>' +
                '</div>';

                allPages.push(pageHtml);
            }
        });

        return allPages;
    }

    function openJadwalPreview(opts) {
        if (!window.BU_RAPORT_PDF || typeof window.BU_RAPORT_PDF.openCustomPreview !== 'function') {
            if (typeof Swal !== 'undefined') Swal.fire('Error', 'Modul pratinjau PDF belum siap. Muat ulang halaman.', 'error');
            return;
        }
        var pages = buildJadwalPages(opts);
        var f = (opts && opts.filters) || {};
        var katSlug = String(f.kategoriUjian || 'PAS').replace(/[^a-zA-Z0-9]+/g, '_');
        var semSlug = getSemesterLabel(f.semester);
        var tpSlug = String(f.tahunPelajaran || '2026').replace(/[^a-zA-Z0-9]+/g, '_');
        var instSlug = String((opts && opts.instansi) || 'INSTANSI').replace(/[^a-zA-Z0-9]+/g, '_');

        window.BU_RAPORT_PDF.openCustomPreview(
            {
                title: 'Jadwal Ujian ' + katSlug + ' ' + semSlug,
                fileName: 'Jadwal_Ujian_' + instSlug + '_' + katSlug + '_' + semSlug + '_' + tpSlug + '.pdf',
                orientation: 'portrait',
                pagesHtml: pages
            },
            'Jadwal Ujian A4 Portrait | ' + katSlug + ' ' + semSlug + ' TP ' + (f.tahunPelajaran || '') + ' (' + pages.length + ' halaman)',
            'Pratinjau Jadwal Ujian (A4 Portrait)'
        );
    }

    function openDaftarHadirPreview(opts) {
        if (!window.BU_RAPORT_PDF || typeof window.BU_RAPORT_PDF.openCustomPreview !== 'function') {
            if (typeof Swal !== 'undefined') Swal.fire('Error', 'Modul pratinjau PDF belum siap. Muat ulang halaman.', 'error');
            return;
        }
        var pages = buildDaftarHadirPages(opts);
        var f = (opts && opts.filters) || {};
        var kelasSlug = String(f.kelas || 'Kelas').replace(/[^a-zA-Z0-9]+/g, '_');
        var katSlug = String(f.kategoriUjian || 'PAS').replace(/[^a-zA-Z0-9]+/g, '_');
        var sessions = Array.isArray(opts.sessions) ? opts.sessions : [];
        var mapelSlug = sessions.length === 1
            ? String(sessions[0].mapel || 'Mapel').replace(/[^a-zA-Z0-9]+/g, '_')
            : 'Paket_Jadwal';

        window.BU_RAPORT_PDF.openCustomPreview(
            {
                title: 'Daftar Hadir ' + (f.kelas || '') + ' - ' + mapelSlug,
                fileName: 'Daftar_Hadir_' + kelasSlug + '_' + mapelSlug + '_' + katSlug + '.pdf',
                orientation: 'portrait',
                pagesHtml: pages
            },
            'Daftar Hadir A4 Portrait | Kelas ' + (f.kelas || '') + ' · ' + sessions.length + ' sesi (' + pages.length + ' halaman)',
            'Pratinjau Daftar Hadir Peserta (A4 Portrait)'
        );
    }

    window.BU_JADWAL_HADIR_PDF = {
        DEFAULT_KETENTUAN_JADWAL: DEFAULT_KETENTUAN_JADWAL,
        DEFAULT_KETERANGAN_HADIR: DEFAULT_KETERANGAN_HADIR,
        formatHariTanggalIndonesia: formatHariTanggalIndonesia,
        formatHariOnly: formatHariOnly,
        formatTanggalOnly: formatTanggalOnly,
        buildJadwalPages: buildJadwalPages,
        buildDaftarHadirPages: buildDaftarHadirPages,
        openJadwalPreview: openJadwalPreview,
        openDaftarHadirPreview: openDaftarHadirPreview
    };
})();
