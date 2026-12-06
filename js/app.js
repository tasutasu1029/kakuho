'use strict';
// App.swift の写し（RootView：画面の重ね方・起動・裏に回ったときの処理・全画面の指の本数）

const _ap_FULL = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 };

/// 画面の名前 → 画面（screens.js）
function _ap_screenView(s) {
    switch (s) {
        case 'title': return h(TitleScreen, {});
        case 'menu': return h(MenuScreen, {});
        case 'diff': return h(PrepScreen, {});
        case 'help': return h(HelpScreen, {});
        case 'cred': return h(CredScreen, {});
        case 'set': return h(SetScreen, {});
        case 'lab': return h(LabScreen, {});
        case 'tune': return typeof TuneScreen === 'function' ? h(TuneScreen, {}) : null;   // 角砲ラボ専用（ウェブ版には無い）
        case 'ach': return h(AchScreen, {});
        case 'pause': return h(PauseScreen, {});
        case 'lvl': return h(LvlScreen, {});
        case 'over': return h(OverScreen, {});
        case 'cfm': return h(CfmScreen, {});
        case 'pro': return h(ProScreen, {});
        default: return null;   // Color.clear.allowsHitTesting(false)
    }
}

/// 元の .scr.on[data-dir]：新しい画面だけが 40px スライド＋フェードで入る（0.3 秒 timingCurve(0.2, 0.7, 0.2, 1)）。
/// 古い画面はタップを受け付けなくなり、同じ 0.3 秒で薄くなって消える（Swift の removal: HitGate(false) + .opacity）。
/// 消えていく画面は作り直さない（最後に描いた vnode をそのまま渡すと vdom は何もしない）
function _ap_Screens() {
    const ref = useRef(null);
    const now = nowMs();
    if (!ref.current) ref.current = { name: g.screen, seq: 0, dir: 0, anim: false, vnode: null, old: [] };
    const S = ref.current;
    if (S.name !== g.screen) {
        S.old.push({ name: S.name, seq: S.seq, vnode: S.vnode, t: now });
        S.seq += 1; S.name = g.screen; S.dir = g.dir; S.anim = true;
    }
    S.old = S.old.filter(o => now - o.t < 300);
    const sv = _ap_screenView(g.screen);
    S.vnode = sv;
    const kids = S.old.map(o => h('div', {
        key: 'scr' + o.seq,
        style: Object.assign({ isolation: 'isolate', pointerEvents: 'none', animation: 'kfScrOut .3s cubic-bezier(.2,.7,.2,1) forwards' }, _ap_FULL),
    }, o.vnode));
    const x = S.dir === 1 ? 40 : S.dir === -1 ? -40 : 0;
    kids.push(h('div', {
        key: 'scr' + S.seq,
        style: Object.assign({
            isolation: 'isolate', pointerEvents: sv ? 'auto' : 'none',
            animation: S.anim ? 'kfScrIn .3s cubic-bezier(.2,.7,.2,1) backwards' : 'none', '--sx': x + 'px',
        }, _ap_FULL),
    }, sv));
    return h('div', { style: Object.assign({ pointerEvents: 'none' }, _ap_FULL) }, ...kids);
}

/// 縦向きのときの案内（アプリは横画面専用。元の #rot）
function _ap_Rotate() {
    return h('div', { class: 'rot' },
        h('svg', { viewBox: '0 0 60 100', width: 60, height: 100 },
            h('rect', { x: 4, y: 4, width: 52, height: 92, fill: '#efeee6', stroke: '#1b1b1b', 'stroke-width': 5 }),
            h('rect', { x: 22, y: 84, width: 16, height: 4, fill: '#1b1b1b' })),
        Txt(tr('画面を横向きにしてください'), Object.assign(jf(20, 800), { color: K.ln, textAlign: 'center' }), { plain: true }),
        Txt(tr('このゲームは横画面専用です'), Object.assign(jf(13), { color: K.mu, textAlign: 'center' }), { plain: true }));
}

function RootView() {
    // PlayViewRep（ゲームのキャンバス）は #game に play.js が置く。ここはその上に重なる
    return h('div', { class: 'root', style: Object.assign({ pointerEvents: 'none' }, _ap_FULL) },
        g.screen === '' ? HUDView({ hud: g.hud }) : null,
        CountdownView({ hud: g.hud }),
        ToastView(),
        ChapView(),
        h(_ap_Screens, {}),
        FPSView({ hud: g.hud }),
        g.PEN === 1 ? PaperOverlay() : null,
        WipeView(),
        h(_ap_Rotate, {}));
}

const _ap_ui = document.getElementById('ui');
/// 毎フレーム play.js から呼ばれる。変わった所だけを DOM に反映する
function renderUI() {
    render(h(RootView, {}), _ap_ui);
}

// ===== 全画面の指の本数を追跡（元の PD / PU：レベルアップ時の誤タップ防止）=====
// TouchWindow.sendEvent と同じく、どの部品よりも先に（window の capture で）数える
const _ap_pts = new Set();
function _ap_sync() {
    const down = _ap_pts.size;
    if (down === 0 && g.pdCount > 0) g.PU = nowMs();
    g.pdCount = down;
}
window.addEventListener('pointerdown', e => { _ap_pts.add(e.pointerId); _ap_sync(); }, true);
window.addEventListener('pointerup', e => { _ap_pts.delete(e.pointerId); _ap_sync(); }, true);
window.addEventListener('pointercancel', e => { _ap_pts.delete(e.pointerId); _ap_sync(); }, true);

// ===== 裏に回ったとき（SceneDelegate）=====
/// sceneWillResignActive
function _ap_resign() {
    if (g.S === 'play') { g.fillP(); g.go('pause'); }
}
/// sceneDidEnterBackground
function _ap_background() { g.saveRun(); }
/// sceneDidBecomeActive
function _ap_active() { try { Synth.shared.restart(); } catch (e) { console.error(e); } }
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { _ap_resign(); _ap_background(); }
    else _ap_active();
});
window.addEventListener('pagehide', () => { _ap_resign(); _ap_background(); });
window.addEventListener('blur', () => { _ap_pts.clear(); _ap_sync(); _ap_resign(); });
window.addEventListener('focus', _ap_active);

// iOS Safari で :active（押している間の縮小）を効かせる・拡大やメニューを出さない
document.addEventListener('touchstart', () => { }, { passive: true });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());

// ===== 起動（AppDelegate / SceneDelegate）=====
Synth.shared.start();
const pv = new PlayView(document.getElementById('game'));
pv.start();
renderUI();
