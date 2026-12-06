'use strict';
// HUDView.swift の写し（プレイ中の表示・カウントダウン・トースト・章の帯・FPS・ワイプ）

const _hd_FULL = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 };
function _hd_T(s, size, w, color, ex) { return Txt(s, Object.assign(jf(size, w || 400), color ? { color: color } : {}, ex || {})); }

/// .bar（HP / 経験値）
/// segs：HPの上に重ねるパーツの耐久（古い順。右端が新しいパーツで、ここから減っていく）
function BarView(o) {
    const H = o.height != null ? o.height : 20, segs = o.segs || [];
    const r = Math.max(0, Math.min(1, o.r || 0));
    // 中身の帯は全幅で描いておき、右側を切り取って長さを表す（切り口も penInk でゆれる）
    const clip = { clipPath: 'inset(0 ' + ((1 - r) * 100).toFixed(3) + '% 0 0)', WebkitClipPath: 'inset(0 ' + ((1 - r) * 100).toFixed(3) + '% 0 0)', transition: 'clip-path .12s linear, -webkit-clip-path .12s linear' };
    let fill;
    if (o.stripes) {
        fill = h('div', { style: Object.assign({}, _hd_FULL, clip) },
            CanvasView({
                key: 'hd_stripes', style: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }, draw: (c, w, hh) => {
                    c.fillStyle = '#b34a40';
                    c.fillRect(0, 0, w, hh);
                    // repeating-linear-gradient(135deg, #b34a40 0 6px, #8f3a32 6px 9px)
                    const step = 9 * 1.41421356, a = 6 * 1.41421356;
                    c.fillStyle = '#8f3a32';
                    for (let x = -hh - step; x < w + hh; x += step) {
                        c.beginPath();
                        c.moveTo(x + a, 0); c.lineTo(x + step, 0);
                        c.lineTo(x + step + hh, hh); c.lineTo(x + a + hh, hh);
                        c.closePath();
                        c.fill();
                    }
                },
            }));
    } else fill = h('div', { style: Object.assign({}, _hd_FULL, clip, { background: '#3f5e52' }) });
    const inner = { position: 'absolute', left: 4, top: 4, width: 'calc(100% - 8px)', height: Math.max(0, H - 8) };
    const kids = [
        mstyle(FrameBG({ k: 3 }), _hd_FULL),
        mstyle(penInk(h('div', { style: { position: 'relative', flex: '1 1 auto', alignSelf: 'stretch' } }, fill), 0.6), inner),
    ];
    if (segs.length) {
        // 赤いHPの上に、手描きの板（耐久）を1枚ずつ重ねる。板の形は固定で、減った分は波打つ切り口で隠す
        const sv = segs.slice();
        kids.push(mstyle(penInk(CanvasView({ key: 'hd_segs|' + sv.map(v => v.toFixed(4)).join(','), draw: (c, w, hh) => _hd_drawSegs(c, w, hh, sv) }), 0.9), inner));
    }
    kids.push(h('div', { style: Object.assign({ display: 'flex', alignItems: 'center', justifyContent: 'center' }, _hd_FULL) },
        glow(_hd_T(o.text, 12, 700, K.ln, { whiteSpace: 'nowrap' }))));
    return h('div', { style: { position: 'relative', height: H, flex: '1 1 0', minWidth: 0 } }, ...kids);
}
function _hd_drawSegs(c, w, hh, segs) {
    const n = segs.length, sw = w / n;
    const ph = hh * 0.64;
    const cutDx = (y, i) => penHash(Math.imul((Math.trunc(y * 3) + i * 97 + 40) >>> 0, 2654435761)) * 1.6 + Math.sin(y * 0.9 + i) * 0.7;
    for (let i = 0; i < n; i++) {
        const v = segs[i];
        const x0 = i * sw, ww = sw * Math.max(0, Math.min(1, v));
        if (ww <= 0.5) continue;
        const px = x0 + 2, py = 0.8, pw = sw - 4;
        const sd = (Math.imul(i, 13) + 101) >>> 0;
        const pts = penRectPath(px, py, pw, ph, sd, 1.1), pp = penPath2D(pts);
        // 切り口：右端を少し波打たせる（位置で決まるので減っても震えない）
        const cut = new Path2D();
        const ex = x0 + ww;
        cut.moveTo(x0 - 2, -3);
        cut.lineTo(ex, -3);
        for (let y = -3; y <= ph + 4; y += 2.5) cut.lineTo(ex + cutDx(y, i), y);
        cut.lineTo(x0 - 2, ph + 4);
        cut.closePath();
        c.save();
        c.clip(cut);
        // 影（板が浮いて重なっているように）
        c.save(); c.translate(1.3, 1.6); c.fillStyle = withA('#1b1b1b', 0.35); c.fill(pp); c.restore();
        c.fillStyle = '#a9b6c1'; c.fill(pp);
        // 鉛筆の横じま
        c.save(); c.clip(pp);
        c.fillStyle = '#8e9daa';
        for (let yy = 3; yy < ph; yy += 3.5) c.fillRect(px, yy, pw, 1);
        c.restore();
        c.strokeStyle = withA('#1b1b1b', 0.85); c.lineWidth = 1.3; c.stroke(pp);
        c.restore();
        // 切り口の線
        if (v < 0.995) {
            const ln = new Path2D();
            let y2 = 0.8;
            ln.moveTo(ex, y2);
            while (y2 <= ph + 0.8) { ln.lineTo(ex + cutDx(y2, i), y2); y2 += 2.5; }
            c.strokeStyle = withA('#1b1b1b', 0.7); c.lineWidth = 1; c.stroke(ln);
        }
    }
}

/// 一時停止ボタン（#pb）
function PauseIcon() {
    return penInk(h('svg', { width: 44, height: 44, viewBox: '0 0 42 42', style: { display: 'block', width: 44, height: 44, flexShrink: 0 } },
        h('rect', { x: 2, y: 2, width: 38, height: 38, fill: K.bg, stroke: K.ln, 'stroke-width': 3 }),
        h('rect', { x: 14, y: 12, width: 5, height: 18, fill: K.ln }),
        h('rect', { x: 23, y: 12, width: 5, height: 18, fill: K.ln })));
}

/// .background(#efeee6d0) ＋ 手描きの枠
function hudBox(v) {
    return overlay(background(v, '#efeee6d0'), PenRectStroke({ color: '#1b1b1bb3', lineWidth: 2 }), 'center', { stretch: true });
}

function HUDView(o) {
    const hud = o.hud || g.hud, s = hud.s, sa = g.SA;
    const kids = [];
    // 左上：HP
    kids.push(h('div', { key: 'hp', style: { position: 'absolute', left: 12 + sa.left, top: 10 + sa.top, width: Math.min(200, g.vw * 0.26), display: 'flex', alignItems: 'center', gap: 6, pointerEvents: 'auto' } },
        IconView({ k: 'heart', color: '#e0877b', size: 38 }),
        BarView({ r: s.hpR, text: tr(s.hpT), stripes: true, segs: s.duSegs })));
    // パーツ
    kids.push(h('div', { key: 'pt', style: { position: 'absolute', left: 12 + sa.left, top: 53 + sa.top, display: 'flex', alignItems: 'flex-start', pointerEvents: 'auto' } },
        (s.parts || []).map((p, i) => {
            const icon = p[1] != null ? IconView({ k: p[1], size: 26 })
                : h('div', { style: { width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 } },
                    h('div', { style: { width: 22, height: 22, display: 'flex' } }, PenRectStroke({ color: K.ln, lineWidth: 2, dash: [4, 3], border: true })));
            const name = glow(_hd_T(tr(p[0]) + (p[1] != null ? ' Lv' + p[2] : ''), 10, 700, K.ln, { whiteSpace: 'nowrap' }));
            // 耐久ゲージ（次に攻撃を受けるパーツは枠を濃く）
            let gauge = null;
            if (p[3] >= 0) {
                const lw = p[4] ? 1.5 : 1;
                gauge = h('div', { style: { paddingTop: 2, display: 'flex' } },
                    penInk(h('div', { style: { position: 'relative', width: 30, height: 5, flexShrink: 0, background: '#d9d8cf', outline: lw + 'px solid ' + (p[4] ? '#1b1b1b' : '#1b1b1b80'), outlineOffset: (-lw / 2) + 'px' } },
                        h('div', { style: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 30 * p[3], background: p[3] < 0.3 ? '#b34a40' : '#3f5e52' } })), 0.5));
            }
            return VStack({ key: i, spacing: 0, style: { opacity: p[1] != null ? 1 : 0.35, paddingRight: 6, flexShrink: 0 } }, icon, name, gauge);
        })));
    // ボムゲージ
    kids.push(overlay(h('div', { key: 'bm', style: { position: 'absolute', left: 13 + sa.left, top: 103 + sa.top, width: 130, height: 18, background: '#d9d8cf', pointerEvents: 'auto' } },
        h('div', { style: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 130 * s.bm / 100, background: s.bmRd ? '#3f5e52' : '#6b6b6b' } }),
        h('div', { style: Object.assign({ display: 'flex', alignItems: 'center', justifyContent: 'center' }, _hd_FULL) },
            glow(_hd_T(tr(g.HAND === 1 ? 'ボム（左下ボタン）' : 'ボム（右下ボタン）'), 11, 700, K.ln, { whiteSpace: 'nowrap' })))),
        PenRectStroke({ color: '#1b1b1bb3', lineWidth: 2, inset: -1 }), 'center', { stretch: true }));
    // 中央上：レベル
    kids.push(h('div', { key: 'lv', style: { position: 'absolute', left: g.vw / 2, top: 10 + sa.top + 17, width: Math.min(200, g.vw * 0.22), transform: 'translate(-50%, -50%)', display: 'flex', alignItems: 'center', gap: 6, pointerEvents: 'auto' } },
        IconView({ k: 'star', color: '#a9cbb9', size: 34 }),
        BarView({ r: s.xpR, text: tr(s.lvT), stripes: false })));
    // 角砲ラボ：統計（タップは素通り）
    if (s.lab) {
        const lw = Math.min(400, g.vw * 0.44);
        kids.push(h('div', { key: 'lab', style: { position: 'absolute', left: g.vw / 2, top: 52 + sa.top + 42, transform: 'translate(-50%, -50%)', width: lw, boxSizing: 'border-box', padding: '3px 6px', background: '#efeee6c8', outline: '1px solid #1b1b1b55', outlineOffset: '-0.5px', pointerEvents: 'none' } },
            Txt(s.lab, { fontFamily: 'ui-monospace,Menlo,monospace', fontSize: '9px', fontWeight: 600, color: K.ln, lineHeight: '12px', textAlign: 'left', display: 'block' }, { plain: true })));
    }
    // 右上：スコア等
    const W = cl(g.vw * 0.23, 176, 230);
    const scS = String(s.score);
    const scK = fitScale(scS, 19, 800, W - 16 - textWidth(tr('スコア'), 11) - 20, 0, 0.5);
    const scoreRow = hudBox(HStack({ spacing: 8, style: { paddingLeft: 8, paddingRight: 8, height: 30, boxSizing: 'border-box' } },
        _hd_T(tr('スコア'), 11, 400, K.mu, { whiteSpace: 'nowrap' }),
        Spacer(4),
        _hd_T(scS, 19 * scK, 800, K.ln, { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' })));
    const boxSt = { flex: '1 1 0', minWidth: 0, paddingLeft: 8, paddingRight: 8, height: 22, boxSizing: 'border-box' };
    const timeBox = hudBox(HStack({ spacing: 8, style: boxSt },
        _hd_T(tr('時間'), 9, 400, K.mu, { whiteSpace: 'nowrap' }), Spacer(2),
        _hd_T(s.time, 11, 700, K.ln, { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' })));
    const cbBox = opacity(overlay(background(HStack({ spacing: 8, style: boxSt },
        _hd_T(tr('コンボ'), 9, 400, s.cbHot ? K.bg : K.mu, { whiteSpace: 'nowrap' }), Spacer(2),
        _hd_T(s.cb, 11, 700, s.cbHot ? K.bg : K.ln, { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' })), s.cbHot ? K.pk : '#efeee6d0'),
        PenRectStroke({ color: s.cbHot ? K.pk : '#1b1b1bb3', lineWidth: 2 }), 'center', { stretch: true }), s.cbOn ? 1 : 0.45);
    const wv = tr(s.wave), wvK = fitScale(wv, 10, 400, W, 0, 0.7);
    const waveBox = hudBox(h('div', { style: { height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 0 } },
        _hd_T(wv, 10 * wvK, 400, K.ln, { whiteSpace: 'nowrap' })));
    let sub = null;
    if (s.sub) {
        const sb = tr(s.sub), sbK = fitScale(sb, 9, 700, W, 0, 0.6);
        sub = h('div', { style: { display: 'flex', justifyContent: 'flex-end', minWidth: 0 } }, glow(_hd_T(sb, 9 * sbK, 700, K.ln, { whiteSpace: 'nowrap' })));
    }
    kids.push(h('div', { key: 'tr', style: { position: 'absolute', right: 12 + sa.right, top: 10 + sa.top, display: 'flex', alignItems: 'flex-start', gap: 8, pointerEvents: 'auto' } },
        VStack({ spacing: 4, style: { width: W, alignItems: 'stretch', flexShrink: 0 } },
            scoreRow,
            HStack({ spacing: 4, style: { alignItems: 'stretch' } }, timeBox, cbBox),
            waveBox,
            sub),
        h('button', { type: 'button', class: 'press', onClick: () => { g.uiTone(); g.pause(); }, style: { width: 44, height: 44, flexShrink: 0, display: 'flex' } }, PauseIcon())));
    return h('div', { class: 'hud', style: Object.assign({ pointerEvents: 'none', animation: 'kfFade .5s ease-out backwards' }, _hd_FULL) }, ...kids);
}

/// カウントダウン（#cdn）
function CountdownView(o) {
    const t = (o.hud || g.hud).s.cdn;
    return h('div', { style: Object.assign({ paddingTop: 31, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }, _hd_FULL) },
        t ? h('div', { key: 'cdn:' + t, style: { animation: 'kfCdn .5s ease-out both' } },
            _hd_T(t, 70, 900, K.ln, { textShadow: '0 0 16px #efeee6, 0 0 5px #efeee6', whiteSpace: 'nowrap' })) : null);
}

/// 警告マーク（#toast.warn の ::before / ::after）
function WarnMark(col, size) {
    return h('svg', { width: size, height: size, viewBox: '0 0 16 16', style: { display: 'block', flexShrink: 0, width: size, height: size } },
        h('path', { d: 'M8 1L15.5 14.5L0.5 14.5Z M7 6h2v4h-2Z M7 11h2v2h-2Z', fill: col, 'fill-rule': 'evenodd' }));
}

function ToastView() {
    const fs = cl(g.vw * 0.034, 16, 30);
    const col = g.toastColor;
    const top = g.chapOn ? Math.max(g.vh * 0.22, 124) + 104 : Math.max(g.vh * 0.26, 124);
    let box = HStack({ spacing: fs * 0.5, style: { marginTop: top, width: g.vw * 0.9, boxSizing: 'border-box', paddingLeft: 24, paddingRight: 24, paddingTop: 8, paddingBottom: 8, background: '#efeee6f4', flexShrink: 0 } },
        g.toastWarn ? WarnMark(col, fs * 0.85) : null,
        _hd_T(tr(g.toastText), fs, 900, col, { letterSpacing: fs * 0.08, textAlign: 'center', minWidth: 0 }),
        g.toastWarn ? WarnMark(col, fs * 0.85) : null);
    box = overlay(box, PenRectStroke({ color: col, lineWidth: 2 }), 'center', { stretch: true });
    return h('div', { style: Object.assign({ display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none', opacity: g.toastOn ? 1 : 0, transition: 'opacity .4s ease-in-out' }, _hd_FULL) }, box);
}

/// 章の帯：chapId が変わるたびに 0.42 秒で出て、3.612 秒後から 0.59 秒で消える
function ChapView() {
    const id = g.chapId;
    const nf = cl(g.vw * 0.03, 18, 28), tf = cl(g.vw * 0.019, 12, 16);
    return h('div', { style: Object.assign({ display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none' }, _hd_FULL) },
        id > 0 ? h('div', {
            key: 'chap:' + id,
            style: {
                marginTop: Math.max(g.vh * 0.22, 124), maxWidth: g.vw * 0.86, boxSizing: 'border-box', padding: '12px 26px', flexShrink: 0,
                background: '#efeee6f2', boxShadow: 'inset 0 2px 0 #1b1b1b, inset 0 -2px 0 #1b1b1b',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                opacity: 0, animation: 'kfChapIn .42s ease-out forwards, kfChapOut .59s ease-in 3.612s forwards',
            },
        },
            _hd_T(tr(g.chapName), nf, 700, K.ln, { letterSpacing: nf * 0.08 }),
            _hd_T(tr(g.chapText), tf, 400, K.mu, { textAlign: 'center' })) : null);
}

function FPSView(o) {
    const fps = (o.hud || g.hud).fps;
    return h('div', { style: Object.assign({ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', boxSizing: 'border-box', paddingRight: 8 + g.SA.right, paddingBottom: 4, pointerEvents: 'none' }, _hd_FULL) },
        fps ? _hd_T(fps, 11, 800, K.mu, { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', padding: '1px 8px', background: '#efeee6a0' }) : null);
}

/// 画面切替のワイプ（#wipe）
function WipeView() {
    const w = g.vw;
    const x = g.wipe === 1 ? 0 : g.wipe === 2 ? w + 100 : -(w + 100);
    const tz = g.wipe === 1 ? 'transform .25s cubic-bezier(.7,0,.3,1)' : g.wipe === 2 ? 'transform .32s cubic-bezier(.7,0,.3,1)' : 'none';
    return h('div', { style: Object.assign({ pointerEvents: g.wipe === 1 ? 'auto' : 'none' }, _hd_FULL) },
        h('div', { style: Object.assign({ background: K.ln, transform: 'translateX(' + x + 'px)', transition: tz }, _hd_FULL) },
            h('div', { style: { position: 'absolute', right: -90, top: 'calc(50% - 7px)', width: 90, height: 14, background: K.cy } })));
}
