// The "soft toy" recipe's numbers and shader text (docs/design/13-GRAPHICS-QUALITY.md), with NO imports, so the 3D
// world (engine/gfx.js, through the page's import map) and the 2.5D lesson-game stage (play/kit/stage25d.js, which
// loads three.js by path) share one source of truth. Change a number here and both looks move together.

export const RECIPE = {
  ramp: { shade: [150, 141, 178], mid: [218, 213, 228], lit: [255, 255, 255] },   // classic: 150 / 215 / 255 gray
  shadowTint: [0.93, 0.86, 1.0],        // what a cast shadow is multiplied by (a cool violet, not gray)
  shadowStrength: 0.72,                 // 1 = the sun is fully blocked
  rim: [1.0, 0.97, 0.9],                // the sheen on edges that turn away from the camera
  rimStrength: 0.34,
  spec: 0.42,                           // the soft highlight dab on rounded tops
  haze: { color: '#d9f4ff', near: 62, far: 330 },   // distance haze (world units of the 3D world)
  contact: [58, 32, 92],                // the ink of a contact shadow (a deep violet, not gray)
  sunGlow: [[0, 'rgba(255,252,224,.6)'], [0.35, 'rgba(255,250,230,.2)'], [1, 'rgba(255,255,255,0)']],   // sky: warm glow, upper left
};

/** The toon ramp as RGBA bytes: soft shoulders and a cool shade step (on), or the classic 3 hard gray steps. */
export function rampBytes(on = true) {
  if (!on) { const d = []; for (const v of [150, 215, 255]) d.push(v, v, v, 255); return { data: new Uint8Array(d), width: 3, linear: false }; }
  const N = 128, d = new Uint8Array(N * 4), { shade, mid, lit } = RECIPE.ramp;
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < N; i++) {
    const nl = (i + 0.5) / N * 2 - 1;                       // N·L; the classic steps change at −1/3 and +1/3
    const a = ss(-0.47, -0.2, nl), b = ss(0.16, 0.46, nl);
    for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round((shade[c] + (mid[c] - shade[c]) * a) * (1 - b) + lit[c] * b);
    d[i * 4 + 3] = 255;
  }
  return { data: d, width: N, linear: true };
}

// ---- the soft-toy patch for THREE.MeshToonMaterial (r170 shader chunks) ----
/** Replaces `#include <lights_toon_pars_fragment>`. */
export const TOY_PARS = /* glsl */`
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
/** The line TOY_OUT replaces in the toon fragment shader. */
export const TOY_OUT_FIND = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';
export const TOY_OUT = /* glsl */`
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	{
		float lit = clamp( toyLit, 0.0, 1.0 );
		outgoingLight *= mix( uToyShade, vec3( 1.0 ), lit );
		float fr = pow( 1.0 - clamp( dot( normal, geometryViewDir ), 0.0, 1.0 ), 3.0 );
		outgoingLight += ( uToyRim * fr + vec3( uToySpec * toyGloss ) ) * ( 0.3 + 0.7 * lit ) * ( 0.35 + 0.65 * diffuseColor.rgb );
	}
`;
/** Patch a compiled toon shader in place (call from material.onBeforeCompile after adding the uToy* uniforms). */
export function patchToon(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_toon_pars_fragment>', TOY_PARS).replace(TOY_OUT_FIND, TOY_OUT);
}
