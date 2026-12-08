// The "soft toy" render recipe (docs/design/13-GRAPHICS-QUALITY.md). One place decides what each quality tier
// gets, and holds the few numbers the recipe is tuned with, so rolling it out to another area is a matter of
// calling the same helpers, not copying shader text.
//
//   LOW    : the soft tinted toon ramp only (a texture swap: free). No shader patch, no shadow map, no extras.
//   MEDIUM : + the soft-toy shader (rim sheen, a soft highlight dab, tinted cast shadows, leaf sway),
//            + contact shadows, + softer sun shadow, + a breath of distance haze.
//   HIGH   : + a 2048 shadow map, a finer ground texture, and the diorama lens (tilt-shift blur + vignette).
//
// `?gfx=0` turns the whole recipe off (the look before the study) so before/after pictures come from one build.
import * as THREE from 'three';
import { Q } from './quality.js';

const sp = new URLSearchParams(location.search);
const OFF = sp.get('gfx') === '0';
const LENS = sp.get('lens');   // ?lens=0 / ?lens=1 forces the diorama lens off / on (default: HIGH only)

export const GFX = {
  /** The recipe is on at all (false = the classic 3-step look). */
  get on() { return !OFF; },
  /** The shader-level part: MEDIUM and HIGH. */
  get soft() { return !OFF && Q.tier !== 'low'; },
  /** The post pass: HIGH only. */
  get lens() { return !OFF && Q.tier !== 'low' && (LENS === '1' || (LENS !== '0' && Q.tier === 'high')); },
  // ---- the numbers ----
  ramp: { shade: [150, 141, 178], mid: [218, 213, 228], lit: [255, 255, 255] },   // classic: 150 / 215 / 255 gray
  shadowTint: new THREE.Color(0.93, 0.86, 1.0),     // what a cast shadow is multiplied by (a cool violet, not gray)
  shadowStrength: 0.72,                             // 1 = the sun is fully blocked
  rim: new THREE.Color(1.0, 0.97, 0.9),             // the sheen on edges that turn away from the camera
  rimStrength: 0.34,
  spec: 0.42,                                       // the soft highlight dab on rounded tops
  haze: { color: '#d9f4ff', near: 62, far: 330 },   // distance haze: 0 at the player, ~8% at the far rim
};

/** Uniforms every soft-toy material shares (one object each, so a tweak reaches all of them). */
export const toyUniforms = {
  uToyTime: { value: 0 },
  uToyShade: { value: GFX.shadowTint },
  uToyRim: { value: GFX.rim.clone().multiplyScalar(GFX.rimStrength) },
  uToySpec: { value: GFX.spec },
  uToySun: { value: 1.55 },
};

const PARS = /* glsl */`
varying vec3 vViewPosition;
struct ToonMaterial { vec3 diffuseColor; };
uniform vec3 uToyShade; uniform vec3 uToyRim; uniform float uToySpec; uniform float uToySun;
float toyLit = 0.0; float toyGloss = 0.0;
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	float sun = clamp( directLight.color.g / uToySun, 0.0, 1.0 );   // 0 inside a cast shadow
	toyLit = max( toyLit, sun );
	vec3 h = normalize( directLight.direction + geometryViewDir );
	float nh = max( dot( geometryNormal, h ), 0.0 );
	toyGloss += sun * ( pow( nh, 26.0 ) * 0.55 + smoothstep( 0.972, 0.992, nh ) * 0.45 );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon
`;
const OUT = /* glsl */`
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	{
		float lit = clamp( toyLit, 0.0, 1.0 );
		outgoingLight *= mix( uToyShade, vec3( 1.0 ), lit );
		float fr = pow( 1.0 - clamp( dot( normal, geometryViewDir ), 0.0, 1.0 ), 3.0 );
		outgoingLight += ( uToyRim * fr + vec3( uToySpec * toyGloss ) ) * ( 0.3 + 0.7 * lit ) * ( 0.35 + 0.65 * diffuseColor.rgb );
	}
`;
// leaf sway: vertices flagged aSway (tree crowns, flags) drift a little, phased by where they stand
const SWAY_PARS = /* glsl */`
attribute float aSway; uniform float uToyTime;
`;
const SWAY = /* glsl */`
	#include <begin_vertex>
	{
		float ph = uToyTime * 1.25 + position.x * 0.37 + position.z * 0.29;
		transformed.x += aSway * sin( ph ) * 0.11;
		transformed.z += aSway * cos( ph * 0.8 ) * 0.07;
		transformed.y += aSway * sin( ph * 1.7 ) * 0.03;
	}
`;

/** Turn a MeshToonMaterial into a soft-toy material (no-op when the recipe is off for this tier). */
export function softToy(m, { sway = false } = {}) {
  if (!GFX.soft || !m.isMeshToonMaterial) return m;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, toyUniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_toon_pars_fragment>', PARS)
      .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', OUT);
    if (sway) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + SWAY_PARS).replace('#include <begin_vertex>', SWAY);
  };
  m.customProgramCacheKey = () => 'softToy2' + (sway ? 's' : '');
  return m;
}

/** The toon ramp as RGBA bytes: soft shoulders and a cool shade step (recipe on), or the classic 3 hard steps. */
export function rampData() {
  if (!GFX.on) { const d = []; for (const v of [150, 215, 255]) d.push(v, v, v, 255); return { data: new Uint8Array(d), width: 3, linear: false }; }
  const N = 128, d = new Uint8Array(N * 4), { shade, mid, lit } = GFX.ramp;
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < N; i++) {
    const nl = (i + 0.5) / N * 2 - 1;                       // N·L; the classic steps change at −1/3 and +1/3
    const a = ss(-0.47, -0.2, nl), b = ss(0.16, 0.46, nl);
    for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round((shade[c] + (mid[c] - shade[c]) * a) * (1 - b) + lit[c] * b);
    d[i * 4 + 3] = 255;
  }
  return { data: d, width: N, linear: true };
}

/** Scene-level part of the recipe: softer, tinted sun shadow + distance haze. Call once per world scene. */
export function dressScene(scene, sun) {
  if (!GFX.soft) return;
  toyUniforms.uToySun.value = sun.intensity;
  if (sun.castShadow) {
    sun.shadow.intensity = GFX.shadowStrength;
    sun.shadow.radius = Q.tier === 'high' ? 3.2 : 2.2;       // PCF taps spread over this many texels
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.06;
  }
  scene.fog = new THREE.Fog(GFX.haze.color, GFX.haze.near, GFX.haze.far);
}

// ---------------------------------------------------------------- the diorama lens (HIGH)
// One full-screen pass after the world is drawn: a tilt-shift blur that grows toward the top and bottom of the
// picture (the middle band, where you walk, stays sharp), and a soft vignette. Drawn into an MSAA half-float
// target so edges stay smooth and colors do not band.
export function makeLens(renderer) {
  if (!GFX.lens) return null;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true });
  const mat = new THREE.ShaderMaterial({
    uniforms: { tMap: { value: rt.texture }, uPx: { value: new THREE.Vector2(1 / size.x, 1 / size.y) }, uFocus: { value: 0.47 }, uBlur: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tMap; uniform vec2 uPx; uniform float uFocus, uBlur; varying vec2 vUv;
      void main(){
        float d = vUv.y - uFocus;
        float amt = ( d > 0.0 ? smoothstep(0.24, 0.5, d) : smoothstep(0.34, 0.5, -d) * 0.6 ) * uBlur;   // 0 in the band you play in
        vec2 r = uPx * amt * 3.2;
        vec3 c = texture2D(tMap, vUv).rgb * 0.2;
        c += texture2D(tMap, vUv + r * vec2( 0.95,  0.31)).rgb * 0.1;
        c += texture2D(tMap, vUv + r * vec2(-0.95, -0.31)).rgb * 0.1;
        c += texture2D(tMap, vUv + r * vec2( 0.31, -0.95)).rgb * 0.1;
        c += texture2D(tMap, vUv + r * vec2(-0.31,  0.95)).rgb * 0.1;
        c += texture2D(tMap, vUv + r * vec2( 0.59,  0.81) * 0.5).rgb * 0.1;
        c += texture2D(tMap, vUv + r * vec2(-0.59, -0.81) * 0.5).rgb * 0.1;
        c += texture2D(tMap, vUv + r * vec2( 0.81, -0.59) * 0.5).rgb * 0.1;
        c += texture2D(tMap, vUv + r * vec2(-0.81,  0.59) * 0.5).rgb * 0.1;
        vec2 q = vUv - 0.5; float v = smoothstep(0.42, 0.95, length(q * vec2(1.0, 0.82)));
        c *= mix(vec3(1.0), vec3(0.80, 0.76, 0.90), v * 0.55);    // a cool, gentle vignette
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    resize() { renderer.getDrawingBufferSize(size); rt.setSize(size.x, size.y); mat.uniforms.uPx.value.set(1 / size.x, 1 / size.y); },
    /** Draw `world` through the lens. Returns the world pass's { calls, triangles }. */
    render(world, camera) {
      renderer.setRenderTarget(rt); renderer.render(world, camera);
      const stats = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      renderer.setRenderTarget(null); renderer.render(scene, cam);
      return stats;
    },
  };
}
