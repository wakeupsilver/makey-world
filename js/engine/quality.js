// Quality tiers (Engine Notes §7.4). Chosen ONCE at boot; changing tier reloads the page.
// Order of precedence: ?q= or ?quality= (low|medium|high; the games use ?quality=), then the saved setting,
// then auto-detect.
// Auto: medium, dropped to low on ChromeOS / ≤4 GB / ≤4 cores / software GL, raised to high on a discrete GPU.

const TIERS = {
  high: { tier: 'high', pixelRatio: 1.5, bloom: true, lambert: false, pointLights: 6, scatter: 1, particles: 3000, burst: 1, labelScale: 1, hoverEvery: 2 },
  medium: { tier: 'medium', pixelRatio: 1.0, bloom: false, lambert: false, pointLights: 3, scatter: 0.4, particles: 1500, burst: 0.5, labelScale: 0.75, hoverEvery: 3 },
  low: { tier: 'low', pixelRatio: 0.75, bloom: false, lambert: true, pointLights: 0, scatter: 0.15, particles: 500, burst: 0.25, labelScale: 0.5, hoverEvery: 6 },
};

function probeGPU() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return { ok: false, renderer: '' };
    const d = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    return { ok: true, webgl2: typeof WebGL2RenderingContext !== 'undefined', renderer };
  } catch { return { ok: false, renderer: '' }; }
}

export function detectTier() {
  const gpu = probeGPU();
  const ua = navigator.userAgent || '';
  const r = gpu.renderer.toLowerCase();
  const weak = /cros/i.test(ua) || (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || /swiftshader|llvmpipe|software|basic render/.test(r);
  if (weak) return { tier: 'low', gpu };
  if (/nvidia|geforce|radeon|rtx|apple m\d|apple gpu/.test(r)) return { tier: 'high', gpu };
  return { tier: 'medium', gpu };
}

/** pick(saved) → frozen settings object. `saved` is 'auto' | 'low' | 'medium' | 'high'. */
export function pickQuality(saved = 'auto') {
  const sp = new URLSearchParams(location.search);
  const url = sp.get('q') || sp.get('quality');
  const det = detectTier();
  const name = TIERS[url] ? url : TIERS[saved] ? saved : det.tier;
  return Object.freeze({ ...TIERS[name], auto: !TIERS[url] && !TIERS[saved], detected: det.tier, gpu: det.gpu });
}

export let Q = TIERS.medium;
export function setQ(q) { Q = q; }
