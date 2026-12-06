'use strict';
// Data.swift の写し（調整値はすべてグローバルの var。名前・値は Swift と同じ）
// 構造体の作り方：ET({ r: 16, hp: 22, ... }) のようにラベル付き（オブジェクト）で渡す。new は付けても付けなくてもよい。
// タプル：ラベルなし (String, Int) などは配列 [a, b]、ラベル付き (k:, w:) は {k, w}

/// 構造体のコピー（Swift の値渡し。プロトタイプも保つ）
function _dt_copy(t) { return Object.assign(Object.create(Object.getPrototypeOf(t)), t); }

// ===== 敵の種類（ET）=====
function ET(o) {
    if (!(this instanceof ET)) return new ET(o);
    this.r = o.r; this.hp = o.hp; this.sp = o.sp; this.d = o.d; this.xp = o.xp;
    this.s = o.s != null ? o.s : 0;
    this.sh = o.sh != null ? o.sh : 0;
    this.boss = !!o.boss; this.shield = !!o.shield; this.split = !!o.split; this.charge = !!o.charge; this.bomb = !!o.bomb; this.snipe = !!o.snipe;
    this.spawn = !!o.spawn; this.gold = !!o.gold; this.heal = !!o.heal; this.orbit = !!o.orbit; this.lay = !!o.lay;
}
ET.prototype.clone = function () { return _dt_copy(this); };
var ETT = {
    'g': ET({ r: 16, hp: 22, sp: 70, d: 10, xp: 1 }),
    's': ET({ r: 12, hp: 12, sp: 150, d: 8, xp: 1, s: 3 }),
    't': ET({ r: 23, hp: 150, sp: 45, d: 18, xp: 4, s: 6 }),
    'h': ET({ r: 16, hp: 32, sp: 60, d: 8, xp: 2, s: 4, sh: 1.9 }),
    'b': ET({ r: 52, hp: 450, sp: 55, d: 30, xp: 40, s: 8, sh: 1.3, boss: true }),
    'k': ET({ r: 18, hp: 70, sp: 62, d: 14, xp: 3, shield: true }),
    'd': ET({ r: 24, hp: 70, sp: 60, d: 12, xp: 3, split: true }),
    'c': ET({ r: 15, hp: 30, sp: 60, d: 20, xp: 2, charge: true }),
    'm': ET({ r: 13, hp: 20, sp: 105, d: 8, xp: 1 }),
    'x': ET({ r: 14, hp: 25, sp: 95, d: 0, xp: 2, bomb: true }),
    'n': ET({ r: 15, hp: 35, sp: 55, d: 6, xp: 3, snipe: true }),
    'p': ET({ r: 26, hp: 110, sp: 38, d: 14, xp: 5, spawn: true }),
    'q': ET({ r: 14, hp: 50, sp: 150, d: 0, xp: 30, gold: true }),
    'z': ET({ r: 16, hp: 55, sp: 60, d: 6, xp: 4, heal: true }),
    'o': ET({ r: 14, hp: 40, sp: 130, d: 8, xp: 3, orbit: true }),
    'l': ET({ r: 15, hp: 50, sp: 85, d: 8, xp: 3, lay: true }),
};
var NMS = { 'g': '黒い四角', 's': '高速四角', 't': '重装四角', 'h': '砲台四角', 'k': '盾四角', 'd': '分裂四角', 'c': '突進四角', 'm': '小四角',
    'x': '自爆四角', 'n': '狙撃四角', 'p': '増殖四角', 'q': '金の四角', 'z': '回復四角', 'o': '軌道四角', 'l': '地雷四角', 'b': 'ボス' };
var NM = { 's': '高速四角：素早く迫る！近づく前に撃ち落とせ', 'k': '盾四角：正面の弾は弾かれる！横から撃て', 'd': '分裂四角：倒すと割れる', 'c': '突進四角：赤い線の方向へ突っ込む', 'h': '砲台四角：赤い弾を撃つ', 'x': '自爆四角：近づくと爆発する！離れろ', 'n': '狙撃四角：赤い線のあと高速弾！横へ動け', 'p': '増殖四角：小さな四角を産み続ける。先に倒せ', 'q': '金の四角：逃げる！倒すと欠片がたくさん', 'z': '回復四角：周囲の敵を回復する。先に倒せ',
    'o': '軌道四角：周りを回りながら撃ってくる', 'l': '地雷四角：通った道に地雷を残す' };
var CDX = ['g', 's', 't', 'h', 'k', 'd', 'c', 'x', 'n', 'p', 'q', 'z', 'o', 'l', 'b'];
var EINFO = { 'g': '最も基本的な敵。数で押してくる。', 's': '揺れながら素早く迫る。', 't': '硬くて遅い。欠片をたくさん落とす。', 'h': '距離を取って赤い弾を撃つ。', 'k': '前面の盾が弾を防ぐ。横から狙え。', 'd': '倒すと小さな四角に割れる。', 'c': '赤い線の方向へ突っ込む。',
    'x': '近づくと爆発する。円の外へ逃げろ。', 'n': '赤い線のあと、高速弾を撃つ。', 'p': '小さな四角を産み続ける。先に倒せ。', 'q': '逃げ回る宝物。倒すと欠片があふれる。', 'b': '5ウェーブごとに現れる巨大な四角。',
    'z': '周囲の敵を回復する。優先して倒せ。', 'o': '周囲を回りながら撃ってくる。', 'l': '通った道に地雷を残す。' };
// ===== 敵の強さ（1プレイの中で、同じ見た目の敵はずっと同じ強さ）=====
// 弱い順に1種類ずつ登場する（登場ウェーブ）。その敵の登場から決まったウェーブ数のあとに、1段ずつ上の格が出る。
// 格：0 通常 / 1 強化種（金の枠）/ 2 上位種（＋赤い枠）/ 3〜5 上位種・二〜四（赤い枠の上に、段の数だけ小さな刻み）
// どれも「その種類の少し上」：見た目と動きは同じで、少し硬く・少し速く・攻撃の間隔が少し短いだけ
// 上の段は少しずつ増えるが、段ごとに上限があり、下の段や通常の敵もずっと残る（同じ格はいつも同じ強さ）
var ROSTER = [{ k: 'g', w: 1 }, { k: 'h', w: 2 }, { k: 's', w: 3 }, { k: 'c', w: 4 }, { k: 'k', w: 6 }, { k: 'x', w: 7 }, { k: 'd', w: 8 }, { k: 'n', w: 9 }, { k: 'o', w: 11 }, { k: 'z', w: 12 }, { k: 't', w: 13 }, { k: 'l', w: 14 }, { k: 'p', w: 16 }];
/// 各格が解禁されるまでの、その敵の登場からのウェーブ数
var TIER_W = [0, 3, 12, 22, 32, 44];
var TIER_N = ['', '強化種', '上位種', '上位種・二', '上位種・三', '上位種・四'];
// ===== 上位種・四より上（どこまでも続く格）=====
// 表の最後（上位種・四）から先は、決まった割合で少しずつ強くなる格が、決まった間隔で次々に出る。
// 見た目は赤い刻みの本数（5本ごとに束ねる）で分かる。同じ格はいつも同じ強さ。
/// 次の格が出るまでの間隔（ウェーブ）、1段ごとの体力の伸び（倍）、欠片の価値の伸び（倍）、攻撃の伸び（足し算）、1段の割合の上限
var TIER_WS = 10.0, TIER_HG = 1.35, TIER_XG = 1.2, TIER_DG = 0.08, TIER_CAPN = 0.08;
/// 上の格を全部合わせた割合の上限（残りは通常の敵：いつも4割ほど残る）。上の格が増えると、下の格から順に減っていく
var TIER_TOT = 0.62;
/// ボスの格（25ウェーブごとに1段）が3段目より上になったときの体力の伸び（倍）
var BOSS_TG = 2.0;
function tv(a, i) { return a[Math.max(0, Math.min(i, a.length - 1))]; }
/// 表より上の段の数（上位種・五＝1）
function tierOver(i, n) { return Math.max(0, i - n + 1); }
function tierWv(i) { return i < TIER_W.length ? TIER_W[i] : TIER_W[TIER_W.length - 1] + Math.trunc(TIER_WS) * (i - TIER_W.length + 1); }
function tierCapv(i) { return i < TIER_CAP.length ? TIER_CAP[i] : TIER_CAPN; }
function tierHPv(i) { return i < TIER_HP.length ? TIER_HP[i] : TIER_HP[TIER_HP.length - 1] * Math.pow(TIER_HG, tierOver(i, TIER_HP.length)); }
function tierXPv(i) { return i < TIER_XP.length ? TIER_XP[i] : TIER_XP[TIER_XP.length - 1] * Math.pow(TIER_XG, tierOver(i, TIER_XP.length)); }
function tierDv(i) { return i < TIER_D.length ? TIER_D[i] : TIER_D[TIER_D.length - 1] + TIER_DG * tierOver(i, TIER_D.length); }
function bossTRv(i) { return i < BOSSTR.length ? BOSSTR[i] : BOSSTR[BOSSTR.length - 1] * Math.pow(BOSS_TG, tierOver(i, BOSSTR.length)); }
/// 漢数字（1〜99）
function kanjiNum(n) {
    const d = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    if (n < 10) return d[Math.max(0, n)];
    const t = Math.trunc(n / 10), o = n % 10;
    return (t > 1 ? d[Math.min(9, t)] : '') + '十' + d[o];
}
/// 格の名前（0＝通常は空、上位種・二 から先は漢数字）
function tierName(i) { return i < TIER_N.length ? TIER_N[Math.max(0, i)] : '上位種・' + kanjiNum(i - 1); }
/// 欠片の色（表より上は、深い色を順にくり返す）
var GEM_CX = ['#1f5a7a', '#4a2f8a', '#7a2f5a', '#7a5a1f', '#2f3f3a'];
function gemColor(i) { return i < GEM_C.length ? GEM_C[Math.max(0, i)] : GEM_CX[(i - GEM_C.length) % GEM_CX.length]; }
/// 各段が全体に占める割合の上限（合計0.62：通常の敵はいつも4割近く残る）
var TIER_CAP = [0, 0.22, 0.16, 0.11, 0.08, 0.05];
/// 各段が出始めたときの割合と、1ウェーブごとに増える割合
var TIER_P0 = 0.03, TIER_PG = 0.015;
/// すべての敵に共通の基本の強さ（1プレイの中では変わらない）。設計図で強くなる前提で、素の状態では少し手ごわく
var EHP = 1.12, EDMG = 1.15;
/// 敵の速さの基本倍率
var ESPD = 0.9;
/// 1ウェーブの敵の数 = 基本 + ウェーブ × 増え方（上限あり）
var WQ_BASE = 12.0, WQ_PER = 2.5, WQ_MAX = 100.0;
/// 新しく登場した種類の敵の出やすさ：最初の割合と、1ウェーブごとに増える割合（最大1）
var NEW_E0 = 0.12, NEW_EG = 0.15;
/// ボスの体力の倍率
var BOSS_HPM = 1.0;
/// 欠片の価値がウェーブごとに増える割合
var GEM_WAVE = 0.022;
/// 次のレベルまでに必要な量：Lv10までは「前×LV_A＋LV_B」、それ以降は「前＋レベル×LV_C」
var LV_A = 1.22, LV_B = 3.0, LV_C = 2.0;
function nextNx(lv, nx) { return lv < 10 ? Math.floor(nx * LV_A + LV_B) : nx + LV_C * lv; }
/// ウェーブクリア時の回復（最大HPに対して）、敵が回復アイテムを落とす確率、ボムゲージの溜まり（1体あたり）
var CLEAR_HEAL = 0.25, HEAL_DROP = 0.035, BOMB_GAIN = 2.2;
/// 自機の火力・最大HPの倍率（調整用。ふだんは1）
var P_DMGM = 1.0, P_HPM = 1.0;
/// 吸収（撃破で回復）で1秒間に回復できる上限
var VP_CAP = 2.0;
/// 強化を全部取り終えたあとのカード：超過火力の伸び、超過連射の縮み、取れる回数（999＝上限なし）
var FB_D = 0.08, FB_R = 0.04, FB_N = 999.0;
var TIER_HP = [1.0, 1.5, 3.0, 4.5, 6.5, 9.0], TIER_SP = [1.0, 1.05, 1.12, 1.15, 1.18, 1.2], TIER_D = [1.0, 1.15, 1.4, 1.5, 1.6, 1.7];
/// 欠片1個の価値は格ごとに上がる（体力の上がり方より少しだけ多め：後半も経験値が伸びるように。ただし楽になりすぎない程度）
var TIER_R = [1.0, 1.1, 1.2, 1.2, 1.2, 1.2], TIER_XP = [1.0, 2.0, 4.4, 7.0, 10.5, 15.0];
/// 格ごとの欠片の色（通常＝緑、強化種＝金、上位種＝青、上位種・二＝紫、三＝赤紫、四＝橙）。回復の赤とは別の色にする
var GEM_C = ['#3b5d50', '#c9a227', '#2f6f8a', '#6b4fa0', '#8a2f6f', '#c9732a'];
/// 攻撃の間隔（弾・突進・狙撃・回復・地雷・産む）の倍率と、弾の速さの倍率
var TIER_CD = [1.0, 1.0, 1.0, 0.92, 0.86, 0.8], TIER_BV = [1.0, 1.05, 1.12, 1.15, 1.18, 1.2];
// ボスは種類ごとに体力が決まっている（リング・突進・渦巻き・ビーム・召喚）。2周目以降は枠付きの上位版
var BOSSHP = [1.55, 2.9, 4.45, 6.2, 8.0], BOSSTR = [1.0, 3.5, 8.0];
/// 格に応じた敵の性能（ET のコピーを返す。元は書き換えない）
function tierT(t, tr) {
    if (!(tr > 0) || t.boss) return _dt_copy(t);   // Swift は値渡しなので、ここでもコピーを返す
    const q = _dt_copy(t);
    q.r = rounded(t.r * tv(TIER_R, tr)); q.sp = t.sp * tv(TIER_SP, tr); q.d = t.d * tierDv(tr); q.xp = t.xp * tierXPv(tr); q.sh = t.sh * tv(TIER_CD, tr);
    return q;
}
/// 弾・体当たり・自爆のダメージ倍率
function tierDM(boss, bt, tr) { return boss ? 1 + 0.12 * bt + 0.5 * tr : tierDv(tr); }
var BOSSN = ['リング', '突進', '渦巻き', 'ビーム', '召喚'];

// ===== Bal（角砲ラボ用。本番で使うのは数字の書き方 fmtV だけ）=====
var Bal = (typeof Bal !== 'undefined' && Bal) || {};
Bal.fmtV = function (v) {
    if (v === rounded(v) && Math.abs(v) < 1e6) return String(Math.trunc(v));
    let s = v.toFixed(3);
    while (s.endsWith('0')) s = s.slice(0, -1);
    return s;
};

// ===== 強化（U）=====
/// struct Upg { id, n, d, m, f(P, k) }
function Upg(o) { return { id: o.id, n: o.n, d: o.d, m: o.m, f: o.f }; }
/// 強化1回ぶんの効き目（調整用）。説明文はこの値から作る
var UV = { 'dmg': 0.15, 'rate': 0.12, 'spd': 0.12, 'mag': 0.4, 'hp': 25, 'reg': 0.6, 'dc': 0.25, 'crit': 0.08,
    'xpg': 0.25, 'vp': 0.6, 'dsh': 0.1, 'bmc': 0.3, 'bsp': 0.15, 'lk': 0.5 };
function uv(k) { const v = UV[k]; return v != null ? v : 0; }
function _dt_pc(v) { return Bal.fmtV(rounded(v * 1000) / 10); }
/// 強化の説明（効き目を変えたときも正しい数字になる）
function upDesc(u) {
    const pc = _dt_pc;
    switch (u.id) {
        case 'dmg': return 'ダメージ +基本の' + pc(uv('dmg')) + '%';
        case 'rate': return '連射 +基本の' + pc(uv('rate')) + '%';
        case 'spd': return '走る速さ +基本の' + pc(uv('spd')) + '%';
        case 'mag': return '欠片を拾う範囲 +基本の' + pc(uv('mag')) + '%';
        case 'hp': return '最大HP +' + Bal.fmtV(uv('hp')) + ' & 全回復';
        case 'reg': return '毎秒HPを' + Bal.fmtV(uv('reg')) + '回復';
        case 'dc': return 'クールダウン -' + pc(uv('dc')) + '%';
        case 'crit': return '会心率 +' + pc(uv('crit')) + '%（会心は2倍）';
        case 'xpg': return '欠片の価値 +' + pc(uv('xpg')) + '%';
        case 'vp': return '撃破でHPを' + Bal.fmtV(uv('vp')) + '回復';
        case 'dsh': return 'ダッシュの無敵 +' + Bal.fmtV(uv('dsh')) + '秒';
        case 'bmc': return 'ボムゲージの溜まり +' + pc(uv('bmc')) + '%';
        case 'bsp': return '弾の速さと射程 +' + pc(uv('bsp')) + '%';
        case 'lk': return 'アイテムのドロップ率 +' + pc(uv('lk')) + '%';
        default: return u.d;
    }
}
var U = [
    // 火力・連射は「最初に強化したときの値」を基本にして足していく（掛け算で膨らまない）
    Upg({ id: 'dmg', n: '火力強化', d: 'ダメージ +基本の15%', m: 8, f: (P, k) => { if (P.dmgB <= 0) P.dmgB = P.dmg; P.dmg += P.dmgB * uv('dmg') * k; } }),
    Upg({ id: 'rate', n: '連射速度', d: '連射 +基本の12%', m: 6, f: (P, k) => { if (P.rateB <= 0) P.rateB = P.rate; P.rate = Math.max(0.12, 1 / (1 / P.rate + uv('rate') * k / P.rateB)); } }),
    Upg({ id: 'multi', n: 'マルチショット', d: '弾が1発増える', m: 3, f: (P, _) => { P.multi += 1; } }),
    Upg({ id: 'pierce', n: '貫通弾', d: '敵を1体多く貫通', m: 3, f: (P, _) => { P.pierce += 1; } }),
    Upg({ id: 'spd', n: '走る速さ', d: '走る速さ +基本の12%', m: 5, f: (P, k) => { if (P.spB <= 0) P.spB = P.sp; P.sp += P.spB * uv('spd') * k; } }),
    Upg({ id: 'mag', n: '吸引範囲', d: '欠片を拾う範囲 +基本の40%', m: 4, f: (P, k) => { if (P.magB <= 0) P.magB = P.mag; P.mag += P.magB * uv('mag') * k; } }),
    Upg({ id: 'hp', n: '装甲強化', d: '最大HP +25 & 全回復', m: 6, f: (P, k) => { P.mh += rounded(uv('hp') * k); P.hp = P.mh; } }),
    Upg({ id: 'reg', n: '自動修理', d: '毎秒HPを1.5回復', m: 4, f: (P, k) => { P.reg += uv('reg') * k; } }),
    Upg({ id: 'dc', n: 'ダッシュ短縮', d: 'クールダウン -25%', m: 3, f: (P, k) => { P.dcd *= Math.max(0.5, 1 - uv('dc') * k); } }),
    Upg({ id: 'nova', n: '衝撃波', d: '周期的に衝撃波を放つ', m: 3, f: (P, _) => { P.nova += 1; } }),
    Upg({ id: 'crit', n: '会心', d: '会心率 +8%（会心は2倍）', m: 5, f: (P, k) => { P.crit += uv('crit') * k; } }),
    Upg({ id: 'xpg', n: '欠片増量', d: '欠片の価値 +25%', m: 4, f: (P, k) => { P.xg *= 1 + uv('xpg') * k; } }),
    Upg({ id: 'th', n: '反撃装甲', d: '被弾時に周囲へ衝撃波', m: 3, f: (P, _) => { P.th += 1; } }),
    Upg({ id: 'vp', n: '吸収', d: '撃破でHPを0.6回復', m: 4, f: (P, k) => { P.vp += uv('vp') * k; } }),
    Upg({ id: 'dsh', n: 'ダッシュ強化', d: 'ダッシュの無敵 +0.1秒', m: 3, f: (P, _) => { P.dinv += uv('dsh'); } }),
    Upg({ id: 'bmc', n: 'ボム充填', d: 'ボムゲージの溜まり +30%', m: 4, f: (P, _) => { P.bmx *= 1 + uv('bmc'); } }),
    Upg({ id: 'bsp', n: '弾速・射程', d: '弾の速さと射程 +15%', m: 4, f: (P, _) => { P.bsp *= 1 + uv('bsp'); } }),
    Upg({ id: 'lk', n: '幸運', d: 'アイテムのドロップ率 +50%', m: 3, f: (P, _) => { P.lk *= 1 + uv('lk'); } }),
];
/// 強化カードが「希少」「極」になる確率（幸運で増える）
var RARE_P = 0.22, EPIC_P = 0.04;

// ===== 自機の基本性能（調整用）=====
var PB_HP = 80.0, PB_DMG = 8.0, PB_RATE = 0.5, PB_SP = 185.0, PB_MAG = 65.0, PB_DCD = 2.6, PB_DINV = 0.3, PB_BM = 30.0;
/// 最初の弾の速さと射程（1＝今までの標準）
var PB_BSP = 0.85;
var PB_RR = 2.0;   // 1プレイの引き直し回数

// ===== 設計図（調整用）=====
/// プレイ終了時：スコア÷BP_SCORE ＋ 進んだウェーブ×BP_WAVE
var BP_SCORE = 200.0, BP_WAVE = 2.0;
/// ボス撃破：BP_BOSS ＋ 5ウェーブごとに BP_BOSS_W、初めて倒した種類なら ＋BP_BOSS_FIRST
var BP_BOSS = 10.0, BP_BOSS_W = 5.0, BP_BOSS_FIRST = 50.0;
/// 実績1つあたり、脅威レベル1つあたりの設計図の増え方
var BP_ACH = 5.0, BP_TL = 0.15;

// ===== 出現（調整用）=====
/// 毎秒出てくる敵の数：min(SPN_RMAX, SPN_R0 + ウェーブ×SPN_RW)。1回に出るのは1〜(1+ウェーブ/SPN_G)体（最大 SPN_GMAX）
var SPN_R0 = 1.5, SPN_RW = 0.1, SPN_RMAX = 5.0, SPN_G = 10.0, SPN_GMAX = 3.0;
/// 場に出せる敵の上限：min(E_FIELD_MAX, E_FIELD + ウェーブ×E_FIELD_W)。金の四角が出る確率
var E_FIELD = 30.0, E_FIELD_W = 1.0, E_FIELD_MAX = 60.0, GOLD_P = 0.04;
/// ときどき来る「群れ」：SWARM_W0 ウェーブから、出すたびに SWARM_P の確率で、同じ方向から SWARM_N0 + ウェーブ×SWARM_NW 体
var SWARM_P = 0.05, SWARM_W0 = 5.0, SWARM_N0 = 6.0, SWARM_NW = 0.2;

// ===== パーツ（PN）=====
/// struct PartDef { n, s, d }
function PartDef(o) { return { n: o.n, s: o.s, d: o.d }; }
var PN = {
    'cannon': PartDef({ n: '単発砲', s: 'F', d: '' }),
    'spread': PartDef({ n: '散弾砲', s: 'F', d: '前方に扇状の弾。近距離向き' }),
    'rail': PartDef({ n: 'レール砲', s: 'F', d: '高威力・貫通。連射は遅い' }),
    'rear': PartDef({ n: '後方砲', s: 'B', d: '後ろへ自動で撃つ' }),
    'mine': PartDef({ n: '地雷', s: 'B', d: '走りながら地雷を置く' }),
    'boost': PartDef({ n: 'ブースター', s: 'B', d: '移動速度アップ' }),
    'armor': PartDef({ n: '装甲板', s: 'LR', d: '被ダメージ -15%' }),
    'side': PartDef({ n: '側面砲', s: 'LR', d: '横方向へ自動で撃つ' }),
    'magnet': PartDef({ n: '磁石', s: 'LR', d: '欠片を引き寄せる' }),
    'homing': PartDef({ n: '追尾弾', s: 'F', d: '敵を追尾する弾' }),
    'drone': PartDef({ n: '周回ドローン', s: 'LR', d: '体当たりで攻撃し敵弾を消す' }),
    'turret': PartDef({ n: '自動砲台', s: 'B', d: '砲台を置いて敵を撃つ' }),
    'flame': PartDef({ n: '火炎放射', s: 'F', d: '近距離で高威力・貫通する炎' }),
    'chain': PartDef({ n: '連鎖雷', s: 'F', d: '敵から敵へ雷が走る。盾を無視' }),
    'barrier': PartDef({ n: 'バリア発生装置', s: 'LR', d: '敵弾を数発ぶん防ぐ。時間で回復' }),
    'pulse': PartDef({ n: '衝撃パルス', s: 'B', d: '周期的に周囲を吹き飛ばす' }),
};
/// JS の for(const id in PN) の列挙順
var PN_ORDER = ['cannon', 'spread', 'rail', 'rear', 'mine', 'boost', 'armor', 'side', 'magnet', 'homing', 'drone', 'turret', 'flame', 'chain', 'barrier', 'pulse'];
/// [(String, Int)] → [[id, 値段], ...]
var COST = [['boost', 60], ['magnet', 60], ['spread', 80], ['mine', 90], ['turret', 140], ['homing', 160], ['pulse', 180], ['drone', 220], ['rail', 260], ['barrier', 300], ['flame', 380], ['chain', 450]];

// ===== 研究（設計図でくり返し強化できる、ずっと残る強化）=====
// 最初の数レベルは安く、だんだん高くなる（やり込み用）。値段 = 基本値 × 伸び率^レベル
/// struct Research { id, ic, n, d, per, unit, max, base, g }
function Research(o) { return { id: o.id, ic: o.ic, n: o.n, d: o.d, per: o.per, unit: o.unit, max: o.max, base: o.base, g: o.g }; }
var RES = [
    Research({ id: 'hp', ic: 'hp', n: '基礎装甲', d: '最大HP', per: 8, unit: '', max: 25, base: 20, g: 1.2 }),
    Research({ id: 'dm', ic: 'dmg', n: '基礎火力', d: 'ダメージ', per: 4, unit: '%', max: 25, base: 20, g: 1.2 }),
    Research({ id: 'rt', ic: 'rate', n: '給弾機構', d: '連射速度', per: 2, unit: '%', max: 15, base: 30, g: 1.22 }),
    Research({ id: 'df', ic: 'armor', n: '基礎防御', d: '被ダメージ -', per: 2, unit: '%', max: 15, base: 30, g: 1.22 }),
    Research({ id: 'rg', ic: 'reg', n: '自己修復', d: '毎秒HP回復', per: 0.12, unit: '', max: 10, base: 40, g: 1.25 }),
    Research({ id: 'sp', ic: 'spd', n: '推進装置', d: '移動速度', per: 2, unit: '%', max: 10, base: 25, g: 1.25 }),
    Research({ id: 'mg', ic: 'mag', n: '回収装置', d: '吸引範囲', per: 6, unit: '%', max: 10, base: 20, g: 1.25 }),
    Research({ id: 'xp', ic: 'xpg', n: '選別装置', d: '欠片の価値', per: 3, unit: '%', max: 20, base: 30, g: 1.2 }),
    Research({ id: 'cr', ic: 'crit', n: '照準器', d: '会心率', per: 1, unit: '%', max: 15, base: 35, g: 1.22 }),
    Research({ id: 'bm', ic: 'nova', n: '予備ボム', d: '開始時のボムゲージ', per: 12, unit: '', max: 5, base: 50, g: 1.5 }),
    Research({ id: 'rr', ic: 'dc', n: '予備の案', d: '引き直し回数', per: 1, unit: '', max: 3, base: 300, g: 3 }),
    Research({ id: 'an', ic: 'bp', n: '解析力', d: 'もらえる設計図', per: 5, unit: '%', max: 20, base: 60, g: 1.22 }),
    Research({ id: 'rv', ic: 'heart', n: 'パーツ補強', d: 'パーツの耐久', per: 5, unit: '%', max: 6, base: 80, g: 1.4 }),
];
/// パーツ1つの耐久の基本量（最大HPに対して）。パーツは本体のHPの上に重なり、先に攻撃を受ける
var DU_HP = 0.4;

// ===== 脅威レベル（自分で難しくするほど、設計図とスコアが増える）=====
// レベルを上げるごとに下のルールが1つずつ足される。ウェーブ1から出撃してウェーブ20をクリアすると次のレベルが解放
var THREAT = ['', '敵の数 +15%', '上の格の敵が早く出る', 'ボスの体力 +30%', 'ウェーブクリア時の回復が半分', '敵の弾が速い',
    '新しい敵がいきなり多く出る', '引き直しなし', 'パーツの耐久が半分', '敵の体力 +20%', 'すべての敵が強化種以上'];
var THREAT_WAVE = 20;
/// 途中から出撃できるウェーブ（そのウェーブに一度到達していれば選べる）
var START_WAVES = [1, 11, 21, 31, 41];
/// 研究の値段（5きざみ）
function resCost(r, lv) { return Math.trunc(rounded(r.base * Math.pow(r.g, lv) / 5)) * 5; }
/// [String: (String, Int)] → { 部品: [強化id, 必要回数] }
var EVR = { 'spread': ['multi', 2], 'rail': ['pierce', 3], 'homing': ['bsp', 2], 'flame': ['dmg', 3], 'chain': ['crit', 2] };

// ===== 共鳴（SYN）=====
/// struct Syn { id, n, ids, d, c(P) -> Bool, ap: ((P) -> Void)? }
function Syn(o) { return { id: o.id, n: o.n, ids: o.ids, d: o.d, c: o.c, ap: o.ap != null ? o.ap : null }; }
function upl(P, k) { const v = P.ups[k]; return v != null ? v : 0; }
var SYN = [
    Syn({ id: 'rap', n: '連撃', ids: ['rate', 'dmg'], d: '6発ごとに強力な貫通弾', c: P => upl(P, 'rate') >= 2 && upl(P, 'dmg') >= 2, ap: null }),
    Syn({ id: 'fort', n: '不動の構え', ids: ['hp', 'reg'], d: '止まっている間、回復2倍', c: P => upl(P, 'hp') >= 2 && upl(P, 'reg') >= 2, ap: null }),
    Syn({ id: 'gh', n: '残影', ids: ['spd', 'dc'], d: 'ダッシュ時に衝撃波', c: P => upl(P, 'spd') >= 2 && upl(P, 'dc') >= 2, ap: null }),
    Syn({ id: 'har', n: '拾い上手', ids: ['mag', 'xpg'], d: '欠片を拾うとHP回復', c: P => upl(P, 'mag') >= 2 && upl(P, 'xpg') >= 2, ap: null }),
    Syn({ id: 'aim', n: '狙い撃ち', ids: ['crit', 'multi'], d: '会心率+15%', c: P => upl(P, 'crit') >= 2 && upl(P, 'multi') >= 2, ap: P => { P.crit += 0.15; } }),
    Syn({ id: 'vam', n: '分解修理', ids: ['vp', 'dmg'], d: '撃破時の回復が増える', c: P => upl(P, 'vp') >= 2 && upl(P, 'dmg') >= 2, ap: P => { P.vp += 0.6; } }),
    Syn({ id: 'rez', n: '共振', ids: ['nova', 'dmg'], d: '火力 +15%', c: P => upl(P, 'nova') >= 1 && upl(P, 'dmg') >= 2, ap: P => { P.dmg *= 1.15; } }),
    Syn({ id: 'gal', n: '疾風', ids: ['spd', 'bsp'], d: '発射間隔 -10%', c: P => upl(P, 'spd') >= 2 && upl(P, 'bsp') >= 2, ap: P => { P.rate *= 0.9; } }),
];

// ===== 機体（BODIES）=====
/// struct Body { n, d, k, col, hp, sp, dm, rt, cost, start: [(スロット, 部品id, Lv)] → [[s, id, lv], ...] }
function Body(o) { return { n: o.n, d: o.d, k: o.k, col: o.col, hp: o.hp, sp: o.sp, dm: o.dm, rt: o.rt, cost: o.cost, start: o.start }; }
var BODIES = [
    Body({ n: '標準', d: 'バランス型。まずはこれ', k: 1, col: '#6b6b6b', hp: 0, sp: 1, dm: 1, rt: 1, cost: 0, start: [] }),
    Body({ n: '重装', d: 'HP+50%・大型で遅い。装甲板つき', k: 1.25, col: '#545a58', hp: 0.5, sp: 0.85, dm: 1, rt: 1.05, cost: 150, start: [['L', 'armor', 1], ['R', 'armor', 1]] }),
    Body({ n: '俊足', d: '小型で速い。HP-30%。ブースター装備', k: 0.8, col: '#7d827c', hp: -0.3, sp: 1.3, dm: 1, rt: 0.95, cost: 150, start: [['B', 'boost', 1]] }),
    Body({ n: '砲兵', d: '火力+25%・連射は遅め。散弾砲装備', k: 1, col: '#4b5a50', hp: 0, sp: 0.95, dm: 1.25, rt: 1.2, cost: 220, start: [['F', 'spread', 1]] }),
    Body({ n: 'スナイパー', d: '超高火力だが連射は遅い。レール砲装備', k: 0.95, col: '#5a5f66', hp: -0.1, sp: 0.9, dm: 1.4, rt: 1.5, cost: 300, start: [['F', 'rail', 1]] }),
    Body({ n: '工兵', d: '自動砲台で出撃。設置戦術向き', k: 1, col: '#6a6552', hp: 0, sp: 1, dm: 0.9, rt: 1, cost: 300, start: [['B', 'turret', 1]] }),
    Body({ n: '追尾', d: '連射は遅め・HP-10%。追尾弾装備', k: 0.95, col: '#566a60', hp: -0.1, sp: 1.05, dm: 1.1, rt: 1.15, cost: 350, start: [['F', 'homing', 1]] }),
    Body({ n: '雷', d: '火力-5%・連射遅め。連鎖雷装備', k: 1, col: '#4f5f6a', hp: 0, sp: 1, dm: 0.95, rt: 1.2, cost: 450, start: [['F', 'chain', 1]] }),
];

// ===== 章 =====
/// struct Chapter { n, t, bg, wall }
function Chapter(o) { return { n: o.n, t: o.t, bg: o.bg, wall: o.wall }; }
var CHAPTERS = [
    Chapter({ n: '第一章　静寂の四角', t: '世界は四角で出来ていた。ある日、黒い四角が増え始める。', bg: '#efeee6', wall: '#c9c8bf' }),
    Chapter({ n: '第二章　狙う者たち', t: '彼らは学び始めた。遠くから、正確に、こちらを狙っている。', bg: '#e8eee9', wall: '#bfc9c3' }),
    Chapter({ n: '第三章　増える影', t: '倒しても倒しても、影は増える。根源はどこにあるのか。', bg: '#eee9e2', wall: '#cbc3b7' }),
    Chapter({ n: '第四章　巨大な四角', t: '巨大な意志が動き出した。もう逃げ場はない。', bg: '#e6e9f0', wall: '#bbc1cc' }),
    Chapter({ n: '終章　終わらない四角', t: '終わりはない。それでも撃ち続ける。それが角砲の使命。', bg: '#ece7ee', wall: '#c7bfcc' }),
];
var ENDING = Chapter({ n: 'エンディング　―　そして、続く', t: 'ウェーブ50を越えた。それでも四角は止まらない。ここから先は、終わりのない戦い。', bg: '', wall: '' });
var PRO = ['かつて世界は、静かな四角でできていた。', 'ある日、黒い四角が増え始めた。止める者はいない。', '古い砲台「角砲」だけが、今も動いている。', '―― 撃て。終わりのない戦いが始まる。'];
var TIPS = ['ボムは敵を倒すと溜まる。ピンチの切り札に', '盾四角は横か後ろから撃とう', '突進四角は赤い線が出たら横へ避けよう', '壁は敵の弾も自分の弾も止める', '赤い四角を拾うとHPが回復する', 'ボスを倒すとパーツを1つ選べる', '引き直しは1回のプレイで2回まで', '自爆四角は爆発の円の外へ逃げよう', '敵をタップするとロックオン。背景タップで解除'];

// ===== 音階 =====
/// [(Double, [Int])] → [[根音, [度数...]], ...]
var CH_KEYS = [[110, [0, 0, 5, 3]], [98, [0, 3, 5, 4]], [123.5, [0, 5, 3, 4]], [87.3, [0, 0, 3, 5]], [110, [0, 2, 5, 4]]];
var MINS = [0, 2, 3, 5, 7, 8, 10];
function sfreq(root, deg, oct = 0) {
    return root * Math.pow(2, (MINS[deg % 7] + 12 * Math.trunc(deg / 7) + 12 * oct) / 12);
}
