// The wall as a physical object: a height map (mm) cut through a stack of paint layers.
//
//   state  RG32F   r = surface height in mm (0 = bare wall)   g = layer coordinate s (floor = layer, 0 = oldest)
//   marks  RGBA8   r = fresh dust   g = char   b = wet   a = sanded
//   coat   RGBA8   spray paint lying on top of everything
//   field  R16F 3D how much thicker or thinner the stack is at each spot than an even stack (from the photos)
//
// Every tool is one small pass over the rectangle it touches: read the state, write a scratch target, copy back.
import { NOISE } from './noise.glsl.js';

export const MODE = { GROOVE: 0, CHIP: 1, SAND: 2, BALL: 3, LASER: 4, HEAT: 5, JET: 6, ACID: 7, SPRAY: 8, WIPE: 9, FLAP: 10, PIECE: 11 };
const TILE = 1024;

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
uniform sampler2D uState,uMarks,uCoat,uLow,uBase; uniform sampler3D uField;
uniform ivec2 uOrigin; uniform vec2 uSize; uniform float uMM,uN,uT;
${NOISE}
// smooth (B-spline) read of the thickness field, so low sunlight never shows its grid
float offs(vec2 p,float s){ float z=(clamp(s,0.,uN)+.5)/(uN+1.); vec2 d=vec2(textureSize(uField,0).xy),q=p/uSize*d-.5,i=floor(q),f=q-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3; vec2 g0=w0+w1,g1=w2+w3,a=(i-.5+w1/g0)/d,b=(i+1.5+w3/g1)/d;
  return g0.y*(g0.x*texture(uField,vec3(a,z)).r+g1.x*texture(uField,vec3(b.x,a.y,z)).r)+g1.y*(g0.x*texture(uField,vec3(a.x,b.y,z)).r+g1.x*texture(uField,vec3(b,z)).r); }
float H(vec2 p,float s){ return uT*s+offs(p,s); }
float invS(vec2 p,float h){
  float s=h/uT;
  for(int i=0;i<5;i++){ float k=clamp(floor(s),0.,uN-1.),a=H(p,k),b=H(p,k+1.); s=k+(h-a)/max(b-a,uT*.12); if(s>=k&&s<=k+1.) break; }
  return s; }
`;

const OP = HEAD + `
uniform int uMode; uniform vec2 uA,uB,uDir; uniform float uRad,uPow,uFlake,uSeed,uLen,uDepth,uTine,uTime,uSoft; uniform vec4 uCol; uniform int uShape; uniform sampler2D uMask; uniform vec4 uMaskBox;
layout(location=0) out vec4 oState; layout(location=1) out vec4 oMarks; layout(location=2) out vec4 oCoat;

float adhesion(float L){ float h=hash11(L*3.17+7.); return .55+.5*h+(h>.86?1.1:0.); }     // a few coats hold on hard

float seg(vec2 p,out float t){ vec2 d=uB-uA; float l=dot(d,d); t=l>0.?clamp(dot(p-uA,d)/l,0.,1.):0.; return length(p-uA-d*t); }

// how hard the tool presses at a point (0..1)
float foot(vec2 q){
  float t; 
  if(uShape==1){                                  // a blade across the stroke
    float best=0.;
    vec2 n=vec2(-uDir.y,uDir.x); vec2 d=uB-uA; float along=dot(q-uA,uDir), L=max(dot(d,uDir),0.);
    float lat=dot(q-mix(uA,uB,clamp(along/max(L,.001),0.,1.)),n);
    float e=1.-smoothstep(.82,1.08,abs(lat)/uRad);
    float f=smoothstep(-uLen,-uLen*.3,along)*(1.-smoothstep(L+uLen*.1,L+uLen*.6,along));
    return e*f;
  }
  float r=seg(q,t)/uRad;
  if(uShape==2) return 1.-smoothstep(.6,1.05,r);  // a flat pad
  return max(0.,1.-r);                            // a point blow
}

void main(){
  ivec2 tx=ivec2(gl_FragCoord.xy)+uOrigin;
  vec2 p=(vec2(tx)+.5)*uMM;
  vec2 st=texelFetch(uState,tx,0).rg; vec4 mk=texelFetch(uMarks,tx,0), ct=texelFetch(uCoat,tx,0);
  float h=st.r,s=st.g,h0=h,s0=s;
  vec2 n=vec2(-uDir.y,uDir.x);
  float stone=s<0.?1.:0.;

  if(uMode==0){                                   // GROOVE: cut to a depth below the surface as it was when the pass began
    float t; float d=seg(p,t); vec2 d2=uB-uA; float l=dot(p-uA-d2*t,n);
    vec2 base=texelFetch(uBase,tx,0).rg;
    float along=dot(p,uDir);
    float chat=.74+.42*vnoise(vec2(along*.085,uSeed))+.14*vnoise(vec2(along*.33,uSeed*3.))+.10*(vnoise(vec2(l*7./max(uRad,1.),along*.05+uSeed))-.5);
    if(uTine<1.5) d=max(0.,d+(vnoise(p*.8+uSeed)-.5)*uRad*.42+(vnoise(p*2.3)-.5)*uRad*.18);
    float w=uRad*(.84+.34*vnoise(vec2(along*.07+9.,uSeed)));
    float prof;
    if(uTine<1.5){ float x=d/w; prof=uSoft>.5? sqrt(max(0.,1.-x*x)) : pow(max(0.,1.-x),.8); }
    else {
      float x=l/w; float capd=length(vec2(max(d*d-l*l,0.)));
      float c=(x*.5+.5)*uTine, id=floor(c), f=abs(fract(c)-.5)*2.;
      float r1=hash21(vec2(id,uSeed)), r2=vnoise(vec2(along*(.12+.2*r1)+id*7.,uSeed+id));
      float k=smoothstep(.25,.75,r2)*(.35+.9*r1);
      prof=(abs(x)<1.&&d<w*1.02)? k*pow(1.-f,uSoft>.5?.6:1.2) : 0.;
    }
    float target=base.r-uDepth*prof*chat;
    if(prof>0.&&target<h){ float hard=base.g<0.?.25:1.; h=mix(h,target,hard); s=invS(p,h); mk.r=max(mk.r,.55+.45*prof); mk.a*=.3; }
    else if(uTine<1.5&&d<w*1.7&&d>w&&s>0.&&h>base.r-uT*.25){       // a little burr thrown up beside the cut
      float b=(1.-abs(d/w-1.3)/.4); if(b>0.) h=max(h,base.r+uT*.35*b*chat*smoothstep(.45,.7,vnoise(p*1.1+uSeed))); }
  }
  else if(uMode==1||uMode==6||uMode==10){         // CHIP: whole flakes let go, coat by coat, until the blow runs out of energy
    float cost=0.; float jet=uMode==6?1.:0.;
    float heat=clamp(mk.g*1.4,0.,1.);
    vec2 wp=p+(vnoise2(p*.055)-.5)*11.+(vnoise2(p*.27+31.)-.5)*2.6+(vnoise2(p*1.1)-.5)*.75;
    float s1=s;
    if(uMode==10){                                // FLAP: the hand lifts a sheet: one clean depth with torn sides
      float t; vec2 d2=uB-uA; float along=dot(p-uA,uDir),L=length(d2);
      float l=dot(p-uA,n);
      float tear=uRad*(1.+.22*(vnoise(vec2(dot(p,uDir)*.05+uSeed,sign(l)*5.))-.5)*2.+.1*(vnoise(vec2(dot(p,uDir)*.31,sign(l)*9.+uSeed))-.5));
      float rag=0.;
      if(along>-1.5&&along<L+1.5&&abs(l)<tear+uFlake){
        float edge=(tear-abs(l)); 
        float steps=uPow-floor(max(0.,(uFlake*.9-edge)/(uFlake*1.8)*(uPow)+(vnoise(wp*.4+uSeed)-.5)*1.6));
        steps=clamp(steps,0.,uPow);
        float baseS=texelFetch(uBase,tx,0).g;
        float L2=floor(baseS-.02)-steps+1.;
        if(steps>0.&&L2-.08<s) s=max(L2-.08,-.05);
      }
    } else { float sb=texelFetch(uBase,tx,0).g; float sn=sb;
    // angular chips: the blow is felt per plate, not per pixel, and every coat breaks a little further back than the one below it
    float cs=uFlake*.42; vec2 q=wp/cs,ip=floor(q),c=vec2(0.); float bd=9.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=ip+vec2(x,y),o=g+.08+.84*hash22(g+3.); float dd=dot(o-q,o-q); if(dd<bd){bd=dd;c=o;} }
    vec2 cm=mix(wp,c*cs,.55*(1.-.6*jet)); 
    float E=uPow*foot(cm)*(.45+1.1*vnoise(cm/(uFlake*2.2)+uSeed*7.7))-.25;
    for(int j=0;j<22;j++){                        // measured from the wall as it was when this pass began, so a pass takes whole plates
      float L=floor(sn-.02); if(L<-2.) break;
      float a=adhesion(L)*(1.-.8*heat); if(L<0.) a=L<-1.?9.:3.5;
      float need=a*(1.+.7*(vnoise(mix(wp,cm,.6)/(uFlake*.9)+L*7.13+uSeed)-.5));
      if(E<need) break; E-=need; sn=L-.08;
    } s=min(s,sn); }
    if(s<s1){ h=H(p,s)+(vnoise(p*1.7)-.5)*uT*.12; mk.r=max(mk.r,uMode==6?0.:uMode==10?.12:.42); mk.g*=.25; mk.a*=.2; }
    if(uMode==6){ float f=foot(p); mk.b=max(mk.b,smoothstep(0.,.25,f)); mk.r*=1.-.8*smoothstep(0.,.3,f); }
  }
  else if(uMode==2){                              // SAND: a flat pad takes the high spots first, then everything
    float t; float d=seg(p,t)/uRad; float f=1.-smoothstep(uSoft,1.,d);
    if(f>0.){
      vec2 c=mix(uA,uB,t); float avg=0.,wt=0.;
      for(int i=0;i<9;i++){ float a=float(i)*2.4,r=sqrt(float(i)/9.)*uRad*.95; vec2 q=(p*.5+c*.5)+vec2(cos(a),sin(a))*r; avg+=textureLod(uLow,q/uSize,0.).r; wt+=1.; }
      avg/=wt; float c0=uT*2.2;
      float hi=smoothstep(-c0*1.6,c0*.9,h-avg);
      float grit=.55+.9*vnoise(p*1.9+uSeed*3.1);
      float dh=uDepth*f*(.06+1.25*hi)*grit*(stone>0.?.12:1.);
      h-=dh; s=invS(p,h);
      float a=clamp(dh/(uT*.05),0.,1.); mk.a=max(mk.a,a*f); mk.r=max(mk.r,a*.5*vnoise(p*.4+uSeed)); mk.g*=1.-a*.5; ct.a*=1.-a*.35;
    }
  }
  else if(uMode==3){                              // BALL: a round-nosed router bit held at one height leaves scallops
    float t; float d=seg(p,t);
    float wall=0.; for(int i=0;i<5;i++){ vec2 q=uA+(i==0?vec2(0.):vec2(cos(float(i)*1.57),sin(float(i)*1.57))*uRad*.4); wall+=texelFetch(uBase,clamp(ivec2(q/uMM),ivec2(0),ivec2(uSize/uMM)-1),0).r*.2; }
    float zc=wall-uDepth;                         // uDepth = how far the tip is sunk below the wall as this pass found it
    float z=zc+(d*d)/(2.*uLen)+.03*uT*sin(d*9.+uSeed);
    if(d<uRad&&z<h){ if(stone>0.) z=mix(h,z,.3); h=z; s=invS(p,h); mk.r=max(mk.r,.25); mk.a*=.2; }
  }
  else if(uMode==4){                              // LASER: burns exactly so many coats, with a hard clean edge
    float t; vec2 d2=uB-uA; float along=dot(p-uA,uDir),L=length(d2),l=abs(dot(p-uA,n));
    float base=texelFetch(uBase,tx,0).g;
    if(along>-uLen&&along<L+uLen&&l<uRad+.3*vnoise(p*2.)){
      float target=max(floor(base-.02)-uPow+1.-.06,-.05);
      if(target<s){ s=target; h=H(p,s)+.05*uT*sin(dot(p,n)*4.); mk.r=0.; mk.a*=.2; }
      mk.g=max(mk.g*.5,.10+.12*smoothstep(uRad-2.,uRad,l));
    }
  }
  else if(uMode==5){                              // HEAT: paint softens, swells into blisters, browns
    float t; float f=1.-smoothstep(.15,1.,seg(p,t)/uRad);
    float add=uDepth*f; float g=min(1.,mk.g+add);
    float bl=0.; for(int k=0;k<2;k++){ float sc=k==0?9.:4.2; vec2 q=p/sc+float(k)*31.; vec2 ip=floor(q); 
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g2=ip+vec2(x,y),o=g2+.2+.6*hash22(g2); float r=.28+.34*hash21(g2+5.); bl=max(bl,(k==0?1.:.55)*sqrt(max(0.,1.-dot(o-q,o-q)/(r*r)))); } }
    float w0=smoothstep(.18,.75,mk.g),w1=smoothstep(.18,.75,g);
    if(s>.5) h+=bl*1.5*uT*2.2*(w1-w0);
    mk.g=g; mk.r*=1.-f*.2; mk.b*=1.-f*.5;
  }
  else if(uMode==7){                              // ACID: a wet drop eats a soft-sided channel
    float t; float d=seg(p,t)/(uRad*(.8+.5*vnoise(p*.35+uSeed)));
    float f=exp(-d*d*2.2)*step(d,1.9);
    float a2=.4+1.1*vnoise(p*.8+floor(s)*3.); 
    h-=uDepth*f*a2*(stone>0.?.05:1.); s=invS(p,h); mk.b=max(mk.b,smoothstep(.08,.5,f)); mk.r*=1.-f; 
  }
  else if(uMode==8){                              // SPRAY: fresh paint on top of everything
    float t; float d=seg(p,t)/uRad; float f=exp(-d*d*3.2);
    float sp=step(1.-f*uPow*1.3,hash21(vec2(tx)+uSeed*17.)); float a=clamp(f*uPow*.75+sp*.55*f,0.,1.);
    ct.rgb=mix(ct.rgb,uCol.rgb,ct.a<.02?1.:a); ct.a=min(1.,ct.a+a*(1.-ct.a)); mk.r*=1.-a; mk.a*=1.-a; mk.g*=1.-a;
  }
  else if(uMode==11){                             // PIECE: a shape cut all the way round drops out
    vec2 q=(p-uMaskBox.xy)/uMaskBox.zw; if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))&&texture(uMask,q).r>.5){
      float t=max(floor(texelFetch(uBase,tx,0).g-.02)-uPow+1.-.08,-.05); if(t<s){ s=t; h=H(p,s)+(vnoise(p*1.7)-.5)*uT*.12; mk.r=.12; mk.g*=.2; mk.a=0.; } }
  }
  else if(uMode==9){                              // WIPE: time passing: water dries
    mk.b=max(0.,mk.b-uDepth);
  }

  if(s>s0) s=min(s,uN-.02);
  if(s0-s>.18) ct.a=0.; else if(h0-h>uT*.12) ct.a*=.55;
  oState=vec4(h,s,0.,1.); oMarks=mk; oCoat=ct;
}`;

const LOW = HEAD + `
layout(location=0) out vec4 o; uniform vec2 uLowSize; uniform ivec2 uDims;
void main(){ vec2 uv0=(gl_FragCoord.xy-.5)/uLowSize; vec2 a=vec2(0.); vec2 step_=vec2(uDims)/uLowSize;
  ivec2 b=ivec2(uv0*vec2(uDims)); float mn=1e9;
  for(int y=0;y<4;y++)for(int x=0;x<4;x++){ vec2 v=texelFetch(uState,min(b+ivec2((vec2(x,y)+.5)*step_*.25),uDims-1),0).rg; a+=v; mn=min(mn,v.r); }
  o=vec4(a/16.,mn,1.); }`;

const INIT = HEAD + `
uniform float uAge;
layout(location=0) out vec4 oState; layout(location=1) out vec4 oMarks; layout(location=2) out vec4 oCoat;
void main(){ vec2 p=(gl_FragCoord.xy+vec2(uOrigin))*uMM; float s=uN-.06;
  // the crust of paint ends in a broken edge: whole plates have let go, down to the bare wall
  vec2 q=min(p,uSize-p); float cor=length(max(vec2(60.)-q,0.)); float d=cor>0.?60.-cor:1e3;
  vec2 w=p+(vnoise2(p*.05)-.5)*16.+(vnoise2(p*.24)-.5)*4.+(vnoise2(p*1.1)-.5)*.8;
  float e=d-9.-26.*vnoise(w*.021+3.)-9.*vnoise(w*.09);
  float run=5.+20.*vnoise(w*.013+40.); float k=e/run;
  if(k<1.){ float steps=5.+floor(5.*vnoise(w*.017+9.)); float g=k+(vnoise(w*.11+floor(k*steps)*9.)-.5)*.22; s=g<0.?-1.55:min(s,floor(uN*floor(g*steps+1.)/(steps+1.))-.08); if(g>=0.&&s<1.) s=1.-.08; }
  float h=H(p,s); if(s<uN-1.) h+=(vnoise(p*1.7)-.5)*uT*.12;
  oState=vec4(h,s,0.,1.); oMarks=vec4(s<uN-1.?.22:0.,0.,0.,0.); oCoat=vec4(0.); }`;

export class Sim {
  constructor(gl, { w, h, widthMM, heightMM }) {
    this.gl = gl; this.w = w; this.h = h; this.size = [widthMM, heightMM]; this.mm = widthMM / w;
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This browser cannot draw to float textures, which the wall needs.');
    this.floatLinear = !!gl.getExtension('OES_texture_float_linear');
    this.lw = Math.round(512 * Math.max(1, widthMM / 1920)); this.lh = Math.round(512 * h / w);
    this.N = 100; this.T = .22;
    const L = this.floatLinear ? gl.LINEAR : gl.NEAREST;
    const tex = (fmt, W, H, filt) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, W, H);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filt], [gl.TEXTURE_MAG_FILTER, filt], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    this.state = tex(gl.RG32F, w, h, L); this.base = tex(gl.RG32F, w, h, gl.NEAREST);
    this.marks = tex(gl.RGBA8, w, h, gl.LINEAR); this.coat = tex(gl.RGBA8, w, h, gl.LINEAR);
    this.tmp = [tex(gl.RG32F, TILE, TILE, gl.NEAREST), tex(gl.RGBA8, TILE, TILE, gl.NEAREST), tex(gl.RGBA8, TILE, TILE, gl.NEAREST)];
    this.low = tex(gl.RGBA16F, this.lw, this.lh, gl.LINEAR); this.lowF = tex(gl.RGBA32F, 64, 64, gl.NEAREST);
    const fbo = ts => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
      gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (ok !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer ' + ok); return f; };
    this.fTmp = fbo(this.tmp); this.fAll = fbo([this.state, this.marks, this.coat]);
    this.dst = [fbo([this.state]), fbo([this.marks]), fbo([this.coat])]; this.src = this.tmp.map(t => fbo([t]));
    this.fBase = fbo([this.base]); this.fLow = fbo([this.low]); this.fPeek = fbo([this.lowF]);
    const vb = this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.pOp = this.program(OP); this.pLow = this.program(LOW); this.pInit = this.program(INIT);
    this.dirty = null; this.passBox = null; this.queue = []; this.peekState = { x: 0, y: 0, data: null, fence: null };
    this.pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, 64 * 64 * 16, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.peekF = new Float32Array(64 * 64 * 4);
    this.undoTiles = []; this.stroke = null; this.worn = new Set(); this.clock = 0; // worn: the tiles touched since the wall was new. clock: ms, moved on by the frame loop
  }

  program(fs) {
    const gl = this.gl, mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const v = mk(gl.VERTEX_SHADER, VERT), f = mk(gl.FRAGMENT_SHADER, fs), p = gl.createProgram();
    gl.attachShader(p, v); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('sim shader: ' + gl.getShaderInfoLog(f) + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
    return { p, u };
  }

  use(prog, vals) {
    const gl = this.gl; gl.useProgram(prog.p); gl.bindVertexArray(this.vao); this.unit = 0;
    const all = { uState: this.state, uMarks: this.marks, uCoat: this.coat, uLow: this.low, uBase: this.base, uField: this.field, uSize: this.size, uMM: this.mm, uN: this.N, uT: this.T, ...vals };
    for (const k in all) this.set(prog, k, all[k]);
  }
  set(prog, k, v) {
    const gl = this.gl, e = prog.u[k]; if (!e || v == null) return; const [l, t] = e;
    if (t === gl.SAMPLER_2D || t === gl.SAMPLER_3D) { const u = this.unit++; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(t === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, v); gl.uniform1i(l, u); }
    else if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.INT) gl.uniform1i(l, v);
    else if (t === gl.FLOAT_VEC2) gl.uniform2f(l, v[0], v[1]); else if (t === gl.INT_VEC2) gl.uniform2i(l, v[0], v[1]);
    else if (t === gl.FLOAT_VEC4) gl.uniform4f(l, v[0], v[1], v[2], v[3]);
  }

  setField(half, fw, fh, N, T) {
    const gl = this.gl; if (this.field) gl.deleteTexture(this.field);
    this.N = N; this.T = T; this.field = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, this.field);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R16F, fw, fh, N + 1);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, fw, fh, N + 1, gl.RED, gl.HALF_FLOAT, half);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  begin() { const gl = this.gl; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true); }

  // a fresh wall
  reset() {
    const gl = this.gl; this.begin(); if (this.take && !this.take.fresh) { for (const k of this.worn) this.keepTile(k); this.take.fresh = true; } this.worn.clear(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fAll); gl.viewport(0, 0, this.w, this.h);
    this.use(this.pInit, { uOrigin: [0, 0] }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.copyBase([0, 0, this.w, this.h]); this.updateLow([0, 0, this.w, this.h]); this.clearUndo(); this.passBox = null; this.wetUntil = 0;
  }

  copyBase([x, y, w, h]) { if (w <= 0 || h <= 0) return; if (this.take) this.each([x, y, w, h], k => this.keepTile(k)); const gl = this.gl; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.dst[0]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fBase); gl.blitFramebuffer(x, y, x + w, y + h, x, y, x + w, y + h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }

  // start a new pass: grooves are measured from the surface as it is now
  newPass() { if (this.passBox) { this.begin(); this.copyBase(this.passBox); this.passBox = null; } }

  box(a, b, r) {
    const k = 1 / this.mm, x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r) * k)), y0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r) * k));
    const x1 = Math.min(this.w, Math.ceil((Math.max(a[0], b[0]) + r) * k)), y1 = Math.min(this.h, Math.ceil((Math.max(a[1], b[1]) + r) * k));
    return [x0, y0, x1 - x0, y1 - y0];
  }

  // o: { mode, a:[mm], b:[mm], reach:mm, ...uniforms }
  op(o) {
    if (o.mode === MODE.GROOVE && o.rad < this.mm * .8) o.rad = this.mm * .8; // thinner than the grid would vanish
    const gl = this.gl, bx = this.box(o.a, o.b, o.reach ?? o.rad * 1.2); if (bx[2] <= 0 || bx[3] <= 0) return;
    let dx = o.b[0] - o.a[0], dy = o.b[1] - o.a[1]; const l = Math.hypot(dx, dy); const dir = o.dir || (l > 1e-4 ? [dx / l, dy / l] : [1, 0]);
    this.begin(); this.each(bx, k => { this.worn.add(k); if (this.take) this.keepTile(k); }); this.saveUndo(bx);
    this.use(this.pOp, { uMode: o.mode, uA: o.a, uB: o.b, uDir: dir, uRad: o.rad, uPow: o.pow ?? 1, uFlake: o.flake ?? 8, uSeed: o.seed ?? 0, uLen: o.len ?? 4, uDepth: o.depth ?? 0, uTine: o.tine ?? 1, uSoft: o.soft ?? 0, uShape: o.shape ?? 0, uCol: o.col ?? [0, 0, 0, 0], uTime: 0, uMask: o.mask || this.marks, uMaskBox: o.maskBox || [0, 0, 1, 1] });
    for (let y = bx[1]; y < bx[1] + bx[3]; y += TILE) for (let x = bx[0]; x < bx[0] + bx[2]; x += TILE) {
      const w = Math.min(TILE, bx[0] + bx[2] - x), h = Math.min(TILE, bx[1] + bx[3] - y);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fTmp); gl.viewport(0, 0, w, h); this.set(this.pOp, 'uOrigin', [x, y]); gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (let i = 0; i < 3; i++) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.src[i]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.dst[i]); gl.blitFramebuffer(0, 0, w, h, x, y, x + w, y + h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    }
    this.dirty = union(this.dirty, bx); this.passBox = union(this.passBox, bx); this.touched = true;
    if (o.mode === MODE.JET || o.mode === MODE.ACID) { this.wetUntil = this.clock + 40000; this.wet = union(this.wet, bx); }
  }

  // drop out a closed shape (list of mm points), so many coats deep
  piece(pts, coats) { this.mask(pts, (mask, b) => this.op({ mode: MODE.PIECE, a: [b[0], b[1]], b: [b[0] + b[2], b[1] + b[3]], rad: 1, reach: 1, pow: coats, mask, maskBox: b })); }
  mask(pts, fn) {
    const gl = this.gl, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, S = 512;
    const c = this.maskCanvas ||= Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.fillStyle = '#fff'; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((p[0] - x0) / w * S, (p[1] - y0) / h * S)); g.fill();
    if (!this.maskTex) { this.maskTex = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    fn(this.maskTex, [x0, y0, w, h]);
  }

  updateLow([x, y, w, h]) {
    const gl = this.gl, kx = this.lw / this.w, ky = this.lh / this.h;
    const x0 = Math.max(0, Math.floor(x * kx) - 1), y0 = Math.max(0, Math.floor(y * ky) - 1), x1 = Math.min(this.lw, Math.ceil((x + w) * kx) + 1), y1 = Math.min(this.lh, Math.ceil((y + h) * ky) + 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fLow); gl.viewport(0, 0, this.lw, this.lh); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0);
    this.use(this.pLow, { uLowSize: [this.lw, this.lh], uDims: [this.w, this.h] }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  }

  // call once a frame after the tools; returns true if GL state was touched
  flush(peekAt) {
    const gl = this.gl; let used = this.touched; this.touched = false;
    if (this.wetUntil && this.clock > (this.nextDry || 0)) {
      this.nextDry = this.clock + 700; used = true; const u = this.noUndo; this.noUndo = true;
      const d = this.dirty, pb = this.passBox; const W = this.wet || [0, 0, this.w, this.h], m = this.mm; this.op({ mode: MODE.WIPE, a: [W[0] * m, W[1] * m], b: [(W[0] + W[2]) * m, (W[1] + W[3]) * m], rad: 1, reach: 0, depth: .018 }); this.dirty = d; this.passBox = pb; this.noUndo = u; this.touched = false;
      if (this.clock > this.wetUntil) { this.wetUntil = 0; this.wet = null; }
    }
    if (this.dirty) { this.begin(); this.updateLow(this.dirty); this.dirty = null; used = true; }
    if (peekAt) used = this.peek(peekAt) || used;
    if (used) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); }
    return used;
  }

  // read the height and layer round the tool back to the CPU without stalling the card (while a video is written it may stall: `sync`)
  peek([mx, my]) {
    const gl = this.gl, P = this.peekState; if (this.sync && P.fence) { gl.deleteSync(P.fence); P.fence = null; }
    if (P.fence) {
      const st = gl.clientWaitSync(P.fence, 0, 0); if (st === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(P.fence); P.fence = null; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.peekF); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      P.x = P.nx; P.y = P.ny; P.data = this.peekF; return true;
    }
    const x = Math.max(0, Math.min(this.lw - 64, Math.round(mx / this.size[0] * this.lw) - 32)), y = Math.max(0, Math.min(this.lh - 64, Math.round(my / this.size[1] * this.lh) - 32));
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fLow); if (this.sync) { gl.readPixels(x, y, 64, 64, gl.RGBA, gl.FLOAT, this.peekF); P.x = x; P.y = y; P.data = this.peekF; return true; } gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.readPixels(x, y, 64, 64, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    P.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); P.nx = x; P.ny = y; return true;
  }
  // [height mm, layer] near a point, from the last read-back
  at(mx, my) {
    const P = this.peekState; if (!P.data) return [this.N * this.T, this.N];
    const x = Math.max(0, Math.min(63, Math.round(mx / this.size[0] * this.lw) - P.x)), y = Math.max(0, Math.min(63, Math.round(my / this.size[1] * this.lh) - P.y)), i = (y * 64 + x) * 4;
    return [P.data[i], P.data[i + 1]];
  }

  // ── undo: the 256 px tiles a stroke touches are copied aside the first time it touches them ──
  clearUndo() { for (const s of this.undoTiles) this.freeStroke(s); this.undoTiles = []; this.stroke = null; }
  beginStroke() { this.stroke = { tiles: new Map() }; this.undoTiles.push(this.stroke); this.trimUndo(); }
  endStroke() { if (this.stroke && !this.stroke.tiles.size) this.undoTiles.pop(); this.stroke = null; }
  freeTile(t) { (this.pool ||= []).push(t); }
  freeStroke(s) { if (!this.take?.undo.includes(s)) for (const t of s.tiles.values()) this.freeTile(t); } // a take needs the strokes it began with
  trimUndo() { const max = this.maxTiles ||= Math.round(180 * 3072 * 1920 / (this.w * this.h) + 20); let n = this.undoTiles.reduce((a, s) => a + s.tiles.size, 0);
    while (n > max && this.undoTiles.length > 1) { const s = this.undoTiles.shift(); n -= s.tiles.size; this.freeStroke(s); } }
  each([x, y, w, h], fn) { const S = 256; for (let ty = Math.floor(y / S); ty <= Math.floor((y + h - 1) / S); ty++) for (let tx = Math.floor(x / S); tx <= Math.floor((x + w - 1) / S); tx++) fn(ty * 1000 + tx, tx, ty); }
  newTile(...f) { const gl = this.gl; return f.map(f => { const o = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o); gl.texStorage2D(gl.TEXTURE_2D, 1, f, 256, 256); return o; }); }
  saveUndo(bx) {
    if (!this.stroke || this.noUndo) return; const gl = this.gl;
    this.each(bx, (k, tx, ty) => { if (this.stroke.tiles.has(k)) return; const t = this.pool?.pop() || this.newTile(gl.RG32F, gl.RGBA8, gl.RGBA8); this.tileCopy(t, tx, ty, true); this.stroke.tiles.set(k, t); });
  }
  tileCopy(t, tx, ty, save) {
    const gl = this.gl, S = 256, x = tx * S, y = ty * S, w = Math.min(S, this.w - x), h = Math.min(S, this.h - y); if (w <= 0 || h <= 0) return;
    this.fTile ||= gl.createFramebuffer();
    for (let i = 0; i < t.length; i++) { const f = this.dst[i] || this.fBase; // a take keeps the base as well
      gl.bindFramebuffer(save ? gl.DRAW_FRAMEBUFFER : gl.READ_FRAMEBUFFER, this.fTile); gl.framebufferTexture2D(save ? gl.DRAW_FRAMEBUFFER : gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t[i], 0);
      gl.bindFramebuffer(save ? gl.READ_FRAMEBUFFER : gl.DRAW_FRAMEBUFFER, f);
      if (save) gl.blitFramebuffer(x, y, x + w, y + h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); else gl.blitFramebuffer(0, 0, w, h, x, y, x + w, y + h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
  }
  undo() {
    const s = this.undoTiles.pop(); if (!s) return false; this.begin(); let bx = null;
    for (const [k, t] of s.tiles) { const ty = Math.floor(k / 1000), tx = k % 1000; if (this.take) this.keepTile(k); this.tileCopy(t, tx, ty, false); bx = union(bx, [tx * 256, ty * 256, Math.min(256, this.w - tx * 256), Math.min(256, this.h - ty * 256)]); }
    this.freeStroke(s); if (bx) { this.copyBase(bx); this.dirty = union(this.dirty, bx); } this.passBox = null; this.touched = true; return true;
  }

  // ── a take: from hold() on, every tile is copied aside before it changes for the first time; back() puts it all where it was.
  // After a new wall there is nothing left to copy: tiles that were never touched come back by painting the wall again ──
  hold() { this.take = { tiles: new Map(), undo: [...this.undoTiles], worn: new Set(this.worn), passBox: this.passBox, wet: this.wet, wetUntil: this.wetUntil, nextDry: this.nextDry }; }
  keepTile(k) { const K = this.take, gl = this.gl; if (K.fresh || K.tiles.has(k)) return; const t = this.newTile(gl.RG32F, gl.RGBA8, gl.RGBA8, gl.RG32F); this.tileCopy(t, k % 1000, Math.floor(k / 1000), true); K.tiles.set(k, t); }
  back() { // when the take had a new wall, reset() has to run first
    const K = this.take, gl = this.gl; if (!K) return; this.take = null; this.begin(); for (const s of this.undoTiles) if (!K.undo.includes(s)) this.freeStroke(s);
    for (const [k, t] of K.tiles) { this.tileCopy(t, k % 1000, Math.floor(k / 1000), false); t.forEach(o => gl.deleteTexture(o)); }
    Object.assign(this, { undoTiles: K.undo, stroke: null, worn: K.worn, passBox: K.passBox, wet: K.wet, wetUntil: K.wetUntil, nextDry: K.nextDry, dirty: null, touched: true }); this.updateLow([0, 0, this.w, this.h]);
  }
  trimPool() { while (this.pool?.length > 40) this.pool.pop().forEach(o => this.gl.deleteTexture(o)); }
}

function union(a, b) { if (!a) return b && [...b]; if (!b) return a; const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]); return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y]; }
