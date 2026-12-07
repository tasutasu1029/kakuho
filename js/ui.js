'use strict';
// UIParts.swift ＋ Pen.swift（文字・penInk・紙の重ね）＋ HandInk.metal の写し
// ・Canvas {} → <canvas>（ResizeObserver で大きさを測り、devicePixelRatio に合わせて描く）
// ・HandInk.metal（layerShader）→ SVG フィルター（feTurbulence + feDisplacementMap ＋ 筆圧の太り）
// ・HandTextRenderer → 1文字ずつの inline-block（変形・濃さ・なぞり）＋ 字全体に SVG フィルター（ゆれ・かすれ）

/// SwiftUI の Text の自然な行の高さ（字の大きさに対する比）。ヒラギノは ascent+descent = 1em（lineGap は使わない）
const TX_NAT = 1.0;

// ===== Canvas（SwiftUI の Canvas {} の代わり）=====
// 描き方（draw）ごとに ref 関数を作り置く：描き方が同じなら同じ関数なので vdom は呼び直さず、
// 変わったときだけ呼ばれて描き直す。大きさが変わったときは ResizeObserver が描き直す。
const _ui_cvFns = new Map();
let _ui_ro = null;
function _ui_roGet() {
    if (!_ui_ro) {
        _ui_ro = new ResizeObserver(es => {
            for (const e of es) {
                const el = e.target;
                if (!el.isConnected) { _ui_ro.unobserve(el); continue; }
                el._uiSz = [e.contentRect.width, e.contentRect.height];
                _ui_cvPaint(el);
            }
        });
    }
    return _ui_ro;
}
function _ui_cvPaint(el) {
    const f = el._uiDraw;
    if (!f) return;
    const sz = el._uiSz || [el.clientWidth, el.clientHeight];
    const w = sz[0], hh = sz[1];
    const dpr = window.devicePixelRatio || 1;
    const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(hh * dpr));
    if (el.width !== pw) el.width = pw;
    if (el.height !== ph) el.height = ph;
    const c = el.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, pw, ph);
    if (!(w > 0 && hh > 0)) return;
    c.setTransform(pw / w, 0, 0, ph / hh, 0, 0);
    c.lineCap = 'butt'; c.lineJoin = 'miter'; c.miterLimit = 10; c.setLineDash([]);
    try { f(c, w, hh); } catch (e) { console.error(e); }
}
/// key：描き方を表す文字列（同じ key なら同じ絵）。make：描く関数 (c, w, h) を返す関数（key が初めてのときだけ呼ぶ）
function _ui_cvRef(key, make) {
    let f = _ui_cvFns.get(key);
    if (!f) {
        if (_ui_cvFns.size > 3000) _ui_cvFns.clear();
        const draw = make();
        f = el => {
            if (!el) return;
            el._uiDraw = draw;
            _ui_roGet().observe(el);
            vdEffects.push(() => { if (el.isConnected) _ui_cvPaint(el); });
        };
        _ui_cvFns.set(key, f);
    }
    return f;
}
/// 親いっぱいに広がる入れ物（flex・grid・background/overlay のどれに置いても広がる）
const _UI_FILL = { position: 'relative', flex: '1 1 auto', alignSelf: 'stretch', justifySelf: 'stretch', minWidth: 0, minHeight: 0, pointerEvents: 'none' };
const _UI_CV = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', display: 'block', pointerEvents: 'none' };

/// SwiftUI の Canvas { c, s in ... }：親いっぱいのキャンバス。key が変わるか大きさが変わると draw(c, w, h) で描き直す
function CanvasView(o) {
    const k = String(o.key != null ? o.key : '');
    return h('div', { style: Object.assign({}, _UI_FILL, o.style || {}) },
        h('canvas', { ref: _ui_cvRef('cv|' + k, () => o.draw), style: _UI_CV }));
}

/// 四角の4点（手描き風が OFF のとき）
function _ui_rectPts(x, y, w, hh) { return [{ x: x, y: y }, { x: x + w, y: y }, { x: x + w, y: y + hh }, { x: x, y: y + hh }]; }

/// 元の frame()：k=0 主ボタン / k=1 副ボタン / k=2 カード・説明枠 / k=3 バー
function FrameBG(o) {
    const k = (o && o.k) || 0, pen = PENON;   // 設定を切り替えたときに描き直されるよう、値として持つ
    return h('div', { style: _UI_FILL },
        h('canvas', { ref: _ui_cvRef('fb|' + k + '|' + (pen ? 1 : 0), () => (c, w, hh) => _ui_drawFrame(c, w, hh, k, pen)), style: _UI_CV }));
}
function _ui_drawFrame(c, w, hh, k, pen) {
    const m = hh / 2;
    let sd = Math.imul(k, 31) >>> 0;
    function r(x, y, ww, h2, col) {
        sd = (sd + 7) >>> 0;
        c.fillStyle = col;
        c.fill(penPath2D(pen ? penRectPath(x, y, ww, h2, sd, 0.9) : _ui_rectPts(x, y, ww, h2)));
    }
    function box(f, lw = 3, st = '#1b1b1b') {
        const p = penPath2D(pen ? penRectPath(1.5, 1.5, w - 3, hh - 3, k) : _ui_rectPts(1.5, 1.5, w - 3, hh - 3));
        c.fillStyle = f; c.fill(p);
        c.strokeStyle = st; c.lineWidth = lw; c.stroke(p);
        if (pen) {   // 鉛筆でもう一度なぞった線
            c.strokeStyle = withA(st, 0.45); c.lineWidth = lw * 0.55;
            c.stroke(penPath2D(penRectPath(1.5, 1.5, w - 3, hh - 3, (k + 5) >>> 0, 1.6)));
        }
    }
    switch (k) {
        case 0:
            if (pen) {
                c.fillStyle = '#1b1b1b';
                c.fill(penPath2D(penRectPath(0.5, 0.5, w - 1, hh - 1, 3)));
                c.strokeStyle = withA('#1b1b1b', 0.6); c.lineWidth = 1.4;
                c.stroke(penPath2D(penRectPath(0.5, 0.5, w - 1, hh - 1, 9, 1.6)));
            } else r(0, 0, w, hh, '#1b1b1b');
            r(16, m - 10, 20, 20, '#6b6b6b');
            r(29, m - 4, 13, 8, '#2d2d2d');
            r(w - 52, m - 3, 22, 6, '#3f5e52');
            break;
        case 1:
            box('#efeee6');
            r(16, m - 6, 12, 12, '#6b6b6b');
            r(w - 30, m - 2, 12, 4, '#3f5e52');
            break;
        case 2:
            box('#f7f6ef');
            if (pen) {
                // 上の黒い帯：枠のガタつきに沿わせ、下の境目も手で塗ったように波打たせる
                const cut = new Path2D();
                cut.moveTo(-4, -4);
                cut.lineTo(w + 4, -4);
                const pts = [];
                for (let x = -4; x <= w + 4; x += 9) pts.push({ x: x, y: 11.5 + penHash(Math.imul(Math.trunc(x + 9) >>> 0, 2654435761)) * 1.6 + Math.sin(x / 23) * 0.6 });
                for (let i = pts.length - 1; i >= 0; i--) cut.lineTo(pts[i].x, pts[i].y);
                cut.closePath();
                c.save();
                c.clip(cut);
                c.fillStyle = '#1b1b1b';
                c.fill(penPath2D(penRectPath(1.5, 1.5, w - 3, hh - 3, k)));
                c.restore();
            } else r(1.5, 1.5, w - 3, 10, '#1b1b1b');
            r(w - 32, 4, 18, 4, '#3f5e52');
            r(10, 3, 6, 6, '#6b6b6b');
            break;
        default:
            box('#d9d8cf', 2, '#1b1b1bb3');
    }
}

/// Rectangle の代わりに使う枠（手描き風が OFF ならただの四角）＝ .overlay(PenRect().stroke(color, lineWidth:)) を親いっぱいに
/// inset：PenRect の inset（.padding(1) なら 1、.padding(-1) なら -1）。border: true で strokeBorder（線幅の半分だけ内側）
/// dash：[4, 3] のような点線
function PenRectStroke(o) {
    const col = o.color || K.ln, lw = o.lineWidth != null ? o.lineWidth : 1, seed = o.seed || 0, pen = PENON;
    const ins = (o.inset || 0) + (o.border ? lw / 2 : 0), dash = o.dash || null;
    // Shape の線は枠の外にもはみ出す（SwiftUI の Shape は切り取られない）ので、キャンバスを少し大きくとる
    const pad = Math.ceil(lw / 2 + 3 + Math.max(0, -ins));
    const key = ['ps', col, lw, ins, seed, pen ? 1 : 0, dash ? dash.join(',') : ''].join('|');
    return h('div', { style: _UI_FILL },
        h('canvas', {
            ref: _ui_cvRef(key, () => (c, W, H) => {
                const x = pad + ins, y = pad + ins, w = W - 2 * pad - 2 * ins, hh = H - 2 * pad - 2 * ins;
                if (!(w > 0 && hh > 0)) return;
                c.strokeStyle = col; c.lineWidth = lw;
                if (dash) c.setLineDash(dash);
                c.stroke(penPath2D(pen ? penRectPath(x, y, w, hh, seed) : _ui_rectPts(x, y, w, hh)));
            }),
            style: { position: 'absolute', left: -pad, top: -pad, width: 'calc(100% + ' + (2 * pad) + 'px)', height: 'calc(100% + ' + (2 * pad) + 'px)', display: 'block', pointerEvents: 'none' },
        }));
}
/// .background(PenRect(inset:, seed:).fill(color)) を親いっぱいに
function PenRectFill(o) {
    const col = o.color || K.ln, seed = o.seed || 0, ins = o.inset || 0, pen = PENON;
    const pad = Math.ceil(3 + Math.max(0, -ins));
    const key = ['pf', col, ins, seed, pen ? 1 : 0].join('|');
    return h('div', { style: _UI_FILL },
        h('canvas', {
            ref: _ui_cvRef(key, () => (c, W, H) => {
                const x = pad + ins, y = pad + ins, w = W - 2 * pad - 2 * ins, hh = H - 2 * pad - 2 * ins;
                if (!(w > 0 && hh > 0)) return;
                c.fillStyle = col;
                c.fill(penPath2D(pen ? penRectPath(x, y, w, hh, seed) : _ui_rectPts(x, y, w, hh)));
            }),
            style: { position: 'absolute', left: -pad, top: -pad, width: 'calc(100% + ' + (2 * pad) + 'px)', height: 'calc(100% + ' + (2 * pad) + 'px)', display: 'block', pointerEvents: 'none' },
        }));
}

// ===== 押している間の縮小（.btn:active{transform:scale(.97)}）=====
/// PressStyle：CSS の .press（:active で scale、0.12 秒 easeOut）。scale を変えるときは --ps
function press(v, scale = 0.97) {
    v = mprops(v, { class: ((asEl(v).props.class || '') + ' press').trim() });
    return scale !== 0.97 ? mstyle(v, { '--ps': String(scale) }) : v;
}
/// SwiftUI の Button(action:) { label }.buttonStyle(PressStyle())
function _ui_button(label, action, st) {
    return h('button', { type: 'button', class: 'press', onClick: action, style: st || {} }, label);
}

// ===== 文字の幅（.lineLimit(1).minimumScaleFactor(x) の代わりに使う）=====
let _ui_mctx = null;
/// 文字列の幅（ポイント）。tracking は1文字ごとの字間
function textWidth(s, size, w = 400, tracking = 0) {
    if (!_ui_mctx) _ui_mctx = document.createElement('canvas').getContext('2d');
    _ui_mctx.font = juf(size, w);
    return _ui_mctx.measureText(s).width + tracking * Array.from(s).length;
}
/// avail に収まるよう縮める倍率（minScale〜1）。字の大きさも字間もこの倍率を掛けて使う
function fitScale(s, size, w, avail, tracking = 0, minScale = 0.5) {
    if (!(avail > 0) || !s) return 1;
    const tw = textWidth(s, size, w, tracking);
    return tw <= avail ? 1 : Math.max(minScale, avail / tw);
}

/// .btn / .btn.s
function GBtn(o) {
    const primary = !!o.primary;
    const width = o.width === undefined ? 220 : o.width;   // null ＝ Swift の width: nil（親いっぱい）
    const fs0 = o.font != null ? o.font : (primary ? 17 : 15);
    const track = o.track != null ? o.track : 0.12;
    const hgt = o.height != null ? o.height : (primary ? 42 : 34);
    const padH = primary ? 50 : 34, wt = primary ? 800 : 700;
    const title = tr(o.title);
    // .lineLimit(1).minimumScaleFactor(0.6)
    const sc = width != null ? fitScale(title, fs0, wt, width - padH * 2, fs0 * track, 0.6) : 1;
    const fs = fs0 * sc;
    const label = Txt(title, Object.assign(jf(fs, wt), { letterSpacing: fs * track, color: primary ? K.bg : K.ln, whiteSpace: 'nowrap' }));
    const btn = _ui_button(label, () => { g.uiTone(); if (o.action) o.action(); }, {
        display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box',
        paddingLeft: padH, paddingRight: padH, width: width != null ? width : '100%', minWidth: 0, height: hgt,
        flexShrink: width != null ? 0 : 1,
    });
    return background(btn, FrameBG({ k: primary ? 0 : 1 }));
}

/// .chipb
function ChipB(o) {
    const on = !!o.on;
    let v = Txt(tr(o.title), Object.assign(jf(14, 800), { color: on ? K.bg : K.ln, whiteSpace: 'nowrap' }));
    v = lh(v, 14);
    v = mstyle(v, { display: 'block', paddingLeft: 14, paddingRight: 14, paddingTop: 8, paddingBottom: 8, background: on ? K.ln : K.pn });
    v = overlay(v, PenRectStroke({ color: K.ln, lineWidth: 2, inset: 1 }), 'center', { stretch: true });
    return _ui_button(v, () => { g.uiTone(); if (o.action) o.action(); }, { display: 'flex', flexShrink: 0, opacity: o.dim ? 0.55 : 1 });
}

/// 固定ヘッダー（h2 + 戻るボタン）
function HeaderBar(o) {
    const z = ZStack({ style: { height: 44, alignSelf: 'stretch', width: '100%', flexShrink: 0, boxSizing: 'border-box', gridTemplateColumns: 'minmax(0,1fr)', gridTemplateRows: 'minmax(0,1fr)' } },
        mstyle(Fill(K.bg), { justifySelf: 'stretch' }),
        Txt(tr(o.title), Object.assign(jf(19, 900), { color: K.ln, whiteSpace: 'nowrap' })),
        HStack({ style: { justifySelf: 'stretch', alignSelf: 'stretch' } },
            h('div', { style: { display: 'flex', paddingLeft: 12 + g.SA.left } },
                GBtn({ title: '戻る', width: 110, height: 32, font: 15, action: o.back })),
            Spacer()));
    const line = penInk(h('div', { style: { height: 2, background: K.ln, flex: '1 1 auto', alignSelf: 'flex-end' } }), 1.0, 26, 0.1);
    return overlay(z, line, 'bottom');
}

// ===== 出現アニメーション（@keyframes up）=====
// 見た目だけを動かす（アニメーション中もタップを受け付ける：CSS animation）。from だけ書くので、終わりは要素のもとの不透明度
function upIn(v, delay = 0, dy = 18, dur = 0.34) {
    return mstyle(v, { animation: 'kfUp ' + dur + 's ease-out ' + delay + 's backwards', '--uy': dy + 'px' });
}
function popIn(v) {
    return mstyle(v, { animation: 'kfPop .16s ease-out backwards' });
}
/// ブラウザの line-height（既定 normal ≒ 1.5）に合わせる（.lineSpacing(fs*(m-1)) と上下に fs*(m-1)/2）
function lh(v, fs, m = 1.5) { return mstyle(v, { lineHeight: (fs * (TX_NAT + m - 1)) + 'px' }); }
/// .lineSpacing(x)（字の大きさ fs の Text に）
function lineSpacing(v, fs, x) { return mstyle(v, { lineHeight: (fs * TX_NAT + x) + 'px' }); }
/// text-shadow:0 0 3px #efeee6 ×2
function glow(v) { return mstyle(v, { textShadow: '0 0 3px #efeee6, 0 0 3px #efeee6' }); }

/// 黒い見出し（#pause>h2 など）
function BlackH2(o) {
    const size = o.size != null ? o.size : 26, color = o.color || K.bg;
    let row = HStack({ spacing: 18, style: { paddingLeft: 24, paddingRight: 24, paddingTop: 4, paddingBottom: 4, flexShrink: 0 } },
        lh(Txt(tr(o.text), Object.assign(jf(size, 900), { color: color, whiteSpace: 'nowrap' })), size),
        o.trailing || null);
    row = background(row, Fill(K.ln));
    return background(row, offset(Fill(K.cy), 4, 4));
}

/// .stat（2列×n の表、横画面では4列）
function StatGrid(o) {
    const rows = o.rows || [], cols = o.cols || 2, font = o.font || 12;
    const pairs = [];
    for (let i = 0; i < rows.length; i += cols) pairs.push(rows.slice(i, Math.min(i + cols, rows.length)));
    let v = VStack({ align: 'leading', spacing: 4, style: { paddingLeft: 16, paddingRight: 16, paddingTop: 8, paddingBottom: 8, flexShrink: 0 } },
        pairs.map((p, i) => HStack({ key: i, spacing: 18 }, Array.from({ length: cols }, (_, j) => j < p.length
            ? HStack({ key: j, spacing: 18, style: { width: 118, flexShrink: 0 } },
                lh(Txt(tr(p[j][0]), Object.assign(jf(font), { color: K.mu })), font),
                Spacer(0),
                lh(Txt(tr(p[j][1]), Object.assign(jf(font, 800), { color: K.ln, whiteSpace: 'nowrap' })), font))
            : h('div', { key: j, style: { width: 118, height: 1, flexShrink: 0 } })))));
    v = background(v, Fill(K.pn));
    v = overlay(v, PenRectStroke({ color: K.ln, lineWidth: 2, inset: 1 }), 'center', { stretch: true });
    return background(v, offset(Fill('#1b1b1b26'), 4, 4));
}

/// 折り返し配置（flex-wrap の行）。各行は中央寄せ、行の中は上揃え
function FlowRow(o, ...kids) {
    o = o || {};
    const sp = o.spacing != null ? o.spacing : 14, rs = o.rowSpacing != null ? o.rowSpacing : 14;
    return h('div', {
        class: 'flowrow',
        style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-start', alignContent: 'flex-start', columnGap: sp, rowGap: rs, maxWidth: '100%', minWidth: 0 },
    }, ...kids);
}

// ===== HandInk.metal → SVG フィルター =====
// 書いた線の「線そのもの」をゆがめる。
// ・なめらかなノイズ（feTurbulence）で線をゆらし、まっすぐな線を手で引いたようなゆれにする
// ・場所によって線を少し太らせ、ペンの筆圧のムラを出す（ゆっくり変わるノイズで、ところどころ feMorphology の太りを重ねる）
// ノイズは位置だけで決まるので、描き直しても字は震えない
let _ui_defs = null;
const _ui_flt = new Set();
function _ui_svgDefs() {
    if (!_ui_defs) {
        const svg = document.createElementNS(VD_SVGNS, 'svg');
        svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
        svg.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;pointer-events:none';
        _ui_defs = document.createElementNS(VD_SVGNS, 'defs');
        svg.appendChild(_ui_defs);
        (document.body || document.documentElement).appendChild(svg);
    }
    return _ui_defs;
}
/// amp：線をゆらす幅、freq：ゆれの細かさ、seed：違い、wt：筆圧で太らせる最大幅（すべてポイント単位）
/// grain：鉛筆のかすれ（PenGrain のツブを 0.7 の濃さで抜く。HandTextRenderer の destinationOut と同じ）
function _ui_inkFilter(amp, freq, seed, wt, grain) {
    amp = Math.round(amp * 100) / 100; freq = Math.round(freq * 1000) / 1000; wt = Math.round(wt * 100) / 100; seed = Math.round(Math.abs(seed)) + 1;
    const id = ('ink_' + amp + '_' + freq + '_' + seed + '_' + wt + (grain ? '_g' : '')).replace(/\./g, 'p');
    if (_ui_flt.has(id)) return id;
    _ui_flt.add(id);
    const s = _ui_inkPrims(amp, freq, seed, wt, grain);
    const reg = grain ? ' x="-20%" y="-40%" width="140%" height="180%"' : ' x="-10%" y="-10%" width="120%" height="120%"';
    const tmp = document.createElementNS(VD_SVGNS, 'svg');
    tmp.innerHTML = '<filter xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" id="' + id + '"' + reg + ' color-interpolation-filters="sRGB">' + s + '</filter>';
    const f = tmp.firstChild;
    if (f) _ui_svgDefs().appendChild(f);
    return id;
}
/// フィルターの中身（amp などは丸め済み・seed は +1 済みの値で呼ぶ）
function _ui_inkPrims(amp, freq, seed, wt, grain, k) {
    // k：画像を k 倍の細かさで作るとき、ゆれの幅・細かさも k 倍にそろえる（見た目は同じ）
    k = k || 1;
    if (k !== 1) { amp *= k; freq = Math.round(freq / k * 10000) / 10000; wt = Math.round(wt * k * 100) / 100; }
    // feTurbulence（fractalNoise 2 オクターブ）の値のばらつきは、シェーダーの値ノイズの半分ほど → scale は 3〜4×amp で同じくらいのゆれ（見比べて 3 に）
    const S = 3 * amp;
    let s = '';
    let src = 'SourceGraphic';
    if (grain) {
        // かすれのツブは画像（feImage + feTile）ではなく細かいノイズで作る（Safari では画像のタイルで字が消えることがあるため）
        // ノイズの明るい所（2割ほど）を 0.7 の濃さで抜く＝PenGrain と同じくらいの量
        s += '<feTurbulence type="fractalNoise" baseFrequency="' + (Math.round(0.9 / k * 10000) / 10000) + '" numOctaves="1" seed="' + (seed + 7) + '" result="gn"/>'
            + '<feColorMatrix in="gn" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  5.6 0 0 0 -3.2" result="ga"/>'
            + '<feComposite in="SourceGraphic" in2="ga" operator="out" result="src"/>';
        src = 'src';
    }
    s += '<feTurbulence type="fractalNoise" baseFrequency="' + freq + '" numOctaves="2" seed="' + seed + '" result="n"/>'
        + '<feDisplacementMap in="' + src + '" in2="n" scale="' + S + '" xChannelSelector="R" yChannelSelector="G" result="d"/>';
    if (wt >= 0.2 * k) {
        // 筆圧：smoothstep(0.3, 0.95, t) の所だけ太らせる（ノイズの値 0.5〜0.75 を 0〜1 に）
        s += '<feMorphology in="d" operator="dilate" radius="' + wt + '" result="m"/>'
            + '<feTurbulence type="fractalNoise" baseFrequency="' + (Math.round(freq * 1.1 * 1000) / 1000) + '" numOctaves="1" seed="' + (seed + 40) + '" result="t"/>'
            + '<feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  4 0 0 0 -2" result="mk"/>'
            + '<feComposite in="m" in2="mk" operator="in" result="mm"/>'
            + '<feMerge><feMergeNode in="d"/><feMergeNode in="mm"/></feMerge>';
    }
    return s;
}

// ===== 手描きのゆれ（HandInk.metal をそのまま JS に写したもの）=====
// SVG フィルターを画面の部品に直接かけると、iPhone の Safari では描き直しのたびに計算し直して非常に重い。
// そこで、ゆらす中身をキャンバスに画面の細かさで描き、アプリのシェーダーと同じ計算で 1 回だけゆがめて、画像として表示する。
function _ui_esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
/// 画面の細かさ（CSS の 1px が何ドットか。body の縮小も含める）
function _ui_imgScale() {
    const d = (window.devicePixelRatio || 1) * (typeof UIS === 'number' ? UIS : 1);
    return Math.max(1, Math.min(3, d));
}
// HandInk.metal の hs / vn
function _ui_hs(x, y) { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }
function _ui_vn(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = _ui_hs(ix, iy), b = _ui_hs(ix + 1, iy), c = _ui_hs(ix, iy + 1), d = _ui_hs(ix + 1, iy + 1);
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
}
/// キャンバス cv（K 倍の細かさ・中身の原点は pad の位置）に handInk をかける
/// amp：ゆれの幅、freq：ゆれの細かさ、seed：違い、wt：筆圧で太らせる最大幅（すべてポイント単位）
function _ui_handInk(cv, K, pad, amp, freq, seed, wt) {
    const W = cv.width, H = cv.height;
    const ctx = cv.getContext('2d');
    const src = ctx.getImageData(0, 0, W, H), sp = src.data;
    // 色は「掛け済み（premultiplied）」で扱う（シェーダーの layer.sample と同じ）
    const n = W * H, P = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        const a = sp[i * 4 + 3];
        if (!a) continue;
        const f = a / 255;
        P[i * 4] = sp[i * 4] * f; P[i * 4 + 1] = sp[i * 4 + 1] * f; P[i * 4 + 2] = sp[i * 4 + 2] * f; P[i * 4 + 3] = a;
    }
    // ノイズはゆっくり変わるので、1 ポイントおきに計算して間を補う
    const gw = Math.ceil(W / K) + 2, gh = Math.ceil(H / K) + 2;
    const DX = new Float32Array(gw * gh), DY = new Float32Array(gw * gh), R = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
        const px = gx - pad, py = gy - pad;
        const qx = px * freq + seed, qy = py * freq + seed;
        const dx = (_ui_vn(qx, qy) - 0.5) + 0.45 * (_ui_vn(qx * 2.3 + 3.1, qy * 2.3 + 3.1) - 0.5);
        const dy = (_ui_vn(qx + 19.3, qy + 7.1) - 0.5) + 0.45 * (_ui_vn(qx * 2.3 + 8.7, qy * 2.3 + 8.7) - 0.5);
        const t = _ui_vn(px * freq * 1.1 + seed + 40, py * freq * 1.1 + seed + 40);
        const s = Math.max(0, Math.min(1, (t - 0.3) / 0.65));
        const j = gy * gw + gx;
        DX[j] = dx * 2 * amp; DY[j] = dy * 2 * amp; R[j] = wt * s * s * (3 - 2 * s);
    }
    const out = ctx.createImageData(W, H), op = out.data;
    const c = [0, 0, 0, 0], m = [0, 0, 0, 0];
    // 点 (x, y)（キャンバスのドット）の色を補って読む
    const samp = (x, y, o) => {
        x -= 0.5; y -= 0.5;
        const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
        o[0] = o[1] = o[2] = o[3] = 0;
        for (let k = 0; k < 4; k++) {
            const xx = x0 + (k & 1), yy = y0 + (k >> 1);
            if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const w = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy);
            if (w <= 0) continue;
            const i = (yy * W + xx) * 4;
            o[0] += P[i] * w; o[1] += P[i + 1] * w; o[2] += P[i + 2] * w; o[3] += P[i + 3] * w;
        }
    };
    const OFF = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7]];
    for (let y = 0; y < H; y++) {
        const gyf = (y + 0.5) / K, gy0 = Math.min(gh - 2, Math.floor(gyf)), fy = gyf - gy0;
        for (let x = 0; x < W; x++) {
            const gxf = (x + 0.5) / K, gx0 = Math.min(gw - 2, Math.floor(gxf)), fx = gxf - gx0;
            const j = gy0 * gw + gx0;
            const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
            const dx = DX[j] * w00 + DX[j + 1] * w10 + DX[j + gw] * w01 + DX[j + gw + 1] * w11;
            const dy = DY[j] * w00 + DY[j + 1] * w10 + DY[j + gw] * w01 + DY[j + gw + 1] * w11;
            const r = R[j] * w00 + R[j + 1] * w10 + R[j + gw] * w01 + R[j + gw + 1] * w11;
            const sx = x + 0.5 + dx * K, sy = y + 0.5 + dy * K;
            samp(sx, sy, c);
            if (r > 0.05) {
                const rk = r * K;
                for (const q of OFF) {
                    samp(sx + q[0] * rk, sy + q[1] * rk, m);
                    if (m[0] > c[0]) c[0] = m[0]; if (m[1] > c[1]) c[1] = m[1]; if (m[2] > c[2]) c[2] = m[2]; if (m[3] > c[3]) c[3] = m[3];
                }
            }
            const a = c[3];
            if (a < 0.5) continue;
            const i = (y * W + x) * 4, f = 1 / (a / 255);
            op[i] = c[0] * f; op[i + 1] = c[1] * f; op[i + 2] = c[2] * f; op[i + 3] = a;
        }
    }
    ctx.putImageData(out, 0, 0);
}
/// 鉛筆のかすれのツブ（PenGrain と同じ乱数・同じ並び。64 ドットで 32 ポイント四方）
let _ui_grainCv = null;
function _ui_grain() {
    if (_ui_grainCv) return _ui_grainCv;
    const n = 64, rng = new SRng(77031);
    const cv = document.createElement('canvas');
    cv.width = n; cv.height = n;
    const ctx = cv.getContext('2d'), im = ctx.createImageData(n, n), px = im.data;
    for (let i = 0; i < n * n; i++) { const r = rng.next(); px[i * 4 + 3] = r < 0.10 ? 150 : r < 0.22 ? 70 : 0; }
    ctx.putImageData(im, 0, 0);
    _ui_grainCv = cv;
    return cv;
}
/// CSS の text-shadow（計算済みの値）を [{c, x, y, b}] に
function _ui_shadows(ts) {
    if (!ts || ts === 'none') return [];
    const out = [];
    let depth = 0, cur = '';
    for (const ch of ts) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out.map(p => {
        const cm = /(rgba?\([^)]*\)|#[0-9a-f]{3,8})/i.exec(p);
        const nums = p.replace(cm ? cm[0] : '', '').match(/-?[\d.]+(?=px|\b)/g) || [];
        return { c: cm ? cm[0] : '#1b1b1b', x: parseFloat(nums[0]) || 0, y: parseFloat(nums[1]) || 0, b: parseFloat(nums[2]) || 0 };
    });
}
/// 仕上がったキャンバスを画像の URL にする（同じ中身は作り直さない）
const _ui_bkURL = new Map();
function _ui_toURL(key, cv, f) {
    cv.toBlob(b => {
        if (!b) return;
        // iPhone の Safari はキャンバスに使えるメモリの合計に上限があり、超えるとゲーム画面のキャンバスまで
        // 真っ白（背景色だけ）になる。使い終わったキャンバスはすぐ 0×0 にして、メモリを返す
        cv.width = 0; cv.height = 0;
        const u = URL.createObjectURL(b);
        // 覚えておく数は古い順に減らす（URL 自体は表示中の字が使っているかもしれないので消さない）
        if (_ui_bkURL.size > 600) { let n = 100; for (const k of _ui_bkURL.keys()) { _ui_bkURL.delete(k); if (--n <= 0) break; } }
        _ui_bkURL.set(key, u);
        // 画像を読み込み終えてから差し替える（読み込み中に字が消えて見えないように）
        const im = new Image();
        im.src = u;
        const go = () => f(u);
        if (im.decode) im.decode().then(go, go); else im.onload = im.onerror = go;
    }, 'image/png');
}
/// 重い作業は少しずつ（1 フレームに使う時間を決めて、残りは次に回す）
const _ui_jobs = [];
let _ui_jobOn = false;
function _ui_job(f) {
    _ui_jobs.push(f);
    if (_ui_jobOn) return;
    _ui_jobOn = true;
    const run = () => {
        const t0 = performance.now();
        while (_ui_jobs.length && performance.now() - t0 < 8) { try { _ui_jobs.shift()(); } catch (e) { } }
        if (_ui_jobs.length) setTimeout(run, 0); else _ui_jobOn = false;
    };
    setTimeout(run, 0);
}

/// まっすぐな線や図形を、文字と同じゆれ方で手描きの線にする（HandInk.metal）
/// ※すでにガタつかせてある枠（PenRect など）には使わない
/// ゆれた線が端で切れないよう、余白 m をとってからゆらし、外側は -m で戻す（大きさは変わらない）
const _UI_OUTER = new Set(['alignSelf', 'justifySelf', 'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'gridArea', 'translate', 'zIndex', 'order',
    'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight']);
const _UI_POS = new Set(['position', 'left', 'top', 'right', 'bottom']);
function penInk(v, amp = 0.8, wave = 7.5, wt = 0.35) {
    const m = amp * 2 + 2;
    let child = v, outer = {};
    if (suiIsEl(v)) {
        const st = v.props.style || {}, inner = {};
        let moved = false;
        // 絶対配置なら置き場所ごと入れ物に移す（中身は relative のまま＝中の絶対配置の基準は変わらない）
        const abs = st.position === 'absolute' || st.position === 'fixed';
        for (const k in st) {
            if (_UI_OUTER.has(k) || (abs && _UI_POS.has(k))) { outer[k] = st[k]; moved = true; } else inner[k] = st[k];
        }
        if (abs) inner.position = 'relative';
        if (moved) {
            const grow = (outer.alignSelf === 'stretch') || (outer.flex != null && !/^(none|0\b|0 )/.test(String(outer.flex))) || outer.flexGrow > 0;
            if (grow) { inner.alignSelf = 'stretch'; inner.flex = '1 1 auto'; }
        }
        // 幅の決まっていない div は、ゆらす入れ物いっぱいに広げる（SwiftUI の Rectangle などと同じ）
        if (v.type === 'div' && inner.width == null && inner.alignSelf == null) inner.alignSelf = 'stretch';
        child = Object.assign({}, v, { props: Object.assign({}, v.props, { style: inner }) });
    }
    // 中身が毎フレーム変わりうる部品（ゲージなど）なので、ここでは SVG フィルターをかけない
    // （iPhone の Safari では描き直しのたびにフィルターを計算し直して非常に重くなるため。文字とアイコンは画像にしてゆらしている）
    return h('div', {
        style: Object.assign({
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxSizing: 'content-box', minWidth: 0,
            padding: m, margin: -m,
        }, outer),
    }, child);
}

// ===== 手書き風の文字（自作）=====
// 字の形はくずさず（読みやすさ優先）、次のような「手で書いた感じ」を重ねる
// ・行がゆるやかに波打つ（1文字ずつバラバラではなく、なめらかに上下する）
// ・全体が少し右に傾く（手書きのクセ）＋1文字ずつほんの少し回る
// ・筆圧のムラ：1文字ずつ濃さが少し違う
// ・鉛筆のかすれ：インクに細かい白いツブを抜く
// ・大きめの字は、ペンでもう一度なぞったような薄い線
// 1文字ずつの置き場所は、実際に並べたあと（offsetLeft / offsetTop）で決める。行の折り返しはブラウザに任せる
let _ui_fontEpoch = 0;
try { if (document.fonts) document.fonts.addEventListener('loadingdone', () => { _ui_fontEpoch++; }); } catch (e) { }
const _ui_htFns = new Map();
// 行頭に来てはいけない字（前の字とくっつける）・行末に来てはいけない字（次の字とくっつける）
const _UI_NB_BEFORE = new Set(Array.from('、。，．,.・：；:;？！?!ー…‥」』）］｝〉》】〕”’)]}ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ々〜'));
const _UI_NB_AFTER = new Set(Array.from('「『（［｛〈《【〔“‘([{'));
const _UI_SKEW = -Math.atan(0.07) * 180 / Math.PI;   // CGAffineTransform(c: -0.07)：右に少し傾ける
function _ui_colA(col, a) {
    if (typeof col === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(col)) return withA(col, a);
    return 'color-mix(in srgb, ' + (col || 'currentColor') + ' ' + (a * 100).toFixed(1) + '%, transparent)';
}
function HandText(s, style, o) {
    o = o || {};
    const fs = parseFloat(style.fontSize) || 13;
    const lhh = fs * TX_NAT;   // 行の高さ（typographicBounds の高さ）
    // 字の線そのものを手書きのようにゆらす（HandInk.metal）。字の大きさに合わせて強さを決める
    const amp = Math.min(1.6, lhh * 0.034), wt = Math.min(0.55, lhh * 0.012);
    const fq = 1 / Math.max(6, lhh * 0.32);
    const seed = penHash(Math.trunc(Array.from(s).length * fs * 0.9 * 3 + lhh * 5) >>> 0) * 50;
    const ink = { amp, fq, seed, wt };
    // 字の並び（折り返してよい所で区切る）
    const kids = [];
    let cur = null, curLatin = false, glue = false;
    const flush = () => {
        if (!cur) return;
        if (cur.length === 1) kids.push(cur[0]);
        else kids.push(h('span', { class: 'hw' }, ...cur));
        cur = null;
    };
    for (const ch of Array.from(s)) {
        if (ch === '\n' || /\s/.test(ch)) { flush(); kids.push(ch); glue = false; curLatin = false; continue; }
        const latin = ch.codePointAt(0) < 0x2E80;
        const span = h('span', { class: 'hc' }, ch);
        if (cur && (glue || _UI_NB_BEFORE.has(ch) || (latin && curLatin))) cur.push(span);
        else { flush(); cur = [span]; }
        curLatin = latin;
        glue = _UI_NB_AFTER.has(ch);
    }
    flush();
    const col = style.color || null;
    const sig = [s, fs, col, style.letterSpacing, style.fontFamily, style.textAlign, style.whiteSpace, g.vw, g.vh, _ui_fontEpoch].join('\u0001');
    let ref = _ui_htFns.get(sig);
    if (!ref) {
        if (_ui_htFns.size > 3000) _ui_htFns.clear();
        ref = el => { if (el) vdEffects.push(() => { if (el.isConnected) _ui_htApply(el, fs, col, ink); }); };
        _ui_htFns.set(sig, ref);
    }
    return h('span', { key: o.key, class: 'tx ht', style: style },
        h('span', { class: 'hti', ref: ref }, ...kids));
}
/// 並んだ字の位置から、1文字ずつの変形・濃さ・なぞり跡を決める（HandTextRenderer.draw と同じ計算）
function _ui_htApply(el, fs, col, ink) {
    const cs = el.getElementsByClassName('hc'), n = cs.length;
    // 前に作った画像は外して、字を見える状態に戻す（中身が変わったときのため）
    el.__bk = (el.__bk || 0) + 1;
    _ui_bkOff(el);
    // 画面の更新で span は使い回される（前は1文字だった span が、今は「折り返さない字のまとまり」の入れ物になることがある）。
    // 前に付けた見た目が残ると中の字が見えなくなるので、中の span はすべて戻す
    const sps = el.getElementsByTagName('span');
    for (let i = 0; i < sps.length; i++) {
        const st = sps[i].style;
        st.visibility = ''; st.textShadow = '';
        if (!sps[i].classList.contains('hc')) { st.color = ''; st.transform = ''; st.opacity = ''; }
    }
    if (!n) return;
    const L = new Array(n), T = new Array(n), W = new Array(n), Hc = new Array(n);
    let ox = Infinity;
    // 字の位置はこの箱（.hti）の左上から測る（.hti は位置指定をしないので、同じ offsetParent からの差をとる）
    const bx = el.offsetLeft + el.clientLeft, by = el.offsetTop + el.clientTop;
    for (let i = 0; i < n; i++) { const c = cs[i]; L[i] = c.offsetLeft - bx; T[i] = c.offsetTop - by; W[i] = c.offsetWidth; Hc[i] = c.offsetHeight; if (L[i] < ox) ox = L[i]; }
    const oy = T[0], hh = fs * TX_NAT;
    const ecs = getComputedStyle(el);
    let base = '';
    { const ts = ecs.textShadow; if (ts && ts !== 'none') base = ts; }
    const hexCol = typeof col === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(col);
    const bake = [];   // 1文字ずつの [x, y, w, h, 字, dy, rot, op, 影]
    let i = 0, li = 0, a = 0;
    while (a < n) {
        // 行ごとに波の位置と、少し斜めに書いてしまう具合を変える
        let b = a + 1;
        while (b < n && Math.abs(T[b] - T[a]) < fs * 0.5) b++;
        let minL = Infinity, maxR = -Infinity;
        for (let j = a; j < b; j++) { minL = Math.min(minL, L[j]); maxR = Math.max(maxR, L[j] + W[j]); }
        li = (li + 1) >>> 0;
        const lrMin = minL - ox;
        const ph = penHash((Math.imul(li, 7919) + (Math.trunc(maxR - minL) >>> 0)) >>> 0) * 6.28;
        const tilt = penHash(Math.imul(li, 104729)) * 0.02;
        for (let j = a; j < b; j++) {
            i = (i + 1) >>> 0;
            const minX = L[j] - ox, minY = T[j] - oy, midX = minX + W[j] / 2;
            const k = (Math.imul(i, 2654435761) ^ (Math.trunc(minX * 7 + minY * 3) >>> 0)) >>> 0;
            const wave = Math.sin(midX / Math.max(14, hh * 1.6) + ph) * hh * 0.055;
            const dy = wave + (midX - lrMin) * tilt + penHash((k + 11) >>> 0) * hh * 0.025;
            const rot = penHash(k) * 4.5;   // ±2.25度
            const op = 0.84 + (penHash((k + 31) >>> 0) + 0.5) * 0.16;   // 筆圧のムラ
            const st = cs[j].style;
            // 傾き・ずれは画像の中だけで付ける（字に transform や opacity を付けると層が増えて iPhone で白く抜けるため）
            if (hexCol) st.color = withA(col, op);
            // なぞった跡：中くらい以上の字だけ（小さい字はにじむので付けない）
            const shb = [];   // 画像用：[dx, dy, 濃さ]
            if (hh >= 22) {
                const sh = [];
                // 大きい字は少し太くする（丸ゴシックは細いため）
                if (hh > 30) {
                    const o = Math.min(1.4, hh * 0.014);
                    sh.push(o.toFixed(2) + 'px 0 0 ' + _ui_colA(col, hexCol ? op : 1), (o * 0.5).toFixed(2) + 'px ' + (o * 0.6).toFixed(2) + 'px 0 ' + _ui_colA(col, hexCol ? op : 1));
                    shb.push([o, 0, 1], [o * 0.5, o * 0.6, 1]);
                }
                const ta = hh >= 30 ? 0.4 : 0.25;
                sh.push('0.6px -0.35px 0 ' + _ui_colA(col, (hexCol ? op : 1) * ta));
                shb.push([0.6, -0.35, ta]);
                if (base) sh.push(base);
                st.textShadow = sh.join(', ');
            }
            bake.push([L[j], T[j], W[j], Hc[j], cs[j].textContent, dy, rot, op, shb]);
        }
        a = b;
    }
    if (!ink) return;
    clearTimeout(el.__lt);
    if (!_ui_htLive(el)) { _ui_htBake(el, ecs, fs, col, ink, bake, base); return; }
    // 変わり終わった字（プロローグの文字送りなど）は、落ち着いてから画像にする。プレイ中の表示は変わり続けるのでしない
    const tok = el.__bk;
    el.__lt = setTimeout(() => {
        if (!el.isConnected || el.__bk !== tok || (typeof g !== 'undefined' && g.S === 'play')) return;
        el.__liveTo = 0; el.__chg = [];
        _ui_htBake(el, ecs, fs, col, ink, bake, base);
    }, 1500);
}
/// 字の画像を外す
function _ui_bkOff(el) {
    const st = el.style;
    if (!st.borderImageSource) return;
    st.borderImageSource = ''; st.borderImageSlice = ''; st.borderImageWidth = ''; st.borderImageOutset = ''; st.borderImageRepeat = '';
    st.borderStyle = ''; st.borderWidth = '';
}
/// しょっちゅう中身が変わる字（スコア・時間・残り数など）は画像にしない
/// （変わるたびに画像を作ると重く、iPhone ではメモリが足りなくなって画面が白くなる）
function _ui_htLive(el) {
    const t = performance.now(), tx = el.textContent;
    if (el.__ltx === tx) return t < (el.__liveTo || 0);
    const first = el.__ltx === undefined;
    el.__ltx = tx;
    if (first) return false;
    const hs = (el.__chg || []).filter(v => t - v < 6000);
    hs.push(t);
    el.__chg = hs;
    if (hs.length >= 2) el.__liveTo = t + 15000;
    return t < (el.__liveTo || 0);
}
/// 並べた字を 1 枚の SVG 画像（同じゆれのフィルター入り）にして、字の代わりに表示する
function _ui_htBake(el, ecs, fs, col, ink, bake, base) {
    const w = el.offsetWidth, hgt = el.offsetHeight;
    if (!(w > 0 && hgt > 0)) return;
    const fam = ecs.fontFamily, wgt = ecs.fontWeight;
    const color = col || ecs.color;
    const K = _ui_imgScale();
    const bs = _ui_shadows(base);
    let ext = 0;
    for (const q of bs) ext = Math.max(ext, Math.abs(q.x) + q.b * 1.5, Math.abs(q.y) + q.b * 1.5);
    const pad = Math.ceil((ink.amp + ink.wt) * 2 + 3 + fs * 0.2 + ext);
    const key = [K, w, hgt, fam, wgt, fs, color, base, ink.amp, ink.fq, ink.seed, ink.wt, JSON.stringify(bake)].join('|');
    const tok = el.__bk;
    const show = (url) => {
        if (el.__bk !== tok || !el.isConnected) return;
        // 画像は border-image で、箱の外へ pad だけはみ出して描く（層を作らない・並びも変えない）
        const st = el.style;
        st.borderStyle = 'solid'; st.borderWidth = '0';
        st.borderImageSource = 'url("' + url + '")';
        st.borderImageSlice = '0 fill'; st.borderImageWidth = '0';
        st.borderImageOutset = pad + 'px'; st.borderImageRepeat = 'stretch';
        const cs = el.getElementsByClassName('hc');
        for (let i = 0; i < cs.length; i++) cs[i].style.visibility = 'hidden';
    };
    const have = _ui_bkURL.get(key);
    if (have) { show(have); return; }
    _ui_job(() => {
        if (el.__bk !== tok || !el.isConnected) return;
        const W = Math.ceil((w + pad * 2) * K), H = Math.ceil((hgt + pad * 2) * K);
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d');
        // 字の上端から基準線までの長さ（ボックスの中で字は上下中央）
        ctx.font = wgt + ' ' + fs + 'px ' + fam;
        const mt = ctx.measureText('角Ag');
        const asc = mt.fontBoundingBoxAscent != null ? mt.fontBoundingBoxAscent : fs * 0.88;
        const des = mt.fontBoundingBoxDescent != null ? mt.fontBoundingBoxDescent : fs * 0.12;
        ctx.fillStyle = color;
        ctx.textBaseline = 'alphabetic';
        // HandTextRenderer と同じ順に描く：字 → なぞった跡 → 太らせる分
        for (const c of bake) {
            const [x, y, cw, ch, tx, dy, rot, op, shb] = c;
            const ox = x + cw / 2, oy = y + ch / 2;
            const by = y + (ch - (asc + des)) / 2 + asc;
            ctx.setTransform(K, 0, 0, K, pad * K, pad * K);
            ctx.translate(ox, oy + dy);
            ctx.rotate(rot * Math.PI / 180);
            ctx.transform(1, 0, -0.07, 1, 0, 0);
            ctx.translate(-ox, -oy);
            ctx.globalAlpha = op;
            ctx.fillText(tx, x, by);
            for (const q of shb) {
                ctx.globalAlpha = op * q[2];
                ctx.fillText(tx, x + q[0], by + q[1]);
            }
        }
        // 鉛筆のかすれ：書いた字から細かいツブを抜く
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 0.7;
        ctx.globalCompositeOperation = 'destination-out';
        ctx.imageSmoothingEnabled = true;   // アプリの tiledImage と同じく、ツブはなめらかに広げて描く
        const pat = ctx.createPattern(_ui_grain(), 'repeat');
        if (pat && pat.setTransform) pat.setTransform(new DOMMatrix().translate(pad * K, pad * K).scale(K));   // アプリの画面と見比べて、ツブ 1 個 ＝ 1 ポイント
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        // 線そのものをゆらす（HandInk.metal）
        _ui_handInk(cv, K, pad, ink.amp, ink.fq, ink.seed, ink.wt);
        let fin = cv;
        if (bs.length) {
            // 親から受け継いだ影（glow など）は、ゆらした字の外に付ける（アプリの .shadow と同じ順）
            fin = document.createElement('canvas');
            fin.width = W; fin.height = H;
            const f2 = fin.getContext('2d');
            const FAR = W + H + 100;
            for (let i = bs.length - 1; i >= 0; i--) {
                const q = bs[i];
                f2.shadowColor = q.c; f2.shadowBlur = q.b * K; f2.shadowOffsetX = q.x * K + FAR; f2.shadowOffsetY = q.y * K;
                f2.drawImage(cv, -FAR, 0);
            }
            f2.shadowColor = 'transparent'; f2.shadowBlur = 0; f2.shadowOffsetX = 0; f2.shadowOffsetY = 0;
            f2.drawImage(cv, 0, 0);
        }
        if (fin !== cv) { const c0 = cv; _ui_toURL(key, fin, show); c0.width = 0; c0.height = 0; }
        else _ui_toURL(key, fin, show);
    });
}
let _ui_bctx = null;
function _ui_measureCtx() { if (!_ui_bctx) _ui_bctx = document.createElement("canvas").getContext("2d"); return _ui_bctx; }

// ===== 紙 =====
/// 画面全体に重ねる紙の質感（掛け算で重ねるので、下の絵の色はほぼそのまま）
function PaperOverlay() {
    const R = Math.max(g.vw, g.vh) * 0.62;
    const full = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 };
    return h('div', { class: 'paper', style: Object.assign({ pointerEvents: 'none', mixBlendMode: 'multiply' }, full) },
        h('div', { style: Object.assign({ backgroundImage: 'url(' + Paper.tileURL() + ')', backgroundSize: '80px 80px', backgroundRepeat: 'repeat' }, full) }),
        h('div', { style: Object.assign({ background: 'radial-gradient(circle ' + R + 'px at 50% 50%, rgba(90,70,40,0) 0px, rgba(90,70,40,0) ' + (R / 2) + 'px, rgba(90,70,40,0.15) ' + R + 'px)' }, full) }));
}
