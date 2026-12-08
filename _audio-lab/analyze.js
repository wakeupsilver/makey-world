// MAKEY MAKEY WORLD — _audio-lab/analyze.js
// Measure a rendered AudioBuffer and turn it into a 16-bit WAV. Used by the lab page and by tools/render-audio.mjs.
// Numbers reported: sample peak (dBFS), RMS, integrated loudness (ITU-R BS.1770 K-weighting + gating, LUFS),
// attack time (10% → 60% of the peak envelope), onset brightness (centroid of the first 12 ms), length, spectral centroid, and how the energy splits into bands
// (a Chromebook speaker plays almost nothing under ~250 Hz; "shrill" lives in 4–8 kHz).

const dB = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);

function biquad(x, b0, b1, b2, a1, a2) {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
function kWeight(x, fs) {
  // Stage 1: high shelf (+4 dB above ~1.7 kHz). Stage 2: high-pass at 38 Hz. Coefficients derived for any sample rate.
  let K = Math.tan(Math.PI * 1681.974450955533 / fs); const Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416), Q = 0.7071752369554196;
  let a0 = 1 + K / Q + K * K;
  const s = biquad(x, (Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
  K = Math.tan(Math.PI * 38.13547087602444 / fs); const Q2 = 0.5003270373238773; a0 = 1 + K / Q2 + K * K;
  return biquad(s, 1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q2 + K * K) / a0);
}
function lufs(chs, fs) {
  const w = chs.map((c) => kWeight(c, fs)), n = w[0].length, block = Math.floor(0.4 * fs), hop = Math.floor(0.1 * fs);
  const ms = (a, b) => { let s = 0; for (const c of w) { let q = 0; for (let i = a; i < b; i++) q += c[i] * c[i]; s += q / (b - a); } return s; };
  if (n < block) return -0.691 + 10 * Math.log10(Math.max(1e-12, ms(0, n)));      // too short to gate: plain K-weighted level
  const z = []; for (let a = 0; a + block <= n; a += hop) z.push(ms(a, a + block));
  const L = (v) => -0.691 + 10 * Math.log10(Math.max(1e-12, v));
  let g = z.filter((v) => L(v) > -70); if (!g.length) return -Infinity;
  const rel = L(g.reduce((a, b) => a + b, 0) / g.length) - 10;
  g = g.filter((v) => L(v) > rel); if (!g.length) return -Infinity;
  return L(g.reduce((a, b) => a + b, 0) / g.length);
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
function spectrum(mono, fs) {
  const N = 4096, hop = 2048, pow = new Float64Array(N / 2); let frames = 0;
  for (let a = 0; a < Math.max(1, mono.length - N + hop); a += hop) {
    const re = new Float64Array(N), im = new Float64Array(N); let e = 0;
    for (let i = 0; i < N; i++) { const v = (mono[a + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); re[i] = v; e += v * v; }
    if (e < 1e-9) continue;
    fft(re, im); for (let k = 0; k < N / 2; k++) pow[k] += re[k] * re[k] + im[k] * im[k]; frames++;
  }
  const edges = [0, 250, 1000, 4000, 8000, fs / 2], band = [0, 0, 0, 0, 0]; let tot = 0, cen = 0;
  for (let k = 1; k < N / 2; k++) { const hz = k * fs / N, p = pow[k]; tot += p; cen += p * hz; for (let b = 0; b < 5; b++) if (hz >= edges[b] && hz < edges[b + 1]) { band[b] += p; break; } }
  if (!tot) return { centroid: 0, bands: [0, 0, 0, 0, 0] };
  return { centroid: Math.round(cen / tot), bands: band.map((b) => Math.round(100 * b / tot)), frames };
}

/** Measure an AudioBuffer (or { sampleRate, channels: [Float32Array…] }). */
export function analyze(buf) {
  const fs = buf.sampleRate, chs = buf.channels || Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
  const n = chs[0].length, mono = new Float32Array(n);
  let peak = 0, sq = 0, clipped = 0, dc = 0;
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (const c of chs) { const v = c[i], a = Math.abs(v); if (a > peak) peak = a; if (a >= 0.999) clipped++; sq += v * v; m += v; }
    mono[i] = m / chs.length; dc += mono[i];
  }
  // 1 ms peak envelope: attack and active length
  const win = Math.max(1, Math.round(fs / 1000)), env = [];
  for (let a = 0; a < n; a += win) { let p = 0; for (let i = a; i < Math.min(n, a + win); i++) { const v = Math.abs(mono[i]); if (v > p) p = v; } env.push(p); }
  const ep = Math.max(...env, 1e-9), on = env.findIndex((v) => v >= 0.1 * ep), t90 = env.findIndex((v) => v >= 0.6 * ep);
  let last = env.length - 1; while (last > 0 && env[last] < 0.01 * ep) last--;
  let aSq = 0, aN = 0; for (let i = Math.max(0, on) * win; i < Math.min(n, (last + 1) * win); i++) { aSq += mono[i] * mono[i]; aN++; }
  const sp = spectrum(mono, fs);
  // "Crispness": the spectral centroid of the first ~12 ms after the onset.
  const o0 = Math.max(0, on * win - 64), N1 = 1024, re = new Float64Array(N1), im = new Float64Array(N1);
  for (let i = 0; i < 512; i++) re[i] = (mono[o0 + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 512));
  fft(re, im); let oc = 0, ot = 0; for (let k = 2; k < N1 / 2; k++) { const p = re[k] * re[k] + im[k] * im[k]; ot += p; oc += p * k * fs / N1; }
  return {
    seconds: r1(n / fs), peakDb: r1(dB(peak)), rmsDb: r1(dB(Math.sqrt(sq / (n * chs.length)))), activeRmsDb: r1(dB(Math.sqrt(aSq / Math.max(1, aN)))),
    lufs: r1(lufs(chs, fs)), crestDb: r1(dB(peak) - dB(Math.sqrt(aSq / Math.max(1, aN)))), clipped, dc: Math.round(1e4 * dc / n) / 1e4,
    onsetMs: on, attackMs: Math.max(0, t90 - on), onsetHz: ot ? Math.round(oc / ot) : 0, lengthMs: (last - Math.max(0, on) + 1),
    centroidHz: sp.centroid, bands: sp.bands,     // % of energy in <250 · 250–1k · 1–4k · 4–8k · >8k Hz
  };
}

/** Loudness of the loudest 3-second stretch and the quietest 3-second stretch (for state tours). */
export function shortTerm(buf, seconds = 3) {
  const fs = buf.sampleRate, chs = Array.from({ length: buf.numberOfChannels }, (_, c) => kWeight(buf.getChannelData(c), fs));
  const blk = Math.floor(seconds * fs), hop = Math.floor(fs / 2), out = [];
  for (let a = 0; a + blk <= chs[0].length; a += hop) { let s = 0; for (const c of chs) { let q = 0; for (let i = a; i < a + blk; i++) q += c[i] * c[i]; s += q / blk; } out.push(r1(-0.691 + 10 * Math.log10(Math.max(1e-12, s)))); }
  return out;
}

/** AudioBuffer -> 16-bit PCM WAV bytes (Uint8Array). */
export function toWav(buf) {
  const ch = buf.numberOfChannels, n = buf.length, fs = buf.sampleRate, data = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); data.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true);
  data.setUint16(22, ch, true); data.setUint32(24, fs, true); data.setUint32(28, fs * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  str(36, 'data'); data.setUint32(40, n * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, c) => buf.getChannelData(c)); let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, chans[c][i])); data.setInt16(o, Math.round(v * 32767), true); o += 2; }
  return new Uint8Array(data.buffer);
}

export function toBase64(bytes) {
  let s = ''; const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  return btoa(s);
}
