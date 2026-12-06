'use strict';
/// ウェブ版だけ：画面全体の縮小率（ブラウザのツールバーで高さが足りないとき 1 未満）
var UIS = 1;
// PlayView.swift の写し（キャンバス・タッチ・ダッシュ/ボムボタン・毎フレームの更新）

/// ゲーム画面（canvas）+ ダッシュ/ボムボタン。60fpsで更新・描画する。
class GameCanvas {
    constructor() {
        this.g = Game.shared;
        this.rd = new Renderer();
        const cv = document.createElement('canvas');
        this.el = cv;
        Object.assign(cv.style, {
            position: 'fixed', left: '0', top: '0', right: '0', bottom: '0', width: '100%', height: '100%',
            display: 'block', touchAction: 'none', background: '#efeee6',
            userSelect: 'none', webkitUserSelect: 'none', webkitTouchCallout: 'none', webkitTapHighlightColor: 'transparent',
        });
        this.ctx = cv.getContext('2d', { alpha: false });
        this.D = 2;
        this.bw = 0; this.bh = 0;
        // ===== タッチ（元の pointerdown / move / up）=====
        this.tapS = null;   // {x, y, t, id}
        cv.addEventListener('pointerdown', e => this.touchesBegan(e));
        cv.addEventListener('pointermove', e => this.touchesMoved(e));
        cv.addEventListener('pointerup', e => this.end(e, true));
        cv.addEventListener('pointercancel', e => this.end(e, false));
        cv.addEventListener('contextmenu', e => e.preventDefault());
    }
    /// contentScaleFactor と大きさ（ポイント）に合わせて、キャンバスの画素数を決める
    setSize(w, h, D) {
        this.bw = w; this.bh = h; this.D = D;
        const pw = Math.max(1, Math.round(w * D)), ph = Math.max(1, Math.round(h * D));
        if (this.el.width !== pw) this.el.width = pw;
        if (this.el.height !== ph) this.el.height = ph;
    }
    draw() {
        const g = this.g, c = this.ctx, w = this.bw, h = this.bh;
        if (!(w > 0 && h > 0)) return;
        // CG は毎回まっさらな状態で draw(_:) が呼ばれる。キャンバスは状態が残るので毎回戻す
        c.setTransform(this.el.width / w, 0, 0, this.el.height / h, 0, 0);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        c.lineCap = 'butt'; c.lineJoin = 'miter'; c.miterLimit = 10; c.lineWidth = 1;
        c.setLineDash([]); c.lineDashOffset = 0;
        c.fillStyle = '#efeee6'; c.fillRect(0, 0, w, h);   // PlayView の背景色
        c.strokeStyle = '#000'; c.fillStyle = '#000';
        c.beginPath();
        try {
            if (g.S === 'menu') this.rd.drawMenu(c, w, h);
            else this.rd.draw(c);
        } catch (err) {
            console.error(err);
            this.el.width = this.el.width;   // 途中で止まったときに save の積み残しを消す
        }
    }
    _pt(e) {
        const r = this.el.getBoundingClientRect(), Z = this.g.Z;
        return { x: (e.clientX - r.left) / UIS / Z, y: (e.clientY - r.top) / UIS / Z };
    }
    touchesBegan(e) {
        const g = this.g;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        try { this.el.setPointerCapture(e.pointerId); } catch (_) { }
        const id = e.pointerId;
        if (g.S !== 'play') return;
        const p = this._pt(e), x = p.x, y = p.y;
        this.tapS = { x, y, t: nowMs(), id };
        if (g.AIM !== 0 && (g.HAND === 1 ? x < g.W / 2 : x > g.W / 2)) g.aim = { sx: x, sy: y, x, y, id };
        else g.joy = { sx: x, sy: y, x, y, id };
    }
    touchesMoved(e) {
        const g = this.g;
        const id = e.pointerId;
        const j = g.joy, a = g.aim;
        if (!(j && j.id === id) && !(a && a.id === id)) return;
        const p = this._pt(e), x = p.x, y = p.y;
        if (j != null && j.id === id) g.joy = { sx: j.sx, sy: j.sy, x, y, id };
        if (a != null && a.id === id) g.aim = { sx: a.sx, sy: a.sy, x, y, id };
    }
    end(e, up) {
        const g = this.g;
        const id = e.pointerId;
        const p = this._pt(e), x = p.x, y = p.y;
        const s = this.tapS;
        if (s != null && s.id === id) {
            if (up && g.S === 'play' && hyp(x - s.x, y - s.y) < 10 && nowMs() - s.t < 250) g.lockTap(s.x, s.y);
            this.tapS = null;
        }
        if (g.joy != null && g.joy.id === id) g.joy = null;
        if (g.aim != null && g.aim.id === id) g.aim = null;
    }
}

/// UILabel の adjustsFontSizeToFitWidth（minimumScaleFactor）の計算用
const _pl_mctx = document.createElement('canvas').getContext('2d');

/// ダッシュ・ボムのボタン（押した瞬間に反応 = pointerdown）
class ActButton {
    constructor() {
        this.action = () => { };
        const el = document.createElement('div');
        this.el = el;
        Object.assign(el.style, {
            position: 'fixed', boxSizing: 'border-box', border: '3px solid #1b1b1b', display: 'none',
            touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none', webkitTouchCallout: 'none',
            webkitTapHighlightColor: 'transparent', cursor: 'pointer',
        });
        const lb = document.createElement('div');
        this.label = lb;
        Object.assign(lb.style, {
            position: 'absolute', left: '-1px', top: '-1px', right: '-1px', bottom: '-1px',   // bounds.insetBy(2)（枠 3px の内側から数えて -1）
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'center', pointerEvents: 'none',
        });
        el.appendChild(lb);
        this.text = ''; this.font = null; this.fs = 15; this.w = 0;
        el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); this.action(); });
        el.addEventListener('contextmenu', e => e.preventDefault());
    }
    set isHidden(v) { this.el.style.display = v ? 'none' : 'block'; }
    setFrame(x, y, w, h) {
        const s = this.el.style;
        s.left = x + 'px'; s.top = y + 'px'; s.width = w + 'px'; s.height = h + 'px';
        this.w = w;
        this.fit();
    }
    setFont(size, w) { this.fs = size; this.fw = w; this.fit(); }
    setText(t) { this.text = t; this.label.textContent = t; this.fit(); }
    /// 幅に入らない字は小さくする（0.6 倍まで）
    fit() {
        const fw = this.fw != null ? this.fw : 400;
        _pl_mctx.font = juf(this.fs, fw);
        const tw = _pl_mctx.measureText(this.text).width, avail = this.w - 4;
        const k = tw > avail && tw > 0 ? Math.max(0.6, avail / tw) : 1;
        const f = juf(this.fs * k, fw);
        if (f !== this.font) { this.font = f; this.label.style.font = f; }
    }
}

class PlayView {
    constructor(container) {
        this.g = Game.shared;
        this.container = container;
        this.canvas = new GameCanvas();
        this.dashB = new ActButton(); this.bombB = new ActButton();
        this.link = null;
        this.last = 0;
        this.D = 2;
        this.fe = 1.0 / 60; this.fc = 0; this.facc = 0.0; this.ff = 0;
        this.lastStyle = '';
        container.style.background = '#efeee6';
        container.appendChild(this.canvas.el);
        container.appendChild(this.bombB.el); container.appendChild(this.dashB.el);
        this.dashB.action = () => this.g.dash();
        this.bombB.action = () => this.g.bomb();
        this.D = Math.min(2, window.devicePixelRatio || 1);
        // 端末の安全領域（env(safe-area-inset-*)）を測るための見えない箱
        const pr = document.createElement('div');
        Object.assign(pr.style, {
            position: 'fixed', left: '0', top: '0', width: '0', height: '0', visibility: 'hidden', pointerEvents: 'none',
            paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'env(safe-area-inset-left)',
            paddingBottom: 'env(safe-area-inset-bottom)', paddingRight: 'env(safe-area-inset-right)',
        });
        container.appendChild(pr);
        this.probe = pr;
        const lay = () => this.layoutSubviews();
        window.addEventListener('resize', lay);
        window.addEventListener('orientationchange', () => { lay(); setTimeout(lay, 300); });
        if (window.visualViewport) window.visualViewport.addEventListener('resize', lay);
        if (typeof ResizeObserver === 'function') new ResizeObserver(lay).observe(this.canvas.el);
        this._keys();
        this.layoutSubviews();
    }

    /// 時間を進めてよいのは、画面に出ている1つだけ（2つ動くとゲームが倍速になる）
    start() {
        if (this.link != null) return;
        if (PlayView.active && PlayView.active !== this) PlayView.active.stop();
        PlayView.active = this;
        this.last = 0;
        const loop = ts => { this.link = requestAnimationFrame(loop); this.tick(ts / 1000); };
        this.link = requestAnimationFrame(loop);
    }
    stop() { if (this.link != null) cancelAnimationFrame(this.link); this.link = null; }

    layoutSubviews() {
        const g = this.g;
        // ウェブ版だけ：ブラウザのツールバーで画面が低いときは、アプリの最小（高さ375）として作って全体を縮小する
        const iw = window.innerWidth, ih = window.innerHeight;
        const s = ih < 375 && iw > ih ? ih / 375 : 1;
        UIS = s;
        const bs = document.body.style;
        if (s < 1) Object.assign(bs, { width: iw / s + 'px', height: ih / s + 'px', right: 'auto', bottom: 'auto', transform: 'scale(' + s + ')', transformOrigin: '0 0' });
        else Object.assign(bs, { width: '', height: '', right: '', bottom: '', transform: '', transformOrigin: '' });
        const w = s < 1 ? iw / s : (this.canvas.el.clientWidth || iw), h = s < 1 ? ih / s : (this.canvas.el.clientHeight || ih);
        this.canvas.setSize(w, h, this.D);
        g.vw = w; g.vh = h;
        g.Z = Math.max(0.7, Math.min(1.5, Math.min(w, h) / 720));
        g.W = w / g.Z; g.H = h / g.Z;
        const cs = getComputedStyle(this.probe);
        const sa = { top: parseFloat(cs.paddingTop) || 0, left: parseFloat(cs.paddingLeft) || 0, bottom: parseFloat(cs.paddingBottom) || 0, right: parseFloat(cs.paddingRight) || 0 };
        const o = g.SA || {};
        if (sa.top !== o.top || sa.left !== o.left || sa.bottom !== o.bottom || sa.right !== o.right) { g.SA = sa; setTimeout(() => { Game.shared.tick += 1; }, 0); }
        g.menuW = w; g.menuH = h;
        this.layoutButtons();
    }
    layoutButtons() {
        const g = this.g;
        const w = this.canvas.bw, h = this.canvas.bh;
        const vmin = Math.min(w, h) / 100;
        const bs = [0.8, 1, 1.25][g.BSZ];
        const dw = cl(22 * vmin, 72, 104) * bs, bw = cl(19 * vmin, 62, 90) * bs;
        const sa = g.SA;
        const fs = h <= 480 ? 13 : 15;
        if (g.HAND === 1) {
            this.dashB.setFrame(24 + sa.left, h - 28 - sa.bottom - dw, dw, dw);
            this.bombB.setFrame(24 + sa.left + dw + 14, h - 30 - sa.bottom - bw, bw, bw);
        } else {
            this.dashB.setFrame(w - 24 - sa.right - dw, h - 28 - sa.bottom - dw, dw, dw);
            this.bombB.setFrame(w - 24 - sa.right - dw - 14 - bw, h - 30 - sa.bottom - bw, bw, bw);
        }
        this.dashB.setFont(fs, 800);
        this.bombB.setFont(h <= 480 ? 13 : 14, 800);
    }

    tick(n) {
        const g = this.g;
        // CADisplayLink は 60fps に固定。速い画面（120Hz など）では1回おきにする
        // （90Hz・144Hz でも平均 60 回になるよう、次に動かす時刻を持っておく）
        if (this.last !== 0 && n < this.nextT - 0.004) return;
        this.nextT = (this.nextT || n) + 1 / 60;
        if (this.nextT < n) this.nextT = n + 1 / 60;   // 大きく遅れたら今から数え直す
        const raw = this.last === 0 ? 0 : n - this.last;
        this.last = n;
        this.perf(raw);
        this._keyJoy();
        g.frame(raw);
        // ボタンの表示
        const show = g.S === 'play';
        this.dashB.isHidden = !show; this.bombB.isHidden = !show;
        const P = g.P;
        if (show && P != null) {
            const st = (P.dash <= 0) + '|' + (P.dash > 0 ? P.dash.toFixed(1) : '') + '|' + (P.bm >= 100) + '|' + g.HAND + '|' + g.BSZ + '|' + g.lang;
            if (st !== this.lastStyle) {
                this.lastStyle = st;
                this.dashB.el.style.background = P.dash <= 0 ? '#1b1b1b' : '#6b6b6b';
                this.dashB.label.style.color = '#efeee6';
                this.dashB.setText(P.dash > 0 ? P.dash.toFixed(1) : tr('ダッシュ'));
                const rd = P.bm >= 100;
                this.bombB.el.style.background = rd ? '#b34a40' : '#d9d8cf';
                this.bombB.label.style.color = rd ? '#efeee6' : '#1b1b1b';
                this.bombB.setText(tr('ボム'));
                this.layoutButtons();
            }
        }
        this.canvas.draw();
        if (typeof renderUI === 'function') renderUI();
    }
    /// 元の perfTick（FPS表示と、重いときの解像度自動調整）
    perf(r) {
        const g = this.g;
        if (r <= 0 || r > 0.5) return;
        this.fe += (r - this.fe) * 0.05; this.facc += r; this.ff += 1;
        if (this.facc >= 0.5) {
            const v = Math.trunc(rounded(this.ff / this.facc)); this.ff = 0; this.facc = 0;
            const s = g.FPSON === 1 ? v + ' FPS' : '';
            if (g.hud.fps !== s) g.hud.fps = s;
        }
        if (g.S === 'play') {
            if (this.fe > 0.024) {
                this.fc += 1;
                if (this.fc > 120 && this.D > 1) { this.D = Math.max(1, this.D - 0.25); this.fc = 0; this.fe = 1.0 / 60; this.canvas.setSize(this.canvas.bw, this.canvas.bh, this.D); }
            } else { this.fc = 0; }
        }
    }

    // ===== ウェブ版だけ：キーボード（元のウェブ版と同じ WASD/矢印で移動・Space/Shift でダッシュ・E/Q でボム・Esc/P でポーズ）=====
    _keys() {
        this.keys = {};
        const isField = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
        const kc = e => ({ KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyE: 'e', KeyQ: 'q', KeyP: 'p' })[e.code] || (e.key.length === 1 ? e.key.toLowerCase() : e.key);
        window.addEventListener('keydown', e => {
            if (isField(e.target)) return;
            const g = this.g, k = kc(e);
            this.keys[k] = 1;
            if (e.repeat) { if (g.S === 'play' && (k === ' ' || k.startsWith('Arrow'))) e.preventDefault(); return; }
            if (k === ' ' || k === 'Shift') g.dash();
            if (k === 'e' || k === 'q') g.bomb();
            if ((k === 'Escape' || k === 'p') && (g.S === 'play' || g.S === 'pause')) g.pause();
            if (g.S === 'play' && (k === ' ' || k.startsWith('Arrow'))) e.preventDefault();
        });
        window.addEventListener('keyup', e => { this.keys[kc(e)] = 0; });
        window.addEventListener('blur', () => { this.keys = {}; });
    }
    /// キーの入力を「仮想スティック」（id = -1）にして g.joy に入れる。指のスティックがあればそちらが優先
    _keyJoy() {
        const g = this.g, k = this.keys;
        const ix = (k.d || k.ArrowRight ? 1 : 0) - (k.a || k.ArrowLeft ? 1 : 0), iy = (k.s || k.ArrowDown ? 1 : 0) - (k.w || k.ArrowUp ? 1 : 0);
        const kj = g.joy != null && g.joy.id === -1;
        if (g.S === 'play' && (ix !== 0 || iy !== 0)) {
            if (g.joy == null || kj) g.joy = { sx: 0, sy: 0, x: ix * 50, y: iy * 50, id: -1 };
        } else if (kj) g.joy = null;
    }
}
PlayView.active = null;
