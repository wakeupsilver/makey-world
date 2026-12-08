// Custom materials. All spread `shared` into their uniforms, so writing shared.uTime once per frame drives them all.
// Forked from the 1derworld engine: vortex (the washer windows) and suds are kept; the Great Loop ribbon is new.
// The night look's sky dome, floor, water and final post pass were retired with the night look (polish pass).
import * as THREE from 'three';
import { C } from './palette.js';
import { Q } from './quality.js';

export const shared = {
  uTime: { value: 0 },
  uBeat: { value: 0 },      // 1 on each music beat, fast decay
  uPlayer: { value: new THREE.Vector3() },
};

const HASH = /* glsl */`
float hash(float n){ return fract(sin(n)*43758.5453123); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x), mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.03; a*=.5; } return v; }
`;
const VS_UV = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/** Swirling portal disc. uDim 1 = locked (dark, slow). */
export function vortexMaterial(color, color2 = C.amber) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uColor2: { value: new THREE.Color(color2) }, uHover: { value: 0 }, uDim: { value: 0 }, uSeed: { value: Math.random() * 100 } },
    vertexShader: VS_UV,
    fragmentShader: HASH + /* glsl */`
      uniform vec3 uColor,uColor2; uniform float uHover,uTime,uSeed,uBeat,uDim; varying vec2 vUv;
      void main(){
        vec2 p = vUv*2.0-1.0; float r = length(p); if (r>1.0) discard;
        float a = atan(p.y,p.x);
        float t = uTime*(0.6+uHover*1.2)*(1.0-uDim*0.85);
        float swirl = a + 3.0/(r+0.25) - t*2.0;
        float n = ${Q.tier === 'low' ? 'noise(vec2(swirl*1.3, r*4.0 - t*1.5) + uSeed)' : 'fbm(vec2(swirl*1.3, r*4.0 - t*1.5) + uSeed)'};
        float arms = 0.5+0.5*sin(swirl*5.0 + n*6.0);
        vec3 c = mix(vec3(0.05,0.0,0.12), uColor, smoothstep(0.2,0.9,arms*n*1.6));
        c = mix(c, uColor2, pow(n,3.0)*1.4);
        c += uColor * pow(1.0-r, 3.0) * 1.2;
        c += uColor*smoothstep(0.8,1.0,r)*(1.5+uBeat);
        c = mix(c, vec3(0.06,0.04,0.1) + c*0.12, uDim);
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/** Washer window: spinning suds with a sock and a taco tumbling. */
export function sudsMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uSpin: { value: 1 } },
    vertexShader: VS_UV,
    fragmentShader: HASH + /* glsl */`
      uniform float uTime,uSpin; varying vec2 vUv;
      void main(){
        vec2 p = vUv*2.0-1.0; float r=length(p); if(r>1.0) discard;
        float a = atan(p.y,p.x) + uTime*uSpin*3.0;
        vec2 q = vec2(cos(a),sin(a))*r;
        float n = noise(q*3.0 + uTime*0.3);
        vec3 c = mix(vec3(0.15,0.05,0.4), vec3(0.3,0.75,0.9), n);
        float foam = smoothstep(0.55,0.75, noise(q*6.0 - uTime*0.5)) * smoothstep(0.2,1.0,r);
        c = mix(c, vec3(1.0), foam);
        vec2 s1 = vec2(cos(-uTime*uSpin*3.0), sin(-uTime*uSpin*3.0))*0.45 - p;
        c = mix(c, vec3(1.0,0.42,0.69), smoothstep(0.17,0.14,length(s1*vec2(1.0,2.0))));
        vec2 s2 = vec2(cos(-uTime*uSpin*3.0+3.0), sin(-uTime*uSpin*3.0+3.0))*0.5 - p;
        c = mix(c, vec3(1.0,0.75,0.0), smoothstep(0.16,0.13,length(s2*vec2(2.0,1.0))));
        c += pow(1.0-r,2.0)*0.6*vec3(1.0,0.9,1.0);
        gl_FragColor = vec4(c*1.2, 1.0);
      }`,
    toneMapped: false,
  });
}

/**
 * The Great Loop ribbon: one mesh, per-vertex `aSeg` (segment index) and `aU` (0..1 along that segment),
 * `aD` (meters along the whole ribbon). uState[i]: 0 locked, 1 next, 2 lit. uLight[i]: 0..1 light-up sweep.
 * Not color-only: locked = dull copper with GAPS (broken), next = moving CHEVRONS, lit = solid bright + flowing.
 */
export function loopMaterial(accent, n = 11) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uState: { value: new Array(n).fill(0) }, uLight: { value: new Array(n).fill(0) }, cLit: { value: new THREE.Color(accent) }, cNext: { value: new THREE.Color('#ffd98a') }, cCopper: { value: new THREE.Color('#6a4024') } },
    vertexShader: `attribute float aSeg; attribute float aU; attribute float aD; varying float vSeg; varying float vU; varying float vD; varying float vX;
      void main(){ vSeg=aSeg; vU=aU; vD=aD; vX=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */`
      uniform float uState[${n}]; uniform float uLight[${n}]; uniform float uTime,uBeat; uniform vec3 cLit,cNext,cCopper;
      varying float vSeg; varying float vU; varying float vD; varying float vX;
      void main(){
        int i=int(vSeg+0.5); float st=0.0; float li=0.0;
        for(int k=0;k<${n};k++){ if(k==i){ st=uState[k]; li=uLight[k]; } }
        float edge=smoothstep(0.0,0.12,vX)*smoothstep(1.0,0.88,vX);
        float core=1.0-abs(vX-0.5)*2.0;
        vec3 c; float a=1.0;
        if(st>1.5 && vU<=li+0.001){
          float flow=0.5+0.5*sin(vD*1.2-uTime*6.0);
          c=cLit*(0.8+0.7*core+0.5*flow+uBeat*0.3);
        } else if(st>0.5 || (st>1.5)){
          float chev=fract(vD*0.5 - abs(vX-0.5)*0.8 - uTime*0.9);
          float on=step(0.55,chev);
          float pulse=0.55+0.45*sin(uTime*3.0);
          c=mix(cCopper*1.2, cNext*(0.9+pulse*0.6), on*edge);
        } else {
          float gap=step(0.82,fract(vD*0.35));
          if(gap>0.5) discard;
          c=cCopper*(0.55+0.35*core);
        }
        gl_FragColor=vec4(c*edge+cCopper*0.2*(1.0-edge),a);
      }`,
    toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}
