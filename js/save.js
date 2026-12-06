'use strict';
// Save.swift の写し
// ===== プレイ途中の保存（中断・再開）=====
// アプリが裏に回ったとき・ウェーブ開始時・ポーズから中断したときに保存する。
// 生きている敵は種類とHPだけを保存し、再開時に少し離れた場所へ出し直す（弾・地雷・砲台は消える）。
//
// Codable の構造体は、アプリの JSONEncoder と同じ形の素の JSON オブジェクトにする（nil はキーごと書かない）。
// dropS（UInt64）は BigInt。JSON には数字のまま（引用符なし）書くので、アプリの保存と同じ形になる。
// Game の extension（runSave / clearRun / saveRun / continueRun / reEnemy）は GameSaveExt に入れ、
// _sv_install(Game) で Game.prototype に足す（game.js の後で 1 回。DOMContentLoaded でも自動で足す）。

/// struct PartSave { id: String?, lv: Int, evo: Bool, du: Double?, o: Int? }
function PartSave(o) {
    const r = { id: o.id, lv: o.lv, evo: o.evo };
    if (o.du != null) r.du = o.du;
    if (o.o != null) r.o = o.o;
    return r;
}
/// struct EnemySave { k, hp, mh, el, bt, p2, tr? }
function EnemySave(o) {
    const r = { k: o.k, hp: o.hp, mh: o.mh, el: o.el, bt: o.bt, p2: o.p2 };
    if (o.tr != null) r.tr = o.tr;
    return r;
}
/// PlayerSave(P)：自機を保存用のオブジェクトにする
function PlayerSave(p) {
    const pt = {};
    for (const k in p.pt) { const q = p.pt[k]; pt[k] = PartSave({ id: q.id, lv: q.lv, evo: q.evo, du: q.du, o: q.ord }); }
    return {
        hp: p.hp, mh: p.mh, sp: p.sp, dmg: p.dmg, rate: p.rate,
        multi: p.multi, pierce: p.pierce,
        mag: p.mag, lv: p.lv, xp: p.xp, nx: p.nx, dcd: p.dcd, reg: p.reg, nova: p.nova,
        ups: Object.assign({}, p.ups), syn: Object.assign({}, p.syn),
        bm: p.bm, rr: p.rr,
        pt,
        th: p.th, crit: p.crit, vp: p.vp, bmx: p.bmx, xg: p.xg, lk: p.lk, bk: p.bk, dinv: p.dinv, bsp: p.bsp,
        bmr: p.bmr, ang: p.ang,
        dmgB: p.dmgB, rateB: p.rateB, fbn: p.fbn, spB: p.spB, magB: p.magB,
    };
}
/// PlayerSave.make()：保存から自機を作る（Swift の s.make()）
PlayerSave.make = function (s) {
    const p = Player();
    p.hp = s.hp; p.mh = s.mh; p.sp = s.sp; p.dmg = s.dmg; p.rate = s.rate;
    p.multi = s.multi; p.pierce = s.pierce;
    p.mag = s.mag; p.lv = s.lv; p.xp = s.xp; p.nx = s.nx; p.dcd = s.dcd; p.reg = s.reg; p.nova = s.nova;
    p.ups = Object.assign({}, s.ups); p.syn = Object.assign({}, s.syn);
    p.bm = s.bm; p.rr = s.rr;
    const ent = Object.entries(s.pt).sort((a, b) => (a[1].o != null ? a[1].o : 0) - (b[1].o != null ? b[1].o : 0));
    for (const [k, v] of ent) { const q = Part(v.id, v.lv); q.evo = v.evo; q.du = v.du != null ? v.du : 1; p.pt[k] = q; }
    p.th = s.th; p.crit = s.crit; p.vp = s.vp; p.bmx = s.bmx; p.xg = s.xg; p.lk = s.lk; p.bk = s.bk; p.dinv = s.dinv; p.bsp = s.bsp;
    p.bmr = s.bmr; p.ang = s.ang; p.fa = s.ang; p.ta = s.ang;
    p.dmgB = s.dmgB != null ? s.dmgB : 0; p.rateB = s.rateB != null ? s.rateB : 0; p.fbn = s.fbn != null ? s.fbn : 0; p.spB = s.spB != null ? s.spB : 0; p.magB = s.magB != null ? s.magB : 0;
    return p;
};

// ===== JSON の読み書き（Codable と同じく、型が合わなければ読めない）=====
// 型の書き方：'D' Double / 'I' Int / 'I32' Int32 / 'U64' UInt64（BigInt）/ 'B' Bool / 'S' String /
//            '?X' Optional / ['dict', X] 辞書 / ['arr', X] 配列 / { ... } 構造体
const _sv_PART = { id: '?S', lv: 'I', evo: 'B', du: '?D', o: '?I' };
const _sv_ENEMY = { k: 'S', hp: 'D', mh: 'D', el: 'B', bt: 'I', p2: 'B', tr: '?I' };
const _sv_PLAYER = {
    hp: 'D', mh: 'D', sp: 'D', dmg: 'D', rate: 'D',
    multi: 'I', pierce: 'I',
    mag: 'D', lv: 'I', xp: 'D', nx: 'D', dcd: 'D', reg: 'D', nova: 'I',
    ups: ['dict', 'I'], syn: ['dict', 'B'],
    bm: 'D', rr: 'I',
    pt: ['dict', _sv_PART],
    th: 'I', crit: 'D', vp: 'D', bmx: 'D', xg: 'D', lk: 'D', bk: 'D', dinv: 'D', bsp: 'D',
    bmr: 'B', ang: 'D',
    dmgB: '?D', rateB: '?D', fbn: '?I', spB: '?D', magB: '?D',
};
const _sv_RUN = {
    v: 'I',
    p: _sv_PLAYER,
    e: ['arr', _sv_ENEMY],
    wave: 'I', WQ: 'I', WSP: 'I', WTM: 'D', WIN: 'D',
    score: 'I', kills: 'I', T: 'D', MC: 'I', BK: 'I', GK: 'I', EK: 'I', CL: 'I',
    DF: 'I', MU: ['dict', 'B'], SM: 'D', BD: 'I',
    DAILY: 'B', seed: 'I32', dropS: 'U64', day: 'I',
    goldW: 'B', seen: ['dict', 'B'],
    lvl: ['arr', 'I'],   // まだ選んでいないレベルアップ（0=通常 1=ボス報酬）
    CH: 'B',
    sw: '?I', tl: '?I', bpr: '?I', nhs: '?I', bsh: '?B',
};
const _sv_BIG = '__u64__';
const _sv_BAD = {};
/// 型に合わせて読む（合わなければ _sv_BAD）。辞書・配列・構造体は新しいオブジェクトに写す（知らないキーは捨てる）
function _sv_dec(v, t) {
    if (typeof t === 'string') {
        if (t[0] === '?') return v === undefined || v === null ? null : _sv_dec(v, t.slice(1));
        switch (t) {
            case 'D': return typeof v === 'number' && isFinite(v) ? v : _sv_BAD;
            case 'I': return typeof v === 'number' && Number.isInteger(v) ? v : _sv_BAD;
            case 'I32': return typeof v === 'number' && Number.isInteger(v) && v >= -2147483648 && v <= 2147483647 ? v : _sv_BAD;
            case 'B': return typeof v === 'boolean' ? v : _sv_BAD;
            case 'S': return typeof v === 'string' ? v : _sv_BAD;
            case 'U64': {
                if (typeof v === 'string' && v.startsWith(_sv_BIG)) {
                    const b = BigInt(v.slice(_sv_BIG.length));
                    return b >= 0n && b <= 0xFFFFFFFFFFFFFFFFn ? b : _sv_BAD;
                }
                return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? BigInt(v) : _sv_BAD;
            }
        }
        return _sv_BAD;
    }
    if (Array.isArray(t)) {
        if (t[0] === 'arr') {
            if (!Array.isArray(v)) return _sv_BAD;
            const a = [];
            for (const x of v) { const y = _sv_dec(x, t[1]); if (y === _sv_BAD) return _sv_BAD; a.push(y); }
            return a;
        }
        if (v === null || typeof v !== 'object' || Array.isArray(v)) return _sv_BAD;
        const o = {};
        for (const k in v) { const y = _sv_dec(v[k], t[1]); if (y === _sv_BAD) return _sv_BAD; o[k] = y; }
        return o;
    }
    // 構造体：書いたキーはすべて必要（Optional は無くてよい）
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return _sv_BAD;
    const o = {};
    for (const k in t) {
        const y = _sv_dec(v[k], t[k]);
        if (y === _sv_BAD) return _sv_BAD;
        o[k] = y;   // 無い Optional は null
    }
    return o;
}
/// JSONEncoder().encode → 文字列（null は書かない、BigInt は数字のまま、NaN・無限大は失敗＝例外）
function _sv_stringify(obj) {
    const s = JSON.stringify(obj, (k, v) => {
        if (typeof v === 'bigint') return _sv_BIG + v.toString();
        if (typeof v === 'number' && !isFinite(v)) throw new Error('非数は保存できない');
        if (v && typeof v === 'object' && !Array.isArray(v)) {
            const o = {};
            for (const kk in v) if (v[kk] !== null && v[kk] !== undefined) o[kk] = v[kk];
            return o;
        }
        return v;
    });
    return s.replace(new RegExp('"' + _sv_BIG + '(\\d+)"', 'g'), '$1');
}
/// 文字列 → RunSave（読めなければ null）
function _sv_decodeRun(s) {
    // dropS は 2^53 を超える整数なので、JSON.parse の前に文字列にしておく
    const s2 = s.replace(/("dropS"\s*:\s*)(\d+)(?=\s*[,}])/, '$1"' + _sv_BIG + '$2"');
    let v;
    try { v = JSON.parse(s2); } catch (e) { return null; }
    const r = _sv_dec(v, _sv_RUN);
    return r === _sv_BAD ? null : r;
}

// ===== extension Game =====
var GameSaveExt = {
    /// 保存されている中断データ
    runSave() {
        const s = Store.str(Game.RUN_KEY);
        if (s == null) return null;
        return _sv_decodeRun(s);
    },
    clearRun() { Store.remove(Game.RUN_KEY); this.tick += 1; },

    /// 今のプレイを保存する（プレイ中でなければ何もしない）
    saveRun() {
        const P = this.P;
        if (!(this.inRun && P != null && this.wave >= 1 && P.hp > 0 && this.S !== 'over')) return;
        const lv = this.LQ.slice();
        if (this.S === 'lvl' && this.LCH !== 2) lv.unshift(this.LCH);
        const es = this.E.filter(e => !e.dead && !e.removed).map(e => EnemySave({ k: e.k, hp: e.hp, mh: e.mh, el: e.el, bt: e.bt, p2: e.p2, tr: e.tr }));
        const r = {
            v: 1,
            p: PlayerSave(P), e: es, wave: this.wave, WQ: this.WQ, WSP: this.WSP, WTM: this.WTM, WIN: this.WIN,
            score: this.score, kills: this.kills, T: this.T, MC: this.MC, BK: this.BK, GK: this.GK, EK: this.EK, CL: this.CL,
            DF: this.DF, MU: this.MU, SM: this.SM, BD: this.BD, DAILY: this.DAILY, seed: this.seed, dropS: this.dropR.s, day: this.dk(),
            goldW: this.goldW, seen: this.seen, lvl: lv, CH: this.CH, sw: this.runSW, tl: this.runTL, bpr: this.bpRun, nhs: this.nhs, bsh: this.bestShown,
        };
        let s;
        try { s = _sv_stringify(r); } catch (e) { return; }
        Store.set(Game.RUN_KEY, s);   // アプリがすぐ終了されても残るように（localStorage はすぐ書かれる）
    },

    /// 中断したところから再開する
    continueRun() {
        const r = this.runSave();
        if (r == null) return;
        if (r.DAILY && !this.DAILY) { this.MUs = Object.assign({}, this.MU); this.DFs = this.DF; }
        if (!r.DAILY && this.DAILY) { this.MU = Object.assign({}, this.MUs); this.DF = this.DFs; }
        this.DAILY = r.DAILY; this.DF = r.DF; this.MU = r.MU; this.BD = r.BD;
        this.reset();
        this.P = PlayerSave.make(r.p);
        const P = this.P;
        this.seed = r.seed; this.dropR = new SRng(r.dropS);
        this.wave = r.wave; this.WQ = r.WQ; this.WSP = r.WSP; this.WTM = r.WTM; this.WIN = r.WQ === 0 ? Math.max(r.WIN, 1.5) : r.WIN;
        this.score = r.score; this.kills = r.kills; this.T = r.T; this.MC = r.MC; this.BK = r.BK; this.GK = r.GK; this.EK = r.EK; this.CL = r.CL;
        this.SM = r.SM; this.goldW = r.goldW; this.seen = r.seen; this.CH = r.CH;
        this.runSW = r.sw != null ? r.sw : 1; this.runTL = r.tl != null ? r.tl : 0; this.bpRun = r.bpr != null ? r.bpr : 0; this.nhs = r.nhs != null ? r.nhs : 0; this.bestShown = r.bsh != null ? r.bsh : false; this.hitW = false;
        for (const s of r.e) this.reEnemy(s);
        this.inRun = true;
        this.LQ = []; this.LSC = false;
        this.cam = { x: P.x, y: P.y };
        this.go('play'); this.CD = 3;
        after(700, () => {
            this.toast('再開しました', '#3f5e52');
            for (const c of r.lvl) this.lvlUp(c);
        });
    },

    /// 保存した敵を、自機から離れた場所に出し直す
    reEnemy(s) {
        const t0 = ETT[s.k];
        if (t0 == null) return;
        const P = this.P;
        const tr = s.tr != null ? s.tr : (s.el ? 1 : 0);
        const t = tierT(t0, tr);
        const dm = tierDM(t0.boss, s.bt, tr);
        if (t0.boss) t.d = t0.d * dm;
        let x = 0.0, y = 0.0, n = 0;
        do {
            const a = R(0, TAU), d = R(620, 760);
            x = cl(P.x + Math.cos(a) * d, 40, WS - 40); y = cl(P.y + Math.sin(a) * d, 40, WS - 40);
            if (hyp(x - P.x, y - P.y) >= 420 && !this.inW(x, y)) break;
            n += 1;
        } while (n <= 10);
        const q = Enemy({ k: s.k, t, x, y, hp: s.hp });
        q.mh = s.mh; q.el = s.el; q.bt = s.bt; q.p2 = s.p2; q.tr = tr; q.dm = dm;
        q.ws = 0.6; q.ph = R(0, TAU);
        this.E.push(q);
    },
};

/// Game.prototype に extension を足す（game.js が同じ名前を持っていればそちらを使う）。何度呼んでもよい
function _sv_install(G) {
    G = G || (typeof Game !== 'undefined' ? Game : null);
    if (!G || G._sv_installed) return;
    G._sv_installed = true;
    if (G.RUN_KEY === undefined) G.RUN_KEY = 'sdh_run';
    for (const k of Object.keys(GameSaveExt)) {
        if (!(k in G.prototype)) Object.defineProperty(G.prototype, k, { value: GameSaveExt[k], writable: true, configurable: true });
    }
}
if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => _sv_install());
