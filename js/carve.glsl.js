// Shader parts for carving in 3D, shared by the tool passes and by the picture.
// A sculpture is two fields in mm (negative inside): the shape it was made with (uD0), and how far inside a cut
// a point is (uCut, only stored in small bricks where something was cut). What is left is the larger of the two.
import { NOISE } from './noise.glsl.js';

export const FIELD = /* glsl */`
precision highp sampler3D; precision highp usampler3D;
${NOISE}
uniform sampler3D uD0,uCut; uniform usampler3D uIdx; uniform vec3 uLo,uBox,uAtl; uniform float uVox,uN,uT;
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1);
  return mix(mix(mix(hash31(i),hash31(i+e.yxx),f.x),mix(hash31(i+e.xyx),hash31(i+e.yyx),f.x),f.y),mix(mix(hash31(i+e.xxy),hash31(i+e.yxy),f.x),mix(hash31(i+e.xyy),hash31(i+1.),f.x),f.y),f.z); }
float d0(vec3 p){ return texture(uD0,(p-uLo)/uBox).r; }
float cutIn(sampler3D A,vec3 p){ vec3 g=(p-uLo)/uVox,b=floor(g/14.); ivec3 s=textureSize(uIdx,0),k=ivec3(b); if(any(lessThan(k,ivec3(0)))||any(greaterThanEqual(k,s))) return -99.; uvec4 e=texelFetch(uIdx,k,0);
  if(e.a==0u) return -99.; if(e.a==2u) return uVox*5.; return texture(A,(vec3(e.xyz)*16.+1.+g-b*14.)/uAtl).r; }
float solid(vec3 p){ return max(d0(p),cutIn(uCut,p)); }
// how deep a point lies in the paint: coats are nowhere equally thick
float dep(vec3 p,float d){ float z=max(0.,-d); return z+smoothstep(0.,14.,z)*(8.*(vn3(p*.019+3.)-.5)+1.7*(vn3(p*.066)-.5)); }
`;

const VERT = `#version 300 es
precision highp float; precision highp int;
in vec2 a; in vec3 iDst,iSrc; flat out ivec3 vDst,vSrc; uniform vec2 uGrid; uniform int uPart;
`;
export const COPY_V = VERT + `void main(){ vDst=ivec3(iDst); vSrc=ivec3(iSrc); gl_Position=vec4((iDst.xy+a)/uGrid*2.-1.,0.,1.); }`;

// K outputs = K layers of the volume drawn at once. S = voxels along a brick
export const outs = K => Array.from({ length: K }, (_, i) => `layout(location=${i}) out vec4 o${i};`).join('') + '\n';
export const each = (K, f) => Array.from({ length: K }, (_, i) => `o${i}=${f(i)};`).join('');
export const COPY_F = (K, S) => `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; flat in ivec3 vDst,vSrc; uniform sampler3D uFrom; uniform int uPart; uniform vec4 uFill; ${outs(K)}
void main(){ ivec2 q=ivec2(gl_FragCoord.xy)-vDst.xy*${S}; if(uFill.a>0.){ ${each(K, () => 'vec4(uFill.rgb,0.)')} return; } ivec3 s=vSrc*${S}+ivec3(q,uPart*${K}); ${each(K, i => `texelFetch(uFrom,s+ivec3(0,0,${i}),0)`)} }`;

// how much of a brick is left: x = is it all cut away, y = was it cut at all
export const LEFT_F = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; flat in ivec3 vDst,vSrc; uniform sampler3D uFrom; uniform float uVox; out vec4 o;
void main(){ float lo=1e9,hi=-1e9; for(int z=0;z<16;z+=3)for(int y=0;y<16;y+=3)for(int x=0;x<16;x+=3){ float v=texelFetch(uFrom,vSrc*16+ivec3(x,y,z),0).r; lo=min(lo,v); hi=max(hi,v); } o=vec4(lo>uVox*2.6?1.:0.,hi>-uVox*2.6?1.:0.,0.,1.); }`;

const OPU = `uniform int uMode,uShape,uGone; uniform vec3 uA,uB,uUp,uXx,uYy; uniform vec2 uB2,uDir; uniform float uRad,uPow,uFlake,uSeed,uLen,uDepth,uTine,uSoft,uStone; uniform sampler3D uWas; uniform vec4 uCol,uMaskBox; uniform sampler2D uMask; uniform sampler3D uGoing; uniform vec3 uGoLo,uGoBox;
flat VARY vec4 vH; // height of the real surface over a and b, over the middle of a pad, and how deep in the paint it is
flat VARY vec3 vG;
`;
export const OP_V = VERT + FIELD + OPU.replace(/VARY/g, 'out') + `
float was(vec3 p){ return max(d0(p),cutIn(uWas,p)); }
float ground(vec3 p,float r){ float h=r; for(int i=0;i<26;i++){ float f=was(p+uUp*h); if(f<.04) break; h-=max(f*.85,.05); if(h<-r) break; } return h; }
void main(){ vDst=ivec3(iDst); vSrc=vDst; vG=iSrc; float r=uMode==2?24.:16.; vH.x=ground(uA,r); vH.y=ground(uB,r); if(vH.x<-15.) vH.x=min(0.,vH.y); if(vH.y<-15.) vH.y=min(0.,vH.x);
  vec3 q=uB+uUp*vH.y; vH.w=dep(q,d0(q)); vH.z=vH.y;
  if(uMode==2){ float s=0.,m=-99.; for(int i=0;i<9;i++){ float k=float(i)*2.4,e=sqrt(float(i)/9.)*uRad*.8; float h=ground(uB+(uXx*cos(k)+uYy*sin(k))*e,24.); if(h>-23.){ m=max(m,h); } s+=max(h,-24.); } vH.z=mix(s/9.,m,.72); }
  gl_Position=vec4((iDst.xy+a)/uGrid*2.-1.,0.,1.); }`;

const OPF = `
flat in ivec3 vDst,vSrc;
float adhesion(float L){ float h=hash11(L*3.17+7.); return .55+.5*h+(h>.86?1.1:0.); }
float path(vec3 p,out vec3 q,out float t){ vec3 e=uB-uA; float l=dot(e,e); t=l>0.?clamp(dot(p-uA,e)/l,0.,1.):0.; q=p-uA-e*t; return length(q-uUp*dot(q,uUp)); }
float foot(vec2 P,vec2 A2){ vec2 e=uB2-A2;
  if(uShape==1){ float along=dot(P-A2,uDir),L=max(dot(e,uDir),0.),lat=dot(P-mix(A2,uB2,clamp(along/max(L,.001),0.,1.)),vec2(-uDir.y,uDir.x)); return (1.-smoothstep(.82,1.08,abs(lat)/uRad))*smoothstep(-uLen,-uLen*.3,along)*(1.-smoothstep(L+uLen*.1,L+uLen*.6,along)); }
  float l=dot(e,e),t=l>0.?clamp(dot(P-A2,e)/l,0.,1.):0.; return max(0.,1.-length(P-A2-e*t)/uRad); }

// how far inside this tool's cut a point is, in mm
float opCut(vec3 p,float fb,float d){
  if(uMode==12){ vec3 g=(p-uGoLo)/uGoBox; if(any(lessThan(g,vec3(0.)))||any(greaterThan(g,vec3(1.)))) return -99.; return texture(uGoing,g).r+(vn3(p*.42)-.5)*2.4+(vn3(p*1.1)-.5)*.8; }                    // loose pieces that break off
  vec3 q; float t; float w=path(p,q,t),h=dot(q,uUp)-mix(vH.x,vH.y,t); vec2 P=uB2+vec2(dot(p-uB,uXx),dot(p-uB,uYy)),A2=uB2+vec2(dot(uA-uB,uXx),dot(uA-uB,uYy)),n2=vec2(-uDir.y,uDir.x);
  float z=max(0.,dep(p,d)-max(d,0.)+fb),sb=uN-z/uT,far=min(h+uRad*.7+9.,uRad+12.-h); bool stone=vH.w>uN*uT;          // sb: the coat that lay open here before this pass
  if(uMode==0){
    float along=dot(P,uDir),l=dot(P-uB2,n2),D=uDepth*(stone?uStone:1.);
    float chat=.74+.42*vnoise(vec2(along*.085,uSeed))+.14*vnoise(vec2(along*.33,uSeed*3.));
    if(uTine>1.5){ float x=l/uRad,c=(x*.5+.5)*uTine,id=floor(c),f=abs(fract(c)-.5)*2.,r1=hash21(vec2(id,uSeed)),r2=vnoise(vec2(along*(.12+.2*r1)+id*7.,uSeed+id)); return min(fb+D*1.5*smoothstep(.25,.75,r2)*(.35+.9*r1)*pow(max(0.,1.-f*.8),1.2)*chat,min(uRad-w,far)); }
    float W=uRad*(.86+.3*vnoise(vec2(along*.07+9.,uSeed))); w=max(0.,w+(vnoise(P*.8+uSeed)-.5)*uRad*.4+(vnoise(P*2.3)-.5)*uRad*.16); D*=chat;
    if(uSoft>.5) return min(W,max(D,uVox))*(1.-length(vec2(w/W,h<0.?-h/D:0.)));
    float s=D/W; return min((h+D-w*s)/sqrt(1.+s*s),W*1.6+2.-w); }
  if(uMode==1||uMode==6||uMode==10){
    float jet=uMode==6?1.:0.,sn=sb; vec2 wp=P+(vnoise2(P*.055)-.5)*11.+(vnoise2(P*.27+31.)-.5)*2.6+(vnoise2(P*1.1)-.5)*.75;
    if(uMode==10){ float along=dot(P-A2,uDir),L=length(uB2-A2),l=dot(P-A2,n2),tear=uRad*(1.+.22*(vnoise(vec2(dot(P,uDir)*.05+uSeed,sign(l)*5.))-.5)*2.+.1*(vnoise(vec2(dot(P,uDir)*.31,sign(l)*9.+uSeed))-.5));
      if(sb<.3||along<-1.5||along>L+1.5||abs(l)>tear+uFlake) return fb-.8; float st=clamp(uPow-floor(max(0.,(uFlake*.9-tear+abs(l))/(uFlake*1.8)*uPow+(vnoise(wp*.4+uSeed)-.5)*1.6)),0.,uPow); if(st<=0.) return fb-.8; sn=max(floor(sb-.02)-st+1.-.36,-.05); }
    else { float cs=uFlake*.42; vec2 k=wp/cs,ip=floor(k),c=vec2(0.); float bd=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=ip+vec2(x,y),o=g+.08+.84*hash22(g+3.); float dd=dot(o-k,o-k); if(dd<bd){bd=dd;c=o;} }
      vec2 cm=mix(wp,c*cs,.55*(1.-.6*jet)); float E=uPow*foot(cm,A2)*(.45+1.1*vnoise(cm/(uFlake*2.2)+uSeed*7.7))-.25;
      for(int j=0;j<26;j++){ float L=floor(sn-.02); if(L<0.) break; float need=adhesion(L)*(1.+.7*(vnoise(mix(wp,cm,.6)/(uFlake*.9)+L*7.13+uSeed)-.5)); if(E<need){ E=0.; break; } E-=need; sn=L-.36; }
      if(sn<.66){ float F=foot(wp,A2); E=(E-1.2)*F; if(E>0.){ float cr=abs(2.*vnoise(P/(uFlake*.62)+uSeed*3.)-1.),c2=abs(2.*vnoise(P/(uFlake*.27)+uSeed*5.+9.)-1.); sn=min(sn,0.)-E*uStone*(.35+.75*cr+.3*c2); } } }  // marble breaks in shells with sharp ridges between them
    if(sn>=sb) return fb-.8; return min((uN-sn)*uT-(z-fb),far); }
  if(uMode==2){ float f=1.-smoothstep(uSoft,1.,w/uRad),g=h+mix(vH.x,vH.y,t)-vH.z,D=uDepth*(stone?.4:1.); return min(max(fb+D*f*(.08+1.2*smoothstep(-6.,-.2,g))*(.55+.9*vnoise(P*1.9+uSeed*3.1)),g+D*.35),min((uRad-w)*.6,far)); }
  if(uMode==3){ vec3 e=uB-uA; float D=uDepth*(stone?uStone:1.); return min(uLen-length(q-uUp*(mix(vH.x,vH.y,t)+uLen-D)),uRad+.5-w); }
  if(uMode==4){ float along=dot(P-A2,uDir),L=length(uB2-A2),l=abs(dot(P-A2,n2)); if(sb<.3) return fb-.8; float sn=max(floor(sb-.02)-uPow+1.-.36,-.05); return min(min((uN-sn)*uT-(z-fb),far),min(uRad-l,min(along+uLen,L+uLen-along))); }
  if(uMode==7){ float x=w/(uRad*(.8+.5*vnoise(P*.35+uSeed))); return min(fb+uDepth*exp(-x*x*2.2)*(.4+1.1*vnoise(P*.8+floor(sb)*3.))*(stone?.1:1.),far); }
  if(uMode==11){ vec2 m=(P-uMaskBox.xy)/uMaskBox.zw; if(sb<.3||any(lessThan(m,vec2(0.)))||any(greaterThan(m,vec2(1.)))||texture(uMask,m).r<.5) return fb-.8; float sn=max(floor(sb-.02)-uPow+1.-.36,-.05); return min((uN-sn)*uT-(z-fb),far); }
  return -99.; }
`;
export const OP_F = K => `#version 300 es
precision highp float; precision highp int; ${FIELD}${OPU.replace(/VARY/g, 'in')}uniform int uPart; ${outs(K)}${OPF}
float at(int k){ ivec3 i=ivec3(ivec2(gl_FragCoord.xy)-vDst.xy*16,uPart*${K}+k); vec3 p=uLo+(vG*14.+vec3(i)-.5)*uVox; float d=d0(p),b=max(d,texelFetch(uWas,vDst*16+i,0).r); return clamp(opCut(p,b,d),-40.,40.); }
void main(){ ${each(K, i => `vec4(at(${i}))`)} }`;
// the real shape read back coarsely: how far inside a cut the middle of a cell is, and the most solid spot in it. Two cells in a pixel
export const PROBE_F = `#version 300 es
precision highp float; precision highp int; ${FIELD} flat in ivec3 vDst,vSrc; uniform ivec3 uFirst,uMany; uniform int uTiles; uniform float uCell; uniform vec3 uHalf; out vec4 o;
vec2 cell(ivec3 c){ if(c.z>=uFirst.z+uMany.z) return vec2(-99.,99.); vec3 p=(vec3(c)+.5-uHalf)*uCell; float a=99.; for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++) a=min(a,solid(p+vec3(x,y,z)*uCell*.34)); return vec2(cutIn(uCut,p),a); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); int t=q.x/uMany.x+q.y/uMany.y*uTiles; ivec3 c=uFirst+ivec3(q.x%uMany.x,q.y%uMany.y,t*2); o=vec4(cell(c),cell(c+ivec3(0,0,1))); }`;
// what a pass leaves on the surface: 0 paint (colour, cover), 1 burnt, wet, sanded
export const MARK_F = K => `#version 300 es
precision highp float; precision highp int; ${FIELD}${OPU.replace(/VARY/g, 'in')}uniform int uPart,uSet; ${outs(K)}${OPF}
vec4 at(int k){ ivec3 i=ivec3(ivec2(gl_FragCoord.xy)-vDst.xy*8,uPart*${K}+k); vec3 p=uLo+(vG*14.+vec3(i)*2.)*uVox; float d=d0(p),b=max(d,cutIn(uWas,p)); vec3 q; float t; float w=path(p,q,t),h=dot(q,uUp)-mix(vH.x,vH.y,t),x=w/uRad;
  float skin=smoothstep(-uVox*3.6,-uVox*2.2,b)*smoothstep(-uRad*1.1-12.,-uRad*.6,h)*(1.-smoothstep(uRad*.6,uRad*1.1+12.,h));
  if(uMode==5) return uSet==1?vec4(uDepth*(1.-smoothstep(.15,1.,x))*skin,0.,0.,0.):vec4(0.);
  if(uMode==8){ float f=exp(-x*x*3.2)*skin,s=step(1.-f*uPow*1.3,hash31(p+uSeed*17.)),a=clamp(f*uPow*.8+s*.5*f,0.,1.); return uSet==0?vec4(uCol.rgb*a,a):vec4(0.,0.,0.,a); }
  float c=opCut(p,b,d),e=uGone==1?clamp((c-b)/(uT*.5),0.,1.):0.;
  if(uMode==6||uMode==7){ float f=smoothstep(1.15,.7,x)*skin; if(uPow<=0.&&uMode==6) e=0.; return uSet==0?vec4(0.,0.,0.,e):vec4(0.,f,0.,max(e*.8,f)); }
  if(uMode==2){ float f=(1.-smoothstep(.75,1.,x))*skin; return uSet==0?vec4(0.,0.,0.,f*.05):vec4(0.,0.,f,f); }
  return vec4(0.,0.,0.,e); }
void main(){ ${each(K, i => `at(${i})`)} }`;
