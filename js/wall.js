// Draws the wall: finds the exposed layer at every pixel, lights the real height map (parallax, sun shadows,
// crevice shading) and gives each kind of surface its own finish.
import * as THREE from 'three';
import { NOISE } from './noise.glsl.js';
import { MM_W, MM_H } from './space.js';

export function makeWall(sim, layers, quality) {
  const ext = t => new THREE.ExternalTexture(t);
  const u = {
    uState: { value: ext(sim.state) }, uMarks: { value: ext(sim.marks) }, uCoat: { value: ext(sim.coat) }, uLowT: { value: ext(sim.low) },
    uPhotos: { value: layers.photo }, uSmall: layers.small, uTable: { value: null }, uBrick: { value: null }, uBrickN: { value: null }, uBrickMM: { value: 1720 }, uBase: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uLamp: { value: new THREE.Vector4() },
    uDims: { value: new THREE.Vector2(sim.w, sim.h) }, uSizeMM: { value: new THREE.Vector2(...sim.size) }, uN: { value: sim.N }, uT: { value: sim.T },
    uRef: { value: sim.N * sim.T }, uDeep: { value: 2 }, uSunDir: { value: new THREE.Vector3(.5, .5, .5) }, uRelief: { value: 1.6 }, uUnder: { value: .2 }, uTime: { value: 0 },
    uPhotoPx: { value: new THREE.Vector2(layers.w, layers.h) },
  };
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 0, clearcoat: 0, transparent: true }); // see-through only where the wall is bare and nobody worked on it: there you see the building itself
  mat.defines = { ...mat.defines, USE_UV: '', LINEARF: sim.floatLinear ? 1 : 0, STEPS_P: quality.parallax, STEPS_S: quality.shadow };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', '#include <common>\n' + PARS);
    f = f.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + MAIN);
    f = f.replace('#include <map_fragment>', 'diffuseColor.rgb=W.col;');
    f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=W.rough;');
    f = f.replace('#include <metalnessmap_fragment>', 'float metalnessFactor=W.metal;'); f = f.replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(W.n,0.)).xyz);');
    f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/getDirectionalLightInfo\( directionalLight, directLight \);/, 'getDirectionalLightInfo( directionalLight, directLight ); if(UNROLLED_LOOP_INDEX==0) directLight.color*=W.sun;').replace(/getSpotLightInfo\( spotLight, geometryPosition, directLight \);/, 'getSpotLightInfo( spotLight, geometryPosition, directLight ); if(UNROLLED_LOOP_INDEX==0) directLight.color*=W.sun;'));
    f = f.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=W.ao; reflectedLight.indirectSpecular*=W.ao*W.ao; reflectedLight.directDiffuse*=mix(1.,W.ao,.35);');
    f = f.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=W.glow;');
    f = f.replace('#include <opaque_fragment>', 'float seen=mix(1.,W.shade,W.open); outgoingLight*=(1.-W.open)/max(seen,1e-3); diffuseColor.a=seen;\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(MM_W / 1000, MM_H / 1000), mat);
  mesh.receiveShadow = true; mesh.renderOrder = -1; mesh.name = 'wall'; mesh.userData.u = u; return mesh;
}

const PARS = /* glsl */`
precision highp sampler2DArray;
varying vec3 vW;
uniform sampler2D uState,uMarks,uCoat,uLowT,uTable,uBrick,uBrickN; uniform sampler2DArray uPhotos,uSmall;
uniform vec2 uDims,uSizeMM,uPhotoPx; uniform float uN,uT,uRef,uDeep,uRelief,uUnder,uTime,uBrickMM; uniform vec3 uSunDir; uniform vec4 uLamp; uniform int uBase; uniform vec3 uTint;
struct WallHit{ vec3 col; vec3 n; float rough,ao,sun,metal,open,shade; vec3 glow; } W;
${NOISE}
vec2 st(vec2 uv){
#if LINEARF==1
  return texture2D(uState,uv).rg;
#else
  vec2 q=uv*uDims-.5; ivec2 i=ivec2(floor(q)); vec2 f=q-vec2(i); ivec2 m=ivec2(uDims)-1; 
  return mix(mix(texelFetch(uState,clamp(i,ivec2(0),m),0).rg,texelFetch(uState,clamp(i+ivec2(1,0),ivec2(0),m),0).rg,f.x),mix(texelFetch(uState,clamp(i+ivec2(0,1),ivec2(0),m),0).rg,texelFetch(uState,clamp(i+ivec2(1,1),ivec2(0),m),0).rg,f.x),f.y);
#endif
}
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
vec3 snap(vec3 c,vec2 uv,float slot){ return c.r+c.g+c.b<.004? texture(uSmall,vec3(uv,slot)).rgb : c; }
vec3 photo(float slot,vec2 uv,vec2 dx,vec2 dy){ return snap(textureGrad(uPhotos,vec3(uv,slot),dx,dy).rgb,uv,slot); }
vec3 brickCol(vec2 mm,vec2 dx,vec2 dy){ vec3 c=lin(textureGrad(uBrick,mm/uBrickMM,dx/uBrickMM,dy/uBrickMM).rgb); float g=fbm(mm*.0045+7.),b=fbm(mm*.017); if(uBase>0) return c*uTint*mix(uBase==2?.62:.74,1.1,g+.25*b);
  c*=mix(.55,1.12,g+.25*b); c=mix(c,vec3(dot(c,vec3(.33))),.12);
  float old=smoothstep(.56,.62,fbm(mm*.006+31.)+.18*fbm(mm*.06)); return mix(c,vec3(.60,.585,.55)*(.55+.6*b),old*.72); }
// colour of the stack at layer coordinate s
vec3 strata(float s,vec2 uv,vec2 dx,vec2 dy,out float gloss,out float cut){
  vec2 mm=uv*uSizeMM; gloss=.7; cut=0.;
  if(s<0.){                                      // through the paint: skim plaster, then brick
    vec3 pl=(uBase==2?vec3(.30,.135,.095):uBase==1?vec3(.56,.555,.53):vec3(.62,.60,.56))*(.72+.5*fbm(mm*.05))*(.86+.28*vnoise(mm*1.3));
    vec3 br=brickCol(mm,dx*uSizeMM,dy*uSizeMM);
    gloss=uBase==2?.55:.95; return mix(pl,br,smoothstep(-.35,-1.2,s+.5*(vnoise(mm*.12)-.5)));
  }
  float L=min(floor(s),uN-1.),f=s-L; ivec2 k=ivec2(int(L),0);
  vec4 t=texelFetch(uTable,k,0); gloss=mix(.38,.86,t.g);
  vec3 c=photo(floor(t.r*255.+.5),uv,dx,dy);
  float und=smoothstep(uUnder+.05,uUnder-.05,f); cut=und;
  vec3 pr=texelFetch(uTable,k+ivec2(0,1),0).rgb;
  return lin(mix(c,pr,und));
}
`;

const MAIN = /* glsl */`
{
  vec2 uv0=vUv, px=1./uDims; vec3 V=normalize(cameraPosition-vW);
  vec2 dx=dFdx(uv0),dy=dFdy(uv0);
  // parallax: walk the view ray down into the relief
  vec2 slope=-V.xy/max(V.z,.25)/uSizeMM; vec2 uv=uv0;
  {
    float top=14.*uT, bot=-uDeep, t=top, prev=top;
    float dt=(top-bot)/float(STEPS_P); vec2 q=uv0+slope*(-t); float hq=st(q).r-uRef, pd=t-hq;
    for(int i=0;i<STEPS_P;i++){ if(hq>=t) break; prev=t; pd=t-hq; t-=dt; q=uv0-slope*t; hq=st(q).r-uRef; }
    float cd=hq-t; float w=pd/max(pd+cd,1e-4); t=mix(prev,t,clamp(w,0.,1.)); uv=uv0-slope*t;
  }
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) discard;
  { float cl=clamp(1.5-max(length(dx*uDims),length(dy*uDims)),0.,1.)*(1.-smoothstep(.02,.4,texture2D(uMarks,uv).a)); vec2 m0=uv*uDims; uv+=((vnoise2(m0*.83)-.5)*1.25+(vnoise2(m0*2.7+9.)-.5)*.4)*px*cl; } // broken edges finer than the grid
  uv=clamp(uv,px*.5,1.-px*.5);
  vec2 mm=uv*uSizeMM; vec2 S=st(uv); float h=S.r;
  vec4 mk=texture2D(uMarks,uv), ct=texture2D(uCoat,uv);
  float foot=max(length(dx*uDims),length(dy*uDims));             // sim texels per screen pixel
  // colour: four samples across the pixel so thin bands stay smooth from far away
  vec3 col=vec3(0.); float gl=0.,cu=0.; vec2 e=px*clamp(foot,.6,8.)*.28;
  for(int i=0;i<4;i++){ vec2 o=(i==0?vec2(-.9,-.35):i==1?vec2(.35,-.9):i==2?vec2(.9,.35):vec2(-.35,.9)); vec2 q=uv+(o.x*dx+o.y*dy)*.42; float g,c; float s=st(q).g; col+=strata(s,q,dx*.6,dy*.6,g,c); gl+=g; cu+=c; }
  col*=.25; gl*=.25; cu*=.25;
  { float ds=length(vec2(st(uv+vec2(e.x*2.,0.)).g-S.g,st(uv+vec2(0.,e.y*2.)).g-S.g))*max(1.,foot*.5); float m=smoothstep(5.,26.,ds)*step(.3,S.g); col=mix(col,vec3(.21,.165,.15)*(.75+.5*vnoise(mm*.12)),m*.72); } // too many coats for one pixel: their mean
  // normal from the height map, wide enough not to shimmer
  vec2 k=px*max(1.,foot*.75); vec2 kmm=k*uSizeMM;
  float hl=st(uv-vec2(k.x,0.)).r,hr=st(uv+vec2(k.x,0.)).r,hd=st(uv-vec2(0.,k.y)).r,hu=st(uv+vec2(0.,k.y)).r;
  vec2 g=vec2(hr-hl,hu-hd)/(2.*kmm);
  if(S.g<-.4){ vec3 bn=texture2D(uBrickN,uv*uSizeMM/uBrickMM).xyz*2.-1.; g-=bn.xy*.8*smoothstep(-.4,-1.2,S.g); }
  float curv=(hl+hr+hd+hu)*.25-h;
  // paint has a surface of its own: brush and roller texture from the picture, and fine grain
  float near=clamp(1.6-foot*.5,0.,1.);
  vec4 tb=texelFetch(uTable,ivec2(int(clamp(S.g,0.,uN-1.)),0),0);
  if(S.g>0.){ vec2 b=1.3/uPhotoPx; float sl=floor(tb.r*255.+.5); vec3 lu=vec3(.3,.59,.11);
    float c0=dot(photo(sl,uv,dx,dy),lu),c1=dot(photo(sl,uv+vec2(b.x,0.),dx,dy),lu),c2=dot(photo(sl,uv+vec2(0.,b.y),dx,dy),lu);
    g+=vec2(c1-c0,c2-c0)*.55*(1.-mk.a*.85)*(1.-mk.r*.3); }
  float stp=vnoise(mm*1.15)+.5*vnoise(mm*2.6); float stx=vnoise((mm+vec2(.35,0.))*1.15)+.5*vnoise((mm+vec2(.35,0.))*2.6), sty=vnoise((mm+vec2(0.,.35))*1.15)+.5*vnoise((mm+vec2(0.,.35))*2.6);
  float grain=(S.g<0.?.55:mix(.10,.24,mk.r))*(1.-.8*mk.a); g+=vec2(stx-stp,sty-stp)*grain*near;
  float crk=0.;
  if(S.g>0.&&near>.02){ float ly=floor(S.g), h1=hash11(ly*3.7+1.), an=h1*6.28; vec2 cd=vec2(cos(an),sin(an)); // every coat was put on its own way: rolled, brushed or sprayed
    float bl=dot(mm,vec2(-cd.y,cd.x)), al=dot(mm,cd); float b0=vnoise(vec2(bl*2.1,al*.045+ly)),b1=vnoise(vec2((bl+.25)*2.1,al*.045+ly)); g+=vec2(-cd.y,cd.x)*(b1-b0)*.16*near*step(.62,h1)*(1.-mk.a);
    float dry=smoothstep(.50,.66,vnoise(mm*.011+ly*5.3)*.75+.25*vnoise(mm*.05+ly))*step(.35,hash11(ly*9.1))*(1.-.5*mk.a);
    if(dry>.01){ vec2 cw=mm*.105+(vnoise2(mm*.13+ly)-.5)*.8+ly*7.; vec2 ip=floor(cw),fp=fract(cw); float d1=9.,d2=9.; vec2 r1=vec2(0.),r2=vec2(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 gg=vec2(x,y); vec2 o=gg+hash22(ip+gg)-fp; float d=dot(o,o); if(d<d1){ d2=d1; r2=r1; d1=d; r1=o; } else if(d<d2){ d2=d; r2=o; } }
      vec2 cn=normalize(r2-r1+1e-4); float ed=dot(.5*(r1+r2),cn)/.105; float wd=.09+.22*vnoise(mm*.09+3.); float pm=foot*uSizeMM.x/uDims.x; crk=dry*(1.-smoothstep(wd*.4,wd+pm*.6,ed))*min(1.,wd*2.4/(wd+pm)); g+=cn*crk*.55*sign(1.); g-=cn*dry*smoothstep(2.2,.3,ed)*.07; } }
  if(mk.a>.01){ vec2 q=mm*.07; float a1=0.; vec2 sg=vec2(0.); for(int i=0;i<3;i++){ vec2 c=(floor(q+hash22(vec2(float(i),3.))*9.)+.5-hash22(vec2(float(i),3.))*9.)/.07; vec2 r=mm-c; float l=length(r); float w=vnoise(vec2(l*3.3+float(i)*7.,hash21(floor(q)+float(i))*50.)); sg+=normalize(r+1e-3)*(w-.5); } g+=sg*.055*mk.a*near; }
  vec3 n=normalize(vec3(-g*uRelief,1.));
  // crevice shading, near and wide
  float occ=0.,tot=0.; float rot=hash21(gl_FragCoord.xy)*6.283;
  for(int i=0;i<8;i++){ float a=rot+float(i)*2.399; float r=mix(.9,5.,fract(float(i)*.618)); vec2 q=uv+vec2(cos(a),sin(a))*r/uSizeMM; float d=st(q).r-h; occ+=clamp(d/r*1.25-.06,0.,1.); tot+=1.; }
  float occ2=0.; for(int i=0;i<8;i++){ float a=rot+float(i)*2.399; float r=mix(7.,34.,(float(i)+.5)/8.); vec2 q=uv+vec2(cos(a),sin(a))*r/uSizeMM; float d=texture2D(uLowT,q).r-h; occ2+=clamp(d/r*1.5-.03,0.,1.); }
  float ao=1.-clamp(occ/tot*1.25,0.,.85); ao*=1.-clamp(occ2/8.*1.3,0.,.8);
  // sun: march toward the light through the relief
  vec3 Ls=uLamp.w>.5?normalize(uLamp.xyz-vW):uSunDir; float sun=1.; 
  { float up=max(uRef+12.*uT-h,3.*uT); float j=hash21(gl_FragCoord.yx+3.); vec2 dir=Ls.xy/max(Ls.z,.05)/uSizeMM; float reach=min(up,14.);
    for(int i=0;i<STEPS_S;i++){ float t=(float(i)+.35+.65*j)/float(STEPS_S); t=t*t*reach+.03; float hh=st(uv+dir*t).r; float pen=.045+t*.12; sun=min(sun,1.-smoothstep(0.,1.,(hh-h-t)/pen+.15)); if(sun<.02) break; } }
  col*=mix(1.,.42,smoothstep(.75,0.,vW.y+.25*fbm(mm*.004))*smoothstep(-.35,-1.2,S.g)); // damp near the ground, as on the rest of the building
  // finish
  float fresh=mk.r; col=mix(col,col*1.05+.035,fresh*.55); 
  col=mix(col,vec3(dot(col,vec3(.3,.6,.1)))*.75+.16,fresh*.12*smoothstep(.45,.8,vnoise(mm*.55)+.2*vnoise(mm*2.2)));
  float ch=smoothstep(.52,1.06,mk.g+.10*(vnoise(mm*.09)-.5)); col*=mix(vec3(1.),vec3(.90,.84,.74),smoothstep(.25,.6,mk.g)*step(0.,S.g)); vec3 burnt=mix(col*vec3(.62,.44,.28),vec3(.025,.02,.018)*(.7+.6*vnoise(mm*.8)),smoothstep(.35,.95,ch+.35*(vnoise(mm*.16)-.5))); col=mix(col,burnt,ch*.96);
  col*=1.-clamp(curv*1.1,0.,.5)*near; col+=clamp(-curv*.35,0.,.12)*near;                          // grime in the dips, wear on the lips
  col*=1.-crk*.7*(1.-.6*mk.a);
  float rough=gl; rough=mix(rough,.92,fresh*.8); rough=mix(rough,.5,mk.a*.8); rough=mix(rough,.9,ch); rough=mix(rough,uBase==2&&S.g<-.6?.62:.95,S.g<0.?1.:0.);
  rough+=(vnoise(mm*.09)-.5)*.16;
  col=mix(col,lin(ct.rgb),ct.a); rough=mix(rough,.34,ct.a*.8);
  float wet=mk.b; col*=1.-.38*wet; rough=mix(rough,.09+.12*vnoise(mm*.6),wet*.92); n=normalize(mix(n,vec3(0.,0.,1.),wet*.35));
  // the bare rim round the paint is the building's own wall, with the shadow of the crust on it
  { vec2 rim=min(uv,1.-uv)*uSizeMM; float d=min(rim.x,rim.y), bare=smoothstep(-1.3,-1.5,S.g); float idle=(1.-smoothstep(.23,.34,mk.r)*(.12+.42*vnoise(mm*.13)))*(1.-smoothstep(0.,.12,mk.g))*(1.-smoothstep(0.,.12,mk.b))*(1.-smoothstep(0.,.12,mk.a)); // rubbed, burnt, wet and dented spots
    W.open=bare*(1.-smoothstep(0.,.55,ct.a))*max(idle,1.-smoothstep(1.,10.+22.*vnoise(mm*.07),d)); W.shade=(1.-pow(mix(1.,ao,.85)*mix(1.,sun,.5),.4545))*smoothstep(0.,14.,d); } // laid over the finished picture, so in its brightness curve
  W.col=col; W.n=n; W.rough=clamp(rough,.06,1.); W.ao=ao; W.sun=sun; W.glow=vec3(0.); W.metal=uBase==2?smoothstep(-.4,-1.,S.g)*.35*(1.-ct.a)*(1.-ch):0.;
}
`;

// the rest of the building's wall, the same brick, level with the bare wall behind the paint
// f = -1: a wall that faces the other way
export function brickMaterial(u, y0, f = 1) {
  const mat = new THREE.MeshStandardMaterial({ roughness: .95 });
  mat.customProgramCacheKey = () => 'brick' + f; mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uBrick: u.uBrick, uBrickN: u.uBrickN, uBrickMM: u.uBrickMM, uSizeMM: u.uSizeMM, uBase: u.uBase, uTint: u.uTint, uY0: y0 });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uBrick,uBrickN; uniform float uBrickMM,uY0; uniform vec2 uSizeMM; uniform int uBase; uniform vec3 uTint;\n' + NOISE + PARS.slice(PARS.indexOf('vec3 lin('), PARS.indexOf('vec3 snap(')) + PARS.slice(PARS.indexOf('vec3 brickCol('), PARS.indexOf('// colour of the stack at layer')))
      
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=uBase==2?.62:roughness;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=uBase==2?.35:0.;')
      .replace('#include <map_fragment>', 'vec2 mm=vec2(vW.x*1000.+uSizeMM.x*.5,(vW.y-uY0)*1000.+uSizeMM.y*.5); vec3 bc=brickCol(mm,dFdx(mm),dFdy(mm)); float low=smoothstep(.75,0.,vW.y+.25*fbm(mm*.004)); bc*=mix(1.,.42,low); diffuseColor.rgb=bc;')
      .replace('#include <normal_fragment_maps>', 'vec3 bn=texture2D(uBrickN,mm/uBrickMM).xyz*2.-1.; normal=normalize((viewMatrix*vec4(normalize(vec3(bn.xy*1.3,1.)*FACE),0.)).xyz);'.replace('FACE', f.toFixed(1))); };
  return mat;
}
