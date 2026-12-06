'use strict';
// Pen.swift の写し（描画の部分だけ。HandTextRenderer / PenInk / PenTextMod / PaperOverlay は ui.js）

// ===== 手描きノート風（すべて自作。外部のフォントや画像は使わない）=====
// ・線：少しガタつかせ、1秒に8回ほど描き直して鉛筆で描いたように震わせる（Renderer 側）
// ・塗り：ベタ塗りに斜線と鉛筆の縁取りを重ねる（Renderer 側）
// ・紙：ザラザラした紙の質感と、端が少し暗くなる影を全体に重ねる
// ・文字：内蔵の丸ゴシックを、1文字ずつ少し傾け・ずらし・大きさを変えて手書きのように見せる

/// 手描き風が有効か
Object.defineProperty(globalThis, 'PENON', {
    get: () => !!(typeof Game !== 'undefined' && Game.shared && Game.shared.PEN === 1),
    configurable: true,
});

/// 整数から -0.5〜0.5 のばらつきを作る（同じ数からは必ず同じ値）
function penHash(n0) {
    let n = n0 >>> 0;
    n = Math.imul(n ^ (n >>> 16), 0x7feb352d) >>> 0;
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b) >>> 0;
    n = (n ^ (n >>> 16)) >>> 0;
    return n / 4294967296 - 0.5;
}

/// ガタついた四角の輪郭（UI用。大きさから形が決まるので、描き直しても震えない）
/// 返り値は点の配列 [{x, y}, ...]（閉じた形として使う）
function penRectPath(x, y, w, h, seed = 0, j = 1.2) {
    let k = (Math.imul(seed >>> 0, 977) + (Math.trunc(w * 13 + h * 7) >>> 0)) >>> 0;
    function n() { k = (k + 1) >>> 0; return penHash(Math.imul(k, 2654435761)); }
    const pts = [{ x: x, y: y }, { x: x + w, y: y }, { x: x + w, y: y + h }, { x: x, y: y + h }];
    const jj = Math.min(j, Math.min(w, h) * 0.08 + 0.3);
    const q = [];
    for (let i = 0; i < 4; i++) {
        const a = pts[i], b = pts[(i + 1) % 4];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.max(1, hyp(dx, dy)), nx = -dy / d, ny = dx / d;
        const m = Math.max(1, Math.trunc(d / 40)), bow = n() * jj * 2;
        for (let s = 0; s < m; s++) {
            const t = s / m, ww = (s === 0 ? n() * jj : n() * jj * 0.8) + bow * Math.sin(t * Math.PI);
            q.push({ x: a.x + dx * t + nx * ww, y: a.y + dy * t + ny * ww });
        }
    }
    return q;
}
/// 点の配列 → SVG の d 文字列（閉じる）
function penPathD(pts) {
    if (!pts || !pts.length) return '';
    let s = 'M' + pts[0].x.toFixed(2) + ' ' + pts[0].y.toFixed(2);
    for (let i = 1; i < pts.length; i++) s += 'L' + pts[i].x.toFixed(2) + ' ' + pts[i].y.toFixed(2);
    return s + 'Z';
}
/// 点の配列 → Path2D（閉じる）
function penPath2D(pts) {
    const p = new Path2D();
    if (!pts || !pts.length) return p;
    p.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i].x, pts[i].y);
    p.closePath();
    return p;
}

// ===== 紙 =====
const Paper = {
    _url: null,
    /// 160px 四方の紙のザラザラ（繊維の筋と小さなシミ入り）。並べて敷き詰める
    /// （元は UIImage の scale 2 ＝ 表示は 80px 四方）
    tileURL() {
        if (Paper._url) return Paper._url;
        const n = 160;
        const rng = new SRng(20261205);
        const cv = document.createElement('canvas');
        cv.width = n; cv.height = n;
        const ctx = cv.getContext('2d');
        const im = ctx.createImageData(n, n), px = im.data;
        for (let i = 0; i < n * n; i++) {
            const v = 239 + Math.trunc(rng.next() * 16), sp = rng.next() < 0.035 ? -16 : 0;
            px[i * 4] = Math.trunc(cl(v + sp, 0, 255));
            px[i * 4 + 1] = Math.trunc(cl(v + sp - 2, 0, 255));
            px[i * 4 + 2] = Math.trunc(cl(v + sp - 6, 0, 255));
            px[i * 4 + 3] = 255;
        }
        ctx.putImageData(im, 0, 0);
        // CGContext（ビットマップ）は原点が左下・上向き。同じ位置に描くため上下を反転する
        ctx.setTransform(1, 0, 0, -1, 0, n);
        ctx.strokeStyle = 'rgba(120,105,85,0.11)';
        ctx.lineWidth = 0.7;
        for (let k = 0; k < 70; k++) {
            const a = rng.next() * TAU, x = rng.next() * n, y = rng.next() * n, l = 3 + rng.next() * 7;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
        }
        Paper._url = cv.toDataURL('image/png');
        return Paper._url;
    },
};

// ===== 手書き風の文字（自作）=====
// 字の形はくずさず（読みやすさ優先）、次のような「手で書いた感じ」を重ねる
// ・行がゆるやかに波打つ（1文字ずつバラバラではなく、なめらかに上下する）
// ・全体が少し右に傾く（手書きのクセ）＋1文字ずつほんの少し回る
// ・筆圧のムラ：1文字ずつ濃さが少し違う
// ・鉛筆のかすれ：インクに細かい白いツブを抜く
// ・大きめの字は、ペンでもう一度なぞったような薄い線
const PenGrain = {
    _url: null,
    /// 鉛筆のかすれ用のツブ（透明な所が多く、ところどころ不透明な点）
    /// （元は scale 2 の画像 ＝ 64px を表示 32px 四方）
    url() {
        if (PenGrain._url) return PenGrain._url;
        const n = 64;
        const rng = new SRng(77031);
        const cv = document.createElement('canvas');
        cv.width = n; cv.height = n;
        const ctx = cv.getContext('2d');
        const im = ctx.createImageData(n, n), px = im.data;
        for (let i = 0; i < n * n; i++) {
            const r = rng.next();
            const a = r < 0.10 ? 150 : r < 0.22 ? 70 : 0;
            px[i * 4] = 0; px[i * 4 + 1] = 0; px[i * 4 + 2] = 0; px[i * 4 + 3] = a;
        }
        ctx.putImageData(im, 0, 0);
        PenGrain._url = cv.toDataURL('image/png');
        return PenGrain._url;
    },
};
