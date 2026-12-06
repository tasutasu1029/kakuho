'use strict';
// Game.swift の写し（ゲームの中身すべて）
// ・Swift の構造体（EBullet / Particle / Ring など）はふつうのオブジェクト { x, y, ... } で作る
// ・Swift の `for e in E`（配列のコピーを回す）は、途中で E が変わることがあるので E.slice() を回す
// ・`removeAll { }` は filter で新しい配列にする（Swift と同じく、回している途中のコピーには影響しない）

// ===== 小道具（このファイルだけで使う）=====
/// 波形：audio.js が Synth.Wave を持っていればその値に、なければ名前の文字列のまま渡す
function _gmW(t) { return (typeof t === 'string' && typeof Synth !== 'undefined' && Synth.Wave && Synth.Wave[t] != null) ? Synth.Wave[t] : t; }
function _gmIsInt(v) { return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v); }
function _gmIsObj(v) { return v != null && typeof v === 'object' && !Array.isArray(v); }
/// [String: Int] として読めればその辞書、読めなければ null（Swift の try? と同じく全部か無し）
function _gmDictInt(v) {
    if (!_gmIsObj(v)) return null;
    const o = {};
    for (const k of Object.keys(v)) { if (!_gmIsInt(v[k])) return null; o[k] = v[k]; }
    return o;
}
function _gmDictBool(v) {
    if (!_gmIsObj(v)) return null;
    const o = {};
    for (const k of Object.keys(v)) { if (typeof v[k] !== 'boolean') return null; o[k] = v[k]; }
    return o;
}
// ===== Card / HudState / HudModel =====
let _gmCardSeq = 0;
/// Card(ic:n:d:m:L:rt:mu:sy:w:) { f }。id は通し番号（Swift の UUID の代わり）
function Card(o, f) {
    return { id: ++_gmCardSeq, ic: o.ic, n: o.n, d: o.d, m: o.m, L: o.L, rt: o.rt ?? 0, mu: o.mu ?? '', sy: o.sy ?? null, w: o.w ?? 1, f: f || o.f };
}
function HudState() {
    return {
        hpR: 1.0, hpT: 'HP 100/100', xpR: 0.0, lvT: 'Lv.1', score: 0, wave: '準備中', time: '0:00',
        cb: '—', cbOn: false, cbHot: false,
        dashRd: true, dashT: 'ダッシュ', bm: 0.0, bmRd: false,
        cdn: '',
        parts: [],   // [表示名, id, lv, 耐久の残り（-1＝耐久なし）, 次に攻撃を受けるか]
        duSegs: [],  // HPバーに重ねるパーツの耐久（古い順）
        sub: '',     // スコアの下の小さな表示（ベストまであと何点・今回の設計図）
        lab: '',     // 角砲ラボの統計表示
    };
}
class HudModel {
    constructor() { this.s = HudState(); this.fps = ''; }
}

class Game {
    constructor() {
        this.hud = new HudModel();

        // ===== 画面・UI 状態 =====
        this.screen = 'title';
        this.dir = 0;
        this.wipe = 0;
        this.toastText = '';
        this.toastColor = '#b34a40';
        this.toastWarn = false;
        this.toastOn = false;
        this.chapName = '';
        this.chapText = '';
        this.chapId = 0;
        this.chapOn = false;
        this.lvlTitle = '';
        this.cards = [];
        this.rrText = '';
        this.rrHidden = false;
        this.rrDim = false;
        this.lvlLocked = false;
        this.lvlLockMs = 900.0;
        this.lvlReady = 0;
        this.lvlId = 0;
        this.overStats = [];   // [[名前, 値], ...]
        this.overBuild = '';
        this.nbText = '';
        this.newBest = false;
        this.rank = '';
        this.tip = '';
        this.pauseStats = [];  // [[名前, 値], ...]
        this.cfmText = '';
        this.proText = '';
        this.copyLabel = '結果をコピー';
        this.resetLabel = '記録をリセット';
        this.AT = 0;
        this.tick = 0;     // 汎用の再描画トリガー
        this.scrSeq = 0;   // 画面切替ごとに増える（新しい画面を前面に）
        this.cfmYes = () => { };
        this.cfmNo = () => { };

        // ===== 設定 =====
        this.MV = 0.8;
        this.SEV = 0.8;
        this.AIM = 0;
        this.HAND = 0;
        this.BSZ = 1;
        this.FX = 1;
        this.FPSON = 0;
        this.SHK = 1;
        this.DMN = 1;
        this.FULL = 1;
        this.VIB = 1;
        this.PEN = 1;   // 手描きノート風
        this.lang = 'ja';
        this.snd = 2.0;

        // ===== ゲーム状態 =====
        this.S = 'title';
        this.P = null;
        this.E = []; this.B = []; this.EB = []; this.GM = []; this.PT = []; this.TX = []; this.RG = [];
        this.MN = []; this.DR = []; this.TR = []; this.EM = []; this.LT = []; this.WL = []; this.DEC = [];
        this.hs = 0.0; this.T = 0.0; this.sh = 0.0; this.wave = 0; this.sp = 0.0; this.score = 0; this.kills = 0;
        this.cam = { x: WS / 2, y: WS / 2 };
        this.joy = null;   // { sx, sy, x, y, id }
        this.aim = null;   // { sx, sy, x, y, id }
        this.hurt = 0.0; this.tt = 0.0;
        this.DTR = [];   // ダッシュの残像（タイトル画面と同じ演出）
        this.LK = 0.0; this.CD = 0.0; this.cb = 0; this.cbT = 0.0; this.seen = {}; this.lastBy = ''; this.CH = false; this.DF = 1; this.MC = 0; this.BK = 0;
        this.LCH = 0; this.WQ = 0; this.WSP = 0; this.WTM = 0.0; this.WIN = 0.0;
        this.MT = Meta();
        this.AG = {};
        this.best = 0;
        this.INTRO = []; this.introTier = null;   // 顔見せで出す敵 [種類, 格]
        // 出撃準備で選ぶもの（保存される）と、今のプレイで使っている値
        this.SW = Math.trunc(Store.num('sdh_sw') ?? 1); this.TL = Math.trunc(Store.num('sdh_tl') ?? 0);
        this.runSW = 1; this.runTL = 0;
        // ===== 角砲ラボ（調整版アプリ）だけで使う =====（ラボ以外のコードからも参照される分だけ）
        this.labGod = false; this.labSpeed = 1; this.labStats = true; this.labAuto = false; this.labSW = 1;
        this.labDps = 0.0; this.labTakenW = 0.0; this.labDealtW = 0.0; this.labXPW = 0.0; this.labT0 = 0.0; this.labKW = 0;
        this.labTTK = new Array(40).fill(0); this.labTTKn = new Array(40).fill(0);
        this.labLast = '';
        this.labBot = false;
        this.bpRun = 0;                     // このプレイでもう受け取った設計図（ボス撃破）
        this.hitW = false; this.nhs = 0;    // このウェーブで攻撃を受けたか・ノーダメージの連続回数
        this.bestShown = false;             // プレイ中に「ハイスコア更新！」を出したか
        this.preSel = false;                // 途中から出撃：始める前のまとめ選択中
        this.goldW = false; this.BD = 0; this.MU = {}; this.SM = 1.0; this.GK = 0; this.EK = 0; this.CL = 0;
        this.DAILY = false; this.seed = 1; this.MUs = {}; this.DFs = 1;
        this.LKE = null;
        this.LQ = []; this.LSC = false; this.PH = false; this.LKM = 0.0; this.PU = 0.0;
        this.pdCount = 0;   // 画面に触れている指の数（PD.size）
        this.setBack = 'menu';
        this.tuneBack = 'menu';   // 角砲ラボの調整画面から戻る先
        this.inRun = false;   // 中断・再開の対象になるプレイ中か
        this.WIP = false;
        this.mt = 0.0; this.ms = 0; this.inM = false;
        this.MS = null;
        this.PI = 0; this.PCB = null;
        this.rsT = false;
        this.lkTimer = null;
        // 画面サイズ（ゲーム単位）
        this.W = 1206.0; this.H = 557.0; this.Z = 0.7;
        this.SA = { top: 0, left: 0, bottom: 0, right: 0 };
        this.vw = 844.0; this.vh = 390.0;
        this.SV = true;
        /// デイリーではカードとドロップも日付から決める（全員が同じ条件）
        this.cardR = new SRng(1); this.dropR = new SRng(1);
        this.CONE = 0.7;
        this.toastSeq = 0;
        this.hf = 0;
        this.menuW = 844.0; this.menuH = 390.0;
        this._AGL = null;

        // ===== 初期化（localStorage 読み込み）=====
        { const s = Store.str('sdh_m'); if (s != null) { const m = Meta.decode(s); if (m) this.MT = m; } }
        this.DF = Math.trunc(Store.num('sdh_d') ?? 1);
        { const s = Store.str('sdh_a'); if (s != null) { try { const a = _gmDictInt(JSON.parse(s)); if (a) this.AG = a; } catch (e) { } } }
        this.FX = Store.str('sdh_f') === '0' ? 0 : 1;
        this.best = Math.trunc(Store.num('sdh_b') ?? 0);
        this.snd = Store.num('sdh_s') ?? 2;
        this.MV = Store.num('sdh_mv') ?? 0.8;
        this.SEV = Store.num('sdh_sv') ?? 0.8;
        this.FPSON = Math.trunc(Store.num('sdh_fps') ?? 0);
        this.AIM = Math.trunc(Store.num('sdh_aim2') ?? 0);
        this.HAND = Math.trunc(Store.num('sdh_hand') ?? 0);
        this.BSZ = Math.trunc(Store.num('sdh_bs') ?? 1);
        this.BD = Math.trunc(Store.num('sdh_bd') ?? 0);
        { const s = Store.str('sdh_mu'); if (s != null) { try { const m = _gmDictBool(JSON.parse(s)); if (m) this.MU = m; } catch (e) { } } }
        this.SHK = Math.trunc(Store.num('sdh_shk') ?? 1);
        this.DMN = Math.trunc(Store.num('sdh_dmn') ?? 1);
        this.FULL = Math.trunc(Store.num('sdh_full') ?? 1);
        this.VIB = Math.trunc(Store.num('sdh_vib') ?? 1);
        this.PEN = Math.trunc(Store.num('sdh_pen') ?? 1);
        {
            let pl = '';
            try { pl = (navigator.languages && navigator.languages[0]) || navigator.language || ''; } catch (e) { }
            this.lang = Store.str('sdh_lang') ?? (pl.startsWith('ja') ? 'ja' : 'en');
        }
        LANG = this.lang;
    }

    /// 今のプレイの脅威レベルが n 以上か
    th(n) { return this.runTL >= n; }
    /// もらえる設計図の倍率（研究「解析力」と脅威レベル）
    bpMul() { return (1 + this.rl('an') * 0.05) * (1 + BP_TL * this.runTL); }
    /// コンボによるスコア倍率
    cbMul(c) { return 1 + Math.min(c, 50) * 0.04; }

    labLine() {
        const t = Math.max(1, this.T - this.labT0);
        const ttk = [];
        for (let i = 0; i < 40; i++) if (this.labTTKn[i] > 0) ttk.push((i === 0 ? '通常' : tierName(i)) + ' ' + (this.labTTK[i] / this.labTTKn[i]).toFixed(1) + '秒');
        return 'W' + this.wave + '（' + fmt(t) + '） 撃破 ' + this.labKW + '  与ダメ/秒 ' + Math.trunc(this.labDealtW / t) + '\n　被ダメ/分 ' + Math.trunc(this.labTakenW / t * 60) + '  経験値/分 ' + Math.trunc(this.labXPW / t * 60) + (ttk.length === 0 ? '' : '\n　倒すまで ' + ttk.join('・'));
    }
    labWaveReset() { this.labTakenW = 0; this.labDealtW = 0; this.labXPW = 0; this.labT0 = this.T; this.labKW = 0; this.labTTK = new Array(40).fill(0); this.labTTKn = new Array(40).fill(0); }

    svM() { Store.set('sdh_m', Meta.encode(this.MT)); }
    saveAG() { Store.set('sdh_a', JSON.stringify(this.AG)); }
    setLang(l) { this.lang = l; LANG = l; Store.set('sdh_lang', l); this.tick += 1; }
    /// 全画面の設定が変わったとき（Swift の .fullChanged 通知の代わり。ユーザー操作の中で呼ぶこと）
    fullChanged() {
        try {
            if (this.FULL === 1) { if (!document.fullscreenElement && document.documentElement.requestFullscreen) { const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => { }); } }
            else if (document.fullscreenElement && document.exitFullscreen) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => { }); }
        } catch (e) { }
    }

    // ===== 音 =====
    tone(f, d = 0.1, t = 'square', v = 0.04, sl = 0) {
        const vv = v * (this.inM ? this.MV : this.SEV);
        if (vv <= 0) return;
        Synth.shared.tone(f, d, _gmW(t), vv, sl);
    }
    noise(d, v) {
        const vv = v * (this.inM ? this.MV : this.SEV);
        if (vv <= 0) return;
        Synth.shared.noise(d, vv);
    }
    fanfare() { [523.0, 659, 784, 1047].forEach((f, i) => { after(i * 70, () => { this.tone(f, 0.22, 'triangle', 0.06); }); }); }
    vib(k) { if (this.VIB === 1) Haptics.play(k); }
    uiTone() { this.tone(520, 0.05, 'square', 0.03); this.tone(780, 0.07, 'square', 0.02); }

    // ===== デイリー用乱数 =====
    RS() {
        if (!this.DAILY) return rnd();
        this.seed = (this.seed + 0x6D2B79F5) | 0;
        let t = this.seed >>> 0;
        const s = this.seed >>> 0;
        t = Math.imul(s ^ (s >>> 15), (1 | s)) >>> 0;
        t = (((t + (Math.imul(t ^ (t >>> 7), (61 | t)) >>> 0)) >>> 0) ^ t) >>> 0;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    R2(a, b) { return a + this.RS() * (b - a); }
    cr() { return this.DAILY ? this.cardR.next() : rnd(); }
    dr() { return this.DAILY ? this.dropR.next() : rnd(); }
    shuf(a0) {
        const a = a0.slice();
        if (a.length < 2) return a;
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.min(i, Math.trunc(this.cr() * (i + 1)));
            const x = a[i]; a[i] = a[j]; a[j] = x;
        }
        return a;
    }
    dk() {
        const c = new Date();
        return c.getFullYear() * 10000 + (c.getMonth() + 1) * 100 + c.getDate();
    }

    // ===== 画面遷移 =====
    _go(s) {
        this.S = s;
        if (s !== 'play') this.toastOn = false;
        this.scrSeq += 1;
        this.screen = Game.SCR.has(s) ? s : '';
        this.tick += 1;
    }
    go(s) {
        const f = this.S;
        if ((['diff', 'over', 'cfm', 'pro', 'menu'].includes(f) && s === 'play') || (['pause', 'cfm', 'over'].includes(f) && s === 'menu')) {
            if (this.WIP) return;
            this.WIP = true;
            this.wipe = 1;
            after(260, () => {
                this.dir = 0;
                this._go(s);
                this.wipe = 2;
                after(330, () => { this.wipe = 0; this.WIP = false; });
            });
            return;
        }
        const a = Game.DEP[s], b = Game.DEP[f];
        if (a != null && b != null) this.dir = a > b ? 1 : -1; else this.dir = 0;
        this._go(s);
    }

    // ===== reset / start =====
    reset() {
        const p = new Player();
        // 研究（設計図で買ったずっと残る強化）を反映
        const rv = id => { const r = RES.find(q => q.id === id); return r.per * this.rl(id); };
        p.sp = PB_SP; p.rate = PB_RATE; p.mag = PB_MAG; p.dcd = PB_DCD; p.dinv = PB_DINV; p.rr = Math.trunc(PB_RR); p.bsp = PB_BSP;
        p.hp = rounded((PB_HP + rv('hp')) * P_HPM); p.mh = p.hp;
        p.dmg = PB_DMG * (1 + rv('dm') / 100) * P_DMGM;
        p.rate *= 1 / (1 + rv('rt') / 100);
        p.reg += rv('rg');
        p.sp *= 1 + rv('sp') / 100;
        p.mag *= 1 + rv('mg') / 100;
        p.xg *= 1 + rv('xp') / 100;
        p.crit += rv('cr') / 100;
        p.bm = PB_BM + rv('bm');
        p.rr += Math.trunc(rv('rr'));
        this.P = p;
        this.E = []; this.B = []; this.EB = []; this.GM = []; this.PT = []; this.TX = []; this.RG = []; this.MN = []; this.DR = []; this.TR = []; this.EM = []; this.LT = []; this.DTR = [];
        this.DEC = [];
        for (let i = 0; i < 50; i++) { const x = R(0, WS), y = R(0, WS), s = R(40, 160); this.DEC.push({ x, y, s }); }
        this.seen = {}; this.cb = 0; this.MC = 0; this.BK = 0;
        const wl = [];
        for (let i = 0; i < 22; i++) { const x = this.R2(150, WS - 350), y = this.R2(150, WS - 250), w = this.R2(60, 200), h = this.R2(40, 140); wl.push({ x, y, w, h }); }
        this.WL = wl.filter(q => hyp(q.x + q.w / 2 - WS / 2, q.y + q.h / 2 - WS / 2) > 300);
        this.T = 0; this.sh = 0; this.wave = 0; this.sp = 0; this.WQ = 0; this.WSP = 0; this.WTM = 0; this.WIN = 0.9; this.score = 0; this.kills = 0;
        this.cam = { x: this.P.x, y: this.P.y };
        this.LKE = null;
    }
    start() {
        this.LKE = null;
        this.inRun = true; this.clearRun();
        if (this.DAILY) { this.seed = this.dk() | 0; this.dropR = new SRng(BigInt.asUintN(64, BigInt(this.dk()) * 2654435761n)); }
        // 今回のプレイの脅威レベル・開始ウェーブ（デイリーは固定）
        this.runTL = this.DAILY ? 0 : Math.min(this.TL, this.threatMax());
        this.runSW = this.DAILY ? 1 : (this.SW > 1 && (this.MT.st?.w ?? 0) >= this.SW ? this.SW : 1);
        this.bpRun = 0; this.hitW = false; this.nhs = 0; this.bestShown = false; this.preSel = false;
        this.reset(); this.applyLoadout(); this.lvlUp(2); this.CD = 3;
        const P = this.P;
        if (this.th(7)) P.rr = 0;
        if (this.runSW > 1) {
            // 途中から出撃：飛ばした分の強化を、始める前にまとめて選ぶ（10ウェーブごとに強化6回＋パーツ1つ）
            const k = Math.trunc((this.runSW - 1) / 10);
            this.wave = this.runSW - 1;
            this.LQ = new Array(k).fill(1).concat(new Array(6 * k).fill(0)); this.preSel = true;
            for (let i = 0; i < 6 * k; i++) { P.lv += 1; P.nx = nextNx(P.lv, P.nx); }
            for (const r of ROSTER) if (r.w < this.runSW) this.seen[r.k] = true;   // もう知っている敵の紹介は出さない
        }
        this.tone(520, 0.25, 'sawtooth', 0.05, 600);
    }
    applyLoadout() {
        const P = this.P;
        const b = this.BD < BODIES.length ? BODIES[this.BD] : BODIES[0];
        P.bk = b.k;
        P.mh = rounded(P.mh * (1 + b.hp) * (this.MU.glass === true ? 0.3 : 1));
        P.hp = P.mh; P.sp *= b.sp; P.dmg *= b.dm; P.rate *= b.rt;
        for (const [s, id, lv] of b.start) P.pt[s] = new Part(id, lv);
        this.SM = (this.MU.fast === true ? 1.2 : 1) * (this.MU.swarm === true ? 1.3 : 1) * (this.MU.glass === true ? 1.8 : 1) * (this.MU.noheal === true ? 1.3 : 1) * (1 + 0.15 * this.runTL);
        this.GK = 0; this.EK = 0; this.CL = 0;
    }

    // ===== 演出 =====
    toast(m, c = null, w = false) {
        this.toastWarn = w; this.toastText = m; this.toastColor = c ?? '#b34a40'; this.toastOn = true;
        this.toastSeq += 1;
        after(1400, () => { this.toastOn = false; });
    }
    burst(x, y, gray = false, n = 10, v = 160) {
        for (let i = 0; i < n; i++) {
            const a = R(0, TAU), s = R(v * 0.3, v);
            this.PT.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: R(0.3, 0.7), m: 0.7, c: gray ? '#6b6b6b' : '#1b1b1b', r: R(1.5, 4) });
        }
    }
    showChap(i) {
        const c = i === 5 ? ENDING : CHAPTERS[i];
        this.chapName = c.n; this.chapText = c.t; this.chapId += 1; this.chapOn = true;
        const id = this.chapId;
        after(4300, () => { if (this.chapId === id) this.chapOn = false; });
        this.tone(220, 0.5, 'sine', 0.06, 110);
    }
    chIdx() { return Math.min(4, Math.trunc((Math.max(this.wave, 1) - 1) / 10)); }

    // ===== 敵の出現 =====
    removeE(e) { e.removed = true; this.E = this.E.filter(q => q !== e); }
    spawn(k, tier = null, ang = null) {
        const P = this.P;
        const nm = NM[k];
        if (nm != null && this.seen[k] !== true) { this.seen[k] = true; this.toast(nm); }
        if (this.MT.cx == null) this.MT.cx = {};
        if (this.MT.cx[k] == null) this.MT.cx[k] = { s: 1, k: 0 };
        const t = ETT[k];
        const d = R(620, 760), f = [0.7, 1, 1.4][this.DF];
        let x = 0.0, y = 0.0, n = 0;
        do {
            const a = ang != null ? ang + R(-0.35, 0.35) : R(0, TAU);
            x = cl(P.x + Math.cos(a) * d, 40, WS - 40); y = cl(P.y + Math.sin(a) * d, 40, WS - 40);
            const bad = hyp(x - P.x, y - P.y) < 420 || this.inW(x, y);
            if (!bad) break;
            n += 1;
        } while (n <= 10);
        const w5 = Math.trunc(this.wave / 5);
        const bt = ((w5 - 1) % 5 + 5) % 5;
        const tr = t.boss ? Math.max(0, Math.trunc((w5 - 1) / 5)) : t.gold ? 0 : Math.max(this.th(10) ? 1 : 0, tier ?? this.rollTier(k));
        const hp = (t.boss ? t.hp * BOSSHP[bt] * bossTRv(tr) * BOSS_HPM * f * (this.th(3) ? 1.3 : 1) : t.hp * tierHPv(tr) * f) * EHP * (this.th(9) ? 1.2 : 1);
        const q = new Enemy(k, Object.assign({}, tierT(t, tr)), x, y, hp);   // ET は構造体（コピー）
        q.ws = 0.6; q.ph = R(0, TAU);
        q.tr = tr; q.el = tr > 0 && !t.boss; q.dm = tierDM(t.boss, bt, tr);
        if (t.boss) { q.bt = bt; q.t.d = t.d * q.dm; }
        this.E.push(q);
    }
    /// その敵の上の格が出る確率（その種類の登場から TIER_W ウェーブ後に1段ずつ解禁）
    /// 解禁直後はほんの少しだけ混ざり、ウェーブを重ねるごとに少しずつ増える。
    /// 段ごとに上限があり、上の段が増えても下の段や通常の敵は減らない（通常の敵はいつも4割ほど残る）
    rollTier(k) {
        const r = ROSTER.find(q => q.k === k);
        if (r == null) return 0;
        const d = r.w;
        const up = this.th(2) ? 0.03 : 0;
        let x = this.RS(), acc = 0.0;
        // 上の格から順に割合を取る。合計が TIER_TOT に届いたら、それより下の格は出ない（通常の敵はいつも残る）
        for (let i = this.tierTop(); i >= 1; i--) {
            const a = this.wave - (d + this.tierW(i));
            if (a < 0) continue;
            const s = Math.min(tierCapv(i), TIER_P0 + up + TIER_PG * a, TIER_TOT - acc);
            if (s <= 0) break;
            acc += s; x -= s;
            if (x < 0) return i;
        }
        return 0;
    }
    /// 今のウェーブで出うる一番上の格
    tierTop() {
        let i = TIER_W.length - 1;
        while (1 + this.tierW(i + 1) <= this.wave && i < 98) i += 1;
        return i;
    }
    /// 格が解禁されるまでのウェーブ数（「上の格の敵が早く出る」では2/3に）
    tierW(i) { return this.th(2) ? Math.trunc(rounded(tierWv(i) * 0.67)) : tierWv(i); }
    /// このウェーブで新しく登場する敵と、新しく出る格（格ごとの種類の一覧）
    debuts() {
        const n = ROSTER.filter(r => r.w === this.wave).map(r => r.k);
        const up = [];
        const top = this.tierTop();
        for (let i = 0; i <= top; i++) up.push(i === 0 ? [] : ROSTER.filter(r => r.w + this.tierW(i) === this.wave).map(r => r.k));
        return { n, up };
    }
    pickE() {
        if (this.wave > 1 && !this.goldW && this.RS() < GOLD_P) { this.goldW = true; return 'q'; }
        // 登場したばかりの敵・強化種・上位種は、そのウェーブ中に数体だけ「顔見せ」で出す
        if (this.INTRO.length > 0 && this.RS() < 0.18) { const q = this.INTRO.shift(); this.introTier = q[1]; return q[0]; }
        // 弱い順に1種類ずつ増える。新しい敵は最初は1割ほどで、6ウェーブほどかけて普通の量になる。黒い四角はだんだん減る
        const ks = [], ws = [];
        let sum = 0.0;
        for (const r of ROSTER) {
            if (!(this.wave >= r.w)) continue;
            const a = this.wave - r.w;
            const w = r.k === 'g' ? Math.max(0.8, 4 - 0.25 * (this.wave - 1)) : Math.min(1, (this.th(6) ? 0.7 : NEW_E0) + NEW_EG * a);
            ks.push(r.k); ws.push(w); sum += w;
        }
        let x = this.RS() * sum;
        for (let i = 0; i < ks.length; i++) { x -= ws[i]; if (x < 0) return ks[i]; }
        return ks.length > 0 ? ks[ks.length - 1] : 'g';
    }

    dmgP(n) {
        const P = this.P;
        if (P.inv > 0) return;
        const d = n * P.arm * (1 - this.rl('df') * 0.02) * EDMG;
        this.hitW = true; this.nhs = 0;
        // パーツは本体の上に重なっている：まず新しく付けたパーツの耐久が減り、0で壊れる（あふれた分は本体に来ない）
        const k = this.duSlots()[0];
        const p = k != null ? P.pt[k] : null;
        if (k != null && p != null) {
            p.du -= d / this.duCap();
            if (p.du <= 0) { this.brk(k); return; }
        } else P.hp -= d;
        if (P.th > 0) {
            for (const e of this.E.slice()) if (hyp(e.x - P.x, e.y - P.y) < 130) this.hit(e, P.dmg * 2 * P.th, P.x, P.y, 320);
            this.RG.push({ x: P.x, y: P.y, r: 8, m: 130 });
        }
        P.inv = 0.7; this.sh = 10; this.hurt = 0.4; this.hs = 0.08;
        this.vib(HK.hit);
        this.tone(110, 0.25, 'sawtooth', 0.07, -60);
    }

    // ===== 入力 =====
    manAim() {
        const a = this.aim;
        if (a != null) {
            const dx = a.x - a.sx, dy = a.y - a.sy;
            return hyp(dx, dy) > 10 ? Math.atan2(dy, dx) : null;
        }
        return null;
    }
    aimFire() { return this.aim != null; }
    assist(a) {
        const P = this.P;
        let bd = 0.3;
        let bt = null;
        for (const e of this.E) {
            if (e.ws > 0) continue;
            const dx = e.x - P.x, dy = e.y - P.y, d = hyp(dx, dy);
            if (d < 30 || d > 560) continue;
            const df = wrapPI(Math.atan2(dy, dx) - a);
            if (Math.abs(df) < bd) { bd = Math.abs(df); bt = df; }
        }
        return bt == null ? a : a + bt * 0.65;
    }

    // ===== メインの更新（upd）=====
    onScr(e) {
        const sx = e.x - this.cam.x + this.W / 2, sy = e.y - this.cam.y + this.H / 2, r = e.t.r;
        return sx > -r && sx < this.W + r && sy > -r && sy < this.H + r;
    }
    upd(dt) {
        if (this.CD > 0) { this.CD -= dt; return; }
        this.cbT -= dt;
        if (this.cbT <= 0 && this.cb > 0) {
            if (this.cb >= 10) this.toast('コンボ終了（' + this.cb + '）', '#6b6b6b');
            this.cb = 0;
        }
        this.T += dt;
        if (Math.floor(this.T) !== Math.floor(this.T - dt)) this.chkAg();
        this.tt += dt;
        this.waveStep(dt);
        const P = this.P;
        let ix = 0.0, iy = 0.0;
        const j = this.joy;
        if (j != null) {
            const dx = j.x - j.sx, dy = j.y - j.sy, l = hyp(dx, dy);
            if (l > 8) { ix = dx / Math.max(l, 50); iy = dy / Math.max(l, 50); }
        }
        const il = hyp(ix, iy);
        if (il > 1) { ix /= il; iy /= il; }
        if (il > 0.1) { P.dx = ix; P.dy = iy; }
        P.dash -= dt;
        if (P.dt > 0) {
            P.dt -= dt; P.vx = P.dx * 720; P.vy = P.dy * 720;
            this.DTR.push({ x: P.x, y: P.y, a: P.ang, l: 0.28 });
        } else {
            P.vx += (ix * P.sp * P.spm - P.vx) * Math.min(1, dt * 10);
            P.vy += (iy * P.sp * P.spm - P.vy) * Math.min(1, dt * 10);
        }
        P.x = cl(P.x + P.vx * dt, 20, WS - 20); P.y = cl(P.y + P.vy * dt, 20, WS - 20);
        { const pw = { x: P.x, y: P.y, wt: 0, wnx: 0, wny: 0 }; this.wallPush(pw, 20); P.x = pw.x; P.y = pw.y; }
        P.inv -= dt; this.hurt -= dt;
        for (const q of this.DTR) q.l -= dt;
        this.DTR = this.DTR.filter(q => !(q.l <= 0));
        if (P.hp / P.mh < 0.3 && Math.floor(this.T * 2) !== Math.floor((this.T - dt) * 2)) this.tone(220, 0.08, 'square', 0.03);
        this.heal(Math.min(P.reg, 5) * dt * (P.syn.fort === true && hyp(P.vx, P.vy) < 30 ? 2 : 1));

        // 照準
        if (this.AIM === 2) {
            const a = this.manAim();
            if (a != null) { P.fa = a; P.fu = true; }
            else if (!P.fu && hyp(P.vx, P.vy) > 30) P.fa = Math.atan2(P.vy, P.vx);
        }
        let tg = null;
        let td = 560.0;
        for (const e of this.E) {
            if (!this.onScr(e)) continue;
            if (this.AIM === 2 && Math.abs(wrapPI(Math.atan2(e.y - P.y, e.x - P.x) - P.fa)) > this.CONE) continue;
            const d = hyp(e.x - P.x, e.y - P.y) * (e.t.shield ? 1.5 : e.t.boss ? 0.45 : 1);
            if (d < td) { td = d; tg = e; }
        }
        {
            const l = this.LKE;
            if (l != null) {
                if (!this.E.includes(l)) this.LKE = null;
                else if (!(l.ws > 0) && this.onScr(l) && hyp(l.x - P.x, l.y - P.y) <= 600) tg = l;
            }
        }
        let wf = tg != null;
        if (this.AIM === 2) {
            P.ta = tg != null ? Math.atan2(tg.y - P.y, tg.x - P.x) : P.fa; wf = tg != null;
        } else if (this.AIM === 1) {
            const a = this.manAim(), act = this.aimFire();
            const l = this.LKE;
            if (act) { if (a != null) P.ta = this.assist(a); wf = true; }
            else if (l != null && tg === l) { P.ta = Math.atan2(l.y - P.y, l.x - P.x); wf = true; }
            else { if (a != null) P.ta = a; wf = false; }
        } else if (tg != null) P.ta = Math.atan2(tg.y - P.y, tg.x - P.x);
        else if (hyp(P.vx, P.vy) > 20) P.ta = Math.atan2(P.vy, P.vx);
        {
            const d = wrapPI(P.ta - P.ang);
            P.ang += d * (1 - Math.exp(-22 * dt));
            P.ang = fmod(fmod(P.ang + Math.PI, TAU) + TAU, TAU) - Math.PI;
            P.al = Math.abs(wrapPI(P.ta - P.ang));
        }
        P.cd -= dt;
        this.parts(dt); this.drones(dt);
        if (wf && P.cd <= 0 && P.al < 0.3) this.fire();
        if (P.nova > 0) {
            P.nt -= dt;
            if (P.nt <= 0) {
                P.nt = 5 - P.nova * 0.7;
                this.RG.push({ x: P.x, y: P.y, r: 10, m: 150 + P.nova * 30 });
                for (const e of this.E.slice()) if (hyp(e.x - P.x, e.y - P.y) < 170 + P.nova * 30) this.hit(e, 28 * P.nova + P.dmg, P.x, P.y, 260);
                this.tone(200, 0.4, 'sine', 0.06, 300);
            }
        }
        for (const q of this.RG) q.r += dt * 520;
        this.RG = this.RG.filter(q => !(q.r >= q.m));

        // 自弾
        for (const b of this.B) {
            if (b.hm) {
                let t2 = null;
                let td2 = 1e18;
                for (const e of this.E) {
                    if (e.ws > 0) continue;
                    const d2 = (e.x - b.x) * (e.x - b.x) + (e.y - b.y) * (e.y - b.y);
                    if (d2 < td2) { td2 = d2; t2 = e; }
                }
                const l = this.LKE;
                if (l != null && !(l.ws > 0)) t2 = l;
                if (t2 != null) {
                    const ta = Math.atan2(t2.y - b.y, t2.x - b.x);
                    let ca = Math.atan2(b.vy, b.vx);
                    const da = wrapPI(ta - ca);
                    ca += da * Math.min(1, dt * 6);
                    const s2 = hyp(b.vx, b.vy);
                    b.vx = Math.cos(ca) * s2; b.vy = Math.sin(ca) * s2; b.a = ca;
                }
            }
            b.x += b.vx * dt; b.y += b.vy * dt; b.l -= dt;
        }
        const snapE = this.E.slice();
        for (const b of this.B) {
            for (const e of snapE) {
                if (b.l <= 0) break;
                if (b.h.includes(e) || e.ws > 0) continue;
                if (hyp(b.x - e.x, b.y - e.y) < e.t.r + 5) {
                    b.h.push(e);
                    if (this.shd(e, b)) {
                        b.l = 0; e.sb += 1;
                        if (e.sb >= 8) { e.brk = true; this.burst(e.x, e.y, true, 18, 220); this.tone(180, 0.2, 'square', 0.05); }
                        this.burst(b.x, b.y, true, 4, 90); this.tone(260, 0.05, 'square', 0.03);
                    } else {
                        this.hit(e, P.dmg * b.dm * R(0.9, 1.15), b.x, b.y, 120);
                    }
                    const pv = b.p; b.p -= 1;
                    if (pv <= 0) b.l = 0;
                }
            }
        }
        this.B = this.B.filter(b => b.l > 0 && !this.inW(b.x, b.y) && b.x > 0 && b.y > 0 && b.x < WS && b.y < WS);

        // 敵
        const nc = this.E.filter(e => !(e.ws > 0) && e.t.d > 0 && hyp(e.x - P.x, e.y - P.y) < e.t.r + 20 * P.bk + 12).length;
        const ez = ESPD * (this.DF === 0 ? 0.85 : 1);   // 敵の速さはウェーブで変わらない（強化種は少し速い）
        for (const e of this.E.slice()) {
            if (e.removed) continue;
            if (e.ws > 0) { e.ws -= dt; continue; }
            const n0 = this.EB.length;
            try {
                const t = e.t, dx = P.x - e.x, dy = P.y - e.y;
                let d = hyp(dx, dy); if (d === 0) d = 1;
                e.h -= dt; e.sc -= dt; e.kc -= dt;
                if (t.shield) {
                    let w = Math.atan2(dy, dx) - e.fa;
                    w = fmod(w + Math.PI * 3, Math.PI * 2) - Math.PI;
                    e.fa += cl(w, -1.3 * dt, 1.3 * dt);
                }
                let m = t.sp * ez * (this.MU.fast === true ? 1.25 : 1) * (t.s === 3 ? 1 + Math.sin(this.T * 3 + e.ph) * 0.4 : 1);
                if (t.sh > 0 && d < 420 && !e.gh) m *= 0.15;
                if (t.charge) {
                    e.cd = (e.cd ?? R(1, 3)) - dt;
                    if (e.tg > 0) { m = 0; e.tg -= dt; if (e.tg <= 0) e.dd = 0.5; }
                    else if (e.dd > 0) {
                        // 突進：小分けに進んで、壁に当たったらそこで止まる（壁を突き抜けない）
                        m = 0; e.dd -= dt;
                        const ns = Math.max(1, Math.trunc(Math.ceil(640 * dt / 6)));
                        for (let i = 0; i < ns; i++) {
                            e.x = cl(e.x + e.cx * 640 * dt / ns, 10, WS - 10); e.y = cl(e.y + e.cy * 640 * dt / ns, 10, WS - 10);
                            const w0 = e.wt; e.wt = 0; this.wallPushE(e, t.r);
                            if (e.wt > 0) { e.dd = 0; break; } else e.wt = w0;
                        }
                    }
                    else if (e.cd <= 0 && d < 520) { e.tg = 0.7; e.cd = R(2.5, 4) * (t.boss ? 1 : tv(TIER_CD, e.tr)); e.cx = dx / d; e.cy = dy / d; }
                }
                if (t.bomb) {
                    if (e.fz > 0) {
                        m = 0; e.fz -= dt;
                        if (e.fz <= 0) {
                            this.RG.push({ x: e.x, y: e.y, r: 8, m: 90 });
                            if (hyp(P.x - e.x, P.y - e.y) < 104) { this.lastBy = '自爆四角'; this.dmgP(25 * e.dm); }
                            this.burst(e.x, e.y, false, 20, 260); this.sh = Math.max(this.sh, 12); this.tone(90, 0.3, 'sawtooth', 0.06, -40);
                            this.removeE(e); continue;
                        }
                    } else if (d < 110) e.fz = 0.8;
                }
                if (t.boss) { const r = this.bossAI(e, dt, dx, dy, d); if (r != null) m = r; }
                if (t.gold) {
                    m = -m * 0.9;
                    e.lf = (e.lf ?? 14) - dt;
                    if (e.lf <= 0) { this.burst(e.x, e.y, false, 10, 120); this.removeE(e); continue; }
                }
                if (t.snipe) {
                    const kp = e.gh ? 1 : d < 300 ? -1 : d > 430 ? 1 : 0;
                    m = kp !== 0 ? m * kp : 0;
                    e.sn = (e.sn ?? R(1, 3)) - dt;
                    if (e.tl > 0) {
                        m = 0; e.tl -= dt;
                        if (e.tl > 0.25) { e.ax = P.x; e.ay = P.y; }
                        if (e.tl <= 0) {
                            const a = Math.atan2(e.ay - e.y, e.ax - e.x);
                            this.EB.push({ x: e.x, y: e.y, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, l: 2, big: true, dm: 1.0 });
                            this.tone(500, 0.1, 'square', 0.05, -300);
                        }
                    } else if (e.sn <= 0 && d < 620) { e.tl = 0.9; e.sn = R(3, 4.5) * tv(TIER_CD, e.tr); e.ax = P.x; e.ay = P.y; }
                }
                if (t.heal) {
                    const kp = e.gh ? 1 : d < 260 ? -1 : d > 340 ? 1 : 0;
                    m = kp !== 0 ? m * kp : 0;
                    e.hc = (e.hc ?? 2) - dt;
                    if (e.hc <= 0) {
                        e.hc = 2.5 * tv(TIER_CD, e.tr);
                        for (const o2 of this.E) if (o2 !== e && hyp(o2.x - e.x, o2.y - e.y) < 220 && o2.hp < o2.mh) o2.hp = Math.min(o2.mh, o2.hp + o2.mh * 0.15);
                        this.RG.push({ x: e.x, y: e.y, r: 8, m: 200 });
                    }
                }
                if (t.orbit) {
                    const k2 = d > 240 ? 1 : d < 190 ? -1 : 0;
                    e.x += (dx / d * k2 * m * 0.8 - dy / d * m) * dt;
                    e.y += (dy / d * k2 * m * 0.8 + dx / d * m) * dt;
                    m = 0;
                    e.os = (e.os ?? 1.5) - dt;
                    if (e.os <= 0 && d < 600) { e.os = 2.2 * tv(TIER_CD, e.tr); this.EB.push({ x: e.x, y: e.y, vx: dx / d * 230, vy: dy / d * 230, l: 4, big: false, dm: 1.0 }); }
                }
                if (t.lay) {
                    e.ly = (e.ly ?? 1.5) - dt;
                    if (e.ly <= 0) { e.ly = 2.2 * tv(TIER_CD, e.tr); if (this.EM.length < 40) this.EM.push({ x: e.x, y: e.y, t: 0, d: false }); }
                }
                if (t.spawn) {
                    e.sw = (e.sw ?? 3) - dt;
                    if (e.sw <= 0) {
                        e.sw = 6 * tv(TIER_CD, e.tr);
                        if (this.E.length < 70 && this.E.filter(q => q.par === e).length <= 4 && e.nk < 12) {
                            e.nk += 2;
                            for (let i = 0; i < 2; i++) {
                                const mm = ETT.m;
                                const c = new Enemy('m', Object.assign({}, tierT(mm, e.tr)), e.x + R(-20, 20), e.y + R(-20, 20), mm.hp * tierHPv(e.tr) * [0.7, 1, 1.4][this.DF]);
                                c.kx = R(-200, 200); c.ky = R(-200, 200); c.par = e; c.tr = e.tr; c.dm = e.dm;
                                this.E.push(c);
                            }
                        }
                    }
                }
                e.kx *= 0.88; e.ky *= 0.88;
                // 進む向き：ふだんは自機へ。壁に詰まって回り込み中は、壁の角の先へ
                let mx = dx / d, my = dy / d;
                if (e.wpT > 0) {
                    e.wpT -= dt;
                    const wx = e.wpx - e.x, wy = e.wpy - e.y, wd = hyp(wx, wy);
                    if (wd < t.r + 6) e.wpT = 0; else { mx = wx / wd; my = wy / wd; }
                }
                // 1フレームで大きく動く（突進・吹き飛び）ときは小分けにして、壁を飛び越えないようにする
                const sx = mx * m * dt + e.kx * dt, sy = my * m * dt + e.ky * dt;
                const ns = Math.max(1, Math.trunc(Math.ceil(hyp(sx, sy) / Math.max(4, t.r * 0.5))));
                for (let i = 0; i < ns; i++) { e.x += sx / ns; e.y += sy / ns; this.wallPushE(e, t.r); }
                if (!(e.wt > 0) && e.sk > 0) e.sk = Math.max(0, e.sk - dt);
                if (e.wt > 0) {
                    e.wt -= dt; e.sk += dt;
                    if (e.sk > 1.5 && e.wpT <= 0) this.detour(e);
                    const tx = -e.wny, ty = e.wnx, sg = (tx * mx + ty * my) > 0 ? 1 : -1;
                    e.x += tx * sg * m * 0.9 * dt; e.y += ty * sg * m * 0.9 * dt;
                    this.wallPushE(e, t.r);
                }
                if (t.sh > 0 && e.sc <= 0 && d < 520) {
                    e.sc = t.sh;
                    if (t.boss && e.bt === 1) {
                        for (let i = -3; i <= 3; i++) { const a = Math.atan2(dy, dx) + i * 0.14; this.EB.push({ x: e.x, y: e.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, l: 5, big: false, dm: 1.0 }); }
                    } else if (t.boss && e.bt === 0) {
                        for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + this.T; this.EB.push({ x: e.x, y: e.y, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, l: 5, big: false, dm: 1.0 }); }
                    } else { const bv = 210 * tv(TIER_BV, e.tr) * (this.th(5) ? 1.2 : 1); this.EB.push({ x: e.x, y: e.y, vx: dx / d * bv, vy: dy / d * bv, l: 4, big: false, dm: 1.0 }); }
                }
                if (t.d > 0 && d < t.r + 20 * P.bk + 12 && P.inv <= 0) {
                    this.lastBy = NMS[e.k] ?? '';
                    this.dmgP(t.d * 0.9 * Math.min(2.5, 1 + 0.25 * Math.max(0, nc - 1)) * (this.DF === 0 ? 0.75 : 1));
                }
            } finally {
                if (e.dm !== 1 && this.EB.length > n0) { for (let i = n0; i < this.EB.length; i++) this.EB[i].dm = e.dm; }
            }
        }
        // 敵同士の押し合い（グリッド）
        {
            const gr = new Map();
            const cs = 128.0;
            this.E.forEach((e, i) => {
                e.idx = i;
                if (e.ws > 0) return;
                const k = Math.trunc(e.x / cs) * 10000 + Math.trunc(e.y / cs);
                let l = gr.get(k);
                if (!l) { l = []; gr.set(k, l); }
                l.push(e);
            });
            for (const a of this.E) {
                if (a.ws > 0) continue;
                const cx = Math.trunc(a.x / cs), cy = Math.trunc(a.y / cs);
                for (let ox = -1; ox <= 1; ox++) {
                    for (let oy = -1; oy <= 1; oy++) {
                        const l = gr.get((cx + ox) * 10000 + cy + oy);
                        if (!l) continue;
                        for (const b of l) {
                            if (!(b.idx > a.idx)) continue;
                            let dx = b.x - a.x, dy = b.y - a.y;
                            const s2 = a.t.r + b.t.r + 2;
                            if (Math.abs(dx) < s2 && Math.abs(dy) < s2) {
                                if (dx === 0 && dy === 0) { dx = R(-1, 1); dy = R(-1, 1); }
                                let d = hyp(dx, dy); if (d === 0) d = 1;
                                if (d < s2) {
                                    const f = (s2 - d) * 0.5, ab = a.t.boss, bb = b.t.boss;
                                    if (!ab) { a.x -= dx / d * (bb ? f * 2 : f); a.y -= dy / d * (bb ? f * 2 : f); }
                                    if (!bb) { b.x += dx / d * (ab ? f * 2 : f); b.y += dy / d * (ab ? f * 2 : f); }
                                }
                            }
                        }
                    }
                }
            }
        }
        if (P.dt <= 0) {
            for (const e of this.E) {
                if (e.ws > 0) continue;
                const dx = e.x - P.x, dy = e.y - P.y, pr = e.t.r + 20 * P.bk, d = hyp(dx, dy);
                if (d < pr) {
                    const nx = d > 0.01 ? dx / d : 1, ny = d > 0.01 ? dy / d : 0;
                    if (e.t.boss) { P.x -= nx * (pr - d); P.y -= ny * (pr - d); }
                    else { e.x += nx * (pr - d) * 0.6; e.y += ny * (pr - d) * 0.6; this.wallPushE(e, e.t.r); }
                }
            }
        }
        {
            const n = this.EB.length;
            for (let i = 0; i < n; i++) {
                const q = this.EB[i];
                q.x += q.vx * dt; q.y += q.vy * dt; q.l -= dt;
                if (hyp(q.x - P.x, q.y - P.y) < 16 && q.l > 0) {
                    q.l = 0; this.lastBy = '敵の弾'; this.dmgP((q.big ? 18 : 10) * q.dm);
                }
            }
        }
        this.EB = this.EB.filter(q => q.l > 0 && !this.inW(q.x, q.y));
        if (this.EB.length > 350) this.EB.splice(0, this.EB.length - 350);
        // 欠片
        for (const q of this.GM) {
            const dx = P.x - q.x, dy = P.y - q.y, d = hyp(dx, dy);
            if (d < P.mag * P.mgm || q.f) {
                q.f = true;
                const dd = d === 0 ? 1 : d;
                q.x += dx / dd * (380 + q.t * 200) * dt; q.y += dy / dd * (380 + q.t * 200) * dt; q.t += dt;
            }
            if (d < 18) {
                q.d = true;
                if (q.heal) this.heal(18);
                else if (q.k === 'vac') { for (const z of this.GM) z.f = true; this.toast('吸引！'); }
                else if (q.k === 'shd') { P.inv = Math.max(P.inv, 5); this.toast('バリア！'); }
                else { P.xp += q.v * P.xg; this.labXPW += q.v * P.xg; if (P.syn.har === true) this.heal(0.25); }
                this.tone(900 + Math.min(P.xp, 5) * 40, 0.05, 'sine', 0.03);
            }
        }
        this.GM = this.GM.filter(q => !q.d);
        if (P.xp >= P.nx) { P.xp -= P.nx; P.lv += 1; P.nx = nextNx(P.lv, P.nx); this.lvlUp(0); return; }
        if (this.CH) { this.CH = false; this.lvlUp(1); return; }
        for (const q of this.PT) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94; q.l -= dt; }
        this.PT = this.PT.filter(q => !(q.l <= 0));
        for (const q of this.TX) { q.y -= 40 * dt; q.l -= dt; }
        this.TX = this.TX.filter(q => !(q.l <= 0));
        this.cam.x += (P.x - this.cam.x) * Math.min(1, dt * 6); this.cam.y += (P.y - this.cam.y) * Math.min(1, dt * 6); this.sh *= 0.88;
        if (P.hp <= 0) { this.die(); return; }
    }

    // ===== 命中 =====
    hit(e, d0, x, y, kb) {
        const P = this.P;
        let d = d0;
        const cr = P.crit > 0 && rnd() < P.crit;
        if (cr) d *= 2;
        e.hp -= d; e.h = 0.08;
        if (e.t.boss && !e.p2 && e.hp > 0 && e.hp < e.mh * 0.5) {
            e.p2 = true; e.sc = 0;
            for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; this.EB.push({ x: e.x, y: e.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, l: 4, big: false, dm: e.dm }); }
            this.RG.push({ x: e.x, y: e.y, r: 8, m: 260 }); this.sh = Math.max(this.sh, 16); this.toast('形態変化', '#b34a40', true); this.vib(HK.phase); this.tone(80, 0.5, 'sawtooth', 0.07, -30);
        }
        const a = Math.atan2(e.y - y, e.x - x);
        if (!e.t.boss && (e.kc <= 0 || kb >= 250)) { e.kx += Math.cos(a) * kb; e.ky += Math.sin(a) * kb; e.kc = 0.25; }
        this.burst(x, y, false, 3, 100);
        { const tx = e.x + R(-14, 14), ty = e.y - e.t.r - R(0, 16); this.TX.push({ x: tx, y: ty, s: rounded(d), c: cr, l: 0.6 }); }
        if (e.hp <= 0 && !e.dead) {
            e.dead = true; this.kills += 1;
            if (!e.t.boss) {
                for (let i = 0; i < 5; i++) { const a2 = R(0, TAU), v = R(60, 200); this.PT.push({ x: e.x, y: e.y, vx: Math.cos(a2) * v, vy: Math.sin(a2) * v, l: 0.45, m: 0.45, c: e.t.gold ? '#c9a227' : '#1b1b1b', r: R(2.5, 5) }); }
            }
            if (this.MT.cx == null) this.MT.cx = {};
            { const rec = Object.assign({ s: 1, k: 0 }, this.MT.cx[e.k] || {}); rec.k += 1; this.MT.cx[e.k] = rec; }
            if (e.t.gold) this.GK += 1;
            if (e.el) { this.EK += 1; if (this.dr() < (e.tr >= 2 ? 0.2 : 0.06)) { const k = this.dr() < 0.5 ? 'vac' : 'shd'; this.GM.push(this._gem(e.x, e.y, 0, false, k)); } }
            if (P.vp > 0 && this.MU.noheal !== true) {
                if (this.T - P.hw0 >= 1) { P.hw0 = this.T; P.hw = 0; }
                const hv = Math.min(P.vp, VP_CAP - P.hw);
                if (hv > 0) { P.hw += hv; this.heal(hv); }
            }
            P.bm = Math.min(100, P.bm + (e.t.boss ? 40 : BOMB_GAIN) * P.bmx);
            this.score += rounded(e.t.xp * 10 * (1 + this.wave * 0.1) * this.cbMul(this.cb) * [0.7, 1, 1.4][this.DF] * this.SM);
            this.cb += 1; this.cbT = 2; this.MC = Math.max(this.MC, this.cb);
            if (this.cb === 10 || this.cb === 25 || this.cb === 50) {
                this.toast(this.cb + 'コンボ！ スコア×' + this.cbMul(this.cb).toFixed(1), '#3f5e52');
                this.tone(this.cb === 50 ? 1320 : this.cb === 25 ? 1100 : 880, 0.18, 'triangle', 0.06, 300); this.vib(HK.lvl);
                this.RG.push({ x: P.x, y: P.y, r: 10, m: this.cb === 50 ? 260 : 160 });
            }
            this.burst(e.x, e.y, false, e.t.boss ? 60 : 16, e.t.boss ? 380 : 200);
            this.tone(e.t.boss ? 70 : 160, e.t.boss ? 0.7 : 0.15, 'sawtooth', 0.05, -60);
            this.noise(e.t.boss ? 0.4 : 0.05, e.t.boss ? 0.15 : 0.04);
            const n = e.t.boss ? 14 : e.t.gold ? 10 : 1;
            for (let i = 0; i < n; i++) {
                const mul = n > 1 ? 1 : 0;
                const gx = e.x + R(-20, 20) * mul, gy = e.y + R(-20, 20) * mul;
                const gq = this._gem(gx, gy, ((e.t.boss || e.t.gold) ? Math.ceil(e.t.xp / n) : e.t.xp) * (1 + this.wave * GEM_WAVE));
                if (!e.t.boss && !e.t.gold) gq.tr = e.tr;
                this.GM.push(gq);
            }
            if (this.dr() < (this.MU.noheal === true ? 0 : e.t.boss ? 1 : HEAL_DROP * P.lk)) this.GM.push(this._gem(e.x + 8, e.y, 0, true));
            const it = this.dr(), ik = this.dr();
            if (it < 0.02 * P.lk) this.GM.push(this._gem(e.x - 8, e.y, 0, false, ik < 0.5 ? 'vac' : 'shd'));
            if (e.t.boss) { this.BK += 1; this.CH = true; this.sh = 24; this.hs = 0.2; this.toast('BOSS 撃破！'); this.vib(HK.boss); this.bossBP(e); }
            if (e.t.split) {
                for (let i = 0; i < 2; i++) {
                    const m = ETT.m;
                    const c = new Enemy('m', Object.assign({}, tierT(m, e.tr)), e.x + R(-14, 14), e.y + R(-14, 14), m.hp * tierHPv(e.tr) * [0.7, 1, 1.4][this.DF]);
                    c.kx = R(-260, 260); c.ky = R(-260, 260); c.tr = e.tr; c.dm = e.dm;
                    this.E.push(c);
                }
            }
            this.removeE(e);
        }
    }
    /// Gem(x:y:v:heal:k:)（Entities.swift のクラスと同じ項目を持つオブジェクト）
    _gem(x, y, v, heal = false, k = null) { return { x, y, v, t: 0, f: false, d: false, heal, k, tr: 0 }; }

    // ===== レベルアップ =====
    lkd() {
        const t = nowMs();
        if (t < this.LK) return true;
        if (this.PH) {
            if (t < this.LKM && (this.pdCount > 0 || t - this.PU < 500)) return true;
            this.PH = false;
        }
        return false;
    }
    lvlShow() {
        if (this.S === 'play') { if (this.LQ.length > 0) this.lvlUp0(this.LQ.shift()); this.LSC = false; }
        else if (this.S === 'pause') after(300, () => { this.lvlShow(); });
        else { this.LQ = []; this.LSC = false; }
    }
    lvlUp(ch, now = false) {
        if (ch === 2) { this.LQ = []; this.LSC = false; this.lvlUp0(ch); return; }
        if (now) { this.lvlUp0(ch); return; }
        this.LQ.push(ch);
        if (this.LSC) return;
        this.LSC = true; this.hs = Math.max(this.hs, 0.5); this.toast('レベルアップ！', '#3f5e52'); this.tone(660, 0.12, 'triangle', 0.05, 300);
        after(500, () => { this.lvlShow(); });
    }
    lvlUp0(ch) {
        const P = this.P;
        this.go('lvl'); this.LCH = ch;
        const pre = this.preSel;   // 途中から出撃するときの、始める前の選択
        this.lvlTitle = ch === 2 ? '最初の構えを選択' : ch === 1 ? (pre ? '途中から出撃：パーツを1つ選択' : 'ボス報酬：パーツを1つ選択') : (pre ? '途中から出撃：強化を選択（残り' + (this.LQ.length + 1) + '）' : 'レベルアップ！');
        this.rrHidden = ch === 2;
        this.rrText = '引き直し（残り' + P.rr + '）';
        this.rrDim = P.rr === 0;
        const lt = ch === 2 ? 500.0 : 900.0;
        this.LK = nowMs() + lt; this.PH = this.pdCount > 0; this.LKM = nowMs() + 2500;
        this.lvlLockMs = lt; this.lvlLocked = true; this.lvlId += 1;
        if (this.lkTimer != null) clearInterval(this.lkTimer);
        const tm = setInterval(() => {
            const k = this.lkd();
            if (this.lvlLocked !== k) this.lvlLocked = k;
            if (!k) { clearInterval(tm); this.lvlReady += 1; }
        }, 80);
        this.lkTimer = tm;
        this.fanfare(); this.vib(HK.lvl);
        if (this.DAILY) this.cardR = new SRng(BigInt.asUintN(64, BigInt(this.dk()) * 1000003n + BigInt(P.lv) * 7919n + BigInt(Math.max(0, 2 - P.rr)) * 131n + BigInt(ch) * 17n + BigInt(this.BK)));
        const a = this.pool(ch);
        this.cards = a;
        if (a.length === 0) { P.hp = P.mh; this.go('play'); }
    }
    evoCard() {
        const P = this.P;
        const F = P.pt.F;
        const id = F.id;
        if (id == null) return null;
        const q = EVR[id];
        if (q == null || F.evo || !(F.lv >= 4) || !((P.ups[q[0]] ?? 0) >= q[1])) return null;
        const nm = PN[id].n;
        return Card({ ic: id, n: '進化 ' + nm, d: '弾数と威力が大きく増える。機体に枠が付く', m: 1, L: 0, rt: 2, mu: '進化' }, () => {
            F.evo = true; this.toast('進化：' + nm, '#3f5e52'); this.RG.push({ x: this.P.x, y: this.P.y, r: 10, m: 260 }); this.tone(520, 0.3, 'triangle', 0.06, 600);
        });
    }
    pick(u) {
        if (this.lkd()) return;
        u.f(); this.tone(880, 0.15, 'triangle', 0.06, 400); this.go('play'); this.chkSyn();
        if (this.LQ.length === 0) this.preSel = false;
        if (this.LQ.length > 0) after(350, () => { this.lvlShow(); });
    }
    reroll() {
        if (this.lkd() || this.P.rr < 1) return;
        this.P.rr -= 1; this.lvlUp(this.LCH, true);
    }
    pk(arr, n) {
        const o = [], a = arr.slice();
        while (o.length < n && a.length > 0) {
            const t = a.reduce((s, c) => s + c.w, 0);
            let x = this.cr() * t;
            let i = 0;
            while (i < a.length - 1) { x -= a[i].w; if (x > 0) i += 1; else break; }
            o.push(a.splice(i, 1)[0]);
        }
        return o;
    }
    /// 強化を全部取り終えたあとに出るカード。超過火力・超過連射は FB_N 回まで（それ以降は応急修理だけ）
    get FB() {
        const P = this.P;
        const left = Math.trunc(FB_N) - P.fbn;
        const heal = Card({ ic: 'hp', n: '応急修理', d: 'HPを全回復', m: 1, L: 0 }, () => { this.P.hp = this.P.mh; });
        if (left <= 0) return [heal];
        const tail = FB_N >= 999 ? '（上限なし）' : '（あと' + left + '回）';
        return [
            Card({ ic: 'dmg', n: '超過火力', d: 'ダメージ +基本の' + rounded(FB_D * 100) + '%' + tail, m: 1, L: 0 }, () => { if (this.P.dmgB <= 0) this.P.dmgB = this.P.dmg; this.P.dmg += this.P.dmgB * FB_D; this.P.fbn += 1; }),
            heal,
            Card({ ic: 'rate', n: '超過連射', d: '連射 +基本の' + rounded(FB_R * 100) + '%' + tail, m: 1, L: 0 }, () => { if (this.P.rateB <= 0) this.P.rateB = this.P.rate; this.P.rate = Math.max(0.12, 1 / (1 / this.P.rate + FB_R / this.P.rateB)); this.P.fbn += 1; }),
        ];
    }
    pool(ch) {
        const P = this.P;
        if (ch === 2) {
            return [
                Card({ ic: 'dmg', n: '重砲型', d: '火力+45%・貫通+1・連射はやや遅い', m: 1, L: 0 }, () => { this.P.dmg *= 1.45; this.P.pierce += 1; this.P.rate *= 1.15; }),
                Card({ ic: 'rate', n: '連射型', d: '連射が大きく上がる・火力-10%・走る速さ+8%', m: 1, L: 0 }, () => { this.P.rate *= 0.68; this.P.dmg *= 0.9; this.P.sp *= 1.08; }),
                Card({ ic: 'hp', n: '堅陣型', d: '最大HP+60・毎秒HP回復+1', m: 1, L: 0 }, () => { this.P.mh += 60; this.P.hp = this.P.mh; this.P.reg += 1; }),
            ];
        }
        const q = Object.assign({}, P.pt);
        const SCL = new Set(['dmg', 'rate', 'spd', 'mag', 'hp', 'reg', 'dc', 'crit', 'xpg', 'vp']);
        const lk = P.lk;
        const st = U.filter(u => (P.ups[u.id] ?? 0) < u.m).map(u => {
            const x = this.cr(), pe = EPIC_P * lk + Math.min(this.wave, 40) * 0.0012, pr2 = RARE_P * lk;
            const rt = SCL.has(u.id) ? (x < pe ? 2 : x < pe + pr2 ? 1 : 0) : 0;
            const mu = [1, 1.5, 2.2][rt];
            const L = P.ups[u.id] ?? 0;
            const sy0 = SYN.find(y => P.syn[y.id] !== true && y.ids.includes(u.id));
            const sy = sy0 != null ? sy0.n : null;
            return Card({
                ic: u.id, n: u.n, d: upDesc(u), m: u.m, L, rt, mu: rt > 0 ? (mu === 1.5 ? '1.5' : '2.2') : '', sy,
                w: (L > 0 ? 1.7 : 1) * (sy != null ? 1.4 : 1),
            }, () => {
                this.P.ups[u.id] = (this.P.ups[u.id] ?? 0) + 1; u.f(this.P, mu);
            });
        });
        const pr = [];
        for (const id of PN_ORDER) {
            if (id === 'cannon' || this.MT.un[id] == null) continue;
            const p = PN[id];
            let k = null;
            if (p.s === 'LR') {
                k = ['L', 'R'].find(s => q[s].id === id && q[s].lv < 4) ?? ['L', 'R'].find(s => q[s].id == null) ?? this.shuf(['L', 'R'].filter(s => q[s].id !== id))[0] ?? null;
            } else {
                const c = q[p.s];
                k = (c.id === id ? c.lv < 4 : true) ? p.s : null;
            }
            if (k == null) continue;
            const kk = k;
            const c = q[kk], up = c.id === id;
            const cid = c.id;
            const clv = c.lv;
            pr.push(Card({ ic: id, n: (up ? '強化 ' : cid != null ? '交換 ' : '装着 ') + p.n, d: p.d + (cid != null && !up ? '（' + PN[cid].n + 'と入替）' : ''), m: 4, L: up ? clv : 0 }, () => {
                this.P.pt[kk] = new Part(id, up ? clv + 1 : 1);
            }));
        }
        let r;
        if (ch !== 0) r = this.shuf(pr).slice(0, 3);
        else {
            let l = [];
            const e = this.evoCard();
            if (e != null) l.push(e);
            if (pr.length > 0 && this.cr() < 0.55) l.push(this.shuf(pr)[0]);
            l = l.concat(this.pk(st, 3));
            r = l.slice(0, 3);
            const fb = this.FB;
            while (r.length < 3) r.push(fb[r.length % fb.length]);
        }
        return r;
    }
    chkSyn() {
        const P = this.P;
        for (const y of SYN) {
            if (!(P.syn[y.id] !== true && y.c(P))) continue;
            P.syn[y.id] = true; if (y.ap) y.ap(P);
            this.toast('共鳴：' + y.n + '　' + y.d, '#3f5e52'); this.vib(HK.syn); this.RG.push({ x: P.x, y: P.y, r: 10, m: 220 }); this.tone(660, 0.25, 'triangle', 0.06, 500);
            after(120, () => { this.tone(990, 0.3, 'triangle', 0.06, 300); });
        }
    }

    // ===== 撃墜 =====
    die() {
        const P = this.P;
        this.chkAg(); this.S = 'over';
        this.inRun = false; this.clearRun();
        // 設計図：スコア÷200 ＋ 実際に遊んだウェーブ×2（ボス撃破の分はその場で受け取り済み）
        const gain = rounded((this.score / BP_SCORE + Math.max(0, this.wave - this.runSW + 1) * BP_WAVE) * this.bpMul());
        this.MT.bp += gain;
        const pW = this.MT.st?.w ?? 0, pK = this.MT.bstK ?? 0, pC = this.MT.bstC ?? 0, pS = this.best;
        this.MT.bstK = Math.max(pK, this.kills); this.MT.bstC = Math.max(pC, this.MC);
        this.MT.h = (this.MT.h ?? []).concat([{ s: this.score, w: this.wave }]).slice(-5);
        this.MT.lb = (this.MT.lb ?? []).concat([{ s: this.score, w: this.wave, b: this.BD, t: Date.now(), d: this.DAILY ? 1 : 0 }]).sort((a, b) => b.s - a.s).slice(0, 10);
        if (this.DAILY) { if (this.MT.dly == null) this.MT.dly = {}; const dk = String(this.dk()); this.MT.dly[dk] = Math.max(this.MT.dly[dk] ?? 0, this.score); }
        const st = Object.assign({ r: 0, k: 0, w: 0, t: 0 }, this.MT.st || {});
        st.r += 1; st.k += this.kills; st.w = Math.max(st.w, this.wave); st.t += rounded(this.T);
        this.MT.st = st;
        this.svM();
        const nb = this.score > this.best;
        if (nb) { this.best = this.score; Store.set('sdh_b', this.best); }
        this.burst(P.x, P.y, true, 50, 300); this.tone(120, 0.9, 'sawtooth', 0.08, -90); this.vib(HK.die);
        // 自己ベストを超えた項目には ↑ を付ける
        const up = (v, p) => String(v) + (p > 0 && v > p ? ' ↑' : '');
        this.overStats = [['スコア', up(this.score, pS)], ['生存時間', fmt(this.T)], ['撃破数', up(this.kills, pK)], ['到達レベル', 'Lv.' + P.lv], ['ウェーブ', up(this.wave, pW)], ['倒された相手', this.lastBy === '' ? '—' : this.lastBy], ['最大コンボ', up(this.MC, pC)]];
        if (this.runTL > 0) this.overStats.push(['脅威レベル', String(this.runTL)]);
        if (this.runSW > 1) this.overStats.push(['開始ウェーブ', String(this.runSW)]);
        this.overBuild = '構成：' + this.BLD();
        this.newBest = nb;
        this.nbText = (nb ? 'ハイスコア更新！' : 'ハイスコア ' + this.best) + '　設計図 +' + (gain + this.bpRun);
        const s = this.score;
        const rk = s >= 60000 ? 'S' : s >= 30000 ? 'A' : s >= 12000 ? 'B' : s >= 4000 ? 'C' : 'D';
        this.rank = rk + (Object.values(this.MU).includes(true) ? '+' : '');
        this.tip = 'ヒント：' + TIPS[Math.trunc(rnd() * TIPS.length)];
        after(900, () => { if (this.S === 'over') this.go('over'); });
    }
    BLD() {
        const P = this.P;
        const a = [];
        for (const k of ['F', 'B', 'L', 'R']) { const p = P.pt[k]; if (p != null && p.id != null) a.push((PN[p.id]?.n ?? '') + 'Lv' + p.lv); }
        for (const u of U) { const v = P.ups[u.id]; if (v != null && v > 0) a.push(u.n + '×' + v); }
        return a.length === 0 ? '—' : a.join('・');
    }

    // ===== 射撃 =====
    shot(a, ox, oy, dm = 1, pr = 0, sp = 720, l = 1, hm = false) {
        const P = this.P;
        const k = P.bk, c = Math.cos(P.ang), s = Math.sin(P.ang);
        this.B.push({
            x: P.x + c * ox * k - s * oy * k, y: P.y + s * ox * k + c * oy * k, vx: Math.cos(a) * sp * P.bsp, vy: Math.sin(a) * sp * P.bsp,
            l: l * P.bsp, p: P.pierce + pr, h: [], a, hm, dm,
        });
    }
    fire() {
        const P = this.P;
        const f = P.pt.F, lv = f.lv, n0 = this.B.length;
        let r = P.rate;
        const ev = f.evo ? 1 : 0;
        const id = f.id ?? 'cannon';
        if (id === 'cannon') { for (let i = 0; i < P.multi; i++) this.shot(P.ang + (i - (P.multi - 1) / 2) * 0.16, 28, -8.6); }
        else if (id === 'spread') { const n = 2 + lv + P.multi + ev * 3; for (let i = 0; i < n; i++) this.shot(P.ang + (i - (n - 1) / 2) * 0.2, 24, 0, 0.55); r *= 1.2; }
        else if (id === 'flame') { const n = 2 + Math.trunc(lv / 2) + ev * 2; for (let i = 0; i < n; i++) this.shot(P.ang + R(-0.25, 0.25), 30, -8, 0.45, 3, 460, 0.34); r *= 0.35; }
        else if (id === 'chain') { this.chain(lv + ev * 3); r *= 1.4; }
        else if (id === 'homing') { const n = 1 + Math.trunc(lv / 2) + P.multi - 1 + ev * 2; for (let i = 0; i < n; i++) this.shot(P.ang + (i - (n - 1) / 2) * 0.5, 28, -8.6, 0.8, 0, 520, 1.6, true); r *= 1.15; }
        else { for (let i = 0; i < P.multi; i++) this.shot(P.ang + (i - (P.multi - 1) / 2) * 0.1, 44, -9, (2.6 + lv * 0.7) * (1 + ev * 0.8), 3 + lv + ev * 3, 1100, 0.9); r *= 1.4; }
        if (P.syn.rap === true) { P.fc += 1; if (P.fc % 6 === 0) { for (let i = n0; i < this.B.length; i++) { this.B[i].dm *= 2.5; this.B[i].p += 2; } } }
        P.cd = r;
        this.PT.push({ x: P.x + Math.cos(P.ang) * 26, y: P.y + Math.sin(P.ang) * 26, vx: Math.cos(P.ang) * 50, vy: Math.sin(P.ang) * 50, l: 0.1, m: 0.1, c: '#6b6b6b', r: 3 });
        this.tone(R(700, 820), 0.06, 'square', 0.018, -300);
    }
    chain(lv) {
        const P = this.P;
        let cur = { x: P.x + Math.cos(P.ang) * 28, y: P.y + Math.sin(P.ang) * 28 };
        let dm = 1.0;
        const hset = new Set();
        for (let j = 0; j < 2 + lv; j++) {
            let tg = null;
            let td = j > 0 ? 200.0 : 480.0;
            for (const e of this.E) {
                if (e.ws > 0 || hset.has(e)) continue;
                const d = hyp(e.x - cur.x, e.y - cur.y);
                if (d < td) { td = d; tg = e; }
            }
            if (tg == null) break;
            const t = tg;
            hset.add(t);
            this.LT.push({ x1: cur.x, y1: cur.y, x2: t.x, y2: t.y, l: 0.14 });
            this.hit(t, P.dmg * dm, t.x, t.y, 60);
            dm *= 0.8; cur = { x: t.x, y: t.y };
        }
        this.tone(1100, 0.08, 'sawtooth', 0.03, -500);
    }
    near() { return this.E.some(e => hyp(e.x - this.P.x, e.y - this.P.y) < 500); }
    inW(x, y) { return this.WL.some(w => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h); }
    /// Swift の wallPush(&x, &y, r, &wt, &wnx, &wny)：o の x, y, wt, wnx, wny を書き換える
    wallPush(o, r) {
        for (const w of this.WL) {
            const cx = cl(o.x, w.x, w.x + w.w), cy = cl(o.y, w.y, w.y + w.h), dx = o.x - cx, dy = o.y - cy, d = hyp(dx, dy);
            if (d < r) {
                if (d > 0.01) { o.x += dx / d * (r - d); o.y += dy / d * (r - d); o.wt = 0.5; o.wnx = dx / d; o.wny = dy / d; }
                else {
                    // 中心が壁の中：いちばん近い辺から外へ出す
                    const l = o.x - w.x, rr = w.x + w.w - o.x, t = o.y - w.y, b = w.y + w.h - o.y, m = Math.min(l, rr, t, b);
                    if (m === l) { o.x = w.x - r; o.wnx = -1; o.wny = 0; } else if (m === rr) { o.x = w.x + w.w + r; o.wnx = 1; o.wny = 0; }
                    else if (m === t) { o.y = w.y - r; o.wnx = 0; o.wny = -1; } else { o.y = w.y + w.h + r; o.wnx = 0; o.wny = 1; }
                    o.wt = 0.5;
                }
            }
        }
    }
    wallPushE(e, r) { this.wallPush(e, r); }
    /// 壁に詰まった敵に、壁の角を回り込む中継地点を与える（自機に近づける角を選ぶ）
    detour(e) {
        const P = this.P;
        const r = e.t.r;
        const wd = a => hyp(e.x - cl(e.x, a.x, a.x + a.w), e.y - cl(e.y, a.y, a.y + a.h));
        let w = null;
        for (const a of this.WL) if (w == null || wd(a) < wd(w)) w = a;
        if (w == null) return;
        const o = r + 14;
        const cs = [[w.x - o, w.y - o], [w.x + w.w + o, w.y - o], [w.x - o, w.y + w.h + o], [w.x + w.w + o, w.y + w.h + o]];
        const sc = q => hyp(q[0] - e.x, q[1] - e.y) + hyp(q[0] - P.x, q[1] - P.y);
        let c = null;
        for (const q of cs.filter(q => !this.inW(q[0], q[1]))) if (c == null || sc(q) < sc(c)) c = q;
        if (c == null) return;
        e.wpx = c[0]; e.wpy = c[1]; e.wpT = 3; e.sk = 0;
    }
    shd(e, b) {
        if (!e.t.shield || e.brk) return false;
        let w = Math.atan2(b.y - e.y, b.x - e.x) - e.fa;
        w = fmod(w + Math.PI * 3, Math.PI * 2) - Math.PI;
        return Math.abs(w) < 0.9;
    }
    parts(dt) {
        const P = this.P;
        const q = Object.assign({}, P.pt), b = q.B;
        let a = 0, m = 1.0;
        for (const k of ['L', 'R']) {
            const p = q[k], y = k === 'L' ? -1 : 1;
            if (p.id === 'armor') a += p.lv;
            if (p.id === 'magnet') m += 0.4 * p.lv;
            if (p.id === 'side') {
                p.t -= dt;
                if (p.t <= 0 && this.near()) { p.t = P.rate * 2; for (let i = 0; i < p.lv; i++) this.shot(P.ang + y * 1.5708, (i - (p.lv - 1) / 2) * 8, y * 26, 0.7); }
            }
        }
        P.arm = Math.max(0.4, 1 - 0.15 * a); P.mgm = m; P.spm = b.id === 'boost' ? 1 + 0.12 * b.lv : 1;
        if (b.id === 'rear') {
            b.t -= dt;
            if (b.t <= 0 && this.near()) { b.t = P.rate * 1.6; for (let i = 0; i < b.lv; i++) this.shot(P.ang + Math.PI + (i - (b.lv - 1) / 2) * 0.22, -30, 8, 0.8); }
        }
        if (b.id === 'mine') { b.t -= dt; if (b.t <= 0) { b.t = 2.4 / (1 + 0.25 * b.lv); this.MN.push({ x: P.x, y: P.y, t: 0, d: false }); } }
        const lv = b.id === 'mine' ? b.lv : 1;
        {
            const n = this.MN.length;
            for (let i = 0; i < n; i++) {
                const mn = this.MN[i];
                mn.t += dt;
                if (mn.t > 0.6) { for (const e of this.E) if (hyp(e.x - mn.x, e.y - mn.y) < e.t.r + 14) { mn.d = true; break; } }
                if (mn.d) {
                    this.RG.push({ x: mn.x, y: mn.y, r: 8, m: 70 + 8 * lv });
                    for (const e of this.E.slice()) if (hyp(e.x - mn.x, e.y - mn.y) < 70 + 8 * lv + e.t.r) this.hit(e, P.dmg * (2.5 + lv), mn.x, mn.y, 260);
                    this.tone(120, 0.25, 'sawtooth', 0.05, -50);
                }
            }
        }
        this.MN = this.MN.filter(q2 => !(q2.d || q2.t >= 25));
    }
    /// 耐久のあるパーツのスロット（新しく付けた順＝攻撃を受ける順）
    duSlots() {
        const P = this.P;
        return ['F', 'B', 'L', 'R'].filter(k => {
            const id = P.pt[k]?.id;
            if (id == null) return false;
            return id !== 'cannon';
        }).sort((a, b) => P.pt[b].ord - P.pt[a].ord);
    }
    /// パーツ1つの耐久の満タン量（最大HPに対する割合）
    duCap() { return Math.max(1, this.P.mh * (DU_HP + this.rl('rv') * 0.05) * (this.th(8) ? 0.5 : 1)); }
    /// 耐久の合計（今の残り）
    duSum() { return this.duSlots().reduce((s, k) => s + Math.max(0, this.P.pt[k].du), 0) * this.duCap(); }
    /// 回復：まず本体、本体が満タンならあふれた分でいちばん上のパーツを直す
    heal(v) {
        const P = this.P;
        if (v <= 0) return;
        const room = P.mh - P.hp;
        if (v <= room) { P.hp += v; return; }
        P.hp = P.mh;
        const k = this.duSlots()[0];
        const p = k != null ? P.pt[k] : null;
        if (p != null) p.du = Math.min(1, p.du + (v - room) / this.duCap());
    }
    brk(k) {
        const P = this.P;
        const nm = PN[P.pt[k].id].n;
        P.pt[k] = k === 'F' ? new Part('cannon', 1) : new Part();
        P.inv = 2.5; this.sh = 26; this.RG.push({ x: P.x, y: P.y, r: 10, m: 260 });
        for (const e of this.E.slice()) if (hyp(e.x - P.x, e.y - P.y) < 300) this.hit(e, P.dmg * 6, P.x, P.y, 420);
        this.toast(nm + ' が壊れた！'); this.tone(80, 0.6, 'sawtooth', 0.09, -40);
    }
    drones(dt) {
        const P = this.P;
        const q = Object.assign({}, P.pt);
        let nd = 0;
        for (const k of ['L', 'R']) if (q[k].id === 'drone') nd += q[k].lv;
        this.DR = [];
        if (nd > 0) {
            const rad = 60 + nd * 3;
            for (let i = 0; i < nd; i++) {
                const a = this.T * 3.2 + i / nd * TAU, x = P.x + Math.cos(a) * rad, y = P.y + Math.sin(a) * rad;
                this.DR.push({ x, y });
                for (const e of this.E.slice()) {
                    if (e.ws > 0) continue;
                    if (Math.abs(e.x - x) < e.t.r + 9 && Math.abs(e.y - y) < e.t.r + 9 && this.T - e.dt2 > 0.3) { e.dt2 = this.T; this.hit(e, P.dmg * 0.9, x, y, 140); }
                }
                this.EB = this.EB.filter(z => Math.abs(z.x - x) > 12 || Math.abs(z.y - y) > 12);
            }
        }
        const b = q.B;
        if (b.id === 'turret') {
            b.tt -= dt;
            if (b.tt <= 0) { b.tt = 9 / (1 + 0.15 * b.lv); this.TR.push({ x: P.x, y: P.y, l: 14, cd: 0.3 }); if (this.TR.length > b.lv + 1) this.TR.shift(); }
        }
        let bc = 0.0;
        for (const k of ['L', 'R']) if (q[k].id === 'barrier') bc += q[k].lv;
        if (P.bch == null || P.bch > bc) P.bch = bc;
        if (P.bch < bc) { P.brt += dt; if (P.brt > 8) { P.bch += 1; P.brt = 0; } }
        if (P.bch > 0) {
            this.EB = this.EB.filter(bb => {
                if (this.P.bch > 0 && hyp(bb.x - this.P.x, bb.y - this.P.y) < 30) { this.P.bch -= 1; this.burst(bb.x, bb.y, true, 4, 80); return false; }
                return true;
            });
        }
        if (b.id === 'pulse') {
            b.pt -= dt;
            if (b.pt <= 0) {
                b.pt = 7 / (1 + 0.15 * b.lv); this.RG.push({ x: P.x, y: P.y, r: 10, m: 220 });
                for (const e of this.E.slice()) if (hyp(e.x - P.x, e.y - P.y) < 230) this.hit(e, P.dmg * (1 + 0.5 * b.lv), P.x, P.y, 520);
                this.tone(140, 0.2, 'sine', 0.07, -60);
            }
        }
        {
            const n = this.EM.length;
            for (let i = 0; i < n; i++) {
                const m = this.EM[i];
                m.t += dt;
                if (m.t > 0.8 && hyp(P.x - m.x, P.y - m.y) < 36) { this.lastBy = '地雷四角'; this.dmgP(14); this.RG.push({ x: m.x, y: m.y, r: 6, m: 70 }); m.d = true; }
            }
        }
        this.EM = this.EM.filter(m => !(m.d || m.t >= 12));
        for (const l of this.LT) l.l -= dt;
        this.LT = this.LT.filter(l => !(l.l <= 0));
        {
            const n = this.TR.length;
            for (let i = 0; i < n; i++) {
                const t = this.TR[i];
                t.l -= dt; t.cd -= dt;
                if (t.cd <= 0) {
                    let tg = null;
                    let td = 380.0;
                    for (const e of this.E) {
                        if (e.ws > 0) continue;
                        const d = hyp(e.x - t.x, e.y - t.y);
                        if (d < td) { td = d; tg = e; }
                    }
                    const l = this.LKE;
                    if (l != null && !(l.ws > 0) && hyp(l.x - t.x, l.y - t.y) < 420) tg = l;
                    if (tg != null) {
                        t.cd = 0.8;
                        const a = Math.atan2(tg.y - t.y, tg.x - t.x);
                        this.B.push({ x: t.x, y: t.y, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, l: 0.9, p: 0, h: [], a, hm: false, dm: 0.9 });
                        this.tone(900, 0.04, 'square', 0.01);
                    }
                }
            }
        }
        this.TR = this.TR.filter(t => !(t.l <= 0));
    }
    distSeg(px, py, x1, y1, x2, y2) {
        const dx = x2 - x1, dy = y2 - y1;
        let l = dx * dx + dy * dy; if (l === 0) l = 1;
        let t = ((px - x1) * dx + (py - y1) * dy) / l;
        t = Math.max(0, Math.min(1, t));
        return hyp(px - (x1 + t * dx), py - (y1 + t * dy));
    }
    bossAI(e, dt, dx, dy, d) {
        const P = this.P;
        const b = e.bt;
        if (b === 3) {
            e.bm = (e.bm ?? 2.5) - dt;
            e.ba += dt * 0.7;
            if (e.bw > 0) {
                e.bw -= dt;
                for (let k = 0; k < 2; k++) {
                    const a = e.ba + k * Math.PI;
                    if (this.distSeg(P.x, P.y, e.x, e.y, e.x + Math.cos(a) * 900, e.y + Math.sin(a) * 900) < 16) { this.lastBy = 'ビーム'; this.dmgP(16); }
                }
                if (e.bw <= 0) e.bm = 3.5;
                return 15;
            } else if (e.bm <= 0) e.bw = 2.6;
        }
        if (b === 4) {
            e.sm = (e.sm ?? 4) - dt;
            if (e.sm <= 0 && this.E.length < 60 && this.E.filter(q => q.par === e).length <= 6) {
                e.sm = 6;
                for (let i = 0; i < 2; i++) { this.spawn(this.pickE()); const q = this.E[this.E.length - 1]; q.par = e; q.x = e.x + R(-40, 40); q.y = e.y + R(-40, 40); }
            }
            e.rg = (e.rg ?? 3) - dt;
            if (e.rg <= 0) {
                e.rg = 3.2;
                for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + this.T; this.EB.push({ x: e.x, y: e.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, l: 6, big: false, dm: 1.0 }); }
            }
        }
        if (b === 1) {
            e.bc = (e.bc ?? 4) - dt;
            if (e.bt2 > 0) { e.bt2 -= dt; e.x = cl(e.x + e.cx * 420 * dt, 50, WS - 50); e.y = cl(e.y + e.cy * 420 * dt, 50, WS - 50); return 0; }
            if (e.btl > 0) { e.btl -= dt; if (e.btl <= 0) e.bt2 = 0.7; return 0; }
            if (e.bc <= 0) { e.bc = R(4, 6); e.btl = 0.9; e.cx = dx / d; e.cy = dy / d; return 0; }
        }
        if (b === 2) {
            e.bs -= dt;
            if (e.bs <= 0) {
                e.bs = 0.16; e.sa += 0.45;
                const a = e.sa;
                this.EB.push({ x: e.x, y: e.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, l: 6, big: false, dm: 1.0 });
                this.EB.push({ x: e.x, y: e.y, vx: Math.cos(a + Math.PI) * 200, vy: Math.sin(a + Math.PI) * 200, l: 6, big: false, dm: 1.0 });
            }
        }
        return null;
    }

    // ===== ウェーブ =====
    beginWave() {
        this.goldW = false; this.wave += 1; this.WSP = 0; this.WTM = 0; this.hitW = false;
        this.labWaveReset();
        if (this.wave % 10 === 1) this.showChap(this.chIdx());
        if (this.wave === 51) this.showChap(5);
        this.WQ = Math.min(Math.trunc(WQ_MAX), rounded((WQ_BASE + this.wave * WQ_PER) * [0.8, 1, 1.25][this.DF] * (this.MU.swarm === true ? 1.5 : 1)));
        if (this.wave > 5 && this.wave % 5 === 1) this.WQ = rounded(this.WQ * 0.8);   // ボスの次のウェーブは一息つける
        if (this.th(1)) this.WQ = rounded(this.WQ * 1.15);
        const db = this.debuts();
        // 顔見せ：新しい敵は3体、強化種・上位種は2体ずつ、ウェーブの途中に混ぜる
        const intro = [];
        if (!this.th(6)) {
            for (const k of db.n) for (let c = 0; c < 3; c++) intro.push([k, 0]);
            for (let i = 1; i < db.up.length; i++) for (const k of db.up[i]) for (let c = 0; c < 2; c++) intro.push([k, i]);
        }
        this.INTRO = intro;
        const ups = [];
        for (let i = 1; i < db.up.length; i++) if (db.up[i].length > 0) ups.push(i);
        ups.forEach((i, j) => {
            after(3200 + j * 1800, () => { this.toast(tierName(i) + '登場：' + db.up[i].map(k => NMS[k] ?? k).join('・'), i === 1 ? '#c9a227' : '#b34a40'); });
        });
        if (this.wave % 5 === 0) {
            this.spawn('b'); this.WQ = rounded(this.WQ * 0.6);
            this.toast('警告：' + BOSSN[(Math.trunc(this.wave / 5) - 1) % 5] + 'ボス接近', null, true); this.tone(90, 0.8, 'sawtooth', 0.08, 40);
        } else if (this.wave % 7 === 0) {
            this.WQ += 28; this.WSP = 28;
            for (let i = 0; i < 28; i++) this.spawn('g');
            this.toast('大群襲来！'); this.tone(120, 0.5, 'sawtooth', 0.07, 60);
        } else {
            this.toast('ウェーブ ' + this.wave); this.tone(440, 0.2, 'triangle', 0.05, 330);
            const fr = !((this.MT.st?.r ?? 0) >= 2);
            if (this.wave === 1 && fr) after(1600, () => { this.toast('画面をドラッグして移動。弾は自動で撃つ'); });
            else if (this.wave === 2 && fr) after(1600, () => { this.toast('ダッシュは無敵。ボムは敵を倒すと溜まる'); });
            else if (this.wave >= 9 && this.wave % 3 === 0) {
                const trs = [['狙撃隊が潜んでいる', 'n', 5], ['高速の群れ', 's', 8], ['周回する影', 'o', 5], ['突進の気配', 'c', 5], ['盾の列', 'k', 5]];
                const tr = trs[Math.trunc(this.wave / 3) % 5];
                this.WQ += tr[2]; this.WSP += tr[2];
                for (let i = 0; i < tr[2]; i++) this.spawn(tr[1]);
                after(1600, () => { this.toast(tr[0]); });
            }
        }
        this.saveRun();
    }
    clearWave() {
        const P = this.P;
        const bonus = this.wave * 150 + Math.max(0, 60 - Math.trunc(this.WTM)) * 5;
        this.score += bonus;
        this.heal(P.mh * CLEAR_HEAL * (this.MU.noheal === true ? 0 : 1) * (this.th(4) ? 0.5 : 1)); P.bm = Math.min(100, P.bm + 20);
        for (const z of this.GM) z.f = true;
        this.RG.push({ x: P.x, y: P.y, r: 10, m: 520 }); this.hs = 0.08; this.tone(660, 0.15, 'triangle', 0.06, 200);
        after(120, () => { this.tone(880, 0.2, 'triangle', 0.06, 300); });
        this.labLast = this.labLine();
        this.toast('ウェーブ ' + this.wave + ' クリア！ +' + bonus, '#3f5e52'); this.vib(HK.clear); this.WQ = 0; this.WIN = 3.2; this.CL += 1;
        // ノーダメージでクリア：ウェーブ×100点。3ウェーブ以上続けると2倍
        if (!this.hitW) {
            this.nhs += 1;
            const nb = Math.trunc(this.wave * 100 * (this.nhs >= 3 ? 2 : 1) * this.SM);
            this.score += nb;
            const n = this.nhs;
            after(1500, () => { this.toast('完璧！ ノーダメージ' + (n >= 2 ? n + '連続' : '') + ' +' + nb, '#c9a227'); this.tone(1046, 0.2, 'triangle', 0.06, 500); });
        }
        // 脅威レベル達成（ウェーブ1から出撃して、ウェーブ20をクリア）
        if (!this.DAILY && this.runSW === 1 && this.wave >= THREAT_WAVE && this.runTL > (this.MT.tl ?? -1)) {
            this.MT.tl = this.runTL; this.svM();
            const l = this.runTL;
            after(3000, () => { this.toast('脅威レベル ' + l + ' 達成！' + (l < 10 ? '次のレベルが解放' : ''), '#b34a40'); this.fanfare(); });
        }
    }
    waveStep(dt) {
        if (this.WIN > 0) { this.WIN -= dt; if (this.WIN <= 0) this.beginWave(); return; }
        this.WTM += dt; this.sp -= dt;
        if (this.E.length === 0 && this.WSP < this.WQ) this.sp = Math.min(this.sp, 0.15);
        if (this.WSP < this.WQ && this.E.length < Math.trunc(Math.min(E_FIELD_MAX, E_FIELD + this.wave * E_FIELD_W)) && this.sp <= 0) {
            // 途切れずに流れてきて、ウェーブが進むと少しずつ濃くなる
            const rate = Math.min(SPN_RMAX, SPN_R0 + this.wave * SPN_RW) / [1.2, 1, 0.85][this.DF];
            let n, ang = null;
            if (this.wave >= SWARM_W0 && this.dr() < SWARM_P) {
                n = Math.trunc(SWARM_N0 + this.wave * SWARM_NW); ang = R(0, TAU);   // 群れ：同じ方向からまとめて
            } else {
                const g = Math.max(1, Math.min(Math.trunc(SPN_GMAX), 1 + Math.trunc(this.wave / Math.max(1, Math.trunc(SPN_G)))));
                n = 1 + Math.trunc(this.dr() * g);
            }
            n = Math.max(1, Math.min(n, this.WQ - this.WSP));
            this.sp = n / Math.max(0.1, rate);
            for (let i = 0; i < n; i++) { this.introTier = null; const k = this.pickE(); this.spawn(k, this.introTier, ang); this.WSP += 1; }
        }
        if (this.WQ > 0 && this.WSP >= this.WQ && this.E.every(e => e.t.gold)) {
            for (const e of this.E) if (e.t.gold) e.removed = true;
            this.E = this.E.filter(e => !e.t.gold);
            this.clearWave();
        }
        if (this.E.length <= 4 && this.WSP >= this.WQ && this.WTM > 30) {
            const P = this.P;
            for (const e of this.E) {
                if (!(!e.mv && !e.t.boss && !this.onScr(e))) continue;
                e.mv = true;
                for (let i = 0; i < 12; i++) {
                    const a = R(0, TAU), x = cl(P.x + Math.cos(a) * 520, 40, WS - 40), y = cl(P.y + Math.sin(a) * 520, 40, WS - 40);
                    if (!this.inW(x, y)) { e.x = x; e.y = y; this.wallPushE(e, e.t.r); break; }
                }
            }
        }
    }

    // ===== 操作 =====
    dash() {
        const P = this.P;
        if (this.S === 'play' && P.dash <= 0) {
            if (P.dx === 0 && P.dy === 0) { P.dx = Math.cos(P.ang); P.dy = Math.sin(P.ang); }
            P.dash = P.dcd; P.dt = 0.18; P.inv = Math.max(P.inv, P.dinv);
            this.tone(300, 0.18, 'sawtooth', 0.05, 500); this.vib(HK.dash);
            if (P.syn.gh === true) {
                this.RG.push({ x: P.x, y: P.y, r: 10, m: 150 });
                for (const e of this.E.slice()) if (hyp(e.x - P.x, e.y - P.y) < 150) this.hit(e, P.dmg * 3, P.x, P.y, 300);
            }
        }
    }
    bomb() {
        const P = this.P;
        if (this.S !== 'play' || this.CD > 0 || P.bm < 100) return;
        P.bm = 0; this.RG.push({ x: P.x, y: P.y, r: 10, m: 380 }); this.EB = [];
        for (const e of this.E.slice()) if (hyp(e.x - P.x, e.y - P.y) < 400) this.hit(e, P.dmg * 9, P.x, P.y, 500);
        P.inv = Math.max(P.inv, 0.8); this.sh = 18; this.hs = 0.12;
        this.tone(70, 0.5, 'sawtooth', 0.09, 60); this.tone(300, 0.4, 'sine', 0.06, -200); this.vib(HK.bomb);
    }
    pause() {
        if (this.S === 'play') { this.fillP(); this.go('pause'); }
        else if (this.S === 'pause') { this.go('play'); this.CD = 3; }
    }
    fillP() {
        const P = this.P;
        const q = P.pt;
        const nm = s => { const id = q[s].id; if (id != null) return PN[id].n + ' Lv' + q[s].lv; return 'なし'; };
        const syn = SYN.filter(y => P.syn[y.id] === true).map(y => y.n).join('・');
        this.pauseStats = [['火力', P.dmg.toFixed(1)], ['連射', (1 / P.rate).toFixed(1) + '/秒'], ['最大HP', String(Math.trunc(P.mh))], ['弾数/貫通', P.multi + '/' + P.pierce],
        ['前', nm('F')], ['後', nm('B')], ['左', nm('L')], ['右', nm('R')], ['共鳴', syn === '' ? 'なし' : syn]];
    }
    lockTap(x, y) {
        const wx = x - this.W / 2 + this.cam.x, wy = y - this.H / 2 + this.cam.y;
        let bt = null;
        let bd = 1e9;
        for (const e of this.E) {
            const d = hyp(e.x - wx, e.y - wy) - e.t.r;
            if (d < 26 && d < bd) { bd = d; bt = e; }
        }
        if (bt != null && bt !== this.LKE) { this.LKE = bt; this.tone(1100, 0.05, 'square', 0.03); this.tone(1500, 0.05, 'square', 0.02); }
        else if (this.LKE != null) { this.LKE = null; this.tone(420, 0.06, 'square', 0.025); }
    }

    // ===== 実績 =====
    /// [id, 名前, 条件] の配列（Swift の lazy var AGL）
    get AGL() {
        if (this._AGL) return this._AGL;
        const self = this;
        this._AGL = [
            ['first', '初撃破', () => self.kills >= 1], ['k100', '撃破100体', () => self.kills >= 100], ['k500', '撃破500体', () => self.kills >= 500],
            ['w10', 'ウェーブ10到達', () => self.wave >= 10], ['w20', 'ウェーブ20到達', () => self.wave >= 20], ['w30', 'ウェーブ30到達', () => self.wave >= 30],
            ['b1', 'ボスを倒す', () => self.BK >= 1], ['b3', 'ボスを3体倒す', () => self.BK >= 3], ['c30', '30コンボ', () => self.MC >= 30],
            ['lv15', 'レベル15到達', () => self.P.lv >= 15], ['s5', '5分生存', () => self.T >= 300], ['s10', '10分生存', () => self.T >= 600],
            ['full', '全スロットにパーツを装着', () => ['F', 'B', 'L', 'R'].every(s => self.P.pt[s].id != null && (s !== 'F' || self.P.pt[s].id !== 'cannon'))],
            ['k1000', '撃破1000体', () => self.kills >= 1000], ['w5', 'ウェーブ5到達', () => self.wave >= 5], ['w15', 'ウェーブ15到達', () => self.wave >= 15],
            ['w50', 'ウェーブ50突破', () => self.wave >= 51], ['b2', 'ボスを2体倒す', () => self.BK >= 2], ['b10', 'ボスを10体倒す', () => self.BK >= 10],
            ['c100', '100コンボ', () => self.MC >= 100], ['lv25', 'レベル25到達', () => self.P.lv >= 25], ['lv35', 'レベル35到達', () => self.P.lv >= 35],
            ['s20', '20分生存', () => self.T >= 1200], ['sc10', 'スコア10000', () => self.score >= 10000], ['sc50', 'スコア50000', () => self.score >= 50000],
            ['sc100', 'スコア100000', () => self.score >= 100000], ['gd3', '金の四角を3体倒す', () => self.GK >= 3], ['gd10', '金の四角を10体倒す', () => self.GK >= 10],
            ['el5', '強化種以上を5体倒す', () => self.EK >= 5], ['sy1', '共鳴を発動', () => Object.keys(self.P.syn).length >= 1], ['sy3', '共鳴を3つ発動', () => Object.keys(self.P.syn).length >= 3],
            ['up5', '強化をLv5まで育てる', () => Object.values(self.P.ups).some(v => v >= 5)], ['up8', '強化をLv8まで育てる', () => Object.values(self.P.ups).some(v => v >= 8)],
            ['evo', 'パーツを進化させる', () => self.P.pt.F.evo],
            ['b5', 'ボスを5体倒す', () => self.BK >= 5], ['w40', 'ウェーブ40到達', () => self.wave >= 40], ['c60', '60コンボ', () => self.MC >= 60],
            ['lv30', 'レベル30到達', () => self.P.lv >= 30], ['s15', '15分生存', () => self.T >= 900], ['k2000', '撃破2000体', () => self.kills >= 2000],
            ['gold', '金の四角を倒す', () => self.GK >= 1], ['elite', '強化種を倒す', () => self.EK >= 1], ['cl10', '10回ウェーブクリア', () => self.CL >= 10],
            ['mut', '縛り付きで出撃', () => Object.values(self.MU).includes(true)],
            ['k5000', '撃破5000体', () => self.kills >= 5000], ['w60', 'ウェーブ60到達', () => self.wave >= 60], ['cl30', '30回ウェーブクリア', () => self.CL >= 30],
            ['dly', 'デイリーチャレンジに挑戦', () => self.DAILY], ['body3', '機体を3種類解放', () => Object.keys(self.MT.ub ?? {}).length >= 2], ['lv50', 'レベル50到達', () => self.P.lv >= 50],
        ];
        return this._AGL;
    }
    chkAg() {
        if (this.P == null) return;
        for (const [id, n, f] of this.AGL) {
            if (!(this.AG[id] == null && f())) continue;
            this.AG[id] = 1; this.MT.bp += Math.trunc(BP_ACH); this.svM(); this.saveAG();
            this.toast('実績解除：' + n); this.tone(990, 0.2, 'triangle', 0.06, 300);
        }
    }

    // ===== 設計図 =====
    /// LabItem：{ ic, n, d, cost, own, buy }
    labItems() {
        return COST.map(([id, c]) => ({ ic: id, n: PN[id].n, d: PN[id].d, cost: c, own: this.MT.un[id] != null, buy: () => { this.MT.un[id] = 1; } }));
    }
    /// 研究のレベル
    rl(id) { return this.MT.rs?.[id] ?? 0; }

    /// ボスを倒したら、その場で設計図。後のボスほど多く、種類（と枠付きの上位版）ごとに初めて倒すと +50
    bossBP(e) {
        let n = rounded(BP_BOSS + BP_BOSS_W * Math.max(0, Math.trunc(this.wave / 5) - 1));
        if (this.MT.bf == null) this.MT.bf = {};
        const key = e.bt + '-' + e.tr, first = this.MT.bf[key] == null;
        if (first) { this.MT.bf[key] = 1; n += Math.trunc(BP_BOSS_FIRST); }
        const g = rounded(n * this.bpMul());
        this.MT.bp += g; this.bpRun += g; this.svM();
        after(1500, () => { this.toast((first ? '初撃破ボーナス！ ' : '') + '設計図 +' + g, '#3f5e52'); this.tone(990, 0.2, 'triangle', 0.06, 300); });
    }
    /// 選べる最大の脅威レベル（まだ1度も達成していなければ 0 だけ）
    threatMax() { return this.MT.tl == null ? 0 : Math.min(10, this.MT.tl + 1); }
    setTL(i) { if (this.DAILY) return; this.TL = i; Store.set('sdh_tl', this.TL); this.tick += 1; }
    setSW(i) { if (this.DAILY) return; this.SW = i; Store.set('sdh_sw', this.SW); this.tick += 1; }
    /// ResItem：{ r, lv, cost, maxed }
    resItems() {
        return RES.map(r => { const l = this.rl(r.id); return { r, lv: l, cost: resCost(r, l), get maxed() { return this.lv >= this.r.max; } }; });
    }
    resBuy(o) {
        if (o.maxed || this.MT.bp < o.cost) { this.tone(150, 0.1); return; }
        this.MT.bp -= o.cost;
        if (this.MT.rs == null) this.MT.rs = {};
        this.MT.rs[o.r.id] = o.lv + 1;
        this.svM(); this.tone(880, 0.15, 'triangle', 0.06, 400); this.tick += 1;
    }
    labBuy(o) {
        if (o.own || this.MT.bp < o.cost) { this.tone(150, 0.1); return; }
        this.MT.bp -= o.cost; o.buy(); this.svM(); this.tone(880, 0.15, 'triangle', 0.06, 400); this.tick += 1;
    }

    // ===== 出撃準備 =====
    bodyTap(i) {
        const own = i === 0 || this.MT.ub?.[String(i)] != null;
        if (own) { this.BD = i; Store.set('sdh_bd', this.BD); }
        else if (this.MT.bp >= BODIES[i].cost) {
            this.MT.bp -= BODIES[i].cost;
            if (this.MT.ub == null) this.MT.ub = {};
            this.MT.ub[String(i)] = 1; this.svM(); this.BD = i; Store.set('sdh_bd', this.BD); this.tone(880, 0.15, 'triangle', 0.06, 400);
        } else { this.tone(150, 0.1); return; }
        this.tick += 1;
    }
    setDF(i) { if (this.DAILY) return; this.DF = i; Store.set('sdh_d', this.DF); this.tick += 1; }
    toggleMU(k) {
        if (this.DAILY) return;
        this.MU[k] = !(this.MU[k] ?? false);
        Store.set('sdh_mu', JSON.stringify(this.MU));
        this.tick += 1;
    }
    toggleDaily() {
        if (!this.DAILY) {
            this.DAILY = true; this.MUs = Object.assign({}, this.MU); this.DFs = this.DF;
            const s = this.dk(), nm = ['fast', 'swarm', 'glass', 'noheal'];
            this.MU = {}; this.MU[nm[s % 4]] = true; this.MU[nm[(s % 4 + 1 + (s >> 3) % 3) % 4]] = true; this.DF = 1;
        } else { this.DAILY = false; this.MU = Object.assign({}, this.MUs); this.DF = this.DFs; }
        this.tick += 1;
    }
    sortie() {
        if (this.MT.pro == null) { this.MT.pro = 1; this.svM(); this.prologue(() => { this.start(); }); } else this.start();
    }
    prologue(cb) { this.PI = 0; this.PCB = cb; this.go('pro'); this.pronext(); }
    pronext() {
        if (this.PI >= PRO.length) { const f = this.PCB; this.PCB = null; if (f) f(); return; }
        this.proText = PRO[this.PI]; this.PI += 1;
    }
    cfm(msg, fn) {
        const prev = this.S;
        this.cfmText = msg; this.go('cfm');
        this.cfmYes = fn;
        this.cfmNo = () => { this.go(prev); };
    }
    resetRecords() {
        if (!this.rsT) {
            this.rsT = true; this.resetLabel = 'もう一度押すと削除';
            after(3000, () => { if (this.rsT) { this.rsT = false; this.resetLabel = '記録をリセット'; } });
            return;
        }
        this.rsT = false;
        this.MT = Meta(); this.best = 0; this.AG = {};
        for (const k of ['sdh_m', 'sdh_b', 'sdh_t', 'sdh_a']) Store.remove(k);
        this.resetLabel = '削除しました';
        after(1500, () => { this.resetLabel = '記録をリセット'; });
        this.tick += 1;
    }
    copyResult() {
        const s = '角砲 スコア ' + this.score + ' / ウェーブ ' + this.wave + ' / 撃破 ' + this.kills;
        try { const p = navigator.clipboard.writeText(s); if (p && p.catch) p.catch(() => { }); } catch (e) { }
        this.copyLabel = 'コピーしました';
        after(1500, () => { this.copyLabel = '結果をコピー'; });
    }

    // ===== BGM（music3）=====
    music3(dt) {
        const menu = ['menu', 'title', 'diff', 'lab', 'ach', 'set', 'help', 'cred', 'pro'].includes(this.S), playing = this.S === 'play';
        if (this.MV <= 0 || (!playing && !menu)) return;
        this.mt -= dt;
        if (this.mt <= 0) {
            const boss = playing && this.E.some(e => e.t.boss);
            const ch = playing ? this.chIdx() : 0;
            const [root, prog] = CH_KEYS[ch];
            const tempo = menu ? 0.34 : Math.max(0.12, (0.24 - this.wave * 0.004) * (boss ? 0.8 : 1));
            this.mt = tempo; this.ms += 1; this.inM = true;
            const ms = this.ms;
            const bar = Math.trunc(ms / 16) % 4, step = ms % 16, deg = prog[bar];
            if (step % 4 === 0) this.tone(sfreq(root, deg, -1), tempo * 3, 'triangle', menu ? 0.04 : 0.06);
            if (!menu && step % 8 === 0) this.tone(70, 0.14, 'sine', 0.12, -45);
            if (!menu && step % 8 === 4) this.noise(0.09, 0.07);
            if (!menu && step % 2 === 1 && this.wave >= 3) this.noise(0.03, 0.03);
            if (step % 2 === 0) { const a = [0, 2, 4, 2][(step >> 1) % 4]; this.tone(sfreq(root, deg + a, 1), tempo * 1.6, 'square', menu ? 0.012 : 0.02); }
            if ((menu || this.wave >= 6) && step % 4 === 2) { const ld = [4, 5, 7, 5, 9, 7, 5, 4][(ms >> 2) % 8]; this.tone(sfreq(root, deg + ld, 2), tempo * 2.5, 'triangle', 0.02); }
            if (boss && step % 4 === 2) this.tone(sfreq(root, deg, 0) * 1.5, tempo * 2, 'sawtooth', 0.025);
            this.inM = false;
        }
    }

    // ===== メインループ =====
    frame(raw) {
        const dt = Math.min(0.05, raw);
        this.tt += this.S === 'play' ? 0 : dt;
        if (this.S === 'play') {
            if (this.hs > 0) { this.hs -= dt; this.upd(dt * 0.1); } else this.upd(dt);
        } else if (this.S === 'title') {
            this.cam.x += dt * 40; this.cam.y += dt * 25;
            if (this.cam.x > WS - 400) { this.cam.x = 400; this.cam.y = 400; }
        } else if (this.S === 'over' && this.P != null) {
            for (const q of this.PT) { q.x += q.vx * dt; q.y += q.vy * dt; q.l -= dt; }
            this.PT = this.PT.filter(q => !(q.l <= 0));
            this.sh *= 0.9;
        }
        this.music3(dt);
        if (this.S === 'menu') this.menuScene(dt);
        this.hf += 1;
        if ((this.hf & 1) === 0) this.updHud();
    }
    updHud() {
        const P = this.P;
        if (P == null || this.S === 'title') return;
        const h = HudState();
        h.cdn = (this.CD > 0 && this.S === 'play') ? String(Math.trunc(Math.ceil(this.CD))) : '';
        const r = P.hp / P.mh;
        const du = this.duSum();
        h.hpR = cl(r, 0, 1); h.hpT = 'HP ' + Math.max(0, Math.trunc(Math.ceil(P.hp))) + '/' + Math.trunc(P.mh) + (du > 0 ? ' +' + Math.trunc(Math.ceil(du)) : '');
        h.xpR = cl(P.xp / P.nx, 0, 1); h.lvT = 'Lv.' + P.lv; h.score = this.score;
        h.wave = this.wave === 0 ? '準備中' : (this.WIN > 0 && this.WQ === 0) ? 'クリア！ 次まで' + Math.trunc(Math.ceil(this.WIN)) : 'ウェーブ ' + this.wave + ' ・ 残り' + (this.E.length + Math.max(0, this.WQ - this.WSP)) + '体';
        h.time = fmt(this.T);
        h.cbOn = this.cb > 4; h.cb = h.cbOn ? this.cb + ' ×' + this.cbMul(this.cb).toFixed(1) : '—'; h.cbHot = this.cb >= 20;
        if (this.best > 0 && this.score > this.best && !this.bestShown && !this.DAILY) {
            this.bestShown = true; this.toast('ハイスコア更新！', '#c9a227'); this.fanfare();
        }
        const est = rounded((this.score / BP_SCORE + Math.max(0, this.wave - this.runSW + 1) * BP_WAVE) * this.bpMul()) + this.bpRun;
        h.sub = (this.best > 0 && this.score <= this.best ? 'ベストまで あと' + (this.best - this.score) : this.best > 0 ? 'ベスト更新中！' : '') + (this.best > 0 ? '　' : '') + '設計図 +' + est;
        h.dashRd = P.dash <= 0; h.dashT = P.dash > 0 ? P.dash.toFixed(1) : 'ダッシュ';
        h.bm = P.bm;
        if (P.bm >= 100 && !P.bmr) { P.bmr = true; this.toast('ボム準備完了！'); }
        if (P.bm < 100) P.bmr = false;
        h.bmRd = P.bm >= 100;
        const sl = this.duSlots();
        const top = sl.length > 0 ? sl[0] : null;
        h.duSegs = sl.slice().reverse().map(k => cl(P.pt[k].du, 0, 1));
        for (const [s, t] of [['F', '前'], ['B', '後'], ['L', '左'], ['R', '右']]) {
            const p = P.pt[s];
            const hasDu = p.id != null && p.id !== 'cannon';
            h.parts.push([t, p.id, p.lv, hasDu ? cl(p.du, 0, 1) : -1, s === top]);
        }
        this.hud.s = h;
    }

    // ===== メニュー背景のデモ（menuScene の更新部分）=====
    menuScene(dt0) {
        const w = this.menuW, h = this.menuH;
        const cx = w * 0.68, cy = h / 2, far = hyp(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 60;
        const dt = Math.min(dt0, 0.05);
        if (this.MS == null) this.MS = new MenuSim();
        const m = this.MS;
        m.t += dt;
        const lull = Math.sin(m.t * 0.25) > 0.93;
        const mE = (x, y, s, v, hp, ph, ch) => ({ x, y, s, v, hp, f: 0, ph, ch, dead: false });   // MEnemy
        if (m.e.length < 22 && rnd() < dt * (lull ? 0.6 : 3.2)) {
            const n = rnd() < 0.3 ? 3 + Math.trunc(rnd() * 3) : 1, sa = R(0, TAU), bx = m.px + Math.cos(sa) * far, by = m.py + Math.sin(sa) * far;
            for (let i = 0; i < n; i++) {
                const z = R(16, 40);
                const x = bx + R(-30, 30), y = by + R(-30, 30), v = R(50, 95) * (z < 24 ? 1.25 : 1), ph = R(0, TAU), ch = rnd() < 0.3;
                m.e.push(mE(x, y, z, v, z > 34 ? 2 : 1, ph, ch));
            }
        }
        m.sw = (m.sw ?? 12) - dt;
        if (m.sw <= 0) {
            m.sw = R(14, 22);
            const sa = R(0, TAU);
            for (let i = 0; i < 14; i++) { const a = sa + R(-0.5, 0.5), dd = far + R(0, 120); m.e.push(mE(m.px + Math.cos(a) * dd, m.py + Math.sin(a) * dd, R(14, 22), R(70, 100), 1, 0, false)); }
        }
        if (m.wp == null || m.wt <= 0 || hyp(m.wp.x - m.px, m.wp.y - m.py) < 30) {
            const wa = R(0, TAU), wd = R(300, 700);
            m.wp = { x: m.px + Math.cos(wa) * wd, y: m.py + Math.sin(wa) * wd }; m.wt = R(2, 4);
        }
        m.wt -= dt;
        {
            let nearE = null;
            let nd = 1e9;
            let cnt = 0;
            for (const e of m.e) { const d = hyp(m.px - e.x, m.py - e.y); if (d < nd) { nd = d; nearE = e; } if (d < 130) cnt += 1; }
            let gx, gy;
            if (nearE != null && nd < 420) {
                const ne = nearE;
                const ux = (ne.x - m.px) / nd, uy = (ne.y - m.py) / nd, rad = nd < 190 ? -1 : nd > 330 ? 0.6 : 0;
                m.st -= dt;
                if (m.st <= 0) { m.sd = -m.sd; m.st = R(2, 4); }
                gx = ux * rad - uy * m.sd * 0.8; gy = uy * rad + ux * m.sd * 0.8;
            } else {
                const dx = m.wp.x - m.px, dy = m.wp.y - m.py;
                let dd = hyp(dx, dy); if (dd === 0) dd = 1;
                gx = dx / dd; gy = dy / dd;
            }
            let gl = hyp(gx, gy); if (gl === 0) gl = 1;
            gx /= gl; gy /= gl;
            let bs = -1e9, bx = gx, by = gy;
            for (let q = 0; q < 16; q++) {
                const a2 = q * TAU / 16, c2 = Math.cos(a2), s2 = Math.sin(a2);
                let md = 300.0;
                for (const e of m.e) { for (const L of [100.0, 200.0]) { const d = hyp(m.px + c2 * L - e.x, m.py + s2 * L - e.y) - e.s / 2; if (d < md) md = d; } }
                const sc = (c2 * gx + s2 * gy) * 90 + Math.min(md, 200) * 1.1 - (md < 50 ? 400 : 0);
                if (sc > bs) { bs = sc; bx = c2; by = s2; }
            }
            m.dc -= dt;
            if (nearE != null && (nd < 80 || cnt >= 3) && m.dc <= 0 && m.dash <= 0) { m.dc = 2.2; m.dash = 0.18; m.ddx = bx; m.ddy = by; }
            if (m.dash > 0) { m.dash -= dt; m.vx = m.ddx * 480; m.vy = m.ddy * 480; m.tr.push({ x: m.px, y: m.py, a: m.a, l: 0.28 }); }
            else { const k = 1 - Math.exp(-6 * dt); m.vx += (bx * 125 - m.vx) * k; m.vy += (by * 125 - m.vy) * k; }
            m.px += m.vx * dt; m.py += m.vy * dt;
            const ck = 1 - Math.exp(-6 * dt);
            m.camx += (m.px - m.camx) * ck; m.camy += (m.py - m.camy) * ck;
        }
        for (const q of m.tr) q.l -= dt;
        m.tr = m.tr.filter(q => !(q.l <= 0));
        const mburst = (e, n) => {
            for (let i = 0; i < n; i++) { const a = R(0, TAU), v = R(40, 170); m.p.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: R(0.5, 1.1), m: 1.1, z: R(2, 5) }); }
        };
        let tg = null;
        let td = 1e9;
        for (const e of m.e) {
            const d = hyp(e.x - m.px, e.y - m.py);
            const sx = e.x - m.camx + cx, sy = e.y - m.camy + cy;
            if (d < td && sx > -10 && sx < w + 10 && sy > -10 && sy < h + 10) { td = d; tg = e; }
        }
        const has = tg != null && td < 440;
        const ta = has ? Math.atan2(tg.y - m.py, tg.x - m.px) : (hyp(m.vx, m.vy) > 20 ? Math.atan2(m.vy, m.vx) : m.a);
        const da = wrapPI(ta - m.a);
        m.a += da * (1 - Math.exp(-14 * dt)); m.a = Math.atan2(Math.sin(m.a), Math.cos(m.a)); m.cd -= dt;
        if (has && m.cd <= 0 && Math.abs(da) < 0.25) {
            m.cd = 0.17;
            const c = Math.cos(m.a), sn = Math.sin(m.a);
            m.b.push({ x: m.px + c * 28 + sn * 8.6, y: m.py + sn * 28 - c * 8.6, vx: c * 560, vy: sn * 560, a: m.a, l: 1.1 });
        }
        m.bc = (m.bc ?? 4) - dt;
        if (m.bc <= 0) {
            let c = 0;
            for (const e of m.e) if (hyp(e.x - m.px, e.y - m.py) < 170) c += 1;
            if (c >= 6) {
                m.bc = 7; m.rg.push({ r: 10, l: 0.5 });
                for (const e of m.e) if (hyp(e.x - m.px, e.y - m.py) < 170) { e.dead = true; mburst(e, rounded(e.s / 3) + 5); }
            }
        }
        for (const q of m.rg) { q.r += 420 * dt; q.l -= dt; }
        m.rg = m.rg.filter(q => !(q.l <= 0));
        for (const e of m.e) {
            let d = hyp(m.px - e.x, m.py - e.y); if (d === 0) d = 1;
            const sv = e.v * (e.ch ? 1 + 1.4 * Math.max(0, Math.sin(m.t * 2.2 + e.ph)) : 1);
            e.x += (m.px - e.x) / d * sv * dt; e.y += (m.py - e.y) / d * sv * dt; e.f -= dt;
            if (d < e.s / 2 + 24) { e.dead = true; mburst(e, 8); }
        }
        const n = m.e.length;
        if (n > 1) {
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    const a = m.e[i], b = m.e[j], dx = b.x - a.x, dy = b.y - a.y, s2 = (a.s + b.s) / 2;
                    let d = hyp(dx, dy); if (d === 0) d = 1;
                    if (d < s2) { const f = (s2 - d) * 0.5; a.x -= dx / d * f; a.y -= dy / d * f; b.x += dx / d * f; b.y += dy / d * f; }
                }
            }
        }
        for (const q of m.b) {
            q.x += q.vx * dt; q.y += q.vy * dt; q.l -= dt;
            for (const e of m.e) {
                if (!(!e.dead && Math.abs(q.x - e.x) < e.s / 2 + 3 && Math.abs(q.y - e.y) < e.s / 2 + 3)) continue;
                q.l = 0;
                e.hp -= 1;
                if (e.hp <= 0) { e.dead = true; mburst(e, rounded(e.s / 3) + 6); } else { e.f = 0.1; mburst(e, 3); }
                break;
            }
        }
        m.e = m.e.filter(e => !e.dead); m.b = m.b.filter(q => !(q.l <= 0));
        for (const q of m.p) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94; q.l -= dt; }
        m.p = m.p.filter(q => !(q.l <= 0));
    }
}
// ===== 画面遷移 =====
Game.SCR = new Set(['title', 'pro', 'menu', 'diff', 'cred', 'cfm', 'ach', 'set', 'lab', 'tune', 'help', 'pause', 'lvl', 'over']);
Game.DEP = { title: 0, menu: 1, diff: 2, set: 2, lab: 2, tune: 2, ach: 2, help: 2, cred: 2 };

/// 振動（Taptic Engine の代わりに navigator.vibrate。ない端末では何もしない）
const HK = { hit: 'hit', dash: 'dash', bomb: 'bomb', lvl: 'lvl', clear: 'clear', boss: 'boss', phase: 'phase', syn: 'syn', die: 'die' };
const Haptics = {
    vibrate(p) { try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(p); } catch (e) { } },
    play(k) {
        switch (k) {
            case 'hit': Haptics.vibrate(25); break;                       // medium
            case 'dash': Haptics.vibrate(12); break;                      // rigid（0.6）
            case 'bomb': Haptics.vibrate([45, 45, 30, 80, 20]); break;    // heavy → 90ms後 heavy(0.7) → 200ms後 medium(0.5)
            case 'lvl': Haptics.vibrate(10); break;                       // soft
            case 'clear': Haptics.vibrate([10, 110, 10]); break;          // light → 120ms後 light
            case 'boss': Haptics.vibrate([20, 60, 20, 50, 45]); break;    // success → 150ms後 heavy
            case 'phase': Haptics.vibrate(45); break;                     // heavy
            case 'syn': Haptics.vibrate(18); break;                       // rigid
            case 'die': Haptics.vibrate([40, 60, 40, 60, 60]); break;     // error
        }
    },
};

// ===== Save.swift の extension Game（save.js の GameSaveExt を Game のメソッドにする）=====
_sv_install(Game);

Game.shared = new Game(); var g = Game.shared;
