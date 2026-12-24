// What things are made of. STUFF: the materials. MADE: which part of which model is which material.
// LOOK: how each family of materials breaks, in the shader; js/touch.js has what every tool does to it.
//
// a: what turns up first under the surface, b: what turns up deeper. deep: mm from the skin to the bottom of the
// deepest cut, from/to: the cut depth (0..1) where that slope begins and ends. dent: metres a full dent goes in.
// k: four numbers the family reads as it likes, light: how easily it is knocked about
export const STUFF = {
  // paint over steel: [metal, rust, enamel, how thin the undercoat is]
  metal: { look: 'coat', a: [.175, .172, .165], b: [.31, .305, .30], k: [.95, .55, 0, 0], deep: .5, from: .25, to: .7, dent: .030, chip: [.45, .45, .44] },
  iron: { look: 'coat', a: [.175, .172, .165], b: [.30, .295, .29], k: [.9, .55, 0, 0], deep: .5, from: .25, to: .7, dent: .006, chip: [.45, .45, .44] }, // thick: it chips but it does not give
  enamel: { look: 'coat', a: [.035, .036, .045], b: [.33, .32, .31], k: [.85, .5, 1, 0], deep: .9, from: .26, to: .40, dent: .012, chip: [.86, .85, .80] },
  tin: { look: 'coat', a: [.80, .79, .76], b: [.80, .80, .81], k: [1, .06, 0, 1], deep: .2, from: .25, to: .7, dent: .012, chip: [.62, .62, .62], light: 3, thin: 1 },
  // bare metal: [how bright it is where it is fresh, rust in the pits, 0, 0]
  steel: { look: 'bare', a: [.20, .17, .15], b: [.40, .395, .39], k: [1, .5, 0, 0], deep: 1.4, from: .15, to: .95, dent: .006, chip: [.26, .16, .10] },
  chrome: { look: 'bare', a: [.42, .41, .40], b: [.70, .70, .71], k: [1, .1, 0, 0], deep: .7, from: .15, to: .95, dent: .010, chip: [.6, .6, .6], light: 2 },
  // cloth: [size of the weave in mm, foam under it, sheen, how much of the old shine goes]
  cloth: { look: 'cloth', a: [.40, .345, .245], b: [.79, .695, .49], k: [1.35, 1, .55, 1], deep: 13, from: .50, to: 1, dent: .045, chip: [.72, .60, .30] },
  linen: { look: 'cloth', a: [.62, .56, .46], b: [.1, .1, .1], k: [1.0, 0, .3, 1], deep: 2, from: .5, to: 1, dent: .02, chip: [.72, .66, .55] },
  // dyed right through: [how white it goes under stress, how thick (1: a hole shows the dark inside), how it burns (0 brown, 1 sooty), gloss of melted stuff]
  plastic: { look: 'solid', a: [-1, 0, 0], b: [.006, .006, .007], k: [.21, 1, .6, .13], deep: 3.2, from: .12, to: .95, dent: .016, chip: [.16, .14, .12], light: 1.4 },
  pvc: { look: 'solid', a: [.86, .16, .018], b: [.02, .008, .004], k: [.42, 1, .8, .16], deep: 3.6, from: .12, to: .95, dent: .030, chip: [.95, .42, .14], light: 2, soft: 1 },
  rubber: { look: 'solid', a: [.017, .016, .0155], b: [.004, .004, .004], k: [.055, 0, 1, .30], deep: 6, from: .15, to: .9, dent: .020, chip: [.05, .05, .05], light: .5 },
  film: { look: 'film', a: [.10, .105, .085], b: [.02, .02, .018], k: [0, 0, 0, 0], deep: 0, from: .5, to: .6, dent: .050, chip: [.03, .035, .025], light: 4, thin: 1 },
  // wood: [grain (0 along x, 1 along y), old paint on it, stained or varnished, 0]
  wood: { look: 'wood', a: [.60, .44, .27], b: [.50, .35, .20], k: [0, 0, 0, 0], deep: 6, from: .12, to: .95, dent: .010, chip: [.66, .51, .34] },
  oldwood: { look: 'wood', a: [.47, .35, .22], b: [.40, .28, .165], k: [0, 0, 0, 0], deep: 6, from: .12, to: .95, dent: .010, chip: [.42, .33, .22] },
  varnish: { look: 'wood', a: [.62, .43, .25], b: [.55, .37, .20], k: [1, 0, 1, 0], deep: 5, from: .16, to: .95, dent: .008, chip: [.62, .44, .26], light: 1.5 },
  paintwood: { look: 'wood', a: [.62, .57, .46], b: [.47, .32, .185], k: [1, 1, 1, 0], deep: 5, from: .25, to: .95, dent: .008, chip: [.50, .38, .25] },
  card: { look: 'card', a: [.60, .455, .30], b: [.30, .21, .13], k: [5.2, 1, 0, 0], deep: 4.5, from: .22, to: .80, dent: .030, chip: [.62, .48, .32], light: 3, thin: 1 },
  paper: { look: 'card', a: [.74, .71, .65], b: [.1, .1, .1], k: [0, 0, 0, 0], deep: .5, from: .3, to: .6, dent: .004, chip: [.8, .78, .72], light: 3, thin: 1 },
  // stone and what is poured: [metal rubs off on it, pebbles in it, how powdery, 0]
  stone: { look: 'stone', a: [.60, .30, .19], b: [.47, .215, .135], k: [.25, 0, .8, 0], deep: 9, from: .18, to: .95, dent: .004, chip: [.60, .33, .22] },
  whitebrick: { look: 'stone', a: [.66, .61, .53], b: [.52, .46, .38], k: [.6, 0, .5, 0], deep: 9, from: .18, to: .95, dent: .004, chip: [.75, .72, .66] },
  concrete: { look: 'stone', a: [.60, .59, .56], b: [.47, .46, .44], k: [1, 1, .35, 0], deep: 9, from: .20, to: .95, dent: .004, chip: [.62, .61, .58] },
  plaster: { look: 'stone', a: [.84, .82, .78], b: [.66, .61, .54], k: [.35, 0, 1, 0], deep: 9, from: .12, to: .95, dent: .004, chip: [.84, .82, .77] },
  glass: { look: 'glass', a: [.62, .68, .67], b: [.80, .86, .85], k: [0, 0, 0, 0], deep: 0, from: 0, to: 1, dent: 0, chip: [.78, .86, .85] },
  inside: { look: 'glass', a: [.1, .1, .1], b: [.1, .1, .1], k: [0, 0, 0, 0], deep: 0, from: 0, to: 1, dent: 0, chip: [.5, .5, .5] },
  crt: { look: 'glass', a: [.62, .68, .67], b: [.80, .86, .85], k: [1, 0, 0, 0], deep: 0, from: 0, to: 1, dent: 0, chip: [.60, .66, .66] },
};
for (const k of Object.values(STUFF)) k.metal = k.look === 'coat' || k.look === 'bare';

// a part is a material, or [material, other, rule]: the other one is used where the rule holds (a third material and its rule may follow). A rule is GLSL. It knows
// p (metres on the model as it stands, y up, z towards you) and c (the colour of the surface there).
// '*' is every part of the model that has no name here. grain: where a rule holds the wood runs the other way
const box = (x0, x1, y0, y1) => `(p.x>${x0.toFixed(3)}&&p.x<${x1.toFixed(3)}&&p.y>${y0.toFixed(3)}&&p.y<${y1.toFixed(3)})`, disc = (x, y, r) => `length(p.xy-vec2(${x.toFixed(3)},${y.toFixed(3)}))<${r.toFixed(3)}`;
const CANS = { '*': 'tin' };
export const MADE = {
  armchair: { leather_mat: 'cloth', wood_mat: 'varnish', buttons_mat: 'chrome' },
  tv: { Glass: 'crt', glassBack: 'inside', Metal: 'chrome', '*': 'plastic' },
  fridge: { '*': 'enamel' }, radiator: { cloth: 'linen', '*': 'iron' }, chair: { '*': 'varnish', grain: `p.y>.785||abs(p.y-.455)<.045` },
  door_old: { '*': 'paintwood' }, crate: { '*': 'oldwood' }, pallet: { '*': 'wood' }, door: { '*': ['metal', 'steel', box(-.425, -.32, .787, 1.09)] },
  painttin: CANS, painttin_open: CANS, can: CANS, can_beer: CANS, can_crushed: CANS, can_crushed_b: CANS, spraycan: { '*': ['tin', 'plastic', 'p.y>.097'] },
  trashbag: { '*': 'film' }, cardboard: { MAT_Paper_Decal: 'paper', '*': 'card' }, cone: { '*': 'pvc' }, tyres: { '*': 'rubber' },
  jersey: { '*': ['concrete', 'steel', 'c.r>c.g*1.42&&p.y>.33&&(p.x<-.58||p.y>.6&&p.x>-.33&&p.x<-.12)'] },
  trolley: { Material: 'chrome', 'Material.007': 'chrome', 'Material.004': 'steel', 'Material.011': 'rubber', 'Material.012': 'rubber', 'Material.003': 'rubber', '*': 'plastic' },
  barrel: { '*': 'metal' }, barrel_b: { '*': 'metal' }, barrel_c: { '*': 'metal' }, dumpster: { '*': ['metal', 'plastic', 'p.y>1.18&&c.g<.045'] }, drainpipe: { '*': 'metal' }, shutter: { '*': 'metal' },
  shutter_graffiti: { '*': ['stone', 'metal', box(-1.30, 1.12, -1, 2.45) + '||' + box(-1.37, 1.24, 2.4, 2.78)] },
  ebox: { '*': ['whitebrick', 'metal', box(-.47, .54, .155, 1.2) + '||p.y>1.19'] }, signalbox: { '*': ['metal', 'plastic', box(-.285, -.22, .43, .65)] },
  container: { container_floor: 'oldwood', '*': 'metal' }, bogie: { '*': 'steel' }, track: { sleeper_wood: 'oldwood', '*': 'steel' },
  van: { bodypaint: 'metal', windscreen: 'glass', '*': ['plastic', 'rubber', `(${disc(-1.66, .36, .39)}&&!(${disc(-1.66, .36, .18)}))||(${disc(1.467, .36, .39)}&&!(${disc(1.467, .36, .18)}))`, 'metal', `${disc(-1.66, .36, .18)}||${disc(1.467, .36, .18)}`] },
  car: { bodypaint: 'metal', car_glass: 'glass', car_trim: ['plastic', 'chrome', 'abs(p.x)>1.8&&p.y<.6'], '*': ['steel', 'rubber', `(${disc(-1.38, .31, .36)}&&!(${disc(-1.38, .31, .195)}))||(${disc(1.087, .31, .36)}&&!(${disc(1.087, .31, .195)}))`] },
  bench: { '*': ['varnish', 'metal', 'p.y<.36'], grain: 'p.y>=.0' },
};
// what the part of a model with this name is made of: { kinds: [one, other?, third?], rule, rule2, grain }
export function madeOf(model, part, fallback = 'metal') { const M = MADE[model], k = M?.[part] ?? M?.['*'] ?? fallback, [a, b, rule, d, rule2] = Array.isArray(k) ? k : [k]; return { kinds: [a, b, d].filter(Boolean), rule: b ? rule : '', rule2: d ? rule2 : '', grain: M?.grain || '' }; }

// ── how it looks where it is hurt ──
// All of it runs on: r how deep the cut is (0..1, its edge already broken up), bDm the raw map (r cut, g dent, b wet, a burnt),
// bMm mm across the front, bFw mm per pixel, bB the colour, bRo/bRk roughness and how much of it counts, bMt/bMk the same for metal,
// bHg slope added on the front plane, bQg slope along the weave (bQ, mm along the cloth). mA mB mK are a, b, k from above.
export const HELP = /* glsl */`
float bFade(float mm){ return clamp(1.7-bFwG*.9/mm,0.,1.); } // detail this big, gone before it shimmers
vec3 bVor(vec2 p){ vec2 i=floor(p),f=fract(p); vec3 o=vec3(9.,0.,0.); float d2=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),h=hash22(i+g),e=g+h-f; float d=dot(e,e); if(d<o.x){ d2=o.x; o=vec3(d,e); } else d2=min(d2,d); } return vec3(sqrt(o.x),sqrt(d2)-sqrt(o.x),hash21(i+o.yz+f)); }
vec2 bNg(vec2 p){ float a=vnoise(p); return vec2(vnoise(p+vec2(.3,0.))-a,vnoise(p+vec2(0.,.3))-a)*3.3; }
vec3 bBump(vec3 p,vec3 N,vec2 q,vec2 g,float s){ vec3 sx=dFdx(p),sy=dFdy(p),R1=cross(sy,N),R2=cross(N,sx); float det=dot(sx,R1)*s; vec2 d=vec2(dot(g,dFdx(q)),dot(g,dFdy(q)))*.001; return normalize(abs(det)*N-sign(det)*(d.x*R1+d.y*R2)); }
`;
// how it looks before anybody touches it, where the model alone won't do from close by
export const SKIN = {
  // moulded plastic has a fine grain, and years of dust in it
  solid: `{ float f=bFade(.7); vec2 g=bNg(bMm*1.05)*.10+bNg(bMm*2.3)*.06; bHg+=g*f*(1.-smoothstep(.03,.2,r))*(1.-smoothstep(.1,.3,bu)); bB*=1.+(vnoise(bMm*1.9)-.5)*.16*f; }`,
  // the front of the tube: polished glass under a film of dust, which anything that rubs over it takes off
  crt: `{ float du=(.20+.34*fbm(bMm*vec2(.012,.007)+4.))*(.80+.25*vnoise(bMm*.35)+.25*vnoise(bMm*1.7)*bFade(.8)); vec3 v=bVor(bMm*.55); float sp=(1.-smoothstep(.05,.10+.14*fract(v.z*9.1),v.x))*step(.72,v.z)*bFade(.6); du=clamp(du+sp*.22,0.,1.)*(1.-smoothstep(.008,.04,r))*(1.-smoothstep(.03,.3,texture2D(uWet,bU).r*bSide))*(1.-smoothstep(.05,.2,bu)); bB=mix(bB,vec3(.34,.31,.27),du*.16); diffuseColor.a=max(diffuseColor.a,.35+du*.25); bRo=mix(.05,.42,du); bRk=1.; bMk=1.; bMt=0.; }`,
};
export const LOOK = {
  coat: `{ r+=((vnoise(bMm*.55)-.5)*.10+(vnoise(bMm*2.)-.5)*.05)*step(.02,bDm.r); float en=mK.z, sc=smoothstep(.03,.22,r),pr=smoothstep(.30,.33,r),me=smoothstep(mix(.60,.36,max(en,mK.w)),mix(.64,.42,max(en,mK.w)),r); float br=mix(vnoise(vec2(bMm.x*.08,bMm.y*2.2)),vnoise(bMm*.35),en);
      vec3 mark=mix(bB*1.35+.07,mix(bB,vec3(.36,.36,.37),.75),en); bB=mix(bB,mark,sc*mix(.7,.45+.5*step(.45,vnoise(bMm*1.4)),en)); if(en>.5) bB=mix(bB,vec3(.88,.86,.80),smoothstep(.17,.25,r)*(1.-pr)*.6);
      vec3 un=mA*(.85+.3*vnoise(bMm*.4)), ba=mB*mix(.50+1.0*br,.8+.35*br,en); bB=mix(bB,un,pr); float ru=smoothstep(.52,.75,fbm(bMm*.05+5.))*smoothstep(.30,.36,r)*(1.-smoothstep(.60,.72,r)*(1.-en))*mK.y; bB=mix(bB,ba,me); bB=mix(bB,vec3(.24,.095,.035)*(.6+.8*vnoise(bMm*.9)),ru);
      if(en>.5) bB*=1.-.35*smoothstep(.5,.62,vnoise(bMm*.16+3.))*me; me*=1.-ru*.9; bRo=mix(.85,mix(.74-.24*br,.55,en),me); bRk=max(sc*mix(.5,.25,en),pr); bMt=mK.x; bMk=me;
      float bn=smoothstep(.12,.9,bu); float bl=smoothstep(.10,.35,bu)*(1.-bn); if(en<.5&&bl>.01){ vec2 q=bMm+vnoise2(bMm*.2)*3.; vec3 v=bVor(q*.12), v2=bVor(q*.29+4.); float d1=1.-smoothstep(.30,.42,v.x), d2=(1.-smoothstep(.30,.42,v2.x))*(1.-d1); bHg-=(v.yz*d1*2.+v2.yz*d2*1.8)*bl; bB*=1.-.25*bl; } bBurn(bn,vec3(.018,.015,.013)); }`,
  bare: `{ r+=(vnoise(bMm*1.6)-.5)*.05*step(.02,bDm.r); float sc=smoothstep(.03,.20,r), sl=vnoise(vec2(dot(bMm,vec2(.8,.6))*.12,dot(bMm,vec2(-.6,.8))*2.6)); vec3 fr=mB*(.72+.5*sl); float ru=smoothstep(.55,.72,fbm(bMm*.09))*(1.-smoothstep(.3,.6,r))*mK.y; float f=sc*(1.-ru); bB=mix(bB,fr,f); bRo=mix(.26,.46,sl); bRk=f; bMt=1.; bMk=f;
      // heat colours the skin of clean steel: straw, purple, blue, then grey scale
      vec3 t=mix(vec3(1.),vec3(1.,.80,.42),smoothstep(.06,.18,bu)); t=mix(t,vec3(.62,.36,.60),smoothstep(.20,.32,bu)); t=mix(t,vec3(.28,.40,.72),smoothstep(.34,.46,bu)); t=mix(t,vec3(.42,.46,.48),smoothstep(.5,.65,bu)); bB*=mix(vec3(1.),t,max(f,mK.x*.35)); bBurn(smoothstep(.62,1.,bu)*.85,vec3(.05,.045,.042)); }`,
  solid: `{ if(mA.x<0.) mA=(bB+.004)*1.12; r+=((vnoise(bMm*.8)-.5)*.05+(vnoise(bMm*3.)-.5)*.05)*step(.02,bDm.r); float str=vnoise(vec2(bMm.x+bMm.y,bMm.x-bMm.y)*vec2(.9,1.1)), f3=vnoise(bMm*4.7), sc=smoothstep(.02,.15,r); if(mK.x<.1) bB=mix(bB,mA*(1.5+1.2*str),sc*.8); float in_=smoothstep(.22,.42,r), thr=mK.y*smoothstep(.90,.95,r);
      vec3 wh=bB+(1.-bB)*mK.x*(.35+.65*str)*(.7+.6*f3); bB=mix(bB,wh,sc*(1.-in_*.75)); vec3 co=mA*(.8+.35*f3); bB=mix(bB,co+(1.-co)*mK.x*(.16+.30*f3*str),in_); bB=mix(bB,mB,thr); bRo=mix(.62,.78,f3); bRk=sc*.9;
      bHg+=bNg(bMm*2.1)*sc*.35*(1.-thr)*bFade(.5);
      // hot plastic goes glossy, sags in drips, blisters, then turns black
      if(bu>.02){ float gl=smoothstep(.07,.30,bu),bb=smoothstep(.38,.60,bu),ch=smoothstep(.62,.95,bu); vec2 w=bMm*vec2(.075,.028); bHg+=bNg(w+vnoise2(w*1.7)*.8)*gl*.55; vec3 v=bVor(bMm*.16+3.); float dome=bb*smoothstep(.62,.30,v.x)*step(.35,v.z); vec3 v2=bVor(bMm*.42); float d2=bb*smoothstep(.6,.2,v2.x)*step(.45,v2.z); bHg+=bNg(bMm*.32)*dome*1.1+bNg(bMm*.9)*d2*.8;
        bB=mix(bB,mix(bB,mA,.6)*1.05,gl*(mK.x<.1?1.5:.6)); bB=mix(bB,mix(vec3(.16,.075,.028),vec3(.02),mK.z)*(.7+.5*vnoise(bMm*.3)),bb*.55*(.6+.4*dome)); bB=mix(bB,vec3(.012,.011,.011),ch); float pop=step(.72,v2.z)*smoothstep(.34,.2,v2.x)*bb; bB=mix(bB,vec3(.006),pop); bRo=mix(bRo,mix(mK.w,.5,ch*.7),gl); bRk=max(bRk,gl); } }`,
  cloth: `{ vec2 w=(bQ+vnoise2(bQ*.45)*.55)/mK.x, wi=floor(w), wf=w-wi-.5; float up=mod(wi.x+wi.y,2.), ac=mix(wf.y,wf.x,up), lg=mix(wf.x,wf.y,up), id=mix(hash11(wi.y+7.),hash11(wi.x+131.),up), vis=1.-smoothstep(.20,.42,max(length(dFdx(w)),length(dFdy(w)))); float slub=vnoise(mix(vec2(w.x*.13,wi.y),vec2(wi.x+57.,w.y*.13),up)), fz=vnoise(bQ*vec2(3.1,3.7))*.6+vnoise(bQ*7.3)*.4;
      r+=(fbm(bMm*.13+9.)-.47)*.34*smoothstep(.03,.22,r)*smoothstep(.80,.55,r); float nap=smoothstep(.02,.20,r), bald=smoothstep(.27,.46,r+(id-.5)*.16+(slub-.5)*.10)*(1.-smoothstep(.05,.10,length(bGc))), gap=min(1.,smoothstep(.12,.56,abs(ac))*.80+smoothstep(.15,.60,abs(lg))*.40), open=0.; float tw=vnoise(vec2((ac*1.1+lg*.75)*4.6+id*31.,(lg-ac*.4)*1.3+id*17.)); fz=mix(fz,tw,.55*bFade(.3));
      vec3 old=bB; bWv=mix(1.,(.80+.36*slub+.20*id)*(1.05-.40*gap)*(.70+.62*fz),vis); bB*=bWv; bB*=mix(1.,.86+.28*fbm(bQ*.035),.8);
      float fb=1.-abs(2.*vnoise(bMm*vec2(1.3,1.7)+vnoise2(bMm*.9)*2.2)-1.), ff=bFade(.45); fb=mix(.6,smoothstep(.55,1.,fb),ff);
      bB=mix(bB,old*(1.12+.85*fb)+.012+.03*fb,nap*.75*(1.-bald)); vec3 gr=mix(mA,old*2.2+.05,.35)*mix(.72,(.66+.55*slub)*(1.-.72*gap)*(.7+.6*fz),vis); bB=mix(bB,gr,bald*.92); bWv*=1.+nap*(fb*.9-.15);
      float amp=mix(1.,.45,nap)*mix(1.,1.7,bald); vec2 dg=vec2(-8.*ac*.16,-3.1416*sin(lg*3.1416)*.09)*amp/mK.x*vis; bQg=mix(vec2(dg.y,dg.x),dg,up); bHg+=(bNg(bMm*1.9)*.32+bNg(bMm*4.3)*.10)*nap*ff*(1.-.5*bald);
      bRo=1.; bRk=mK.w; bMt=0.; bMk=1.; bSheen=mK.z*(1.-.6*bald); bSoak=.30-.22*fz-.25*gap*vis;
      if(r>.40){ float cut=.55+.10*(id-.5)*vis+.03*(fz-.5); open=smoothstep(cut-.012,cut+.02+bFw*.02,r); float lip=smoothstep(cut-.10,cut,r)*(1.-open); bB*=1.-.12*lip; // frayed: the threads of the weave stick out over the edge, each as long as it happened to break
        vec2 wv=wf+(vnoise2(bMm*.55)-.5)*.75; float ze=r-cut, a1=smoothstep(.34,.20,abs(wv.x))*step(ze,.26*pow(hash11(wi.x+3.),1.8)), a2=smoothstep(.34,.20,abs(wv.y))*step(ze,.26*pow(hash11(wi.y+61.),1.8)), th=max(a1,a2)*step(.0,ze)*(.35+.65*vis);
        #ifdef THIN
          if(open>.5&&th<.4) discard;
        #endif
        // foam: open cells of about half a millimetre in lumps that crumble, yellowed in places
        vec2 fq=bMm+vnoise2(bMm*.7)*.8; vec3 v=bVor(fq*1.25), v2=bVor(fq*2.7+5.); float f1=bFade(.8), f2=bFade(.36), po=smoothstep(.44,.12,v.x)*(.35+.65*v.z), po2=smoothstep(.46,.15,v2.x)*v2.z, lump=fbm(bMm*.11+3.); vec3 fo=mB*(.74+.46*lump)*(1.-.45*po*f1)*(1.-.30*po2*f2)*(1.-.10*(1.-f1)); fo=mix(fo,fo*vec3(.80,.63,.42),smoothstep(.45,.75,vnoise(bMm*.045+8.))*.55);
        vec3 tc=mix(old*1.7+.05,mA*1.25,.25+.5*step(.5,a1))*(.65+.6*fz); fo*=1.-.30*smoothstep(.14,.0,ze); fo=mix(fo,tc,th); bB=mix(bB,fo,open); bHg=mix(bHg,(bNg(bMm*.16)*.42-v.yz*po*.55*f1-v2.yz*po2*.35*f2)*(1.-th),open); bQg*=1.-open; bSheen*=1.-open; bSoak=mix(bSoak,.1,open); }
      // scorched brown, then black; the fibres melt together into hard glassy beads round the hole
      if(bu>.02){ float br=smoothstep(.05,.42,bu),ch=smoothstep(.42,.72,bu+(fz-.5)*.1),ml=smoothstep(.52,.62,bu)*(1.-open); bB=mix(bB,mix(old,vec3(.15,.088,.036),.75)*(.55+.6*fz),br*(1.-open)*.85); bB=mix(bB,mix(vec3(.013,.012,.011),bB*vec3(.30,.19,.10),open*.55),ch); vec3 v=bVor(bMm*.55); float bead=ml*smoothstep(.62,.25,v.x); bHg+=bNg(bMm*.5)*ml*1.3; bRo=mix(1.,.24,ml*(.45+.55*bead)); bSheen*=1.-br; bQg*=1.-ml; } }`,
  film: `{ float st=smoothstep(.03,.30,r), hol=smoothstep(.49,.515,r), rim=smoothstep(.30,.47,r)*(1.-hol); float s1=vnoise(vec2(bMm.x*.5+bMm.y*.9,bMm.x*-.35+bMm.y*.12)); bB+=vec3(.052,.054,.050)*st*(.25+s1)*(1.-hol); bHg+=(bNg(bMm*vec2(.45,.22))*.55+bNg(bMm*1.6)*.07)*st; bB=mix(bB,vec3(.085,.088,.08)*(.5+s1),rim*.8); bRo=mix(.34,.20,rim); bRk=st;
      // heat pulls it open: the edge rolls up into a thick shiny bead
      float a=bu+(vnoise(bMm*.10)-.5)*.12*step(.03,bu), h2=smoothstep(.40,.425,a), bead=smoothstep(.27,.36,a)*(1.-h2); bB=mix(bB,vec3(.012,.012,.011),smoothstep(.12,.3,a)); bRo=mix(bRo,.10,max(bead,smoothstep(.1,.2,a)*.7)); bRk=max(bRk,smoothstep(.08,.2,a)); bHg+=bNg(bMm*.13)*smoothstep(.06,.25,a)*(1.-h2)*.9-bGa*bead*26.; hol=max(hol,h2);
      if(hol>.02){ vec2 q=bMm+bVt*26.; vec3 v=bVor(q*.026+4.); float cr=vnoise(q*.13+v.z*9.)*.6+vnoise(q*.4)*.4; vec3 ru=mix(vec3(.30,.27,.22),vec3(.10,.115,.13),step(.45,v.z)); ru=mix(ru,vec3(.23,.07,.045),step(.82,v.z)); ru*=.10+.42*smoothstep(.03,.3,v.y)*cr; bB=mix(bB,ru*.55,hol); bRo=mix(bRo,.9,hol); bHg=mix(bHg,bNg(q*.07)*1.4,hol); bDark=max(bDark,hol*.55); } }`,
  wood: `{ vec2 g=mix(bMm,bMm.yx,bGr); float fi=vnoise(vec2(g.x*.035,g.y*1.25)), f2=vnoise(vec2(g.x*.11,g.y*3.6)), lat=smoothstep(.52,.72,vnoise(vec2(g.x*.012,g.y*.34)+2.)); r+=(vnoise(vec2(g.x*.05,g.y*1.1)+7.)-.5)*.24*smoothstep(.03,.12,bDm.r)+(f2-.5)*.10*smoothstep(.05,.2,bDm.r);
      float pt=mK.y, t0=mix(mix(.10,.15,mK.z),.24,pt), pre=smoothstep(.02,.09,r)*(1.-smoothstep(t0,t0+.05,r)), raw=smoothstep(t0,t0+.05,r), wd=mix(raw,smoothstep(.42,.47,r),pt); bB=mix(bB,bB*mix(.74,1.25,mK.z)+.03*mK.z,pre*.8);
      vec3 wo=mix(mA,mB,pt>.5?1.:smoothstep(.2,.8,r)); wo*=(.74+.42*fi)*(1.-.30*lat)*(.88+.24*f2); wo=mix(wo,wo*vec3(1.12,1.10,1.02)+.03,smoothstep(.62,.8,vnoise(vec2(g.x*.09,g.y*2.4)+31.))*.6); bB=mix(bB,mA*(.86+.24*vnoise(bMm*.5)),raw*pt); bB=mix(bB,wo,wd); bRo=.88; bRk=raw; bMk=raw; bMt=0.;
      vec2 gn=bNg(vec2(g.x*.05,g.y*1.4))*vec2(.05,1.4)*.30; bHg+=mix(gn,gn.yx,bGr)*wd*bFade(.8);
      // toasted, brown, then char that splits into scales
      if(bu>.02){ float t=smoothstep(.04,.40,bu+(fi-.5)*.12),c=smoothstep(.40,.68,bu+(fi-.5)*.14); bB=mix(bB,bB*vec3(.62,.40,.22),t*.85); vec3 v=bVor(vec2(g.x*.055,g.y*.13)+vnoise2(bMm*.05)); float cr=smoothstep(.10,.02,v.y)*smoothstep(.62,.9,bu); bB=mix(bB,vec3(.017,.015,.014)*(.7+.9*f2),c); bB=mix(bB,vec3(.07,.066,.062),smoothstep(.62,.75,vnoise(bMm*.8))*smoothstep(.85,1.,bu)*.35); bB*=1.-.85*cr; bHg+=bNg(bMm*vec2(.12,.12))*c*.9; bRo=mix(bRo,.8,c); bRk=max(bRk,c); bDark=max(bDark,c*.45); } }`,
  card: `{ float fz=1.-abs(2.*vnoise(bMm*vec2(1.1,2.3)+vnoise2(bMm*.7)*2.)-1.), n4=vnoise(bMm*3.9), sc=smoothstep(.03,.16,r); r+=(vnoise(bMm*vec2(.16,.22)+5.)-.5)*.10*smoothstep(.12,.3,bDm.r); float tr=smoothstep(.24,.27,r), wh=smoothstep(.17,.24,r)*(1.-smoothstep(.27,.36,r)), fl=smoothstep(.40,.44,r), in_=smoothstep(.62,.66,r), ho=smoothstep(.90,.93,r);
      bB=mix(bB,bB*1.18+.05*fz,sc*.7*bFade(.6)); bHg+=(bNg(bMm*vec2(1.2,2.))*.22+bNg(bMm*3.3)*.07)*sc*bFade(.5);
      if(mK.x<1.){ if(r>.5) discard; bB=mix(bB,vec3(.8,.78,.73),wh); } else { float ph=bMm.x*6.2832/mK.x+vnoise(bMm*vec2(0.,.05))*.7, cs=cos(ph); vec3 kr=mA*(.80+.25*vnoise(bMm*vec2(.5,.9))+.10*n4), flu=kr*(.46+.50*smoothstep(-1.,.8,cs)); bB=mix(bB,mix(kr*1.18,vec3(.80,.70,.55),.5)*(.8+.3*fz),wh); bB=mix(bB,kr*.86,tr*(1.-fl)*.6); bB=mix(bB,flu,tr); bHg+=vec2(-sin(ph)*1.15,0.)*tr*(1.-in_); bB=mix(bB,kr*.62,in_*(.6+.4*step(.0,cs))); bB=mix(bB,mB*.12,ho); bDark=max(bDark,.8*ho); }
      bRo=.97; bRk=max(sc,tr); bSoak=.12;
      if(bu>.02){ float t=smoothstep(.05,.40,bu),c=smoothstep(.40,.60,bu+(vnoise(bMm*.2)-.5)*.2); bB=mix(bB,bB*vec3(.58,.36,.18),t*.9); bB=mix(bB,vec3(.014,.013,.012)*(.6+n4),c); float ho2=smoothstep(.80,.82,bu+(vnoise(bMm*.12)-.5)*.24); bB=mix(bB,vec3(.004),ho2); bDark=max(bDark,ho2); } }`,
  stone: `{ float g1=vnoise(bMm*1.15), g2=vnoise(bMm*3.1), pk=smoothstep(.38,.62,g1*.6+g2*.4), sc=smoothstep(.02,.10,r); r+=(vnoise(bMm*.17+3.)-.5)*.18*smoothstep(.1,.3,bDm.r)+(g1-.5)*.16*smoothstep(.06,.2,bDm.r); float br=smoothstep(.20,.25,r), pw=mK.z;
      float mm=sc*(1.-br)*pk*mK.x; bB=mix(bB,vec3(.50,.50,.51),mm*.70); bB=mix(bB,mix(bB,mA*1.12,.75)*(.85+.3*g2),sc*(1.-br)*max(pw*.8,.12)); bRo=.95; bRk=sc; bMk=mm*.8; bMt=.8;
      vec3 v=bVor(bMm*.13+vnoise2(bMm*.09)*.35); float pe=mK.y*step(.52,v.z)*smoothstep(.10,.16,v.y)*smoothstep(.55,.45,v.x); vec3 co=mix(mA,mB,smoothstep(.35,.95,r)); co*=(.80+.28*g1+.18*(g2-.5))*(.90+.2*vnoise(bMm*.06)); vec3 pc=mix(vec3(.40,.37,.34),vec3(.60,.53,.45),fract(v.z*7.3)); pc=mix(pc,vec3(.25,.25,.27),step(.86,v.z)); co=mix(co,pc*(.9+.2*g1),pe); float pit=smoothstep(.30,.18,vnoise(bMm*.42+9.)); co*=1.-.35*pit*(1.-pe); co=mix(co,mA*1.22,pw*smoothstep(.45,.7,g1)*.30);
      bB=mix(bB,co,br); bHg+=(bNg(bMm*.33)*.85*(1.-pe*.7)+bNg(bMm*1.15)*.40*(1.-pe)*bFade(.9)+bNg(bMm*3.1)*.14*bFade(.35))*max(br,sc*.35); bMk=mix(bMk,1.,br); bMt=mix(bMt,0.,br); bBurn(smoothstep(.10,.95,bu)*.92,vec3(.022,.02,.019)); bSoak=.08; }`,
  glass: `{ float hair=smoothstep(.05,.30,r)*(.35+.65*vnoise(bMm*1.7)); float deepr=smoothstep(.55,.75,r); bB=mix(bB,mix(bB,mB*.8,.5),hair*.45); bB=mix(bB,mB*(.7+.4*vnoise(bMm*2.3)),deepr*.8); bRo=mix(bRk>.5?bRo:.12,.6,max(hair*.6,deepr)); bRk=max(bRk,max(hair*.5,deepr)); bHg+=bNg(bMm*2.4)*deepr*.35; bGlz=max(hair*.45,deepr*.8); bBurn(smoothstep(.12,.95,bu)*.88,vec3(.02,.017,.014)); }`,
};
