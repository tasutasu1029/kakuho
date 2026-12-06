'use strict';
// Lang.swift の写し
// 元の EN / ENR / trs をそのまま移植（DOMの文字ノード翻訳の代わりに、表示する文字列すべてに tr() を通す）
// ※ EN_PAIRS は langdata.js（このファイルの後に読む）にあるので、EN は最初に使われたときに作る（Swift の static let と同じく遅延）

/// NSRegularExpression の結果と同じく、参加しなかったグループは ""、最低 8 個にそろえる
function _lg_groups(m) {
    const g = [];
    for (let i = 0; i < m.length; i++) g.push(m[i] == null ? '' : m[i]);
    while (g.length < 8) g.push('');
    return g;
}
/// Swift の split(separator:)（空の部分は捨てる）
function _lg_split(s, sep) { return s.split(sep).filter(x => x.length > 0); }

let _lg_EN = null;
const Lang = {
    get EN() {
        if (_lg_EN) return _lg_EN;
        const d = Object.create(null);   // Swift の [String: String]（Lang.EN[s] で引ける）
        for (const [a, b] of EN_PAIRS) d[a] = b;
        // iPhone版（キーボード操作なし）で差し替えた文言
        for (const [a, b] of [
            ['タップでスタート', 'Tap to start'],
            ['タップで次へ', 'Tap: next'],
            ['画面をドラッグ', 'Drag the screen'],
            ['画面下のダッシュボタン（無敵・クールダウンあり）', 'Dash button at the bottom (invincible, with cooldown)'],
            ['画面下のボタン。撃破で溜まります', 'Button at the bottom. Charges as you defeat enemies.'],
            ['右上のボタン', 'Top-right button'],
            ['敵が落とす欠片を集めるとレベルアップ。3つの強化から1つ選べます。', 'Collect stardust dropped by enemies to level up. Choose 1 of 3 upgrades.'],
            ['ダッシュは無敵。ボムは敵を倒すと溜まる', 'Dash makes you invincible. The bomb charges as you defeat enemies'],
            ['敵は自動で撃つ。動いて避けよう', 'Your shots fire automatically. Move to dodge'],
            ['画面をドラッグして移動。弾は自動で撃つ', 'Drag the screen to move. You fire automatically'],
            ['高速四角：素早く迫る！近づく前に撃ち落とせ', 'Fast Square: closes in quickly! Shoot it before it reaches you'],
            ['全画面', 'Fullscreen'],
            ['画面の揺れ', 'Screen shake'],
            ['ダメージ数字', 'Damage numbers'],
            ['なし', 'None'], ['弱', 'Weak'], ['小', 'Small'], ['中', 'Medium'], ['大', 'Large'],
            ['右手', 'Right-handed'], ['左手', 'Left-handed'],
            ['言語 / Language：日本語', '言語 / Language: 日本語'],
            ['走る速さ', 'Run speed'], ['連射が大きく上がる・火力-10%・走る速さ+8%', 'Much faster fire, damage -10%, run speed +8%'],
            ['言語 / Language：English', '言語 / Language: English'],
            ['形態変化', 'Phase shift'], ['レベルアップ！', 'Level Up!'],
            ['ヒント', 'Hint'], ['構成', 'Build'],
            ['共鳴', 'Resonance'],
            ['実績解除', 'Achievement unlocked'],
            ['1つにつき設計図 +5', '+5 Blueprints each'],
            ['中断したプレイは消えます。新しく始めますか？', 'Your suspended run will be lost. Start a new game?'],
            ['中断してメニューに戻りますか？メニューの「続きから」で再開できます', 'Suspend and return to the menu? You can resume with “Continue”.'],
            ['再開しました', 'Resumed'],
            ['振動', 'Vibration'],
        ]) { if (d[a] === undefined) d[a] = b; }
        _lg_EN = d;
        return d;
    },
    /// EN の引き（なければ null）
    _en(s) { const v = Lang.EN[s]; return v === undefined ? null : v; },

    TXf(s) { const v = Lang._en(s); return v == null ? s : v; },

    ENR: null,   // 下で作る

    /// 元の trs()
    trs(s) {
        const t = s.trim();
        if (t.length === 0) return s;
        let r = Lang._en(t);
        if (r == null) {
            for (const [rx, fn] of Lang.ENR) {
                const m = rx.exec(t);
                if (m) { r = fn(_lg_groups(m)); break; }
            }
        }
        if (r == null) return s;
        return s.split(t).join(r);
    },
};

{
    const TXf = s => Lang.TXf(s);
    const EN = { get: k => Lang._en(k) };
    Lang.ENR = [
        [/^(ダメージ|連射|走る速さ|欠片を拾う範囲) \+基本の([0-9.]+)%(?:（(上限なし|あと(\d+)回)）)?$/, m =>
            (({ 'ダメージ': 'Damage', '連射': 'Fire rate', '走る速さ': 'Run speed', '欠片を拾う範囲': 'Shard pickup range' })[m[1]] || m[1]) + ' +' + m[2] + '% of base'
            + (m[3] === '' ? '' : m[3] === '上限なし' ? ' (unlimited)' : ' (' + m[4] + ' left)')],
        [/^毎秒HPを([0-9.]+)回復$/, m => 'Heal ' + m[1] + ' HP per second'],
        [/^撃破でHPを([0-9.]+)回復$/, m => 'Heal ' + m[1] + ' HP per kill'],
        [/^走る速さ$/, m => 'Run speed'],
        [/^途中から出撃：強化を選択（残り(\d+)）$/, m => 'Late start: pick an upgrade (' + m[1] + ' left)'],
        [/^始める前に強化(\d+)回とパーツ(\d+)つを選べます。飛ばしたウェーブのスコア・設計図は入りません$/, m => 'Pick ' + m[1] + ' upgrades and ' + m[2] + ' part(s) before starting. Skipped waves give no score or blueprints'],
        [/^ウェーブ1から出撃してウェーブ(\d+)をクリアすると解放されます$/, m => 'Unlocks after clearing wave ' + m[1] + ' starting from wave 1'],
        [/^ウェーブ1から出撃し、ウェーブ(\d+)をクリアすると次のレベルが解放$/, m => 'Clear wave ' + m[1] + ' starting from wave 1 to unlock the next level'],
        [/^設計図・スコア ×(.+)　達成済み：Lv(\d+)$/, m => 'Blueprints & score ×' + m[1] + '　Cleared: Lv' + m[2]],
        [/^コンボ終了（(\d+)）$/, m => 'Combo ended (' + m[1] + ')'],
        [/^(\d+)コンボ！ スコア×(.+)$/, m => m[1] + ' combo! Score ×' + m[2]],
        [/^完璧！ ノーダメージ(?:(\d+)連続)? \+(\d+)$/, m => 'Perfect! No damage' + (m[1] === '' ? '' : ' ×' + m[1]) + ' +' + m[2]],
        [/^脅威レベル (\d+) 達成！(次のレベルが解放)?$/, m => 'Threat level ' + m[1] + ' cleared!' + (m[2] === '' ? '' : ' Next level unlocked')],
        [/^初撃破ボーナス！ 設計図 \+(\d+)$/, m => 'First kill bonus! Blueprints +' + m[1]],
        [/^(?:ベストまで あと(\d+)|(ベスト更新中！))?(?:　)?設計図 \+(\d+)$/, m => (m[1] === '' ? '' : m[1] + ' to best　') + (m[2] === '' ? '' : 'New best!　') + 'Blueprints +' + m[3]],
        [/^ウェーブ (\d+) ・ 残り(\d+)体$/, m => 'Wave ' + m[1] + ' ・ ' + m[2] + ' left'],
        [/^クリア！ 次まで(\d+)$/, m => 'Clear! Next in ' + m[1]],
        [/^準備中$/, m => 'Getting ready'],
        [/^ウェーブ(\d+)$/, m => 'Wave ' + m[1]],
        [/^ウェーブ (\d+) ・ 残り(\d+)体 ・ (.+?)(?: ・ コンボ (\d+))?$/, m => 'Wave ' + m[1] + ' ・ ' + m[2] + ' left ・ ' + m[3] + (m[4] === '' ? '' : ' ・ Combo ' + m[4])],
        [/^準備中 ・ (.*)$/, m => 'Getting ready ・ ' + m[1]],
        [/^クリア！ 次まで(\d+) ・ (.*)$/, m => 'Clear! Next in ' + m[1] + ' ・ ' + m[2]],
        [/^ウェーブ (\d+) クリア！ \+(\d+)$/, m => 'Wave ' + m[1] + ' cleared! +' + m[2]],
        [/^ウェーブ (\d+)$/, m => 'Wave ' + m[1]],
        [/^強化種登場：(.+)$/, m => 'Elite: ' + m[1].split('・').map(x => tr(x)).join(', ')],
        [/^上位種登場：(.+)$/, m => 'Elite+: ' + m[1].split('・').map(x => tr(x)).join(', ')],
        [/^上位種・([一二三四五六七八九十]+)登場：(.+)$/, m => 'Elite+' + String(kanjiVal(m[1])) + ': ' + m[2].split('・').map(x => tr(x)).join(', ')],
        [/^ヒント：(.+)$/, m => 'Hint: ' + TXf(m[1])],
        [/^(強化|交換|装着) (.+)$/, m => (({ '強化': 'Upgrade', '交換': 'Swap', '装着': 'Equip' })[m[1]] || m[1]) + ' ' + TXf(m[2])],
        [/^(.+)（(.+)と入替）$/, m => TXf(m[1]) + ' (replaces ' + TXf(m[2]) + ')'],
        [/^(?:ハイスコア (\d+)　)?設計図 (\d+)(　※.*)?$/, m => (m[1] === '' ? '' : 'High score ' + m[1] + '　') + 'Blueprints ' + m[2] + (m[3] === '' ? '' : '　* Records cannot be saved in this environment')],
        [/^所持：設計図 (\d+)　直近スコア (.*)$/, m => 'Owned: Blueprints ' + m[1] + '　Recent scores ' + (m[2] === 'なし' ? 'None' : m[2])],
        [/^最大HP \+10（(\d)\/5）$/, m => 'Max HP +10 (' + m[1] + '/5)'],
        [/^ダメージ \+6%（(\d)\/5）$/, m => 'Damage +6% (' + m[1] + '/5)'],
        [/^(.+) が壊れた！$/, m => TXf(m[1]) + ' broke!'],
        [/^実績解除：(.+)$/, m => 'Achievement unlocked: ' + TXf(m[1])],
        [/^警告：(.+)ボス接近$/, m => 'WARNING: ' + TXf(m[1]) + ' Boss approaching'],
        [/^(\d+)位　(\d+)　ウェーブ(\d+)　(.+?)　(.*)$/, m => '#' + m[1] + '　' + m[2] + '　Wave ' + m[3] + '　' + TXf(m[4]) + '　' + m[5].split('デイリー').join('Daily')],
        [/^(\d+)位　(\d+)　ウェーブ(\d+)　(.+?)$/, m => '#' + m[1] + '　' + m[2] + '　Wave ' + m[3] + '　' + TXf(m[4])],
        [/^([\d/]+) デイリー$/, m => m[1] + ' Daily'],
        [/^累計：(\d+)回プレイ ・ 撃破(\d+) ・ 最高ウェーブ(\d+) ・ (\d+)分$/, m => 'Total: ' + m[1] + ' runs ・ ' + m[2] + ' kills ・ Best wave ' + m[3] + ' ・ ' + m[4] + ' min'],
        [/^解除 (\d+)\/(\d+)（1つにつき設計図 \+5）$/, m => 'Unlocked ' + m[1] + '/' + m[2] + ' (+5 Blueprints each)'],
        [/^撃破 (\d+)$/, m => 'Defeated ' + m[1]],
        [/^([\d.]+)\/秒$/, m => m[1] + '/s'],
        [/^(.+) Lv(\d+)$/, m => TXf(m[1]) + ' Lv' + m[2]],
        [/^(照準|演出|全画面|FPS表示|画面の揺れ|ダメージ数字|操作タイプ|操作配置|ボタンの大きさ|振動|手描き風)：(.+)$/, m => {
            const full = m[1] + '：' + m[2];
            const v = EN.get(full);
            if (v != null) return v;
            return (({ '照準': 'Aim', '演出': 'Effects', '全画面': 'Fullscreen', 'FPS表示': 'FPS', '画面の揺れ': 'Screen shake', 'ダメージ数字': 'Damage numbers', '操作タイプ': 'Control', '操作配置': 'Controls', 'ボタンの大きさ': 'Button size', '振動': 'Vibration', '手描き風': 'Hand-drawn' })[m[1]] || m[1]) + ': ' + TXf(m[2]);
        }],
        [/^引き直し（残り(\d+)）$/, m => 'Reroll (' + m[1] + ' left)'],
        [/^続きから（ウェーブ(\d+)）$/, m => 'Continue (Wave ' + m[1] + ')'],
        [/^(敵が速い|敵が多い|HP30%|回復なし) (×[\d.]+)$/, m => (({ '敵が速い': 'Fast enemies', '敵が多い': 'More enemies', 'HP30%': 'HP 30%', '回復なし': 'No healing' })[m[1]] || m[1]) + ' ' + m[2]],
        [/^今日のチャレンジ (\d+)(?:　最高 (\d+))?$/, m => 'Today’s challenge ' + m[1] + (m[2] === '' ? '' : '　Best ' + m[2])],
        [/^ハイスコア更新！　設計図 \+(\d+)$/, m => 'New high score!　Blueprints +' + m[1]],
        [/^ハイスコア (\d+)　設計図 \+(\d+)$/, m => 'High score ' + m[1] + '　Blueprints +' + m[2]],
        [/^設計図 \+(\d+)$/, m => 'Blueprints +' + m[1]],
        [/^共鳴：(.+?)　(.+)$/, m => 'Resonance: ' + TXf(m[1]) + '　' + TXf(m[2])],
        [/^共鳴：(.+)$/, m => 'Resonance: ' + _lg_split(m[1], '・').map(x => TXf(x)).join('・')],
        [/^進化 (.+)$/, m => 'Evolve ' + TXf(m[1])],
        [/^進化：(.+)$/, m => 'Evolved: ' + TXf(m[1])],
        [/^構成：(.+)$/, m => 'Build: ' + _lg_split(m[1], '・').map(p => {
            let i = p.lastIndexOf('Lv');
            if (i >= 0) return TXf(p.slice(0, i)) + 'Lv' + p.slice(i + 2);
            i = p.lastIndexOf('×');
            if (i >= 0) return TXf(p.slice(0, i)) + '×' + p.slice(i + 1);
            return TXf(p);
        }).join('・')],
        [/^(希少|極) ×(.+)$/, m => TXf(m[1]) + ' ×' + TXf(m[2])],
    ];
}

var LANG = 'ja';
/// 表示する文字列はすべてここを通す
function tr(s) { return LANG === 'en' ? Lang.trs(s) : s; }

/// 漢数字（1〜99）を数に
function kanjiVal(s) {
    const d = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
    const i = s.indexOf('十');
    if (i >= 0) {
        const t = i > 0 && d[s[0]] != null ? d[s[0]] : 1;
        const o = i + 1 < s.length && d[s[i + 1]] != null ? d[s[i + 1]] : 0;
        return t * 10 + o;
    }
    return s.length > 0 && d[s[0]] != null ? d[s[0]] : 0;
}
