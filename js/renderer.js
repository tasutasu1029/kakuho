'use strict';
// Renderer.swift の写し（CGContext → CanvasRenderingContext2D）

// ===== CGContext のふるまいをキャンバスで再現する入れ物 =====
// ・CG の「今の道（path）」は fillPath / strokePath で消費される。キャンバスは消えないので、道を Path2D で持ち、塗ったら新しくする
// ・CG は c.path で今の道を取り出せる（sp で使う）→ Path2D をそのまま返す
// ・道は作った時点の座標系のまま塗られる（このファイルでは、道を作っている途中で座標変換を変える所はない）
class _RdCG {
    constructor(ctx) { this.x = ctx; this.p = new Path2D(); this.empty = true; }
    get path() { return this.empty ? null : this.p; }
    _np() { this.p = new Path2D(); this.empty = true; }
    move(x, y) { this.p.moveTo(x, y); this.empty = false; }
    addLine(x, y) { this.p.lineTo(x, y); this.empty = false; }
    closePath() { if (!this.empty) this.p.closePath(); }
    /// clockwise: false（CG）＝ キャンバスの anticlockwise: false
    addArc(cx, cy, r, a0, a1, clockwise) { this.p.arc(cx, cy, r, a0, a1, clockwise); this.empty = false; }
    addPath(p) { this.p.addPath(p); this.empty = false; }
    fillPath() { if (!this.empty) this.x.fill(this.p); this._np(); }
    strokePath() { if (!this.empty) this.x.stroke(this.p); this._np(); }
    /// drawPath(using: .fillStroke)
    fillStrokePath() { if (!this.empty) { this.x.fill(this.p); this.x.stroke(this.p); } this._np(); }
    fillRect(x, y, w, h) { this.x.fillRect(x, y, w, h); }
    strokeRect(x, y, w, h) { this.x.strokeRect(x, y, w, h); }
    saveGState() { this.x.save(); }
    restoreGState() { this.x.restore(); }
    translateBy(x, y) { this.x.translate(x, y); }
    rotate(a) { this.x.rotate(a); }
    scaleBy(x, y) { this.x.scale(x, y); }
    setFillColor(c) { this.x.fillStyle = c; }
    setStrokeColor(c) { this.x.strokeStyle = c; }
    setLineWidth(w) { this.x.lineWidth = w; }
    setAlpha(a) { this.x.globalAlpha = a; }
    setLineCap(v) { this.x.lineCap = v; }
    setLineJoin(v) { this.x.lineJoin = v; }
    setLineDash(lengths) { this.x.setLineDash(lengths); this.x.lineDashOffset = 0; }
    clip(x, y, w, h) { const r = new Path2D(); r.rect(x, y, w, h); this.x.clip(r); }
}

/// 色の文字列 → [r, g, b, a]（0〜1）。CGColor の components と同じ
const _rd_colCache = new Map();
function _rd_comps(col) {
    let v = _rd_colCache.get(col);
    if (v) return v;
    if (typeof col === 'string' && col[0] === '#') {
        const c = hexRGBA(col); v = [c[0] / 255, c[1] / 255, c[2] / 255, c[3]];
    } else {
        const m = /rgba?\(([^)]*)\)/.exec(String(col));
        if (m) { const a = m[1].split(',').map(s => parseFloat(s)); v = [a[0] / 255, a[1] / 255, a[2] / 255, a.length > 3 ? a[3] : 1]; }
        else v = [0, 0, 0, 1];
    }
    if (_rd_colCache.size > 500) _rd_colCache.clear();
    _rd_colCache.set(col, v);
    return v;
}

const _rd_DMG_FONT = 'bold 14px Helvetica, Arial, sans-serif';
const _rd_PEN_FONT = () => '15px ' + JF_MARU;

/// 元の draw() / drawShip() / ロックオン表示 / menuScene の描画部分を CoreGraphics で再現
class Renderer {
    constructor() {
        this.g = Game.shared;
        this.textCache = new Map();
        // ===== 手描き風の描き方（自作）=====
        this.pen = false;
        this.fs = 0; this.cnt = 0;
        this.curF = cg('#1b1b1b'); this.curLW = 1; this.curA = 1;
    }
    /// 毎フレームの最初に呼ぶ。ばらつきは 120ms ごとに変わる（線が鉛筆で描き直されたように震える）
    beginPen() {
        this.pen = this.g.PEN === 1;
        this.fs = Math.trunc(performance.now() / 120) >>> 0; this.cnt = 0;
        this.curA = 1;
    }
    nz() { this.cnt = (this.cnt + 1) >>> 0; return penHash((Math.imul(this.fs, 7919) + Math.imul(this.cnt, 104729) + 1) >>> 0); }
    setF(c, col) { this.curF = col; c.setFillColor(col); }
    setLW(c, w) { this.curLW = w; c.setLineWidth(w); }
    setA(c, a) { this.curA = a; c.setAlpha(a); }
    /// 色の明るさと不透明度
    colInfo(col) {
        const k = _rd_comps(col);
        return [k[0] * 0.3 + k[1] * 0.59 + k[2] * 0.11, k[3]];
    }
    /// ガタついた1本の線（両端は少しはみ出し、途中は少したわむ）
    roughSeg(c, x1, y1, x2, y2, j) {
        const dx = x2 - x1, dy = y2 - y1, d = Math.max(1, hyp(dx, dy)), ux = dx / d, uy = dy / d, nx = -uy, ny = ux;
        const ov = Math.min(3, d * 0.1) * (this.nz() + 0.5), k = Math.max(1, Math.trunc(rounded(d / 28))), bow = this.nz() * j * 2;
        c.move(x1 - ux * ov + nx * this.nz() * j * 2, y1 - uy * ov + ny * this.nz() * j * 2);
        for (let i = 1; i <= k; i++) {
            const t = i / k, w = this.nz() * j * 1.6 + bow * Math.sin(t * Math.PI), o = i === k ? ov : 0;
            c.addLine(x1 + dx * t + ux * o + nx * w, y1 + dy * t + uy * o + ny * w);
        }
    }
    roughRect(c, x, y, w, h, j) {
        this.roughSeg(c, x, y, x + w, y, j); this.roughSeg(c, x + w, y, x + w, y + h, j);
        this.roughSeg(c, x + w, y + h, x, y + h, j); this.roughSeg(c, x, y + h, x, y, j);
    }

    /// 四角の塗り（手描き風：角がずれた塗り＋斜線＋鉛筆の縁取り）
    fr(c, x, y, w, h) {
        if (!this.pen || (w > 420 && w * h > 9e4) || w < 4 || h < 4) { c.fillRect(x, y, w, h); return; }
        const j = Math.min(1.6, 0.4 + Math.min(w, h) * 0.03);
        c.move(x + this.nz() * j * 2, y + this.nz() * j * 2);
        c.addLine(x + w + this.nz() * j * 2, y + this.nz() * j * 2);
        c.addLine(x + w + this.nz() * j * 2, y + h + this.nz() * j * 2);
        c.addLine(x + this.nz() * j * 2, y + h + this.nz() * j * 2);
        c.closePath(); c.fillPath();
        if (w < 8 || h < 8 || w > 260) return;
        const [lum, a] = this.colInfo(this.curF);
        if (a < 0.5 || lum > 0.85) return;   // 薄い色・紙と同じような色には斜線を入れない
        c.saveGState();
        c.setStrokeColor(lum < 0.45 ? cgRGBA(255, 255, 255, 0.2) : cgRGBA(30, 30, 30, 0.16)); c.setLineWidth(1);
        let s = x + y + 5;
        while (s < x + w + y + h - 2) {
            const xa = Math.max(x, s - y - h) + 2, xb = Math.min(x + w, s - y) - 2;
            if (xb > xa) {
                c.move(xa + this.nz() * 1.2, s - xa + this.nz() * 1.2);
                c.addLine(xb + this.nz() * 1.2, s - xb + this.nz() * 1.2);
            }
            s += 5;
        }
        c.strokePath();
        c.setStrokeColor(cgRGBA(27, 27, 27, 0.55)); c.setLineWidth(1.2);
        this.roughRect(c, x, y, w, h, j); c.strokePath();
        c.restoreGState();
    }
    /// 四角の枠（手描き風：ガタついた線＋太い線はもう一度なぞる）
    sr(c, x, y, w, h) {
        if (!this.pen || w < 3 || h < 3) { c.strokeRect(x, y, w, h); return; }
        const j = Math.min(w > 400 ? 3 : 1.6, 0.4 + Math.min(w, h) * 0.03, this.curLW * 0.4 + 0.3);
        this.roughRect(c, x, y, w, h, j); c.strokePath();
        if (this.curLW >= 1.5) {
            c.saveGState(); c.setAlpha(this.curA * 0.45); c.setLineWidth(this.curLW * 0.55);
            this.roughRect(c, x, y, w, h, j * 1.3); c.strokePath(); c.restoreGState();
        }
    }
    arc(c, x, y, r) {
        if (this.pen && r >= 2) {   // 手描きの円：半径が少しずつ揺れ、描き終わりが少し重なる
            const n = Math.max(10, Math.min(30, Math.trunc(r * 1.2))), A = Math.min(r * 0.1, 1.6) * 2, full = TAU + 0.3;
            for (let i = 0; i <= n; i++) {
                const a = full * i / n, rr = r + this.nz() * A;
                const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
                if (i === 0) c.move(px, py); else c.addLine(px, py);
            }
            return;
        }
        c.move(x + Math.max(0, r), y);
        c.addArc(x, y, Math.max(0, r), 0, TAU, false);
    }
    poly(c, x, y, r, n, rot) {
        const jt = this.pen ? 0.8 : 0;
        for (let i = 0; i < n; i++) {
            const a = rot + i / n * TAU;
            const px = x + Math.cos(a) * r + this.nz() * jt * 2, py = y + Math.sin(a) * r + this.nz() * jt * 2;
            if (i === 0) c.move(px, py); else c.addLine(px, py);
        }
        c.closePath();
    }
    line(c, x1, y1, x2, y2) {
        c.move(x1, y1);
        if (this.pen) {
            const dx = x2 - x1, dy = y2 - y1, d = hyp(dx, dy);
            if (d > 22) {
                const k = Math.trunc(rounded(d / 22)), nx = -dy / d, ny = dx / d;
                for (let i = 1; i < Math.max(1, k); i++) { const t = i / k, w = this.nz() * 2.4; c.addLine(x1 + dx * t + nx * w, y1 + dy * t + ny * w); }
            }
            c.addLine(x2 + this.nz() * 1.6, y2 + this.nz() * 1.6);
        } else { c.addLine(x2, y2); }
    }
    /// 線を引く（手描き風：太い線は、少しずらしてもう一度薄くなぞる）
    sp(c) {
        const p = c.path;
        if (!this.pen || !(this.curLW >= 2) || p == null) { c.strokePath(); return; }
        c.strokePath();
        c.saveGState(); c.translateBy(0.7, -0.6); c.setAlpha(this.curA * 0.4); c.setLineWidth(this.curLW * 0.5);
        c.addPath(p); c.strokePath(); c.restoreGState();
    }
    /// ノートの方眼（青い罫線）
    grid(c, x0, y0, x1, y1) {
        if (!this.pen) return;
        c.saveGState(); c.setStrokeColor(cgRGBA(74, 104, 150, 0.2)); c.setLineWidth(1);
        let x = Math.max(0, Math.floor(x0 / 100) * 100);
        while (x <= x1) { this.line(c, x, y0, x, y1); x += 100; }
        let y = Math.max(0, Math.floor(y0 / 100) * 100);
        while (y <= y1) { this.line(c, x0, y, x1, y); y += 100; }
        c.strokePath(); c.restoreGState();
    }

    // ===== ゲーム画面 =====
    draw(ctx) {
        const c = new _RdCG(ctx);
        const g = this.g;
        this.beginPen();
        const Z = g.Z, W = g.W, H = g.H;
        c.saveGState();
        c.scaleBy(Z, Z);
        this.setF(c, cg(g.P != null ? CHAPTERS[g.chIdx()].bg : '#efeee6'));
        this.fr(c, 0, 0, W, H);
        const shk = [0, 0.5, 1][g.SHK] * g.FX;
        const ox = W / 2 - g.cam.x + R(-1, 1) * g.sh * shk, oy = H / 2 - g.cam.y + R(-1, 1) * g.sh * shk;
        c.saveGState();
        c.translateBy(ox, oy);
        c.setLineCap('butt'); c.setLineJoin('miter');
        this.grid(c, Math.max(0, g.cam.x - W / 2), Math.max(0, g.cam.y - H / 2), Math.min(WS, g.cam.x + W / 2), Math.min(WS, g.cam.y + H / 2));
        c.setStrokeColor(cg('#1b1b1b')); this.setLW(c, 6);
        this.sr(c, 0, 0, WS, WS);
        const P = g.P;
        if (P != null) {
            const tt = g.tt, T = g.T;
            const ch = CHAPTERS[g.chIdx()];
            this.setF(c, cgRGBA(27, 27, 27, 0.035));
            for (const dc of g.DEC) this.fr(c, dc.x, dc.y, dc.s, dc.s);
            c.setStrokeColor(cg('#1b1b1b')); this.setLW(c, 6);
            for (const w of g.WL) this.sr(c, w.x, w.y, w.w, w.h);
            this.setF(c, cg(ch.wall));
            for (const w of g.WL) this.fr(c, w.x, w.y, w.w, w.h);
            if (P.bch != null && P.bch > 0) { c.setStrokeColor(cg('#3f5e52aa')); this.setLW(c, 3); this.sr(c, P.x - 31, P.y - 31, 62, 62); }
            for (const m of g.EM) {
                c.setStrokeColor(cg('#b34a40')); this.setLW(c, 2); this.sr(c, m.x - 6, m.y - 6, 12, 12);
                if (m.t > 0.8) { this.setF(c, cg('#b34a40')); this.fr(c, m.x - 2, m.y - 2, 4, 4); }
            }
            for (const l of g.LT) {
                c.setStrokeColor(cg('#3f5e52')); this.setLW(c, 3);
                c.move(l.x1, l.y1);
                c.addLine((l.x1 + l.x2) / 2 + R(-12, 12), (l.y1 + l.y2) / 2 + R(-12, 12));
                c.addLine(l.x2, l.y2); this.sp(c);
            }
            for (const d of g.DR) { this.setF(c, cg('#2d2d2d')); this.fr(c, d.x - 7, d.y - 7, 14, 14); this.setF(c, cg('#3f5e52')); this.fr(c, d.x - 2, d.y - 2, 4, 4); }
            for (const t of g.TR) { this.setF(c, cg('#6b6b6b')); this.fr(c, t.x - 8, t.y - 8, 16, 16); this.setF(c, cg('#2d2d2d')); this.fr(c, t.x - 3, t.y - 3, 6, 6); }
            for (const m of g.MN) {
                this.setF(c, cg('#2d2d2d')); this.fr(c, m.x - 6, m.y - 6, 12, 12);
                this.setF(c, cg(Math.trunc(tt * 4) % 2 === 1 ? '#3f5e52' : '#2d2d2d')); this.fr(c, m.x - 2, m.y - 2, 4, 4);
            }
            for (const q of g.GM) {
                this.setF(c, cg(q.heal ? '#b34a40' : q.k === 'vac' ? '#1b1b1b' : q.k === 'shd' ? '#6b6b6b' : gemColor(q.tr)));
                this.poly(c, q.x, q.y, ((q.heal || q.k != null) ? 8 : 5 + Math.min(q.tr, 10) * 0.45) + Math.sin(tt * 6 + q.x) * 1, 4, T * 2); c.fillPath();
            }
            for (const e of g.E) {
                const t = e.t;
                if (e.ws > 0) {
                    c.setStrokeColor(cg('#b34a40')); this.setLW(c, 2); this.setA(c, 0.6);
                    this.sr(c, e.x - t.r, e.y - t.r, t.r * 2, t.r * 2); this.setA(c, 1); continue;
                }
                this.setF(c, cg(e.h > 0 ? '#8a8a86' : t.gold ? '#c9a227' : '#1b1b1b'));
                this.fr(c, e.x - t.r, e.y - t.r, t.r * 2, t.r * 2);
                // 強化種＝金の枠、上位種＝金の枠＋外側に赤い枠、上位種・二〜四＝さらに刻み
                if (e.tr >= 1) { c.setStrokeColor(cg('#c9a227')); this.setLW(c, 3); this.sr(c, e.x - t.r - 2, e.y - t.r - 2, t.r * 2 + 4, t.r * 2 + 4); }
                if (e.tr >= 2) { c.setStrokeColor(cg('#b34a40')); this.setLW(c, 3); this.sr(c, e.x - t.r - 6, e.y - t.r - 6, t.r * 2 + 12, t.r * 2 + 12); }
                // 上位種・二〜四：赤い枠の上に、段の数だけ小さな刻み（二＝2本、三＝3本、四＝4本）
                // 5本ごとに束ねる（4本＋斜め1本）。束は横に2つまで並べ、それ以上は上の段へ
                if (e.tr >= 3) {
                    const n = e.tr - 1, gp = 4.5, gw = 4 * gp + 5;
                    c.setStrokeColor(cg('#b34a40')); this.setLW(c, 2.2);
                    const groups = Math.trunc((n + 4) / 5);
                    for (let gi = 0; gi < groups; gi++) {
                        const row = Math.trunc(gi / 2), col = gi % 2;
                        const inRow = Math.min(2, groups - row * 2);
                        const cnt = Math.min(5, n - gi * 5);
                        const rowW = inRow * gw - 5;
                        const x0 = e.x - rowW / 2 + col * gw, y0 = e.y - t.r - (t.boss ? 4 : 8) - row * 11;
                        for (let i = 0; i < Math.min(4, cnt); i++) {
                            const x = x0 + i * gp;
                            this.line(c, x - 0.6, y0, x + 0.6, y0 - 7); this.sp(c);
                        }
                        if (cnt === 5) { this.line(c, x0 - 2, y0 - 1, x0 + 3 * gp + 2, y0 - 6); this.sp(c); }
                    }
                }
                if (t.boss) {
                    c.setStrokeColor(cg('#efeee6')); this.setLW(c, 3); this.sr(c, e.x - t.r * 0.6, e.y - t.r * 0.6, t.r * 1.2, t.r * 1.2);
                    this.setF(c, cg(['#b34a40', '#c9732a', '#6b4fa0', '#2f6f8a', '#8a2f6f'][e.bt])); this.fr(c, e.x - 8, e.y - 8, 16, 16);
                }
                if (t.shield && !e.brk) {
                    c.saveGState(); c.translateBy(e.x, e.y); c.rotate(e.fa);
                    this.setF(c, cg('#6b6b6b')); this.fr(c, t.r + 2, -t.r - 3, 7, t.r * 2 + 6); c.restoreGState();
                }
                if (t.sh > 0 && !t.boss) { this.setF(c, cg('#b34a40')); this.fr(c, e.x - 5, e.y - 5, 10, 10); }
                if (t.bomb) {
                    this.setF(c, cg(e.fz > 0 && Math.trunc(tt * 12) % 2 === 1 ? '#b34a40' : '#6b6b6b')); this.fr(c, e.x - 5, e.y - 5, 10, 10);
                    if (e.fz > 0) { c.setStrokeColor(cg('#b34a40')); this.setLW(c, 2); this.arc(c, e.x, e.y, 90); this.sp(c); }
                }
                if (t.spawn) { this.setF(c, cg('#efeee6')); this.fr(c, e.x - t.r * 0.55, e.y - 3, t.r * 1.1, 6); this.fr(c, e.x - 3, e.y - t.r * 0.55, 6, t.r * 1.1); }
                if (t.snipe) { this.setF(c, cg('#efeee6')); this.fr(c, e.x - t.r, e.y - 1, t.r * 2, 2); this.setF(c, cg('#b34a40')); this.fr(c, e.x - 3, e.y - 3, 6, 6); }
                if (e.tl > 0) {
                    c.setStrokeColor(cg('#b34a40')); this.setLW(c, e.tl < 0.25 ? 4 : 1.5);
                    c.setLineDash(e.tl < 0.25 ? [] : [6, 6]);
                    this.line(c, e.x, e.y, e.x + (e.ax - e.x) * 3, e.y + (e.ay - e.y) * 3); this.sp(c);
                    c.setLineDash([]);
                }
                if (t.charge) { this.setF(c, cg('#8a8a86')); this.fr(c, e.x - t.r, e.y - 2, t.r * 2, 4); }
                if (t.split) { this.setF(c, cg('#efeee6')); this.fr(c, e.x - t.r * 0.4, e.y - t.r * 0.4, t.r * 0.8, t.r * 0.8); }
                if (t.boss && e.bt === 3 && (e.bw > 0 || ((e.bm != null ? e.bm : 9) < 1 && (e.bm != null ? e.bm : 0) > 0))) {
                    c.setStrokeColor(cg('#2f6f8a')); this.setLW(c, e.bw > 0 ? 10 : 2);
                    for (let k = 0; k < 2; k++) { const a = e.ba + k * Math.PI; this.line(c, e.x, e.y, e.x + Math.cos(a) * 900, e.y + Math.sin(a) * 900); this.sp(c); }
                }
                if (e.tg > 0 || e.btl > 0) {
                    c.setStrokeColor(cg('#b34a40')); this.setLW(c, 3); c.setLineDash([10, 8]);
                    this.line(c, e.x, e.y, e.x + e.cx * 420, e.y + e.cy * 420); this.sp(c); c.setLineDash([]);
                }
                if (t.boss) {
                    this.setF(c, cg('#000a')); this.fr(c, e.x - 50, e.y - t.r - 16, 100, 7);
                    this.setF(c, cg('#ff3b3b')); this.fr(c, e.x - 50, e.y - t.r - 16, 100 * e.hp / e.mh, 7);
                }
            }
            c.setLineCap('butt'); this.setLW(c, 4); c.setStrokeColor(cg('#3b5d50'));
            for (const b of g.B) this.line(c, b.x, b.y, b.x - Math.cos(b.a) * 18, b.y - Math.sin(b.a) * 18);
            this.sp(c);
            this.setF(c, cg('#b34a40'));
            for (const b of g.EB) { this.arc(c, b.x, b.y, b.big ? 9 : 6); c.closePath(); }
            c.fillPath();
            for (const r of g.RG) {
                c.setStrokeColor(cgRGBA(59, 93, 80, Math.max(0, 1 - r.r / r.m))); this.setLW(c, 6); this.arc(c, r.x, r.y, r.r); this.sp(c);
            }
            // 画面外のすぐ近くまで来ている敵を、画面の端に小さな赤い印で知らせる（横画面は上下が狭いため）
            const lastFew = g.E.length <= 5 && g.WSP >= g.WQ && g.WQ > 0;
            if (!lastFew) {
                this.setF(c, cg('#b34a40'));
                for (const e of g.E) {
                    if (e.t.boss || e.ws > 0) continue;
                    const dx = e.x - g.cam.x, dy = e.y - g.cam.y;
                    const ox2 = Math.abs(dx) - W / 2, oy2 = Math.abs(dy) - H / 2;
                    const out = Math.max(ox2, oy2);
                    if (out <= 0 || out > 240) continue;
                    const k = Math.min((W / 2 - 14) / Math.abs(dx === 0 ? 1 : dx), (H / 2 - 14) / Math.abs(dy === 0 ? 1 : dy)), x = g.cam.x + dx * k, y = g.cam.y + dy * k;
                    c.saveGState(); c.translateBy(x, y); c.rotate(Math.atan2(dy, dx));
                    this.setA(c, 0.3 + 0.55 * (1 - out / 240));
                    c.move(9, 0); c.addLine(-6, -7); c.addLine(-6, 7); c.fillPath();
                    c.restoreGState();
                }
                this.setA(c, 1);
            }
            for (const e of g.E) {
                if (!(e.t.boss || lastFew)) continue;
                const dx = e.x - g.cam.x, dy = e.y - g.cam.y;
                if (Math.abs(dx) > W / 2 - 10 || Math.abs(dy) > H / 2 - 10) {
                    const k = Math.min((W / 2 - 30) / Math.abs(dx === 0 ? 1 : dx), (H / 2 - 30) / Math.abs(dy === 0 ? 1 : dy)), x = g.cam.x + dx * k, y = g.cam.y + dy * k;
                    c.saveGState(); c.translateBy(x, y); c.rotate(Math.atan2(dy, dx));
                    this.setF(c, cg(e.t.boss ? '#b34a40' : '#1b1b1b'));
                    c.move(16, 0); c.addLine(-10, -11); c.addLine(-10, 11); c.fillPath();
                    c.restoreGState();
                }
            }
            // ダッシュの残像（タイトル画面と同じ：灰色の四角が薄れていく）
            for (const t of g.DTR) {
                const s = 42 * P.bk;
                this.setA(c, t.l / 0.28 * 0.35); c.saveGState(); c.translateBy(t.x, t.y); c.rotate(t.a);
                this.setF(c, cg('#6b6b6b')); this.fr(c, -s / 2, -s / 2, s, s); c.restoreGState();
            }
            this.setA(c, 1);
            if (g.S !== 'over' || P.hp > 0) {
                c.saveGState(); c.translateBy(P.x, P.y); c.rotate(P.ang);
                if (P.inv > 0 && Math.trunc(tt * 20) % 2 === 1) this.setA(c, 0.4);
                c.scaleBy(P.bk, P.bk);
                this.drawShip(c, P);
                if (P.pt['F'].evo) { c.setStrokeColor(cg('#3f5e52')); this.setLW(c, 2); this.sr(c, -27, -27, 54, 54); }
                c.restoreGState();
            }
            for (const p of g.PT) { this.setA(c, Math.max(0, p.l / p.m)); this.setF(c, cg(p.c)); this.fr(c, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
            this.setA(c, 1);
            if (g.FX === 1 && g.DMN === 1) {
                for (const x of g.TX) {
                    this.setA(c, Math.min(1, x.l * 3));
                    this.drawDmg(c, String(x.s), x.x, x.y, x.c);
                }
                this.setA(c, 1);
            }
        }
        c.restoreGState();
        if (P != null) {
            if (g.hurt > 0) { this.setF(c, cgRGBA(255, 40, 90, g.hurt * 0.5 * g.FX)); this.fr(c, 0, 0, W, H); }
            const low = P.hp / P.mh < 0.3 ? 0.3 + Math.sin(g.tt * 8) * 0.15 : 0;
            if (low > 0) {
                const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
                gr.addColorStop(0, cgRGBA(0, 0, 0, 0)); gr.addColorStop(1, cgRGBA(255, 0, 60, low));
                // CG の drawRadialGradient（drawsAfterEndLocation）：外側はいちばん外の色で塗り続ける。内側（startRadius より内）は透明なので同じ
                c.saveGState(); c.clip(0, 0, W, H);
                ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
                c.restoreGState();
            }
            if (g.S !== 'title') this.drawMinimap(c, P);
        }
        const a = g.aim;
        if (a != null && g.S === 'play') {
            c.setStrokeColor(cg('#b34a4088')); this.setLW(c, 3); this.arc(c, a.sx, a.sy, 50); this.sp(c);
            const dx = a.x - a.sx, dy = a.y - a.sy, l = Math.min(50, hyp(dx, dy)), an = Math.atan2(dy, dx);
            this.setF(c, cg('#b34a4099')); this.arc(c, a.sx + Math.cos(an) * l, a.sy + Math.sin(an) * l, 22); c.fillPath();
        }
        const j = g.joy;
        // ウェブ版だけ：キーボード操作の仮想スティック（id = -1、play.js）は描かない
        if (j != null && g.S === 'play' && j.id !== -1) {
            c.setStrokeColor(cg('#1b1b1b55')); this.setLW(c, 3); this.arc(c, j.sx, j.sy, 50); this.sp(c);
            const dx = j.x - j.sx, dy = j.y - j.sy, l = Math.min(50, hyp(dx, dy)), an = Math.atan2(dy, dx);
            this.setF(c, cg('#1b1b1b88')); this.arc(c, j.sx + Math.cos(an) * l, j.sy + Math.sin(an) * l, 22); c.fillPath();
        }
        this.drawLock(c);
        c.restoreGState();
    }

    drawMinimap(c, P) {
        const g = this.g;
        const Z = g.Z, W = g.W, H = g.H;
        const s = Math.max(g.vh < 480 ? 100 : 130, Math.min(230, Math.min(g.vw, g.vh) * 0.27)) / Z;
        const mx = g.HAND === 1 ? W - s - (12 + g.SA.right) / Z : (12 + g.SA.left) / Z;
        const my = H - s - (12 + g.SA.bottom) / Z, k = s / WS, u = s / 110;
        this.setF(c, cg('#efeee6cc')); this.fr(c, mx, my, s, s);
        c.setStrokeColor(cg('#1b1b1b')); this.setLW(c, 2); this.sr(c, mx, my, s, s);
        this.setF(c, cg('#c9c8bf'));
        for (const w of g.WL) this.fr(c, mx + w.x * k, my + w.y * k, Math.max(1, w.w * k), Math.max(1, w.h * k));
        for (const e of g.E) {
            this.setF(c, cg(e.t.boss ? '#b34a40' : '#1b1b1b'));
            const z = (e.t.boss ? 5 : 2) * u;
            this.fr(c, mx + e.x * k - z / 2, my + e.y * k - z / 2, z, z);
        }
        this.setF(c, cg('#3f5e52')); this.fr(c, mx + P.x * k - 3 * u, my + P.y * k - 3 * u, 6 * u, 6 * u);
        c.setStrokeColor(cg('#1b1b1b55')); this.setLW(c, 1); this.sr(c, mx + (g.cam.x - W / 2) * k, my + (g.cam.y - H / 2) * k, W * k, H * k);
    }

    /// ダメージ数字（bold 14px sans-serif, 中央揃え, #efeee6 縁取り3px）
    drawDmg(c, s, x, y, crit) {
        const ctx = c.x;
        const font = this.pen ? _rd_PEN_FONT() : _rd_DMG_FONT;
        const key = s + (this.pen ? 'p' : '');
        let w = this.textCache.get(key);
        ctx.save();
        ctx.font = font;
        if (w == null) {
            w = ctx.measureText(s).width;
            if (this.textCache.size > 600) this.textCache.clear();
            this.textCache.set(key, w);
        }
        ctx.lineJoin = 'round';
        if (this.pen) {   // 数字ごとに少し傾ける
            let k = 7;
            for (const ch of s) k = (Math.imul(k, 31) + ch.codePointAt(0)) >>> 0;
            ctx.translate(x, y); ctx.rotate(penHash(k) * 0.3); ctx.translate(-x, -y);
        }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        // 縁取り（NSAttributedString の strokeWidth = 字の大きさの 3/14）
        ctx.strokeStyle = '#efeee6'; ctx.lineWidth = (this.pen ? 15 : 14) * 3 / 14;
        ctx.strokeText(s, x - w / 2, y);
        ctx.fillStyle = crit ? '#b34a40' : '#1b1b1b';
        ctx.fillText(s, x - w / 2, y);
        ctx.restore();
    }

    drawShip(c, P) {
        const g = this.g;
        const q = P.pt, b = q['B'];
        const D2 = cg('#2d2d2d');
        this.setF(c, cg((g.BD < BODIES.length ? BODIES[g.BD] : BODIES[0]).col)); this.fr(c, -21, -21, 42, 42);
        this.setF(c, D2);
        const f = q['F'].id != null ? q['F'].id : 'cannon';
        if (f === 'cannon') { this.fr(c, 3, -15, 25, 13); }
        else if (f === 'spread') { this.fr(c, 3, -18, 18, 36); this.setF(c, cg('#6b6b6b')); for (let i = -1; i <= 1; i += 2) { this.fr(c, 8, i * 8 - 1.5, 13, 3); } this.setF(c, D2); }
        else if (f === 'flame') { this.fr(c, 3, -12, 16, 24); this.setF(c, cg('#b34a40')); this.fr(c, 16, -6, 5, 12); this.setF(c, D2); }
        else if (f === 'chain') { this.fr(c, 3, -6, 26, 12); this.setF(c, cg('#3f5e52')); this.fr(c, 24, -9, 4, 18); this.setF(c, D2); }
        else if (f === 'homing') { this.fr(c, 3, -17, 18, 9); this.fr(c, 3, 8, 18, 9); this.setF(c, cg('#3f5e52')); this.fr(c, 14, -14, 5, 3); this.fr(c, 14, 11, 5, 3); this.setF(c, D2); }
        else { this.fr(c, 3, -13, 44, 8); }
        if (b.id === 'rear') { this.fr(c, -30, 2, 10, 13); }
        if (b.id === 'mine') { this.fr(c, -27, -11, 6, 22); this.setF(c, cg('#3f5e52')); this.fr(c, -25, -2, 3, 4); this.setF(c, D2); }
        if (b.id === 'boost') { this.fr(c, -28, -12, 7, 24); this.setF(c, cg('#6b6b6b')); this.fr(c, -26, -8, 3, 16); this.setF(c, D2); }
        if (b.id === 'turret') { this.fr(c, -26, -9, 6, 18); this.setF(c, cg('#6b6b6b')); this.fr(c, -24, -5, 3, 10); this.setF(c, D2); }
        if (b.id === 'pulse') { this.fr(c, -26, -8, 6, 16); this.setF(c, cg('#3f5e52')); this.fr(c, -25, -3, 3, 6); this.setF(c, D2); }
        for (const k of ['L', 'R']) {
            const p = q[k], y = k === 'L' ? -1 : 1;
            if (p.id === 'armor') { this.fr(c, -16, y > 0 ? 21 : -27, 32, 6); }
            else if (p.id === 'side') { this.fr(c, -6, y > 0 ? 21 : -31, 12, 10); }
            else if (p.id === 'magnet') { this.setF(c, cg('#3f5e52')); this.fr(c, -10, y > 0 ? 21 : -26, 20, 5); this.setF(c, D2); }
            else if (p.id === 'drone') { this.setF(c, cg('#3f5e52')); this.fr(c, -6, y > 0 ? 21 : -27, 12, 6); this.setF(c, D2); }
            else if (p.id === 'barrier') { this.fr(c, -14, y > 0 ? 21 : -26, 28, 5); this.setF(c, cg('#3f5e52')); this.fr(c, -4, y > 0 ? 22 : -25, 8, 3); this.setF(c, D2); }
        }
    }

    /// ロックオン表示（_drawBase の後に重ねる部分）
    drawLock(c) {
        const g = this.g;
        const P = g.P;
        if (P == null) return;
        const W = g.W, H = g.H, T = g.T;
        if (g.S === 'play' && g.AIM === 2) {
            c.saveGState(); c.translateBy(P.x - g.cam.x + W / 2, P.y - g.cam.y + H / 2);
            this.setF(c, cgRGBA(63, 94, 82, 0.025)); c.setStrokeColor(cgRGBA(63, 94, 82, 0.13)); this.setLW(c, 1);
            c.move(0, 0); c.addArc(0, 0, 560, P.fa - g.CONE, P.fa + g.CONE, false); c.closePath();
            c.fillStrokePath(); c.restoreGState();
        }
        const e = g.LKE;
        if (e == null || !g.E.includes(e)) return;
        const r = e.t.r, sx = e.x - g.cam.x + W / 2, sy = e.y - g.cam.y + H / 2;
        if (sx < -r || sx > W + r || sy < -r || sy > H + r) {
            const m = 30.0, px = Math.max(m, Math.min(W - m, sx)), py = Math.max(m, Math.min(H - m, sy)), a = Math.atan2(sy - H / 2, sx - W / 2);
            c.saveGState(); c.translateBy(px, py); c.rotate(a); this.setA(c, 0.6 + 0.4 * Math.sin(T * 8));
            this.setF(c, cg('#b34a40')); c.setStrokeColor(cg('#1b1b1b')); this.setLW(c, 2);
            c.move(12, 0); c.addLine(-8, -9); c.addLine(-8, 9); c.closePath();
            c.fillStrokePath(); c.restoreGState();
            return;
        }
        c.saveGState(); c.translateBy(sx, sy);
        const q = r + 10 + Math.sin(T * 6) * 2;
        c.saveGState(); c.rotate(T * 1.4);
        c.setStrokeColor(cg('#b34a40')); this.setLW(c, 3);
        for (let i = 0; i < 4; i++) {
            c.rotate(Math.PI / 2);
            c.move(q, -q + 10); c.addLine(q, -q); c.addLine(q - 10, -q); this.sp(c);
        }
        c.restoreGState();
        const w = Math.max(36, r * 2 + 12), y0 = r + 16, f = Math.max(0, Math.min(1, e.hp / (e.mh === 0 ? 1 : e.mh)));
        this.setF(c, cg('#1b1b1b')); this.fr(c, -w / 2 - 2, y0 - 2, w + 4, 9);
        this.setF(c, cg('#efeee6')); this.fr(c, -w / 2, y0, w, 5);
        this.setF(c, cg('#b34a40')); this.fr(c, -w / 2, y0, w * f, 5);
        c.restoreGState();
    }

    // ===== メニュー背景 =====
    drawMenu(ctx, w, h) {
        const c = new _RdCG(ctx);
        const g = this.g;
        this.beginPen();
        this.setF(c, cg('#efeee6')); this.fr(c, 0, 0, w, h);
        const m = g.MS;
        if (m == null) return;
        const cx = w * 0.68, cy = h / 2;
        c.saveGState(); c.translateBy(cx - m.camx, cy - m.camy);
        if (this.pen) {   // 方眼（メニューは場所の制限がないので 0 未満も引く）
            c.saveGState(); c.setStrokeColor(cgRGBA(74, 104, 150, 0.2)); c.setLineWidth(1);
            const x0 = m.camx - cx, x1 = m.camx + w - cx, y0 = m.camy - cy, y1 = m.camy + h - cy;
            let x = Math.floor(x0 / 100) * 100; while (x <= x1) { this.line(c, x, y0, x, y1); x += 100; }
            let y = Math.floor(y0 / 100) * 100; while (y <= y1) { this.line(c, x0, y, x1, y); y += 100; }
            c.strokePath(); c.restoreGState();
        }
        {
            const cs = 170.0;
            const gx0 = Math.trunc(Math.floor((m.camx - cx) / cs)) - 1, gx1 = Math.trunc(Math.floor((m.camx + w - cx) / cs)) + 1;
            const gy0 = Math.trunc(Math.floor((m.camy - cy) / cs)) - 1, gy1 = Math.trunc(Math.floor((m.camy + h - cy) / cs)) + 1;
            if (gy0 <= gy1 && gx0 <= gx1) {
                for (let iy = gy0; iy <= gy1; iy++) {
                    for (let ix = gx0; ix <= gx1; ix++) {
                        const hh = (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663)) >>> 0;
                        const r1 = (hh % 1000) / 1000;
                        if (r1 < 0.45) continue;
                        const z = 60 + ((hh >>> 10) % 60), ox = (hh >>> 4) % 90, oy = (hh >>> 14) % 90;
                        this.setF(c, cg(r1 > 0.85 ? '#1b1b1b14' : '#1b1b1b0a'));
                        this.fr(c, ix * cs + ox, iy * cs + oy, z, z);
                    }
                }
            }
        }
        for (const t of m.tr) {
            this.setA(c, t.l / 0.28 * 0.35); c.saveGState(); c.translateBy(t.x, t.y); c.rotate(t.a);
            this.setF(c, cg('#6b6b6b')); this.fr(c, -21, -21, 42, 42); c.restoreGState();
        }
        this.setA(c, 1);
        for (const e of m.e) { this.setF(c, cg(e.f > 0 ? '#6b6b6b' : '#1b1b1b')); this.fr(c, e.x - e.s / 2, e.y - e.s / 2, e.s, e.s); }
        c.setStrokeColor(cg('#3f5e52')); this.setLW(c, 4);
        for (const b of m.b) this.line(c, b.x, b.y, b.x - Math.cos(b.a) * 18, b.y - Math.sin(b.a) * 18);
        this.sp(c);
        for (const p of m.p) { this.setA(c, p.l / p.m); this.setF(c, cg('#1b1b1b')); this.fr(c, p.x - p.z / 2, p.y - p.z / 2, p.z, p.z); }
        this.setA(c, 1);
        c.setStrokeColor(cg('#3f5e52')); this.setLW(c, 3);
        for (const r of m.rg) { this.setA(c, r.l / 0.5); this.arc(c, m.px, m.py, r.r); this.sp(c); }
        this.setA(c, 1);
        c.saveGState(); c.translateBy(m.px, m.py); c.rotate(m.a);
        this.setF(c, cg('#6b6b6b')); this.fr(c, -21, -21, 42, 42); this.setF(c, cg('#2d2d2d')); this.fr(c, 3, -15, 25, 13);
        c.restoreGState();
        c.restoreGState();
    }
}
