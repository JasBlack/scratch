// Draws a sculpture: walks each view ray through the carved body, finds the coat or the marble it meets, and lights it.
import * as THREE from 'three';
import { FIELD } from './carve.glsl.js';

const WALK = /* glsl */`
uniform mat4 modelMatrix,projectionMatrix; varying vec3 vL; uniform float uVoxD;
mat3 inv3(mat4 m){ return transpose(mat3(m))*1e6; }                      // the body is scaled by .001 from mm to metres
vec3 toL(vec3 w){ return inv3(modelMatrix)*(w-modelMatrix[3].xyz); }
bool walk(vec3 o,vec3 d,float pix,int N,out float t,out float cover){
  vec3 k=1./d,a=(-uBox*.5-o)*k,b=(uBox*.5-o)*k,lo=min(a,b),hi=max(a,b); float t0=max(max(lo.x,lo.y),max(lo.z,0.)),t1=min(hi.x,min(hi.y,hi.z)); t=t0; cover=1.; if(t0>t1) return false;
  float last=t0,best=9.,bt=t0; for(int i=0;i<N;i++){ float f=solid(o+d*t); if(f<.02){ if(i>0){ float a=last,b=t; for(int j=0;j<6;j++){ float m=(a+b)*.5; if(solid(o+d*m)<.02) b=m; else a=m; } t=b; } return true; }
    float e=f/max(pix*t,1e-4); if(e<best){ best=e; bt=t; } last=t; t+=max(f*.82,max(.12,pix*t*.35)); if(t>t1) break; }
  if(best<1.){ t=bt; cover=1.-best; return true; } return false; }
`;

const LOOK = /* glsl */`
precision highp sampler2DArray;
uniform sampler3D uPaint,uSkin,uFull; uniform float uCell; uniform sampler2D uTable; uniform sampler2DArray uPhotos,uSmall; uniform vec2 uPhotoPx; uniform vec3 uSunDir; uniform vec4 uLamp; uniform float uTime;
#if NUM_DIR_LIGHT_SHADOWS > 0
uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
#endif
struct Seen{ vec3 col,n,wp,view,glow; float rough,ao,sun,a,stone; } W;
vec3 gFlat;
vec4 dirCoord(mat4 m,float nb){ return m*vec4(W.wp+gFlat*nb*1.5,1.); }
vec4 mark(sampler3D A,vec3 p){ vec3 g=(p-uLo)/uVox,b=floor(g/14.); ivec3 k=ivec3(b); if(any(lessThan(k,ivec3(0)))||any(greaterThanEqual(k,textureSize(uIdx,0)))) return vec4(0.); uvec4 e=texelFetch(uIdx,k,0); return e.a==1u?texture(A,(vec3(e.xyz)*16.+1.+g-b*14.)/uAtl):vec4(0.); }
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
vec3 photo(float slot,vec2 uv,vec2 f){ vec3 c=textureGrad(uPhotos,vec3(uv,slot),vec2(f.x,0.),vec2(0.,f.y)).rgb; return c.r+c.g+c.b<.004?texture(uSmall,vec3(uv,slot)).rgb:c; }
const vec2 PIC=vec2(1150.,719.);
vec3 side; // which way the surface faces, so no picture is mirrored
vec3 wrap(float slot,vec3 p,vec3 w,vec2 f){ vec3 c=vec3(0.); if(w.z>.01) c+=w.z*photo(slot,vec2(p.x*side.z,p.y)/PIC+.5,f); if(w.x>.01) c+=w.x*photo(slot,vec2(-p.z*side.x,p.y)/PIC+.5,f); if(w.y>.01) c+=w.y*photo(slot,vec2(p.x,-p.z*side.y)/PIC+.5,f); return c; }
float fb3(vec3 p){ return .5*vn3(p)+.25*vn3(p*2.03+7.1)+.125*vn3(p*4.1+3.7)+.0625*vn3(p*8.3+1.3); }
// white marble with grey veins that run through the whole block
vec3 marble(vec3 p,float fp,out float crystal){ vec3 q=p*.0052; vec3 w=vec3(fb3(q*1.3+4.),fb3(q*1.3+19.),fb3(q*1.3+37.)); vec3 r=q+(w-.47)*2.3; float v1=1.-abs(2.*fb3(r*1.15+vec3(0.,r.x*.6,0.))/.94-1.),v2=1.-abs(2.*fb3(r*2.7+11.)/.94-1.);
  float cloud=fb3(q*1.7+r*.5+51.); vec3 c=mix(vec3(.80,.785,.755),vec3(.69,.695,.70),smoothstep(.38,.62,cloud)); c=mix(c,vec3(.36,.37,.385),.72*pow(smoothstep(.86,1.,v1),2.)); c=mix(c,vec3(.46,.455,.45),.45*pow(smoothstep(.90,1.,v2),2.)); c=mix(c,vec3(.70,.60,.45),.25*smoothstep(.6,.75,fb3(r*.8+77.)));
  crystal=vn3(p*1.35)*smoothstep(1.2,.2,fp); return c*(.95+.09*crystal); }
uniform vec2 uMix; int row(float L){ float n=uN-uMix.y; return int(L<n?mod(L+uMix.x,n):L); } // each sculpture has the coats in its own order, your photos stay on top
// far off, where several coats share a pixel, every 2nd, 4th, 8th one stands for its neighbours: bands stay clean instead of turning to noise
float gBand;
vec3 coat(float s,vec3 p,vec3 w,vec2 f,out float gloss){
  float m=uN-.001-max(0.,s),L=clamp(uN-1.-floor(m/gBand)*gBand,0.,uN-1.),k=1.-fract(m/gBand); ivec2 i=ivec2(row(L),0); vec4 t=texelFetch(uTable,i,0); gloss=mix(.34,.82,t.g); float und=smoothstep(.25,.15,k)*(gBand>1.?.45:1.); return lin(mix(wrap(floor(t.r*255.+.5),p,w,f),texelFetch(uTable,i+ivec2(0,1),0).rgb,und)); }
vec3 slope(vec3 p,float e){ vec2 k=vec2(1.,-1.); return k.xyy*solid(p+k.xyy*e)+k.yyx*solid(p+k.yyx*e)+k.yxy*solid(p+k.yxy*e)+k.xxx*solid(p+k.xxx*e); }
`;

const MAIN = /* glsl */`
{
  mat3 R=mat3(modelMatrix)*1000.; vec3 o,d; float pix;
  if(isOrthographic){ d=normalize(transpose(R)*vec3(-viewMatrix[0][2],-viewMatrix[1][2],-viewMatrix[2][2])); o=vL-d*length(uBox); pix=0.; }
  else { o=toL(cameraPosition); d=normalize(vL-o); pix=2./(projectionMatrix[1][1]*uTall); }
  float t,cover; if(!walk(o,d,pix,STEPS,t,cover)) discard;
  vec3 p=o+d*t; float fp=max(pix*t,.02);
  // edges finer than the bricks
  vec3 j=vec3(vn3(p*.62)-.5,vn3(p*.62+31.)-.5,vn3(p*.62+67.)-.5)*uT*1.1;
  float dd=d0(p),cc=cutIn(uCut,p); bool cut=cc>dd-.25; float raw=cut?smoothstep(.02,.35,-dd):0.;
  vec3 gd=vec3(d0(p+vec3(uVoxD,0,0))-d0(p-vec3(uVoxD,0,0)),d0(p+vec3(0,uVoxD,0))-d0(p-vec3(0,uVoxD,0)),d0(p+vec3(0,0,uVoxD))-d0(p-vec3(0,0,uVoxD))); vec3 nd=normalize(gd+1e-5); // the way the coats lie
  vec3 n=nd; if(cut){ float e=max(uVox*.8,fp*.8); n=normalize(slope(p,e)+1e-5); vec3 n2=normalize(slope(p,e*2.4)+1e-5); n=normalize(n+n2*.45); }
  if(dot(n,d)>.25) n=normalize(n-d*(dot(n,d)-.1)); gFlat=normalize(R*n);
  side=vec3(nd.x<0.?-1.:1.,nd.y<0.?-1.:1.,nd.z<0.?-1.:1.); vec3 w=pow(abs(nd),vec3(7.)); w/=w.x+w.y+w.z; w=max(w-.04,0.); w/=w.x+w.y+w.z;
  j*=cut?smoothstep(.12,.7,1.-abs(dot(n,nd)))*.8+.12:0.; // steep cuts have rougher edges, a coat that lies open is one colour
  vec4 sk=mark(uSkin,p),pt=mark(uPaint,p); float near=smoothstep(1.3,.25,fp);
  // colour: a few looks across the pixel so thin rings stay smooth from far away
  vec3 u1=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):vec3(1.,0.,0.)),u2=cross(n,u1); float tilt=1./max(.25,-dot(n,d)); vec3 col=vec3(0.); float gl=0.,st=0.,sm=0.,s0=1e9,s1=-1e9; vec2 f=vec2(fp)*tilt/PIC; float NT=uN*uT;
  float many=fp*tilt*sqrt(max(0.,1.-dot(n,nd)*dot(n,nd)))/uT*(cut?1.:0.),lod=max(0.,log2(max(many,.01)*2.6)); j*=1./(1.+many*.9);
  for(int i=0;i<LOOKS;i++){ gBand=exp2(floor(lod+hash21(gl_FragCoord.xy*.37+float(i)*7.)*.999*step(.001,lod)));
   float a=float(i)*2.4+.6; vec3 q=p+(u1*cos(a)+u2*sin(a))*fp*tilt*(i==0?.0:.42)+j; float z=dep(q,d0(q)),s=uN-.03-z/uT; if(!cut) s=max(s,uN-.8); s0=min(s0,s); s1=max(s1,s); float g; if(s>0.){ col+=coat(s,q,w,f,g); gl+=g; } else { float cr; col+=marble(q,fp,cr); gl+=.52-.1*cr; st+=1.; } }
  col/=float(LOOKS); gl/=float(LOOKS); st/=float(LOOKS);
  col=mix(col,vec3(.21,.165,.15),.22*smoothstep(10.,40.,s1-s0)*(1.-st));
  // a surface of its own: rolled and sprayed paint, brush lines, chipped stone
  vec3 b=vec3(0.); float sand=sk.b;
  if(st<.99){ vec3 k=vec3(1.3*PIC.x/uPhotoPx.x); float slot=floor(texelFetch(uTable,ivec2(row(floor(clamp(uN-.03-dep(p,dd)/uT,0.,uN-1.))),0),0).r*255.+.5); vec3 lu=vec3(.3,.59,.11); float c0=dot(wrap(slot,p,w,f),lu); b+=(u1*(dot(wrap(slot,p+u1*k,w,f),lu)-c0)+u2*(dot(wrap(slot,p+u2*k,w,f),lu)-c0))*.5*(1.-sand*.8); }
  float g0=vn3(p*.9)+.5*vn3(p*2.1); vec3 gg=vec3(vn3((p+vec3(.4,0,0))*.9)+.5*vn3((p+vec3(.4,0,0))*2.1),vn3((p+vec3(0,.4,0))*.9)+.5*vn3((p+vec3(0,.4,0))*2.1),vn3((p+vec3(0,0,.4))*.9)+.5*vn3((p+vec3(0,0,.4))*2.1))-g0;
  // a hundred coats put on by hand: a wavy skin with runs in it, seen in the way it mirrors the room
  if(st<.5&&!cut){ vec3 q=p*vec3(.045,.011,.045),r=p*.021; float a0=vn3(q)+1.3*vn3(r); vec3 wv=vec3(vn3(q+vec3(.3,0,0))+1.3*vn3(r+vec3(.14,0,0)),vn3(q+vec3(0,.0733,0))+1.3*vn3(r+vec3(0,.14,0)),vn3(q+vec3(0,0,.3))+1.3*vn3(r+vec3(0,0,.14)))-a0; b+=wv*.32; }
  b+=gg*near*mix(mix(.11,.32,raw),.62,st)*(1.-.8*sand); b-=n*dot(b,n); n=normalize(n-b);
  // shade from the shape itself, near and wide
  float oc=0.; for(int i=0;i<2;i++){ float h=i==0?2.2:6.; oc+=clamp((h-solid(p+n*h))/h,0.,1.)*(i==0?.22:.2); }
  float wide=0.; for(int i=0;i<4;i++){ float h=uCell*(i==0?1.6:i==1?3.2:i==2?6.4:12.); wide+=textureLod(uFull,(p+n*h-uLo)/uBox,i==0?.6:i==1?1.6:i==2?2.6:3.5).r*(i==0?.30:i==1?.34:i==2?.34:.26); } float ao=clamp((1.-oc)*exp(-wide*2.2),.06,1.);
  W.wp=(modelMatrix*vec4(p,1.)).xyz; vec3 Ls=uLamp.w>.5?normalize(uLamp.xyz-W.wp):uSunDir,l=transpose(R)*Ls; float sun=1.; { float h=.5+hash21(gl_FragCoord.xy)*.5; for(int i=0;i<SUNS;i++){ float f=solid(p+n*.35+l*h); sun=min(sun,clamp(.5+f/(min(h*.11,2.2)+.25),0.,1.)); if(sun<.02) break; h+=clamp(f,.6+h*.12,14.); if(h>90.) break; } }
  // dust in fresh cuts, burnt paint, water
  float chalk=raw*(1.-sand*.6)*(1.-st); col=mix(col,col*1.05+.03,chalk*.5);
 
  col=mix(col,lin(pt.rgb/max(pt.a,.02)),pt.a); float rough=mix(mix(gl,.88,raw*.6*(1.-st)),.42,sand*.75); rough=mix(rough,.34,pt.a*.8); st*=1.-pt.a;
  float ch=smoothstep(.5,1.05,sk.r+.12*(vn3(p*.09)-.5)); col*=mix(vec3(1.),vec3(.9,.84,.74),smoothstep(.25,.6,sk.r)); col=mix(col,mix(col*vec3(.62,.44,.28),vec3(.025,.02,.018)*(.7+.6*vn3(p*.8)),smoothstep(.35,.95,ch+.35*(vn3(p*.16)-.5))),ch*.95); rough=mix(rough,.9,ch);
  float wet=sk.g; col*=1.-.36*wet*(1.-st*.5); rough=mix(rough,.1+.1*vn3(p*.6),wet*.9);
  // light goes a little way into marble: thin parts and edges never fall quite black
  float thin=clamp(1.+solid(p-n*14.)/14.,0.,1.); W.glow=st*col*vec3(1.,.80,.62)*(.05+.22*thin)*ao*.55;
  W.col=clamp(col,0.,1.); W.n=normalize(R*n); W.rough=clamp(rough,.07,1.); W.ao=ao; W.sun=sun; W.a=cover; W.stone=st; vec4 v=viewMatrix*vec4(W.wp,1.); W.view=-v.xyz; vec4 q=projectionMatrix*v; gl_FragDepth=.5*q.z/q.w+.5;
}
`;

const VERT = s => s.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;');

export function solidMaterial(A, u) {
  const W = A.wall.userData.u, q = { light: [70, 3, 7], high: [110, 4, 12], ultra: [150, 6, 18] }[A.qName] || [110, 4, 12], mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: THREE.BackSide, shadowSide: THREE.BackSide, alphaToCoverage: true });
  mat.defines = { ...mat.defines, STEPS: q[0], LOOKS: q[1], SUNS: q[2] }; const all = { ...u, uTable: W.uTable, uPhotos: W.uPhotos, uSmall: W.uSmall, uPhotoPx: W.uPhotoPx, uSunDir: W.uSunDir, uLamp: W.uLamp, uTime: W.uTime, uTall: A.tall ||= { value: 900 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, all); sh.vertexShader = VERT(sh.vertexShader); const C = THREE.ShaderChunk;
    const lights = C.lights_fragment_begin.replaceAll('vViewPosition', 'W.view').replace(/vDirectionalShadowCoord\[ i \]/g, 'dirCoord(directionalShadowMatrix[ i ],directionalLightShadow.shadowNormalBias)').replace(/shadowRadius, vSpotLightCoord\[ i \]/g, 'shadowRadius, dirCoord(spotLightMatrix[ i ],spotLightShadow.shadowNormalBias)')
      .replace(/getDirectionalLightInfo\( directionalLight, directLight \);/, 'getDirectionalLightInfo( directionalLight, directLight ); if(UNROLLED_LOOP_INDEX==0) directLight.color*=W.sun;').replace(/getSpotLightInfo\( spotLight, geometryPosition, directLight \);/, 'getSpotLightInfo( spotLight, geometryPosition, directLight ); if(UNROLLED_LOOP_INDEX==0) directLight.color*=W.sun;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTall;\n' + FIELD).replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + WALK + LOOK).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + MAIN)
      .replace('#include <map_fragment>', 'diffuseColor=vec4(W.col,W.a);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=W.rough;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(W.n,0.)).xyz); nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_begin>', lights).replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=W.ao; reflectedLight.indirectSpecular*=W.ao*W.ao; reflectedLight.directDiffuse*=mix(1.,W.ao,.25);').replace('#include <emissivemap_fragment>', '').replace('#include <opaque_fragment>', 'outgoingLight+=W.glow*(reflectedLight.indirectDiffuse+reflectedLight.directDiffuse+.12)*2.2;\n#include <opaque_fragment>');
  };
  return mat;
}
// the same walk from the light, for the shadow it throws
export function solidShadow(A, u) {
  return new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, vertexShader: 'varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: FIELD + WALK + `void main(){ mat3 R=mat3(modelMatrix)*1000.; vec3 o,d; bool ortho=projectionMatrix[2][3]==0.; if(ortho){ d=normalize(transpose(R)*vec3(-viewMatrix[0][2],-viewMatrix[1][2],-viewMatrix[2][2])); o=vL-d*length(uBox); } else { vec3 c=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz); o=toL(c); d=normalize(vL-o); }
      float t,c; if(!walk(o,d,0.,64,t,c)) discard; vec4 q=projectionMatrix*viewMatrix*modelMatrix*vec4(o+d*(t+.6),1.); gl_FragDepth=clamp(.5*q.z/q.w+.5,0.,1.); gl_FragColor=vec4(1.); }` });
}
