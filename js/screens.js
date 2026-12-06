'use strict';
// Screens.swift の写し（タイトル・メニュー・出撃準備・設定・設計図・記録・ポーズ・レベルアップ・ゲームオーバー・確認・プロローグ）
// ・状態を持つ画面（@State）は、外から h(X) でも X() でも呼べるよう、中身を _sc_ の部品に分けてある
// ・TimelineView / withAnimation の動きは、描くたびに nowMs() から計算する（UI は毎フレーム作り直される）
// ・文字の行の高さは iOS のヒラギノと同じ 1em を基準にする（lh() がブラウザの 1.5 に合わせる）

// ===== このファイルだけで使う道具 =====
const _sc_FILL = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 };
function _sc_abs(st) { return Object.assign({}, _sc_FILL, st || {}); }
/// Text(s).font(jf(size, w)).foregroundColor(color)（ex は文字のスタイルだけ：tracking・揃え・行の高さなど）
function _sc_T(s, size, w, color, ex) { return Txt(s, Object.assign(jf(size, w || 400), color ? { color: color } : {}, ex || {})); }
/// 縦に並べる入れ物（中身はブロック扱いになる）
function _sc_box(st, ...kids) { return h('div', { style: Object.assign({ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }, st || {}) }, ...kids); }
/// Rectangle().fill(c).frame(width:height:)
function _sc_rect(ww, hh, color, ex) { return h('div', { style: Object.assign({ width: ww, height: hh, background: color, flexShrink: 0 }, ex || {}) }); }
/// .overlay(PenRect().stroke(color, lineWidth: lw).padding(inset))
function _sc_stroke(v, color, lw, inset) { return overlay(v, PenRectStroke({ color: color, lineWidth: lw, inset: inset || 0 }), 'center', { stretch: true }); }
/// .background(Color(hex: "#1b1b1b26").offset(x: 4, y: 4))
function _sc_shadow(v) { return background(v, offset(Fill('#1b1b1b26'), 4, 4)); }

/// SwiftUI の曲線（cubic-bezier）
function _sc_bez(x1, y1, x2, y2) {
    const f = (a, b, u) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
    return t => {
        if (t <= 0) return 0;
        if (t >= 1) return 1;
        let lo = 0, hi = 1, u = t;
        for (let i = 0; i < 24; i++) { u = (lo + hi) / 2; if (f(x1, x2, u) < t) lo = u; else hi = u; }
        return f(y1, y2, u);
    };
}
const _sc_easeInOut = _sc_bez(0.42, 0, 0.58, 1), _sc_easeOut = _sc_bez(0, 0, 0.58, 1);
/// .repeatForever(autoreverses: true) の往復（0→1→0…）。el・dur はミリ秒
function _sc_pingpong(el, dur, ease) {
    if (el <= 0) return 0;
    const p = el / dur, n = Math.floor(p), fr = p - n;
    return ease(n % 2 === 0 ? fr : 1 - fr);
}

/// 大きさの決まった PenRect().fill(color)（SVG）
function _sc_penSvg(ww, hh, color, seed, abs) {
    const d = penPathD(penRectPath(0, 0, ww, hh, seed || 0));
    return h('svg', {
        width: ww, height: hh, viewBox: '0 0 ' + ww + ' ' + hh,
        style: Object.assign({ display: 'block', overflow: 'visible', flexShrink: 0 }, abs ? { position: 'absolute', left: 0, top: 0 } : {}),
    }, h('path', { d: d, fill: color }));
}
/// 親いっぱいの PenRect(seed:).fill(color)（大きさを測って描く。手描き風が OFF ならただの四角）
function _sc_PenFill(p) {
    const ref = useRef(null);
    const [sz, setSz] = useState('');
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(es => { const r = es[0].contentRect; setSz(r.width + 'x' + r.height); });
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    const st = { flex: '1 1 auto', alignSelf: 'stretch', position: 'relative', minWidth: 0, minHeight: 0 };
    if (!PENON) return h('div', { ref: ref, style: Object.assign(st, { background: p.color }) });
    let kid = null;
    if (sz) {
        const a = sz.split('x').map(Number);
        if (a[0] > 0 && a[1] > 0) kid = _sc_penSvg(a[0], a[1], p.color, p.seed || 0, true);
    }
    return h('div', { ref: ref, style: st }, kid);
}

/// .lineLimit(1).minimumScaleFactor(min)：はみ出すときだけ字を小さくする
/// grow：残りの幅をすべて使う（後ろの Spacer の代わり）。align：その中での寄せ方
function _sc_Fit(p) {
    const ref = useRef(null), inner = useRef(null), kr = useRef(1), mn = useRef(0.5);
    const [k, setK] = useState(1);
    const [nat, setNat] = useState(0);
    mn.current = p.min || 0.5;
    const fs = parseFloat(p.st.fontSize) || 13;
    const fit = () => {
        const el = ref.current, ie = inner.current;
        if (!el || !ie) return;
        const n = ie.offsetWidth / kr.current, a = el.clientWidth;
        if (!(n > 0)) return;
        const nk = cl(a / n, mn.current, 1);
        if (Math.abs(nk - kr.current) > 0.005) { kr.current = nk; setK(nk); }
        setNat(Math.ceil(n));
    };
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => fit());
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    useEffect(() => { fit(); }, [p.s, fs, g.PEN, g.vw, g.vh]);
    const st = Object.assign({}, p.st, { fontSize: (fs * k) + 'px', whiteSpace: 'nowrap' });
    return h('div', {
        ref: ref,
        style: Object.assign({
            display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: p.align || 'flex-start', minWidth: 0,
            flex: p.grow ? '1 1 0' : '0 1 ' + (nat ? nat + 'px' : 'auto'), whiteSpace: 'nowrap',
        }, p.box || {}),
    }, h('span', { ref: inner, style: { display: 'inline-flex', flexShrink: 0, whiteSpace: 'nowrap' } }, Txt(p.s, st)));
}

/// .buttonStyle(PressStyle())：押している間だけ 0.97 倍
function _sc_Press(p) {
    const [on, setOn] = useState(false);
    return h('div', {
        style: { display: 'flex', flexDirection: 'column', alignItems: 'stretch', flexShrink: 0, cursor: 'pointer', scale: on ? '0.97' : '1', transition: 'scale 0.12s ease-out' },
        onPointerDown: () => setOn(true), onPointerUp: () => setOn(false), onPointerLeave: () => setOn(false), onPointerCancel: () => setOn(false),
        onClick: () => { g.uiTone(); p.action(); },
    }, ...(p.children || []));
}

// ===== タイトル =====
function ShipArt() {
    // Canvas（320×190 を縦横それぞれ伸ばす）を同じ図形の SVG で描く
    const rs = [[214, 14, 44, 44], [26, 128, 36, 36], [276, 150, 30, 30]].map((a, i) => h('rect', { key: 'r' + i, x: a[0], y: a[1], width: a[2], height: a[3], fill: '#1b1b1b' }));
    const c1 = [6, 62, 118].map((x, i) => h('rect', { key: 'c' + i, x: x, y: -2, width: 18, height: 4, fill: K.cy }));
    return h('svg', { viewBox: '0 0 320 190', preserveAspectRatio: 'none', style: { display: 'block', width: '100%', height: '100%' } },
        h('g', null, rs),
        h('g', { transform: 'translate(173 104) rotate(-140)' }, c1),
        h('g', { transform: 'translate(200 115) rotate(-140)' },
            h('rect', { x: -21, y: -21, width: 42, height: 42, fill: K.g6 }),
            h('rect', { x: 3, y: -15, width: 25, height: 13, fill: K.g2 })));
}
const _sc_FLOAT = [[0.06, 44, 0], [0.19, 24, -5], [0.34, 60, -9], [0.52, 30, -3], [0.68, 50, -11], [0.81, 26, -7], [0.92, 40, -1]];
function FloatSquares() {
    const t = Date.now() / 1000, vw = g.vw, vh = g.vh;
    return h('div', { style: _sc_abs({ pointerEvents: 'none' }) }, _sc_FLOAT.map((it, i) => {
        const p = fmod(fmod(t - it[2], 16) + 16, 16) / 16;
        const y = vh * 1.1 + (-0.2 * vh - vh * 1.1) * p;
        const s = it[1];
        return h('div', {
            key: i,
            style: { position: 'absolute', left: 0, top: 0, width: s, height: s, opacity: 0.07, rotate: (90 * p) + 'deg', translate: (vw * it[0]) + 'px ' + y + 'px', background: PENON ? 'transparent' : K.ln },
        }, PENON ? _sc_penSvg(s, s, K.ln, 0) : null);
    }));
}
function TitleScreen(p) { return h(_sc_TitleScreen, p || {}); }
function _sc_TitleScreen() {
    const t0 = useRef(nowMs());
    const el = nowMs() - t0.current;
    // 1.2秒後から点滅（0.8秒で 1→0.25 を往復）
    const blink = el < 1200 ? 0 : _sc_pingpong(el - 1200, 800, _sc_easeInOut);

    let ttl = _sc_T('角砲', 88, 900, K.bg, { letterSpacing: 8.8 });
    ttl = padding(ttl, { horizontal: 64, vertical: 0 });
    ttl = background(ttl, h(_sc_PenFill, { color: K.ln, seed: 7 }));
    ttl = background(ttl, offset(h(_sc_PenFill, { color: K.cy, seed: 8 }), 9, 9));
    ttl = rotationEffect(ttl, g.PEN === 1 ? -1.5 : 0);
    ttl = upIn(ttl, 0.1, 18, 0.55);

    let sub = _sc_T(tr('四角い機体を組み、終わらない四角の波を撃ち抜け'), 13, 400, K.mu);
    sub = upIn(padding(sub, { top: 6, bottom: 4 }), 0.2, 18, 0.55);

    let tap = _sc_T(tr('タップでスタート'), 16, 800, K.ln, { letterSpacing: 1.6 });
    tap = padding(tap, { horizontal: 22, vertical: 8 });
    tap = background(tap, K.pn);
    tap = _sc_stroke(tap, K.ln, 3);
    tap = _sc_shadow(tap);
    tap = opacity(tap, 1 - 0.75 * blink);
    tap = upIn(_sc_box({ paddingTop: 18 }, tap), 0.7, 18, 0.5);

    let ver = _sc_T('v1.0', 13, 400, K.mu);
    ver = upIn(padding(ver, { bottom: 4 }), 0.3, 18, 0.55);

    return h('div', {
        style: _sc_abs({ background: K.bg, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }),
        onClick: () => { g.uiTone(); Synth.shared.start(); g.go('menu'); },
    },
        FloatSquares(),
        offset(VStack({ spacing: 12, style: { position: 'relative' } }, ttl, sub, tap, ver), 0, 36));   // イラストを消した分、全体を少し下げる
}

// ===== メニュー =====
function MenuScreen(p) { return h(_sc_MenuScreen, p || {}); }
function _sc_MenuScreen() {
    const rs = useMemo(() => g.runSave(), [g.tick]);
    const bh = rs != null ? 31 : 35;
    let head = HStack({ spacing: 8 },
        background(padding(_sc_T(tr('角砲'), 30, 900, K.bg, { letterSpacing: 3.6 }), { horizontal: 22, vertical: 6 }), K.ln),
        Fill(K.cy, { width: 22, height: 6 }));
    head = upIn(padding(head, { bottom: 2 }), 0);
    let b1, b2;
    if (rs != null) {
        b1 = upIn(GBtn({ title: '続きから（ウェーブ' + rs.wave + '）', primary: true, width: 326, height: 40, action: () => g.continueRun() }), 0.05);
        b2 = upIn(GBtn({ title: 'ゲームスタート', width: 326, height: bh, action: () => g.cfm('中断したプレイは消えます。新しく始めますか？', () => { g.clearRun(); g.go('diff'); }) }), 0.08);
    } else {
        b1 = upIn(GBtn({ title: 'ゲームスタート', primary: true, width: 326, height: 44, action: () => g.go('diff') }), 0.05);
        b2 = null;
    }
    let info = _sc_T(tr((g.best > 0 ? 'ハイスコア ' + g.best + '　' : '') + '設計図 ' + g.MT.bp), 11, 700, K.ln);
    info = _sc_stroke(background(padding(info, { horizontal: 10, vertical: 3 }), K.pn), '#1b1b1b55', 2);
    info = upIn(info, 0.25);
    return h('div', { style: _sc_abs({ display: 'flex', flexDirection: 'row', alignItems: 'center' }) },
        VStack({ align: 'leading', spacing: 6, style: { paddingLeft: 32 + g.SA.left } },
            head, b1, b2,
            upIn(GBtn({ title: '設計図', width: 326, height: bh, action: () => g.go('lab') }), 0.1),
            upIn(GBtn({ title: '記録・図鑑', width: 326, height: bh, action: () => { g.AT = 0; g.go('ach'); } }), 0.15),
            upIn(GBtn({ title: '遊び方', width: 326, height: bh, action: () => g.go('help') }), 0.2),
            upIn(GBtn({ title: '設定', width: 326, height: bh, action: () => { g.setBack = 'menu'; g.go('set'); } }), 0.25),
            upIn(GBtn({ title: 'クレジット', width: 326, height: bh, action: () => g.go('cred') }), 0.25),
            info),
        Spacer());
}

// ===== 共通：ヘッダー付きスクロール画面 =====
/// PageScreen({ title, back, bottomPad }, 中身)
function PageScreen(o, content) {
    const sx = Math.max(g.SA.left, g.SA.right);
    const bottomPad = o.bottomPad != null ? o.bottomPad : 16;
    return h('div', { style: _sc_abs({ background: K.bg }) },
        h('div', {
            style: _sc_abs({ overflowY: 'auto', overflowX: 'hidden', touchAction: 'pan-y', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain', scrollbarWidth: 'none' }),
        },
            h('div', {
                style: { display: 'flex', flexDirection: 'column', alignItems: 'center', boxSizing: 'border-box', width: '100%', paddingTop: 56, paddingBottom: bottomPad, paddingLeft: 16 + sx, paddingRight: 16 + sx },
            }, content)),
        h('div', { style: { position: 'absolute', left: 0, right: 0, top: 0, display: 'flex', flexDirection: 'column', alignItems: 'stretch' } },
            HeaderBar({ title: o.title, back: o.back })));
}

/// HelpBox({ maxW }, ...行)
function HelpBox(o, ...kids) {
    const maxW = (o && o.maxW) || 460;
    return background(h('div', {
        style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0, boxSizing: 'border-box', width: '100%', maxWidth: maxW + 44, paddingLeft: 22, paddingRight: 22, paddingTop: 16 + 4, paddingBottom: 16 },
    }, ...kids), FrameBG({ k: 2 }));
}
function helpLine(b, t) {
    // (太字 + 本文) を lineSpacing(6)・上下 3 の余白で（行の高さ 13+6 にすると同じ大きさになる）
    return h('div', { style: { alignSelf: 'stretch', textAlign: 'left', color: K.ln, lineHeight: (13 + 6) + 'px', whiteSpace: 'pre-wrap' } },
        _sc_T(tr(b), 13, 700, K.ln),
        _sc_T('　' + tr(t), 13, 400, K.ln));
}

function HelpScreen() {
    return PageScreen({ title: '遊び方', back: () => g.go('menu') },
        HelpBox(null,
            helpLine('移動', '画面をドラッグ'),
            helpLine('攻撃', '近くの敵へ自動で発射。敵をタップでロック'),
            helpLine('ダッシュ', '画面下のダッシュボタン（無敵・クールダウンあり）'),
            helpLine('ボム', '画面下のボタン。撃破で溜まります'),
            helpLine('ポーズ', '右上のボタン'),
            helpLine('成長', '敵が落とす欠片を集めるとレベルアップ。3つの強化から1つ選べます。強い格の敵ほど、色の違う大きめの欠片を落とし、1個の価値が高くなります。'),
            helpLine('ウェーブ', '敵を全滅させるとクリア。回復と報酬があり、少し休めます'),
            helpLine('操作', '標準は初級（オート）。設定で変更可'),
            helpLine('ボス', '5ウェーブごとに巨大な敵が出現します。'),
            helpLine('パーツ', '機体の4辺（前・後・左・右）に装着できます。パーツには耐久があり、本体より先に攻撃を受け止めます（新しく付けたものから）。耐久が0になると壊れます。HPが0になると終了です。')));
}
function CredScreen() {
    return PageScreen({ title: 'クレジット', back: () => g.go('menu') },
        HelpBox(null,
            helpLine('企画・設計・実装', ''),
            helpLine('絵', ''),
            helpLine('音', ''),
            helpLine('バージョン', '')));
}

// ===== 設定 =====
/// SquareSlider({ value, set, onEnd })：value は 0〜1、set(v) で書き込む（Binding の代わり）
function SquareSlider(p) {
    const ref = useRef(null), drag = useRef(false);
    const upd = e => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect(), w = r.width;
        const v = cl(((e.clientX - r.left) / UIS - 11) / Math.max(1, w / UIS - 22), 0, 1);
        p.set(rounded(v * 20) / 20);
        vdMark();
    };
    const end = () => { if (drag.current) { drag.current = false; if (p.onEnd) p.onEnd(); } };
    const sq = _sc_stroke(h('div', { style: { width: 22, height: 22, background: K.g6 } }), K.ln, 3);
    return h('div', {
        ref: ref,
        style: { position: 'relative', height: 26, flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'row', alignItems: 'center', touchAction: 'none', cursor: 'pointer' },
        onPointerDown: e => { drag.current = true; try { ref.current.setPointerCapture(e.pointerId); } catch (_) { } upd(e); },
        onPointerMove: e => { if (drag.current) upd(e); },
        onPointerUp: end, onPointerCancel: end,
    },
        h('div', { style: { flex: '1 1 auto', display: 'flex', flexDirection: 'column', alignItems: 'stretch' } },
            penInk(h('div', { style: { height: 6, background: K.ln } }), 0.9, 18, 0.15)),
        mstyle(sq, { position: 'absolute', top: 2, left: 'calc((100% - 22px) * ' + p.value + ')' }));
}
function _sc_sl(n, get, set, end) {
    const v = HStack({ spacing: 14, style: { flex: '1 1 0', minWidth: 0, boxSizing: 'border-box', paddingLeft: 12, paddingRight: 12, paddingTop: 6, paddingBottom: 6, background: K.pn } },
        h(_sc_Fit, { s: tr(n), st: Object.assign(jf(16, 700), { color: K.ln }), min: 0.6 }),
        h(SquareSlider, { value: get(), set: set, onEnd: end }));
    return _sc_stroke(v, K.ln, 2, 1);
}
function SetScreen() {
    const items = [
        ['操作タイプ：' + ['初級（オート）', '上級（マニュアル）', '中級（セミオート）'][g.AIM], () => { g.AIM = (g.AIM + 1) % 3; Store.set('sdh_aim2', g.AIM); }],
        ['操作配置：' + (g.HAND === 1 ? '左手' : '右手'), () => { g.HAND = g.HAND === 1 ? 0 : 1; Store.set('sdh_hand', g.HAND); }],
        ['ボタンの大きさ：' + ['小', '中', '大'][g.BSZ], () => { g.BSZ = (g.BSZ + 1) % 3; Store.set('sdh_bs', g.BSZ); }],
        ['演出：' + (g.FX === 1 ? '標準' : '控えめ'), () => { g.FX = g.FX === 1 ? 0 : 1; Store.set('sdh_f', g.FX); }],
        ['FPS表示：' + (g.FPSON === 1 ? 'ON' : 'OFF'), () => { g.FPSON = g.FPSON === 1 ? 0 : 1; Store.set('sdh_fps', g.FPSON); if (g.FPSON === 0) g.hud.fps = ''; }],
        ['全画面：' + (g.FULL === 1 ? 'ON' : 'OFF'), () => { g.FULL = g.FULL === 1 ? 0 : 1; Store.set('sdh_full', g.FULL); g.fullChanged(); }],
        ['画面の揺れ：' + ['なし', '弱', '標準'][g.SHK], () => { g.SHK = (g.SHK + 1) % 3; Store.set('sdh_shk', g.SHK); }],
        ['ダメージ数字：' + (g.DMN === 1 ? 'ON' : 'OFF'), () => { g.DMN = g.DMN === 1 ? 0 : 1; Store.set('sdh_dmn', g.DMN); }],
        ['手描き風：' + (g.PEN === 1 ? 'ON' : 'OFF'), () => { g.PEN = g.PEN === 1 ? 0 : 1; Store.set('sdh_pen', g.PEN); }],
        ['振動：' + (g.VIB === 1 ? 'ON' : 'OFF'), () => { g.VIB = g.VIB === 1 ? 0 : 1; Store.set('sdh_vib', g.VIB); if (g.VIB === 1) Haptics.play(HK.lvl); }],
        ['言語 / Language：' + (g.lang === 'en' ? 'English' : '日本語'), () => { g.setLang(g.lang === 'en' ? 'ja' : 'en'); }],
        [g.resetLabel, () => { g.resetRecords(); }],
    ];
    const rows = [];
    for (let i = 0; i < items.length; i += 3) rows.push(items.slice(i, Math.min(i + 3, items.length)));
    return PageScreen({ title: '設定', back: () => g.go(g.setBack) },
        VStack({ spacing: 8, style: { width: '100%', maxWidth: 760 } },
            _sc_T(tr('変更はすぐに反映されます'), 13, 400, K.mu),
            HStack({ spacing: 12, style: { alignSelf: 'stretch' } },
                _sc_sl('BGM音量', () => g.MV, v => { g.MV = v; Store.set('sdh_mv', g.MV); }, () => { }),
                _sc_sl('効果音音量', () => g.SEV, v => { g.SEV = v; Store.set('sdh_sv', g.SEV); }, () => { g.tone(700, 0.08); })),
            VStack({ spacing: 8, style: { alignSelf: 'stretch' } }, rows.map((row, i) =>
                HStack({ key: i, spacing: 12, style: { alignSelf: 'stretch' } }, [0, 1, 2].map(j => j < row.length
                    ? h('div', { key: j, style: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'stretch' } },
                        GBtn({ title: row[j][0], width: null, height: 26, font: 11, track: 0.04, action: () => { row[j][1](); g.tick += 1; } }))
                    : h('div', { key: j, style: { flex: '1 1 0', minWidth: 0, height: 1 } })))))));
}

// ===== 設計図 =====
/// 研究の効果の数字（例：+24、-4%）
function _sc_rtxt(r, lv) {
    const v = r.per * lv;
    const n = r.per < 1 ? f1(v, 2) : String(rounded(v));
    return (r.d.endsWith('-') ? '' : '+') + n + r.unit;
}
function _sc_resCard(o, i) {
    const r = o.r, maxed = o.lv >= r.max;
    const desc = tr(r.d.endsWith('-') ? r.d.slice(0, -2) : r.d) + ' ' + _sc_rtxt(r, o.lv) + (maxed ? '' : ' → ' + _sc_rtxt(r, o.lv + 1));
    const bw = Math.max(3, 150 / r.max - 2);
    const bars = [];
    for (let j = 0; j < r.max; j++) bars.push(_sc_rect(bw, 7, j < o.lv ? '#1b1b1b' : '#1b1b1b22', { key: j }));
    let card = VStack({ spacing: 4, style: { width: 200, height: 215, boxSizing: 'border-box', paddingLeft: 8, paddingRight: 8, paddingTop: 16, paddingBottom: 10, flexShrink: 0 } },
        IconView({ k: r.ic, size: 44 }),
        padding(lh(_sc_T(tr(r.n), 15, 700, K.ln), 15), { top: 2 }),
        lh(_sc_T(desc, 12, 400, K.mu, { textAlign: 'center' }), 12),
        // レベルの目盛り
        padding(penInk(HStack({ spacing: 2 }, bars), 0.6), { top: 4 }),
        _sc_T('Lv ' + o.lv + '/' + r.max, 11, 700, K.mu),
        padding(_sc_T(maxed ? tr('最大') : tr('設計図 ' + o.cost), 13, 800, maxed ? '#3f5e52' : g.MT.bp >= o.cost ? '#1b1b1b' : '#b34a40'), { top: 2 }));
    card = background(card, FrameBG({ k: 2 }));
    return h(_sc_Press, { key: 'r' + i, action: () => g.resBuy(o) }, card);
}
function _sc_partCard(o, i) {
    let card = VStack({ spacing: 4, style: { width: 200, height: 215, boxSizing: 'border-box', paddingLeft: 8, paddingRight: 8, paddingTop: 22, paddingBottom: 12, flexShrink: 0 } },
        IconView({ k: o.ic, size: 48 }),
        padding(lh(_sc_T(tr(o.n), 15, 700, K.ln), 15), { top: 4 }),
        lh(_sc_T(tr(o.d), 12, 400, K.mu, { textAlign: 'center' }), 12),
        padding(_sc_T(o.own ? tr('取得済み') : tr('設計図 ' + o.cost), 13, 800, o.own ? '#3f5e52' : g.MT.bp >= o.cost ? '#1b1b1b' : '#b34a40'), { top: 8 }));
    card = background(card, FrameBG({ k: 2 }));
    return h(_sc_Press, { key: 'p' + i, action: () => g.labBuy(o) }, card);
}
function LabScreen(p) { return h(_sc_LabScreen, p || {}); }
function _sc_LabScreen() {
    const [tab, setTab] = useState(0);   // 0=研究 1=パーツ
    const hs = (g.MT.h || []).map(x => String(x.s)).join(' / ');
    const cards = tab === 0 ? g.resItems().map((o, i) => _sc_resCard(o, i)) : g.labItems().map((o, i) => _sc_partCard(o, i));
    return PageScreen({ title: '設計図', back: () => g.go('menu') },
        VStack({ spacing: 8, style: { width: '100%', maxWidth: 900 } },
            _sc_T(tr('所持：設計図 ' + g.MT.bp + '　直近スコア ' + (hs === '' ? 'なし' : hs)), 13, 400, K.ln),
            padding(HStack({ spacing: 8 },
                ChipB({ title: '研究', on: tab === 0, action: () => setTab(0) }),
                ChipB({ title: 'パーツ解放', on: tab === 1, action: () => setTab(1) })), { bottom: 4 }),
            mstyle(FlowRow({ spacing: 14, rowSpacing: 14 }, cards), { alignSelf: 'stretch', width: '100%', maxWidth: 900 })));
}

// ===== 記録・図鑑 =====
function _sc_chip(s) {
    let v = lh(_sc_T(s, 13, 700, K.ln), 13);
    v = background(padding(v, { horizontal: 12, vertical: 3 }), K.bg);
    v = _sc_stroke(v, '#1b1b1b55', 2);
    return mstyle(v, { marginBottom: 8 });
}
function _sc_statLine() {
    const s = g.MT.st || { r: 0, k: 0, w: 0, t: 0 };
    return _sc_chip(tr('累計：' + s.r + '回プレイ ・ 撃破' + s.k + ' ・ 最高ウェーブ' + s.w + ' ・ ' + Math.trunc(s.t / 60) + '分'));
}
function _sc_ach() {
    const n = g.AGL.filter(a => g.AG[a[0]] != null).length;
    const cells = g.AGL.map((a, i) => {
        const on = g.AG[a[0]] != null;
        let sq = _sc_stroke(_sc_rect(12, 12, on ? K.bg : 'transparent'), on ? K.bg : K.ln, 2);
        sq = mstyle(sq, { margin: 1 });
        let row = HStack({ spacing: 8, style: { paddingLeft: 8, paddingRight: 8, paddingTop: 5, paddingBottom: 5, background: on ? K.ln : K.pn } },
            sq,
            h(_sc_Fit, { s: tr(a[1]), st: Object.assign(jf(13, 700), { color: on ? K.bg : K.ln }), min: 0.7, grow: true, box: { paddingTop: 13 * 0.25, paddingBottom: 13 * 0.25 } }));
        row = _sc_stroke(row, on ? K.ln : '#1b1b1b55', 2);
        return key(opacity(row, on ? 1 : 0.55), i);
    });
    return VStack({ align: 'leading', spacing: 0, style: { alignSelf: 'stretch' } },
        _sc_statLine(),
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', columnGap: 8, rowGap: 8, alignSelf: 'stretch' } }, cells),
        mstyle(_sc_chip(tr('解除 ' + n + '/' + g.AGL.length + '（1つにつき設計図 +5）')), { marginTop: 8 }));
}
function _sc_rank() {
    const lb = g.MT.lb || [];
    const en = g.lang === 'en';
    const ds = t => { const d = new Date(t); return en ? (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear() : d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); };
    const rows = lb.map((r, i) => {
        const daily = r.d === 1
            ? _sc_stroke(padding(_sc_T(tr('デイリー'), 11, 700, K.cy), { horizontal: 5 }), K.cy, 2)
            : null;
        let row = HStack({ key: i, spacing: 14, style: { alignSelf: 'stretch', color: K.ln, paddingLeft: 10, paddingRight: 10, paddingTop: 4 + 3.25, paddingBottom: 4 + 3.25, background: K.pn } },
            _sc_box({ minWidth: 26, background: K.ln, flexShrink: 0 }, _sc_T(String(i + 1), 13, 700, K.bg)),
            _sc_T(String(r.s), 13, 700, K.ln),
            _sc_T(en ? 'Wave ' + r.w : 'ウェーブ' + r.w, 13, 700, K.ln),
            _sc_T(tr((r.b < BODIES.length ? BODIES[r.b] : BODIES[0]).n), 13, 700, K.ln),
            daily,
            Spacer(),
            _sc_T(ds(r.t), 13, 400, K.mu));
        return key(_sc_stroke(row, '#1b1b1b55', 2), i);
    });
    return VStack({ align: 'leading', spacing: 5, style: { alignSelf: 'stretch' } },
        _sc_statLine(),
        lb.length === 0 ? _sc_chip(tr('まだ記録がありません')) : null,
        lb.length > 0 ? VStack({ align: 'stretch', spacing: 5, style: { alignSelf: 'stretch' } }, rows) : null);
}
function _sc_codex() {
    const cx = g.MT.cx || {};
    const rows = CDX.map(k => {
        const c = cx[k];
        let row;
        if (c != null) {
            const r = Math.min(ETT[k].r, 40);
            row = HStack({ spacing: 12, style: { alignSelf: 'stretch', paddingLeft: 10, paddingRight: 10, paddingTop: 6, paddingBottom: 6, background: K.pn } },
                _sc_rect(r, r, ETT[k].gold ? '#c9a227' : '#1b1b1b'),
                VStack({ align: 'leading', spacing: 2, style: { minWidth: 0, flex: '0 1 auto' } },
                    h('div', { style: { textAlign: 'left', color: K.ln, whiteSpace: 'pre-wrap' } },
                        _sc_T(tr(NMS[k]), 13, 700, K.ln),
                        _sc_T('　' + tr('撃破 ' + c.k), 13, 400, K.ln)),
                    _sc_T(tr(EINFO[k]), 13, 400, K.mu)),
                Spacer(0));
            row = _sc_stroke(row, '#1b1b1b55', 2);
        } else {
            row = HStack({ spacing: 12, style: { alignSelf: 'stretch', paddingLeft: 10, paddingRight: 10, paddingTop: 6, paddingBottom: 6, background: K.pn } },
                _sc_rect(22, 22, '#9a998f'),
                _sc_T(tr('？？？'), 13, 400, K.ln),
                Spacer(0));
            row = opacity(_sc_stroke(row, '#1b1b1b55', 2), 0.5);
        }
        return key(row, k);
    });
    return VStack({ align: 'leading', spacing: 6, style: { alignSelf: 'stretch' } },
        _sc_chip(tr('遭遇した敵の記録')),
        VStack({ align: 'stretch', spacing: 6, style: { alignSelf: 'stretch' } }, rows));
}
function AchScreen() {
    return PageScreen({ title: '記録', back: () => g.go('menu') },
        VStack({ spacing: 8 },
            HStack({ spacing: 8 }, [0, 1, 2].map(i => key(ChipB({ title: ['実績', 'ランキング', '図鑑'][i], on: i === g.AT, action: () => { g.AT = i; } }), i))),
            h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0, width: Math.min(720, g.vw * 0.92), flexShrink: 0, paddingTop: 8 } },
                g.AT === 0 ? _sc_ach() : g.AT === 1 ? _sc_rank() : _sc_codex())));
}

// ===== 出撃準備 =====
function _sc_sec(t) {
    let v = _sc_T(tr(t), 13, 800, K.bg, { letterSpacing: 0.8 });
    v = background(padding(v, { horizontal: 12, vertical: 2 }), K.ln);
    return mstyle(v, { marginTop: 4 });
}
/// 横いっぱいの枠の中で中央に置く（.frame(maxWidth: .infinity)）
function _sc_wide(v, st) { return _sc_box(Object.assign({ alignSelf: 'stretch' }, st || {}), v); }
function _sc_bodyCard(i) {
    const b = BODIES[i];
    const own = i === 0 || (g.MT.ub != null && g.MT.ub[String(i)] != null);
    const sz = rounded(26 * b.k);
    let mark;
    if (i === g.BD && own) {
        mark = [h('svg', { key: 'c', width: 12, height: 12, viewBox: '0 0 12 12', style: { display: 'block', overflow: 'visible', flexShrink: 0 } },
            h('path', { d: 'M1 6.5L4.5 10L11 2', fill: 'none', stroke: K.cy, 'stroke-width': 2.4 })),
        key(_sc_T(tr('選択中'), 11, 800, K.cy), 't')];
    } else if (!own) {
        mark = [key(_sc_T(tr('設計図 ' + b.cost), 11, 800, K.cy), 'n')];
    } else mark = [];
    let card = VStack({ spacing: 0, style: { width: 170, height: 158, boxSizing: 'border-box', paddingLeft: 8, paddingRight: 8, paddingTop: 22, paddingBottom: 12, flexShrink: 0 } },
        _sc_stroke(_sc_rect(sz, sz, b.col, { marginTop: 2, marginBottom: 8 }), K.ln, 2),
        padding(lh(_sc_T(tr(b.n), 15, 700, K.ln), 15), { bottom: 4 }),
        lh(_sc_T(tr(b.d), 11, 400, K.mu, { textAlign: 'center' }), 11),
        HStack({ spacing: 4, style: { minHeight: 14, marginTop: 4 } }, mark));
    card = background(card, FrameBG({ k: 2 }));
    return h(_sc_Press, { key: i, action: () => g.bodyTap(i) }, card);
}
/// 一度到達したウェーブからなら出撃できる
function _sc_startWaveRow() {
    const reach = (g.MT.st && g.MT.st.w) || 0;
    const ws = START_WAVES.filter(w => w === 1 || reach >= w);
    const sel = ws.includes(g.SW) ? g.SW : 1;
    return VStack({ spacing: 6, style: { alignSelf: 'stretch' } },
        HStack({ spacing: 10 }, ws.map(w => key(ChipB({ title: 'ウェーブ' + w, on: w === sel && !g.DAILY, dim: g.DAILY, action: () => g.setSW(w) }), w))),
        _sc_T(tr(ws.length === 1 ? 'ウェーブ11に到達すると、そこから出撃できるようになります'
            : sel > 1 ? '始める前に強化' + (Math.trunc((sel - 1) / 10) * 6) + '回とパーツ' + Math.trunc((sel - 1) / 10) + 'つを選べます。飛ばしたウェーブのスコア・設計図は入りません'
                : '脅威レベルの達成は、ウェーブ1から出撃したときだけ記録されます'), 11, 400, K.mu, { textAlign: 'center' }));
}
/// 脅威レベル：選んだレベルまでのルールがすべて足される
function _sc_threatRow() {
    const mx = g.threatMax(), sel = Math.min(g.TL, mx);
    let kids;
    if (g.MT.tl == null) {
        kids = [_sc_T(tr('ウェーブ1から出撃してウェーブ' + THREAT_WAVE + 'をクリアすると解放されます'), 11, 400, K.mu), null, null, null];
    } else {
        const lv = [];
        for (let i = 0; i <= mx; i++) lv.push(key(ChipB({ title: 'Lv' + i, on: i === sel && !g.DAILY, dim: g.DAILY, action: () => g.setTL(i) }), i));
        let rules = null;
        if (sel > 0) {
            const a = [];
            for (let i = 1; i <= sel; i++) a.push('Lv' + i + ' ' + tr(THREAT[i]));
            rules = _sc_T(a.join('　/　'), 11, 400, K.mu, { textAlign: 'center' });
        }
        kids = [
            FlowRow({ spacing: 8, rowSpacing: 8 }, lv),
            _sc_T(tr('設計図・スコア ×' + f1(1 + 0.15 * sel, 2) + '　達成済み：Lv' + g.MT.tl), 12, 800, K.ln),
            rules,
            _sc_T(tr('ウェーブ1から出撃し、ウェーブ' + THREAT_WAVE + 'をクリアすると次のレベルが解放'), 10, 400, K.mu),
        ];
    }
    return VStack({ spacing: 6, style: { alignSelf: 'stretch' } }, ...kids);
}
function PrepScreen() {
    const best = g.MT.dly ? g.MT.dly[String(g.dk())] : null;
    const MUS = [['fast', '敵が速い', '×1.2'], ['swarm', '敵が多い', '×1.3'], ['glass', 'HP30%', '×1.8'], ['noheal', '回復なし', '×1.3']];
    const page = PageScreen({ title: '出撃準備', back: () => g.go('menu'), bottomPad: 92 },
        VStack({ align: 'leading', spacing: 8, style: { width: '100%', maxWidth: 780 } },
            _sc_sec('機体'),
            mstyle(FlowRow({ spacing: 10, rowSpacing: 10 }, BODIES.map((_, i) => _sc_bodyCard(i))), { alignSelf: 'stretch' }),
            _sc_sec('難易度'),
            HStack({ spacing: 10, style: { alignSelf: 'stretch' } }, [0, 1, 2].map(i => key(ChipB({ title: ['かんたん', 'ふつう', 'むずかしい'][i], on: i === g.DF, action: () => g.setDF(i) }), i))),
            _sc_sec('縛り（付けるほどスコア倍率UP）'),
            mstyle(FlowRow({ spacing: 10, rowSpacing: 10 }, MUS.map(m => key(ChipB({ title: m[1] + ' ' + m[2], on: g.MU[m[0]] === true, action: () => g.toggleMU(m[0]) }), m[0]))), { alignSelf: 'stretch' }),
            _sc_sec('開始ウェーブ'),
            _sc_startWaveRow(),
            _sc_sec('脅威レベル（上げるほど設計図・スコアが増える）'),
            _sc_threatRow(),
            _sc_sec('デイリーチャレンジ（毎日同じ配置・縛り固定）'),
            _sc_wide(ChipB({ title: '今日のチャレンジ ' + g.dk() + (best != null && best > 0 ? '　最高 ' + best : ''), on: g.DAILY, action: () => g.toggleDaily() }))));
    let go = GBtn({ title: '出撃', primary: true, width: 210, height: 46, action: () => g.sortie() });
    go = background(go, Fill(K.bg), { style: { left: -11, top: -11, right: -11, bottom: -11 } });
    go = mstyle(go, { position: 'absolute', right: 16 + g.SA.right, bottom: 10 + g.SA.bottom });
    return h('div', { style: _sc_abs() }, page, go);
}

// ===== ポーズ =====
function PauseScreen() {
    const B = (title, primary, hh, action) => GBtn({ title: title, primary: primary, width: 250, height: hh, font: 14, action: action });
    return h('div', { style: _sc_abs({ background: '#efeee6d9', display: 'flex', alignItems: 'center', justifyContent: 'center' }) },
        popIn(HStack({ spacing: 36, style: { width: '100%', boxSizing: 'border-box', paddingLeft: 22 + g.SA.left, paddingRight: 22 + g.SA.right } },
            VStack({ spacing: 10, style: { flex: '1 1 0', minWidth: 0 } },
                BlackH2({ text: 'ポーズ中', size: 23.4 }),
                StatGrid({ rows: g.pauseStats, cols: 2 })),
            VStack({ spacing: 7, style: { flexShrink: 0 } },
                B('再開', true, 37, () => g.pause()),
                B('最初からやり直す', false, 34, () => g.cfm('最初からやり直しますか？', () => g.start())),
                B('設定', false, 34, () => { g.setBack = 'pause'; g.go('set'); }),
                B('メニューへ', false, 34, () => g.cfm('中断してメニューに戻りますか？メニューの「続きから」で再開できます', () => { g.saveRun(); g.inRun = false; g.go('menu'); }))))));
}

// ===== レベルアップ =====
function LvlCardView(p) {
    const u = p.u;
    const vh = g.vh / 100;
    const ic = cl(10 * vh, 34, 68), h3 = cl(3.4 * vh, 13, 17), pf = cl(2.7 * vh, 10, 13);
    // 強化した回数の目盛り（設計図の研究と同じ手描きのにじみ）
    const w = Math.max(3, Math.min(16, 110 / u.m - 2));
    const bars = [];
    for (let k = 0; k < u.m; k++) {
        if (k === u.L) {
            // これを選ぶと付く目盛りは点滅させる
            const ph = ((Date.now() / 1000) % 0.9) / 0.9;
            bars.push(_sc_rect(w, 7, '#1b1b1b', { key: k, opacity: 0.13 + 0.87 * (0.5 + 0.5 * Math.cos(ph * TAU)) }));
        } else bars.push(_sc_rect(w, 7, k < u.L ? '#1b1b1b' : '#1b1b1b22', { key: k }));
    }
    let v = VStack({ spacing: 0, style: { width: Math.min(210, g.vw * 0.29), boxSizing: 'border-box', flexShrink: 0, paddingLeft: 10, paddingRight: 10, paddingTop: cl(4.6 * vh, 14, 28), paddingBottom: cl(2 * vh, 8, 16) } },
        _sc_box({ height: Math.max(60, ic * 1.5), flexShrink: 0 }, IconView({ k: u.ic, size: ic })),
        padding(lh(_sc_T(tr(u.n), h3, 700, u.rt === 1 ? K.cy : u.rt === 2 ? K.pk : K.ln, { textAlign: 'center' }), h3), { vertical: cl(0.8 * vh, 2, 8) }),
        lh(_sc_T(tr(u.d), pf, 400, K.mu, { textAlign: 'center' }), pf),
        u.sy != null ? padding(lh(_sc_T(tr('共鳴：' + u.sy), 11, 800, K.cy), 11), { top: 6 }) : null,
        padding(penInk(HStack({ spacing: 2 }, bars), 0.6), { top: cl(1 * vh, 4, 10) }));
    v = background(v, FrameBG({ k: 2 }));
    let badge = null;
    if (u.rt > 0) {
        badge = _sc_T(tr(['', '希少', '極'][u.rt]) + ' ×' + tr(u.mu), 11, 800, K.bg);
        badge = background(padding(badge, { horizontal: 6 }), u.rt === 2 ? K.pk : K.cy);
        badge = mstyle(badge, { marginTop: 16, marginRight: 8 });
    }
    return overlay(v, badge, 'topTrailing');
}
/// 押し始めの時刻を見て、ロック中に押し始めたタップは無効にする（b._pd>=LK）
/// h(LockTap, { action }, 中身)
function LockTap(p) {
    const ref = useRef(null), pd = useRef(null);
    const [pressed, setPressed] = useState(false);
    return h('div', {
        ref: ref,
        style: { display: 'flex', flexDirection: 'column', alignItems: 'stretch', flex: '1 1 auto', cursor: 'pointer', scale: pressed ? '0.97' : '1' },
        onPointerDown: e => {
            if (pd.current == null) pd.current = nowMs();
            setPressed(true);
            try { ref.current.setPointerCapture(e.pointerId); } catch (_) { }
        },
        onPointerUp: e => {
            setPressed(false);
            const el = ref.current, t = pd.current;
            pd.current = null;
            if (!el) return;
            const r = el.getBoundingClientRect();
            const inside = e.clientX >= r.left - 10 && e.clientX <= r.right + 10 && e.clientY >= r.top - 10 && e.clientY <= r.bottom + 10;
            if (inside && t != null && t >= g.LK) { g.uiTone(); p.action(); }
        },
        onPointerCancel: () => { setPressed(false); pd.current = null; },
    }, ...(p.children || []));
}
/// カードの上を流れる光（LinearGradient の startPoint/endPoint をカードの大きさに合わせる）
function _sc_shine(id, shine, on) {
    return h('svg', {
        width: '100%', height: '100%', viewBox: '0 0 1 1', preserveAspectRatio: 'none',
        style: { display: 'block', flex: '1 1 auto', alignSelf: 'stretch', opacity: on ? 1 : 0, pointerEvents: 'none' },
    },
        h('defs', null,
            h('linearGradient', { id: id, gradientUnits: 'objectBoundingBox', x1: shine, y1: 0.3, x2: shine + 1, y2: 0.7 },
                h('stop', { offset: 0.3, 'stop-color': '#3f5e52', 'stop-opacity': 0 }),
                h('stop', { offset: 0.5, 'stop-color': '#3f5e52', 'stop-opacity': 128 / 255 }),
                h('stop', { offset: 0.7, 'stop-color': '#3f5e52', 'stop-opacity': 0 }))),
        h('rect', { x: 0, y: 0, width: 1, height: 1, fill: 'url(#' + id + ')' }));
}
function LvlScreen(p) { return h(_sc_LvlScreen, p || {}); }
function _sc_LvlScreen() {
    const lock = useRef(null), rdy = useRef(null);
    const now = nowMs();
    // startLock()：出たとき・lvlId が変わったとき
    if (lock.current == null || lock.current.id !== g.lvlId) lock.current = { id: g.lvlId, t0: now, ms: g.lvlLockMs };
    // lvlReady が変わったら少し大きくして戻す
    if (rdy.current == null) rdy.current = { v: g.lvlReady, t: -1e9 };
    else if (rdy.current.v !== g.lvlReady) rdy.current = { v: g.lvlReady, t: now };
    const pe = (now - rdy.current.t) / 350;
    const pop = pe >= 1 ? 1 : 1 + 0.05 * (1 - _sc_easeOut(pe));
    const el = now - lock.current.t0, ms = lock.current.ms;
    const fill = ms > 0 ? cl(el / ms, 0, 1) : 1;
    const pulse = el >= ms ? _sc_pingpong(el - ms, 700, _sc_easeInOut) : 0;
    const shine = -1 + 2 * ((el / 900) % 1);
    const locked = g.lvlLocked;

    let bar = h('div', { style: { position: 'relative', width: 296, height: 8, background: '#d9d8cf', flexShrink: 0 } },
        h('div', { style: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 296 * fill, background: K.cy, opacity: 1 - 0.55 * pulse } }));
    bar = opacity(_sc_stroke(bar, K.ln, 2, -1), locked ? 1 : 0);

    const cards = g.cards.map((u, i) => {
        let c = LvlCardView({ u: u });
        c = overlay(c, _sc_shine('_sc_sh' + g.lvlId + '_' + i, shine, locked), 'center', { stretch: true });
        c = mstyle(c, { opacity: locked ? 0.4 : 1, scale: String(pop), flexGrow: 1 });
        const lt = upIn(h(LockTap, { action: () => g.pick(u) }, c), i * 0.06, 18, 0.32);
        return key(lt, i);   // 同じカードが2回入ることがある（足りない分の埋め合わせ）ので番号で区別する
    });

    let rr = GBtn({ title: g.rrText, width: 220, height: 30, font: 13, action: () => g.reroll() });
    rr = mstyle(opacity(rr, g.rrHidden ? 0 : (locked ? 0.4 : (g.rrDim ? 0.4 : 1))), { pointerEvents: (!g.rrHidden && !locked) ? 'auto' : 'none', marginTop: 4 });

    return h('div', { style: _sc_abs({ background: '#efeee6d9', display: 'flex', alignItems: 'center', justifyContent: 'center' }) },
        VStack({ key: 'l' + g.lvlId, spacing: 5.5 },
            BlackH2({ text: g.lvlTitle, size: 23.4 }),
            lh(_sc_T(tr('強化を1つ選択'), cl(g.vh * 0.026, 11, 15), 400, K.mu), 11),
            bar,
            HStack({ spacing: cl(g.vw * 0.016, 8, 16), align: 'stretch' }, cards),
            rr));
}

// ===== ゲームオーバー =====
function OverScreen(p) { return h(_sc_OverScreen, p || {}); }
function _sc_OverScreen() {
    const t0 = useRef(nowMs());
    const e = _sc_easeOut(cl((nowMs() - t0.current) / 500, 0, 1));   // dropped（0.5秒）
    const sc = 1.15 - 0.15 * e;

    let rank = _sc_T(g.rank, 23.4, 900, K.bg);
    rank = _sc_stroke(padding(rank, { horizontal: 12 }), K.bg, 4);
    let h2 = BlackH2({ text: '撃墜された…', size: 23.4, trailing: rank });
    // .offset(y:) の後の .scaleEffect は、ずらした量も拡大される
    h2 = mstyle(h2, { translate: '0px ' + (sc * -26 * (1 - e)) + 'px', scale: String(sc), opacity: e });

    let box = VStack({ align: 'leading', spacing: 4, style: { boxSizing: 'border-box', maxWidth: 400, paddingLeft: 16, paddingRight: 16, paddingTop: 8, paddingBottom: 8, background: K.pn } },
        StatGridInner({ rows: g.overStats }),
        _sc_T(tr(g.overBuild), 12, 400, K.ln));
    box = upIn(_sc_shadow(_sc_stroke(box, K.ln, 2, 1)), 0.1, 18, 0.4);

    let nb = HStack({ spacing: 6, style: { paddingLeft: 14, paddingRight: 14, paddingTop: 3, paddingBottom: 3, background: K.bg } },
        g.newBest ? Trophy({ size: 16 }) : null,
        _sc_T(tr(g.nbText), 11, 800, K.ln));
    nb = upIn(_sc_stroke(nb, K.ln, 2), 0.17, 18, 0.4);

    let tip = _sc_box({ alignItems: 'flex-start', alignSelf: 'center', boxSizing: 'border-box', width: '100%', maxWidth: 400, paddingLeft: 14, paddingRight: 14, paddingTop: 4, paddingBottom: 4, background: K.pn },
        _sc_T(tr(g.tip), 11, 400, K.ln));
    tip = overlay(tip, Fill(K.cy, { width: 6, alignSelf: 'stretch' }), 'leading');
    tip = upIn(tip, 0.24, 18, 0.4);

    const B = (title, primary, hh, d, action) => upIn(GBtn({ title: title, primary: primary, width: 250, height: hh, font: 14, action: action }), d, 18, 0.4);
    return h('div', { style: _sc_abs({ background: '#efeee6f2', display: 'flex', alignItems: 'center', justifyContent: 'center' }) },
        HStack({ spacing: 36, style: { width: '100%', boxSizing: 'border-box', paddingLeft: 22 + g.SA.left, paddingRight: 22 + g.SA.right } },
            VStack({ spacing: 8, style: { flex: '1 1 0', minWidth: 0 } }, h2, box, nb, tip),
            VStack({ spacing: 7, style: { flexShrink: 0 } },
                B('もう一度挑戦', true, 37, 0.31, () => g.start()),
                B('設計図を見る', false, 34, 0.38, () => g.go('lab')),
                B(g.copyLabel, false, 34, 0.45, () => g.copyResult()),
                B('メニューへ', false, 34, 0.45, () => g.go('menu')))));
}
function StatGridInner(p) {
    const rows = p.rows || [];
    const pairs = [];
    for (let i = 0; i < rows.length; i += 2) pairs.push(rows.slice(i, Math.min(i + 2, rows.length)));
    return VStack({ align: 'leading', spacing: 4 }, pairs.map((pr, i) =>
        HStack({ key: i, spacing: 18 }, [0, 1].map(j => j < pr.length
            ? HStack({ key: j, spacing: 10, style: { width: 168, flexShrink: 0 } },
                mstyle(lh(_sc_T(tr(pr[j][0]), 12, 400, K.mu), 12), { flexShrink: 0 }),
                h(_sc_Fit, { s: tr(pr[j][1]), st: Object.assign(jf(12, 800), { color: K.ln }), min: 0.6, grow: true, align: 'flex-end' }))
            : h('div', { key: j, style: { width: 168, height: 1, flexShrink: 0 } })))));
}
function Trophy(p) {
    const s = (p && p.size) || 16, k = s / 16;
    const R = [[3, 1, 10, 6, '#b34a40'], [0, 2, 3, 3, '#b34a40'], [13, 2, 3, 3, '#b34a40'], [7, 7, 2, 4, '#1b1b1b'], [4, 11, 8, 3, '#1b1b1b']];
    return h('svg', { width: s, height: s, viewBox: '0 0 ' + s + ' ' + s, style: { display: 'block', flexShrink: 0 } },
        R.map((r, i) => h('rect', { key: i, x: r[0] * k, y: r[1] * k, width: r[2] * k, height: r[3] * k, fill: r[4] })));
}

// ===== 確認 =====
function CfmScreen() {
    let msg = _sc_box({ boxSizing: 'border-box', maxWidth: Math.min(520, g.vw * 0.9), paddingLeft: 24, paddingRight: 24, paddingTop: 14, paddingBottom: 14, background: K.pn },
        lh(_sc_T(tr(g.cfmText), 13, 700, K.ln, { textAlign: 'center' }), 13));
    msg = _sc_stroke(msg, K.ln, 2, 1);
    return h('div', { style: _sc_abs({ background: K.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }) },
        popIn(VStack({ spacing: 8 },
            BlackH2({ text: '確認', size: 26 }),
            msg,
            GBtn({ title: 'いいえ', primary: true, width: 258, height: 47, action: () => g.cfmNo() }),
            GBtn({ title: 'はい', width: 216, height: 37, action: () => g.cfmYes() }))));
}

// ===== プロローグ =====
function ProScreen(p) { return h(_sc_ProScreen, p || {}); }
function _sc_ProScreen() {
    const t0 = useRef(nowMs());
    const fs = cl(g.vw * 0.034, 20, 34);
    const bl = _sc_pingpong(nowMs() - t0.current, 600, _sc_easeInOut);   // 0.6秒で 1→0.25 を往復
    // lineSpacing(fs*0.5)：行の高さ fs*1.5、最初と最後の行の外側の分は詰める
    const txt = mstyle(_sc_T(tr(g.proText), fs, 800, K.ln, { lineHeight: (fs * 1.5) + 'px', textAlign: 'left' }), { alignSelf: 'stretch', marginTop: -fs * 0.25, marginBottom: -fs * 0.25 });
    const tri = h('svg', { width: 12, height: 14, viewBox: '0 0 12 14', style: { display: 'block', flexShrink: 0, opacity: 1 - 0.75 * bl } },
        h('path', { d: 'M0 0L12 7L0 14Z', fill: K.ln }));
    const inner = VStack({ align: 'trailing', spacing: 6, style: { minHeight: fs * 3.4, justifyContent: 'flex-start' } }, txt, tri);
    let box = h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'stretch', boxSizing: 'border-box', maxWidth: g.vw * 0.8, paddingLeft: 28, paddingRight: 28, paddingTop: 20, paddingBottom: 20, background: K.pn } }, inner);
    box = _sc_shadow(_sc_stroke(box, K.ln, 2, 1));
    return h('div', {
        style: _sc_abs({ background: '#efeee6f2', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }),
        onClick: () => { g.uiTone(); g.pronext(); },
    },
        VStack({ spacing: 8 }, box, _sc_T(tr('タップで次へ'), 13, 400, K.mu)));
}
