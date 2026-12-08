// The overworld's render pipeline (docs/design/13-GRAPHICS-QUALITY.md §10): the "Makey Holiday World" recipe
// (reference/holiday-world/play/games/holiday-world-render.js) adapted to our daytime toon boards.
//
//   LOW    : nothing here runs. The renderer draws straight to the screen, as before (Chromebooks).
//   MEDIUM : the world is drawn into a 4x MSAA half-float (HDR) target, then
//            bloom (only what is brighter than white: the next lime ring, sparks, the guide arrow, lamps that are on)
//            → finish (brand-true highlight shoulder, a gentle cool vignette, dither) → screen.
//            Toon materials also get the sky in them (a little on every toy at grazing angles, a lot on plated
//            silver) and the camera-following sun shadow is snapped to its own texels, so its edge never crawls.
//   HIGH   : + one more bloom level and the tilt-shift (the top and bottom bands go a little soft).
//
// What is NOT ported, on purpose: Neutral tone mapping (it dims white to 240; ours leaves every color under 0.92
// exactly as painted and only rolls off what is brighter than white), the PMREM environment (toon materials do not
// read one; the sky is three colors in the shader instead), SMAA/FXAA (the MSAA target does that job).
//
// Switches: `?post=0` turns the whole pass off (the look before it); `?post=1` keeps it on even when the frame
// rate drops (pictures, tests); `?gfx=0` still turns every recipe off; `?lens=0|1` forces the tilt-shift.
// It steps itself down when a machine cannot hold the frame rate: first bloom + tilt-shift go, then the pass.
import * as THREE from 'three';
import { Q } from './quality.js';
import { GFX, softToy } from './gfx.js';
import { CLIP, SILVER, SKY } from './clip-palette.js';

const sp = new URLSearchParams(location.search);
const POST = sp.get('post');

export const PIPE = {
  /** The pass is on: MEDIUM and HIGH, unless `?post=0` or `?gfx=0`. */
  get on() { return GFX.soft && POST !== '0'; },
  get locked() { return POST === '1'; },
  bloomAt: 1.5,        // linear: brighter than any lit white with its highlight dab, so white never blooms
  bloomKnee: 0.6,
  bloom: 0.4,         // how much of the glow is added back
  shoulder: 0.92,      // colors under this (linear, brightest channel) reach the screen untouched
};

/** HDR brightness for things that are light sources: k > 1 blooms when the pass is on, clamps to 1 when it is off. */
export const hdr = (k) => (PIPE.on ? k : Math.min(1, k));

// ---------------------------------------------------------------- the sky in the toys (MEDIUM+)
const lin = (hex, mixWhite = 0) => new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), mixWhite);
export const envUniforms = {
  uEnvSky: { value: lin(SKY[0], 0.72) },        // straight up
  uEnvHor: { value: lin(SKY[2], 0.35) },       // the horizon
  uEnvGnd: { value: lin('#ffd6d0') },          // the board under it (set per world: setBounce)
  uEnvK: { value: 0.55 },
  uSilver: { value: new THREE.Color(SILVER) },
  uGlowCol: { value: new THREE.Color(CLIP.lime.base) },
  uGlowK: { value: 1.2 },
};
/** The board's color, for the bounce light and the underside of every reflection. */
export function setBounce(hex) { envUniforms.uEnvGnd.value.set(hex); }
/** The next lesson's lime breathes as light (kit.js tick). */
export function setGlow(k) { envUniforms.uGlowK.value = k; }

const ENV_PARS = /* glsl */`
uniform vec3 uEnvSky; uniform vec3 uEnvHor; uniform vec3 uEnvGnd; uniform float uEnvK; uniform vec3 uSilver;
#ifdef TOY_GLOW
uniform vec3 uGlowCol; uniform float uGlowK;
#endif
`;
const ENV_BLOCK = /* glsl */`
	{
		vec3 toyR = inverseTransformDirection( reflect( -geometryViewDir, normal ), viewMatrix );
		float toyNV = clamp( dot( normal, geometryViewDir ), 0.0, 1.0 );
		vec3 toySky = mix( uEnvHor, uEnvSky, smoothstep( 0.0, 0.85, toyR.y ) );
		vec3 toyEnv = mix( uEnvGnd, toySky, smoothstep( -0.3, 0.08, toyR.y ) );
		float toyL = clamp( toyLit, 0.0, 1.0 );
		float toyF = pow( 1.0 - toyNV, 5.0 );                                                  // none face-on: a flat brand color stays its hex
		outgoingLight += toyEnv * toyF * uEnvK * ( 0.4 + 0.6 * toyL );                       // plastic: the sky at grazing angles
		float toyMetal = 1.0 - smoothstep( 0.012, 0.045, distance( diffuseColor.rgb, uSilver ) );
		vec3 toyTin = mix( vec3( dot( toyEnv, vec3( 0.2126, 0.7152, 0.0722 ) ) ), toyEnv, 0.4 );            // tin, not chrome: the sky's light, a little of its color
		outgoingLight = mix( outgoingLight, diffuseColor.rgb * ( toyTin * 1.2 + vec3( toyGloss * 0.9 ) ) * ( 0.62 + 0.38 * toyL ), toyMetal * 0.62 );   // plated silver: mostly mirror
		#ifdef TOY_GLOW
		float toyG = 1.0 - smoothstep( 0.03, 0.12, distance( diffuseColor.rgb, uGlowCol ) );
		outgoingLight += diffuseColor.rgb * toyG * uGlowK;                                   // the next lesson's lime is a light
		#endif
	}
`;

/**
 * The toon material finish for the world: gfx.js's soft-toy patch (rim, highlight dab, tinted shadow, sway), then
 * the sky reflection and plated silver. o.glow: its lime parts shine (the next lesson's ring / pad, the guide arrow).
 * A no-op beyond softToy() when the pass is off.
 */
export function dressToon(m, o = {}) {
  softToy(m, o);
  if (!PIPE.on || !m.isMeshToonMaterial) return m;
  const base = m.onBeforeCompile;
  if (o.glow) m.defines = { ...(m.defines || {}), TOY_GLOW: '' };
  m.onBeforeCompile = (sh, r) => {
    base(sh, r);
    Object.assign(sh.uniforms, envUniforms);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ENV_PARS).replace('#include <opaque_fragment>', ENV_BLOCK + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'toyEnv1' + (o.sway ? 's' : '') + (o.glow ? 'g' : '');
  return m;
}

// ---------------------------------------------------------------- the sun's shadow box follows the view, texel-snapped
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/**
 * Put the sun's shadow box around (x, z). `off` = the sun's offset from its target (constant direction). The target
 * moves in whole shadow texels along the light's own axes, so the shadow's edge does not shimmer as you walk
 * (the old 2 m world snap moved it by a fraction of a texel every step).
 */
export function followShadow(sun, x, z, off) {
  const c = sun.shadow.camera, ms = sun.shadow.mapSize;
  _d.copy(off).normalize(); _r.crossVectors(UP, _d).normalize(); _u.crossVectors(_d, _r);
  const tx = (c.right - c.left) / ms.x, ty = (c.top - c.bottom) / ms.y;
  _p.set(x, 0, z);
  const a = Math.round(_p.dot(_r) / tx) * tx, b = Math.round(_p.dot(_u) / ty) * ty, d = _p.dot(_d);
  sun.target.position.set(_r.x * a + _u.x * b + _d.x * d, _r.y * a + _u.y * b + _d.y * d, _r.z * a + _u.z * b + _d.z * d);
  sun.position.copy(sun.target.position).add(off);
}

// ---------------------------------------------------------------- the pass
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });

// scene → half size: keep only what is brighter than white (soft knee), averaged so one hot pixel cannot flicker
const BRIGHT = /* glsl */`
uniform sampler2D tMap; uniform vec2 uPx; uniform float uAt, uKnee; varying vec2 vUv;
vec4 tap( vec2 o ) { vec3 c = min( texture2D( tMap, vUv + o * uPx ).rgb, vec3( 6.0 ) ); float m = max( c.r, max( c.g, c.b ) ); return vec4( c, 1.0 ) / ( 1.0 + m ); }
void main(){
	vec4 s = tap( vec2( -1.0, -1.0 ) ) + tap( vec2( 1.0, -1.0 ) ) + tap( vec2( -1.0, 1.0 ) ) + tap( vec2( 1.0, 1.0 ) );
	vec3 c = s.rgb / s.a;
	float m = max( c.r, max( c.g, c.b ) );
	float k = clamp( ( m - uAt ) / uKnee, 0.0, 1.0 );
	gl_FragColor = vec4( c * k * k * ( 3.0 - 2.0 * k ), 1.0 );
}`;
const DOWN = /* glsl */`
uniform sampler2D tMap; uniform vec2 uPx; varying vec2 vUv;
void main(){
	vec3 c = texture2D( tMap, vUv ).rgb * 4.0;
	c += texture2D( tMap, vUv + uPx * vec2( -1.0, -1.0 ) ).rgb + texture2D( tMap, vUv + uPx * vec2( 1.0, -1.0 ) ).rgb + texture2D( tMap, vUv + uPx * vec2( -1.0, 1.0 ) ).rgb + texture2D( tMap, vUv + uPx * vec2( 1.0, 1.0 ) ).rgb;
	gl_FragColor = vec4( c / 8.0, 1.0 );
}`;
// a wide tent over the smaller level, plus this level
const UPADD = /* glsl */`
uniform sampler2D tMap; uniform sampler2D tAdd; uniform vec2 uPx; varying vec2 vUv;
void main(){
	vec3 c = texture2D( tMap, vUv + uPx * vec2( -1.0, 0.0 ) ).rgb + texture2D( tMap, vUv + uPx * vec2( 1.0, 0.0 ) ).rgb + texture2D( tMap, vUv + uPx * vec2( 0.0, -1.0 ) ).rgb + texture2D( tMap, vUv + uPx * vec2( 0.0, 1.0 ) ).rgb;
	c = c * 2.0 + texture2D( tMap, vUv + uPx * vec2( -1.0, -1.0 ) ).rgb + texture2D( tMap, vUv + uPx * vec2( 1.0, -1.0 ) ).rgb + texture2D( tMap, vUv + uPx * vec2( -1.0, 1.0 ) ).rgb + texture2D( tMap, vUv + uPx * vec2( 1.0, 1.0 ) ).rgb;
	gl_FragColor = vec4( c / 12.0 + texture2D( tAdd, vUv ).rgb, 1.0 );
}`;
const FINISH = /* glsl */`
uniform sampler2D tMap; uniform sampler2D tBloom; uniform vec2 uPx; uniform float uFocus, uBlur, uBloom, uVig, uKnee; varying vec2 vUv;
vec3 shoulder( vec3 c ) {      // under uKnee: exactly as painted. Over it: roll off toward white, hue kept
	float p = max( c.r, max( c.g, c.b ) );
	if ( p <= uKnee ) return c;
	float d = 1.0 - uKnee, np = 1.0 - d * d / ( p + d - uKnee );
	c *= np / p;
	return mix( c, vec3( np ), 1.0 - 1.0 / ( 0.12 * ( p - np ) + 1.0 ) );
}
void main(){
	vec3 c;
	#ifdef TILT
	float d = vUv.y - uFocus;
	float amt = ( d > 0.0 ? smoothstep( 0.24, 0.5, d ) : smoothstep( 0.34, 0.5, -d ) * 0.6 ) * uBlur;   // 0 in the band you play in
	if ( amt > 0.001 ) {
		vec2 r = uPx * amt * 3.2;
		c = texture2D( tMap, vUv ).rgb * 0.2;
		c += ( texture2D( tMap, vUv + r * vec2( 0.95, 0.31 ) ).rgb + texture2D( tMap, vUv + r * vec2( -0.95, -0.31 ) ).rgb + texture2D( tMap, vUv + r * vec2( 0.31, -0.95 ) ).rgb + texture2D( tMap, vUv + r * vec2( -0.31, 0.95 ) ).rgb ) * 0.1;
		c += ( texture2D( tMap, vUv + r * vec2( 0.59, 0.81 ) * 0.5 ).rgb + texture2D( tMap, vUv + r * vec2( -0.59, -0.81 ) * 0.5 ).rgb + texture2D( tMap, vUv + r * vec2( 0.81, -0.59 ) * 0.5 ).rgb + texture2D( tMap, vUv + r * vec2( -0.81, 0.59 ) * 0.5 ).rgb ) * 0.1;
	} else c = texture2D( tMap, vUv ).rgb;
	#else
	c = texture2D( tMap, vUv ).rgb;
	#endif
	#ifdef BLOOM
	c += texture2D( tBloom, vUv ).rgb * uBloom;
	#endif
	c = shoulder( c );
	vec2 q = vUv - 0.5; float v = smoothstep( 0.42, 0.95, length( q * vec2( 1.0, 0.82 ) ) );
	c *= mix( vec3( 1.0 ), vec3( 0.80, 0.76, 0.90 ), v * uVig );                                         // a cool, gentle vignette
	gl_FragColor = vec4( c, 1.0 );
	#include <colorspace_fragment>
	gl_FragColor.rgb += ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) / 255.0;   // dither: no bands in the sky
}`;

/**
 * Build the pass for `renderer`, or null when it is off for this tier / URL / GPU.
 * render(scene, camera, { tilt }) draws one frame and returns the world pass's { calls, triangles } and the frame's
 * `total` draw calls. resize() after the canvas changes size.
 */
export function createPipeline(renderer) {
  if (!PIPE.on) return null;
  if (!renderer.capabilities.isWebGL2 || !renderer.extensions.has('EXT_color_buffer_float')) return null;   // no HDR target: draw straight to the screen
  const high = Q.tier === 'high';
  const LEVELS = high ? 4 : 3;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const sceneRT = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true });
  const small = (i) => new THREE.WebGLRenderTarget(Math.max(2, size.x >> (i + 1)), Math.max(2, size.y >> (i + 1)), { type: THREE.HalfFloatType, depthBuffer: false });
  const down = Array.from({ length: LEVELS }, (_, i) => small(i));
  const up = Array.from({ length: LEVELS - 1 }, (_, i) => small(i));
  const px = (rt) => new THREE.Vector2(1 / rt.width, 1 / rt.height);

  const bright = pass(BRIGHT, { tMap: { value: sceneRT.texture }, uPx: { value: px(sceneRT) }, uAt: { value: PIPE.bloomAt }, uKnee: { value: PIPE.bloomKnee } });
  const downM = pass(DOWN, { tMap: { value: null }, uPx: { value: new THREE.Vector2() } });
  const upM = pass(UPADD, { tMap: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() } });
  const mkFinish = (bloom, tilt) => pass(FINISH, {
    tMap: { value: sceneRT.texture }, tBloom: { value: up[0].texture }, uPx: { value: px(sceneRT) }, uFocus: { value: 0.47 }, uBlur: { value: 1 },
    uBloom: { value: PIPE.bloom }, uVig: { value: high ? 0.55 : 0.4 }, uKnee: { value: PIPE.shoulder },
  }, { ...(bloom ? { BLOOM: '' } : {}), ...(tilt ? { TILT: '' } : {}) });
  const finishFull = mkFinish(true, GFX.lens), finishFlat = mkFinish(true, false), finishLean = mkFinish(false, false);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bright); quad.frustumCulled = false;
  const fs = new THREE.Scene(); fs.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const draw = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(fs, cam); };

  // 0 = everything · 1 = no bloom, no tilt-shift · 2 = off (straight to the screen)
  let level = 0, acc = 0, n = 0, slow = 0, last = 0, fps = 60;
  function pace() {
    const now = performance.now(), dt = now - last; last = now;
    if (dt <= 0 || dt > 250 || document.hidden) return;            // a hidden or stalled tab says nothing about the GPU
    acc += dt; n++;
    if (acc < 2000) return;
    fps = (n * 1000) / acc; acc = 0; n = 0;
    if (PIPE.locked || level >= 2) return;
    if (fps < 42) { if (++slow >= 2) { slow = 0; level++; } } else slow = 0;
  }

  return {
    get level() { return level; },
    get fps() { return Math.round(fps); },
    resize() {
      renderer.getDrawingBufferSize(size); sceneRT.setSize(size.x, size.y);
      [down, up].forEach((list) => list.forEach((rt, i) => rt.setSize(Math.max(2, size.x >> (i + 1)), Math.max(2, size.y >> (i + 1)))));
      bright.uniforms.uPx.value.copy(px(sceneRT));
      for (const f of [finishFull, finishFlat, finishLean]) f.uniforms.uPx.value.copy(px(sceneRT));
    },
    render(scene, camera, o = {}) {
      pace();
      if (level >= 2) { renderer.setRenderTarget(null); renderer.render(scene, camera); return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, total: renderer.info.render.calls }; }
      renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
      const stats = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      if (level === 0) {
        draw(bright, down[0]);
        for (let i = 1; i < LEVELS; i++) { downM.uniforms.tMap.value = down[i - 1].texture; downM.uniforms.uPx.value.copy(px(down[i - 1])); draw(downM, down[i]); }
        for (let i = LEVELS - 2; i >= 0; i--) {
          const src = i === LEVELS - 2 ? down[i + 1] : up[i + 1];
          upM.uniforms.tMap.value = src.texture; upM.uniforms.tAdd.value = down[i].texture; upM.uniforms.uPx.value.copy(px(src)); draw(upM, up[i]);
        }
      }
      draw(level === 0 ? (o.tilt === false ? finishFlat : finishFull) : finishLean, null);
      stats.total = renderer.info.render.calls;
      return stats;
    },
  };
}
