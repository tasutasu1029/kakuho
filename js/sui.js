'use strict';
// ===== SwiftUI の書き方を写すための道具（vdom.js の上に乗る）=====
// VStack / HStack / ZStack / Spacer / Txt / Fill と、.frame や .background などの「修飾」を関数で用意する。
// 修飾は vnode を受け取って新しい vnode を返す：例 upIn(GBtn({...}), 0.05)
// 部品（関数）の vnode に修飾を付けると、部品を div で包んでからスタイルを付ける。

const SUI_ALIGN = { leading: 'flex-start', top: 'flex-start', center: 'center', trailing: 'flex-end', bottom: 'flex-end', stretch: 'stretch', baseline: 'baseline' };

/// 縦に並べる（SwiftUI の既定：子は横方向に中央寄せ、間隔 8）
function VStack(o, ...kids) {
    o = o || {};
    return h('div', {
        key: o.key, class: o.cls, ref: o.ref,
        style: Object.assign({ display: 'flex', flexDirection: 'column', alignItems: SUI_ALIGN[o.align || 'center'], justifyContent: 'center', gap: o.spacing != null ? o.spacing : 8 }, o.style || {})
    }, ...kids);
}
/// 横に並べる（子は縦方向に中央寄せ、間隔 8）
function HStack(o, ...kids) {
    o = o || {};
    return h('div', {
        key: o.key, class: o.cls, ref: o.ref,
        style: Object.assign({ display: 'flex', flexDirection: 'row', alignItems: SUI_ALIGN[o.align || 'center'], justifyContent: 'center', gap: o.spacing != null ? o.spacing : 8 }, o.style || {})
    }, ...kids);
}
/// 重ねる（すべての子を同じ場所に置く。既定は中央）
function ZStack(o, ...kids) {
    o = o || {};
    const al = o.align || 'center';
    const [ax, ay] = ({
        center: ['center', 'center'], leading: ['start', 'center'], trailing: ['end', 'center'], top: ['center', 'start'], bottom: ['center', 'end'],
        topLeading: ['start', 'start'], topTrailing: ['end', 'start'], bottomLeading: ['start', 'end'], bottomTrailing: ['end', 'end'],
    })[al];
    return h('div', {
        key: o.key, class: o.cls, ref: o.ref,
        style: Object.assign({ display: 'grid', gridTemplateColumns: 'minmax(0,auto)', gridTemplateRows: 'minmax(0,auto)', justifyItems: ax, alignItems: ay, justifyContent: 'center', alignContent: 'center' }, o.style || {})
    }, ...kids.map(k => k && typeof k === 'object' ? mstyle(k, { gridArea: '1 / 1' }) : k));
}
/// 余った場所を埋める
function Spacer(minLength = 0) { return h('div', { style: { flex: '1 1 0', minWidth: minLength, minHeight: minLength } }); }
/// 色の板（SwiftUI の Color をビューとして置く）。大きさを付けなければ親いっぱい
function Fill(color, st) { return h('div', { style: Object.assign({ background: color, alignSelf: 'stretch', flex: st && (st.width != null || st.height != null) ? 'none' : '1 1 auto' }, st || {}) }); }

/// 文字（SwiftUI の Text）。手描き風のときは ui.js の HandText で 1 文字ずつ書く
function Txt(s, st, o) {
    s = s == null ? '' : String(s);
    o = o || {};
    const style = Object.assign({ whiteSpace: 'pre-wrap' }, st || {});
    if (typeof PENON !== 'undefined' && PENON && typeof HandText === 'function' && !o.plain) return HandText(s, style, o);
    return h('span', { key: o.key, class: 'tx', style }, s);
}

// ===== 修飾 =====
function suiIsEl(v) { return v && typeof v.type === 'string' && v.type[0] !== '#'; }
/// 部品なら div で包む（スタイルを付けられるようにする）
function asEl(v) {
    if (suiIsEl(v)) return v;
    return h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'stretch' } }, v);
}
/// スタイルを足す（元の vnode は書き換えない）
function mstyle(v, st) {
    if (!v || typeof v !== 'object') return v;
    v = asEl(v);
    return Object.assign({}, v, { props: Object.assign({}, v.props, { style: Object.assign({}, v.props.style || {}, st) }) });
}
/// 属性を足す（onClick など）
function mprops(v, p) {
    v = asEl(v);
    return Object.assign({}, v, { props: Object.assign({}, v.props, p), key: p.key != null ? p.key : v.key });
}
function key(v, k) { return Object.assign({}, v, { key: k, props: Object.assign({}, v.props, { key: k }) }); }
/// .frame(width:height:)：数値なら固定、'inf' なら親いっぱい
function frame(v, o) {
    const st = {};
    if (o.width != null) { if (o.width === 'inf') { st.alignSelf = 'stretch'; st.flex = '1 1 auto'; } else { st.width = o.width; st.flexShrink = 0; } }
    if (o.height != null) { if (o.height === 'inf') { st.alignSelf = 'stretch'; st.flex = '1 1 auto'; } else { st.height = o.height; st.flexShrink = 0; } }
    if (o.maxWidth != null) { if (o.maxWidth === 'inf') { st.alignSelf = 'stretch'; } else st.maxWidth = o.maxWidth; }
    if (o.maxHeight != null) { if (o.maxHeight === 'inf') { st.alignSelf = 'stretch'; st.flexGrow = 1; } else st.maxHeight = o.maxHeight; }
    if (o.minWidth != null) st.minWidth = o.minWidth;
    if (o.minHeight != null) st.minHeight = o.minHeight;
    if (o.align) {   // 中身の寄せ方
        st.display = 'flex'; st.flexDirection = 'column';
        st.alignItems = SUI_ALIGN[o.align.includes('eading') ? 'leading' : o.align.includes('railing') ? 'trailing' : 'center'];
        st.justifyContent = SUI_ALIGN[o.align.startsWith('top') ? 'top' : o.align.startsWith('bottom') ? 'bottom' : 'center'];
    }
    return mstyle(v, st);
}
/// .padding：数値（全方向）か {top, bottom, leading, trailing, horizontal, vertical}
function padding(v, p) {
    if (typeof p === 'number') return mstyle(v, { padding: p });
    const st = {};
    const t = p.top != null ? p.top : p.vertical, b = p.bottom != null ? p.bottom : p.vertical;
    const l = p.leading != null ? p.leading : p.horizontal, r = p.trailing != null ? p.trailing : p.horizontal;
    const base = asEl(v).props.style || {};
    const add = (k, x) => { if (x != null) st[k] = (parseFloat(base[k]) || 0) + x; };
    add('paddingTop', t); add('paddingBottom', b); add('paddingLeft', l); add('paddingRight', r);
    return mstyle(v, st);
}
/// .background(レイヤー)：後ろに重ねる（親の大きさいっぱい）。色の文字列ならそのまま背景色
function background(v, layer, o) {
    if (typeof layer === 'string') return mstyle(v, { backgroundColor: layer });
    v = asEl(v);
    o = o || {};
    const st = v.props.style || {};
    const pos = st.position && st.position !== 'static' ? st.position : 'relative';
    const lay = h('div', { style: Object.assign({ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: -1, pointerEvents: 'none', display: 'flex' }, o.style || {}) }, mstyle(layer, { flex: '1 1 auto', alignSelf: 'stretch' }));
    // （ui.js 担当が追加）要素自身の背景色は z-index:-1 の層より後ろに描かれてしまうので、
    // 先に付いていた背景色も層に移す（SwiftUI では先に付けた .background ほど手前）
    const ns = Object.assign({}, st, { position: pos, isolation: 'isolate' });
    const kids = [lay];
    if (st.background != null || st.backgroundColor != null) {
        kids.push(h('div', { style: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: -1, pointerEvents: 'none', background: st.background != null ? st.background : st.backgroundColor } }));
        delete ns.background; delete ns.backgroundColor;
    }
    return Object.assign({}, v, {
        props: Object.assign({}, v.props, { style: ns }),
        children: [...kids, ...v.children],
    });
}
/// .overlay(レイヤー, 寄せ方)：前に重ねる
function overlay(v, layer, align, o) {
    v = asEl(v);
    o = o || {};
    align = align || 'center';
    const st = v.props.style || {};
    const pos = st.position && st.position !== 'static' ? st.position : 'relative';
    const ls = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, display: 'flex', pointerEvents: o.hit ? 'auto' : 'none' };
    ls.alignItems = align.startsWith('top') ? 'flex-start' : align.startsWith('bottom') ? 'flex-end' : 'center';
    ls.justifyContent = /eading/.test(align) ? 'flex-start' : /railing/.test(align) ? 'flex-end' : 'center';
    const lay = h('div', { style: Object.assign(ls, o.style || {}) }, o.fill === false ? layer : (align === 'center' && o.fill !== false && o.stretch ? mstyle(layer, { flex: '1 1 auto', alignSelf: 'stretch' }) : layer));
    return Object.assign({}, v, {
        props: Object.assign({}, v.props, { style: Object.assign({}, st, { position: pos }) }),
        children: [...v.children, lay],
    });
}
function opacity(v, o) { return mstyle(v, { opacity: o }); }
/// .offset(x:y:)（場所はそのままで見た目だけずらす）
function offset(v, x, y) { return mstyle(v, { translate: (x || 0) + 'px ' + (y || 0) + 'px' }); }
function scaleEffect(v, s) { return mstyle(v, { scale: String(s) }); }
function rotationEffect(v, deg) { return mstyle(v, { rotate: deg + 'deg' }); }
/// .allowsHitTesting(false)
function noHit(v) { return mstyle(v, { pointerEvents: 'none' }); }
function zIndex(v, z) { return mstyle(v, { zIndex: z, position: 'relative' }); }
/// タップ（SwiftUI の Button / onTapGesture）
function onTap(v, f) { return mprops(mstyle(v, { cursor: 'pointer' }), { onClick: f }); }
