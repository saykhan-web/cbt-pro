(function () {
    'use strict';

    var ASSET_DEFAULTS = {
        watermark: '/cbt-pro/assets/raport/watermark-bu.png',
        logoKiri: '/cbt-pro/assets/raport/logo-kemenag.png',
        logoKanan: '/cbt-pro/assets/raport/logo-bu.png'
    };

    var lastRaportBundle = null;
    var lastRaportJenis = 'nilai';
    var lastCustomDoc = null; // { title, fileName, orientation: 'portrait'|'landscape', pagesHtml: [...] }

    function esc(v) {
        return String(v === undefined || v === null ? '' : v)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function resolveAssets(sekolah) {
        var s = sekolah || {};
        var wmActive = String(s.raportWatermarkAktif !== undefined ? s.raportWatermarkAktif : 'true').toLowerCase() !== 'false';
        var qrActive = String(s.raportQrAktif !== undefined ? s.raportQrAktif : 'true').toLowerCase() !== 'false';
        var wmOpacity = parseFloat(s.raportWatermarkOpasitas);
        if (isNaN(wmOpacity) || wmOpacity < 0 || wmOpacity > 1) wmOpacity = 0.18;

        return {
            wmActive: wmActive,
            qrActive: qrActive,
            wmOpacity: wmOpacity,
            watermarkUrl: (s.raportWatermarkUrl && s.raportWatermarkUrl.trim()) || ASSET_DEFAULTS.watermark,
            logoKiriUrl: (s.raportLogoKiriUrl && s.raportLogoKiriUrl.trim()) || ASSET_DEFAULTS.logoKiri,
            logoKananUrl: (s.raportLogoKananUrl && s.raportLogoKananUrl.trim()) || ASSET_DEFAULTS.logoKanan
        };
    }

    function isPublicRaportVerifyHost(loc) {
        if (!loc || !loc.protocol || !loc.hostname) return false;
        if (loc.protocol !== 'https:' && loc.protocol !== 'http:') return false;
        var host = String(loc.hostname).toLowerCase();
        if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') return false;
        if (/\.googleusercontent\.com$/i.test(host) || host === 'script.google.com') return false;
        if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host)) return false;
        return true;
    }

    function buildRaportVerifyUrl(kodeVerifikasi) {
        var origin = (typeof window !== 'undefined' && window.location && window.location.origin && /^https?:/i.test(window.location.origin)) ? window.location.origin : '';
        var baseDir = '/';
        try {
            if (isPublicRaportVerifyHost(window.location)) {
                origin = window.location.origin;
                baseDir = String(window.location.pathname || '/').replace(/\/[^/]*$/, '/');
            }
        } catch (e) {}
        var code = encodeURIComponent(String(kodeVerifikasi || 'PRATINJAU'));
        return origin + baseDir + '?verify_raport=' + code;
    }

    function generateRaportQrDataUrl(text) {
        try {
            if (typeof window.QRCode !== 'function') return '';
            var host = document.createElement('div');
            host.style.position = 'fixed';
            host.style.left = '-9999px';
            host.style.top = '-9999px';
            document.body.appendChild(host);
            new window.QRCode(host, {
                text: String(text || ''),
                width: 240,
                height: 240,
                colorDark: '#000000',
                colorLight: '#FFFFFF',
                correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.H : 2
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

    function buildRaportQrBlockHtml(student, assets) {
        if (!assets || !assets.qrActive) return '<div class="bu-raport-qr-slot"></div>';
        var kode = String((student && student.kodeVerifikasi) || 'PRATINJAU').trim() || 'PRATINJAU';
        var verifyUrl = buildRaportVerifyUrl(kode);
        var qrDataUrl = generateRaportQrDataUrl(verifyUrl);
        if (!qrDataUrl) return '<div class="bu-raport-qr-slot"></div>';
        var logoSrc = assets.logoKananUrl || ASSET_DEFAULTS.logoKanan;

        return '' +
            '<div class="bu-raport-qr-slot">' +
                '<div class="bu-raport-qr-card">' +
                    '<div class="bu-raport-qr-frame">' +
                        '<img class="bu-raport-qr-img" src="' + esc(qrDataUrl) + '" alt="QR Keabsahan E-Raport">' +
                        '<span class="bu-raport-qr-logo-badge">' +
                            '<img class="bu-raport-qr-logo" ' + imgAttrs(logoSrc, ASSET_DEFAULTS.logoKanan) + ' alt="Logo Sekolah">' +
                        '</span>' +
                    '</div>' +
                    '<div class="bu-raport-qr-title">Keabsahan E-Raport</div>' +
                    '<div class="bu-raport-qr-code">' + esc(kode) + '</div>' +
                    '<div class="bu-raport-qr-hint">Scan QR untuk verifikasi</div>' +
                '</div>' +
            '</div>';
    }

    function imgAttrs(url, fallbackUrl) {
        var isData = typeof url === 'string' && url.indexOf('data:') === 0;
        var isSameOrigin = typeof url === 'string' && (url.indexOf('/') === 0 || (window.location && url.indexOf(window.location.origin) === 0));
        var corsAttr = (!isData && isSameOrigin) ? ' crossorigin="anonymous"' : '';
        var onErr = fallbackUrl
            ? ' onerror="this.onerror=null;this.src=\'' + esc(fallbackUrl) + '\'"'
            : ' onerror="this.style.display=\'none\'"';
        return 'src="' + esc(url) + '"' + corsAttr + onErr;
    }

    function renderWatermarkHtml(assets) {
        if (!assets.wmActive) return '';
        return '<img class="bu-raport-wm" ' + imgAttrs(assets.watermarkUrl) + ' alt="" style="opacity:' + assets.wmOpacity + ';" onerror="this.style.display=\'none\'">';
    }

    function buildSampulPageHtml(student, sekolah, assets) {
        var b = student.biodata || {};
        var yayasan = sekolah.raportYayasan || 'YAYASAN PENDIDIKAN ISLAM';
        var pondok = sekolah.raportNamaPondok || 'PONDOK PESANTREN / MADRASAH';
        var kab = sekolah.raportKabupaten || 'KABUPATEN ROKAN HILIR';
        var prov = sekolah.raportProvinsi || 'PROVINSI RIAU';

        return '' +
            '<div class="bu-raport-page bu-page-sampul">' +
                renderWatermarkHtml(assets) +
                '<div class="bu-raport-inner">' +
                    '<div class="bu-sampul-top">' +
                        '<img class="bu-sampul-logo" ' + imgAttrs(assets.logoKananUrl) + ' alt="Logo Yayasan">' +
                        '<div class="bu-sampul-yayasan">' + esc(yayasan) + '</div>' +
                        '<div class="bu-sampul-heading">LAPORAN HASIL BELAJAR</div>' +
                        '<div class="bu-sampul-pondok">' + esc(pondok) + '</div>' +
                    '</div>' +
                    '<div class="bu-sampul-mid-space"></div>' +
                    '<div class="bu-sampul-meta">' +
                        '<table>' +
                            '<tr><td class="lbl">NAMA</td><td class="sep">:</td><td>' + esc(b.nama_siswa) + '</td></tr>' +
                            '<tr><td class="lbl">NIS</td><td class="sep">:</td><td>' + esc(b.nis) + '</td></tr>' +
                            '<tr><td class="lbl">NIS NASIONAL</td><td class="sep">:</td><td>' + esc(b.nisn) + '</td></tr>' +
                        '</table>' +
                    '</div>' +
                    '<div class="bu-sampul-bottom">' +
                        '<div>' + esc(kab) + '</div>' +
                        '<div>' + esc(prov) + '</div>' +
                    '</div>' +
                '</div>' +
            '</div>';
    }

    function buildIdentitasPageHtml(student, sekolah, assets) {
        var b = student.biodata || {};
        var yayasan = sekolah.raportYayasan || 'YAYASAN PENDIDIKAN ISLAM';
        var pondokShort = (sekolah.namaMadrasah && sekolah.namaMadrasah.trim()) || 'PONDOK PESANTREN / MADRASAH';
        var subLokasi = sekolah.raportSubLokasi || 'Panca Mukti';
        var alamat = sekolah.alamatMadrasah || 'Kecamatan Bagan sinembah Raya, Kabupaten Rokan Hilir - Riau';
        var tempat = sekolah.tempatTtdRaport || subLokasi || 'Panca Mukti';
        var tgl = sekolah.tanggalCetakFormatted || '';
        var jabatan = sekolah.raportJabatanPimpinan || 'Pimpinan Pondok';
        var pimpinan = sekolah.pimpinanNama || sekolah.pimpinanPondokNama || sekolah.kepalaSekolahNama || 'SAMSU, S.Pd.I';
        var nip = sekolah.pimpinanNip || sekolah.pimpinanPondokNip || sekolah.kepalaSekolahNip || '';
        var ttl = [b.tempat_lahir, b.tanggal_lahir].filter(Boolean).join(', ');

        var fotoClean = String(b.foto || '').trim();
        var hasValidFoto = Boolean(fotoClean && fotoClean !== '-' && (fotoClean.indexOf('data:image/') === 0 || fotoClean.indexOf('http') === 0 || fotoClean.indexOf('/') === 0));
        var fotoHtml = hasValidFoto
            ? '<img src="' + esc(fotoClean) + '" alt="Foto ' + esc(b.nama_siswa) + '" onerror="this.parentNode.innerHTML=\'<span>Pas Foto<br>3 x 4</span>\'">'
            : '<span>Pas Foto<br>3 x 4</span>';

        return '' +
            '<div class="bu-raport-page bu-page-identitas">' +
                renderWatermarkHtml(assets) +
                '<div class="bu-raport-inner">' +
                    '<div class="bu-kop-wrap has-top-border">' +
                        '<img class="bu-kop-logo" ' + imgAttrs(assets.logoKiriUrl) + ' alt="Logo Kemenag">' +
                        '<div class="bu-kop-text">' +
                            '<div class="bu-kop-line1">' + esc(yayasan) + '</div>' +
                            '<div class="bu-kop-line2">' + esc(pondokShort) + '</div>' +
                            '<div class="bu-kop-line3">' + esc(subLokasi) + '</div>' +
                            '<div class="bu-kop-line4">' + esc(alamat) + '</div>' +
                        '</div>' +
                        '<img class="bu-kop-logo" ' + imgAttrs(assets.logoKananUrl) + ' alt="Logo Instansi">' +
                    '</div>' +
                    '<div class="bu-identitas-title">IDENTITAS PESERTA DIDIK</div>' +
                    '<table class="bu-identitas-table">' +
                        '<tr><td class="num">1.</td><td class="lbl">Nama Peserta Didik</td><td class="sep">:</td><td class="val">' + esc(b.nama_siswa) + '</td></tr>' +
                        '<tr><td class="num">2.</td><td class="lbl">NIS</td><td class="sep">:</td><td class="val">' + esc(b.nis) + '</td></tr>' +
                        '<tr><td class="num">3.</td><td class="lbl">NISN</td><td class="sep">:</td><td class="val">' + esc(b.nisn) + '</td></tr>' +
                        '<tr><td class="num">4.</td><td class="lbl">Tempat Tanggal Lahir</td><td class="sep">:</td><td class="val">' + esc(ttl) + '</td></tr>' +
                        '<tr><td class="num">5.</td><td class="lbl">Jenis Kelamin</td><td class="sep">:</td><td class="val">' + esc(b.jenis_kelamin) + '</td></tr>' +
                        '<tr><td class="num">6.</td><td class="lbl">Agama</td><td class="sep">:</td><td class="val">' + esc(b.agama) + '</td></tr>' +
                        '<tr><td class="num">7.</td><td class="lbl">Status Dalam Keluarga</td><td class="sep">:</td><td class="val">' + esc(b.status_dalam_keluarga) + '</td></tr>' +
                        '<tr><td class="num">8.</td><td class="lbl">Anak ke</td><td class="sep">:</td><td class="val">' + esc(b.anak_ke) + '</td></tr>' +
                        '<tr><td class="num">9.</td><td class="lbl">Alamat Peserta Didik</td><td class="sep">:</td><td class="val">' + esc(b.alamat_siswa) + '</td></tr>' +
                        '<tr><td class="num">10.</td><td class="lbl">Sekolah Asal</td><td class="sep">:</td><td class="val">' + esc(b.sekolah_asal) + '</td></tr>' +
                        '<tr><td class="num">11.</td><td class="lbl" colspan="3">Diterima di Sekolah ini</td></tr>' +
                        '<tr><td class="num"></td><td class="lbl sub-lbl">a. Di Kelas</td><td class="sep">:</td><td class="val">' + esc(b.diterima_di_kelas) + '</td></tr>' +
                        '<tr><td class="num"></td><td class="lbl sub-lbl">b. Pada Tanggal</td><td class="sep">:</td><td class="val">' + esc(b.diterima_tanggal) + '</td></tr>' +
                        '<tr><td class="num">12.</td><td class="lbl" colspan="3">Nama Orang Tua</td></tr>' +
                        '<tr><td class="num"></td><td class="lbl sub-lbl">a. Ayah</td><td class="sep">:</td><td class="val">' + esc(b.nama_ayah) + '</td></tr>' +
                        '<tr><td class="num"></td><td class="lbl sub-lbl">b. Ibu</td><td class="sep">:</td><td class="val">' + esc(b.nama_ibu) + '</td></tr>' +
                        '<tr><td class="num">13.</td><td class="lbl">Alamat Orang Tua</td><td class="sep">:</td><td class="val">' + esc(b.alamat_orang_tua) + '</td></tr>' +
                        '<tr><td class="num">14.</td><td class="lbl">Nomor Telepon Rumah</td><td class="sep">:</td><td class="val">' + esc(b.nomor_telepon) + '</td></tr>' +
                        '<tr><td class="num">15.</td><td class="lbl" colspan="3">Pekerjaan Orang Tua</td></tr>' +
                        '<tr><td class="num"></td><td class="lbl sub-lbl">a. Ayah</td><td class="sep">:</td><td class="val">' + esc(b.pekerjaan_ayah) + '</td></tr>' +
                        '<tr><td class="num"></td><td class="lbl sub-lbl">b. Ibu</td><td class="sep">:</td><td class="val">' + esc(b.pekerjaan_ibu) + '</td></tr>' +
                        '<tr><td class="num">16.</td><td class="lbl">Nama Wali Siswa</td><td class="sep">:</td><td class="val">' + esc(b.nama_wali) + '</td></tr>' +
                        '<tr><td class="num"></td><td class="lbl">Alamat Wali Siswa</td><td class="sep">:</td><td class="val">' + esc(b.alamat_wali) + '</td></tr>' +
                        '<tr><td class="num"></td><td class="lbl">Pekerjaan Wali Siswa</td><td class="sep">:</td><td class="val">' + esc(b.pekerjaan_wali) + '</td></tr>' +
                    '</table>' +
                    '<div class="bu-identitas-footer">' +
                        '<div class="bu-foto-box">' + fotoHtml + '</div>' +
                        '<div class="bu-identitas-sign">' +
                            '<div>' + esc(tempat) + (tgl ? ', ' + esc(tgl) : '') + '</div>' +
                            '<div>' + esc(jabatan) + '</div>' +
                            '<div class="bu-sign-gap"></div>' +
                            '<div class="bu-sign-name">' + esc(pimpinan) + '</div>' +
                            (nip && nip !== '-' ? '<div>NIP. ' + esc(nip) + '</div>' : '') +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</div>';
    }

    function buildNilaiPage1Html(student, sekolah, filters, assets) {
        var b = student.biodata || {};
        var rows = student.nilaiRows || [];
        var avg = student.rataRata || {};
        var rank = student.peringkat || {};
        var yayasan = sekolah.raportYayasan || 'YAYASAN PENDIDIKAN ISLAM';
        var pondok = sekolah.raportNamaPondok || 'PONDOK PESANTREN / MADRASAH';
        var alamat = sekolah.alamatMadrasah || 'Kecamatan Bagan Sinembah Raya, Kabupaten Rokan Hilir - Riau';
        var madrasahLabel = sekolah.namaMadrasah || 'Portal Madrasah / Sekolah';
        var nilaiMax = sekolah.raportNilaiMax || '100';
        var kkm = sekolah.raportKkm || '60';
        var kelasSem = (filters.kelas || b.kelas || '') + '/' + (filters.semesterNama || filters.semester || '');
        var katCode = String((filters && (filters.kategoriUjian || filters.kategori)) || 'PAS').trim().toUpperCase();
        var katHeading = (filters && filters.kategoriLabel)
            ? String(filters.kategoriLabel).trim().toUpperCase()
            : (katCode === 'PTS' ? 'UJIAN TENGAH SEMESTER' : 'UJIAN AKHIR SEMESTER');

        var compactClass = rows.length > 13 ? ' compact-rows' : '';
        var rowsHtml = '';
        rows.forEach(function (r) {
            var mapelDisplay = r.mapelArab
                ? esc(r.mapel) + ' / <span class="bu-ar">' + esc(r.mapelArab) + '</span>'
                : esc(r.mapel);
            rowsHtml += '' +
                '<tr class="bu-nilai-row">' +
                    '<td class="bu-cell-center">' + esc(r.terbilangId) + '</td>' +
                    '<td class="bu-cell-center">' + esc(r.angka) + '</td>' +
                    '<td class="bu-cell-ar-word"><span class="bu-ar">' + esc(r.terbilangArab) + '</span></td>' +
                    '<td class="bu-cell-ar-num"><span class="bu-ar">' + esc(r.angkaArab) + '</span></td>' +
                    '<td class="bu-cell-mapel">' + mapelDisplay + '</td>' +
                    '<td class="bu-cell-no">' + esc(r.no) + '</td>' +
                '</tr>';
        });

        var rankDisplay = (rank.angkaArab && rank.angkaArab !== '-')
            ? '( ' + esc(rank.terbilangId) + ' ) &nbsp;&nbsp;<span class="bu-ar">' + esc(rank.angkaArab) + '</span> &nbsp;&nbsp;:&nbsp;&nbsp;&nbsp;&nbsp; Peringkat / <span class="bu-ar">ترتيب</span>'
            : '- &nbsp;&nbsp;:&nbsp;&nbsp;&nbsp;&nbsp; Peringkat / <span class="bu-ar">ترتيب</span>';

        var naikVal = (student.naikKe && student.naikKe.trim()) ? student.naikKe.trim() : '-';
        var tidakNaikVal = (student.tidakNaikKe && student.tidakNaikKe.trim()) ? student.tidakNaikKe.trim() : '-';

        return '' +
            '<div class="bu-raport-page bu-page-nilai1">' +
                renderWatermarkHtml(assets) +
                '<div class="bu-raport-inner">' +
                    '<div class="bu-kop-wrap">' +
                        '<img class="bu-kop-logo" ' + imgAttrs(assets.logoKiriUrl) + ' alt="Logo Kemenag">' +
                        '<div class="bu-kop-text">' +
                            '<div class="bu-kop-line1">' + esc(yayasan) + '</div>' +
                            '<div class="bu-kop-line2">' + esc(pondok) + '</div>' +
                            '<div class="bu-kop-line4">' + esc(alamat) + '</div>' +
                        '</div>' +
                        '<img class="bu-kop-logo" ' + imgAttrs(assets.logoKananUrl) + ' alt="Logo Instansi">' +
                    '</div>' +
                    '<div class="bu-nilai-meta">' +
                        '<table>' +
                            '<tr><td class="k">NAMA</td><td class="c">:</td><td>' + esc(b.nama_siswa) + '</td></tr>' +
                            '<tr><td class="k">NIS</td><td class="c">:</td><td>' + esc(b.nis) + '</td></tr>' +
                            '<tr><td class="k">NISN</td><td class="c">:</td><td>' + esc(b.nisn) + '</td></tr>' +
                        '</table>' +
                        '<table>' +
                            '<tr><td class="k-r">Madrasah</td><td class="c">:</td><td>' + esc(madrasahLabel) + '</td></tr>' +
                            '<tr><td class="k-r">Kelas/Semester</td><td class="c">:</td><td>' + esc(kelasSem) + '</td></tr>' +
                            '<tr><td class="k-r">Tahun Ajaran</td><td class="c">:</td><td>' + esc(filters.tahunPelajaran) + '</td></tr>' +
                        '</table>' +
                    '</div>' +
                    '<div class="bu-nilai-exam-title">' + esc(katHeading) + '</div>' +
                    '<table class="bu-nilai-table' + compactClass + '">' +
                        '<colgroup>' +
                            '<col class="col-terbilang">' +
                            '<col class="col-angka">' +
                            '<col class="col-kitabah">' +
                            '<col class="col-raqm">' +
                            '<col class="col-mapel">' +
                            '<col class="col-no">' +
                        '</colgroup>' +
                        '<thead>' +
                            '<tr>' +
                                '<th colspan="4" class="bu-nilai-header-main">DAFTAR NILAI / <span class="bu-ar">كشف الدرجات</span></th>' +
                                '<th rowspan="4" class="bu-cell-center" style="font-size:11pt;line-height:1.45;">' +
                                    '<div class="bu-ar" style="font-size:12.5pt;">المواد الدراسية</div>' +
                                    '<div>MATA PELAJARAN</div>' +
                                '</th>' +
                                '<th rowspan="4" class="bu-cell-center"><span class="bu-ar" style="font-size:11.5pt;">الرقم</span></th>' +
                            '</tr>' +
                            '<tr>' +
                                '<th colspan="4"><div class="bu-nilai-subbar"><span class="bu-nilai-subbar-val"><span>' + esc(nilaiMax) + '</span><span>:</span></span><span>NILAI TERTINGGI / <span class="bu-ar">الدرجة الكبرى</span></span></div></th>' +
                            '</tr>' +
                            '<tr>' +
                                '<th colspan="4"><div class="bu-nilai-subbar"><span class="bu-nilai-subbar-val"><span>' + esc(kkm) + '</span><span>:</span></span><span>KKM / <span class="bu-ar">الدرجة الصغرى</span></span></div></th>' +
                            '</tr>' +
                            '<tr class="bu-nilai-colhead">' +
                                '<th>TERBILANG</th>' +
                                '<th>ANGKA</th>' +
                                '<th><span class="bu-ar" style="font-size:11.5pt;">كتابة</span></th>' +
                                '<th><span class="bu-ar" style="font-size:11.5pt;">رقم</span></th>' +
                            '</tr>' +
                        '</thead>' +
                        '<tbody>' +
                            rowsHtml +
                            '<tr class="bu-row-avg">' +
                                '<td class="bu-cell-center">' + esc(avg.terbilangId || '-') + '</td>' +
                                '<td class="bu-cell-center">' + esc(avg.angka || '-') + '</td>' +
                                '<td class="bu-cell-ar-word"><span class="bu-ar">' + esc(avg.terbilangArab || '-') + '</span></td>' +
                                '<td class="bu-cell-ar-num"><span class="bu-ar">' + esc(avg.angkaArab || '-') + '</span></td>' +
                                '<td colspan="2" class="bu-cell-mapel" style="font-weight:700;">Rata-rata / <span class="bu-ar">معدل</span></td>' +
                            '</tr>' +
                            '<tr class="bu-row-rank">' +
                                '<td colspan="6">' + rankDisplay + '</td>' +
                            '</tr>' +
                            '<tr class="bu-row-promo">' +
                                '<td colspan="3"><div class="bu-promo-flex"><span>' + esc(tidakNaikVal) + '</span><span>: &nbsp; Tidak naik ke / <span class="bu-ar">غير منقول إلى</span></span></div></td>' +
                                '<td colspan="3"><div class="bu-promo-flex"><span>' + esc(naikVal) + '</span><span>: &nbsp; Naik ke / <span class="bu-ar">منقول إلى</span></span></div></td>' +
                            '</tr>' +
                        '</tbody>' +
                    '</table>' +
                '</div>' +
            '</div>';
    }

    function buildNilaiPage2Html(student, sekolah, assets) {
        var ekskul = student.ekskul || [];
        var kep = student.kepribadian || {};
        var abs = student.absensi || {};
        var pesan = student.pesanWaliKelas || '';

        var tempat = sekolah.tempatTtdRaport || sekolah.raportSubLokasi || 'Panca Mukti';
        var tgl = sekolah.tanggalCetakFormatted || '';
        var waliNama = sekolah.waliKelasNama || '';
        var jabatan = sekolah.raportJabatanPimpinan || 'Pimpinan Pondok';
        var jabatanArab = sekolah.raportJabatanPimpinanArab || 'مدير المعهد';
        var pimpinan = sekolah.pimpinanNama || sekolah.pimpinanPondokNama || sekolah.kepalaSekolahNama || 'SAMSU, S.Pd.I';

        var totalEkskulRows = Math.max(2, ekskul.length);
        var ekskulHtml = '';
        for (var i = 0; i < totalEkskulRows; i++) {
            var item = ekskul[i];
            if (item) {
                var namaDisplay = item.namaArab
                    ? esc(item.nama) + ' / <span class="bu-ar">' + esc(item.namaArab) + '</span>'
                    : esc(item.nama);
                ekskulHtml += '' +
                    '<tr class="bu-ekskul-row">' +
                        '<td>' + esc(item.keterangan) + '</td>' +
                        '<td class="bu-cell-center"><span class="bu-ar" style="font-size:12pt;font-weight:700;">' + esc(item.nilaiArab || item.nilaiIndo) + '</span></td>' +
                        '<td class="bu-cell-mapel">' + namaDisplay + '</td>' +
                        '<td class="bu-cell-no">' + (i + 1) + '</td>' +
                    '</tr>';
            } else {
                ekskulHtml += '' +
                    '<tr class="bu-ekskul-row">' +
                        '<td></td><td></td><td></td>' +
                        '<td class="bu-cell-no">' + (i + 1) + '</td>' +
                    '</tr>';
            }
        }

        return '' +
            '<div class="bu-raport-page bu-page-nilai2">' +
                renderWatermarkHtml(assets) +
                '<div class="bu-raport-inner">' +
                    '<table class="bu-ekskul-table">' +
                        '<colgroup>' +
                            '<col style="width:45%">' +
                            '<col style="width:19%">' +
                            '<col style="width:30%">' +
                            '<col style="width:6%">' +
                        '</colgroup>' +
                        '<thead>' +
                            '<tr><th colspan="4" class="bu-ekskul-title">EKSTRAKURIKULER</th></tr>' +
                            '<tr>' +
                                '<th class="bu-cell-center">Keterangan</th>' +
                                '<th class="bu-cell-center">Nilai</th>' +
                                '<th class="bu-cell-center">Kegiatan Ekstrakurikuler</th>' +
                                '<th class="bu-cell-center">No</th>' +
                            '</tr>' +
                        '</thead>' +
                        '<tbody>' + ekskulHtml + '</tbody>' +
                    '</table>' +

                    '<table class="bu-kepribadian-table">' +
                        '<colgroup><col style="width:51%"><col style="width:49%"></colgroup>' +
                        '<thead>' +
                            '<tr class="bu-kepribadian-head">' +
                                '<th>Kepribadian / <span class="bu-ar">السيرة</span></th>' +
                                '<th>Absensi / <span class="bu-ar">كشف الغياب</span></th>' +
                            '</tr>' +
                        '</thead>' +
                        '<tbody>' +
                            '<tr>' +
                                '<td>' +
                                    '<table class="bu-sublist-table">' +
                                        '<tr><td class="v">' + esc(kep.kelakuan || '-') + '</td><td class="c">:</td><td class="l">Kelakuan</td><td class="a"><span class="bu-ar">السلوك</span></td></tr>' +
                                        '<tr><td class="v">' + esc(kep.keaktifan || '-') + '</td><td class="c">:</td><td class="l">Keaktifan</td><td class="a"><span class="bu-ar">المواظبة</span></td></tr>' +
                                        '<tr><td class="v">' + esc(kep.kerapian || '-') + '</td><td class="c">:</td><td class="l">Kerapian</td><td class="a"><span class="bu-ar">النظافة</span></td></tr>' +
                                    '</table>' +
                                '</td>' +
                                '<td>' +
                                    '<table class="bu-sublist-table">' +
                                        '<tr><td class="v" style="text-align:center;">' + esc(abs.sakit || '-') + '</td><td class="c">:</td><td class="l">Sakit</td><td class="a"><span class="bu-ar">لمرض</span></td></tr>' +
                                        '<tr><td class="v" style="text-align:center;">' + esc(abs.izin || '-') + '</td><td class="c">:</td><td class="l">Izin</td><td class="a"><span class="bu-ar">لاستأذان</span></td></tr>' +
                                        '<tr><td class="v" style="text-align:center;">' + esc(abs.lainLain || '-') + '</td><td class="c">:</td><td class="l">Lain-lain</td><td class="a"><span class="bu-ar">لأخر</span></td></tr>' +
                                    '</table>' +
                                '</td>' +
                            '</tr>' +
                            '<tr>' +
                                '<td class="bu-pesan-cell">' + esc(pesan) + '</td>' +
                                '<td class="bu-pesan-label">Pesan wali kelas / <span class="bu-ar">موعظة ولي الفصل</span></td>' +
                            '</tr>' +
                        '</tbody>' +
                    '</table>' +

                    '<div class="bu-nilai2-signs">' +
                        '<div class="bu-signs-top">' +
                            '<div class="bu-sign-col">' +
                                '<div style="margin-top:6mm;">Orang Tua</div>' +
                                '<div class="bu-sign-gap"></div>' +
                                '<div>__________________________</div>' +
                            '</div>' +
                            '<div class="bu-sign-col-right">' +
                                '<div>' + esc(tempat) + (tgl ? ', ' + esc(tgl) : '') + '</div>' +
                                '<div>Wali Kelas / <span class="bu-ar">ولي الفصل</span></div>' +
                                '<div class="bu-sign-gap"></div>' +
                                '<div class="bu-sign-name">' + esc(waliNama || '______________________') + '</div>' +
                            '</div>' +
                        '</div>' +
                        '<div class="bu-sign-bottom-row">' +
                            buildRaportQrBlockHtml(student, assets) +
                            '<div class="bu-sign-bottom">' +
                                '<div>' + esc(jabatan) + ', <span class="bu-ar">' + esc(jabatanArab) + '</span></div>' +
                                '<div style="height:24mm;"></div>' +
                                '<div class="bu-sign-name">' + esc(pimpinan) + '</div>' +
                            '</div>' +
                            '<div class="bu-sign-bottom-spacer" aria-hidden="true"></div>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</div>';
    }

    function buildPagesForBundle(bundle, jenis) {
        var sekolah = bundle.sekolah || {};
        var filters = bundle.filters || {};
        var assets = resolveAssets(sekolah);
        var htmlParts = [];

        (bundle.students || []).forEach(function (student) {
            if (jenis === 'sampul' || jenis === 'lengkap') {
                htmlParts.push(buildSampulPageHtml(student, sekolah, assets));
            }
            if (jenis === 'identitas' || jenis === 'lengkap') {
                htmlParts.push(buildIdentitasPageHtml(student, sekolah, assets));
            }
            if (jenis === 'nilai' || jenis === 'lengkap') {
                htmlParts.push(buildNilaiPage1Html(student, sekolah, filters, assets));
                htmlParts.push(buildNilaiPage2Html(student, sekolah, assets));
            }
        });
        return htmlParts;
    }

    function ensurePrintHost() {
        var host = document.getElementById('buRaportPrintHost');
        if (!host) {
            host = document.createElement('div');
            host.id = 'buRaportPrintHost';
            document.body.appendChild(host);
        }
        return host;
    }

    function waitForImages(container) {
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

    function computePreviewScale(orientation) {
        var stage = document.getElementById('raportPdfPreviewStage');
        var baseW = orientation === 'landscape' ? 1123 : 794;
        if (!stage) return orientation === 'landscape' ? 0.34 : 0.45;
        var avail = Math.max(280, stage.clientWidth - 28);
        return Math.min(1, avail / baseW);
    }

    function renderPagesInPreviewModal(pages, metaText, orientation, modalTitle, opts) {
        var modalEl = document.getElementById('raportPdfPreviewModal');
        var container = document.getElementById('raportPdfPreviewPages');
        var metaBadge = document.getElementById('raportPdfPreviewMeta');
        var titleEl = document.getElementById('raportPdfPreviewTitle');
        var dlBtn = document.getElementById('raportPdfPreviewDownloadBtn');
        var printBtn = document.getElementById('raportPdfPreviewPrintBtn');
        if (!modalEl || !container) return;

        var hideExport = Boolean(opts && opts.hideExportActions);
        if (dlBtn) dlBtn.classList.toggle('d-none', hideExport);
        if (printBtn) printBtn.classList.toggle('d-none', hideExport);

        var isLand = orientation === 'landscape';
        var baseW = isLand ? 1123 : 794;
        var baseH = isLand ? 794 : 1123;
        var cssW = isLand ? '297mm' : '210mm';
        var cssH = isLand ? '210mm' : '297mm';

        if (titleEl) {
            titleEl.textContent = modalTitle || (isLand ? 'Pratinjau PDF A4 Landscape' : 'Pratinjau E-Raport A4 (1:1)');
        }
        if (metaBadge) {
            metaBadge.textContent = metaText || (pages.length + ' halaman A4');
        }

        function paint() {
            var scale = computePreviewScale(orientation);
            var scaledW = Math.round(baseW * scale);
            var scaledH = Math.round(baseH * scale);

            container.innerHTML = '';
            pages.forEach(function (pageHtml) {
                var shell = document.createElement('div');
                shell.className = 'raport-page-shell';
                shell.style.width = scaledW + 'px';
                shell.style.height = scaledH + 'px';
                shell.style.overflow = 'hidden';

                var inner = document.createElement('div');
                inner.style.transform = 'scale(' + scale + ')';
                inner.style.transformOrigin = 'top left';
                inner.style.width = cssW;
                inner.style.height = cssH;
                inner.innerHTML = pageHtml;
                shell.appendChild(inner);
                container.appendChild(shell);
            });
        }

        var resizeTimer = null;
        function handleResize() {
            if (!modalEl.classList.contains('show')) return;
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(paint, 120);
        }
        window.addEventListener('resize', handleResize);
        modalEl.addEventListener('hidden.bs.modal', function () {
            window.removeEventListener('resize', handleResize);
            clearTimeout(resizeTimer);
        }, { once: true });

        var modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modalEl.addEventListener('shown.bs.modal', paint, { once: true });
        paint();
        modal.show();
    }

    function renderLivePreview(bundle, jenis) {
        window.__BU_ACTIVE_CERT_DOC = null;
        lastCustomDoc = null;
        lastRaportBundle = bundle;
        lastRaportJenis = jenis;

        var pages = buildPagesForBundle(bundle, jenis);
        var jenisMap = {
            sampul: 'Sampul',
            identitas: 'Identitas',
            nilai: 'Daftar Nilai (2 Hal/Siswa)',
            lengkap: 'Raport Lengkap (4 Hal/Siswa)'
        };
        var metaText = (jenisMap[jenis] || jenis) + ' | ' + bundle.students.length + ' siswa (' + pages.length + ' halaman A4)';
        renderPagesInPreviewModal(pages, metaText, 'portrait', 'Pratinjau E-Raport A4 (1:1)');
    }

    function formatIndoDate(dateVal) {
        var bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        if (!dateVal) {
            var now = new Date();
            return now.getDate() + ' ' + bulan[now.getMonth()] + ' ' + now.getFullYear();
        }
        var str = String(dateVal).trim();
        var isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (isoMatch) {
            var mIdx = parseInt(isoMatch[2], 10) - 1;
            if (mIdx >= 0 && mIdx < 12) {
                return parseInt(isoMatch[3], 10) + ' ' + bulan[mIdx] + ' ' + isoMatch[1];
            }
        }
        // Tangani string Date mentah dari Google Sheets (misal "Sat Jun 20 2026 00:00:00 GMT+0700")
        var parsed = new Date(str);
        if (!isNaN(parsed.getTime()) && /\d{4}/.test(str)) {
            return parsed.getDate() + ' ' + bulan[parsed.getMonth()] + ' ' + parsed.getFullYear();
        }
        return str;
    }

    function resolveInstitutionMeta(settings, instansiCode) {
        var s = settings || {};
        var isPonpes = String(instansiCode || s.instansi || 'PONPES').trim().toUpperCase() === 'PONPES';
        var pimpinanNama = isPonpes
            ? (s.pimpinanPondokNama || s.kepalaSekolahNama || '-')
            : (s.kepalaSekolahNama || s.pimpinanPondokNama || '-');
        var pimpinanNip = isPonpes
            ? (s.pimpinanPondokNip || s.kepalaSekolahNip || '-')
            : (s.kepalaSekolahNip || s.pimpinanPondokNip || '-');
        var jabatanPimpinan = isPonpes
            ? (s.raportJabatanPimpinan || 'Pimpinan Pondok')
            : 'Kepala Madrasah';

        return {
            isPonpes: isPonpes,
            yayasan: s.raportYayasan || 'YAYASAN PENDIDIKAN ISLAM',
            namaLembaga: isPonpes
                ? (s.raportNamaPondok || s.namaMadrasah || 'PONDOK PESANTREN / MADRASAH')
                : (s.namaMadrasah || 'MADRASAH / SEKOLAH'),
            alamat: s.alamatMadrasah || 'Kecamatan Bagan Sinembah Raya, Kabupaten Rokan Hilir - Riau',
            tempatTtd: s.tempatTtdRaport || s.raportSubLokasi || 'Panca Mukti',
            tanggalFormatted: formatIndoDate(s.tanggalRaport),
            pimpinanNama: pimpinanNama,
            pimpinanNip: pimpinanNip,
            jabatanPimpinan: jabatanPimpinan,
            kkm: s.raportKkm || '60',
            assets: resolveAssets(s),
            waliKelasMap: s.waliKelas || {}
        };
    }

    function buildDocKopHtml(meta) {
        return '' +
            '<div class="bu-doc-kop">' +
                '<img ' + imgAttrs(meta.assets.logoKiriUrl) + ' alt="Logo Kiri">' +
                '<div class="bu-doc-kop-center">' +
                    '<div class="bu-doc-kop-l1">' + esc(meta.yayasan) + '</div>' +
                    '<div class="bu-doc-kop-l2">' + esc(meta.namaLembaga) + '</div>' +
                    '<div class="bu-doc-kop-l3">' + esc(meta.alamat) + '</div>' +
                '</div>' +
                '<img ' + imgAttrs(meta.assets.logoKananUrl) + ' alt="Logo Kanan">' +
            '</div>';
    }

    function toArabicNum(val) {
        if (val === '' || val === null || val === undefined || val === '-') return '-';
        var digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
        return String(val).replace(/[0-9]/g, function (d) { return digits[Number(d)]; });
    }

    function parseValidScore(raw) {
        if (raw === '' || raw === null || raw === undefined) return '';
        var s = String(raw).trim();
        if (s === '') return '';
        var n = Number(s);
        return isNaN(n) ? '' : n;
    }

    function terbilangId(n) {
        var fNum = Number(n);
        if (isNaN(fNum) || fNum < 0) return '-';
        var intPart = Math.floor(fNum);
        var decStr = String(fNum).indexOf('.') !== -1 ? String(fNum).split('.')[1] : '';
        function intToId(num) {
            if (num === 0) return 'nol';
            if (num === 100) return 'seratus';
            if (num > 100) return String(num);
            var ones = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
            if (num < 12) return ones[num];
            if (num < 20) return ones[num - 10] + ' belas';
            var u = num % 10;
            var t = Math.floor(num / 10);
            return ones[t] + ' puluh' + (u > 0 ? ' ' + ones[u] : '');
        }
        var base = intToId(intPart);
        if (decStr) {
            var digitWords = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan'];
            var decWords = decStr.slice(0, 2).split('').map(function (ch) { return digitWords[Number(ch)] || ch; }).join(' ');
            return base + ' koma ' + decWords;
        }
        return base;
    }

    function terbilangAr(n) {
        var num = Math.round(Number(n));
        if (isNaN(num) || num < 0) return '-';
        if (num === 0) return 'صفر';
        if (num === 100) return 'مائة';
        if (num > 100) return toArabicNum(num);
        var ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
        var tens = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
        if (num < 10) return ones[num];
        if (num === 10) return 'عشرة';
        if (num < 20) {
            if (num === 11) return 'أحد عشر';
            if (num === 12) return 'اثنا عشر';
            return ones[num - 10] + ' عشر';
        }
        var u = num % 10;
        var t = Math.floor(num / 10);
        return u === 0 ? tens[t] : (ones[u] + ' و' + tens[t]);
    }

    function buildBukuLegerPages(opts) {
        var meta = resolveInstitutionMeta(opts.settings, opts.instansi);
        var students = opts.students || [];
        var classMapels = opts.classMapels || [];
        var grades = opts.grades || [];
        var tampilkanPraktik = Boolean(opts.tampilkanPraktik);
        var formatAngka = opts.formatAngka || 'indo';
        var fmtNum = function (v) {
            if (v === '' || v === null || v === undefined || v === '-') return '-';
            return formatAngka === 'arab' ? toArabicNum(v) : String(v);
        };

        var waliData = meta.waliKelasMap[opts.kelas] || { nama: '-', nip: '-' };
        var semLabel = String(opts.semester) === '1' ? 'Ganjil (1)' : (String(opts.semester) === '2' ? 'Genap (2)' : String(opts.semester || ''));
        var denseClass = (classMapels.length > 9 || (tampilkanPraktik && classMapels.length > 6)) ? ' bu-leger-dense' : '';

        var thRow1 = '<tr>' +
            '<th rowspan="' + (tampilkanPraktik ? 2 : 1) + '" style="width:28px;">No</th>' +
            '<th rowspan="' + (tampilkanPraktik ? 2 : 1) + '" style="text-align:left;padding-left:2.5mm;min-width:42mm;">Nama Siswa</th>';
        classMapels.forEach(function (mp) {
            thRow1 += '<th colspan="' + (tampilkanPraktik ? 2 : 1) + '">' + esc(mp) + '</th>';
        });
        thRow1 += '<th rowspan="' + (tampilkanPraktik ? 2 : 1) + '">Rata-rata</th>' +
            '<th rowspan="' + (tampilkanPraktik ? 2 : 1) + '">Rank</th></tr>';

        var thRow2 = '';
        if (tampilkanPraktik) {
            thRow2 = '<tr>';
            classMapels.forEach(function () { thRow2 += '<th>U</th><th>P</th>'; });
            thRow2 += '</tr>';
        }

        // Paginate dengan ruang aman untuk blok tanda tangan pada A4 landscape (193mm efektif)
        var maxPerPage = 13;
        var chunks = [];
        for (var i = 0; i < students.length; i += maxPerPage) {
            chunks.push(students.slice(i, i + maxPerPage));
        }
        if (chunks.length === 0) chunks.push([]);

        var totalPages = chunks.length;
        return chunks.map(function (chunk, pageIdx) {
            var offset = pageIdx * maxPerPage;
            var rowsHtml = '';
            chunk.forEach(function (s, idx) {
                var normSName = String(s.nama || '').trim().replace(/\s+/g, ' ').toLowerCase();
                var studentGrades = grades.filter(function (g) {
                    return String(g.namaSiswa || '').trim().replace(/\s+/g, ' ').toLowerCase() === normSName;
                });
                var cells = '';
                classMapels.forEach(function (mp) {
                    var normMp = String(mp || '').trim().toLowerCase();
                    var gObj = studentGrades.find(function (g) { return String(g.mapel || '').trim().toLowerCase() === normMp; });
                    var uVal = gObj ? parseValidScore(gObj.nilaiUjian) : '';
                    var pVal = gObj ? parseValidScore(gObj.nilaiPraktek) : '';
                    cells += '<td>' + esc(fmtNum(uVal)) + '</td>';
                    if (tampilkanPraktik) cells += '<td>' + esc(fmtNum(pVal)) + '</td>';
                });
                var avgStr = s.average > 0 ? fmtNum(s.average.toFixed(2)) : '-';
                var rankStr = s.rank !== '-' ? fmtNum(s.rank) : '-';
                rowsHtml += '<tr>' +
                    '<td>' + (offset + idx + 1) + '</td>' +
                    '<td class="name-col">' + esc(s.nama) + '</td>' +
                    cells +
                    '<td class="avg-col">' + esc(avgStr) + '</td>' +
                    '<td class="rank-col">' + esc(rankStr) + '</td>' +
                '</tr>';
            });

            var isLast = pageIdx === totalPages - 1;
            var signHtml = isLast ? (
                '<div class="bu-doc-signs">' +
                    '<div class="bu-doc-sign-box">' +
                        '<div>Mengetahui,</div>' +
                        '<div>' + esc(meta.jabatanPimpinan) + '</div>' +
                        '<div class="bu-doc-sign-space"></div>' +
                        '<div class="bu-sign-name">' + esc(meta.pimpinanNama) + '</div>' +
                        (meta.pimpinanNip && meta.pimpinanNip !== '-' ? '<div>NIP. ' + esc(meta.pimpinanNip) + '</div>' : '') +
                    '</div>' +
                    '<div class="bu-doc-sign-box">' +
                        '<div>' + esc(meta.tempatTtd) + ', ' + esc(meta.tanggalFormatted) + '</div>' +
                        '<div>Wali Kelas ' + esc(opts.kelas) + '</div>' +
                        '<div class="bu-doc-sign-space"></div>' +
                        '<div class="bu-sign-name">' + esc(waliData.nama || '-') + '</div>' +
                        (waliData.nip && waliData.nip !== '-' ? '<div>NIP. ' + esc(waliData.nip) + '</div>' : '') +
                    '</div>' +
                '</div>'
            ) : '';

            var katCodeLeger = String(opts.kategoriUjian || 'PAS').trim().toUpperCase();
            var katTextLeger = katCodeLeger === 'PTS' ? 'PTS (Ujian Tengah Semester)' : 'PAS (Ujian Akhir Semester)';

            return '' +
                '<div class="bu-raport-page bu-page-landscape bu-page-doc-landscape">' +
                    '<div class="bu-raport-inner">' +
                        buildDocKopHtml(meta) +
                        '<div class="bu-doc-title-block">' +
                            '<div class="bu-doc-title">BUKU LEGER NILAI SISWA</div>' +
                            '<div class="bu-doc-subtitle">Kelas: <strong>' + esc(opts.kelas) + '</strong> &nbsp;|&nbsp; Semester: <strong>' + esc(semLabel) + '</strong> &nbsp;|&nbsp; Ujian: <strong>' + esc(katTextLeger) + '</strong> &nbsp;|&nbsp; Tahun Pelajaran: <strong>' + esc(opts.tahunPelajaran) + '</strong> &nbsp;|&nbsp; Jumlah Siswa: <strong>' + students.length + '</strong></div>' +
                        '</div>' +
                        '<table class="bu-doc-table' + denseClass + '">' +
                            '<thead>' + thRow1 + thRow2 + '</thead>' +
                            '<tbody>' + rowsHtml + '</tbody>' +
                        '</table>' +
                        signHtml +
                        (totalPages > 1 ? '<div class="bu-doc-page-num">Halaman ' + (pageIdx + 1) + ' dari ' + totalPages + '</div>' : '') +
                    '</div>' +
                '</div>';
        });
    }

    function buildRekapNilaiPages(opts) {
        var meta = resolveInstitutionMeta(opts.settings, opts.instansi);
        var row = opts.row || {};
        var gradesList = opts.gradesList || [];
        var tampilkanPraktik = Boolean(opts.tampilkanPraktik);
        var formatAngka = opts.formatAngka || 'indo';
        var formatTerbilang = opts.formatTerbilang || 'indo';

        var waliData = meta.waliKelasMap[row.kelas] || { nama: '-', nip: '-' };
        var guruMapel = String(row.inputOleh || '').replace(/^(Guru|Admin):\s*/i, '').trim() || '-';
        var semLabel = String(row.semester) === '1' ? 'Ganjil (1)' : (String(row.semester) === '2' ? 'Genap (2)' : String(row.semester || ''));

        var scores = [];
        gradesList.forEach(function (g) {
            var nVal = parseValidScore(g.nilaiUjian);
            if (nVal !== '') scores.push(nVal);
        });
        var avgScore = scores.length > 0 ? (scores.reduce(function (a, b) { return a + b; }, 0) / scores.length).toFixed(2) : '-';
        var maxScore = scores.length > 0 ? Math.max.apply(null, scores) : '-';
        var minScore = scores.length > 0 ? Math.min.apply(null, scores) : '-';

        // Maksimal 11 siswa per halaman agar ringkasan statistik + blok tanda tangan tidak terpotong pada A4 landscape
        var maxPerPage = 11;
        var chunks = [];
        for (var i = 0; i < gradesList.length; i += maxPerPage) {
            chunks.push(gradesList.slice(i, i + maxPerPage));
        }
        if (chunks.length === 0) chunks.push([]);
        var totalPages = chunks.length;

        return chunks.map(function (chunk, pageIdx) {
            var offset = pageIdx * maxPerPage;
            var rowsHtml = '';
            chunk.forEach(function (g, idx) {
                var uNum = parseValidScore(g.nilaiUjian);
                var uAngka = uNum !== '' ? (formatAngka === 'arab' ? toArabicNum(uNum) : uNum) : '-';
                var uTerbilang = uNum !== '' ? (formatTerbilang === 'arab' ? terbilangAr(uNum) : terbilangId(uNum)) : '-';

                var tbClass = formatTerbilang === 'arab' ? 'bu-ar' : '';
                var tbStyle = formatTerbilang === 'arab'
                    ? 'text-align:right;padding-right:3mm;font-size:10.5pt;'
                    : 'text-align:left;padding-left:3mm;text-transform:capitalize;';

                var prakCells = '';
                if (tampilkanPraktik) {
                    var pNum = parseValidScore(g.nilaiPraktek);
                    var pAngka = pNum !== '' ? (formatAngka === 'arab' ? toArabicNum(pNum) : pNum) : '-';
                    var pTerbilang = pNum !== '' ? (formatTerbilang === 'arab' ? terbilangAr(pNum) : terbilangId(pNum)) : '-';
                    prakCells = '<td style="font-weight:600;">' + esc(pAngka) + '</td><td style="' + tbStyle + '"><span class="' + tbClass + '">' + esc(pTerbilang) + '</span></td>';
                }

                rowsHtml += '<tr>' +
                    '<td>' + (offset + idx + 1) + '</td>' +
                    '<td class="name-col">' + esc(g.nama) + '</td>' +
                    '<td style="font-weight:600;">' + esc(uAngka) + '</td>' +
                    '<td style="' + tbStyle + '"><span class="' + tbClass + '">' + esc(uTerbilang) + '</span></td>' +
                    prakCells +
                '</tr>';
            });

            var isLast = pageIdx === totalPages - 1;
            var summaryHtml = isLast ? (
                '<div class="bu-doc-summary-bar">' +
                    '<span><strong>Jumlah Siswa:</strong> ' + gradesList.length + '</span>' +
                    '<span><strong>Rata-rata Ujian:</strong> ' + esc(avgScore) + '</span>' +
                    '<span><strong>Tertinggi:</strong> ' + esc(maxScore) + '</span>' +
                    '<span><strong>Terendah:</strong> ' + esc(minScore) + '</span>' +
                    '<span><strong>KKM:</strong> ' + esc(meta.kkm) + '</span>' +
                '</div>'
            ) : '';

            var signHtml = isLast ? (
                '<div class="bu-doc-signs">' +
                    '<div class="bu-doc-sign-box">' +
                        '<div>Mengetahui,</div>' +
                        '<div>' + esc(meta.jabatanPimpinan) + '</div>' +
                        '<div class="bu-doc-sign-space"></div>' +
                        '<div class="bu-sign-name">' + esc(meta.pimpinanNama) + '</div>' +
                        (meta.pimpinanNip && meta.pimpinanNip !== '-' ? '<div>NIP. ' + esc(meta.pimpinanNip) + '</div>' : '') +
                    '</div>' +
                    '<div class="bu-doc-sign-box">' +
                        '<div>&nbsp;</div>' +
                        '<div>Wali Kelas ' + esc(row.kelas) + '</div>' +
                        '<div class="bu-doc-sign-space"></div>' +
                        '<div class="bu-sign-name">' + esc(waliData.nama || '-') + '</div>' +
                        (waliData.nip && waliData.nip !== '-' ? '<div>NIP. ' + esc(waliData.nip) + '</div>' : '') +
                    '</div>' +
                    '<div class="bu-doc-sign-box">' +
                        '<div>' + esc(meta.tempatTtd) + ', ' + esc(meta.tanggalFormatted) + '</div>' +
                        '<div>Guru Mata Pelajaran</div>' +
                        '<div class="bu-doc-sign-space"></div>' +
                        '<div class="bu-sign-name">' + esc(guruMapel) + '</div>' +
                    '</div>' +
                '</div>'
            ) : '';

            var katCodeRekap = String(row.kategoriUjian || 'PAS').trim().toUpperCase();
            var katTextRekap = katCodeRekap === 'PTS' ? 'PTS (Ujian Tengah Semester)' : 'PAS (Ujian Akhir Semester)';

            return '' +
                '<div class="bu-raport-page bu-page-landscape bu-page-doc-landscape">' +
                    '<div class="bu-raport-inner">' +
                        buildDocKopHtml(meta) +
                        '<div class="bu-doc-title-block">' +
                            '<div class="bu-doc-title">LAPORAN REKAP NILAI MATA PELAJARAN</div>' +
                        '</div>' +
                        '<div class="bu-doc-meta-grid">' +
                            '<table>' +
                                '<tr><td><strong>Mata Pelajaran</strong></td><td>:</td><td>' + esc(row.mapel) + '</td></tr>' +
                                '<tr><td><strong>Kelas</strong></td><td>:</td><td>' + esc(row.kelas) + '</td></tr>' +
                                '<tr><td><strong>Kategori Ujian</strong></td><td>:</td><td>' + esc(katTextRekap) + '</td></tr>' +
                            '</table>' +
                            '<table>' +
                                '<tr><td><strong>Semester</strong></td><td>:</td><td>' + esc(semLabel) + '</td></tr>' +
                                '<tr><td><strong>Tahun Pelajaran</strong></td><td>:</td><td>' + esc(row.tahunPelajaran) + '</td></tr>' +
                            '</table>' +
                        '</div>' +
                        '<table class="bu-doc-table">' +
                            '<thead>' +
                                '<tr>' +
                                    '<th rowspan="2" style="width:32px;">No</th>' +
                                    '<th rowspan="2" style="text-align:left;padding-left:2.5mm;">Nama Lengkap Siswa</th>' +
                                    '<th colspan="2">Nilai Ujian</th>' +
                                    (tampilkanPraktik ? '<th colspan="2">Nilai Praktik</th>' : '') +
                                '</tr>' +
                                '<tr>' +
                                    '<th style="width:22mm;">Angka</th>' +
                                    '<th>Terbilang (' + (formatTerbilang === 'arab' ? 'Arab' : 'Indonesia') + ')</th>' +
                                    (tampilkanPraktik ? '<th style="width:22mm;">Angka</th><th>Terbilang (' + (formatTerbilang === 'arab' ? 'Arab' : 'Indonesia') + ')</th>' : '') +
                                '</tr>' +
                            '</thead>' +
                            '<tbody>' + rowsHtml + '</tbody>' +
                        '</table>' +
                        summaryHtml +
                        signHtml +
                        (totalPages > 1 ? '<div class="bu-doc-page-num">Halaman ' + (pageIdx + 1) + ' dari ' + totalPages + '</div>' : '') +
                    '</div>' +
                '</div>';
        });
    }

    function exportCustomPagesToPdf(docSpec, onProgress) {
        return new Promise(function (resolve, reject) {
            if (typeof window.html2canvas === 'undefined' || typeof window.PDFLib === 'undefined') {
                reject(new Error('Library PDF (html2canvas / pdf-lib) belum selesai dimuat. Coba ulangi beberapa detik lagi.'));
                return;
            }
            var pagesHtml = (typeof docSpec.buildFreshPagesHtml === 'function')
                ? docSpec.buildFreshPagesHtml()
                : (docSpec.pagesHtml || []);
            if (pagesHtml.length === 0) {
                reject(new Error('Tidak ada halaman PDF untuk dibuat.'));
                return;
            }

            var isLand = docSpec.orientation === 'landscape';
            var sandbox = document.createElement('div');
            sandbox.style.position = 'fixed';
            sandbox.style.left = '-10000px';
            sandbox.style.top = '0';
            sandbox.style.width = isLand ? '297mm' : '210mm';
            sandbox.style.background = '#FFFFFF';
            sandbox.style.zIndex = '-1';
            document.body.appendChild(sandbox);

            var fontReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
            fontReady.then(function () {
                return window.PDFLib.PDFDocument.create();
            }).then(function (pdfDoc) {
                pdfDoc.setTitle(docSpec.title || 'Dokumen Nilai');
                pdfDoc.setCreator('Portal Bank Soal & E-Raport');
                var idx = 0;

                function nextPage() {
                    if (idx >= pagesHtml.length) return pdfDoc.save();
                    if (typeof onProgress === 'function') {
                        onProgress(Math.round(((idx + 1) / pagesHtml.length) * 95), 'Merender halaman ke-' + (idx + 1) + ' dari ' + pagesHtml.length + '...');
                    }
                    sandbox.innerHTML = pagesHtml[idx];
                    var el = sandbox.firstElementChild;
                    return waitForImages(el).then(function () {
                        return window.html2canvas(el, {
                            scale: 2.1,
                            useCORS: true,
                            allowTaint: false,
                            backgroundColor: '#FFFFFF',
                            logging: false,
                            width: el.offsetWidth,
                            height: el.offsetHeight
                        });
                    }).then(function (canvas) {
                        var dataUrl = canvas.toDataURL('image/jpeg', 0.94);
                        var raw = atob(dataUrl.split(',')[1]);
                        var bytes = new Uint8Array(raw.length);
                        for (var b = 0; b < raw.length; b++) bytes[b] = raw.charCodeAt(b);
                        return pdfDoc.embedJpg(bytes);
                    }).then(function (jpg) {
                        var wPt = isLand ? 841.89 : 595.28;
                        var hPt = isLand ? 595.28 : 841.89;
                        var page = pdfDoc.addPage([wPt, hPt]);
                        page.drawImage(jpg, { x: 0, y: 0, width: wPt, height: hPt });
                        idx++;
                        return nextPage();
                    });
                }
                return nextPage();
            }).then(function (pdfBytes) {
                if (sandbox.parentNode) sandbox.parentNode.removeChild(sandbox);
                if (typeof onProgress === 'function') onProgress(100, 'Menyimpan file PDF...');
                var fileName = docSpec.fileName || 'Laporan_Nilai.pdf';
                var blob = new Blob([pdfBytes], { type: 'application/pdf' });
                if (typeof window.saveAs === 'function') {
                    window.saveAs(blob, fileName);
                } else {
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
                }
                resolve({ fileName: fileName, pageCount: pagesHtml.length });
            }).catch(function (err) {
                if (sandbox.parentNode) sandbox.parentNode.removeChild(sandbox);
                reject(err);
            });
        });
    }

    function setDynamicPrintOrientation(orientation) {
        var styleId = 'buDynamicPrintPageStyle';
        var el = document.getElementById(styleId);
        if (!el) {
            el = document.createElement('style');
            el.id = styleId;
            document.head.appendChild(el);
        }
        el.textContent = '@media print { @page { size: A4 ' + (orientation === 'landscape' ? 'landscape' : 'portrait') + '; margin: 0; } }';
    }

    function runSafeVectorPrint(host) {
        document.body.classList.add('bu-printing-raport');
        var cleaned = false;
        var cleanup = function () {
            if (cleaned) return;
            cleaned = true;
            document.body.classList.remove('bu-printing-raport');
            host.innerHTML = '';
            window.removeEventListener('afterprint', cleanup);
            window.removeEventListener('focus', onFocusReturn);
        };
        var onFocusReturn = function () {
            setTimeout(cleanup, 600);
        };
        window.addEventListener('afterprint', cleanup);
        // Jangan hapus DOM cetak setelah 3 detik saat dialog print masih terbuka; tunggu afterprint atau fokus kembali
        setTimeout(function () {
            window.addEventListener('focus', onFocusReturn, { once: true });
        }, 1200);
        window.print();
    }

    function printCustomPagesVector(docSpec) {
        setDynamicPrintOrientation(docSpec.orientation);
        var host = ensurePrintHost();
        var pages = (typeof docSpec.buildFreshPagesHtml === 'function')
            ? docSpec.buildFreshPagesHtml()
            : (docSpec.pagesHtml || []);
        host.innerHTML = pages.join('');
        var fontReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        return fontReady.then(function () {
            return waitForImages(host);
        }).then(function () {
            runSafeVectorPrint(host);
        });
    }

    function openCustomPreview(docSpec, metaText, modalTitle) {
        if (!docSpec) return;
        window.__BU_ACTIVE_CERT_DOC = null;
        lastRaportBundle = null;
        lastCustomDoc = docSpec;
        var pages = (typeof docSpec.buildFreshPagesHtml === 'function')
            ? docSpec.buildFreshPagesHtml()
            : (docSpec.pagesHtml || []);
        var orientation = docSpec.orientation || 'landscape';
        renderPagesInPreviewModal(
            pages,
            metaText || (pages.length + ' halaman A4 ' + (orientation === 'landscape' ? 'Landscape' : 'Portrait')),
            orientation,
            modalTitle || docSpec.title || 'Pratinjau Dokumen PDF',
            { hideExportActions: Boolean(docSpec && docSpec.hideExportActions) }
        );
    }

    function openBukuLegerPreview(opts) {
        var pages = buildBukuLegerPages(opts);
        var kelasSlug = String(opts.kelas || 'Kelas').replace(/[^a-zA-Z0-9]+/g, '_');
        var semSlug = String(opts.semester || '').replace(/[^a-zA-Z0-9]+/g, '_');
        window.__BU_ACTIVE_CERT_DOC = null;
        lastRaportBundle = null;
        lastCustomDoc = {
            title: 'Buku Leger Kelas ' + (opts.kelas || ''),
            fileName: 'Buku_Leger_' + kelasSlug + '_Smt_' + semSlug + '.pdf',
            orientation: 'landscape',
            pagesHtml: pages
        };
        var metaText = 'Buku Leger A4 Landscape | Kelas ' + (opts.kelas || '') + ' (' + pages.length + ' halaman)';
        renderPagesInPreviewModal(pages, metaText, 'landscape', 'Pratinjau Buku Leger (A4 Landscape)');
    }

    function openRekapNilaiPreview(opts) {
        var pages = buildRekapNilaiPages(opts);
        var row = opts.row || {};
        var mapelSlug = String(row.mapel || 'Mapel').replace(/[^a-zA-Z0-9]+/g, '_');
        var kelasSlug = String(row.kelas || 'Kelas').replace(/[^a-zA-Z0-9]+/g, '_');
        window.__BU_ACTIVE_CERT_DOC = null;
        lastRaportBundle = null;
        lastCustomDoc = {
            title: 'Rekap Nilai ' + (row.mapel || '') + ' ' + (row.kelas || ''),
            fileName: 'Rekap_Nilai_' + mapelSlug + '_' + kelasSlug + '.pdf',
            orientation: 'landscape',
            pagesHtml: pages
        };
        var metaText = 'Rekap Nilai A4 Landscape | ' + (row.mapel || '') + ' - ' + (row.kelas || '') + ' (' + pages.length + ' halaman)';
        renderPagesInPreviewModal(pages, metaText, 'landscape', 'Pratinjau Rekap Nilai (A4 Landscape)');
    }

    function exportAutoPdf(bundle, jenis, onProgress) {
        return new Promise(function (resolve, reject) {
            if (typeof window.html2canvas === 'undefined') {
                reject(new Error('Library html2canvas belum selesai dimuat. Coba ulangi beberapa detik lagi.'));
                return;
            }
            if (typeof window.PDFLib === 'undefined') {
                reject(new Error('Library pdf-lib belum selesai dimuat. Coba ulangi beberapa detik lagi.'));
                return;
            }

            var pagesHtml = buildPagesForBundle(bundle, jenis);
            if (pagesHtml.length === 0) {
                reject(new Error('Tidak ada halaman raport yang bisa dibuat.'));
                return;
            }

            // Off-screen exact 1:1 A4 render sandbox
            var sandbox = document.createElement('div');
            sandbox.style.position = 'fixed';
            sandbox.style.left = '-10000px';
            sandbox.style.top = '0';
            sandbox.style.width = '210mm';
            sandbox.style.background = '#FFFFFF';
            sandbox.style.zIndex = '-1';
            document.body.appendChild(sandbox);

            var fontReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();

            fontReady.then(function () {
                return window.PDFLib.PDFDocument.create();
            }).then(function (pdfDoc) {
                var filters = bundle.filters || {};
                var jenisTitle = jenis.charAt(0).toUpperCase() + jenis.slice(1);
                pdfDoc.setTitle('E-Raport ' + jenisTitle + ' ' + (filters.kelas || ''));
                pdfDoc.setAuthor((bundle.sekolah && bundle.sekolah.namaMadrasah) || 'Portal Madrasah / Sekolah');
                pdfDoc.setSubject('Laporan Hasil Belajar Semester ' + (filters.semesterNama || '') + ' ' + (filters.tahunPelajaran || ''));
                pdfDoc.setCreator('Portal Bank Soal & E-Raport');

                var idx = 0;

                function processNextPage() {
                    if (idx >= pagesHtml.length) {
                        return pdfDoc.save();
                    }

                    if (typeof onProgress === 'function') {
                        var pct = Math.round(((idx + 1) / pagesHtml.length) * 95);
                        onProgress(pct, 'Merender halaman A4 ke-' + (idx + 1) + ' dari ' + pagesHtml.length + '...');
                    }

                    sandbox.innerHTML = pagesHtml[idx];
                    var pageEl = sandbox.firstElementChild;

                    return waitForImages(pageEl).then(function () {
                        return window.html2canvas(pageEl, {
                            scale: 2.2,
                            useCORS: true,
                            allowTaint: false,
                            backgroundColor: '#FFFFFF',
                            logging: false,
                            width: pageEl.offsetWidth,
                            height: pageEl.offsetHeight
                        });
                    }).then(function (canvas) {
                        var dataUrl = canvas.toDataURL('image/jpeg', 0.94);
                        var base64 = dataUrl.split(',')[1];
                        var raw = atob(base64);
                        var bytes = new Uint8Array(raw.length);
                        for (var b = 0; b < raw.length; b++) bytes[b] = raw.charCodeAt(b);
                        return pdfDoc.embedJpg(bytes);
                    }).then(function (jpgImage) {
                        // Exact A4 in PDF points: 595.28 x 841.89 pt
                        var page = pdfDoc.addPage([595.28, 841.89]);
                        page.drawImage(jpgImage, {
                            x: 0,
                            y: 0,
                            width: 595.28,
                            height: 841.89
                        });
                        idx++;
                        return processNextPage();
                    });
                }

                return processNextPage();
            }).then(function (pdfBytes) {
                if (sandbox.parentNode) sandbox.parentNode.removeChild(sandbox);
                if (typeof onProgress === 'function') onProgress(100, 'Menyiapkan unduhan PDF...');

                var filters = bundle.filters || {};
                var kelasSlug = String(filters.kelas || 'Kelas').replace(/[^a-zA-Z0-9]+/g, '_');
                var semSlug = String(filters.semesterNama || filters.semester || '').replace(/[^a-zA-Z0-9]+/g, '_');
                var katSlug = String(filters.kategoriUjian || 'PAS').replace(/[^a-zA-Z0-9]+/g, '_');
                var namaSlug = bundle.students.length === 1
                    ? '_' + String(bundle.students[0].biodata.nama_siswa || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_')
                    : '_Gabungan';
                var fileName = 'Raport_' + jenis + '_' + katSlug + '_' + kelasSlug + '_' + semSlug + namaSlug + '.pdf';

                var blob = new Blob([pdfBytes], { type: 'application/pdf' });
                if (typeof window.saveAs === 'function') {
                    window.saveAs(blob, fileName);
                } else {
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
                }
                resolve({ fileName: fileName, pageCount: pagesHtml.length });
            }).catch(function (err) {
                if (sandbox.parentNode) sandbox.parentNode.removeChild(sandbox);
                reject(err);
            });
        });
    }

    function printVectorPdf(bundle, jenis) {
        setDynamicPrintOrientation('portrait');
        var host = ensurePrintHost();
        host.innerHTML = buildPagesForBundle(bundle, jenis).join('');
        var fontReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        return fontReady.then(function () {
            return waitForImages(host);
        }).then(function () {
            runSafeVectorPrint(host);
        });
    }

    /**
     * Kompres gambar unggahan ke format WebP secara client-side.
     * Menjaga ukuran string Data URI <= maxChars (default 44.000 karakter)
     * agar selalu aman disimpan ke satu sel Google Sheets (batas 50.000 karakter).
     */
    function compressImageToWebp(file, options) {
        var opts = options || {};
        var maxW = opts.maxWidth || 400;
        var maxH = opts.maxHeight || 400;
        var maxChars = opts.maxChars || 44000;
        var startQuality = opts.quality || 0.82;

        return new Promise(function (resolve, reject) {
            if (!file || !file.type || file.type.indexOf('image/') !== 0) {
                reject(new Error('File yang dipilih harus berupa gambar (PNG, JPG, WebP, atau SVG).'));
                return;
            }

            var reader = new FileReader();
            reader.onerror = function () { reject(new Error('Gagal membaca file gambar.')); };
            reader.onload = function (ev) {
                var img = new Image();
                img.onerror = function () { reject(new Error('Format gambar tidak dapat dibaca oleh browser.')); };
                img.onload = function () {
                    var origW = img.naturalWidth || img.width || maxW;
                    var origH = img.naturalHeight || img.height || maxH;
                    var scale = Math.min(1, maxW / origW, maxH / origH);
                    var targetW = Math.max(1, Math.round(origW * scale));
                    var targetH = Math.max(1, Math.round(origH * scale));

                    var canvas = document.createElement('canvas');
                    var ctx = canvas.getContext('2d');
                    var fillWhite = Boolean(opts.fillWhite);

                    function encode(w, h, q) {
                        canvas.width = w;
                        canvas.height = h;
                        ctx.clearRect(0, 0, w, h);
                        if (fillWhite) {
                            ctx.fillStyle = '#FFFFFF';
                            ctx.fillRect(0, 0, w, h);
                        }
                        ctx.imageSmoothingEnabled = true;
                        ctx.imageSmoothingQuality = 'high';
                        ctx.drawImage(img, 0, 0, w, h);
                        var out = canvas.toDataURL('image/webp', q);
                        // Fallback jika browser lama tidak mendukung WebP encoding
                        if (out.indexOf('data:image/webp') !== 0) {
                            out = canvas.toDataURL(fillWhite ? 'image/jpeg' : 'image/png', q);
                        }
                        return out;
                    }

                    var qualities = [startQuality, 0.72, 0.60, 0.48, 0.36, 0.26];
                    var scales = [1, 0.84, 0.70, 0.58, 0.48, 0.38];
                    var bestDataUrl = '';
                    var finalW = targetW;
                    var finalH = targetH;

                    for (var pass = 0; pass < scales.length; pass++) {
                        var curW = Math.max(64, Math.round(targetW * scales[pass]));
                        var curH = Math.max(64, Math.round(targetH * scales[pass]));
                        for (var qi = 0; qi < qualities.length; qi++) {
                            var candidate = encode(curW, curH, qualities[qi]);
                            bestDataUrl = candidate;
                            finalW = curW;
                            finalH = curH;
                            if (candidate.length <= maxChars) {
                                var approxBytes = Math.round((candidate.length - candidate.indexOf(',') - 1) * 0.75);
                                resolve({
                                    dataUrl: candidate,
                                    width: finalW,
                                    height: finalH,
                                    bytes: approxBytes,
                                    originalBytes: file.size || 0,
                                    mime: candidate.indexOf('data:image/webp') === 0 ? 'image/webp' : 'image/png'
                                });
                                return;
                            }
                        }
                    }

                    reject(new Error('Gambar masih terlalu besar untuk disimpan di database (' + Math.round(bestDataUrl.length / 1024) + ' KB). Gunakan gambar dengan resolusi lebih sederhana.'));
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    window.BU_RAPORT_PDF = {
        ASSET_DEFAULTS: ASSET_DEFAULTS,
        buildRaportVerifyUrl: buildRaportVerifyUrl,
        generateRaportQrDataUrl: generateRaportQrDataUrl,
        compressImageToWebp: compressImageToWebp,
        buildPagesForBundle: buildPagesForBundle,
        buildBukuLegerPages: buildBukuLegerPages,
        buildRekapNilaiPages: buildRekapNilaiPages,
        openBukuLegerPreview: openBukuLegerPreview,
        openRekapNilaiPreview: openRekapNilaiPreview,
        openCustomPreview: openCustomPreview,
        renderLivePreview: renderLivePreview,
        exportAutoPdf: exportAutoPdf,
        exportCustomPagesToPdf: exportCustomPagesToPdf,
        printCustomPagesVector: printCustomPagesVector,
        printVectorPdf: printVectorPdf,
        getLastBundle: function () { return lastRaportBundle; },
        getLastJenis: function () { return lastRaportJenis; },
        downloadFromPreview: function () {
            if (window.__BU_ACTIVE_CERT_DOC && window.BU_SERTIFIKAT_PDF && typeof window.BU_SERTIFIKAT_PDF.downloadActiveCertPdf === 'function') {
                window.BU_SERTIFIKAT_PDF.downloadActiveCertPdf();
                return;
            }
            if (lastCustomDoc) {
                var orientLabel = (lastCustomDoc.orientation === 'portrait') ? 'Portrait' : 'Landscape';
                if (typeof window.startLoadingWithProgress === 'function') {
                    window.startLoadingWithProgress('Menyusun file PDF A4 ' + orientLabel + '...');
                }
                exportCustomPagesToPdf(lastCustomDoc, function (pct, msg) {
                    if (typeof window.updateProgress === 'function') window.updateProgress(pct, msg);
                }).then(function (info) {
                    if (typeof window.endLoading === 'function') window.endLoading();
                    if (typeof Swal !== 'undefined') {
                        Swal.fire('PDF Siap', 'File ' + info.fileName + ' (' + info.pageCount + ' halaman A4 ' + orientLabel + ') berhasil diunduh.', 'success');
                    }
                }).catch(function (err) {
                    if (typeof window.endLoading === 'function') window.endLoading();
                    if (typeof Swal !== 'undefined') {
                        Swal.fire('Gagal Membuat PDF', (err && err.message) || String(err), 'error');
                    }
                });
                return;
            }
            if (!lastRaportBundle) return;
            if (typeof window.startLoadingWithProgress === 'function') {
                window.startLoadingWithProgress('Menyusun file PDF A4...');
            }
            exportAutoPdf(lastRaportBundle, lastRaportJenis, function (pct, msg) {
                if (typeof window.updateProgress === 'function') window.updateProgress(pct, msg);
            }).then(function (info) {
                if (typeof window.endLoading === 'function') window.endLoading();
                if (typeof Swal !== 'undefined') {
                    Swal.fire('PDF Siap', 'File ' + info.fileName + ' (' + info.pageCount + ' halaman A4) berhasil diunduh.', 'success');
                }
            }).catch(function (err) {
                if (typeof window.endLoading === 'function') window.endLoading();
                if (typeof Swal !== 'undefined') {
                    Swal.fire('Gagal Membuat PDF', (err && err.message) || String(err), 'error');
                }
            });
        },
        printVectorFromPreview: function () {
            if (window.__BU_ACTIVE_CERT_DOC && window.BU_SERTIFIKAT_PDF && typeof window.BU_SERTIFIKAT_PDF.printActiveCertVector === 'function') {
                window.BU_SERTIFIKAT_PDF.printActiveCertVector();
                return;
            }
            if (lastCustomDoc) {
                printCustomPagesVector(lastCustomDoc);
                return;
            }
            if (!lastRaportBundle) return;
            printVectorPdf(lastRaportBundle, lastRaportJenis);
        }
    };
})();
