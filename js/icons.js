'use strict';
// Icons.swift の写し

// 元の IC（SVGアイコン）をそのまま記述し、自前のパーサで CGPath に変換して描く
// IEl：{ t: 'path', d, f }（f = false は fill="none"）／{ t: 'circle', cx, cy, r, f, ds }／{ t: 'rect', x, y, w, h }
const IEl = {
    path: (d, f) => ({ t: 'path', d, f }),
    circle: (cx, cy, r, f, ds) => ({ t: 'circle', cx, cy, r, f, ds }),
    rect: (x, y, w, h) => ({ t: 'rect', x, y, w, h }),
};
const IC = (() => {
    const P = IEl.path, C = IEl.circle, Rc = IEl.rect;
    const m = {
        dmg: [P('M12 2l2.2 5.6L20 6l-3 5 5 1.5-5.3 1.6L17 20l-5-3-5 3 .3-5.9L2 12.5 7 11 4 6l5.8 1.6z', true)],
        rate: [P('M13 2L4 14h6l-1 8 9-12h-6z', true)],
        multi: [P('M12 3v18M12 3l-3 4M12 3l3 4M5 6v6a4 4 0 0 0 4 4M19 6v6a4 4 0 0 1-4 4', false)],
        pierce: [C(12, 12, 5, true, false), P('M2 12h20M18 8l4 4-4 4', false)],
        spd: [P('M12 2c4 3 5 8 4 13H8c-1-5 0-10 4-13zM8 15l-3 4 4-1M16 15l3 4-4-1', true), C(12, 9, 1.8, true, false)],
        mag: [P('M5 3v8a7 7 0 0 0 14 0V3h-4v8a3 3 0 0 1-6 0V3z', true), P('M5 7h4M15 7h4', false)],
        hp: [P('M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z', true), P('M12 8v6M9 11h6', false)],
        reg: [P('M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z', true), P('M7 12h3l1.5-3 2 5 1.5-2h2', false)],
        dc: [P('M3 8h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 18h8', false)],
        nova: [C(12, 12, 3.5, true, false), C(12, 12, 8, false, false), P('M12 1v3M12 20v3M1 12h3M20 12h3', false)],
        heart: [P('M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z', true)],
        star: [P('M12 2l3 7 7 .6-5.4 4.7 1.7 7.2L12 17.7 5.7 21.5l1.7-7.2L2 9.6 9 9z', true)],
        spread: [P('M12 20V4M12 20L4 7M12 20L20 7', false)],
        rail: [P('M3 12h18M16 7l5 5-5 5', false), Rc(3, 9, 8, 6)],
        rear: [Rc(7, 5, 10, 10), P('M12 15v7', false)],
        mine: [Rc(6, 6, 12, 12), C(12, 12, 2, true, false), P('M12 2v4M12 18v4M2 12h4M18 12h4', false)],
        boost: [P('M4 11l8-8 8 8M4 20l8-8 8 8', false)],
        armor: [Rc(4, 9, 16, 6), P('M4 5h16M4 19h16', false)],
        side: [Rc(8, 8, 8, 8), P('M8 12H2M16 12h6', false)],
        cannon: [Rc(6, 9, 12, 6), P('M18 12h4', false)],
        bp: [Rc(4, 3, 16, 18), P('M8 8h8M8 12h8M8 16h5', false)],
        homing: [P('M4 18c0-8 6-12 14-12M14 3l4 3-4 3', false)],
        drone: [Rc(9, 9, 6, 6), C(12, 12, 9, false, true)],
        turret: [Rc(5, 12, 14, 8), Rc(10, 5, 4, 7)],
        crit: [P('M12 2l2 7h7l-5.5 4 2 7-5.5-4.2L6.5 20l2-7L3 9h7z', false)],
        xpg: [P('M12 4v16M5 11l7-7 7 7', false)],
        th: [P('M12 3l9 16H3z', true)],
        flame: [P('M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3 2-5 1 1 1 2 2 2 0-3 0-5 1-7z', false)],
        chain: [P('M13 2L5 13h6l-2 9 9-12h-6z', false), C(19, 5, 2, true, false)],
        barrier: [P('M4 6h16v8c0 3-4 6-8 7-4-1-8-4-8-7z', false)],
        pulse: [C(12, 12, 3, true, false), C(12, 12, 7, false, false), C(12, 12, 10.5, false, false)],
        bsp: [P('M4 12h12M12 6l6 6-6 6', false)],
        lk: [P('M12 3l3 6 6 1-4.5 4.5L18 21l-6-3-6 3 1.5-6.5L3 10l6-1z', false)],
    };
    m.magnet = m.mag; m.vp = m.reg; m.dsh = m.dc; m.bmc = m.nova;
    return m;
})();

// ===== SVG path パーサ =====
// CGMutablePath の代わりに、命令の配列 [['M',x,y], ['L',x,y], ['C',x1,y1,x2,y2,x,y], ['Z']] を作る。
// そこから SVG の d 文字列（IconView）と Path2D（drawIcon）を作るので、どちらも Swift と同じ形（円弧はベジェ近似）になる
const SVGPath = {
    cache: {},
    parse(d) {
        const c0 = SVGPath.cache[d];
        if (c0) return c0;
        const p = [];
        const toks = [];
        const chars = Array.from(d);
        let k = 0;
        const isLetter = ch => /[A-Za-z]/.test(ch), isNumber = ch => /[0-9]/.test(ch);
        while (k < chars.length) {
            const c = chars[k];
            if (isLetter(c) && c !== 'e') { toks.push({ cmd: c }); k += 1; continue; }
            if (c === ' ' || c === ',') { k += 1; continue; }
            let s = '';
            let seenDot = false, seenE = false;
            const k0 = k;
            if (c === '-' || c === '+') { s += c; k += 1; }
            while (k < chars.length) {
                const ch = chars[k];
                if (isNumber(ch)) { s += ch; k += 1; }
                else if (ch === '.' && !seenDot && !seenE) { seenDot = true; s += ch; k += 1; }
                else if (ch === 'e' && !seenE) { seenE = true; s += ch; k += 1; if (k < chars.length && (chars[k] === '-' || chars[k] === '+')) { s += chars[k]; k += 1; } }
                else break;
            }
            if (k === k0) k += 1;   // ウェブ版だけ：知らない文字で止まらないように
            const v = Number(s);
            toks.push(s === '' || isNaN(v) ? 0 : v);
        }
        let cmd = 'M';
        let cx = 0, cy = 0, sx = 0, sy = 0, lcx = 0, lcy = 0;
        let idx = 0;
        const num = () => { const v = typeof toks[idx] === 'number' ? toks[idx] : 0; idx += 1; return v; };
        const flag = () => num() !== 0;
        let prevCmd = ' ';
        while (idx < toks.length) {
            if (typeof toks[idx] === 'object') { cmd = toks[idx].cmd; idx += 1; }
            const rel = cmd === cmd.toLowerCase();
            switch (cmd.toUpperCase()) {
                case 'M': {
                    let x = num(), y = num(); if (rel) { x += cx; y += cy; }
                    p.push(['M', x, y]); cx = x; cy = y; sx = x; sy = y;
                    cmd = rel ? 'l' : 'L';
                    break;
                }
                case 'L': {
                    let x = num(), y = num(); if (rel) { x += cx; y += cy; }
                    p.push(['L', x, y]); cx = x; cy = y;
                    break;
                }
                case 'H': {
                    let x = num(); if (rel) x += cx;
                    p.push(['L', x, cy]); cx = x;
                    break;
                }
                case 'V': {
                    let y = num(); if (rel) y += cy;
                    p.push(['L', cx, y]); cy = y;
                    break;
                }
                case 'C': {
                    let x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
                    if (rel) { x1 += cx; y1 += cy; x2 += cx; y2 += cy; x += cx; y += cy; }
                    p.push(['C', x1, y1, x2, y2, x, y]);
                    lcx = x2; lcy = y2; cx = x; cy = y;
                    break;
                }
                case 'S': {
                    let x2 = num(), y2 = num(), x = num(), y = num();
                    if (rel) { x2 += cx; y2 += cy; x += cx; y += cy; }
                    const pc = prevCmd.toUpperCase();
                    const x1 = (pc === 'C' || pc === 'S') ? 2 * cx - lcx : cx;
                    const y1 = (pc === 'C' || pc === 'S') ? 2 * cy - lcy : cy;
                    p.push(['C', x1, y1, x2, y2, x, y]);
                    lcx = x2; lcy = y2; cx = x; cy = y;
                    break;
                }
                case 'A': {
                    const rx = num(), ry = num(), rot = num(), la = flag(), sw = flag();
                    let x = num(), y = num(); if (rel) { x += cx; y += cy; }
                    SVGPath.arc(p, cx, cy, rx, ry, rot, la, sw, x, y); cx = x; cy = y;
                    break;
                }
                case 'Z':
                    p.push(['Z']); cx = sx; cy = sy;
                    break;
                default: idx += 1;
            }
            prevCmd = cmd;
        }
        SVGPath.cache[d] = p;
        return p;
    },
    // SVG の円弧（端点表現）→ ベジェ
    arc(p, x1, y1, rx0, ry0, phiDeg, fa, fs, x2, y2) {
        let rx = Math.abs(rx0), ry = Math.abs(ry0);
        if (rx === 0 || ry === 0) { p.push(['L', x2, y2]); return; }
        const phi = phiDeg * Math.PI / 180, cp = Math.cos(phi), sp = Math.sin(phi);
        const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
        const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
        const lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry);
        if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
        const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
        const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
        let co = Math.sqrt(Math.max(0, num / den));
        if (fa === fs) co = -co;
        const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
        const ccx = cp * cxp - sp * cyp + (x1 + x2) / 2, ccy = sp * cxp + cp * cyp + (y1 + y2) / 2;
        const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
        const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
        let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
        if (!fs && dt > 0) dt -= TAU; else if (fs && dt < 0) dt += TAU;
        const segs = Math.max(1, Math.trunc(Math.ceil(Math.abs(dt) / (Math.PI / 2))));
        const delta = dt / segs;
        const kk = 4.0 / 3.0 * Math.tan(delta / 4);
        let t = t1;
        const tf = q => { const xx = q[0] * rx, yy = q[1] * ry; return [cp * xx - sp * yy + ccx, sp * xx + cp * yy + ccy]; };
        for (let i = 0; i < segs; i++) {
            const c1 = Math.cos(t), s1 = Math.sin(t), c2 = Math.cos(t + delta), s2 = Math.sin(t + delta);
            const e1 = tf([c1 - kk * s1, s1 + kk * c1]), e2 = tf([c2 + kk * s2, s2 - kk * c2]), e3 = tf([c2, s2]);
            p.push(['C', e1[0], e1[1], e2[0], e2[1], e3[0], e3[1]]);
            t += delta;
        }
    },
    /// 命令の配列 → SVG の d 文字列
    toD(ops) {
        let s = '';
        for (const o of ops) s += o[0] + (o.length > 1 ? o.slice(1).map(v => +v.toFixed(4)).join(' ') : '');
        return s;
    },
    /// 命令の配列 → Path2D
    toPath2D(ops) {
        const p = new Path2D();
        for (const o of ops) {
            if (o[0] === 'M') p.moveTo(o[1], o[2]);
            else if (o[0] === 'L') p.lineTo(o[1], o[2]);
            else if (o[0] === 'C') p.bezierCurveTo(o[1], o[2], o[3], o[4], o[5], o[6]);
            else p.closePath();
        }
        return p;
    },
};

// CGPath(ellipseIn:) は右端から始まり、（UIKit の座標で）上 → 左 → 下 の向きに回る
const _ic_p2d = {};
function _ic_path2D(el) {
    if (el.t === 'path') return _ic_p2d[el.d] || (_ic_p2d[el.d] = SVGPath.toPath2D(SVGPath.parse(el.d)));
    const p = new Path2D();
    if (el.t === 'circle') { p.moveTo(el.cx + el.r, el.cy); p.arc(el.cx, el.cy, el.r, 0, TAU, true); p.closePath(); }
    else p.rect(el.x, el.y, el.w, el.h);
    return p;
}
function _ic_d(el) {
    if (el.t === 'path') return SVGPath.toD(SVGPath.parse(el.d));
    if (el.t === 'circle') {
        const { cx, cy, r } = el;
        return 'M' + (cx + r) + ' ' + cy + 'A' + r + ' ' + r + ' 0 1 0 ' + (cx - r) + ' ' + cy + 'A' + r + ' ' + r + ' 0 1 0 ' + (cx + r) + ' ' + cy + 'Z';
    }
    return 'M' + el.x + ' ' + el.y + 'H' + (el.x + el.w) + 'V' + (el.y + el.h) + 'H' + el.x + 'Z';
}
/// col.copy(alpha:) と同じ（不透明度を置きかえる）
function _ic_copyAlpha(col, a) {
    if (col[0] === '#') { const c = hexRGBA(col); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
    const m = /rgba?\(([^)]*)\)/.exec(col);
    if (m) { const v = m[1].split(',').map(s => parseFloat(s)); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + a + ')'; }
    return col;
}

/// ico(k,c,z) と同じ見た目を CGContext に描く（viewBox -5 -5 34 34）
/// c は CanvasRenderingContext2D。原点 (0,0) から size 四方に描く（Swift と同じ引数）
function drawIcon(ctx, k, col, size) {
    ctx.save();
    const s = size / 34;
    ctx.scale(s, s);
    ctx.translate(5, 5);
    ctx.fillStyle = '#1b1b1b';
    ctx.fillRect(-4, -4, 32, 32);
    ctx.lineWidth = 1.7;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const fillC = _ic_copyAlpha(col, 0.28);
    for (const el of IC[k] || []) {
        const path = _ic_path2D(el);
        const fill = el.t === 'rect' ? true : el.f;
        const dashed = el.t === 'circle' && el.ds;
        if (fill) { ctx.fillStyle = fillC; ctx.fill(path); }
        ctx.strokeStyle = col;
        if (dashed) { ctx.setLineDash([3, 3]); ctx.lineDashOffset = 0; }
        ctx.stroke(path);
        if (dashed) ctx.setLineDash([]);
    }
    ctx.restore();
}

/// アイコン（部品）。SVG で drawIcon と同じものを描き、手描き風のゆれ（penInk）を付ける
function IconView(props) {
    const k = props.k, color = props.color || '#efeee6', size = props.size;
    const fillC = _ic_copyAlpha(color, 0.28);
    const kids = [h('rect', { x: -4, y: -4, width: 32, height: 32, fill: '#1b1b1b' })];
    for (const el of IC[k] || []) {
        const fill = el.t === 'rect' ? true : el.f;
        const dashed = el.t === 'circle' && el.ds;
        kids.push(h('path', {
            d: _ic_d(el), fill: fill ? fillC : 'none', stroke: color,
            'stroke-dasharray': dashed ? '3 3' : null,
        }));
    }
    const v = h('svg', {
        width: size, height: size, viewBox: '-5 -5 34 34',
        'stroke-width': 1.7, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
        style: { display: 'block', width: size, height: size, flexShrink: 0, overflow: 'hidden' },
    }, ...kids);
    if (!(typeof PENON !== 'undefined' && PENON) || typeof _ui_handInk !== 'function') return v;
    // 手描きのゆれ（penInk と同じ値）を入れた画像にする（ゆれは最初の 1 回だけ計算するので軽い）
    const amp = Math.min(1.0, size * 0.018), m = amp * 2 + 2;
    const url = _ic_url(k, color, size, amp, m);
    return h('img', {
        src: url, width: size + m * 2, height: size + m * 2, alt: '', draggable: 'false',
        style: { display: 'block', width: size + m * 2, height: size + m * 2, margin: -m, flexShrink: 0, pointerEvents: 'none' },
    });
}
const _ic_urls = new Map();
function _ic_url(k, color, size, amp, m) {
    const K = _ui_imgScale();
    const key = k + '|' + color + '|' + size + '|' + K;
    let u = _ic_urls.get(key);
    if (u) return u;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((size + m * 2) * K); cv.height = Math.ceil((size + m * 2) * K);
    const ctx = cv.getContext('2d');
    ctx.setTransform(K, 0, 0, K, m * K, m * K);
    ctx.beginPath(); ctx.rect(0, 0, size, size); ctx.clip();   // 元の SVG は overflow: hidden
    drawIcon(ctx, k, color, size);
    _ui_handInk(cv, K, m, amp, 1 / 7.5, 13, amp * 0.35);
    u = cv.toDataURL('image/png');
    cv.width = 0; cv.height = 0;   // iPhone の Safari のキャンバス用メモリをすぐ返す
    if (_ic_urls.size > 400) _ic_urls.clear();
    _ic_urls.set(key, u);
    return u;
}
