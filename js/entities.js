'use strict';
// Entities.swift の写し
// 作り方：Swift のラベル付きの初期化は、オブジェクトでも引数の並びでも渡せる。new は付けても付けなくてもよい。
//   new Enemy({ k, t, x, y, hp }) / Enemy(k, t, x, y, hp)
//   EBullet({ x, y, vx, vy, l, big: true }) / new EBullet(x, y, vx, vy, l)
//   Gem({ x, y, v, k: 'vac' }) / new Gem(x, y, v, heal, k)
// 構造体（struct）は値渡し。Swift でコピーしてから書き換える所は {...s} などで複製すること。

/// ラベル付き（オブジェクト1つ）か、引数の並びか
function _en_args(args, names) {
    if (args.length === 1 && args[0] !== null && typeof args[0] === 'object' && !Array.isArray(args[0])) return args[0];
    const o = {};
    for (let i = 0; i < names.length && i < args.length; i++) o[names[i]] = args[i];
    return o;
}
function _en_def(v, d) { return v === undefined || v === null ? d : v; }
/// 構造体のコピー（プロトタイプも保つ）
function _en_copy(t) { return t == null ? t : Object.assign(Object.create(Object.getPrototypeOf(t)), t); }

function Part(id, lv) {
    if (!(this instanceof Part)) return new Part(id, lv);
    this.id = id === undefined ? null : id;
    this.lv = lv === undefined ? 0 : lv;
    this.t = 0; this.tt = 0; this.pt = 0;
    this.evo = false;
    /// 耐久の残り（0〜1）。新しく付けた・強化したときは満タン
    this.du = 1.0;
    /// 付けた順番（大きいほど新しい＝いちばん上に重なっていて、先に攻撃を受ける）
    Part.seq += 1; this.ord = Part.seq;
}
Part.seq = 0;

function Player() {
    if (!(this instanceof Player)) return new Player();
    this.x = WS / 2; this.y = WS / 2; this.vx = 0.0; this.vy = 0.0;
    this.hp = 100.0; this.mh = 100.0; this.sp = 235.0; this.dmg = 11.0; this.cd = 0.0; this.rate = 0.45;
    this.multi = 1; this.pierce = 0;
    this.mag = 95.0; this.lv = 1; this.xp = 0.0; this.nx = 5.0; this.inv = 0.0; this.dash = 0.0; this.dcd = 1.8; this.dt = 0.0;
    this.ang = -1.57; this.reg = 0.0; this.nova = 0; this.nt = 0.0;
    this.ups = {};
    this.syn = {};
    this.dx = 0.0; this.dy = 0.0; this.spm = 1.0; this.bm = 0.0; this.rr = 2;
    this.pt = { 'F': Part('cannon', 1), 'B': Part(), 'L': Part(), 'R': Part() };
    // 元は undefined 初期値のもの
    this.arm = 1.0; this.th = 0; this.crit = 0.0; this.vp = 0.0; this.hw0 = 0.0; this.hw = 0.0; this.bmx = 1.0; this.xg = 1.0; this.lk = 1.0;
    this.mgm = 1.0; this.bk = 1.0; this.dinv = 0.3; this.bsp = 1.0;
    this.marm = 1.0;   // 研究「基礎防御」の被ダメージ倍率
    this.fbn = 0;      // 超過火力・超過連射を取った回数
    this.dmgB = 0.0; this.rateB = 0.0; this.spB = 0.0; this.magB = 0.0;   // 火力強化・連射速度の基本値（最初に取ったときの値）
    this.fa = -1.57; this.fu = false; this.ta = -1.57; this.al = 0.0; this.fc = 0;
    this.bch = null; this.brt = 0.0; this.bmr = false;
}

function Enemy(k, t, x, y, hp) {
    if (!(this instanceof Enemy)) return new Enemy(...arguments);
    const o = _en_args(arguments, ['k', 't', 'x', 'y', 'hp']);
    this.k = o.k;
    this.t = _en_copy(o.t);   // ET は構造体（値渡し）
    this.x = o.x; this.y = o.y;
    this.ws = 0;
    this.hp = o.hp; this.mh = o.hp;
    this.sc = 0; this.h = 0; this.kx = 0; this.ky = 0; this.ph = 0;
    this.bt = 0;
    this.el = false; this.dead = false; this.removed = false;
    this.hit0 = null;   // はじめて弾が当たった時刻（ラボの統計用）
    this.tr = 0; this.dm = 1.0;   // 格（0=通常 1=強化種 2=上位種）と、弾・自爆のダメージ倍率
    this.fa = 0; this.kc = 0;
    this.cd = null;
    this.tg = 0; this.dd = 0; this.cx = 0; this.cy = 0;
    this.fz = 0;
    this.lf = null; this.sn = null;
    this.tl = 0; this.ax = 0; this.ay = 0;
    this.hc = null; this.os = null; this.ly = null; this.sw = null;
    this.nk = 0;
    this.par = null;   // weak var par: Enemy?
    this.gh = false;   // （旧）壁をすり抜ける状態。今は使わない
    this.wpx = 0.0; this.wpy = 0.0; this.wpT = 0.0;   // 壁を回り込むための中継地点と、向かう残り時間
    this.mv = false;                                 // ウェーブ終盤に、画面外から近くへ呼び寄せ済みか
    this.wt = 0; this.wnx = 0; this.wny = 0; this.sk = 0;
    this.sb = 0; this.brk = false; this.p2 = false;
    this.bm = null; this.ba = 0; this.bw = 0;
    this.bc = null; this.bt2 = 0; this.btl = 0;
    this.sm = null; this.rg = null; this.bs = 0; this.sa = 0;
    this.dt2 = -9;
    this.idx = 0;
}

/// h：当たった敵（Swift は ObjectIdentifier の配列。JS では Enemy そのものを入れる）
function Bullet(x, y, vx, vy, l, p, a, hm, dm) {
    if (!(this instanceof Bullet)) return new Bullet(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'vx', 'vy', 'l', 'p', 'a', 'hm', 'dm']);
    this.x = o.x; this.y = o.y; this.vx = o.vx; this.vy = o.vy; this.l = o.l;
    this.p = o.p;
    this.h = [];
    this.a = o.a;
    this.hm = o.hm;
    this.dm = o.dm;
}
function EBullet(x, y, vx, vy, l, big, dm) {
    if (!(this instanceof EBullet)) return new EBullet(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'vx', 'vy', 'l', 'big', 'dm']);
    this.x = o.x; this.y = o.y; this.vx = o.vx; this.vy = o.vy; this.l = o.l;
    this.big = _en_def(o.big, false); this.dm = _en_def(o.dm, 1.0);
}
function Gem(x, y, v, heal, k) {
    if (!(this instanceof Gem)) return new Gem(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'v', 'heal', 'k']);
    this.x = o.x; this.y = o.y; this.v = o.v; this.t = 0; this.f = false; this.d = false;
    this.heal = _en_def(o.heal, false); this.k = _en_def(o.k, null);
    this.tr = 0;   // 落とした敵の格（色と大きさが変わる）
}
function Particle(x, y, vx, vy, l, m, c, r) {
    if (!(this instanceof Particle)) return new Particle(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'vx', 'vy', 'l', 'm', 'c', 'r']);
    this.x = o.x; this.y = o.y; this.vx = o.vx; this.vy = o.vy; this.l = o.l; this.m = o.m; this.c = o.c; this.r = o.r;
}
function DmgText(x, y, s, c, l) {
    if (!(this instanceof DmgText)) return new DmgText(...arguments);
    const o = _en_args(arguments, ['x', 'y', 's', 'c', 'l']);
    this.x = o.x; this.y = o.y; this.s = o.s; this.c = o.c; this.l = o.l;
}
function Ring(x, y, r, m) {
    if (!(this instanceof Ring)) return new Ring(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'r', 'm']);
    this.x = o.x; this.y = o.y; this.r = o.r; this.m = o.m;
}
function Mine(x, y, t, d) {
    if (!(this instanceof Mine)) return new Mine(...arguments);
    const o = _en_args(arguments, ['x', 'y', 't', 'd']);
    this.x = o.x; this.y = o.y; this.t = o.t; this.d = _en_def(o.d, false);
}
function Pt2(x, y) {
    if (!(this instanceof Pt2)) return new Pt2(...arguments);
    const o = _en_args(arguments, ['x', 'y']);
    this.x = o.x; this.y = o.y;
}
function Turret(x, y, l, cd) {
    if (!(this instanceof Turret)) return new Turret(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'l', 'cd']);
    this.x = o.x; this.y = o.y; this.l = o.l; this.cd = o.cd;
}
function Lightning(x1, y1, x2, y2, l) {
    if (!(this instanceof Lightning)) return new Lightning(...arguments);
    const o = _en_args(arguments, ['x1', 'y1', 'x2', 'y2', 'l']);
    this.x1 = o.x1; this.y1 = o.y1; this.x2 = o.x2; this.y2 = o.y2; this.l = o.l;
}
function Wall(x, y, w, h) {
    if (!(this instanceof Wall)) return new Wall(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'w', 'h']);
    this.x = o.x; this.y = o.y; this.w = o.w; this.h = o.h;
}
function Deco(x, y, s) {
    if (!(this instanceof Deco)) return new Deco(...arguments);
    const o = _en_args(arguments, ['x', 'y', 's']);
    this.x = o.x; this.y = o.y; this.s = o.s;
}

// ===== メニュー背景のデモ戦闘 =====
function MEnemy(x, y, s, v, hp, ph, ch) {
    if (!(this instanceof MEnemy)) return new MEnemy(...arguments);
    const o = _en_args(arguments, ['x', 'y', 's', 'v', 'hp', 'ph', 'ch']);
    this.x = o.x; this.y = o.y; this.s = o.s; this.v = o.v; this.hp = o.hp; this.f = 0; this.ph = o.ph; this.ch = o.ch; this.dead = false;
}
function MBullet(x, y, vx, vy, a, l) {
    if (!(this instanceof MBullet)) return new MBullet(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'vx', 'vy', 'a', 'l']);
    this.x = o.x; this.y = o.y; this.vx = o.vx; this.vy = o.vy; this.a = o.a; this.l = o.l;
}
function MParticle(x, y, vx, vy, l, m, z) {
    if (!(this instanceof MParticle)) return new MParticle(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'vx', 'vy', 'l', 'm', 'z']);
    this.x = o.x; this.y = o.y; this.vx = o.vx; this.vy = o.vy; this.l = o.l; this.m = o.m; this.z = o.z;
}
function MTrail(x, y, a, l) {
    if (!(this instanceof MTrail)) return new MTrail(...arguments);
    const o = _en_args(arguments, ['x', 'y', 'a', 'l']);
    this.x = o.x; this.y = o.y; this.a = o.a; this.l = o.l;
}
function MRing(r, l) {
    if (!(this instanceof MRing)) return new MRing(...arguments);
    const o = _en_args(arguments, ['r', 'l']);
    this.r = o.r; this.l = o.l;
}
function MenuSim() {
    if (!(this instanceof MenuSim)) return new MenuSim();
    this.a = -2.3;
    this.e = [];
    this.b = [];
    this.p = [];
    this.tr = [];
    this.rg = [];
    this.cd = 0.0; this.t = 0.0; this.px = 0.0; this.py = 0.0; this.camx = 0.0; this.camy = 0.0; this.vx = 0.0; this.vy = 0.0;
    this.wp = null;   // (x:, y:)? → {x, y} か null
    this.wt = 0.0; this.dc = 2.0; this.dash = 0.0; this.ddx = 0.0; this.ddy = 0.0; this.st = 2.0; this.sd = 1.0;
    this.sw = null; this.bc = null;
}

// ===== 保存データ（MT）=====
// JSON の形はアプリの JSONEncoder と同じ（nil のものはキーごと書かない）
function CXRec(s, k) {
    if (!(this instanceof CXRec)) return new CXRec(...arguments);
    const o = _en_args(arguments, ['s', 'k']);
    this.s = _en_def(o.s, 1); this.k = _en_def(o.k, 0);
}
function HRec(s, w) {
    if (!(this instanceof HRec)) return new HRec(...arguments);
    const o = _en_args(arguments, ['s', 'w']);
    this.s = o.s; this.w = o.w;
}
function LBRec(s, w, b, t, d) {
    if (!(this instanceof LBRec)) return new LBRec(...arguments);
    const o = _en_args(arguments, ['s', 'w', 'b', 't', 'd']);
    this.s = o.s; this.w = o.w; this.b = o.b; this.t = o.t; this.d = o.d;
}
function STRec(r, k, w, t) {
    if (!(this instanceof STRec)) return new STRec(...arguments);
    const o = _en_args(arguments, ['r', 'k', 'w', 't']);
    this.r = _en_def(o.r, 0); this.k = _en_def(o.k, 0); this.w = _en_def(o.w, 0); this.t = _en_def(o.t, 0);
}

// --- Codable の読み取り（型が合わなければ失敗＝ null。Swift の try? と同じ）---
const _en_FAIL = {};
function _en_isInt(v) { return typeof v === 'number' && Number.isInteger(v); }
function _en_isNum(v) { return typeof v === 'number' && isFinite(v); }
function _en_dictInt(v) {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return _en_FAIL;
    const o = {};
    for (const k in v) { if (!_en_isInt(v[k])) return _en_FAIL; o[k] = v[k]; }
    return o;
}
function _en_obj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function _en_decCX(v) { return _en_obj(v) && _en_isInt(v.s) && _en_isInt(v.k) ? CXRec({ s: v.s, k: v.k }) : _en_FAIL; }
function _en_decH(v) { return _en_obj(v) && _en_isInt(v.s) && _en_isInt(v.w) ? HRec({ s: v.s, w: v.w }) : _en_FAIL; }
function _en_decLB(v) { return _en_obj(v) && _en_isInt(v.s) && _en_isInt(v.w) && _en_isInt(v.b) && _en_isNum(v.t) && _en_isInt(v.d) ? LBRec({ s: v.s, w: v.w, b: v.b, t: v.t, d: v.d }) : _en_FAIL; }
function _en_decST(v) { return _en_obj(v) && _en_isInt(v.r) && _en_isInt(v.k) && _en_isInt(v.w) && _en_isInt(v.t) ? STRec({ r: v.r, k: v.k, w: v.w, t: v.t }) : _en_FAIL; }
function _en_arr(v, f) {
    if (!Array.isArray(v)) return _en_FAIL;
    const a = [];
    for (const x of v) { const y = f(x); if (y === _en_FAIL) return _en_FAIL; a.push(y); }
    return a;
}
function _en_dict(v, f) {
    if (!_en_obj(v)) return _en_FAIL;
    const o = {};
    for (const k in v) { const y = f(v[k]); if (y === _en_FAIL) return _en_FAIL; o[k] = y; }
    return o;
}
/// try? c.decodeIfPresent(...)（無い・null・型違いは null）
function _en_opt(v, f) { if (v === undefined || v === null) return null; const y = f(v); return y === _en_FAIL ? null : y; }

function Meta() {
    if (!(this instanceof Meta)) return new Meta();
    this.bp = 0;
    this.un = { 'armor': 1, 'side': 1, 'rear': 1 };
    this.hp = 0;
    this.dm = 0;
    this.cx = null;
    this.h = null;
    this.lb = null;
    this.dly = null;
    this.st = null;
    this.ub = null;
    this.pro = null;
    this.rs = null;    // 研究（くり返し強化）のレベル
    this.tl = null;    // 達成した最大の脅威レベル（未達成は null）
    this.bf = null;    // 初めて倒したボス（"種類-格"）
    this.bstK = null; this.bstC = null;   // 1プレイの最多撃破・最大コンボ
}
/// JSONEncoder と同じく、null のものは書かない（JSON.stringify(MT) でアプリと同じ形になる）
Meta.prototype.toJSON = function () {
    const o = {};
    for (const k of ['bp', 'un', 'hp', 'dm', 'cx', 'h', 'lb', 'dly', 'st', 'ub', 'pro', 'rs', 'tl', 'bf', 'bstK', 'bstC']) {
        if (this[k] !== null && this[k] !== undefined) o[k] = this[k];
    }
    return o;
};
/// JSONEncoder().encode(MT) → 文字列
Meta.encode = function (m) { return JSON.stringify(m instanceof Meta ? m : Object.assign(Meta(), m)); };
/// JSONDecoder().decode(Meta.self, from:)（文字列かオブジェクト。読めなければ null）。init(from:) と同じく、型の合わない項目は既定値になる
Meta.decode = function (src) {
    let c = src;
    if (typeof src === 'string') { try { c = JSON.parse(src); } catch (e) { return null; } }
    if (!_en_obj(c)) return null;
    const m = Meta();
    const iv = v => _en_isInt(v) ? v : _en_FAIL;
    const bp = _en_opt(c.bp, iv); m.bp = bp != null ? bp : 0;
    const un = _en_opt(c.un, _en_dictInt); m.un = un != null ? un : { 'armor': 1, 'side': 1, 'rear': 1 };
    const hp = _en_opt(c.hp, iv); m.hp = hp != null ? hp : 0;
    const dm = _en_opt(c.dm, iv); m.dm = dm != null ? dm : 0;
    m.cx = _en_opt(c.cx, v => _en_dict(v, _en_decCX));
    m.h = _en_opt(c.h, v => _en_arr(v, _en_decH));
    m.lb = _en_opt(c.lb, v => _en_arr(v, _en_decLB));
    m.dly = _en_opt(c.dly, _en_dictInt);
    m.st = _en_opt(c.st, _en_decST);
    m.ub = _en_opt(c.ub, _en_dictInt);
    m.pro = _en_opt(c.pro, iv);
    m.rs = _en_opt(c.rs, _en_dictInt);
    m.tl = _en_opt(c.tl, iv);
    m.bf = _en_opt(c.bf, _en_dictInt);
    m.bstK = _en_opt(c.bstK, iv);
    m.bstC = _en_opt(c.bstC, iv);
    // 旧版の基礎装甲・基礎火力（5段階まで）を研究に引き継ぐ
    if (m.rs == null) { m.rs = {}; if (m.hp > 0) m.rs['hp'] = m.hp; if (m.dm > 0) m.rs['dm'] = m.dm; }
    return m;
};
