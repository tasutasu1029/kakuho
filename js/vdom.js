'use strict';
// ===== 小さな画面組み立て（SwiftUI の View を写すための自作の仮想DOM）=====
// h(型, 属性, ...子) で組み立て、render(vnode, 置き場) で実際の DOM に反映する。
// 毎フレーム作り直しても、変わった所だけを DOM に反映する（SwiftUI と同じ考え方）。
// ・型：'div' などのタグ名、または関数（部品）。部品は props を受け取り vnode か null を返す。
// ・null / false の子は「空き」として場所を取る（SwiftUI の if と同じく、兄弟の位置がずれない）。
// ・配列の子（ForEach）は展開される。中身には key を付け、配列は専用の入れ物に入れること。
// ・部品の中では useState / useRef / useEffect / useMemo が使える。
// ・style はオブジェクト。数値は px を付ける（opacity など単位のないものを除く）。
// ・onClick などの on〜 はイベント（小文字にして addEventListener）。

const VD_SVGNS = 'http://www.w3.org/2000/svg';
const VD_EMPTY = '#empty', VD_TEXT = '#text';

function h(type, props, ...kids) {
    props = props || {};
    const children = [];
    vdFlat(kids, children);
    return { type, props, key: props.key != null ? props.key : null, children, dom: null, inst: null, child: null };
}
function vdFlat(a, out) {
    for (const c of a) {
        if (c == null || c === false || c === true) out.push({ type: VD_EMPTY, props: {}, key: null, children: [] });
        else if (Array.isArray(c)) vdFlat(c, out);
        else if (typeof c === 'object') out.push(c);
        else out.push({ type: VD_TEXT, props: {}, key: null, children: [], text: String(c) });
    }
}

// ===== 部品の状態（hooks）=====
let vdCur = null, vdHook = 0;
const vdEffects = [];
let vdDirty = true;
function vdMark() { vdDirty = true; }
function useState(init) {
    const inst = vdCur, k = vdHook++;
    if (inst.hooks.length <= k) inst.hooks.push({ v: typeof init === 'function' ? init() : init });
    const hk = inst.hooks[k];
    if (!hk.set) hk.set = nv => { const v = typeof nv === 'function' ? nv(hk.v) : nv; if (v !== hk.v) { hk.v = v; vdMark(); } };
    return [hk.v, hk.set];
}
function useRef(init) {
    const inst = vdCur, k = vdHook++;
    if (inst.hooks.length <= k) inst.hooks.push({ current: init });
    return inst.hooks[k];
}
function vdDepsChanged(a, b) { return !a || !b || a.length !== b.length || a.some((d, i) => d !== b[i]); }
function useEffect(fn, deps) {
    const inst = vdCur, k = vdHook++;
    if (inst.hooks.length <= k) inst.hooks.push({ deps: undefined, cleanup: null, eff: true });
    const hk = inst.hooks[k];
    if (vdDepsChanged(hk.deps, deps)) {
        hk.deps = deps;
        vdEffects.push(() => {
            if (hk.cleanup) { try { hk.cleanup(); } catch (e) { console.error(e); } }
            const c = fn();
            hk.cleanup = typeof c === 'function' ? c : null;
        });
    }
}
function useMemo(fn, deps) {
    const inst = vdCur, k = vdHook++;
    if (inst.hooks.length <= k) inst.hooks.push({ deps: undefined, v: undefined });
    const hk = inst.hooks[k];
    if (vdDepsChanged(hk.deps, deps)) { hk.deps = deps; hk.v = fn(); }
    return hk.v;
}

function vdRenderComp(v, inst) {
    const prev = vdCur, prevH = vdHook;
    vdCur = inst; vdHook = 0;
    let r;
    try { r = v.type(Object.assign({}, v.props, { children: v.children })); }
    finally { vdCur = prev; vdHook = prevH; }
    if (r == null || r === false || r === true) r = { type: VD_EMPTY, props: {}, key: null, children: [] };
    else if (typeof r !== 'object') r = { type: VD_TEXT, props: {}, key: null, children: [], text: String(r) };
    else if (Array.isArray(r)) throw new Error('部品は1つの vnode を返すこと（配列は入れ物で包む）');
    return r;
}

// ===== DOM の作成と更新 =====
function vdCreate(v, svg) {
    if (v.type === VD_TEXT) return (v.dom = document.createTextNode(v.text));
    if (v.type === VD_EMPTY) return (v.dom = document.createComment(''));
    if (typeof v.type === 'function') {
        const inst = { hooks: [] };
        v.inst = inst;
        v.child = vdRenderComp(v, inst);
        return (v.dom = vdCreate(v.child, svg));
    }
    svg = svg || v.type === 'svg';
    const el = svg ? document.createElementNS(VD_SVGNS, v.type) : document.createElement(v.type);
    v.dom = el;
    vdSetProps(el, {}, v.props, svg);
    const csvg = svg && v.type !== 'foreignObject';
    for (const c of v.children) el.appendChild(vdCreate(c, csvg));
    if (v.props.ref) vdSetRef(v.props.ref, el);
    return el;
}
function vdPatch(parent, o, n, svg) {
    if (o === n) return o.dom;
    if (o.type !== n.type) {
        const d = vdCreate(n, svg);
        parent.replaceChild(d, o.dom);
        vdUnmount(o);
        return d;
    }
    if (n.type === VD_TEXT) { n.dom = o.dom; if (o.text !== n.text) o.dom.nodeValue = n.text; return n.dom; }
    if (n.type === VD_EMPTY) { n.dom = o.dom; return n.dom; }
    if (typeof n.type === 'function') {
        const inst = o.inst;
        n.inst = inst;
        n.child = vdRenderComp(n, inst);
        return (n.dom = vdPatch(parent, o.child, n.child, svg));
    }
    svg = svg || n.type === 'svg';
    const el = o.dom;
    n.dom = el;
    vdSetProps(el, o.props, n.props, svg);
    vdPatchKids(el, o.children, n.children, svg && n.type !== 'foreignObject');
    if (n.props.ref && n.props.ref !== o.props.ref) vdSetRef(n.props.ref, el);
    return el;
}
function vdKey(c, i) { return c.key != null ? 'k:' + c.key : 'i:' + i; }
function vdPatchKids(el, oc, nc, svg) {
    if (oc.length === 0 && nc.length === 0) return;
    const old = new Map();
    for (let i = 0; i < oc.length; i++) old.set(vdKey(oc[i], i), oc[i]);
    const match = new Array(nc.length);
    for (let i = 0; i < nc.length; i++) {
        const k = vdKey(nc[i], i), o = old.get(k);
        if (o) { match[i] = o; old.delete(k); }
    }
    for (const o of old.values()) { if (o.dom && o.dom.parentNode === el) el.removeChild(o.dom); vdUnmount(o); }
    for (let i = 0; i < nc.length; i++) {
        const d = match[i] ? vdPatch(el, match[i], nc[i], svg) : vdCreate(nc[i], svg);
        const at = el.childNodes[i];
        if (at !== d) el.insertBefore(d, at || null);
    }
}
function vdUnmount(v) {
    if (!v) return;
    if (typeof v.type === 'function') {
        if (v.inst) for (const hk of v.inst.hooks) if (hk.eff && hk.cleanup) { try { hk.cleanup(); } catch (e) { console.error(e); } }
        vdUnmount(v.child);
        return;
    }
    if (v.props && v.props.ref) vdSetRef(v.props.ref, null);
    for (const c of v.children) vdUnmount(c);
}
function vdSetRef(r, el) { if (typeof r === 'function') r(el); else if (r) r.current = el; }

const VD_NOPX = new Set(['opacity', 'zIndex', 'flex', 'flexGrow', 'flexShrink', 'fontWeight', 'lineHeight', 'order', 'zoom', 'scale']);
function vdStyle(st, s, v) {
    if (typeof v === 'number' && !VD_NOPX.has(s)) v = v + 'px';
    if (s.startsWith('--')) st.setProperty(s, v == null ? '' : v);
    else st[s] = v == null ? '' : v;
}
function vdSetProps(el, op, np, svg) {
    for (const k in op) if (!(k in np)) vdSetProp(el, k, op[k], undefined, svg);
    for (const k in np) if (op[k] !== np[k] || k === 'style') vdSetProp(el, k, op[k], np[k], svg);
}
function vdSetProp(el, k, ov, nv, svg) {
    if (k === 'key' || k === 'ref' || k === 'children') return;
    if (k === 'style') {
        if (typeof nv === 'string') { if (ov !== nv) el.style.cssText = nv; return; }
        const os = (ov && typeof ov === 'object') ? ov : {}, ns = nv || {};
        if (typeof ov === 'string') el.style.cssText = '';
        for (const s in os) if (!(s in ns)) vdStyle(el.style, s, '');
        for (const s in ns) if (os[s] !== ns[s]) vdStyle(el.style, s, ns[s]);
        return;
    }
    if (k[0] === 'o' && k[1] === 'n') {
        const ev = k.slice(2).toLowerCase();
        const hs = el._vdh || (el._vdh = {});
        if (!(ev in hs)) el.addEventListener(ev, e => { const f = hs[ev]; if (f) f(e); }, ev.startsWith('touch') || ev === 'wheel' ? { passive: false } : undefined);
        hs[ev] = nv || null;
        return;
    }
    if (k === 'className') k = 'class';
    if (k === 'html') { if (ov !== nv) el.innerHTML = nv == null ? '' : nv; return; }
    if (!svg && (k === 'value' || k === 'checked' || k === 'selected')) { el[k] = nv; return; }
    if (nv == null || nv === false) el.removeAttribute(k);
    else el.setAttribute(k, nv === true ? '' : nv);
}

/// 置き場に vnode を反映する（前回との差分だけ DOM を変える）
function render(v, container) {
    const o = container._vd;
    if (!o) { container.textContent = ''; container.appendChild(vdCreate(v, false)); }
    else vdPatch(container, o, v, false);
    container._vd = v;
    vdDirty = false;
    while (vdEffects.length) { const f = vdEffects.shift(); try { f(); } catch (e) { console.error(e); } }
}
