(function () {
    'use strict';

    var LJK_QR_PREFIX = 'BULJK2';
    var PAGE_W_MM = 210;
    var PAGE_H_MM = 297;
    var FIDUCIAL_SIZE_MM = 7.0;
    var FIDUCIAL_BOX = {
        version: 2,
        tl: { x: 10.0, y: 10.0, cx: 13.5, cy: 13.5 },
        tr: { x: 193.0, y: 10.0, cx: 196.5, cy: 13.5 },
        bl: { x: 10.0, y: 279.0, cx: 13.5, cy: 282.5 },
        br: { x: 193.0, y: 279.0, cx: 196.5, cy: 282.5 },
        spanW: 183.0,
        spanH: 269.0,
        size: FIDUCIAL_SIZE_MM
    };
    var INNER_OMR_MM = {
        left: 18.0,
        right: 192.0,
        top: 72.0,
        bottom: 268.0,
        width: 174.0,
        height: 196.0
    };
    var LETTERS_5 = ['A', 'B', 'C', 'D', 'E'];

    var state = {
        bundle: null,
        layout: null,
        activeTab: 'scan',
        mediaStream: null,
        cameraActive: false,
        startingCamera: false,
        cameraToken: 0,
        scanToken: 0,
        saving: false,
        autoScanEnabled: true,
        liveLoopTimer: null,
        stableLockFrames: 0,
        processingFrame: false,
        lastScan: null,
        sessionScannedMap: {},
        previewTarget: '',
        previewRenderToken: 0,
        lastPreviewDataUrl: ''
    };

    function esc(v) {
        return String(v === undefined || v === null ? '' : v)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function fnv1aHex(str) {
        var h = 0x811c9dc5;
        var s = String(str || '');
        for (var i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 0x01000193) >>> 0;
        }
        return ('00000000' + (h >>> 0).toString(16)).slice(-8);
    }

    function trimPdfText(str, maxLen) {
        var s = String(str == null ? '' : str).replace(/\s+/g, ' ').trim();
        if (s.length <= maxLen) return s;
        return s.slice(0, Math.max(1, maxLen - 1)) + '...';
    }

    function getActiveUser() {
        if (window.currentUser) return window.currentUser;
        if (window.BU_SESSION && typeof window.BU_SESSION.getSession === 'function') {
            var sess = window.BU_SESSION.getSession();
            if (sess && sess.user) return sess.user;
        }
        return null;
    }

    function isAdminUser() {
        var u = getActiveUser();
        if (!u) return false;
        if (typeof window.isAnyAdminUser === 'function') return window.isAnyAdminUser(u);
        var r = String(u.role || '').trim().toLowerCase();
        return r === 'admin' || r === 'super admin' || r === 'admin instansi';
    }

    function isSuperAdminUserLocal() {
        var u = getActiveUser();
        if (!u) return false;
        if (typeof window.isSuperAdminUser === 'function') return window.isSuperAdminUser(u);
        var r = String(u.role || '').trim().toLowerCase();
        var inst = String(u.instansi || '').trim().toUpperCase();
        return r === 'super admin' || (r === 'admin' && (!inst || inst === 'ALL'));
    }

    function makeExamCode(filters) {
        var f = filters || {};
        return fnv1aHex([
            String(f.instansi || 'PONPES').toUpperCase(),
            String(f.kelas || '').toLowerCase(),
            String(f.mapel || '').toLowerCase(),
            String(f.semester || ''),
            String(f.tahunPelajaran || ''),
            String(f.kategoriUjian || 'PAS').toUpperCase()
        ].join('|'));
    }

    // =========================================================================
    // 1. LAYOUT BUILDER CERDAS (PG SAJA, GABUNGAN PG+ESSAY, ATAU ESSAY SAJA)
    // =========================================================================

    function buildEssayItemsFromBundle(bundle) {
        var rawList = (bundle && Array.isArray(bundle.essayQuestions)) ? bundle.essayQuestions : [];
        if (rawList.length > 0) {
            return rawList.map(function (eq, idx) {
                return {
                    id: String(eq.id || ('E' + (idx + 1))),
                    number: Number(eq.number) || (idx + 1),
                    bobot: Number(eq.bobot) || 0,
                    kunci: String(eq.kunci || '').trim(),
                    pertanyaanRingkas: String(eq.pertanyaanRingkas || '').trim()
                };
            });
        }
        var cnt = Math.max(0, Number(bundle && bundle.essayCount) || 0);
        var out = [];
        for (var i = 0; i < cnt; i++) {
            out.push({ id: 'E' + (i + 1), number: i + 1, bobot: 0, kunci: '', pertanyaanRingkas: '' });
        }
        return out;
    }

    function buildEssayZoneGeometry(essayItems, startY, endY, isMixed) {
        var count = essayItems.length;
        if (count === 0) return null;

        var left = INNER_OMR_MM.left;
        var width = INNER_OMR_MM.width;
        var headerH = 5.4;
        var contentTopY = startY + headerH + 1.6;
        var availH = Math.max(24, endY - contentTopY);
        var cols = (isMixed ? (count > 5 ? 2 : 1) : (count > 8 ? 2 : 1));
        var rowsPerCol = Math.ceil(count / cols);
        var colGap = cols === 2 ? 4.0 : 0;
        var colW = (width - colGap * (cols - 1)) / cols;
        var boxGapY = rowsPerCol > 5 ? 1.4 : 2.2;
        // Pastikan total tinggi kotak TIDAK pernah melebihi endY (274.5mm) agar bebas dari fiducial bawah
        var rawBoxH = (availH - boxGapY * (rowsPerCol - 1)) / rowsPerCol;
        if (rawBoxH < 8.5 && cols === 1 && count > 1) {
            cols = 2;
            rowsPerCol = Math.ceil(count / 2);
            colGap = 4.0;
            colW = (width - colGap) / 2;
            boxGapY = 1.4;
            rawBoxH = (availH - boxGapY * (rowsPerCol - 1)) / rowsPerCol;
        }
        var boxH = Math.max(7.2, Math.min(rawBoxH, (availH - boxGapY * (rowsPerCol - 1)) / rowsPerCol));
        var lineSpacing = boxH >= 24 ? 7.2 : (boxH >= 16 ? 6.2 : 4.8);

        var boxes = [];
        for (var i = 0; i < count; i++) {
            var item = essayItems[i];
            var cIdx = Math.floor(i / rowsPerCol);
            var rIdx = i % rowsPerCol;
            var x = left + cIdx * (colW + colGap);
            var y = contentTopY + rIdx * (boxH + boxGapY);
            var lineYs = [];
            var firstLineY = y + Math.min(6.4, Math.max(4.8, lineSpacing * 0.85));
            for (var ly = firstLineY; ly <= y + boxH - 1.8; ly += lineSpacing) {
                lineYs.push(Number(ly.toFixed(2)));
            }
            if (lineYs.length === 0) lineYs.push(Number((y + boxH - 2.2).toFixed(2)));

            boxes.push({
                number: item.number,
                bobot: item.bobot,
                kunci: item.kunci,
                pertanyaanRingkas: item.pertanyaanRingkas,
                x: Number(x.toFixed(2)),
                y: Number(y.toFixed(2)),
                w: Number(colW.toFixed(2)),
                h: Number(boxH.toFixed(2)),
                lineYs: lineYs
            });
        }

        return {
            x: left,
            w: width,
            startY: Number(startY.toFixed(2)),
            endY: Number(endY.toFixed(2)),
            headerH: headerH,
            contentTopY: Number(contentTopY.toFixed(2)),
            cols: cols,
            rowsPerCol: rowsPerCol,
            boxes: boxes
        };
    }

    function buildLjkLayout(bundle) {
        var questions = (bundle && Array.isArray(bundle.questions)) ? bundle.questions : [];
        var essayItems = buildEssayItemsFromBundle(bundle);
        var pgCount = questions.length;
        var essayCount = essayItems.length;
        var examMode = 'empty';
        if (pgCount > 0 && essayCount > 0) examMode = 'mixed';
        else if (pgCount > 0) examMode = 'pg_only';
        else if (essayCount > 0) examMode = 'essay_only';

        var optCount = (bundle && bundle.optionCount === 5) ? 5 : 4;
        var bubbleLabels = LETTERS_5.slice(0, optCount);
        var slots = [];
        var hashParts = [];
        var cols = 3;
        var rowsPerCol = 10;
        var rowHeightMm = 7.8;
        var bubbleRadiusMm = optCount === 4 ? 2.2 : 2.0;
        var pgTopY = INNER_OMR_MM.top;
        var pgBottomY = pgTopY;
        var maxCapacity = 75;
        var effectiveQs = [];
        var essayZone = null;

        if (pgCount > 0) {
            var isMixed = examMode === 'mixed';
            var useFourCols = isMixed ? (pgCount > 45) : (pgCount > 75);
            cols = useFourCols ? 4 : 3;
            var maxRowsPerCol = useFourCols ? (isMixed ? 20 : 28) : (isMixed ? 15 : 25);
            maxCapacity = cols * maxRowsPerCol;
            effectiveQs = questions.slice(0, maxCapacity);
            rowsPerCol = Math.min(maxRowsPerCol, Math.ceil(effectiveQs.length / cols));
            if (!isMixed && rowsPerCol < 10) rowsPerCol = 10;
            if (isMixed && rowsPerCol < 5) rowsPerCol = 5;

            pgTopY = isMixed ? 72.8 : INNER_OMR_MM.top;
            var maxPgH = isMixed ? 112.0 : INNER_OMR_MM.height;
            rowHeightMm = Math.min(isMixed ? 6.6 : 7.8, maxPgH / rowsPerCol);
            var colGapMm = useFourCols ? 3.2 : 5.5;
            var colWidthMm = (INNER_OMR_MM.width - colGapMm * (cols - 1)) / cols;
            var baseRadius = useFourCols ? 1.6 : (optCount === 4 ? 2.15 : 1.95);
            bubbleRadiusMm = Number(Math.min(baseRadius, rowHeightMm * 0.34).toFixed(2));
            var labelReserveMm = useFourCols ? 9.5 : 11.5;

            for (var i = 0; i < effectiveQs.length; i++) {
                var q = effectiveQs[i];
                var colIdx = Math.floor(i / rowsPerCol);
                var rowIdx = i % rowsPerCol;
                var colX = INNER_OMR_MM.left + colIdx * (colWidthMm + colGapMm);
                var rowTopY = pgTopY + rowIdx * rowHeightMm;
                var rowCenterY = rowTopY + rowHeightMm * 0.5;

                var bubbleAreaW = Math.max(14, colWidthMm - labelReserveMm - 2.0);
                var stepX = bubbleAreaW / optCount;
                var startBubbleX = colX + labelReserveMm + stepX * 0.5;

                var bubbles = [];
                for (var bi = 0; bi < bubbleLabels.length; bi++) {
                    var cxMm = startBubbleX + bi * stepX;
                    var cyMm = rowCenterY;
                    var u = (cxMm - FIDUCIAL_BOX.tl.cx) / FIDUCIAL_BOX.spanW;
                    var v = (cyMm - FIDUCIAL_BOX.tl.cy) / FIDUCIAL_BOX.spanH;
                    bubbles.push({
                        label: bubbleLabels[bi],
                        index: bi,
                        cxMm: Number(cxMm.toFixed(3)),
                        cyMm: Number(cyMm.toFixed(3)),
                        rMm: bubbleRadiusMm,
                        u: Number(u.toFixed(6)),
                        v: Number(v.toFixed(6))
                    });
                }

                var slotKey = 'q_' + (i + 1);
                slots.push({
                    slotKey: slotKey,
                    number: i + 1,
                    qId: q.id || slotKey,
                    kunci: String(q.kunci || '').trim().toUpperCase(),
                    bobot: Number(q.bobot) || 0,
                    colIdx: colIdx,
                    rowIdx: rowIdx,
                    colX: Number(colX.toFixed(3)),
                    colWidthMm: Number(colWidthMm.toFixed(3)),
                    rowTopY: Number(rowTopY.toFixed(3)),
                    rowHeightMm: Number(rowHeightMm.toFixed(3)),
                    rowCenterY: Number(rowCenterY.toFixed(3)),
                    bubbles: bubbles
                });
                hashParts.push((i + 1) + ':' + optCount);
            }

            pgBottomY = Number((pgTopY + rowsPerCol * rowHeightMm).toFixed(2));
            if (isMixed) {
                var essayStart = Math.min(198.0, pgBottomY + 5.0);
                essayZone = buildEssayZoneGeometry(essayItems, essayStart, 274.5, true);
            }
        } else if (examMode === 'essay_only') {
            essayZone = buildEssayZoneGeometry(essayItems, 63.0, 274.5, false);
        }

        var examCode = makeExamCode(bundle && bundle.filters);
        var layoutHash = fnv1aHex([
            examMode,
            cols,
            rowsPerCol,
            optCount,
            Number(pgTopY.toFixed(1)),
            Number(rowHeightMm.toFixed(2)),
            essayCount,
            hashParts.join(';')
        ].join('|'));

        return {
            version: 2,
            examMode: examMode,
            examCode: examCode,
            layoutHash: layoutHash,
            optionCount: optCount,
            bubbleLabels: bubbleLabels,
            cols: cols,
            rowsPerCol: rowsPerCol,
            pgTopY: Number(pgTopY.toFixed(2)),
            pgBottomY: Number(pgBottomY.toFixed(2)),
            rowHeightMm: Number(rowHeightMm.toFixed(3)),
            bubbleRadiusMm: bubbleRadiusMm,
            fiducialsMm: FIDUCIAL_BOX,
            innerOmrMm: INNER_OMR_MM,
            slots: slots,
            essayItems: essayItems,
            essayCount: essayCount,
            essayZone: essayZone,
            totalQuestions: effectiveQs.length,
            capacityExceeded: pgCount > maxCapacity
        };
    }

    function encodeQrPayload(examCode, siswaId, layoutHash) {
        var sid = String(siswaId || 'BLANK').replace(/[|\r\n]/g, '').trim() || 'BLANK';
        return [LJK_QR_PREFIX, examCode, sid, layoutHash].join('|');
    }

    function decodeQrPayload(rawText) {
        var txt = String(rawText || '').trim();
        if (!txt) return { ok: false, error: 'QR Code kosong.' };
        var parts = txt.split('|');
        if (parts.length < 4 || parts[0] !== LJK_QR_PREFIX) {
            return { ok: false, error: 'QR Code bukan format LJK sistem yang valid.' };
        }
        return {
            ok: true,
            examCode: String(parts[1] || '').trim(),
            siswaId: String(parts[2] || 'BLANK').trim(),
            layoutHash: String(parts[3] || '').trim(),
            isBlank: !parts[2] || String(parts[2]).toUpperCase() === 'BLANK'
        };
    }

    // =========================================================================
    // 2. PURE-JS OMR COMPUTER VISION ENGINE (ADOPTED FROM WEB EXAMON V2)
    // =========================================================================

    function solveLinearSystem8(A, b) {
        var n = 8;
        var M = [];
        for (var i = 0; i < n; i++) {
            M[i] = A[i].slice();
            M[i].push(b[i]);
        }
        for (var col = 0; col < n; col++) {
            var maxRow = col;
            var maxVal = Math.abs(M[col][col]);
            for (var r = col + 1; r < n; r++) {
                var v = Math.abs(M[r][col]);
                if (v > maxVal) {
                    maxVal = v;
                    maxRow = r;
                }
            }
            if (maxVal < 1e-12) return null;
            if (maxRow !== col) {
                var tmp = M[col];
                M[col] = M[maxRow];
                M[maxRow] = tmp;
            }
            var pivot = M[col][col];
            for (var c = col; c <= n; c++) M[col][c] /= pivot;
            for (var rr = 0; rr < n; rr++) {
                if (rr === col) continue;
                var factor = M[rr][col];
                if (factor === 0) continue;
                for (var cc = col; cc <= n; cc++) {
                    M[rr][cc] -= factor * M[col][cc];
                }
            }
        }
        var x = [];
        for (var k = 0; k < n; k++) x.push(M[k][n]);
        return x;
    }

    function solveHomography(srcQuad, dstQuad) {
        var A = [];
        var b = [];
        for (var i = 0; i < 4; i++) {
            var u = srcQuad[i].x;
            var v = srcQuad[i].y;
            var x = dstQuad[i].x;
            var y = dstQuad[i].y;
            A.push([u, v, 1, 0, 0, 0, -x * u, -x * v]);
            b.push(x);
            A.push([0, 0, 0, u, v, 1, -y * u, -y * v]);
            b.push(y);
        }
        var sol = solveLinearSystem8(A, b);
        if (!sol) return null;
        return [sol[0], sol[1], sol[2], sol[3], sol[4], sol[5], sol[6], sol[7], 1];
    }

    function projectPoint(H, u, v) {
        var w = H[6] * u + H[7] * v + H[8];
        if (Math.abs(w) < 1e-9) w = 1e-9;
        return {
            x: (H[0] * u + H[1] * v + H[2]) / w,
            y: (H[3] * u + H[4] * v + H[5]) / w
        };
    }

    function rgbaToGrayscale(data, width, height) {
        var total = width * height;
        var gray = new Uint8Array(total);
        for (var i = 0, j = 0; i < total; i++, j += 4) {
            gray[i] = (77 * data[j] + 150 * data[j + 1] + 29 * data[j + 2]) >> 8;
        }
        return gray;
    }

    function estimateRoiPaperBrightness(gray, width, x0, y0, x1, y1) {
        var hist = new Int32Array(256);
        var total = 0;
        var step = Math.max(1, Math.floor(Math.min(x1 - x0, y1 - y0) / 40));
        for (var y = y0; y <= y1; y += step) {
            var rowOff = y * width;
            for (var x = x0; x <= x1; x += step) {
                hist[gray[rowOff + x]]++;
                total++;
            }
        }
        if (!total) return 220;
        var target = Math.floor(total * 0.78);
        var acc = 0;
        for (var b = 0; b < 256; b++) {
            acc += hist[b];
            if (acc >= target) return b;
        }
        return 220;
    }

    function findCornerCandidates(gray, width, height, roi) {
        var x0 = Math.max(1, Math.floor(roi.x0));
        var y0 = Math.max(1, Math.floor(roi.y0));
        var x1 = Math.min(width - 2, Math.floor(roi.x1));
        var y1 = Math.min(height - 2, Math.floor(roi.y1));
        var rw = x1 - x0 + 1;
        var rh = y1 - y0 + 1;
        if (rw < 8 || rh < 8) return [];

        var paperBright = estimateRoiPaperBrightness(gray, width, x0, y0, x1, y1);
        var darkThresh = Math.max(40, Math.min(160, Math.round(paperBright * 0.58)));

        var visited = new Uint8Array(rw * rh);
        var imgArea = width * height;
        var minArea = Math.max(18, Math.floor(imgArea * 0.0001));
        var maxArea = Math.max(400, Math.floor(imgArea * 0.0045));
        var queueX = new Int32Array(rw * rh);
        var queueY = new Int32Array(rw * rh);
        var candidates = [];

        for (var ly = 0; ly < rh; ly++) {
            var gy = y0 + ly;
            var rowOff = gy * width;
            for (var lx = 0; lx < rw; lx++) {
                var lIdx = ly * rw + lx;
                if (visited[lIdx]) continue;
                if (gray[rowOff + x0 + lx] > darkThresh) continue;

                var head = 0;
                var tail = 0;
                visited[lIdx] = 1;
                queueX[tail] = lx;
                queueY[tail] = ly;
                tail++;

                var minX = lx, maxX = lx, minY = ly, maxY = ly;
                var sumX = 0, sumY = 0, sumDark = 0;

                while (head < tail) {
                    var cx = queueX[head];
                    var cy = queueY[head];
                    head++;
                    sumX += cx;
                    sumY += cy;
                    sumDark += gray[(y0 + cy) * width + (x0 + cx)];
                    if (cx < minX) minX = cx;
                    if (cx > maxX) maxX = cx;
                    if (cy < minY) minY = cy;
                    if (cy > maxY) maxY = cy;

                    var nbs = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
                    for (var n = 0; n < 4; n++) {
                        var nx = nbs[n][0];
                        var ny = nbs[n][1];
                        if (nx < 0 || nx >= rw || ny < 0 || ny >= rh) continue;
                        var nIdx = ny * rw + nx;
                        if (visited[nIdx]) continue;
                        if (gray[(y0 + ny) * width + (x0 + nx)] <= darkThresh) {
                            visited[nIdx] = 1;
                            queueX[tail] = nx;
                            queueY[tail] = ny;
                            tail++;
                        }
                    }
                }

                if (tail < minArea || tail > maxArea) continue;
                var bw = maxX - minX + 1;
                var bh = maxY - minY + 1;
                var aspect = Math.min(bw, bh) / Math.max(bw, bh);
                if (aspect < 0.68) continue;
                var solidity = tail / (bw * bh);
                if (solidity < 0.72) continue;

                var gx0 = x0 + minX;
                var gy0 = y0 + minY;
                var gx1 = x0 + maxX;
                var gy1 = y0 + maxY;
                var pad = Math.max(3, Math.round(Math.min(bw, bh) * 0.35));
                var ringSum = 0;
                var ringCount = 0;
                var rx0 = Math.max(0, gx0 - pad);
                var rx1 = Math.min(width - 1, gx1 + pad);
                var ry0 = Math.max(0, gy0 - pad);
                var ry1 = Math.min(height - 1, gy1 + pad);
                for (var rx = rx0; rx <= rx1; rx += 2) {
                    ringSum += gray[ry0 * width + rx] + gray[ry1 * width + rx];
                    ringCount += 2;
                }
                for (var ry = ry0; ry <= ry1; ry += 2) {
                    ringSum += gray[ry * width + rx0] + gray[ry * width + rx1];
                    ringCount += 2;
                }
                var contrast = (ringCount > 0 ? ringSum / ringCount : 0) - (sumDark / tail);
                if (contrast < 40) continue;

                candidates.push({
                    x: x0 + sumX / tail,
                    y: y0 + sumY / tail,
                    size: (bw + bh) * 0.5,
                    score: aspect * solidity * (contrast / 180)
                });
            }
        }

        candidates.sort(function (a, b) { return b.score - a.score; });
        return candidates.slice(0, 10);
    }

    function detectFiducialMarkers(gray, width, height) {
        if (!gray || width < 100 || height < 100) {
            return { ok: false, error: 'Resolusi gambar terlalu kecil untuk deteksi LJK.' };
        }

        var tlList = findCornerCandidates(gray, width, height, { x0: 0, y0: 0, x1: width * 0.45, y1: height * 0.45 });
        var trList = findCornerCandidates(gray, width, height, { x0: width * 0.55, y0: 0, x1: width - 1, y1: height * 0.45 });
        var blList = findCornerCandidates(gray, width, height, { x0: 0, y0: height * 0.55, x1: width * 0.45, y1: height - 1 });
        var brList = findCornerCandidates(gray, width, height, { x0: width * 0.55, y0: height * 0.55, x1: width - 1, y1: height - 1 });

        var missing = [];
        if (!tlList.length) missing.push('Kiri-Atas');
        if (!trList.length) missing.push('Kanan-Atas');
        if (!blList.length) missing.push('Kiri-Bawah');
        if (!brList.length) missing.push('Kanan-Bawah');
        if (missing.length > 0) {
            return { ok: false, error: 'Kotak sudut hitam belum lengkap (' + missing.join(', ') + '). Posisikan 4 kotak sudut LJK jelas dalam layar.' };
        }

        var targetAspect = FIDUCIAL_BOX.spanW / FIDUCIAL_BOX.spanH; // ~0.680
        var bestQuad = null;
        var bestScore = -1;
        var bestConf = 0;

        for (var i1 = 0; i1 < tlList.length; i1++) {
            var tl = tlList[i1];
            for (var i2 = 0; i2 < trList.length; i2++) {
                var tr = trList[i2];
                if (tr.x <= tl.x + width * 0.22) continue;
                for (var i3 = 0; i3 < blList.length; i3++) {
                    var bl = blList[i3];
                    if (bl.y <= tl.y + height * 0.25) continue;
                    for (var i4 = 0; i4 < brList.length; i4++) {
                        var br = brList[i4];
                        if (br.x <= bl.x + width * 0.22 || br.y <= tr.y + height * 0.25) continue;

                        var minSz = Math.min(tl.size, tr.size, bl.size, br.size);
                        var maxSz = Math.max(tl.size, tr.size, bl.size, br.size);
                        var sizeRatio = maxSz / Math.max(1, minSz);
                        if (sizeRatio > 1.55) continue;

                        var topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
                        var botW = Math.hypot(br.x - bl.x, br.y - bl.y);
                        var leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
                        var rightH = Math.hypot(br.x - tr.x, br.y - tr.y);
                        var widthRatio = Math.min(topW, botW) / Math.max(topW, botW);
                        var heightRatio = Math.min(leftH, rightH) / Math.max(leftH, rightH);
                        if (widthRatio < 0.65 || heightRatio < 0.65) continue;

                        var avgW = (topW + botW) * 0.5;
                        var avgH = (leftH + rightH) * 0.5;
                        var boxAspect = avgW / Math.max(1, avgH);
                        if (boxAspect < 0.45 || boxAspect > 1.15) continue;

                        var topTilt = Math.abs(tr.y - tl.y) / Math.max(1, avgH);
                        var botTilt = Math.abs(br.y - bl.y) / Math.max(1, avgH);
                        if (topTilt > 0.22 || botTilt > 0.22) continue;

                        var areaNorm = (avgW * avgH) / Math.max(1, width * height);
                        var aspectErr = Math.abs(boxAspect - targetAspect) / targetAspect;
                        var totalScore = ((tl.score + tr.score + bl.score + br.score) * 0.25) *
                            (1 - Math.min(0.55, aspectErr)) *
                            (1 / sizeRatio) * widthRatio * heightRatio *
                            Math.max(0.4, 1 - (topTilt + botTilt)) *
                            (0.7 + areaNorm * 0.8);

                        if (totalScore > bestScore) {
                            bestScore = totalScore;
                            bestConf = (widthRatio + heightRatio) * 0.5;
                            bestQuad = {
                                tl: { x: tl.x, y: tl.y },
                                tr: { x: tr.x, y: tr.y },
                                bl: { x: bl.x, y: bl.y },
                                br: { x: br.x, y: br.y }
                            };
                        }
                    }
                }
            }
        }

        if (!bestQuad) {
            return { ok: false, error: 'Bingkai 4 kotak sudut LJK belum proporsional. Posisikan kamera lebih sejajar dengan kertas.' };
        }
        return { ok: true, quad: bestQuad, confidence: Number(bestConf.toFixed(3)) };
    }

    function sampleBubbleMetrics(gray, width, height, cx, cy, rPx) {
        var innerR = Math.max(2, rPx * 0.64);
        var ringInner = rPx * 1.25;
        var ringOuter = Math.max(rPx * 2.1, rPx + 4);
        var x0 = Math.max(0, Math.floor(cx - ringOuter));
        var x1 = Math.min(width - 1, Math.ceil(cx + ringOuter));
        var y0 = Math.max(0, Math.floor(cy - ringOuter));
        var y1 = Math.min(height - 1, Math.ceil(cy + ringOuter));

        var innerSum = 0;
        var innerCount = 0;
        var ringVals = [];
        var innerR2 = innerR * innerR;
        var ringIn2 = ringInner * ringInner;
        var ringOut2 = ringOuter * ringOuter;

        for (var y = y0; y <= y1; y++) {
            var dy = y - cy;
            var dy2 = dy * dy;
            var rowOff = y * width;
            for (var x = x0; x <= x1; x++) {
                var dx = x - cx;
                var d2 = dx * dx + dy2;
                if (d2 <= innerR2) {
                    innerSum += gray[rowOff + x];
                    innerCount++;
                } else if (d2 >= ringIn2 && d2 <= ringOut2) {
                    ringVals.push(gray[rowOff + x]);
                }
            }
        }

        var localPaper = 225;
        if (ringVals.length > 0) {
            ringVals.sort(function (a, b) { return a - b; });
            localPaper = ringVals[Math.min(ringVals.length - 1, Math.floor(ringVals.length * 0.8))];
        }
        var innerMean = innerCount > 0 ? innerSum / innerCount : localPaper;
        var fillScore = Math.max(0, (localPaper - innerMean) / Math.max(45, localPaper));
        return { cx: cx, cy: cy, rPx: rPx, fillScore: Number(fillScore.toFixed(3)) };
    }

    function analyzeOmrCanvas(canvas, layout) {
        var W = canvas.width;
        var H = canvas.height;
        var ctx = canvas.getContext('2d', { willReadFrequently: true });
        var imageData = ctx.getImageData(0, 0, W, H);
        var gray = rgbaToGrayscale(imageData.data, W, H);

        var det = detectFiducialMarkers(gray, W, H);
        if (!det.ok) return det;

        var quad = det.quad;
        var Hmat = solveHomography(
            [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
            [quad.tl, quad.tr, quad.bl, quad.br]
        );
        if (!Hmat) return { ok: false, error: 'Gagal menghitung koreksi perspektif kertas.' };

        var spanPxW = (Math.hypot(quad.tr.x - quad.tl.x, quad.tr.y - quad.tl.y) + Math.hypot(quad.br.x - quad.bl.x, quad.br.y - quad.bl.y)) * 0.5;
        var pxPerMm = spanPxW / FIDUCIAL_BOX.spanW;

        var detectedBySlot = {};
        var bubbleMetrics = {};
        var ambiguousSlots = [];

        for (var si = 0; si < layout.slots.length; si++) {
            var slot = layout.slots[si];
            var filled = [];
            var faint = [];
            var metricsRow = [];

            for (var bi = 0; bi < slot.bubbles.length; bi++) {
                var b = slot.bubbles[bi];
                var pt = projectPoint(Hmat, b.u, b.v);
                var rPx = Math.max(3, b.rMm * pxPerMm);
                var m = sampleBubbleMetrics(gray, W, H, pt.x, pt.y, rPx);
                var bState = 'empty';
                if (m.fillScore >= 0.34) {
                    bState = 'filled';
                    filled.push(b.label);
                } else if (m.fillScore >= 0.19) {
                    bState = 'faint';
                    faint.push({ label: b.label, score: m.fillScore });
                }
                metricsRow.push(Object.assign({ label: b.label, state: bState }, m));
            }

            bubbleMetrics[slot.slotKey] = metricsRow;
            faint.sort(function (a, b) { return b.score - a.score; });

            var status = 'empty';
            var selected = '';
            if (filled.length === 1) {
                status = 'ok';
                selected = filled[0];
            } else if (filled.length > 1) {
                status = 'double';
                selected = filled[0];
            } else if (faint.length > 0) {
                status = 'faint';
                selected = faint[0].label;
            }

            detectedBySlot[slot.slotKey] = {
                selected: selected,
                status: status,
                filled: filled,
                faint: faint.map(function (f) { return f.label; })
            };

            if (status === 'double' || status === 'faint') {
                ambiguousSlots.push({
                    slotKey: slot.slotKey,
                    number: slot.number,
                    status: status,
                    selected: selected
                });
            }
        }

        return {
            ok: true,
            quad: quad,
            homography: Hmat,
            confidence: det.confidence,
            detectedBySlot: detectedBySlot,
            bubbleMetrics: bubbleMetrics,
            ambiguousSlots: ambiguousSlots
        };
    }

    function computeOtsuThreshold(gray, len) {
        var hist = new Uint32Array(256);
        for (var i = 0; i < len; i++) hist[gray[i]]++;
        var sum = 0;
        for (var t = 0; t < 256; t++) sum += t * hist[t];
        var sumB = 0, wB = 0, maxVar = -1, bestT = 128;
        for (var k = 0; k < 256; k++) {
            wB += hist[k];
            if (wB === 0) continue;
            var wF = len - wB;
            if (wF === 0) break;
            sumB += k * hist[k];
            var mB = sumB / wB;
            var mF = (sum - sumB) / wF;
            var diff = mB - mF;
            var varBetween = wB * wF * diff * diff;
            if (varBetween > maxVar) {
                maxVar = varBetween;
                bestT = k;
            }
        }
        return bestT;
    }

    function applyOtsuBinarizeCanvas(srcCanvas) {
        var w = srcCanvas.width, h = srcCanvas.height;
        var out = document.createElement('canvas');
        out.width = w; out.height = h;
        var ctx = out.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(srcCanvas, 0, 0);
        var idata = ctx.getImageData(0, 0, w, h);
        var d = idata.data;
        var gray = new Uint8Array(w * h);
        for (var i = 0, j = 0; i < d.length; i += 4, j++) {
            gray[j] = (77 * d[i] + 150 * d[i + 1] + 29 * d[i + 2]) >> 8;
        }
        var thr = computeOtsuThreshold(gray, gray.length);
        for (var p = 0, q = 0; p < gray.length; p++, q += 4) {
            var v = gray[p] < thr ? 0 : 255;
            d[q] = v; d[q + 1] = v; d[q + 2] = v; d[q + 3] = 255;
        }
        ctx.putImageData(idata, 0, 0);
        return out;
    }

    function applyAdaptiveBinarizeCanvas(srcCanvas, winRadius, bias) {
        var w = srcCanvas.width, h = srcCanvas.height;
        var out = document.createElement('canvas');
        out.width = w; out.height = h;
        var ctx = out.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(srcCanvas, 0, 0);
        var idata = ctx.getImageData(0, 0, w, h);
        var d = idata.data;
        var gray = new Uint8Array(w * h);
        for (var i = 0, j = 0; i < d.length; i += 4, j++) {
            gray[j] = (77 * d[i] + 150 * d[i + 1] + 29 * d[i + 2]) >> 8;
        }
        var integ = new Int32Array((w + 1) * (h + 1));
        for (var y = 0; y < h; y++) {
            var rowSum = 0;
            var rOff = y * w;
            var iOff = (y + 1) * (w + 1);
            var pOff = y * (w + 1);
            for (var x = 0; x < w; x++) {
                rowSum += gray[rOff + x];
                integ[iOff + x + 1] = integ[pOff + x + 1] + rowSum;
            }
        }
        var r = winRadius || 12;
        var cBias = bias !== undefined ? bias : 10;
        for (var yy = 0; yy < h; yy++) {
            var y0 = Math.max(0, yy - r);
            var y1 = Math.min(h - 1, yy + r);
            var i0 = y0 * (w + 1);
            var i1 = (y1 + 1) * (w + 1);
            for (var xx = 0; xx < w; xx++) {
                var x0 = Math.max(0, xx - r);
                var x1 = Math.min(w - 1, xx + r);
                var area = (x1 - x0 + 1) * (y1 - y0 + 1);
                var sVal = integ[i1 + x1 + 1] - integ[i0 + x1 + 1] - integ[i1 + x0] + integ[i0 + x0];
                var mean = sVal / area;
                var px = gray[yy * w + xx] < (mean - cBias) ? 0 : 255;
                var idx4 = (yy * w + xx) * 4;
                d[idx4] = px; d[idx4 + 1] = px; d[idx4 + 2] = px; d[idx4 + 3] = 255;
            }
        }
        ctx.putImageData(idata, 0, 0);
        return out;
    }

    function dewarpQrRegionFromQuad(sourceCanvas, omrQuad, u0, v0, u1, v1) {
        if (!sourceCanvas || !omrQuad) return null;
        var Hmat = solveHomography(
            [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
            [omrQuad.tl, omrQuad.tr, omrQuad.bl, omrQuad.br]
        );
        if (!Hmat) return null;

        var srcW = sourceCanvas.width;
        var srcH = sourceCanvas.height;
        var srcData = sourceCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, srcW, srcH).data;

        var innerSize = 300;
        var pad = 32;
        var totalSize = innerSize + pad * 2;
        var out = document.createElement('canvas');
        out.width = totalSize;
        out.height = totalSize;
        var octx = out.getContext('2d', { willReadFrequently: true });
        octx.fillStyle = '#FFFFFF';
        octx.fillRect(0, 0, totalSize, totalSize);
        var oImg = octx.getImageData(0, 0, totalSize, totalSize);
        var od = oImg.data;

        var du = (u1 - u0) / innerSize;
        var dv = (v1 - v0) / innerSize;

        for (var y = 0; y < innerSize; y++) {
            var v = v0 + (y + 0.5) * dv;
            var dstRow = (y + pad) * totalSize;
            for (var x = 0; x < innerSize; x++) {
                var u = u0 + (x + 0.5) * du;
                var pt = projectPoint(Hmat, u, v);
                var sx = Math.round(pt.x);
                var sy = Math.round(pt.y);
                var dstIdx = (dstRow + x + pad) * 4;
                if (sx >= 0 && sx < srcW && sy >= 0 && sy < srcH) {
                    var srcIdx = (sy * srcW + sx) * 4;
                    od[dstIdx] = srcData[srcIdx];
                    od[dstIdx + 1] = srcData[srcIdx + 1];
                    od[dstIdx + 2] = srcData[srcIdx + 2];
                    od[dstIdx + 3] = 255;
                } else {
                    od[dstIdx] = 255; od[dstIdx + 1] = 255; od[dstIdx + 2] = 255; od[dstIdx + 3] = 255;
                }
            }
        }
        octx.putImageData(oImg, 0, 0);
        return out;
    }

    async function tryNativeBarcodeDetector(cv) {
        if (typeof window.BarcodeDetector !== 'function' || !cv) return '';
        try {
            if (!window.__buQrDetector) {
                window.__buQrDetector = new window.BarcodeDetector({ formats: ['qr_code'] });
            }
            var hits = await window.__buQrDetector.detect(cv);
            if (Array.isArray(hits) && hits.length > 0 && hits[0] && hits[0].rawValue) {
                return String(hits[0].rawValue).trim();
            }
        } catch (e) {}
        return '';
    }

    function runJsQrOnCanvas(cv) {
        if (typeof window.jsQR !== 'function' || !cv) return '';
        try {
            var c2 = cv.getContext('2d', { willReadFrequently: true });
            var idata = c2.getImageData(0, 0, cv.width, cv.height);
            var res = window.jsQR(idata.data, cv.width, cv.height, { inversionAttempts: 'attemptBoth' });
            return res && res.data ? String(res.data).trim() : '';
        } catch (e) {
            return '';
        }
    }

    function cropCanvasWithPadding(sourceCanvas, rect) {
        var pad = 28;
        var out = document.createElement('canvas');
        var scale = Math.max(1, Math.min(2.6, 360 / Math.max(1, Math.min(rect.w, rect.h))));
        out.width = Math.round(rect.w * scale) + pad * 2;
        out.height = Math.round(rect.h * scale) + pad * 2;
        var ctx = out.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(sourceCanvas, rect.x, rect.y, rect.w, rect.h, pad, pad, Math.round(rect.w * scale), Math.round(rect.h * scale));
        return out;
    }

    async function decodeQrFromCanvasAsync(canvas, omrQuad) {
        if (!canvas) return '';

        async function tryAllDecoders(cv) {
            if (!cv) return '';
            var hit = await tryNativeBarcodeDetector(cv);
            if (hit) return hit;
            hit = runJsQrOnCanvas(cv);
            if (hit) return hit;
            var otsuCv = applyOtsuBinarizeCanvas(cv);
            hit = runJsQrOnCanvas(otsuCv);
            if (hit) return hit;
            var adaptCv = applyAdaptiveBinarizeCanvas(cv, 12, 8);
            hit = runJsQrOnCanvas(adaptCv);
            if (hit) return hit;
            return await tryNativeBarcodeDetector(adaptCv);
        }

        // Pass 1 (Terkuat): Perspective-Dewarped exact QR box (tanpa fiducial sudut & tanpa garis border)
        if (omrQuad) {
            var dewarpedTight = dewarpQrRegionFromQuad(canvas, omrQuad, 0.822, 0.034, 0.988, 0.148);
            var hit1 = await tryAllDecoders(dewarpedTight);
            if (hit1) return hit1;

            // Fallback sedikit lebih lebar untuk cetakan lama atau sedikit geser
            var dewarpedWide = dewarpQrRegionFromQuad(canvas, omrQuad, 0.800, 0.025, 0.995, 0.162);
            var hit2 = await tryAllDecoders(dewarpedWide);
            if (hit2) return hit2;
        }

        // Pass 2: Full frame native BarcodeDetector + jsQR
        var hitFull = await tryNativeBarcodeDetector(canvas);
        if (hitFull) return hitFull;
        hitFull = runJsQrOnCanvas(canvas);
        if (hitFull) return hitFull;

        // Pass 3: Upper-right crop fallback (bila foto tidak utuh 4 sudut)
        var urRect = {
            x: Math.round(canvas.width * 0.50),
            y: 0,
            w: Math.round(canvas.width * 0.50),
            h: Math.round(canvas.height * 0.38)
        };
        var urCrop = cropCanvasWithPadding(canvas, urRect);
        var hitUr = await tryAllDecoders(urCrop);
        if (hitUr) return hitUr;

        return '';
    }

    function decodeQrFromCanvas(canvas, omrQuad) {
        if (!canvas) return '';
        if (omrQuad) {
            var dw = dewarpQrRegionFromQuad(canvas, omrQuad, 0.822, 0.034, 0.988, 0.148);
            var h1 = runJsQrOnCanvas(dw) || runJsQrOnCanvas(applyOtsuBinarizeCanvas(dw)) || runJsQrOnCanvas(applyAdaptiveBinarizeCanvas(dw, 12, 8));
            if (h1) return h1;
        }
        var hf = runJsQrOnCanvas(canvas);
        if (hf) return hf;
        var ur = cropCanvasWithPadding(canvas, {
            x: Math.round(canvas.width * 0.50),
            y: 0,
            w: Math.round(canvas.width * 0.50),
            h: Math.round(canvas.height * 0.38)
        });
        return runJsQrOnCanvas(ur) || runJsQrOnCanvas(applyOtsuBinarizeCanvas(ur)) || runJsQrOnCanvas(applyAdaptiveBinarizeCanvas(ur, 12, 8));
    }

    function renderOverlayPreview(sourceCanvas, omrResult, layout) {
        var out = document.createElement('canvas');
        var scale = Math.min(1, 640 / Math.max(1, sourceCanvas.width));
        out.width = Math.round(sourceCanvas.width * scale);
        out.height = Math.round(sourceCanvas.height * scale);
        var ctx = out.getContext('2d');
        ctx.drawImage(sourceCanvas, 0, 0, out.width, out.height);

        if (omrResult && omrResult.quad) {
            var q = omrResult.quad;
            ctx.strokeStyle = '#10b981';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(q.tl.x * scale, q.tl.y * scale);
            ctx.lineTo(q.tr.x * scale, q.tr.y * scale);
            ctx.lineTo(q.br.x * scale, q.br.y * scale);
            ctx.lineTo(q.bl.x * scale, q.bl.y * scale);
            ctx.closePath();
            ctx.stroke();
        }

        var metrics = (omrResult && omrResult.bubbleMetrics) || {};
        var detMap = (omrResult && omrResult.detectedBySlot) || {};
        layout.slots.forEach(function (slot) {
            var det = detMap[slot.slotKey] || { selected: '', status: 'empty' };
            var rowM = metrics[slot.slotKey] || [];
            var isAmb = det.status === 'double' || det.status === 'faint';
            var isRight = Boolean(det.selected && slot.kunci && det.selected === slot.kunci);
            rowM.forEach(function (bm) {
                var isSel = det.selected === bm.label;
                if (!isSel && bm.state === 'empty') return;
                ctx.beginPath();
                ctx.arc(bm.cx * scale, bm.cy * scale, Math.max(4, bm.rPx * scale * 1.18), 0, Math.PI * 2);
                ctx.lineWidth = 2.4;
                if (isAmb) ctx.strokeStyle = '#f59e0b';
                else if (isRight) ctx.strokeStyle = '#10b981';
                else ctx.strokeStyle = '#dc2626';
                ctx.stroke();
            });
        });

        return out.toDataURL('image/jpeg', 0.82);
    }

    // =========================================================================
    // 3. PRECISION A4 PDF LJK GENERATOR (ADMIN ONLY, WITH 3x4 STUDENT PHOTO & QR)
    // =========================================================================

    function generateQrPngDataUrl(text) {
        return new Promise(function (resolve) {
            if (typeof window.QRCode !== 'function') {
                resolve('');
                return;
            }
            var host = document.createElement('div');
            host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:300px;height:300px;opacity:0;pointer-events:none;';
            document.body.appendChild(host);
            try {
                new window.QRCode(host, {
                    text: String(text || ''),
                    width: 280,
                    height: 280,
                    colorDark: '#000000',
                    colorLight: '#ffffff',
                    correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
                });
                setTimeout(function () {
                    var out = '';
                    try {
                        var srcEl = host.querySelector('canvas') || host.querySelector('img');
                        if (srcEl) {
                            // Tambah quiet-zone putih 14px sekeliling QR agar kamera HP selalu mudah membaca
                            var pad = 14;
                            var padCv = document.createElement('canvas');
                            padCv.width = 280 + pad * 2;
                            padCv.height = 280 + pad * 2;
                            var pctx = padCv.getContext('2d');
                            pctx.fillStyle = '#FFFFFF';
                            pctx.fillRect(0, 0, padCv.width, padCv.height);
                            pctx.drawImage(srcEl, pad, pad, 280, 280);
                            out = padCv.toDataURL('image/png');
                        }
                    } catch (e) {}
                    try { host.remove(); } catch (e) {}
                    resolve(out);
                }, 30);
            } catch (e) {
                try { host.remove(); } catch (e2) {}
                resolve('');
            }
        });
    }

    function convertPhotoToJpegDataUrl(rawUrl) {
        return new Promise(function (resolve) {
            var src = String(rawUrl || '').trim();
            if (!src) { resolve(''); return; }
            var settled = false;
            var done = function (val) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(val);
            };
            var timer = setTimeout(function () { done(''); }, 5000);
            var img = new Image();
            if (src.indexOf('data:') !== 0) img.crossOrigin = 'anonymous';
            img.onload = function () {
                try {
                    var cv = document.createElement('canvas');
                    cv.width = 180;
                    cv.height = 240;
                    var ctx = cv.getContext('2d');
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, 180, 240);
                    var iw = img.naturalWidth || 180;
                    var ih = img.naturalHeight || 240;
                    var sc = Math.max(180 / iw, 240 / ih);
                    var sw = 180 / sc;
                    var sh = 240 / sc;
                    ctx.drawImage(img, (iw - sw) * 0.5, Math.max(0, (ih - sh) * 0.2), sw, sh, 0, 0, 180, 240);
                    done(cv.toDataURL('image/jpeg', 0.88));
                } catch (e) {
                    done('');
                }
            };
            img.onerror = function () { done(''); };
            img.src = src;
        });
    }

    function drawLjkPageToPdf(doc, cfg) {
        var layout = cfg.layout;
        var filters = cfg.filters || {};
        var sekolah = cfg.sekolah || {};
        var student = cfg.student || null;
        var isBlank = !student || !student.id;
        var fid = layout.fiducialsMm;

        // 1. Header Kop Pondok
        doc.setTextColor(18, 53, 44);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11.5);
        doc.text(trimPdfText(sekolah.raportNamaPondok || sekolah.namaMadrasah || 'MADRASAH / SEKOLAH', 54), 105, 14, { align: 'center' });

        var katFull = String(filters.kategoriUjian || 'PAS').toUpperCase() === 'PTS' ? 'UJIAN TENGAH SEMESTER (PTS)' : 'UJIAN AKHIR SEMESTER (PAS)';
        var semLbl = String(filters.semester) === '1' ? 'Ganjil' : 'Genap';
        doc.setFontSize(8.2);
        doc.setTextColor(154, 52, 18);
        doc.text('LEMBAR JAWABAN KOMPUTER (LJK) | ' + katFull + ' | SMT ' + semLbl.toUpperCase() + ' ' + (filters.tahunPelajaran || ''), 105, 19, { align: 'center' });

        doc.setDrawColor(18, 53, 44);
        doc.setLineWidth(0.55);
        doc.line(12, 21.8, 198, 21.8);

        // 2. Kotak Identitas 4 Kolom: Pasfoto 3x4 | Biodata | Kelas & Paraf | QR Identitas
        doc.setDrawColor(184, 177, 160);
        doc.setFillColor(255, 255, 255);
        doc.setLineWidth(0.35);
        if (typeof doc.roundedRect === 'function') doc.roundedRect(12, 23.0, 186, 31.5, 2, 2, 'FD');
        else doc.rect(12, 23.0, 186, 31.5, 'FD');

        // 2a. Pasfoto 3x4 (18x24 mm)
        var photoX = 14.2, photoY = 26.8, photoW = 18.0, photoH = 24.0;
        doc.setDrawColor(148, 163, 184);
        doc.setFillColor(246, 245, 240);
        doc.rect(photoX, photoY, photoW, photoH, 'FD');
        if (cfg.photoJpeg && !isBlank) {
            try {
                doc.addImage(cfg.photoJpeg, 'JPEG', photoX + 0.45, photoY + 0.45, photoW - 0.9, photoH - 0.9);
            } catch (e) {}
        } else {
            doc.setTextColor(100, 116, 139);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.8);
            doc.text('PASFOTO', photoX + photoW / 2, photoY + 11.2, { align: 'center' });
            doc.text('3 x 4', photoX + photoW / 2, photoY + 14.8, { align: 'center' });
        }

        // 2b. Biodata
        var infoX = 34.8, valX = 57.5;
        var stName = isBlank ? '..........................................' : trimPdfText(student.nama_siswa || '-', 30);
        var stNis = isBlank ? '............................' : trimPdfText(student.nis || student.nisn || student.id || '-', 24);
        var stKelas = isBlank ? (filters.kelas || '........') : trimPdfText(student.kelas || filters.kelas || '-', 14);
        var mapelLbl = trimPdfText((filters.mapel || '-') + ' (' + (filters.kategoriUjian || 'PAS') + ')', 30);
        var dateLbl = new Date().toLocaleDateString('id-ID');

        var rowsMeta = [
            ['Nama Siswa', stName, 29.8, true],
            ['NIS / ID', stNis, 36.2, true],
            ['Mata Pelajaran', mapelLbl, 42.6, true],
            ['Tanggal Cetak', dateLbl, 49.0, false]
        ];
        rowsMeta.forEach(function (rm) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.8);
            doc.setTextColor(74, 85, 80);
            doc.text(rm[0], infoX, rm[2]);
            doc.text(':', valX - 2.0, rm[2]);
            doc.setFont('helvetica', rm[3] ? 'bold' : 'normal');
            doc.setFontSize(rm[2] === 29.8 ? 8.8 : 7.8);
            doc.setTextColor(28, 36, 32);
            doc.text(rm[1], valX, rm[2]);
        });

        // 2c. Kelas & Paraf
        doc.setDrawColor(214, 209, 196);
        doc.setLineWidth(0.3);
        doc.line(119.5, 25.0, 119.5, 52.5);

        doc.setFillColor(246, 245, 240);
        doc.setDrawColor(184, 177, 160);
        doc.rect(121.8, 25.2, 39.5, 10.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.8);
        doc.setTextColor(74, 85, 80);
        doc.text('KELAS', 141.55, 28.5, { align: 'center' });
        doc.setFontSize(9.5);
        doc.setTextColor(18, 53, 44);
        doc.text(stKelas, 141.55, 33.8, { align: 'center' });

        doc.setFillColor(255, 255, 255);
        doc.rect(121.8, 37.3, 39.5, 15.0, 'FD');
        doc.setFontSize(5.8);
        doc.setTextColor(74, 85, 80);
        doc.text('PARAF SISWA', 141.55, 40.5, { align: 'center' });
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.25);
        doc.line(125.5, 50.0, 157.5, 50.0);

        // 2d. QR Code Identitas (26.5x26.5 mm dengan jarak napas rapi di atas label)
        if (cfg.qrPng) {
            try { doc.addImage(cfg.qrPng, 'PNG', 166.25, 24.2, 26.5, 26.5); } catch (e) {}
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.2);
        doc.setTextColor(74, 85, 80);
        doc.text(isBlank ? 'LJK CADANGAN' : 'QR IDENTITAS', 179.5, 53.5, { align: 'center' });

        // 3. Strip Petunjuk (adaptif sesuai mode PG / Gabungan / Essay Saja)
        doc.setFillColor(239, 236, 227);
        doc.setDrawColor(214, 209, 196);
        doc.rect(12, 56.2, 186, 3.8, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.1);
        doc.setTextColor(28, 36, 32);
        var guideText = 'PETUNJUK: Hitamkan bulatan penuh dengan pensil 2B atau pulpen hitam. Jangan coret 4 kotak hitam di sudut lembar.';
        if (layout.examMode === 'mixed') {
            guideText = 'PETUNJUK: Hitamkan bulatan penuh pada Bagian I (PG), lalu tulis uraian rapi pada Bagian II (Essay). Jangan coret 4 kotak sudut.';
        } else if (layout.examMode === 'essay_only') {
            guideText = 'PETUNJUK: Tulis jawaban uraian dengan rapi sesuai nomor soal di kolom bawah. Jangan coret QR identitas dan 4 kotak sudut.';
        }
        doc.text(guideText, 105, 58.7, { align: 'center' });

        // 4. 4 Kotak Penanda Sudut Hitam (V2 Outer Fiducials)
        doc.setFillColor(0, 0, 0);
        doc.rect(fid.tl.x, fid.tl.y, fid.size, fid.size, 'F');
        doc.rect(fid.tr.x, fid.tr.y, fid.size, fid.size, 'F');
        doc.rect(fid.bl.x, fid.bl.y, fid.size, fid.size, 'F');
        doc.rect(fid.br.x, fid.br.y, fid.size, fid.size, 'F');

        // 5. Grid Bulatan OMR (tampil saat mode pg_only atau mixed)
        if (layout.slots && layout.slots.length > 0) {
            if (layout.examMode === 'mixed') {
                doc.setFillColor(18, 53, 44);
                doc.rect(layout.innerOmrMm.left, 62.6, layout.innerOmrMm.width, 4.4, 'F');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(6.8);
                doc.setTextColor(255, 255, 255);
                doc.text('I. PILIHAN GANDA (' + layout.slots.length + ' SOAL | OPSI ' + layout.bubbleLabels[0] + '-' + layout.bubbleLabels[layout.bubbleLabels.length - 1] + ')', layout.innerOmrMm.left + 2.5, 65.6);
            }

            var seenCols = {};
            var colHeaderTopY = layout.pgTopY - 4.8;
            layout.slots.forEach(function (slot) {
                if (!seenCols[slot.colIdx]) {
                    seenCols[slot.colIdx] = true;
                    doc.setFillColor(230, 240, 236);
                    doc.rect(slot.colX, colHeaderTopY, slot.colWidthMm, 4.3, 'F');
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(6.3);
                    doc.setTextColor(18, 53, 44);
                    doc.text('NO', slot.colX + 1.8, colHeaderTopY + 3.0);
                    doc.text('PILIHAN (' + layout.bubbleLabels[0] + '-' + layout.bubbleLabels[layout.bubbleLabels.length - 1] + ')', slot.colX + slot.colWidthMm * 0.58, colHeaderTopY + 3.0, { align: 'center' });
                }

                if (slot.rowIdx % 2 === 1) {
                    doc.setFillColor(249, 249, 246);
                    doc.rect(slot.colX, slot.rowTopY, slot.colWidthMm, slot.rowHeightMm, 'F');
                }

                doc.setFont('helvetica', 'bold');
                doc.setFontSize(layout.cols === 4 ? 6.2 : 7.4);
                doc.setTextColor(28, 36, 32);
                doc.text(String(slot.number), slot.colX + 2.0, slot.rowCenterY + 0.9);

                doc.setDrawColor(74, 85, 80);
                doc.setLineWidth(0.32);
                slot.bubbles.forEach(function (b) {
                    doc.setFillColor(255, 255, 255);
                    doc.circle(b.cxMm, b.cyMm, b.rMm, 'FD');
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(layout.cols === 4 ? 5.4 : 6.2);
                    doc.setTextColor(130, 140, 135);
                    doc.text(b.label, b.cxMm, b.cyMm + (layout.cols === 4 ? 0.68 : 0.8), { align: 'center' });
                });
            });
        }

        // 5b. Kolom Jawaban Essay / Uraian (otomatis tampil saat mixed atau essay_only)
        if (layout.essayZone && layout.essayZone.boxes && layout.essayZone.boxes.length > 0) {
            var ez = layout.essayZone;
            var ezTitle = layout.examMode === 'mixed'
                ? ('II. JAWABAN ESSAY / URAIAN (' + layout.essayCount + ' SOAL)')
                : ('LEMBAR JAWABAN ESSAY / URAIAN (' + layout.essayCount + ' SOAL)');
            var scoreBoxLbl = layout.examMode === 'mixed' ? 'Nilai Essay: ________' : 'Nilai Total: ________';

            doc.setFillColor(18, 53, 44);
            doc.rect(ez.x, ez.startY, ez.w, ez.headerH, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.0);
            doc.setTextColor(255, 255, 255);
            doc.text(ezTitle, ez.x + 2.6, ez.startY + 3.7);
            doc.setFontSize(6.6);
            doc.text(scoreBoxLbl, ez.x + ez.w - 2.6, ez.startY + 3.7, { align: 'right' });

            ez.boxes.forEach(function (box) {
                doc.setFillColor(255, 255, 255);
                doc.setDrawColor(184, 177, 160);
                doc.setLineWidth(0.32);
                doc.rect(box.x, box.y, box.w, box.h, 'FD');

                // Tag nomor soal di kiri atas kotak
                doc.setFillColor(239, 236, 227);
                doc.rect(box.x, box.y, 9.0, 4.6, 'F');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(6.8);
                doc.setTextColor(18, 53, 44);
                doc.text(String(box.number) + '.', box.x + 4.5, box.y + 3.2, { align: 'center' });

                if (box.bobot > 0) {
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(5.5);
                    doc.setTextColor(120, 128, 124);
                    doc.text('Maks ' + box.bobot + ' poin', box.x + box.w - 2.0, box.y + 3.1, { align: 'right' });
                }

                // Garis bantu tulis horizontal rapi di dalam kotak
                doc.setDrawColor(214, 219, 216);
                doc.setLineWidth(0.2);
                box.lineYs.forEach(function (ly, lIdx) {
                    var startX = lIdx === 0 ? (box.x + 10.6) : (box.x + 2.5);
                    doc.line(startX, ly, box.x + box.w - 2.5, ly);
                });
            });
        }

        // 6. Footer Audit (diposisikan di antara 2 kotak fiducial bawah: x=21..189 mm agar bersih)
        doc.setDrawColor(214, 209, 196);
        doc.setLineWidth(0.25);
        doc.line(21, 280.5, 189, 280.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(74, 85, 80);
        var modeFoot = layout.examMode === 'essay_only'
            ? ('Essay ' + layout.essayCount + ' soal')
            : (layout.examMode === 'mixed'
                ? ('PG ' + layout.slots.length + ' (' + layout.optionCount + ' opsi) + Essay ' + layout.essayCount)
                : ('PG ' + layout.slots.length + ' (' + layout.optionCount + ' opsi)'));
        doc.text('Portal Ujian LJK | ' + trimPdfText(filters.mapel || '', 24) + ' | ' + modeFoot + ' | Hash: ' + layout.layoutHash, 21, 284.8);
        doc.text('Lembar ' + (cfg.pageIndex || 1) + '/' + (cfg.totalPages || 1), 189, 284.8, { align: 'right' });
    }

    function drawAnswerKeyPageToPdf(doc, layout, filters) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11.5);
        doc.setTextColor(18, 53, 44);
        doc.text('KUNCI JAWABAN & PEDOMAN PENILAIAN (KHUSUS GURU / ADMIN)', 105, 16, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(74, 85, 80);
        doc.text((filters.mapel || '-') + ' | Kelas ' + (filters.kelas || '-') + ' | ' + (filters.kategoriUjian || 'PAS') + ' | Smt ' + (filters.semester || '-') + ' ' + (filters.tahunPelajaran || ''), 105, 22, { align: 'center' });
        doc.setDrawColor(18, 53, 44);
        doc.setLineWidth(0.45);
        doc.line(12, 25, 198, 25);

        var nextY = 32;
        if (layout.slots && layout.slots.length > 0) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(18, 53, 44);
            doc.text('I. Kunci Pilihan Ganda (' + layout.slots.length + ' soal)', 14, nextY);
            nextY += 6;

            var numCols = layout.slots.length > 75 ? 4 : 3;
            var colStep = numCols === 4 ? 46 : 62;
            var rowsPerCol = Math.min(28, Math.ceil(layout.slots.length / numCols));
            var startY = nextY;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(numCols === 4 ? 7.8 : 8.4);
            doc.setTextColor(28, 36, 32);
            layout.slots.forEach(function (s, idx) {
                var c = Math.floor(idx / rowsPerCol);
                var r = idx % rowsPerCol;
                var x = 14 + c * colStep;
                var y = startY + r * 5.0;
                if (x < 195 && y < 276) {
                    doc.text(s.number + '. ' + (s.kunci || '-') + (s.bobot > 0 ? ' (' + s.bobot + 'p)' : ''), x, y);
                }
            });
            nextY = Math.min(268, startY + rowsPerCol * 5.0 + 8);
        }

        if (layout.essayItems && layout.essayItems.length > 0) {
            if (nextY > 250 && typeof doc.addPage === 'function') {
                doc.addPage();
                nextY = 18;
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(18, 53, 44);
            doc.text((layout.slots.length > 0 ? 'II. ' : '') + 'Pedoman Jawaban Essay / Uraian (' + layout.essayItems.length + ' soal)', 14, nextY);
            nextY += 6;

            layout.essayItems.forEach(function (eq) {
                if (nextY > 270) {
                    if (typeof doc.addPage === 'function') {
                        doc.addPage();
                        nextY = 18;
                    } else {
                        return;
                    }
                }
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8.0);
                doc.setTextColor(28, 36, 32);
                var head = eq.number + '. ' + (eq.bobot > 0 ? '[Bobot ' + eq.bobot + ' poin] ' : '') + trimPdfText(eq.pertanyaanRingkas || 'Soal Essay No. ' + eq.number, 78);
                doc.text(head, 14, nextY);
                nextY += 4.6;
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7.6);
                doc.setTextColor(74, 85, 80);
                doc.text('Pedoman: ' + trimPdfText(eq.kunci || '(Dinilai manual oleh guru pengampu)', 92), 18, nextY);
                nextY += 6.2;
            });
        }
    }

    function loadHtmlImage(src) {
        return new Promise(function (resolve) {
            if (!src) { resolve(null); return; }
            var im = new Image();
            im.onload = function () { resolve(im); };
            im.onerror = function () { resolve(null); };
            im.src = src;
        });
    }

    // Adapter Canvas 1:1 untuk pratinjau visual A4 (identik koordinat mm dengan jsPDF)
    function createCanvasPdfAdapter(canvas, pxPerMm, imgMap) {
        var s = pxPerMm;
        canvas.width = Math.round(PAGE_W_MM * s);
        canvas.height = Math.round(PAGE_H_MM * s);
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        var st = {
            textColor: 'rgb(0,0,0)',
            drawColor: 'rgb(0,0,0)',
            fillColor: 'rgb(255,255,255)',
            fontStyle: 'normal',
            fontSizePt: 10,
            lineWidthMm: 0.3
        };

        function rgbStr(r, g, b) {
            if (g === undefined) return 'rgb(' + r + ',' + r + ',' + r + ')';
            return 'rgb(' + r + ',' + g + ',' + b + ')';
        }

        function applyFont() {
            var px = (st.fontSizePt * 0.352778) * s;
            var weight = st.fontStyle === 'bold' ? '700' : '400';
            ctx.font = weight + ' ' + px.toFixed(2) + 'px "Plus Jakarta Sans", Helvetica, Arial, sans-serif';
        }

        return {
            setTextColor: function (r, g, b) { st.textColor = rgbStr(r, g, b); },
            setDrawColor: function (r, g, b) { st.drawColor = rgbStr(r, g, b); },
            setFillColor: function (r, g, b) { st.fillColor = rgbStr(r, g, b); },
            setFont: function (family, style) { st.fontStyle = style === 'bold' ? 'bold' : 'normal'; },
            setFontSize: function (pt) { st.fontSizePt = Number(pt) || 10; },
            setLineWidth: function (mm) { st.lineWidthMm = Number(mm) || 0.25; },
            line: function (x1, y1, x2, y2) {
                ctx.save();
                ctx.strokeStyle = st.drawColor;
                ctx.lineWidth = Math.max(0.75, st.lineWidthMm * s);
                ctx.beginPath();
                ctx.moveTo(x1 * s, y1 * s);
                ctx.lineTo(x2 * s, y2 * s);
                ctx.stroke();
                ctx.restore();
            },
            rect: function (x, y, w, h, mode) {
                ctx.save();
                var m = mode || 'S';
                if (m.indexOf('F') !== -1) {
                    ctx.fillStyle = st.fillColor;
                    ctx.fillRect(x * s, y * s, w * s, h * s);
                }
                if (m.indexOf('S') !== -1 || m.indexOf('D') !== -1) {
                    ctx.strokeStyle = st.drawColor;
                    ctx.lineWidth = Math.max(0.75, st.lineWidthMm * s);
                    ctx.strokeRect(x * s, y * s, w * s, h * s);
                }
                ctx.restore();
            },
            roundedRect: function (x, y, w, h, rx, ry, mode) {
                var rPx = (rx || 2) * s;
                var x0 = x * s, y0 = y * s, w0 = w * s, h0 = h * s;
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(x0 + rPx, y0);
                ctx.lineTo(x0 + w0 - rPx, y0);
                ctx.quadraticCurveTo(x0 + w0, y0, x0 + w0, y0 + rPx);
                ctx.lineTo(x0 + w0, y0 + h0 - rPx);
                ctx.quadraticCurveTo(x0 + w0, y0 + h0, x0 + w0 - rPx, y0 + h0);
                ctx.lineTo(x0 + rPx, y0 + h0);
                ctx.quadraticCurveTo(x0, y0 + h0, x0, y0 + h0 - rPx);
                ctx.lineTo(x0, y0 + rPx);
                ctx.quadraticCurveTo(x0, y0, x0 + rPx, y0);
                ctx.closePath();
                var m = mode || 'S';
                if (m.indexOf('F') !== -1) {
                    ctx.fillStyle = st.fillColor;
                    ctx.fill();
                }
                if (m.indexOf('S') !== -1 || m.indexOf('D') !== -1) {
                    ctx.strokeStyle = st.drawColor;
                    ctx.lineWidth = Math.max(0.75, st.lineWidthMm * s);
                    ctx.stroke();
                }
                ctx.restore();
            },
            circle: function (cx, cy, r, mode) {
                ctx.save();
                ctx.beginPath();
                ctx.arc(cx * s, cy * s, r * s, 0, Math.PI * 2);
                var m = mode || 'S';
                if (m.indexOf('F') !== -1) {
                    ctx.fillStyle = st.fillColor;
                    ctx.fill();
                }
                if (m.indexOf('S') !== -1 || m.indexOf('D') !== -1) {
                    ctx.strokeStyle = st.drawColor;
                    ctx.lineWidth = Math.max(0.75, st.lineWidthMm * s);
                    ctx.stroke();
                }
                ctx.restore();
            },
            text: function (txt, x, y, opts) {
                ctx.save();
                applyFont();
                ctx.fillStyle = st.textColor;
                ctx.textBaseline = 'alphabetic';
                var align = (opts && opts.align) || 'left';
                ctx.textAlign = align === 'center' ? 'center' : (align === 'right' ? 'right' : 'left');
                ctx.fillText(String(txt === undefined || txt === null ? '' : txt), x * s, y * s);
                ctx.restore();
            },
            addImage: function (src, fmt, x, y, w, h) {
                var im = imgMap && imgMap[src];
                if (im) {
                    ctx.drawImage(im, x * s, y * s, w * s, h * s);
                }
            },
            addPage: function () {}
        };
    }

    async function renderLjkPreview(targetKey) {
        if (!state.bundle || !state.layout || state.layout.examMode === 'empty') return;
        var imgEl = document.getElementById('ljkPreviewImg');
        var statusEl = document.getElementById('ljkPreviewStatus');
        var selectEl = document.getElementById('ljkPreviewSelect');
        if (!imgEl) return;

        var key = targetKey || (selectEl && selectEl.value) || state.previewTarget || '';
        if (!key) {
            var students = state.bundle.students || [];
            key = students.length > 0 ? ('student:' + students[0].id) : 'blank';
        }
        state.previewTarget = key;
        if (selectEl && selectEl.value !== key) selectEl.value = key;

        var token = ++state.previewRenderToken;
        if (statusEl) statusEl.textContent = 'Menyiapkan pratinjau A4...';

        try {
            var cv = document.createElement('canvas');
            if (key === 'key') {
                var keyAdapter = createCanvasPdfAdapter(cv, 4.0, {});
                drawAnswerKeyPageToPdf(keyAdapter, state.layout, state.bundle.filters);
            } else {
                var st = null;
                var pageIndex = 1;
                var totalPages = Math.max(1, (state.bundle.students || []).length);
                if (key.indexOf('student:') === 0) {
                    var sid = key.slice('student:'.length);
                    var list = state.bundle.students || [];
                    for (var i = 0; i < list.length; i++) {
                        if (String(list[i].id) === String(sid)) {
                            st = list[i];
                            pageIndex = i + 1;
                            break;
                        }
                    }
                }
                var qrText = encodeQrPayload(state.layout.examCode, st ? st.id : 'BLANK', state.layout.layoutHash);
                var qrPng = await generateQrPngDataUrl(qrText);
                var photoJpeg = st && st.foto ? await convertPhotoToJpegDataUrl(st.foto) : '';
                if (token !== state.previewRenderToken) return;

                var imgMap = {};
                if (qrPng) imgMap[qrPng] = await loadHtmlImage(qrPng);
                if (photoJpeg) imgMap[photoJpeg] = await loadHtmlImage(photoJpeg);
                if (token !== state.previewRenderToken) return;

                var adapter = createCanvasPdfAdapter(cv, 4.0, imgMap);
                drawLjkPageToPdf(adapter, {
                    layout: state.layout,
                    filters: state.bundle.filters,
                    sekolah: state.bundle.sekolah,
                    student: st,
                    qrPng: qrPng,
                    photoJpeg: photoJpeg,
                    pageIndex: pageIndex,
                    totalPages: totalPages
                });
            }

            if (token !== state.previewRenderToken) return;
            var dataUrl = cv.toDataURL('image/png');
            state.lastPreviewDataUrl = dataUrl;
            imgEl.src = dataUrl;
            imgEl.classList.remove('d-none');
            if (statusEl) {
                var lbl = selectEl && selectEl.selectedOptions && selectEl.selectedOptions[0]
                    ? selectEl.selectedOptions[0].textContent
                    : 'Lembar LJK A4';
                statusEl.textContent = 'Pratinjau 1:1 siap: ' + lbl;
            }
        } catch (err) {
            if (statusEl) statusEl.textContent = 'Gagal merender pratinjau: ' + (err.message || String(err));
        }
    }

    function stepLjkPreview(delta) {
        var sel = document.getElementById('ljkPreviewSelect');
        if (!sel || sel.options.length === 0) return;
        var nextIdx = (sel.selectedIndex + delta + sel.options.length) % sel.options.length;
        sel.selectedIndex = nextIdx;
        renderLjkPreview(sel.value);
    }

    function openZoomPreview() {
        if (!state.lastPreviewDataUrl) return;
        if (window.Swal) {
            window.Swal.fire({
                title: 'Pratinjau LJK A4 (1:1)',
                html: '<div class="bu-ljk-zoom-stage"><img src="' + state.lastPreviewDataUrl + '" alt="Pratinjau penuh LJK A4"></div>',
                width: 'min(94vw, 760px)',
                showCloseButton: true,
                confirmButtonText: 'Tutup'
            });
        }
    }

    async function generateLjkPdfPackage(selectedStudentIds, includeBlank, includeKey, openInTab) {
        if (!isAdminUser()) {
            if (window.Swal) window.Swal.fire('Akses Dibatasi', 'Hanya Admin yang dapat mencetak lembar LJK.', 'warning');
            return;
        }
        if (!state.bundle || !state.layout || state.layout.examMode === 'empty') {
            if (window.Swal) window.Swal.fire('Perhatian', 'Muat paket soal (PG atau Essay) terlebih dahulu sebelum mencetak LJK.', 'warning');
            return;
        }
        var jsPdfCtor = window.jspdf && window.jspdf.jsPDF;
        if (typeof jsPdfCtor !== 'function') {
            if (window.Swal) window.Swal.fire('Library Belum Siap', 'Library jsPDF belum termuat. Muat ulang halaman lalu coba lagi.', 'warning');
            return;
        }

        var targets = [];
        var allStudents = state.bundle.students || [];
        (selectedStudentIds || []).forEach(function (sid) {
            var found = allStudents.find(function (s) { return String(s.id) === String(sid); });
            if (found) targets.push(found);
        });
        if (includeBlank || targets.length === 0) {
            targets.push(null); // 1 LJK cadangan kosong
        }

        if (typeof window.startLoadingWithProgress === 'function') {
            window.startLoadingWithProgress('Menyusun PDF LJK (' + targets.length + ' lembar)...');
        }

        try {
            var doc = new jsPdfCtor({ orientation: 'portrait', unit: 'mm', format: 'a4' });
            for (var i = 0; i < targets.length; i++) {
                if (i > 0) doc.addPage();
                var st = targets[i];
                if (typeof window.updateProgress === 'function') {
                    window.updateProgress(Math.round(((i + 1) / targets.length) * 90), 'Menyiapkan LJK ke-' + (i + 1) + ' dari ' + targets.length + '...');
                }
                var qrText = encodeQrPayload(state.layout.examCode, st ? st.id : 'BLANK', state.layout.layoutHash);
                var qrPng = await generateQrPngDataUrl(qrText);
                var photoJpeg = st && st.foto ? await convertPhotoToJpegDataUrl(st.foto) : '';
                drawLjkPageToPdf(doc, {
                    layout: state.layout,
                    filters: state.bundle.filters,
                    sekolah: state.bundle.sekolah,
                    student: st,
                    qrPng: qrPng,
                    photoJpeg: photoJpeg,
                    pageIndex: i + 1,
                    totalPages: targets.length
                });
            }

            if (includeKey) {
                doc.addPage();
                drawAnswerKeyPageToPdf(doc, state.layout, state.bundle.filters);
            }

            if (typeof window.updateProgress === 'function') window.updateProgress(100, openInTab ? 'Membuka pratinjau PDF...' : 'Mengunduh file PDF LJK...');
            var f = state.bundle.filters;
            var fileName = ('LJK_' + (f.mapel || 'Mapel') + '_' + (f.kelas || 'Kelas') + '_' + (f.kategoriUjian || 'PAS') + '.pdf').replace(/[^a-zA-Z0-9._-]+/g, '_');

            if (openInTab) {
                var blob = doc.output('blob');
                var blobUrl = URL.createObjectURL(blob);
                if (typeof window.endLoading === 'function') window.endLoading();
                var popup = window.open(blobUrl, '_blank', 'noopener');
                if (!popup) {
                    // Fallback jika popup diblokir browser ponsel: langsung unduh file PDF
                    doc.save(fileName);
                    if (window.Swal) {
                        window.Swal.fire('Popup Diblokir', 'Browser memblokir tab baru sehingga file <strong>' + esc(fileName) + '</strong> langsung diunduh otomatis.', 'info');
                    }
                }
                setTimeout(function () { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }, 60000);
            } else {
                doc.save(fileName);
                if (typeof window.endLoading === 'function') window.endLoading();
                if (window.Swal) {
                    window.Swal.fire('PDF LJK Siap', 'File <strong>' + esc(fileName) + '</strong> (' + targets.length + ' lembar A4) berhasil diunduh.', 'success');
                }
            }
        } catch (err) {
            if (typeof window.endLoading === 'function') window.endLoading();
            if (window.Swal) window.Swal.fire('Gagal Membuat PDF', (err && err.message) || String(err), 'error');
        }
    }

    // =========================================================================
    // 4. CAMERA LIFECYCLE, LIVE GREEN CORNER LOCK, & SCAN PIPELINE
    // =========================================================================

    function stopCamera() {
        state.cameraToken++;
        if (state.liveLoopTimer) {
            clearTimeout(state.liveLoopTimer);
            state.liveLoopTimer = null;
        }
        if (state.mediaStream) {
            state.mediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
            state.mediaStream = null;
        }
        state.cameraActive = false;
        state.startingCamera = false;
        state.stableLockFrames = 0;

        var vid = document.getElementById('ljkCameraVideo');
        if (vid) vid.srcObject = null;
        var wrap = document.getElementById('ljkCameraWrap');
        if (wrap) wrap.classList.add('d-none');
        var btnStart = document.getElementById('ljkBtnStartCam');
        if (btnStart) btnStart.classList.remove('d-none');
        var btnSnap = document.getElementById('ljkBtnSnapCam');
        if (btnSnap) btnSnap.classList.add('d-none');
        var btnStop = document.getElementById('ljkBtnStopCam');
        if (btnStop) btnStop.classList.add('d-none');
    }

    function captureVisibleVideoFrame(videoEl, customMaxDim) {
        if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return null;
        var vw = videoEl.videoWidth;
        var vh = videoEl.videoHeight;
        // Gunakan rasio asli elemen video di layar agar 100% sinkron dengan object-fit: cover & overlay
        var rectW = videoEl.clientWidth || 0;
        var rectH = videoEl.clientHeight || 0;
        var targetAspect = (rectW > 20 && rectH > 20) ? (rectW / rectH) : (2 / 3);
        var srcW = vw, srcH = vh, srcX = 0, srcY = 0;
        if (vw / vh > targetAspect) {
            srcW = Math.round(vh * targetAspect);
            srcX = Math.round((vw - srcW) * 0.5);
        } else {
            srcH = Math.round(vw / targetAspect);
            srcY = Math.round((vh - srcH) * 0.5);
        }
        var maxDim = customMaxDim || 1600;
        var scale = Math.min(1, maxDim / Math.max(srcW, srcH, 1));
        var cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(srcW * scale));
        cv.height = Math.max(1, Math.round(srcH * scale));
        cv.getContext('2d').drawImage(videoEl, srcX, srcY, srcW, srcH, 0, 0, cv.width, cv.height);
        return cv;
    }

    function drawGuideBrackets(octx, ow, oh) {
        var mX = Math.round(ow * 0.07);
        var mY = Math.round(oh * 0.05);
        var len = Math.round(Math.min(ow, oh) * 0.08);
        octx.save();
        octx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        octx.lineWidth = 2.5;
        var corners = [
            [mX, mY, 1, 1],
            [ow - mX, mY, -1, 1],
            [mX, oh - mY, 1, -1],
            [ow - mX, oh - mY, -1, -1]
        ];
        corners.forEach(function (c) {
            octx.beginPath();
            octx.moveTo(c[0] + c[2] * len, c[1]);
            octx.lineTo(c[0], c[1]);
            octx.lineTo(c[0], c[1] + c[3] * len);
            octx.stroke();
        });
        octx.restore();
    }

    function runLiveOverlayTick() {
        if (!state.cameraActive) return;
        var vid = document.getElementById('ljkCameraVideo');
        var overlay = document.getElementById('ljkLiveOverlay');
        var pill = document.getElementById('ljkLivePill');

        if (vid && overlay && vid.readyState >= 2 && vid.videoWidth > 0 && !state.processingFrame) {
            var ow = overlay.clientWidth || 320;
            var oh = overlay.clientHeight || 480;
            if (overlay.width !== ow || overlay.height !== oh) {
                overlay.width = ow;
                overlay.height = oh;
            }
            var octx = overlay.getContext('2d');
            octx.clearRect(0, 0, ow, oh);
            drawGuideBrackets(octx, ow, oh);

            // Probe ringan 420px untuk deteksi sudut 4fps tanpa lag HP
            var probeCv = captureVisibleVideoFrame(vid, 420);
            if (probeCv) {
                var smData = probeCv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, probeCv.width, probeCv.height);
                var gray = rgbaToGrayscale(smData.data, probeCv.width, probeCv.height);
                var det = detectFiducialMarkers(gray, probeCv.width, probeCv.height);

                if (det.ok && det.quad) {
                    state.stableLockFrames++;
                    var q = det.quad;
                    var sx = ow / probeCv.width;
                    var sy = oh / probeCv.height;
                    octx.strokeStyle = '#10b981';
                    octx.lineWidth = 3;
                    octx.beginPath();
                    octx.moveTo(q.tl.x * sx, q.tl.y * sy);
                    octx.lineTo(q.tr.x * sx, q.tr.y * sy);
                    octx.lineTo(q.br.x * sx, q.br.y * sy);
                    octx.lineTo(q.bl.x * sx, q.bl.y * sy);
                    octx.closePath();
                    octx.stroke();

                    [q.tl, q.tr, q.bl, q.br].forEach(function (pt) {
                        octx.fillStyle = '#10b981';
                        octx.beginPath();
                        octx.arc(pt.x * sx, pt.y * sy, 6, 0, Math.PI * 2);
                        octx.fill();
                    });

                    if (pill) {
                        pill.textContent = state.stableLockFrames >= 2
                            ? '4 sudut terkunci hijau! Mengambil foto resolusi tinggi...'
                            : '4 sudut terdeteksi, tahan sebentar...';
                        pill.classList.add('is-locked');
                    }

                    if (state.autoScanEnabled && state.stableLockFrames >= 2) {
                        state.stableLockFrames = 0;
                        // Ambil frame resolusi tinggi (1600px) langsung dari kamera agar QR & bulatan super tajam!
                        var hiResCv = captureVisibleVideoFrame(vid, 1600);
                        if (hiResCv) {
                            processScannedCanvas(hiResCv);
                            return;
                        }
                    }
                } else {
                    state.stableLockFrames = 0;
                    if (pill) {
                        pill.textContent = 'Sejajarkan 4 kotak sudut hitam LJK di dalam bingkai';
                        pill.classList.remove('is-locked');
                    }
                }
            }
        }

        state.liveLoopTimer = setTimeout(runLiveOverlayTick, 240);
    }

    async function startCamera() {
        if (state.startingCamera || state.cameraActive) return;
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            if (window.Swal) window.Swal.fire('Kamera Tidak Didukung', 'Gunakan tombol "Ambil / Pilih Foto LJK" pada perangkat ini.', 'info');
            return;
        }
        state.startingCamera = true;
        var myCamToken = ++state.cameraToken;
        try {
            var stream;
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: { ideal: 'environment' },
                        width: { ideal: 1920 },
                        height: { ideal: 1440 }
                    },
                    audio: false
                });
            } catch (e) {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
            }
            var vid = document.getElementById('ljkCameraVideo');
            var sec = document.getElementById('sectionLjk');
            var isStillValid = (myCamToken === state.cameraToken) &&
                state.activeTab === 'scan' &&
                !document.hidden &&
                Boolean(vid) &&
                Boolean(sec && sec.style.display !== 'none');
            if (!isStillValid) {
                stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
                return;
            }
            // Aktifkan autofocus kontinu bila didukung perangkat Android/Chrome
            try {
                var track = stream.getVideoTracks()[0];
                if (track && typeof track.applyConstraints === 'function') {
                    var caps = typeof track.getCapabilities === 'function' ? track.getCapabilities() : {};
                    if (caps && Array.isArray(caps.focusMode) && caps.focusMode.indexOf('continuous') !== -1) {
                        track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {});
                    }
                }
            } catch (e) {}

            state.mediaStream = stream;
            state.cameraActive = true;
            state.stableLockFrames = 0;
            vid.srcObject = stream;
            try { await vid.play(); } catch (e) {}
            document.getElementById('ljkCameraWrap').classList.remove('d-none');
            document.getElementById('ljkBtnStartCam').classList.add('d-none');
            document.getElementById('ljkBtnSnapCam').classList.remove('d-none');
            document.getElementById('ljkBtnStopCam').classList.remove('d-none');
            runLiveOverlayTick();
        } catch (err) {
            if (window.Swal) window.Swal.fire('Izin Kamera Ditolak', 'Aktifkan izin kamera pada browser, atau gunakan tombol "Ambil / Pilih Foto LJK".', 'warning');
        } finally {
            state.startingCamera = false;
        }
    }

    function computeScanScores(detectedBySlot, essayScoreInput) {
        var layout = state.layout;
        var slots = layout.slots || [];
        var correctCount = 0;
        var answeredCount = 0;
        var earnedWeight = 0;
        var maxPgWeight = 0;
        var hasExplicitPgWeights = slots.some(function (s) { return Number(s.bobot) > 0; });

        slots.forEach(function (s) {
            var det = detectedBySlot[s.slotKey];
            var sel = det && det.selected ? String(det.selected).toUpperCase() : '';
            if (sel) answeredCount++;
            var w = hasExplicitPgWeights ? (Number(s.bobot) > 0 ? Number(s.bobot) : 0) : 1;
            maxPgWeight += w;
            if (sel && s.kunci && sel === s.kunci) {
                correctCount++;
                earnedWeight += w;
            }
        });

        var isEssayOnly = layout.examMode === 'essay_only';
        var hasEssay = state.bundle && (state.bundle.essayCount > 0 || layout.essayCount > 0);
        var essayMax = (state.bundle && Number(state.bundle.essayMaxPoints) > 0) ? Number(state.bundle.essayMaxPoints) : 0;
        var pgRatio = maxPgWeight > 0 ? (earnedWeight / maxPgWeight) : 0;
        var pgScale100 = Math.round(pgRatio * 100);
        var essayStr = (essayScoreInput !== undefined && essayScoreInput !== null) ? String(essayScoreInput).trim() : '';
        var essayVal = (essayStr !== '' && !isNaN(Number(essayStr))) ? Math.max(0, Number(essayStr)) : null;

        var finalScore = 0;
        if (isEssayOnly) {
            finalScore = essayVal !== null ? Math.min(100, Math.round(essayVal)) : 0;
        } else if (hasEssay && hasExplicitPgWeights && essayMax > 0 && (maxPgWeight + essayMax) >= 95 && (maxPgWeight + essayMax) <= 105) {
            // Mode campuran berbobot total ~100 (misal PG 70 + Essay 30): selalu pakai porsi bobot PG asli + nilai essay
            finalScore = Math.min(100, Math.round(earnedWeight + (essayVal !== null ? essayVal : 0)));
        } else if (hasEssay && essayMax > 0 && essayMax < 100) {
            // Mode campuran PG tanpa bobot + Essay berbobot: porsi PG = (100 - essayMax)
            var pgPortion = pgRatio * (100 - essayMax);
            finalScore = Math.min(100, Math.round(pgPortion + (essayVal !== null ? Math.min(essayMax, essayVal) : 0)));
        } else {
            // Mode PG saja atau Essay tanpa bobot eksplisit: PG skala 100 + bonus opsional
            finalScore = Math.min(100, Math.round(pgScale100 + (essayVal !== null ? essayVal : 0)));
        }

        return {
            isEssayOnly: isEssayOnly,
            correctCount: correctCount,
            answeredCount: answeredCount,
            totalPg: slots.length,
            pgScale100: pgScale100,
            earnedWeight: Math.round(earnedWeight * 100) / 100,
            essayVal: essayVal,
            finalScore: Math.min(100, Math.max(0, finalScore))
        };
    }

    function matchStudentByQrId(students, qrSiswaId) {
        var target = String(qrSiswaId || '').trim().toLowerCase();
        if (!target || target === 'blank' || !Array.isArray(students)) return null;
        var targetNoZero = target.replace(/^0+/, '');
        return students.find(function (s) {
            var keys = [s.id, s.nis, s.nisn].map(function (v) { return String(v || '').trim().toLowerCase(); }).filter(Boolean);
            for (var i = 0; i < keys.length; i++) {
                if (keys[i] === target) return true;
                if (targetNoZero && keys[i].replace(/^0+/, '') === targetNoZero) return true;
            }
            return false;
        }) || null;
    }

    function resolveExamFiltersFromCode(targetExamCode) {
        var code = String(targetExamCode || '').trim().toLowerCase();
        if (!code) return null;

        var activeInst = (typeof window.getSelectedInstansiCode === 'function' ? window.getSelectedInstansiCode() : '') || 'PONPES';
        var instList = [activeInst, 'PONPES', 'MTS'].filter(function (v, idx, arr) {
            return v && arr.indexOf(v) === idx;
        });

        var activePeriod = (typeof window.getActivePeriod === 'function' ? window.getActivePeriod() : null) || {};
        var tpSet = {};
        var tpList = [];
        function addTp(v) {
            var s = String(v || '').trim();
            if (s && !tpSet[s]) { tpSet[s] = true; tpList.push(s); }
        }
        addTp(activePeriod.tahunPelajaran);
        var tpSel = document.getElementById('ljkTahunPelajaran');
        if (tpSel) {
            Array.from(tpSel.options || []).forEach(function (o) { addTp(o.value); });
        }
        var curYear = new Date().getFullYear();
        addTp(curYear + '/' + (curYear + 1));
        addTp((curYear - 1) + '/' + curYear);
        addTp((curYear + 1) + '/' + (curYear + 2));

        var semList = [String(activePeriod.semester || '1'), '1', '2'].filter(function (v, idx, arr) {
            return v && arr.indexOf(v) === idx;
        });
        var katList = [String(activePeriod.kategori || 'PAS').toUpperCase(), 'PAS', 'PTS'].filter(function (v, idx, arr) {
            return v && arr.indexOf(v) === idx;
        });

        var kelasSet = {};
        var kelasList = [];
        function addKelas(k) {
            var s = String(k || '').trim();
            if (s && !kelasSet[s.toLowerCase()]) { kelasSet[s.toLowerCase()] = true; kelasList.push(s); }
        }
        (Array.isArray(window.MASTER_KELAS) ? window.MASTER_KELAS : []).forEach(addKelas);
        var kelasSel = document.getElementById('ljkKelas');
        if (kelasSel) {
            Array.from(kelasSel.options || []).forEach(function (o) { if (o.value) addKelas(o.value); });
        }
        var u = getActiveUser();
        if (u && Array.isArray(u.allowedCombinations)) {
            u.allowedCombinations.forEach(function (c) { if (c && c.kelas) addKelas(c.kelas); });
        }

        var mapelSet = {};
        var mapelList = [];
        function addMapel(m) {
            var s = typeof m === 'string'
                ? m.trim()
                : (m && (m.namaMapel || m.nama) ? String(m.namaMapel || m.nama).trim() : '');
            if (s && !mapelSet[s.toLowerCase()]) { mapelSet[s.toLowerCase()] = true; mapelList.push(s); }
        }
        (Array.isArray(window.MASTER_MAPEL) ? window.MASTER_MAPEL : []).forEach(addMapel);
        if (u && Array.isArray(u.allowedCombinations)) {
            u.allowedCombinations.forEach(function (c) { if (c && c.mapel) addMapel(c.mapel); });
        }

        for (var ii = 0; ii < instList.length; ii++) {
            for (var ti = 0; ti < tpList.length; ti++) {
                for (var si = 0; si < semList.length; si++) {
                    for (var ki = 0; ki < katList.length; ki++) {
                        for (var cli = 0; cli < kelasList.length; cli++) {
                            for (var mi = 0; mi < mapelList.length; mi++) {
                                var cand = {
                                    instansi: instList[ii],
                                    kelas: kelasList[cli],
                                    mapel: mapelList[mi],
                                    semester: semList[si],
                                    tahunPelajaran: tpList[ti],
                                    kategoriUjian: katList[ki]
                                };
                                if (makeExamCode(cand).toLowerCase() === code) {
                                    return cand;
                                }
                            }
                        }
                    }
                }
            }
        }
        return null;
    }

    function checkUserAllowedForFilters(filters) {
        var u = getActiveUser();
        if (!u || isSuperAdminUserLocal()) return true;
        var userInst = String(u.instansi || 'PONPES').trim().toUpperCase();
        var targetInst = String((filters && filters.instansi) || 'PONPES').trim().toUpperCase();
        if (userInst && targetInst && userInst !== targetInst) return false;
        if (isAdminUser()) return true; // Admin Instansi boleh akses semua kelas/mapel di instansinya
        var combos = Array.isArray(u.allowedCombinations) ? u.allowedCombinations : [];
        if (combos.length === 0) return false;
        return combos.some(function (c) {
            return String(c.kelas || '').trim().toLowerCase() === String(filters.kelas || '').trim().toLowerCase() &&
                   String(c.mapel || '').trim().toLowerCase() === String(filters.mapel || '').trim().toLowerCase();
        });
    }

    function syncFilterDropdownsFromBundle(filters) {
        if (!filters) return;
        var kSel = document.getElementById('ljkKelas');
        var mSel = document.getElementById('ljkMapel');
        var katSel = document.getElementById('ljkKategori');
        var semSel = document.getElementById('ljkSemester');
        var tpSel = document.getElementById('ljkTahunPelajaran');

        if (kSel && filters.kelas) {
            if (!Array.from(kSel.options).some(function (o) { return o.value === filters.kelas; })) {
                kSel.innerHTML += '<option value="' + esc(filters.kelas) + '">Kelas ' + esc(filters.kelas) + '</option>';
            }
            kSel.value = filters.kelas;
        }
        if (mSel && filters.mapel) {
            mSel.disabled = false;
            if (!Array.from(mSel.options).some(function (o) { return o.value === filters.mapel; })) {
                mSel.innerHTML += '<option value="' + esc(filters.mapel) + '">' + esc(filters.mapel) + '</option>';
            }
            mSel.value = filters.mapel;
        }
        if (katSel && filters.kategoriUjian) katSel.value = filters.kategoriUjian;
        if (semSel && filters.semester) semSel.value = String(filters.semester);
        if (tpSel && filters.tahunPelajaran) {
            if (!Array.from(tpSel.options).some(function (o) { return o.value === filters.tahunPelajaran; })) {
                tpSel.innerHTML += '<option value="' + esc(filters.tahunPelajaran) + '">' + esc(filters.tahunPelajaran) + '</option>';
            }
            tpSel.value = filters.tahunPelajaran;
        }
        var sumTxt = document.getElementById('ljkFilterSummaryText');
        if (sumTxt && filters.mapel && filters.kelas) {
            sumTxt.textContent = 'Paket Aktif: ' + filters.mapel + ' · Kelas ' + filters.kelas + ' (' + (filters.kategoriUjian || 'PAS') + ')';
        }
    }

    function fetchBundlePromise(filters) {
        return new Promise(function (resolve, reject) {
            if (typeof google === 'undefined' || !google.script || !google.script.run) {
                reject(new Error('Koneksi server belum tersedia.'));
                return;
            }
            if (window.BU_API && typeof window.BU_API.invalidateActions === 'function') {
                window.BU_API.invalidateActions(['getLjkExamBundle']);
            }
            google.script.run
                .withSuccessHandler(function (res) {
                    if (res && res.success) resolve(res);
                    else reject(new Error((res && res.message) || 'Gagal memuat paket LJK.'));
                })
                .withFailureHandler(function (err) {
                    reject(new Error((err && err.message) || 'Gagal menghubungi server.'));
                })
                .getLjkExamBundle(filters);
        });
    }

    function processScannedCanvas(canvas) {
        var myScanToken = ++state.scanToken;
        state.processingFrame = true;
        stopCamera();

        var statusBox = document.getElementById('ljkScanStatusBox');
        if (statusBox) {
            statusBox.className = 'bu-notice-box bu-notice-info';
            statusBox.innerHTML = '<i class="bi bi-hourglass-split" aria-hidden="true"></i><span>Membaca 4 kotak sudut &amp; QR identitas lembar jawaban...</span>';
        }

        setTimeout(async function () {
            try {
                if (myScanToken !== state.scanToken) return;
                // 1. Deteksi 4 kotak sudut terlebih dahulu (bekerja bahkan sebelum paket soal dimuat!)
                var W = canvas.width, H = canvas.height;
                var ctx = canvas.getContext('2d', { willReadFrequently: true });
                var gray = rgbaToGrayscale(ctx.getImageData(0, 0, W, H).data, W, H);
                var det = detectFiducialMarkers(gray, W, H);
                var quad = det.ok ? det.quad : null;

                // 2. Baca QR Identitas Siswa & Paket Soal
                var qrRaw = await decodeQrFromCanvasAsync(canvas, quad);
                if (myScanToken !== state.scanToken) return;
                var qrInfo = qrRaw ? decodeQrPayload(qrRaw) : { ok: false };

                // 3. Auto-Deteksi & Muat Paket Soal otomatis dari QR jika belum dimuat atau beda mapel!
                var needsAutoLoad = (!state.bundle || !state.layout || state.layout.examMode === 'empty') ||
                    (qrInfo.ok && qrInfo.examCode && state.layout && qrInfo.examCode !== state.layout.examCode);

                if (needsAutoLoad && qrInfo.ok && qrInfo.examCode) {
                    var resolvedFilters = resolveExamFiltersFromCode(qrInfo.examCode);
                    if (resolvedFilters) {
                        if (!checkUserAllowedForFilters(resolvedFilters)) {
                            if (statusBox) {
                                statusBox.className = 'bu-notice-box bu-notice-warn';
                                statusBox.innerHTML = '<i class="bi bi-shield-exclamation" aria-hidden="true"></i><span>LJK ini milik <strong>' + esc(resolvedFilters.mapel) + ' · Kelas ' + esc(resolvedFilters.kelas) + '</strong> yang bukan kelas ajar Anda.</span>';
                            }
                            return;
                        }
                        if (statusBox) {
                            statusBox.className = 'bu-notice-box bu-notice-info';
                            statusBox.innerHTML = '<i class="bi bi-cloud-download" aria-hidden="true"></i><span>QR terdeteksi: memuat kunci soal <strong>' + esc(resolvedFilters.mapel) + ' · Kelas ' + esc(resolvedFilters.kelas) + '</strong>...</span>';
                        }
                        try {
                            var autoBundle = await fetchBundlePromise(resolvedFilters);
                            if (myScanToken !== state.scanToken) return;
                            applyBundle(autoBundle, { keepStatus: true });
                        } catch (loadErr) {
                            if (myScanToken !== state.scanToken) return;
                            if (!state.bundle || !state.layout || state.layout.examMode === 'empty') {
                                if (statusBox) {
                                    statusBox.className = 'bu-notice-box bu-notice-warn';
                                    statusBox.innerHTML = '<i class="bi bi-exclamation-triangle" aria-hidden="true"></i><span>Gagal memuat paket soal otomatis: ' + esc(loadErr.message || String(loadErr)) + '</span>';
                                }
                                return;
                            }
                        }
                    }
                }
                if (myScanToken !== state.scanToken) return;

                // Jika paket masih belum terdeteksi (misal QR tidak terbaca dan filter belum dimuat manual)
                if (!state.bundle || !state.layout || state.layout.examMode === 'empty') {
                    if (statusBox) {
                        statusBox.className = 'bu-notice-box bu-notice-warn';
                        statusBox.innerHTML = '<i class="bi bi-qr-code-scan" aria-hidden="true"></i><span>QR paket soal tidak terbaca pada foto ini. Coba <strong>Scan Ulang</strong> lebih dekat ke kertas, atau buka <strong>Pilih Kelas &amp; Mapel Manual</strong> di atas lalu ketuk <strong>Muat Paket LJK</strong>.</span>';
                    }
                    state.processingFrame = false;
                    return;
                }

                var isEssayOnly = state.layout.examMode === 'essay_only';
                var omr = analyzeOmrCanvas(canvas, state.layout);
                if (!omr.ok && !isEssayOnly) {
                    if (statusBox) {
                        statusBox.className = 'bu-notice-box bu-notice-warn';
                        statusBox.innerHTML = '<i class="bi bi-exclamation-triangle" aria-hidden="true"></i><span>' + esc(omr.error) + '</span>';
                    }
                    state.processingFrame = false;
                    return;
                }
                if (!omr.ok && isEssayOnly) {
                    omr = { ok: true, quad: quad, detectedBySlot: {}, bubbleMetrics: {}, ambiguousSlots: [] };
                }

                var matchedStudent = null;
                var qrNotice = '';
                var qrSuccessLabel = '';

                if (qrInfo.ok && !qrInfo.isBlank) {
                    matchedStudent = matchStudentByQrId(state.bundle.students || [], qrInfo.siswaId);
                    if (matchedStudent) {
                        qrSuccessLabel = 'QR cocok: ' + matchedStudent.nama_siswa + ' (' + state.bundle.filters.mapel + ' · Kelas ' + state.bundle.filters.kelas + ')';
                    } else {
                        qrNotice = 'QR terbaca (ID: ' + qrInfo.siswaId + '), tetapi tidak ditemukan pada daftar siswa kelas ' + (state.bundle.filters.kelas || '-') + '. Pastikan Kelas yang dimuat sudah sesuai.';
                    }
                    if (qrInfo.examCode && qrInfo.examCode !== state.layout.examCode) {
                        qrNotice = (qrNotice ? qrNotice + ' ' : '') + 'QR berasal dari mapel/kelas berbeda. Periksa pilihan siswa & mapel sebelum menyimpan.';
                    }
                } else if (qrInfo.ok && qrInfo.isBlank) {
                    qrNotice = 'LJK Cadangan (tanpa identitas siswa) terdeteksi. Pilih nama siswa secara manual di bawah.';
                } else {
                    qrNotice = 'QR identitas tidak terbaca jelas (pastikan area QR pojok kanan atas tajam & tidak silau). Pilih nama siswa secara manual di bawah.';
                }

                var overlayUrl = renderOverlayPreview(canvas, omr, state.layout);
                state.lastScan = {
                    canvas: canvas,
                    omr: omr,
                    overlayUrl: overlayUrl,
                    detectedBySlot: JSON.parse(JSON.stringify(omr.detectedBySlot || {})),
                    studentId: matchedStudent ? matchedStudent.id : '',
                    qrNotice: qrNotice,
                    qrSuccessLabel: qrSuccessLabel,
                    essayInput: '',
                    saved: false
                };

                if (statusBox) statusBox.className = 'd-none';
                renderScanResultCard();
            } catch (err) {
                if (statusBox) {
                    statusBox.className = 'bu-notice-box bu-notice-warn';
                    statusBox.innerHTML = '<i class="bi bi-exclamation-triangle" aria-hidden="true"></i><span>Gagal memproses gambar LJK: ' + esc(err.message || String(err)) + '</span>';
                }
            } finally {
                state.processingFrame = false;
            }
        }, 40);
    }

    function renderScanResultCard() {
        var host = document.getElementById('ljkScanResultHost');
        if (!host || !state.lastScan || !state.bundle || !state.layout) return;

        var scan = state.lastScan;
        var scores = computeScanScores(scan.detectedBySlot, scan.essayInput);
        var isEssayOnly = state.layout.examMode === 'essay_only';
        var students = state.bundle.students || [];
        var selectedStudent = students.find(function (s) { return String(s.id) === String(scan.studentId); }) || null;

        // Cek apakah siswa sudah punya nilai sebelumnya (anti-scan ganda)
        var existingGrade = selectedStudent
            ? (state.bundle.existingGrades || []).find(function (g) {
                return g.namaSiswa.toLowerCase() === selectedStudent.nama_siswa.toLowerCase();
            })
            : null;

        var studentOptions = '<option value="">-- Pilih Nama Siswa --</option>';
        students.forEach(function (s) {
            var sel = String(s.id) === String(scan.studentId) ? ' selected' : '';
            studentOptions += '<option value="' + esc(s.id) + '"' + sel + '>' + esc(s.nama_siswa) + (s.nis ? ' (' + esc(s.nis) + ')' : '') + '</option>';
        });

        var ambList = (scan.omr && scan.omr.ambiguousSlots) || [];
        var ambHtml = '';
        if (!isEssayOnly && ambList.length > 0) {
            ambHtml = '<div class="bu-notice-box bu-notice-warn mb-3"><i class="bi bi-exclamation-circle" aria-hidden="true"></i><span>Ditemukan <strong>' + ambList.length + ' nomor</strong> tipis atau ganda. Ketuk huruf jawaban di bawah untuk koreksi cepat.</span></div>';
        }

        var bubblesReviewHtml = !isEssayOnly ? state.layout.slots.map(function (slot) {
            var det = scan.detectedBySlot[slot.slotKey] || { selected: '', status: 'empty' };
            var isAmb = det.status === 'double' || det.status === 'faint';
            var isRight = Boolean(det.selected && slot.kunci && det.selected === slot.kunci);
            var rowCls = isAmb ? ' is-amb' : (det.selected ? (isRight ? ' is-right' : ' is-wrong') : '');

            var btns = state.layout.bubbleLabels.map(function (lbl) {
                var active = det.selected === lbl ? ' active' : '';
                return '<button type="button" class="bu-ljk-opt-btn' + active + '" onclick="BU_LJK_SCANNER.overrideAnswer(\'' + slot.slotKey + '\', \'' + lbl + '\')">' + lbl + '</button>';
            }).join('');

            return '<div class="bu-ljk-review-row' + rowCls + '">' +
                '<span class="bu-ljk-review-no tabular-nums">No ' + slot.number + '</span>' +
                '<div class="bu-ljk-review-opts">' + btns + '</div>' +
                '<span class="bu-ljk-review-key">Kunci: <strong>' + esc(slot.kunci || '-') + '</strong></span>' +
            '</div>';
        }).join('') : '';

        var essayLabel = isEssayOnly
            ? ('Nilai Ujian Essay (' + state.layout.essayCount + ' soal uraian, rentang 0-100)')
            : (state.layout.essayCount > 0
                ? 'Tambahan Nilai Essay (' + state.layout.essayCount + ' soal essay' + (state.bundle.essayMaxPoints > 0 ? ', maks ' + state.bundle.essayMaxPoints + ' poin' : '') + ')'
                : 'Tambahan Nilai Essay / Bonus (Opsional)');

        var topChip = isEssayOnly
            ? '<span class="bu-soal-chip bu-soal-chip-accent tabular-nums">Mode Essay (' + state.layout.essayCount + ' soal)</span>'
            : '<span class="bu-soal-chip bu-soal-chip-primary tabular-nums">Benar ' + scores.correctCount + '/' + scores.totalPg + '</span>';

        var statLeftLabel = isEssayOnly ? 'Jumlah Essay' : 'Skor PG';
        var statLeftVal = isEssayOnly ? (state.layout.essayCount + ' soal') : String(scores.pgScale100);

        var isSaved = Boolean(scan.saved);
        var saveBannerHtml = isSaved
            ? '<div class="bu-notice-box bu-notice-info mb-3"><i class="bi bi-check-circle-fill" aria-hidden="true"></i><span><strong>Tersimpan!</strong> Nilai ' + scores.finalScore + ' sudah masuk ke Database &amp; Riwayat. Ketuk <strong>Scan LJK Berikutnya</strong> untuk siswa selanjutnya.</span></div>'
            : '<div class="bu-notice-box bu-notice-warn mb-3"><i class="bi bi-pencil-square" aria-hidden="true"></i><span><strong>Belum disimpan:</strong> periksa hasil jawaban siswa di bawah, ketuk huruf bila perlu revisi, lalu tekan <strong>Simpan Nilai</strong> (atau <strong>Scan Ulang</strong> bila foto kurang jelas).</span></div>';

        var actionButtonsHtml = isSaved
            ? '<div class="bu-ljk-result-actions">' +
                '<button type="button" class="btn btn-primary" onclick="BU_LJK_SCANNER.scanNext()">' +
                    '<i class="bi bi-camera" aria-hidden="true"></i>' +
                    '<span>Scan LJK Berikutnya</span>' +
                '</button>' +
                '<button type="button" class="btn btn-outline-secondary" onclick="BU_LJK_SCANNER.switchTab(\'history\')">' +
                    '<i class="bi bi-list-check" aria-hidden="true"></i>' +
                    '<span>Lihat Riwayat</span>' +
                '</button>' +
              '</div>'
            : '<div class="bu-ljk-result-actions">' +
                '<button type="button" class="btn btn-primary" id="ljkBtnSaveScore" onclick="BU_LJK_SCANNER.saveCurrentScan()">' +
                    '<i class="bi bi-check2-circle" aria-hidden="true"></i>' +
                    '<span>Simpan Nilai (' + scores.finalScore + ')</span>' +
                '</button>' +
                '<button type="button" class="btn btn-outline-danger" onclick="BU_LJK_SCANNER.rescanCurrent()">' +
                    '<i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i>' +
                    '<span>Scan Ulang</span>' +
                '</button>' +
              '</div>';

        host.classList.remove('d-none');
        host.innerHTML = '' +
            '<div class="bu-raport-block">' +
                '<div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 mb-3 border-bottom">' +
                    '<h3 class="h6 fw-bold mb-0">Hasil Scan LJK</h3>' +
                    topChip +
                '</div>' +
                saveBannerHtml +
                (scan.qrSuccessLabel && !scan.qrNotice ? '<div class="bu-notice-box bu-notice-info mb-3"><i class="bi bi-qr-code" aria-hidden="true"></i><span><strong>' + esc(scan.qrSuccessLabel) + '</strong></span></div>' : '') +
                (scan.qrNotice ? '<div class="bu-notice-box bu-notice-warn mb-3"><i class="bi bi-qr-code-scan" aria-hidden="true"></i><span>' + esc(scan.qrNotice) + '</span></div>' : '') +
                (existingGrade && existingGrade.nilaiUjian !== '' && !isSaved ? '<div class="bu-notice-box bu-notice-info mb-3"><i class="bi bi-info-circle" aria-hidden="true"></i><span>Siswa ini sudah memiliki Nilai Ujian tersimpan (<strong>' + esc(existingGrade.nilaiUjian) + '</strong>). Menyimpan akan memperbarui Nilai Ujian tanpa mengubah Nilai Praktik.</span></div>' : '') +
                ambHtml +

                '<div class="row g-3 mb-3">' +
                    '<div class="col-12 col-md-5">' +
                        '<div class="bu-ljk-overlay-frame">' +
                            '<img src="' + scan.overlayUrl + '" alt="Pratinjau hasil scan LJK">' +
                        '</div>' +
                    '</div>' +
                    '<div class="col-12 col-md-7">' +
                        '<div class="mb-3">' +
                            '<label for="ljkResultStudentSelect" class="form-label">Nama Siswa <span class="text-danger">*</span></label>' +
                            '<select id="ljkResultStudentSelect" class="form-select" onchange="BU_LJK_SCANNER.setScannedStudent(this.value)">' + studentOptions + '</select>' +
                        '</div>' +

                        '<div class="bu-input-stats mb-3">' +
                            '<div class="bu-input-stat-box">' +
                                '<span class="bu-input-stat-label">' + statLeftLabel + '</span>' +
                                '<span class="bu-input-stat-value text-primary" id="ljkScorePgVal">' + statLeftVal + '</span>' +
                            '</div>' +
                            '<div class="bu-input-stat-box">' +
                                '<span class="bu-input-stat-label">Nilai Akhir Ujian</span>' +
                                '<span class="bu-input-stat-value text-success" id="ljkScoreFinalVal">' + scores.finalScore + '</span>' +
                            '</div>' +
                        '</div>' +

                        '<div class="mb-3">' +
                            '<label for="ljkEssayAddInput" class="form-label small fw-semibold">' + esc(essayLabel) + '</label>' +
                            '<input type="number" id="ljkEssayAddInput" class="form-control" min="0" max="100" step="1" inputmode="numeric" placeholder="' + (isEssayOnly ? 'Masukkan nilai essay (0-100)' : 'Kosongkan jika murni PG') + '" value="' + esc(scan.essayInput) + '" oninput="BU_LJK_SCANNER.updateEssayInput(this.value)">' +
                        '</div>' +

                        actionButtonsHtml +
                    '</div>' +
                '</div>' +

                (!isEssayOnly
                    ? '<details class="bu-ljk-review-details" open>' +
                        '<summary class="fw-semibold small py-2">Rincian &amp; Revisi Manual Jawaban (' + scores.answeredCount + '/' + scores.totalPg + ' terjawab)</summary>' +
                        '<div class="bu-ljk-review-grid mt-2">' + bubblesReviewHtml + '</div>' +
                      '</details>'
                    : '') +
            '</div>';

        host.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function overrideAnswer(slotKey, letter) {
        if (!state.lastScan) return;
        state.lastScan.saved = false;
        var cur = state.lastScan.detectedBySlot[slotKey] || { selected: '', status: 'empty' };
        var nextSel = cur.selected === letter ? '' : letter;
        state.lastScan.detectedBySlot[slotKey] = {
            selected: nextSel,
            status: nextSel ? 'ok' : 'empty',
            filled: nextSel ? [nextSel] : [],
            faint: []
        };
        state.lastScan.omr.detectedBySlot = state.lastScan.detectedBySlot;
        state.lastScan.overlayUrl = renderOverlayPreview(state.lastScan.canvas, state.lastScan.omr, state.layout);
        renderScanResultCard();
    }

    function setScannedStudent(siswaId) {
        if (!state.lastScan) return;
        state.lastScan.saved = false;
        state.lastScan.studentId = siswaId;
        renderScanResultCard();
    }

    function updateEssayInput(val) {
        if (!state.lastScan) return;
        var wasSaved = Boolean(state.lastScan.saved);
        state.lastScan.saved = false;
        state.lastScan.essayInput = val;
        if (wasSaved) {
            renderScanResultCard();
            return;
        }
        var scores = computeScanScores(state.lastScan.detectedBySlot, val);
        var finalEl = document.getElementById('ljkScoreFinalVal');
        if (finalEl) finalEl.textContent = String(scores.finalScore);
        var btn = document.getElementById('ljkBtnSaveScore');
        if (btn) btn.innerHTML = '<i class="bi bi-check2-circle" aria-hidden="true"></i><span>Simpan Nilai (' + scores.finalScore + ')</span>';
    }

    function saveCurrentScan() {
        if (state.saving || !state.lastScan || !state.bundle || !state.layout) return;
        var sid = state.lastScan.studentId;
        var student = (state.bundle.students || []).find(function (s) { return String(s.id) === String(sid); });
        if (!student) {
            if (window.Swal) window.Swal.fire('Pilih Siswa', 'Silakan pilih nama siswa terlebih dahulu sebelum menyimpan nilai.', 'warning');
            return;
        }
        if (state.layout.examMode === 'essay_only' && String(state.lastScan.essayInput || '').trim() === '') {
            if (window.Swal) window.Swal.fire('Isi Nilai Essay', 'Masukkan nilai Essay siswa (0-100) terlebih dahulu sebelum menyimpan.', 'warning');
            return;
        }
        state.saving = true;
        var saveBtn = document.getElementById('ljkBtnSaveScore');
        if (saveBtn) saveBtn.disabled = true;

        var scores = computeScanScores(state.lastScan.detectedBySlot, state.lastScan.essayInput);
        var f = state.bundle.filters;
        var payload = {
            siswaId: student.id,
            namaSiswa: student.nama_siswa,
            mapel: f.mapel,
            kelas: f.kelas,
            semester: f.semester,
            tahunPelajaran: f.tahunPelajaran,
            kategoriUjian: f.kategoriUjian,
            instansi: f.instansi,
            nilaiUjian: scores.finalScore
        };

        if (typeof window.startLoading === 'function') window.startLoading('Menyimpan nilai LJK...');
        google.script.run
            .withSuccessHandler(function (res) {
                state.saving = false;
                if (typeof window.endLoading === 'function') window.endLoading();
                if (!res || !res.success) {
                    if (saveBtn) saveBtn.disabled = false;
                    if (window.Swal) window.Swal.fire('Gagal', (res && res.message) || 'Gagal menyimpan nilai.', 'error');
                    return;
                }
                // Perbarui cache existingGrades lokal segera agar tab Riwayat & seluruh menu langsung sinkron
                var normName = String(student.nama_siswa || '').trim().replace(/\s+/g, ' ').toLowerCase();
                var list = state.bundle.existingGrades || [];
                var idx = list.findIndex(function (g) {
                    return String(g.namaSiswa || '').trim().replace(/\s+/g, ' ').toLowerCase() === normName;
                });
                var rec = {
                    namaSiswa: student.nama_siswa,
                    nilaiUjian: scores.finalScore,
                    nilaiPraktek: res.nilaiPraktekPreserved !== undefined ? res.nilaiPraktekPreserved : '',
                    inputOleh: res.inputOleh || 'LJK Scanner',
                    timestamp: res.timestamp || new Date().toLocaleTimeString('id-ID')
                };
                if (idx !== -1) list[idx] = rec;
                else list.push(rec);
                state.sessionScannedMap[student.id] = rec;

                if (window.BU_API && typeof window.BU_API.invalidateActions === 'function') {
                    window.BU_API.invalidateActions([
                        'getLjkExamBundle', 'getGrades', 'getAllGradesSummary',
                        'getGradesInputStatus', 'getGuruPendingGradesDetail',
                        'getBukuBesarData', 'getRaportPdfBundle', 'getDashboardStats'
                    ]);
                }
                renderHistoryTab();

                if (state.lastScan) {
                    state.lastScan.saved = true;
                    renderScanResultCard();
                }

                if (window.Swal) {
                    window.Swal.fire({
                        toast: true,
                        position: 'top-end',
                        icon: 'success',
                        title: student.nama_siswa + ': Nilai ' + scores.finalScore + ' tersimpan',
                        showConfirmButton: false,
                        timer: 2400
                    });
                }
            })
            .withFailureHandler(function (err) {
                state.saving = false;
                if (saveBtn) saveBtn.disabled = false;
                if (typeof window.endLoading === 'function') window.endLoading();
                if (window.Swal) window.Swal.fire('Error', (err && err.message) || 'Gagal menghubungi server.', 'error');
            })
            .simpanNilaiLjk(payload, getActiveUser());
    }

    function rescanCurrent() {
        state.lastScan = null;
        var host = document.getElementById('ljkScanResultHost');
        if (host) {
            host.innerHTML = '';
            host.classList.add('d-none');
        }
        startCamera();
    }

    function scanNext() {
        rescanCurrent();
    }

    // =========================================================================
    // 5. UI CONTROLLERS (PRINT TAB, SCAN TAB, HISTORY TAB)
    // =========================================================================

    function switchTab(tab) {
        if (tab === 'print' && !isAdminUser()) tab = 'scan';
        state.activeTab = tab;
        if (tab !== 'scan') stopCamera();

        ['print', 'scan', 'history'].forEach(function (t) {
            var panel = document.getElementById('ljkPanel-' + t);
            var btn = document.getElementById('ljkTabBtn-' + t);
            if (panel) panel.classList.toggle('d-none', t !== tab);
            if (btn) {
                btn.classList.toggle('active', t === tab);
                btn.setAttribute('aria-selected', t === tab ? 'true' : 'false');
            }
        });
        var filterDetails = document.getElementById('ljkFilterDetails');
        if (filterDetails) {
            if (tab === 'print') filterDetails.open = true;
            else if (tab === 'scan' && !state.bundle) filterDetails.open = false;
        }
        if (tab === 'history') {
            renderHistoryTab();
            refreshHistoryFromServer(true);
        }
    }

    function renderPrintTab() {
        var host = document.getElementById('ljkPrintBody');
        if (!host) return;
        if (!isAdminUser()) {
            host.innerHTML = '<div class="bu-notice-box bu-notice-info"><i class="bi bi-lock" aria-hidden="true"></i><span>Pencetakan lembar LJK hanya tersedia untuk Admin. Gunakan tab <strong>Scan LJK</strong> untuk memindai lembar jawaban siswa.</span></div>';
            return;
        }
        if (!state.bundle || !state.layout) {
            host.innerHTML = '<div class="bu-raport-empty-state text-center"><i class="bi bi-qr-code fs-2 text-muted d-block mb-2" aria-hidden="true"></i><p class="fw-semibold mb-1">Belum ada paket soal dimuat</p><p class="text-muted small mb-0">Pilih Kelas &amp; Mata Pelajaran di atas lalu ketuk <strong>Muat Paket LJK</strong>.</p></div>';
            return;
        }
        if (state.layout.examMode === 'empty') {
            host.innerHTML = '<div class="bu-notice-box bu-notice-warn"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i><span>Belum ada soal Pilihan Ganda maupun Essay pada Bank Soal untuk mapel, kelas, dan periode ini. Input soal terlebih dahulu di menu Input Soal.</span></div>';
            return;
        }

        var students = state.bundle.students || [];
        var listHtml = students.map(function (s, idx) {
            var id = 'ljkPrintChk_' + idx;
            return '<label class="bu-raport-check-item" for="' + id + '">' +
                '<input type="checkbox" id="' + id + '" class="form-check-input ljk-print-student-chk" value="' + esc(s.id) + '" checked onchange="BU_LJK_SCANNER.updatePrintCount()">' +
                '<span class="bu-raport-check-name">' + esc(s.nama_siswa) + '</span>' +
                (s.nis ? '<span class="bu-raport-check-nis tabular-nums">NIS ' + esc(s.nis) + '</span>' : '') +
            '</label>';
        }).join('');

        var modeBadgeText = state.layout.examMode === 'mixed'
            ? 'Layout Otomatis: Gabungan PG + Kolom Essay'
            : (state.layout.examMode === 'essay_only'
                ? 'Layout Otomatis: Khusus Lembar Essay / Uraian'
                : 'Layout Otomatis: Pilihan Ganda Saja');

        var previewOpts = '';
        students.forEach(function (s, idx) {
            previewOpts += '<option value="student:' + esc(s.id) + '">' + (idx + 1) + '. ' + esc(s.nama_siswa) + '</option>';
        });
        previewOpts += '<option value="blank">LJK Cadangan Kosong</option>';
        previewOpts += '<option value="key">Lembar Kunci &amp; Pedoman</option>';

        host.innerHTML = '' +
            '<div class="bu-raport-meta-bar mb-3">' +
                '<span class="bu-soal-chip bu-soal-chip-kat">' + modeBadgeText + '</span>' +
                (state.layout.totalQuestions > 0 ? '<span class="bu-soal-chip bu-soal-chip-primary tabular-nums">' + state.layout.totalQuestions + ' soal PG (' + state.layout.bubbleLabels[0] + '-' + state.layout.bubbleLabels[state.layout.bubbleLabels.length - 1] + ')</span>' : '') +
                (state.layout.essayCount > 0 ? '<span class="bu-soal-chip bu-soal-chip-accent tabular-nums">' + state.layout.essayCount + ' Essay</span>' : '') +
                '<span class="bu-soal-chip tabular-nums">' + students.length + ' siswa aktif</span>' +
            '</div>' +
            '<div class="row g-3">' +
                '<div class="col-12 col-lg-5">' +
                    '<div class="bu-raport-block h-100">' +
                        '<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">' +
                            '<span class="small fw-semibold">Pilih Siswa Cetak (<span id="ljkPrintSelectedCount" class="tabular-nums">' + students.length + '</span>/' + students.length + ')</span>' +
                            '<div class="form-check form-check-inline m-0">' +
                                '<input class="form-check-input" type="checkbox" id="ljkPrintSelectAll" checked onchange="BU_LJK_SCANNER.togglePrintAll(this.checked)">' +
                                '<label class="form-check-label small fw-semibold" for="ljkPrintSelectAll">Pilih Semua</label>' +
                            '</div>' +
                        '</div>' +
                        '<div class="bu-raport-checklist mb-3">' + (listHtml || '<div class="bu-raport-checklist-empty">Belum ada siswa aktif di kelas ini.</div>') + '</div>' +
                        '<div class="d-flex flex-column gap-2 mb-3">' +
                            '<div class="form-check m-0"><input class="form-check-input" type="checkbox" id="ljkIncludeBlankChk"><label class="form-check-label small" for="ljkIncludeBlankChk">Sertakan 1 LJK cadangan kosong</label></div>' +
                            '<div class="form-check m-0"><input class="form-check-input" type="checkbox" id="ljkIncludeKeyChk" checked><label class="form-check-label small" for="ljkIncludeKeyChk">Sertakan lembar kunci &amp; pedoman nilai</label></div>' +
                        '</div>' +
                        '<div class="d-grid gap-2">' +
                            '<button type="button" class="btn btn-primary" onclick="BU_LJK_SCANNER.triggerPdfExport(false)">' +
                                '<i class="bi bi-file-earmark-pdf" aria-hidden="true"></i>' +
                                '<span>Unduh Paket LJK (PDF A4)</span>' +
                            '</button>' +
                            '<button type="button" class="btn btn-outline-secondary" onclick="BU_LJK_SCANNER.triggerPdfExport(true)">' +
                                '<i class="bi bi-printer" aria-hidden="true"></i>' +
                                '<span>Buka PDF di Tab Baru / Cetak</span>' +
                            '</button>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="col-12 col-lg-7">' +
                    '<div class="bu-raport-block bu-ljk-preview-card">' +
                        '<div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">' +
                            '<div>' +
                                '<div class="fw-bold small">Pratinjau LJK A4 (1:1 Sebelum Cetak)</div>' +
                                '<div id="ljkPreviewStatus" class="text-muted" style="font-size:0.75rem;">Menyiapkan pratinjau...</div>' +
                            '</div>' +
                            '<button type="button" class="btn btn-sm btn-outline-secondary" onclick="BU_LJK_SCANNER.openZoomPreview()">' +
                                '<i class="bi bi-arrows-fullscreen" aria-hidden="true"></i>' +
                                '<span>Perbesar</span>' +
                            '</button>' +
                        '</div>' +
                        '<div class="bu-ljk-preview-nav mb-2">' +
                            '<button type="button" class="btn btn-outline-secondary bu-ljk-prev-btn" aria-label="Halaman sebelumnya" onclick="BU_LJK_SCANNER.stepPreview(-1)">' +
                                '<i class="bi bi-chevron-left" aria-hidden="true"></i>' +
                            '</button>' +
                            '<select id="ljkPreviewSelect" class="form-select form-select-sm" aria-label="Pilih lembar pratinjau LJK" onchange="BU_LJK_SCANNER.renderPreview(this.value)">' + previewOpts + '</select>' +
                            '<button type="button" class="btn btn-outline-secondary bu-ljk-prev-btn" aria-label="Halaman berikutnya" onclick="BU_LJK_SCANNER.stepPreview(1)">' +
                                '<i class="bi bi-chevron-right" aria-hidden="true"></i>' +
                            '</button>' +
                        '</div>' +
                        '<div class="bu-ljk-preview-paper" onclick="BU_LJK_SCANNER.openZoomPreview()" role="button" tabindex="0" aria-label="Ketuk untuk memperbesar pratinjau LJK">' +
                            '<img id="ljkPreviewImg" class="d-none" alt="Pratinjau lembar LJK A4">' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</div>';

        var defaultKey = students.length > 0 ? ('student:' + students[0].id) : 'blank';
        state.previewTarget = defaultKey;
        renderLjkPreview(defaultKey);
    }

    function normStudentName(v) {
        return String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
    }

    function updateHistoryTabBadge(gradedCount, totalCount) {
        var badge = document.getElementById('ljkHistoryCountBadge');
        if (!badge) return;
        if (totalCount > 0) badge.textContent = '(' + gradedCount + '/' + totalCount + ')';
        else badge.textContent = '';
    }

    function renderHistoryTab() {
        var host = document.getElementById('ljkHistoryBody');
        if (!host) return;
        if (!state.bundle) {
            updateHistoryTabBadge(0, 0);
            host.innerHTML = '<div class="bu-raport-empty-state text-center"><p class="text-muted small mb-0">Muat paket Kelas &amp; Mapel terlebih dahulu untuk melihat progres scan.</p></div>';
            return;
        }
        var students = state.bundle.students || [];
        var grades = state.bundle.existingGrades || [];
        var gradedCount = 0;

        var rowsHtml = students.map(function (s, idx) {
            var targetN = normStudentName(s.nama_siswa);
            var g = grades.find(function (x) { return normStudentName(x.namaSiswa) === targetN; });
            var hasScore = Boolean(g && g.nilaiUjian !== '' && g.nilaiUjian !== null && g.nilaiUjian !== undefined);
            if (hasScore) gradedCount++;
            var isLjk = Boolean(g && String(g.inputOleh || '').indexOf('(LJK)') !== -1);
            var hasPraktek = Boolean(g && g.nilaiPraktek !== '' && g.nilaiPraktek !== null && g.nilaiPraktek !== undefined);
            var chip = hasScore
                ? '<span class="bu-soal-chip bu-soal-chip-primary tabular-nums">Ujian ' + esc(g.nilaiUjian) + (isLjk ? ' · LJK' : ' · Manual') + '</span>'
                : '<span class="bu-soal-chip">Belum</span>';

            var subParts = [];
            if (s.nis) subParts.push('NIS ' + esc(s.nis));
            else subParts.push('Kelas ' + esc(s.kelas));
            if (hasPraktek) subParts.push('Praktik ' + esc(g.nilaiPraktek));
            if (g && g.timestamp) subParts.push(esc(g.timestamp));

            return '<div class="bu-raport-preview-row">' +
                '<div class="bu-raport-preview-info">' +
                    '<div class="fw-semibold">' + (idx + 1) + '. ' + esc(s.nama_siswa) + '</div>' +
                    '<div class="text-muted small">' + subParts.join(' · ') + '</div>' +
                '</div>' +
                '<div class="bu-raport-preview-actions">' + chip + '</div>' +
            '</div>';
        }).join('');

        updateHistoryTabBadge(gradedCount, students.length);
        var pct = students.length > 0 ? Math.round((gradedCount / students.length) * 100) : 0;
        host.innerHTML = '' +
            '<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">' +
                '<div class="small fw-semibold">Progres Penilaian ' + esc(state.bundle.filters.mapel) + ' (' + esc(state.bundle.filters.kelas) + ')</div>' +
                '<button type="button" class="btn btn-sm btn-outline-secondary" onclick="BU_LJK_SCANNER.refreshHistory(false)">' +
                    '<i class="bi bi-arrow-clockwise" aria-hidden="true"></i>' +
                    '<span>Segarkan</span>' +
                '</button>' +
            '</div>' +
            '<div class="mb-3">' +
                '<div class="d-flex justify-content-between align-items-center small text-muted mb-1">' +
                    '<span>Tersinkron otomatis dengan Input Nilai &amp; E-Raport</span>' +
                    '<span class="fw-semibold text-dark tabular-nums">' + gradedCount + ' / ' + students.length + ' siswa (' + pct + '%)</span>' +
                '</div>' +
                '<div class="progress" style="height: 8px;"><div class="progress-bar bg-success" style="width:' + pct + '%;"></div></div>' +
            '</div>' +
            '<div class="bu-raport-preview-list">' + (rowsHtml || '<div class="bu-raport-checklist-empty">Belum ada siswa aktif.</div>') + '</div>';
    }

    function refreshHistoryFromServer(silent) {
        if (!state.bundle || !state.bundle.filters || typeof google === 'undefined') return;
        if (window.BU_API && typeof window.BU_API.invalidateActions === 'function') {
            window.BU_API.invalidateActions(['getLjkExamBundle']);
        }
        var f = state.bundle.filters;
        if (!silent && typeof window.startLoading === 'function') window.startLoading('Menyinkronkan riwayat nilai...');
        google.script.run
            .withSuccessHandler(function (res) {
                if (!silent && typeof window.endLoading === 'function') window.endLoading();
                if (res && res.success && state.bundle && state.bundle.filters.mapel === f.mapel && state.bundle.filters.kelas === f.kelas) {
                    state.bundle.existingGrades = Array.isArray(res.existingGrades) ? res.existingGrades : [];
                    if (Array.isArray(res.students) && res.students.length > 0) {
                        state.bundle.students = res.students.map(function (s, idx) {
                            return Object.assign({}, s, {
                                id: String(s.id || s.nis || s.nisn || ('SISWA-ROW-' + (idx + 1))).trim()
                            });
                        });
                    }
                    renderHistoryTab();
                }
            })
            .withFailureHandler(function () {
                if (!silent && typeof window.endLoading === 'function') window.endLoading();
            })
            .getLjkExamBundle(f);
    }

    function applyBundle(bundle, opts) {
        var keepStatus = Boolean(opts && opts.keepStatus);
        if (!keepStatus) stopCamera();
        // Pastikan setiap siswa selalu punya ID non-kosong agar QR & dropdown selalu valid
        if (bundle && Array.isArray(bundle.students)) {
            bundle.students = bundle.students.map(function (s, idx) {
                return Object.assign({}, s, {
                    id: String(s.id || s.nis || s.nisn || ('SISWA-ROW-' + (idx + 1))).trim()
                });
            });
        }
        state.bundle = bundle;
        state.layout = buildLjkLayout(bundle);
        if (!keepStatus) {
            state.lastScan = null;
            var resHost = document.getElementById('ljkScanResultHost');
            if (resHost) { resHost.innerHTML = ''; resHost.classList.add('d-none'); }
        }
        syncFilterDropdownsFromBundle(bundle && bundle.filters);

        var summaryBar = document.getElementById('ljkBundleSummary');
        if (summaryBar) {
            summaryBar.classList.remove('d-none');
            var pgChip = state.layout.totalQuestions > 0
                ? '<span class="bu-soal-chip bu-soal-chip-primary tabular-nums">' + state.layout.totalQuestions + ' PG (' + state.layout.bubbleLabels[0] + '-' + state.layout.bubbleLabels[state.layout.bubbleLabels.length - 1] + ')</span>'
                : '';
            var essayChip = state.layout.essayCount > 0
                ? '<span class="bu-soal-chip bu-soal-chip-accent tabular-nums">' + state.layout.essayCount + ' Essay</span>'
                : '';
            summaryBar.innerHTML = '' +
                '<span class="bu-soal-chip bu-soal-chip-kat">' + esc(bundle.filters.kategoriUjian) + '</span>' +
                pgChip +
                essayChip +
                '<span class="bu-soal-chip tabular-nums">' + (bundle.students ? bundle.students.length : 0) + ' siswa</span>';
        }

        var statusBox = document.getElementById('ljkScanStatusBox');
        if (statusBox && !keepStatus) {
            statusBox.className = 'bu-notice-box bu-notice-info';
            var modeDesc = state.layout.examMode === 'essay_only'
                ? (state.layout.essayCount + ' soal Essay')
                : (state.layout.examMode === 'mixed'
                    ? (state.layout.totalQuestions + ' PG + ' + state.layout.essayCount + ' Essay')
                    : (state.layout.totalQuestions + ' soal PG'));
            statusBox.innerHTML = '<i class="bi bi-check-circle" aria-hidden="true"></i><span>Kamera tersinkron ke <strong>' + esc(bundle.filters.mapel) + ' · Kelas ' + esc(bundle.filters.kelas) + '</strong> (' + modeDesc + '). Ketuk <strong>Buka Kamera Auto-Scan</strong> untuk mulai memindai.</span>';
        }

        renderPrintTab();
        renderHistoryTab();
    }

    function notifyFilterChanged() {
        stopCamera();
        state.lastScan = null;
        var resHost = document.getElementById('ljkScanResultHost');
        if (resHost) { resHost.innerHTML = ''; resHost.classList.add('d-none'); }
        var statusBox = document.getElementById('ljkScanStatusBox');
        if (statusBox) {
            statusBox.className = 'bu-notice-box bu-notice-warn';
            statusBox.innerHTML = '<i class="bi bi-arrow-repeat" aria-hidden="true"></i><span>Filter Kelas/Mapel berubah. Ketuk <strong>Muat Paket LJK</strong> agar kamera &amp; riwayat tersinkron dengan mapel yang baru dipilih.</span>';
        }
    }

    function loadExamBundle() {
        var kelas = document.getElementById('ljkKelas')?.value || '';
        var mapel = document.getElementById('ljkMapel')?.value || '';
        var semester = document.getElementById('ljkSemester')?.value || '';
        var tp = document.getElementById('ljkTahunPelajaran')?.value || '';
        var kat = (document.getElementById('ljkKategori')?.value || 'PAS').toUpperCase();

        if (!kelas || !mapel || !semester || !tp) {
            if (window.Swal) window.Swal.fire('Perhatian', 'Pilih Kelas, Mata Pelajaran, Kategori, Semester, dan Tahun Pelajaran terlebih dahulu.', 'warning');
            return;
        }

        // Selalu muat data terbaru dari server agar Riwayat & daftar siswa selalu sinkron
        if (window.BU_API && typeof window.BU_API.invalidateActions === 'function') {
            window.BU_API.invalidateActions(['getLjkExamBundle']);
        }

        var payload = {
            kelas: kelas,
            mapel: mapel,
            semester: semester,
            tahunPelajaran: tp,
            kategoriUjian: kat,
            instansi: (typeof window.getSelectedInstansiCode === 'function' ? window.getSelectedInstansiCode() : '') || 'PONPES'
        };

        if (typeof window.startLoading === 'function') window.startLoading('Memuat soal & data siswa LJK...');
        google.script.run
            .withSuccessHandler(function (res) {
                if (typeof window.endLoading === 'function') window.endLoading();
                if (!res || !res.success) {
                    if (window.Swal) window.Swal.fire('Gagal', (res && res.message) || 'Gagal memuat paket LJK.', 'error');
                    return;
                }
                applyBundle(res);
            })
            .withFailureHandler(function (err) {
                if (typeof window.endLoading === 'function') window.endLoading();
                if (window.Swal) window.Swal.fire('Koneksi Gagal', (err && err.message) || 'Pastikan Kode.gs terbaru sudah di-deploy ulang di Google Apps Script.', 'error');
            })
            .getLjkExamBundle(payload);
    }

    function handlePhotoFile(fileInput) {
        var file = fileInput && fileInput.files && fileInput.files[0];
        if (!file) return;
        fileInput.value = '';
        var reader = new FileReader();
        reader.onload = function (ev) {
            var img = new Image();
            img.onload = function () {
                var maxDim = 1800;
                var sc = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
                var cv = document.createElement('canvas');
                cv.width = Math.max(1, Math.round((img.naturalWidth || 1) * sc));
                cv.height = Math.max(1, Math.round((img.naturalHeight || 1) * sc));
                cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
                processScannedCanvas(cv);
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    }

    document.addEventListener('visibilitychange', function () {
        if (document.hidden && state.cameraActive) stopCamera();
    });
    window.addEventListener('pagehide', function () {
        if (state.cameraActive) stopCamera();
    });

    window.BU_LJK_SCANNER = {
        buildLjkLayout: buildLjkLayout,
        encodeQrPayload: encodeQrPayload,
        decodeQrPayload: decodeQrPayload,
        analyzeOmrCanvas: analyzeOmrCanvas,
        processScannedCanvas: processScannedCanvas,
        applyBundle: applyBundle,
        loadExamBundle: loadExamBundle,
        switchTab: switchTab,
        startCamera: startCamera,
        stopCamera: stopCamera,
        snapNow: function () {
            var vid = document.getElementById('ljkCameraVideo');
            var cv = captureVisibleVideoFrame(vid, 1600);
            if (cv) processScannedCanvas(cv);
        },
        notifyFilterChanged: notifyFilterChanged,
        refreshHistory: refreshHistoryFromServer,
        setAutoScan: function (enabled) { state.autoScanEnabled = Boolean(enabled); },
        handlePhotoFile: handlePhotoFile,
        overrideAnswer: overrideAnswer,
        setScannedStudent: setScannedStudent,
        updateEssayInput: updateEssayInput,
        saveCurrentScan: saveCurrentScan,
        rescanCurrent: rescanCurrent,
        scanNext: scanNext,
        togglePrintAll: function (checked) {
            document.querySelectorAll('.ljk-print-student-chk').forEach(function (c) { c.checked = Boolean(checked); });
            window.BU_LJK_SCANNER.updatePrintCount();
        },
        updatePrintCount: function () {
            var all = document.querySelectorAll('.ljk-print-student-chk');
            var checked = document.querySelectorAll('.ljk-print-student-chk:checked').length;
            var el = document.getElementById('ljkPrintSelectedCount');
            if (el) el.textContent = String(checked);
            var master = document.getElementById('ljkPrintSelectAll');
            if (master) master.checked = all.length > 0 && checked === all.length;
        },
        triggerPdfExport: function (openInTab) {
            var ids = Array.from(document.querySelectorAll('.ljk-print-student-chk:checked')).map(function (c) { return c.value; });
            var incBlank = Boolean(document.getElementById('ljkIncludeBlankChk')?.checked);
            var incKey = Boolean(document.getElementById('ljkIncludeKeyChk')?.checked);
            generateLjkPdfPackage(ids, incBlank, incKey, Boolean(openInTab));
        },
        renderPreview: renderLjkPreview,
        stepPreview: stepLjkPreview,
        openZoomPreview: openZoomPreview,
        reset: function () {
            stopCamera();
            state.bundle = null;
            state.layout = null;
            state.lastScan = null;
            state.sessionScannedMap = {};
            var sum = document.getElementById('ljkBundleSummary');
            if (sum) { sum.innerHTML = ''; sum.classList.add('d-none'); }
            var resHost = document.getElementById('ljkScanResultHost');
            if (resHost) { resHost.innerHTML = ''; resHost.classList.add('d-none'); }
            renderPrintTab();
            renderHistoryTab();
        },
        getState: function () { return state; }
    };
})();
