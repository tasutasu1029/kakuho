'use strict';
// Util.swift の写し

// ===== 数学ヘルパー（元の R / cl / WS / TAU と同じ）=====
const WS = 2400;
const TAU = Math.PI * 2;
function rnd() { return Math.random(); }
function R(a, b) { return a + rnd() * (b - a); }
function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
/// Swift の fmod と同じ（符号は割られる数に合わせる＝JS の % と同じ）
function fmod(a, b) { return a % b; }
/// JS の ((a+PI*3)%TAU)-PI と同じ
function wrapPI(a) { return fmod(a + Math.PI * 3, TAU) - Math.PI; }
function nowMs() { return performance.now(); }
function after(ms, f) { return setTimeout(f, ms); }
function fmt(t) { return Math.trunc(t / 60) + ':' + String(Math.trunc(fmod(t, 60))).padStart(2, '0'); }
/// Swift の Int(x)（0 に向かって切り捨て）
function I(x) { return Math.trunc(x); }
/// Swift の x.rounded()（0.5 は 0 から遠い方へ）
function rounded(x) { return Math.sign(x) * Math.round(Math.abs(x)); }
/// Swift の String(format: "%.Nf", x)
function f1(x, n = 1) { return Number(x).toFixed(n); }

// ===== 色（CSS の色文字列をそのまま使う）=====
function cg(hex) { return hex; }
function cgRGBA(r, g, b, a) { return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }
/// "#rgb" "#rgba" "#rrggbb" "#rrggbbaa" → [r, g, b, a(0〜1)]
function hexRGBA(hex) {
    let s = hex[0] === '#' ? hex.slice(1) : hex;
    if (s.length === 3 || s.length === 4) s = s.split('').map(c => c + c).join('');
    const v = parseInt(s, 16);
    if (s.length === 8) return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, (v & 255) / 255];
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255, 1];
}
/// 色に不透明度を掛けた CSS 色（SwiftUI の .opacity(x)）
function withA(hex, a) { const c = hexRGBA(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (c[3] * a) + ')'; }

const K = {
    bg: '#efeee6',
    pn: '#f7f6ef',
    ln: '#1b1b1b',
    mu: '#55554f',
    cy: '#3f5e52',
    pk: '#b34a40',
    g6: '#6b6b6b',
    g2: '#2d2d2d',
    d9: '#d9d8cf',
};

// ===== フォント（元は Hiragino Kaku Gothic ProN）=====
// 手描き風のときは丸ゴシック 1 種類（アプリの HiraMaruProN-W4 と同じく、太さは変えない）
const JF_MARU = '"Hiragino Maru Gothic ProN","Hiragino Maru Gothic Pro","Zen Maru Gothic","Kosugi Maru","M PLUS Rounded 1c","Arial Rounded MT Bold",sans-serif';
const JF_KAKU = '"Hiragino Kaku Gothic ProN","Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif';
function jfFamily() { return PENON ? JF_MARU : JF_KAKU; }
function jfWeight(w) { return PENON ? 400 : (w >= 600 ? 600 : 300); }
/// SwiftUI の Font.custom(jfName(w), fixedSize: size) → style オブジェクト
function jf(size, w = 400) { return { fontFamily: jfFamily(), fontSize: size + 'px', fontWeight: jfWeight(w) }; }
/// UIFont → キャンバスの font 文字列
function juf(size, w = 400) { return jfWeight(w) + ' ' + size + 'px ' + jfFamily(); }

// ===== 保存（localStorage と同じキー）=====
const Store = {
    str(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    num(k) { const s = Store.str(k); if (s == null) return null; const v = Number(s); return s.trim() === '' || isNaN(v) ? null : v; },
    set(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { } },
    remove(k) { try { localStorage.removeItem(k); } catch (e) { } },
};

/// 種から決まる乱数（SplitMix64）
class SRng {
    constructor(seed) { this.s = BigInt.asUintN(64, BigInt(seed)); }
    next() {
        const M = 0xFFFFFFFFFFFFFFFFn;
        this.s = (this.s + 0x9E3779B97F4A7C15n) & M;
        let z = this.s;
        z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M;
        z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M;
        z ^= z >> 31n;
        return Number(z >> 11n) / 9007199254740992;
    }
}
