// src/audio.js — 原创程序化音频层（Web Audio 合成，零素材文件、零外部依赖）
// 暴露 window.AudioFX：unlock / setMood / sfx(name, arg) / setMuted / isMuted / setActive / debug
// 曲式：五声音阶氛围乐，按场景分情绪（menu 山门 / mortal 人界 / choice 三界抉择 / heaven 天庭 / underworld 地府 / epilogue 终局）
// 音色全部由振荡器/噪声现场合成：弹拨（古筝感）、吹管（箫感）、钟磬（非谐波分音）、低音铺底、铜锣。
// 注意：音序使用 Math.random，与引擎 mulberry32 随机流完全隔离，不破坏对局确定性。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.AudioFX = factory(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var AC = root.AudioContext || root.webkitAudioContext;
  var ctx = null;
  var master = null, comp = null, musicBus = null, sfxBus = null, reverb = null;
  var noiseBuf = null;
  var muted = false, unlocked = false;
  var mood = null;        // 目标场景（可在 unlock 前预设）
  var activeMood = null;  // 正在演奏的场景
  var stepIndex = 0, melodyIdx = 0, nextStepTime = 0;
  var schedTimer = null, xfadeTimer = null;
  var MUSIC_BASE = 0.5;

  function hz(rootHz, semis) { return rootHz * Math.pow(2, semis / 12); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function makeNoise() {
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = buf.getChannelData(c);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  // 合成混响脉冲响应：指数衰减噪声（原创，无采样文件）
  function makeImpulse(seconds, decay) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = buf.getChannelData(c);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function ensure() {
    if (ctx || !AC) return ctx;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.0001; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(master);
    // 混响挂在总线之后：场景交叉淡化时干湿一体收放，无残留音尾串场
    reverb = ctx.createConvolver(); reverb.buffer = makeImpulse(2.6, 2.2);
    var wetM = ctx.createGain(); wetM.gain.value = 0.45;
    var wetS = ctx.createGain(); wetS.gain.value = 0.22;
    musicBus.connect(wetM); wetM.connect(reverb);
    sfxBus.connect(wetS); wetS.connect(reverb);
    var wet = ctx.createGain(); wet.gain.value = 0.5;
    reverb.connect(wet); wet.connect(master);
    noiseBuf = makeNoise();
    return ctx;
  }

  function noiseSrc(t, dur) {
    var n = ctx.createBufferSource();
    n.buffer = noiseBuf; n.loop = true;
    n.start(t); n.stop(t + dur + 0.05);
    return n;
  }

  function osc(type, freq, t, dur) {
    var o = ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  // ---- 乐器 ----

  // 弹拨：三角波基音 + 倍频泛音 + 噪声拨片头，指数衰减（古筝/瑟意）
  function pluck(freq, t, level, bus) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + 1.2);
    var o1 = osc('triangle', freq, t, 1.8);
    var o2 = osc('sine', freq * 2.008, t, 1.4);
    var g2 = ctx.createGain(); g2.gain.value = 0.16;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g);
    var n = noiseSrc(t, 0.06);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq * 4; bp.Q.value = 1.2;
    var ng = ctx.createGain(); ng.gain.setValueAtTime(level * 0.22, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(bp); bp.connect(ng); ng.connect(g);
    g.connect(bus || musicBus);
  }

  // 吹管：正弦 + 颤音 + 气声（箫/笛意）
  function flute(freq, t, dur, level, bus) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.18);
    g.gain.setValueAtTime(level, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var o = osc('sine', freq, t, dur);
    var lfo = osc('sine', 5.4, t, dur);
    var lg = ctx.createGain(); lg.gain.value = freq * 0.008;
    lfo.connect(lg); lg.connect(o.frequency);
    o.connect(g);
    var n = noiseSrc(t, dur);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq * 2; bp.Q.value = 0.8;
    var ng = ctx.createGain(); ng.gain.value = level * 0.06;
    n.connect(bp); bp.connect(ng); ng.connect(g);
    g.connect(bus || musicBus);
  }

  // 钟磬：非谐波分音列长衰减
  function bell(freq, t, level, decay, bus) {
    var parts = [1, 2.7, 5.0, 7.3];
    var gains = [1, 0.5, 0.26, 0.1];
    var d = decay || 3;
    for (var i = 0; i < parts.length; i++) {
      var g = ctx.createGain();
      g.gain.setValueAtTime(level * gains[i], t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d * (1 - i * 0.15));
      var o = osc('sine', freq * parts[i], t, d);
      o.connect(g); g.connect(bus || musicBus);
    }
  }

  // 持续低音：失谐锯齿过低音滤波，慢颤
  function drone(freq, t, dur, level, bus) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 1.2);
    g.gain.setValueAtTime(level, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 460;
    var a = osc('sawtooth', freq, t, dur);
    var b = osc('sawtooth', freq * 1.003, t, dur);
    var lfo = osc('sine', 0.16, t, dur);
    var lg = ctx.createGain(); lg.gain.value = level * 0.3;
    a.connect(lp); b.connect(lp); lfo.connect(lg); lg.connect(g.gain);
    lp.connect(g); g.connect(bus || musicBus);
  }

  // 铜锣：低频正弦簇 + 扫频噪声体
  function gong(t, level, f0, bus) {
    f0 = f0 || 78;
    var fs = [f0, f0 * 1.51, f0 * 2.37];
    var gs = [1, 0.5, 0.3];
    for (var i = 0; i < fs.length; i++) {
      var g = ctx.createGain();
      g.gain.setValueAtTime(level * gs[i], t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
      var o = osc('sine', fs[i], t, 3.5);
      o.connect(g); g.connect(bus || sfxBus);
    }
    var n = noiseSrc(t, 0.6);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(420, t); bp.frequency.exponentialRampToValueAtTime(90, t + 0.5);
    var ng = ctx.createGain(); ng.gain.setValueAtTime(level * 0.5, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    n.connect(bp); bp.connect(ng); ng.connect(bus || sfxBus);
  }

  // 敲击：带通噪声短促爆裂
  function knock(t, level, freq, dur, bus) {
    var n = noiseSrc(t, dur);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 2.2;
    var g = ctx.createGain();
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp); bp.connect(g); g.connect(bus || sfxBus);
  }

  // 灵潮：带通噪声上行扫频
  function tide(t, dur, level, bus) {
    var n = noiseSrc(t, dur);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(200, t);
    bp.frequency.exponentialRampToValueAtTime(1900, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp); bp.connect(g); g.connect(bus || sfxBus);
  }

  // 下沉低音：正弦由高频塌向极低频
  function subDrop(t, level, fromHz, toHz, dur, bus) {
    var o = osc('sine', fromHz || 62, t, dur);
    o.frequency.exponentialRampToValueAtTime(toHz || 30, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || sfxBus);
  }

  // 天雷：低通扫频噪声 + 低频轰隆 + 雷头脆裂
  function thunder(t, level, dur, bus) {
    dur = dur || 1.4;
    var n = noiseSrc(t, dur);
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(1500, t);
    lp.frequency.exponentialRampToValueAtTime(150, t + dur * 0.85);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.025);
    g.gain.exponentialRampToValueAtTime(level * 0.35, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(lp); lp.connect(g); g.connect(bus || sfxBus);
    var o = osc('sine', 54, t, dur * 0.7);
    o.frequency.exponentialRampToValueAtTime(28, t + dur * 0.6);
    var og = ctx.createGain();
    og.gain.setValueAtTime(level * 0.9, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.7);
    o.connect(og); og.connect(bus || sfxBus);
    knock(t, level * 0.7, 900, 0.12, bus);
  }

  // ---- 场景音序（每步=一个节拍，按概率生成乐句）----

  var MOODS = {
    // 山门：箫声远笛 + 偶发疏钟，空旷
    menu: {
      beat: 0.95, scale: [0, 3, 5, 7, 10], root: 110,
      step: function (i, t) {
        if (i % 6 === 0) {
          melodyIdx = Math.max(0, Math.min(9, melodyIdx + pick([-2, -1, 1, 2])));
          flute(hz(this.root, this.scale[melodyIdx % 5] + (melodyIdx >= 5 ? 24 : 12)), t, 2.4, 0.15);
        }
        if (i % 12 === 8) bell(hz(this.root, 12), t, 0.09, 4);
        if (i % 16 === 0) drone(this.root * 0.5, t, this.beat * 16, 0.1);
      }
    },
    // 人界：古筝五声游走 + 乐句化箫音，节奏从容
    mortal: {
      beat: 0.55, scale: [0, 2, 4, 7, 9], root: 146.83,
      step: function (i, t) {
        if (Math.random() < 0.5) {
          melodyIdx = Math.max(0, Math.min(9, melodyIdx + pick([-2, -1, 1, 1, 2])));
          pluck(hz(this.root, this.scale[melodyIdx % 5] + (melodyIdx >= 5 ? 12 : 0)), t, 0.14 + Math.random() * 0.08);
        }
        if (i % 8 === 4) {
          var s = this.scale;
          flute(hz(this.root, s[pick([1, 2, 3])] + 12), t, 1.1, 0.11);
          if (Math.random() < 0.7) flute(hz(this.root, s[pick([2, 3, 4])] + 12), t + this.beat * 1.5, 1.4, 0.11);
        }
        if (i % 16 === 0) drone(this.root * 0.5, t, this.beat * 16, 0.07);
      }
    },
    // 三界抉择：双钟对峙 + 暗涌低音，悬而未决
    choice: {
      beat: 1.0, scale: [0, 3, 5, 8, 10], root: 130.81,
      step: function (i, t) {
        if (i % 4 === 0) bell(hz(this.root, i % 8 === 0 ? 0 : 8), t, 0.12, 3.2);
        if (i % 8 === 6 && Math.random() < 0.5) pluck(hz(this.root, pick(this.scale) + 12), t, 0.09);
        if (i % 12 === 0) drone(this.root * 0.5, t, this.beat * 12, 0.09);
      }
    },
    // 天庭：高音区筝铃，空灵金声
    heaven: {
      beat: 0.5, scale: [0, 2, 4, 7, 9], root: 293.66,
      step: function (i, t) {
        if (Math.random() < 0.45) pluck(hz(this.root, pick(this.scale) + 12), t, 0.09 + Math.random() * 0.05);
        if (i % 8 === 2) bell(hz(this.root, pick([4, 7, 12])), t, 0.07, 3);
        if (i % 16 === 0) { flute(hz(this.root, 24), t, 2.2, 0.08); drone(this.root, t, this.beat * 16, 0.04); }
      }
    },
    // 地府：沉钟暗鼓 + 低频铺底，阴郁威压
    underworld: {
      beat: 0.8, scale: [0, 1, 5, 7, 8], root: 98,
      step: function (i, t) {
        if (i % 8 === 0) bell(this.root * 0.5, t, 0.15, 4.2);
        if (i % 16 === 12) { // 冥鼓心跳
          var g = ctx.createGain(); g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
          var o = osc('sine', 52, t, 0.45); o.frequency.exponentialRampToValueAtTime(34, t + 0.4);
          o.connect(g); g.connect(musicBus);
          var g2 = ctx.createGain(); g2.gain.setValueAtTime(0.13, t + 0.28); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
          var o2 = osc('sine', 48, t + 0.28, 0.35); o2.connect(g2); g2.connect(musicBus);
        }
        if (i % 8 === 4 && Math.random() < 0.4) pluck(hz(this.root, pick(this.scale)), t, 0.08);
        if (i % 16 === 0) drone(this.root * 0.25, t, this.beat * 16, 0.1);
      }
    },
    // 终局：只余极弱低音残响，给结局插画留白
    epilogue: {
      beat: 1.2, scale: [0], root: 130.81,
      step: function (i, t) {
        if (i % 8 === 0) drone(this.root * 0.5, t, this.beat * 8, 0.06);
      }
    }
  };

  function startMood(m) {
    activeMood = m; stepIndex = 0;
    melodyIdx = (m === 'heaven') ? 4 : 0;
    nextStepTime = ctx.currentTime + 0.1;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(muted ? 0.0001 : MUSIC_BASE * 0.02, ctx.currentTime);
    musicBus.gain.linearRampToValueAtTime(muted ? 0.0001 : MUSIC_BASE, ctx.currentTime + 1.8);
    if (!schedTimer) schedTimer = setInterval(pump, 120);
    pump();
  }

  function pump() {
    if (!ctx || muted || !activeMood) return;
    var m = MOODS[activeMood];
    var horizon = ctx.currentTime + 0.5;
    if (nextStepTime < ctx.currentTime) nextStepTime = ctx.currentTime + 0.06;
    var guard = 0;
    while (nextStepTime < horizon && guard++ < 16) {
      try { m.step(stepIndex, nextStepTime); } catch (e) { /* 音频异常不干扰游戏 */ }
      stepIndex++;
      nextStepTime += m.beat;
    }
  }

  // ---- 音效 ----

  var SFX = {
    click: function (t) { knock(t, 0.1, 2400, 0.035); },
    select: function (t) { pluck(523.25, t, 0.15, sfxBus); },
    buy: function (t) {
      pluck(hz(196, 7), t, 0.17, sfxBus);
      pluck(hz(196, 12), t + 0.12, 0.17, sfxBus);
      bell(hz(196, 24), t + 0.22, 0.07, 2, sfxBus);
    },
    deny: function (t) {
      var o = osc('sine', 150, t, 0.22);
      o.frequency.exponentialRampToValueAtTime(70, t + 0.2);
      var g = ctx.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(sfxBus);
      knock(t, 0.1, 300, 0.09);
    },
    news: function (t) {
      bell(hz(262, 7), t, 0.08, 1.8, sfxBus);
      bell(hz(262, 12), t + 0.22, 0.08, 2.2, sfxBus);
    },
    boonEvent: function (t) {
      var s = [0, 4, 7, 12];
      for (var i = 0; i < s.length; i++) pluck(hz(220, s[i]), t + i * 0.09, 0.13, sfxBus);
    },
    baneEvent: function (t) {
      pluck(hz(220, 3), t, 0.13, sfxBus);
      pluck(hz(220, 2), t + 0.16, 0.13, sfxBus);
      drone(hz(110, 0), t, 0.8, 0.1, sfxBus);
    },
    boonOffer: function (t) {
      bell(hz(392, 12), t, 0.07, 2.4, sfxBus);
      bell(hz(392, 16), t + 0.15, 0.07, 2.4, sfxBus);
      bell(hz(392, 19), t + 0.3, 0.08, 3, sfxBus);
    },
    // 天象异象：按境界 4→10（tier 1→7）逐级叠加音层——大锣下沉、双响、灵潮、低频、古筝上行、钟磬、天雷、长尾
    omen: function (t, realm) {
      if (realm === undefined || realm === null) { gong(t, 0.3, 78); return; }
      var tier = Math.max(1, Math.min(7, (realm || 4) - 3));
      var gongLv = 0.3 + (tier - 1) * 0.03;
      var gongF0 = 78 - (tier - 1) * 5;
      gong(t, gongLv, gongF0);
      if (tier >= 5) gong(t + 0.24, gongLv * 0.5, gongF0 * 0.7);
      tide(t + 0.02, 0.6 + tier * 0.18, 0.045 + tier * 0.022);
      if (tier >= 5) tide(t + 0.35, 0.9 + tier * 0.15, 0.03 + tier * 0.012);
      if (tier >= 2) subDrop(t + 0.04, 0.06 + tier * 0.017, 58 + tier * 2, 34 - tier * 1.2, 0.9 + tier * 0.22);
      var penta = [0, 2, 4, 7, 9, 12, 14, 16, 19];
      var noteCounts = [2, 3, 4, 5, 6, 7, 9];
      var count = noteCounts[tier - 1];
      var spacing = 0.132 - (tier - 1) * 0.007;
      var pluckLv = 0.09 + (tier - 1) * 0.008;
      for (var i = 0; i < count; i++) {
        pluck(hz(196, penta[i]), t + 0.24 + i * spacing, pluckLv, sfxBus);
      }
      var bellCounts = [1, 1, 2, 2, 3, 4, 5];
      var bellPitch = [12, 16, 19, 21, 24];
      var bellLv = 0.045 + (tier - 1) * 0.007;
      var bellDecay = 2.4 + tier * 0.22;
      var bellGap = 0.26 - tier * 0.012;
      for (var j = 0; j < bellCounts[tier - 1]; j++) {
        bell(hz(196, bellPitch[j]), t + 0.62 + j * bellGap, bellLv, bellDecay, sfxBus);
      }
      if (tier === 4) {
        thunder(t + 0.55, 0.11, 0.9);
      } else if (tier === 5) {
        thunder(t + 0.45, 0.13, 1.0);
        thunder(t + 0.95, 0.19, 1.25);
      } else if (tier === 6) {
        thunder(t + 0.18, 0.18, 1.0);
        thunder(t + 0.78, 0.28, 1.35);
        thunder(t + 1.38, 0.24, 1.15);
      } else if (tier === 7) {
        thunder(t + 0.16, 0.2, 1.1);
        thunder(t + 0.62, 0.3, 1.45);
        thunder(t + 1.15, 0.36, 1.8);
        thunder(t + 1.72, 0.25, 1.35);
        drone(43.65, t + 0.1, 3.0, 0.09, sfxBus);
      }
    },
    realmChoice: function (t) {
      gong(t, 0.3, 70);
      var s = [0, 2, 4, 7, 9, 12];
      for (var i = 0; i < s.length; i++) pluck(hz(196, s[i]), t + 0.2 + i * 0.1, 0.11, sfxBus);
    },
    gate: function (t) { knock(t, 0.2, 380, 0.12); },
    win: function (t) {
      var s = [0, 4, 7, 12, 16, 19, 24];
      for (var i = 0; i < s.length; i++) pluck(hz(196, s[i]), t + i * 0.13, 0.15, sfxBus);
      gong(t + 0.2, 0.26, 98);
      bell(hz(392, 12), t + 1.1, 0.1, 4, sfxBus);
    },
    lose: function (t) {
      bell(hz(98, 0), t, 0.18, 4.5, sfxBus);
      bell(hz(98, -4), t + 0.7, 0.15, 4.5, sfxBus);
      drone(49, t, 3.2, 0.1, sfxBus);
    }
  };

  // ---- 公共 API ----

  return {
    // 首次用户手势时调用：创建/恢复 AudioContext 并起乐
    unlock: function () {
      if (!AC) return false;
      ensure();
      unlocked = true;
      if (ctx.state === 'suspended') ctx.resume();
      if (mood && !activeMood) startMood(mood);
      return true;
    },
    setMood: function (m) {
      if (!MOODS[m]) return;
      mood = m;
      if (!unlocked || muted) return;
      if (!activeMood) { startMood(m); return; }
      if (activeMood === m) return;
      if (xfadeTimer) clearTimeout(xfadeTimer);
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
      musicBus.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
      xfadeTimer = setTimeout(function () {
        xfadeTimer = null;
        if (mood === m && !muted) startMood(m);
      }, 720);
    },
    sfx: function (name, arg) {
      if (muted || !unlocked || !ctx || !SFX[name]) return;
      if (ctx.state === 'suspended') ctx.resume();
      try { SFX[name](ctx.currentTime + 0.02, arg); } catch (e) { /* 忽略单次音效异常 */ }
    },
    setMuted: function (v) {
      muted = !!v;
      if (!ctx) return;
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
      if (muted) {
        if (xfadeTimer) { clearTimeout(xfadeTimer); xfadeTimer = null; }
        musicBus.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
      } else {
        if (!activeMood) { if (mood && unlocked) startMood(mood); return; }
        // 静音期间被搁下的换场请求，在这里补执行
        if (mood !== activeMood) { startMood(mood); return; }
        musicBus.gain.linearRampToValueAtTime(MUSIC_BASE, ctx.currentTime + 1.2);
        nextStepTime = ctx.currentTime + 0.1;
        pump();
      }
    },
    isMuted: function () { return muted; },
    // 页面隐藏挂起 / 回前台恢复，避免后台节流与无效耗电
    setActive: function (v) {
      if (!ctx) return;
      if (!v) { if (ctx.state === 'running') ctx.suspend(); }
      else if (unlocked && !muted && ctx.state === 'suspended') ctx.resume();
    },
    debug: function () {
      return { created: !!ctx, state: ctx ? ctx.state : 'none', mood: activeMood, wanted: mood, muted: muted, unlocked: unlocked };
    }
  };
});
