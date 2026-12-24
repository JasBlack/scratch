// The gallery: one closed room, modelled and lit offline. What the sky does (daylight through the frosted glass, bounced
// round the room) is baked: into tex/gallery_light.webp for the big faces, into the vertices for pipes, rails and frames.
// The key light and its shadows are live. The surfaces are drawn here from where they are in the room, so they need no UVs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { NOISE } from './noise.glsl.js';
import { MM_W, MM_H, WALL_Y } from './space.js';

export const ROOM = { x: 5.9, z: 9.6, h: 4.8 };
const LIGHT = 2.0333; // brightest value in the light map (radiance of a white face), written by the bake

const PARS = /* glsl */`
varying vec3 vRp,vRn,vRl; varying vec2 vRu; uniform sampler2D uLight,uTxA,uTxN,uPano; uniform float uGain; uniform vec3 uSunDir; uniform vec4 uBalls[5];
vec3 rP; float rRough;
#define SPLIT(p,n) (abs((n).y)>.6?(p).xz:abs((n).x)>.6?(p).zy:(p).xy)
// how much of the key light gets here: it comes through the rooflights and the high windows, so it thins out to the right and to the back
float keyAt(vec3 p){ float s=max(0.,4.3-p.y)/max(uSunDir.y,.2); vec2 q=p.xz+uSunDir.xz*s; float k=(1.-.72*smoothstep(2.4,5.6,q.x))*(1.-.55*smoothstep(7.,11.5,q.y)); k*=.93+.07*cos(6.2832*(q.y-1.1)/2.4)*smoothstep(4.6,1.5,p.y)*(1.-.5*smoothstep(1.,3.,s)); return mix(1.,k,smoothstep(.1,1.6,p.z)); }
`;
const FLOOR = /* glsl */`
uniform sampler2D uState,uTable; uniform sampler2DArray uSmall; uniform vec2 uDims; uniform vec4 uPic; uniform float uN;
// what the polished floor mirrors: the room as a box with its picture on the walls, the paint as it is now, the sculptures as soft balls
vec3 mirror(vec3 p,vec3 r,float ro){ vec3 a=vec3(-5.9,0.,-.05),b=vec3(5.9,4.8,9.6),t3=max((a-p)/r,(b-p)/r); float t=min(t3.x,min(t3.y,t3.z)); vec3 h=p+r*t,d=h-vec3(0.,1.7,4.8); float w=t*ro*ro*2.2+.01, lod=log2(1.+w/length(d)*163.); d=normalize(d);
  vec3 c=textureLod(uPano,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5),lod).rgb;
  if(h.z<0.&&t==t3.z){ vec2 q=(h.xy-uPic.xy)/uPic.zw, e=.5-abs(q-.5); float in_=smoothstep(-w,w,min(e.x*uPic.z,e.y*uPic.w)); if(in_>0.){ vec3 k=vec3(0.); for(int i=-2;i<=2;i++){ vec2 g=clamp(q+vec2(float(i)*w*.55,float(i&1)*w*.4)/uPic.zw,.002,.998); float s=texelFetch(uState,ivec2(g*uDims),0).g; k+=s>0.?pow(texture(uSmall,vec3(g,floor(texelFetch(uTable,ivec2(int(min(floor(s),uN-1.)),0),0).r*255.+.5))).rgb,vec3(2.2)):vec3(.55); } k*=.2; c=mix(c,k*.92,in_); } }
  for(int i=0;i<5;i++){ vec4 o=uBalls[i]; if(o.w<=0.) continue; float m=dot(o.xyz-p,r); if(m<0.) continue; float q=length(p+r*m-o.xyz), s=m*ro*ro*1.5+.12; c=mix(c,vec3(.20,.195,.19),.85*smoothstep(o.w+s*.5,o.w-s,q)); }
  return c; }
`;
// the surfaces. rP is the place in the room; out come the colour, the roughness and the normal
const LOOK = {
  wall: `vec2 q=SPLIT(rP,rN); float m=smoothstep(.35,.65,vnoise(q*.55+3.)); vec2 q2=vec2(-q.y,q.x)*.29+.37; vec3 c=mix(texture2D(uTxA,q*.40).rgb,texture2D(uTxA,q2).rgb,m); vec3 nt=mix(texture2D(uTxN,q*.40).xyz,texture2D(uTxN,q2).xyz,m)-mix(texture2D(uTxN,q*.40,5.).xyz,texture2D(uTxN,q2,5.).xyz,m); nt*=.85;
    c=mix(vec3(dot(c,vec3(.33))),c,.35)*vec3(.992,.996,1.)*1.13*(.97+.05*fbm(q*.8+5.)); float up=abs(rN.y)<.5?rP.y:9., st=vnoise(q*vec2(3.7,46.)+7.)*vnoise(q*vec2(1.3,5.)+1.); c*=1.-.14*smoothstep(.16,.0,up+.08*fbm(q*vec2(3.,.5)))*(.4+.6*vnoise(q*vec2(5.,2.))); c*=1.-.07*smoothstep(.40,.62,st)*smoothstep(.55,.1,abs(up-.22)); rRough=.86;`,
  board: `vec2 q=SPLIT(rP,rN); if(abs(rN.y)<.6&&rP.y>4.3) q=q.yx; vec3 c=texture2D(uTxA,q/2.6).rgb, nt=texture2D(uTxN,q/2.6).xyz*2.-1.; c*=.86+.32*fbm(q*.55+2.); c=mix(c,vec3(dot(c,vec3(.33))),.35); c*=1.-.25*smoothstep(.35,0.,rP.y); nt.xy*=.8; rRough=.8;`,
  floor: `vec2 q=rP.xz; float m=smoothstep(.3,.7,vnoise(q*.42+9.)); vec2 q2=vec2(-q.y,q.x)*.23+.61; vec3 c=mix(texture2D(uTxA,q*.31).rgb,texture2D(uTxA,q2).rgb,m), nt=vec3(0.,0.,1.); float big=fbm(q*.55+20.); c=mix(c,vec3(.19),.35)*(.86+.28*big); c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.01,1.,.975),.5); float nr=clamp(1.3-length(fwidth(q))*260.,0.,1.); c*=1.+nr*((hash21(floor(q*620.))-.5)*.10+(vnoise(q*210.)-.5)*.14);
    vec2 g=vec2(abs(abs(q.x)-2.95),min(abs(q.y-4.8),min(abs(q.y-2.4),abs(q.y-7.2)))); g.x=min(g.x,abs(q.x)); float px=length(fwidth(q))*.7, cut=max(1.-smoothstep(.0016,.0016+px,g.x),1.-smoothstep(.0016,.0016+px,g.y))*min(1.,.0032/px+.12); c*=1.-.72*cut; c*=1.-.10*smoothstep(.05,0.,min(g.x,g.y))*vnoise(q*9.);
    float sc=smoothstep(.70,.78,vnoise(vec2(q.x*.7+q.y*.4,q.y*.5-q.x*.3)*vec2(1.6,14.)+3.)); float fl=smoothstep(.955,1.,1.-abs(vnoise(q*vec2(1.3,2.1)+vnoise2(q*3.)*.3)-.5)*2.); c*=1.-.05*sc; c*=1.-.10*fl*vnoise(q*2.+4.); float wear=fbm(q*1.7+40.); rRough=.24+.16*smoothstep(.35,.75,wear)+.05*sc+.30*cut; nt.xy=(texture2D(uTxN,q*.31).xy*2.-1.)*.35;`,
  door: `vec3 c=vec3(.105,.115,.118)*(.88+.24*fbm(rP.xy*3.))*(1.-.35*smoothstep(.35,0.,rP.y+.12*vnoise(rP.xy*7.))); c=mix(c,vec3(.17),.35*smoothstep(.74,.80,vnoise(rP.xy*vec2(60.,3.)))*smoothstep(.45,.2,abs(rP.y-1.1))); vec3 nt=vec3((vnoise(rP.xy*90.)-.5)*.05,(vnoise(rP.xy*90.+9.)-.5)*.05,1.); rRough=.52;`,
  oak: `vec2 q=abs(rN.x)>.6?rP.zy:abs(rN.y)>.6?rP.xz:rP.xy; float st=floor((rP.z-7.54)/.14); vec2 k=vec2(q.x*.9+st*3.7,q.y*.9+st*1.31); vec3 c=texture2D(uTxA,k).rgb; c=mix(vec3(dot(c,vec3(.33))),c,.72)*vec3(1.02,.95,.88)*(.88+.16*hash11(st+3.)); c*=1.-.6*smoothstep(.0012,.0004,abs(fract((rP.z-7.54)/.14+.5)-.5)*.14)*step(.6,abs(rN.y)); vec3 nt=vec3(0.,0.,1.); rRough=.46;`,
  duct: `vec3 c=diffuse*(.90+.16*vnoise(rP.zy*vec2(3.,9.))+.08*(vnoise(rP.zy*vec2(41.,60.))-.5)),nt=vec3(0.,0.,1.); rRough=roughness;`,
  part: `vec3 c=diffuse,nt=vec3(0.,0.,1.); rRough=roughness;`,
};

export function buildGallery(k) {
  const U = k.U, S = k.S, light = { value: null }, pano = { value: null }, balls = { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)) }, own = S.own = [];
  const { x, z, h } = ROOM; S.top = h; S.deep = z - .35; S.far = z - .45; S.reach = 2.6;
  // a surface: what it looks like, where its baked light is (map or vertices)
  const surf = (look, o = {}, map = true) => { const { t, ...p } = o, m = new THREE.MeshStandardMaterial({ roughness: .85, ...p }); const tx = { uTxA: { value: t ? k.tex(t + '_albedo.webp', 1) : null }, uTxN: { value: t && look !== 'oak' ? k.tex(t + '_normal.webp') : null } }; for (const q of Object.values(tx)) if (q.value) own.push(q.value); const fl = look === 'floor', part = look === 'part' || look === 'duct';
    m.customProgramCacheKey = () => 'room-' + look + map; m.onBeforeCompile = sh => { Object.assign(sh.uniforms, tx, { uLight: light, uPano: pano, uGain: { value: LIGHT * Math.PI }, uSunDir: U.uSunDir, uBalls: balls }); if (fl) Object.assign(sh.uniforms, { uState: U.uState, uTable: U.uTable, uSmall: U.uSmall, uDims: U.uDims, uN: U.uN, uPic: { value: new THREE.Vector4(-MM_W / 2000, WALL_Y - MM_H / 2000, MM_W / 1000, MM_H / 1000) } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vRp,vRn,vRl; varying vec2 vRu; ${map ? 'attribute vec2 lm;' : 'attribute vec4 lit;'}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvRp=(modelMatrix*vec4(position,1.)).xyz; vRn=mat3(modelMatrix)*normal; ${map ? 'vRu=lm; vRl=vec3(0.);' : 'vRu=vec2(0.); vRl=lit.rgb;'}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n#define ROOMS\n' + NOISE + (fl ? 'precision highp sampler2DArray;\n' : '') + PARS + (fl ? FLOOR : ''))
        .replace('#include <map_fragment>', `rP=vRp; vec3 rN=normalize(vRn); ${LOOK[look]} diffuseColor.rgb=c;`)
        .replace('#include <normal_fragment_maps>', part ? (look === 'duct' ? 'if(length(rP.xy-vec2(4.55,4.13))<.187&&abs(rN.z)<.5){ float sp=(rP.z+atan(rP.y-4.13,rP.x-4.55)*.0207)/.13, f=(fract(sp)-.5)*.13; normal=normalize(normal+(viewMatrix*vec4(0.,0.,f*160.*exp(-f*f*30000.)*.55,0.)).xyz); diffuseColor.rgb*=1.-.25*exp(-f*f*60000.); }' : '') : 'vec3 rA=abs(rN); vec3 wN=rA.y>.6?vec3(nt.x,0.,nt.y):rA.x>.6?vec3(0.,nt.y,nt.x):vec3(nt.xy,0.); normal=normalize((viewMatrix*vec4(normalize(rN+wN),0.)).xyz);')
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/getDirectionalLightInfo\( directionalLight, directLight \);/, 'getDirectionalLightInfo( directionalLight, directLight ); if(UNROLLED_LOOP_INDEX==0) directLight.color*=keyAt(rP);'))
        .replace('#include <lights_fragment_maps>', `vec3 rL=${map ? 'texture2D(uLight,vRu).rgb' : 'vRl'}; rL*=rL; ${fl ? 'for(int i=0;i<5;i++){ vec4 o=uBalls[i]; vec3 dq=o.xyz-rP; float l2=dot(dq,dq); rL*=1.-min(.6,1.5*o.w*o.w*dq.y/(l2*sqrt(l2))); }' : ''} irradiance+=rL*uGain;
          ${fl ? `{ vec3 vw=normalize(cameraPosition-rP), nn=normalize(vec3(nt.x,1.,nt.y)), side=normalize(vec3(vw.x,1e-4,vw.z)); vec3 s=vec3(0.); float ws=0.; for(int i=0;i<5;i++){ float j=float(i)-2., w=exp(-j*j*.42); vec3 r=reflect(-vw,normalize(nn+side*j*rRough*.26)); r.y=max(r.y,.004); s+=mirror(rP,r,rRough*.8)*w; ws+=w; } radiance+=s/ws; }`
          : part ? 'radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*clamp(dot(rL,vec3(.33))*2.6,.05,1.15);' : 'radiance+=rL;'}`);
      if (fl) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rRough;'); }; return m; };
  const back = surf('wall', { t: 'limewash' }), mats = { back, wall: back, concrete: surf('board', { t: 'boarded' }), floor: surf('floor', { t: 'polished' }), door: surf('door'), oak: surf('oak', { t: 'oak', roughness: .46 }),
    zinc: surf('duct', { color: 0xb9bcbe, metalness: .85, roughness: .42 }, false), white: surf('part', { color: 0xdedcd6, roughness: .55 }, false), black: surf('part', { color: 0x1b1b1d, roughness: .48 }, false), red: surf('part', { color: 0xa3160f, roughness: .32 }, false), green: surf('part', { color: 0x0a6b34, roughness: .4, emissive: 0x0d8f45, emissiveIntensity: .8 }, false), gap: new THREE.MeshBasicMaterial({ color: 0x050505 }), opal: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.42, 1.28) }), glass: glass() }; mats.leg = mats.black;
  return (async () => {
    const [gl, lt] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('assets/models/gallery.glb'), new THREE.TextureLoader().loadAsync('assets/tex/gallery_light.webp')]);
    lt.flipY = false; lt.anisotropy = 4; light.value = lt; own.push(lt); const bench = new THREE.Group(), geo = {};
    gl.scene.updateMatrixWorld(true); gl.scene.traverse(m => { if (m.isMesh) geo[m.material.name] = [m.geometry, m.matrixWorld.clone()]; });
    for (const [n, [g, mw]] of Object.entries(geo)) { if (g.attributes.uv) g.setAttribute('lm', g.attributes.uv); if (g.attributes.color) g.setAttribute('lit', g.attributes.color); g.deleteAttribute('uv'); g.deleteAttribute('color');
      if (n === 'back') continue; const o = new THREE.Mesh(g, mats[n]); if (n === 'oak' || n === 'leg') { o.castShadow = o.receiveShadow = true; bench.add(o); } else { k.g.add(o); o.receiveShadow = true; o.castShadow = false; } o.matrix.copy(mw); o.matrixAutoUpdate = false; }
    // the wall the paint is on stands on its own, so it can take damage; its light comes from the same map
    const w = k.backdrop(x * 2, h, 0, back), P = geo.back[0].attributes.position, v = new THREE.Vector3(), L = geo.back[0].attributes.lm, lm = new Float32Array(8); for (let i = 0; i < 4; i++) { const a = w.geometry.attributes.position; let b = 0, bd = 9; for (let j = 0; j < P.count; j++) { v.fromBufferAttribute(P, j).applyMatrix4(geo.back[1]); const d = Math.abs(v.x - a.getX(i)) + Math.abs(v.y - a.getY(i) - h / 2); if (d < bd) { bd = d; b = j; } } lm[i * 2] = L.getX(b); lm[i * 2 + 1] = L.getY(b); } w.geometry.setAttribute('lm', new THREE.BufferAttribute(lm, 2)); w.castShadow = false;
    const gap = new THREE.Mesh(new THREE.PlaneGeometry(x * 2, .028), mats.gap); gap.position.set(0, .014 - h / 2, .0012); w.add(gap);
    k.g.add(bench); k.body(bench, { name: 'bench', stuff: 'wood' });
    S.seen = t => { const m = t.image, p = pano.value = new THREE.DataTexture(m.data, m.width, m.height, t.format, t.type); p.colorSpace = t.colorSpace; p.flipY = t.flipY; p.wrapS = THREE.RepeatWrapping; p.magFilter = THREE.LinearFilter; p.minFilter = THREE.LinearMipmapLinearFilter; p.generateMipmaps = true; p.needsUpdate = true; own.push(p); };
    S.balls = balls.value;
  })();
}

// frosted glass with a bright sky behind it: every pane a little different, the sky brighter than the yard
function glass() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff }); m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRp=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRp;' + NOISE).replace('#include <map_fragment>', `vec3 c; if(vRp.y>4.9) c=vec3(1.62,1.74,1.80)*(.96+.08*hash11(floor((vRp.x+2.4)/.6)*3.1+floor(vRp.z)))*(.95+.1*fbm(vRp.xz*1.3)); else { vec2 q=vec2(vRp.z,vRp.y), id=floor(vec2((q.x-.4)/.4,(q.y-1.05)/.4143)); float g=smoothstep(1.1,3.2,q.y+(fbm(q*vec2(.9,.5)+4.)-.5)*1.3); c=mix(vec3(.62,.70,.68),vec3(1.42,1.55,1.62),g)*(.93+.12*hash21(id+3.)); c*=.985+.03*vnoise(q*160.); }  diffuseColor.rgb=c;`); }; return m;
}
