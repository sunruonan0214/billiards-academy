/* 音效：用 Web Audio 合成，无需外部文件 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const S = BA.Sound = { enabled: true, ctx: null, master: null, buf: null };

  S.init = function () {
    if (S.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      S.ctx = new AC();
      S.master = S.ctx.createGain();
      S.master.gain.value = 0.55;
      S.master.connect(S.ctx.destination);
      const len = S.ctx.sampleRate * 0.3;
      S.buf = S.ctx.createBuffer(1, len, S.ctx.sampleRate);
      const d = S.buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { S.ctx = null; }
  };
  S.resume = function () { if (S.ctx && S.ctx.state === 'suspended') S.ctx.resume(); };
  const ok = () => S.enabled && S.ctx && S.buf;

  function burst(type, freq, q, vol, dur, delay) {
    const t = S.ctx.currentTime + (delay || 0);
    const src = S.ctx.createBufferSource();
    src.buffer = S.buf;
    const f = S.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const gn = S.ctx.createGain();
    gn.gain.setValueAtTime(vol, t);
    gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f); f.connect(gn); gn.connect(S.master);
    src.start(t); src.stop(t + dur + 0.02);
  }
  function tone(freq, vol, dur, delay, slide) {
    const t = S.ctx.currentTime + (delay || 0);
    const o = S.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const gn = S.ctx.createGain();
    gn.gain.setValueAtTime(vol, t);
    gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(gn); gn.connect(S.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  S.strike = function (power) { if (!ok()) return; const v = Math.min(1, 0.25 + power / 100); burst('bandpass', 2600, 1.5, 0.5 * v, 0.04); tone(190, 0.25 * v, 0.06); };
  S.hit = function (speed) { if (!ok()) return; const v = Math.max(0.06, Math.min(1, speed / 4)); burst('bandpass', 3400 + 900 * v, 1.3, 0.9 * v, 0.055); };
  S.cushion = function (speed) { if (!ok()) return; const v = Math.max(0.05, Math.min(1, speed / 3)); burst('lowpass', 320, 0.8, 0.7 * v, 0.09); };
  S.pocket = function () {
    if (!ok()) return;
    burst('lowpass', 600, 0.7, 0.8, 0.12);
    burst('bandpass', 1800, 2, 0.3, 0.05, 0.07);
    burst('bandpass', 1400, 2, 0.2, 0.05, 0.13);
    tone(120, 0.5, 0.18, 0, 60);
  };
  S.good = function () { if (!ok()) return; tone(660, 0.25, 0.12); tone(880, 0.25, 0.18, 0.1); };
  S.bad = function () { if (!ok()) return; tone(220, 0.25, 0.2, 0, 150); };
})(typeof window !== 'undefined' ? window : globalThis);
