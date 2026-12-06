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
    // feTurbulence（fractalNoise 2 オクターブ）の値のばらつきは、シェーダーの値ノイズの半分ほど → scale は 3〜4×amp で同じくらいのゆれ（見比べて 3 に）
    const S = 3 * amp;
    let s = '';
    let src = 'SourceGraphic';
    if (grain) {
        // かすれのツブは画像（feImage + feTile）ではなく細かいノイズで作る（Safari では画像のタイルで字が消えることがあるため）
        // ノイズの明るい所（2割ほど）を 0.7 の濃さで抜く＝PenGrain と同じくらいの量
        s += '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="' + (seed + 7) + '" result="gn"/>'
            + '<feColorMatrix in="gn" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  5.6 0 0 0 -3.2" result="ga"/>'
            + '<feComposite in="SourceGraphic" in2="ga" operator="out" result="src"/>';
        src = 'src';
    }
    s += '<feTurbulence type="fractalNoise" baseFrequency="' + freq + '" numOctaves="2" seed="' + seed + '" result="n"/>'
        + '<feDisplacementMap in="' + src + '" in2="n" scale="' + S + '" xChannelSelector="R" yChannelSelector="G" result="d"/>';
    if (wt >= 0.2) {
        // 筆圧：smoothstep(0.3, 0.95, t) の所だけ太らせる（ノイズの値 0.5〜0.75 を 0〜1 に）
        s += '<feMorphology in="d" operator="dilate" radius="' + wt + '" result="m"/>'
            + '<feTurbulence type="fractalNoise" baseFrequency="' + (Math.round(freq * 1.1 * 1000) / 1000) + '" numOctaves="1" seed="' + (seed + 40) + '" result="t"/>'
            + '<feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  4 0 0 0 -2" result="mk"/>'
            + '<feComposite in="m" in2="mk" operator="in" result="mm"/>'
            + '<feMerge><feMergeNode in="d"/><feMergeNode in="mm"/></feMerge>';
    }
    const reg = grain ? ' x="-20%" y="-40%" width="140%" height="180%"' : ' x="-10%" y="-10%" width="120%" height="120%"';
    const tmp = document.createElementNS(VD_SVGNS, 'svg');
    tmp.innerHTML = '<filter xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" id="' + id + '"' + reg + ' color-interpolation-filters="sRGB">' + s + '</filter>';
    const f = tmp.firstChild;
    if (f) _ui_svgDefs().appendChild(f);
    return id;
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
    const on = PENON;
    return h('div', {
        style: Object.assign({
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxSizing: 'content-box', minWidth: 0,
            padding: m, margin: -m, filter: on ? 'url(#' + _ui_inkFilter(amp, 1 / wave, 13, amp * wt, false) + ')' : 'none',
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
    const fid = _ui_inkFilter(amp, fq, seed, wt, true);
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
        ref = el => { if (el) vdEffects.push(() => { if (el.isConnected) _ui_htApply(el, fs, col); }); };
        _ui_htFns.set(sig, ref);
    }
    return h('span', { key: o.key, class: 'tx ht', style: style },
        h('span', { class: 'hti', ref: ref, style: { filter: 'url(#' + fid + ')' } }, ...kids));
}
/// 並んだ字の位置から、1文字ずつの変形・濃さ・なぞり跡を決める（HandTextRenderer.draw と同じ計算）
function _ui_htApply(el, fs, col) {
    const cs = el.getElementsByClassName('hc'), n = cs.length;
    if (!n) return;
    const L = new Array(n), T = new Array(n), W = new Array(n);
    let ox = Infinity;
    for (let i = 0; i < n; i++) { const c = cs[i]; L[i] = c.offsetLeft; T[i] = c.offsetTop; W[i] = c.offsetWidth; if (L[i] < ox) ox = L[i]; }
    const oy = T[0], hh = fs * TX_NAT;
    let base = '';
    if (hh >= 22) { const ts = getComputedStyle(el).textShadow; if (ts && ts !== 'none') base = ts; }
    const hexCol = typeof col === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(col);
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
            st.transform = 'translateY(' + dy.toFixed(2) + 'px) rotate(' + rot.toFixed(2) + 'deg) skewX(' + _UI_SKEW.toFixed(3) + 'deg)';
            if (hexCol) st.color = withA(col, op); else st.opacity = op.toFixed(3);
            // なぞった跡：中くらい以上の字だけ（小さい字はにじむので付けない）
            if (hh >= 22) {
                const sh = [];
                // 大きい字は少し太くする（丸ゴシックは細いため）
                if (hh > 30) {
                    const o = Math.min(1.4, hh * 0.014);
                    sh.push(o.toFixed(2) + 'px 0 0 ' + _ui_colA(col, hexCol ? op : 1), (o * 0.5).toFixed(2) + 'px ' + (o * 0.6).toFixed(2) + 'px 0 ' + _ui_colA(col, hexCol ? op : 1));
                }
                sh.push('0.6px -0.35px 0 ' + _ui_colA(col, (hexCol ? op : 1) * (hh >= 30 ? 0.4 : 0.25)));
                if (base) sh.push(base);
                st.textShadow = sh.join(', ');
            }
        }
        a = b;
    }
}

// ===== 紙 =====
/// 画面全体に重ねる紙の質感（掛け算で重ねるので、下の絵の色はほぼそのまま）
function PaperOverlay() {
    const R = Math.max(g.vw, g.vh) * 0.62;
    const full = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 };
    return h('div', { class: 'paper', style: Object.assign({ pointerEvents: 'none', mixBlendMode: 'multiply' }, full) },
        h('div', { style: Object.assign({ backgroundImage: 'url(' + Paper.tileURL() + ')', backgroundSize: '80px 80px', backgroundRepeat: 'repeat' }, full) }),
        h('div', { style: Object.assign({ background: 'radial-gradient(circle ' + R + 'px at 50% 50%, rgba(90,70,40,0) 0px, rgba(90,70,40,0) ' + (R / 2) + 'px, rgba(90,70,40,0.15) ' + R + 'px)' }, full) }));
}
