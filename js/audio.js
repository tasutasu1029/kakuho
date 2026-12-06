'use strict';
// Audio.swift の写し
// アプリは元の Web Audio（OscillatorNode + GainNode + DynamicsCompressor）を自前で合成して再現している。
// ウェブ版は元と同じく Web Audio そのもので鳴らす（波形・周波数の指数ランプ・音量の指数減衰・コンプレッサーの値はアプリと同じ）。
// Web Audio はユーザー操作の後でないと鳴らないので、最初の pointerdown / keydown などで AudioContext を作って resume する。

class Synth {
    constructor() {
        this.ac = null;          // AudioContext
        this.mg = null;          // コンプレッサー（元の MG()）
        this.voices = [];        // 鳴っている音（アプリと同じく最大 160）
        this.started = false;
        this._unlock = () => this._onGesture();
        if (typeof window !== 'undefined' && window.addEventListener) {
            for (const ev of ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown', 'click']) {
                window.addEventListener(ev, this._unlock, { capture: true, passive: true });
            }
        }
    }

    /// AudioContext（なければ作る）
    _ctx() {
        if (this.ac) return this.ac;
        if (typeof window === 'undefined') return null;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { this.ac = new AC(); } catch (e) { return null; }
        return this.ac;
    }
    /// DynamicsCompressor(threshold -14dB, knee 30, ratio 6, attack .003, release .25) → gain .9 → 出力
    MG() {
        if (!this.mg) {
            const ac = this.ac;
            const c = ac.createDynamicsCompressor();
            c.threshold.value = -14; c.knee.value = 30; c.ratio.value = 6; c.attack.value = 0.003; c.release.value = 0.25;
            const g2 = ac.createGain();
            g2.gain.value = 0.9;
            c.connect(g2).connect(ac.destination);
            this.mg = c;
        }
        return this.mg;
    }
    _resume() {
        const ac = this.ac;
        if (ac && ac.state !== 'running' && ac.state !== 'closed') { try { const p = ac.resume(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
    }
    /// ユーザー操作のたびに：まだ鳴らせない状態なら AudioContext を作って resume（iOS は無音を 1 つ鳴らすと確実）
    _onGesture() {
        const ac = this._ctx();
        if (!ac || ac.state === 'running') return;
        this._resume();
        try {
            const b = ac.createBuffer(1, 1, ac.sampleRate), s = ac.createBufferSource();
            s.buffer = b; s.connect(ac.destination); s.start(0);
        } catch (e) { }
    }
    /// 今鳴らしてよいか（止まっている間に予約すると、再開したときにまとめて鳴ってしまうので捨てる）
    _ready() {
        const ac = this._ctx();
        if (!ac) return null;
        if (ac.state === 'running') return ac;
        this._resume();
        // ユーザー操作の最中なら（resume が間に合っていなくても）予約してよい
        const ua = typeof navigator !== 'undefined' ? navigator.userActivation : null;
        return ua && ua.isActive ? ac : null;
    }
    _add(src, end) {
        const vs = this.voices;
        vs.push({ src, end });
        if (vs.length > 160) {
            const now = this.ac.currentTime;
            for (let i = vs.length - 1; i >= 0; i--) if (vs[i].end <= now) vs.splice(i, 1);
            while (vs.length > 160) { const v = vs.shift(); try { v.src.stop(); } catch (e) { } }
        }
    }

    start() {
        if (this.started) return;
        this.started = true;
        this._ctx();
        this._resume();
    }

    restart() {
        this._resume();
    }

    /// tone(f,d,t,v,sl)
    tone(f, d, w, v, sl) {
        if (!(v > 0) || !(d > 0)) return;
        w = Synth._wave(w);
        if (w === 'noise') { this.noise(d, v); return; }   // アプリでは noise の波形は noise() と同じ音
        const ac = this._ready();
        if (!ac) return;
        try {
            const n = ac.currentTime, o = ac.createOscillator(), a = ac.createGain();
            o.type = w;
            o.frequency.setValueAtTime(f, n);
            if (sl) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + sl), n + d);
            a.gain.setValueAtTime(v, n);
            a.gain.exponentialRampToValueAtTime(0.001, n + d);
            o.connect(a).connect(this.MG());
            o.start(n);
            o.stop(n + d);
            this._add(o, n + d);
        } catch (e) { }
    }
    /// noise(d,v)
    noise(d, v) {
        if (!(v > 0)) return;
        const ac = this._ready();
        if (!ac) return;
        try {
            const sr = ac.sampleRate, len = Math.max(1, Math.trunc(d * sr));
            const buf = ac.createBuffer(1, len, sr), da = buf.getChannelData(0);
            for (let i = 0; i < len; i++) da[i] = (Math.random() * 2 - 1) * (1 - i / len);
            const s = ac.createBufferSource(), gn = ac.createGain();
            s.buffer = buf; gn.gain.value = v;
            s.connect(gn).connect(this.MG());
            const n = ac.currentTime;
            s.start(n);
            this._add(s, n + len / sr);
        } catch (e) { }
    }

    /// Synth.Wave（.square など）→ Web Audio の type 文字列。数（rawValue）や文字列でもよい
    static _wave(w) {
        if (w == null) return 'square';
        if (typeof w === 'number') return ['sine', 'square', 'sawtooth', 'triangle', 'noise'][w] || 'square';
        return w;
    }
}
/// enum Wave { sine, square, sawtooth, triangle, noise }（値は Web Audio の type と同じ文字列）
Synth.Wave = Object.freeze({ sine: 'sine', square: 'square', sawtooth: 'sawtooth', triangle: 'triangle', noise: 'noise' });
Synth.shared = new Synth();
