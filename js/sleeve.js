// A black cotton sleeve from the wrist to off screen, folded in the shader.
import * as THREE from 'three';
import { NOISE } from './noise.glsl.js';
const PART = /* glsl */`
uniform vec3 uP0,uP1,uP2,uSide,uSide2; uniform float uLen,uEl;
float ridge(float n){ n=1.-abs(2.*n-1.); return n*n; }
float folds(float s,float th){ vec2 a=vec2(cos(th),sin(th)); float tw=th+s*3.;
  float n1=ridge(vnoise(vec2(s*26.+a.x*1.4,a.y*1.7+tw*.35+9.))), n2=ridge(vnoise(vec2(s*52.+a.y*1.9+4.,a.x*2.3+3.)));
  float bunch=exp(-pow((s-.075)/.05,2.)), elbow=exp(-pow((s-uEl)/.075,2.));
  float ring=sin(s*(150.+30.*a.x)+2.6*vnoise(vec2(a.x*1.6+5.,a.y*1.6+s*20.)))*.5+.5;
  return n1*(.0055+.007*elbow+.003*bunch)+n2*(.0022+.002*bunch)+ring*bunch*.0042+(vnoise(vec2(s*9.,a.x*1.2+a.y))-.5)*.010; }
float rad(float s,float th){ float cuff=1.-smoothstep(.040,.050,s); float r=mix(.0385,.053,smoothstep(.05,.36,s)); r+=folds(s,th)*smoothstep(.036,.07,s);
  float rib=.0358+.0009*sin(th*34.)+.0016*sin(clamp(s/.040,0.,1.)*3.1416); r=mix(r,rib,cuff); return r; }
vec3 bez(float t){ float s=t*uLen; vec3 a=normalize(uP1-uP0),b=normalize(uP2-uP1); const float c=.085; if(s<uEl-c) return uP0+a*s; if(s>uEl+c) return uP1+b*(s-uEl); float u=(s-uEl+c)/(2.*c); vec3 A=uP1-a*c,B=uP1+b*c; return mix(mix(A,uP1,u),mix(uP1,B,u),u); }
vec3 surf(float t,float th,float in0){ vec3 c=bez(t),T=normalize(bez(t+.004)-bez(t-.004)); float s=t*uLen; vec3 S=mix(uSide,uSide2,smoothstep(uEl-.085,uEl+.085,s)); vec3 N=normalize(S-T*dot(S,T)),B=cross(T,N); float r=rad(s,th)-in0; return c+N*cos(th)*r*1.04+B*sin(th)*r*.92; }
`;
export class Sleeve {
  constructor(group) {
    const NU = 150, NT = 72, P = [], I = []; const us = [[0.012, .0052], [.006, .0048], [.0, .0038], [-.001, .0016], [.0004, 0]]; for (let i = 0; i <= NU; i++) us.push([Math.pow(i / NU, 1.45) * .999 + .001, 0]);
    us.forEach(([u, inn]) => { for (let j = 0; j <= NT; j++) P.push(u, j / NT * Math.PI * 2, inn); }); for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < NT; j++) { const a = i * (NT + 1) + j, b = a + 1, c = a + NT + 1, d = c + 1; I.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    this.u = { uP0: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uP2: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector3(1, 0, 0) }, uSide2: { value: new THREE.Vector3(1, 0, 0) }, uEl: { value: .23 }, uLen: { value: .8 }, uFade: { value: 0 } };
    // an arm is only so long: seen from far back it fades out past the elbow instead of reaching for the camera
    const FADE = 'if(uFade>.001){ float a=1.-uFade*smoothstep(.40,.97,vSl.x/uLen); if(a<fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*.98+.01) discard; }\n';
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x1b1c1f, roughness: .96, sheen: .5, sheenRoughness: .6, sheenColor: new THREE.Color(.30, .31, .34), side: THREE.DoubleSide, specularIntensity: .3 });
    const vert = sh => { Object.assign(sh.uniforms, this.u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + NOISE + PART + '\nvarying vec2 vSl;').replace('#include <begin_vertex>', 'vec3 transformed=surf(position.x,position.y,position.z); vSl=vec2(position.x*uLen,position.y);'); };
    mat.onBeforeCompile = sh => { vert(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `vec3 s0=surf(position.x,position.y,position.z),su=surf(position.x+.0016/uLen,position.y,position.z)-s0,sv=surf(position.x,position.y+.02,position.z)-s0; vec3 objectNormal=normalize(cross(sv,su));`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE + 'varying vec2 vSl; uniform float uFade,uLen;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FADE)
        .replace('#include <map_fragment>', `vec2 q=vec2(vSl.x*1000.,vSl.y*46.); float px=length(fwidth(q)); float knit=(.5+.5*sin(q.x*3.4+sin(q.y*4.2)*.9))*(.5+.5*sin(q.y*4.2)); float fz=fbm(q*.23)*.6+vnoise(q*2.1)*.4; diffuseColor.rgb*=mix(1.,.62+.8*knit,exp(-px*1.6))*(.72+.55*fz);
          float sp=smoothstep(.86,.90,vnoise(q*.16+31.)*.55+vnoise(q*.6)*.5)*step(60.,q.x); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.55,.53,.5),vec3(.16,.45,.5),step(.5,vnoise(q*.05+3.))),sp*.5*exp(-px*.9));`)
        .replace('#include <normal_fragment_maps>', `vec2 gq=vec2(vnoise(q*.55+vec2(.3,0.))-vnoise(q*.55-vec2(.3,0.)),vnoise(q*.55+vec2(0.,.3))-vnoise(q*.55-vec2(0.,.3))); vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition); vec2 qx=dFdx(q),qy=dFdy(q); float bx=dot(gq,qx),by=dot(gq,qy); vec3 r1=cross(dpy,normal),r2=cross(normal,dpx); float det=dot(dpx,r1); vec3 sg=sign(det)*(bx*r1+by*r2); normal=normalize(abs(det)*normal-.00035*sg);`); };
    const m = this.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.customDepthMaterial.onBeforeCompile = sh => { vert(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSl; uniform float uFade,uLen;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FADE); }; group.add(m);
  }
  update(W, dir, S, HQ) {
    const L = W.distanceTo(S), k = THREE.MathUtils.smoothstep(L, 1.35, 1.8); this.u.uFade.value = k; if (k > 0) S = S.clone().sub(W).multiplyScalar(THREE.MathUtils.lerp(1, .74 / L, k)).add(W);
    const u = this.u, a = u.uP0.value.copy(W).addScaledVector(dir, .034), e = u.uP1.value.copy(W).addScaledVector(dir, .262); u.uP2.value.copy(S); u.uEl.value = a.distanceTo(e); u.uLen.value = Math.max(.42, u.uEl.value + e.distanceTo(S));
    const x = u.uSide.value.set(1, 0, 0).applyQuaternion(HQ); x.addScaledVector(dir, -x.dot(dir)).normalize(); u.uSide2.value.copy(x).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(dir, S.clone().sub(e).normalize()));
  }
}
