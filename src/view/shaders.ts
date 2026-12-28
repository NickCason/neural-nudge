/**
 * Night, black glass, and points of light. Every point is one dial of the network with the value it has at this moment:
 * amber adds light, blue takes it away. What shines through a dial is its light times its value, nothing else.
 * World: one unit is one dial; x to the right, y up, z towards the visitor. No GLSL function has an out or inout parameter.
 */
const COLORS = `
const vec3 ADD=vec3(1.,.55,.16), TAKE=vec3(.16,.46,1.), WHITE=vec3(1.,.93,.82);
vec3 tint(float w){ return w>=0.?ADD:TAKE; }
`;
const SCENE = `uniform mat4 uCam; uniform vec3 uEye; uniform vec2 uSize; uniform float uTime;`;

/** Plates: one square each, its cells worked out in the fragment. aPlate: middle x, y, z and size of a cell; aGrid: cells across and down, first texel of its dials; aMore: tilt (radians), how lit, which picture lies under it, how many of its dials are there. */
export const PLATE_VS = `
layout(location=0) in vec4 aPlate; layout(location=1) in vec4 aGrid; layout(location=2) in vec4 aMore;
${SCENE}
uniform vec2 uOnly; out vec2 vCell; flat out vec4 vGrid; flat out vec4 vMore; out vec3 vP; flat out vec4 vLamp; flat out float vGlow; uniform sampler2D uLampAt;
void main(){
  vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1), half_=aGrid.xy*.5+1.6; vec2 q=mix(-half_,half_,k);
  float c=cos(aMore.x), s=sin(aMore.x); vec3 p=aPlate.xyz+vec3(q.x,-q.y*s,q.y*c)*aPlate.w;
  vCell=q+aGrid.xy*.5; vGrid=aGrid; vMore=aMore; vP=p; vLamp=texelFetch(uLampAt,ivec2(0,gl_InstanceID),0); vGlow=texelFetch(uLampAt,ivec2(1,gl_InstanceID),0).r; gl_Position=uCam*vec4(p,1.);
  if(float(gl_InstanceID)<uOnly.x||float(gl_InstanceID)>=uOnly.y||aMore.w<.5) gl_Position=vec4(2.,2.,2.,1.);
}`;
/**
 * One dial, seen from close by: a lens ring set flush into black glass. Turning it opens an iris, and the open AREA is the
 * share of the light that gets through: the picture is the multiplication. Everything lies at its own depth below the
 * surface and is shifted by the way one looks at it, so it is deep for any eye. f: place in the cell (-.5 to .5, y towards
 * the visitor), V: towards the eye (z is up), jx and jy: how f changes from pixel to pixel.
 */
const DIAL = `
float across(vec2 n,vec2 jx,vec2 jy){ return max(1e-5,length(vec2(dot(n,jx),dot(n,jy)))); }
float inside(vec2 p,float r,vec2 jx,vec2 jy){ float d=length(p); return clamp((r-d)/across(p/max(d,1e-5),jx,jy)+.5,0.,1.); }
float grain(float x){ float i=floor(x), f=fract(x); return mix(fract(sin(i*91.7)*437.3),fract(sin((i+1.)*91.7)*437.3),f*f*(3.-2.*f)); }
// a softbox on the left behind, a fainter one on the right: what polished edges and glass show of the room
vec3 room(vec3 r){ float a=smoothstep(.10,.0,abs(r.x+.46))*smoothstep(.62,.30,abs(r.y+.42)), b=smoothstep(.16,.02,abs(r.x-.62))*smoothstep(.5,.2,abs(r.y+.05)); return vec3(.92,.96,1.)*a*1.0+vec3(.55,.66,.85)*b*.35+vec3(.012,.013,.016)*(.4+.6*max(0.,-r.y)); }
// metal turned on a lathe: its scratches run in circles, so a light becomes two bright wedges
vec3 lathe(vec2 p,vec3 V,vec3 L,vec3 c,float sharp){ float d=max(length(p),1e-4); vec3 H=normalize(L+V); vec2 t=vec2(-p.y,p.x)/d; float h=dot(H.xy,t), q=dot(H.xy,p/d); return c*exp(-h*h*sharp)*exp(-q*q*3.2); }
vec3 dial(vec2 f,float v,float x,float flash,vec3 V,vec2 jx,vec2 jy,vec3 toLamp,float glow){
  float a=min(abs(v),1.), px=max(length(jx),length(jy)); vec3 col=tint(v); vec2 k=V.xy/max(V.z,.22);
  float d=length(f), an=atan(f.x,-f.y), full=2.55, turn=clamp(v,-1.,1.)*full;
  // the slab of black glass, with a tick for every tenth
  vec3 R=reflect(-V,vec3(0.,0.,1.)); vec3 c=vec3(.0040,.0044,.0056)+room(R)*.035;
  float ti=an/full*10., tn=round(ti), tw=abs(ti-tn)*full/10.*d; float big=step(.5,1.-abs(tn-10.*sign(tn)*step(5.5,abs(tn)))) ; big=(abs(tn)<.5||abs(tn)>9.5)?1.:0.;
  float tick=step(abs(tn),10.5)*clamp((mix(.0022,.0036,big)-tw)/across(vec2(-f.y,f.x)/max(d,1e-4),jx,jy)+.5,0.,1.)*inside(f,mix(.462,.474,big),jx,jy)*(1.-inside(f,.444,jx,jy)); c+=vec3(.30,.29,.27)*tick*mix(.55,1.,big);
  // the groove round the ring; on its floor a line of light that shows how far the dial is turned
  float gap=inside(f,.430,jx,jy); vec3 g=vec3(.0012); vec2 q=f-k*.030; float dq=length(q), aq=atan(q.x,-q.y);
  float lane=inside(q,.421,jx,jy)*(1.-inside(q,.393,jx,jy)); float pa=across(vec2(-q.y,q.x)/max(dq,1e-4),jx,jy)/max(dq,1e-4);
  float on=clamp((min(aq,turn>=0.?1e3:0.)-min(turn,0.))/pa+.5,0.,1.); on=turn>=0.?clamp(aq/pa+.5,0.,1.)*clamp((turn-aq)/pa+.5,0.,1.):clamp(-aq/pa+.5,0.,1.)*clamp((aq-turn)/pa+.5,0.,1.);
  g+=vec3(.020,.021,.024)*lane*clamp((full-abs(aq))/pa+.5,0.,1.); float softq=turn>=0.?smoothstep(-.10,.12,aq)*smoothstep(-.10,.12,turn-aq):smoothstep(-.10,.12,-aq)*smoothstep(-.10,.12,aq-turn); g+=col*lane*on*(1.15+.5*flash)+col*softq*.10*step(.002,a)*(1.-lane*on);
  c=mix(c,g,gap); c+=vec3(.13,.135,.15)*(inside(f,.433,jx,jy)-inside(f,.429,jx,jy))*(.35+.65*max(0.,dot(f/max(d,1e-4),vec2(.45,.89))));
  float soft_=turn>=0.?smoothstep(-.16,.10,an)*smoothstep(-.16,.10,turn-an):smoothstep(-.16,.10,-an)*smoothstep(-.16,.10,an-turn); c+=col*soft_*exp(-max(0.,d-.430)*38.)*step(.430,d)*.085*step(.002,a); // and shines a little onto the glass
  // the ring one turns: notches at the rim, a polished edge, a brushed top with a white line
  float rim=inside(f,.378,jx,jy); if(rim>0.){
    float fine=clamp(.010/px,0.,1.); float notch=.5+.5*sin((an-turn)*72.); vec2 n=f/max(d,1e-4);
    vec3 side=vec3(.016,.017,.019)*(.5+1.1*max(0.,dot(n,normalize(vec2(-.55,-.83)))))*mix(1.,.35+1.3*notch,fine)+col*on*.05*notch;
    vec3 body=side; float top=inside(f,.352,jx,jy);
    vec3 br=vec3(.0105,.0110,.0125)*(1.+.30*fine*(grain(d*420.)-.5)); vec3 L1=normalize(vec3(-.50,-.72,.62)), L2=normalize(vec3(.78,.10,.60));
    br+=lathe(f,V,L1,vec3(.30,.315,.34),62.)*(1.+.5*fine*(grain(d*310.)-.5))+lathe(f,V,L2,vec3(.050,.060,.080),46.)+lathe(f,V,toLamp,vec3(1.,.66,.34)*glow*.06,30.);
    body=mix(body,br,top);
    // edges cut with a diamond: thin, bright, and brightest where they face a light
    float e1=top-inside(f,.3485,jx,jy), e2=inside(f,.2475,jx,jy)-inside(f,.2415,jx,jy); float s1=.10+1.0*pow(max(0.,dot(n,normalize(vec2(-.50,-.86)))),5.)+.32*pow(max(0.,dot(n,normalize(vec2(.90,.10)))),8.)+glow*.5*pow(max(0.,dot(n,normalize(toLamp.xy+1e-4))),6.), s2=.10+.95*pow(max(0.,dot(n,normalize(vec2(.50,.86)))),5.)+.3*pow(max(0.,dot(n,normalize(vec2(-.9,.1)))),8.);
    body+=vec3(.86,.90,.98)*(e1*s1+e2*s2)*.62;
    vec2 m=vec2(sin(turn),-cos(turn)); float along=dot(f,m), pm=across(vec2(-m.y,m.x),jx,jy); float mark=clamp((.0085-abs(dot(f,vec2(-m.y,m.x))))/pm+.5,0.,1.)*smoothstep(.262,.262+px,along)*smoothstep(.338,.338-px,along); body=mix(body,vec3(.95,.91,.84)*.80,mark);
    // down the barrel to the iris
    float hole=inside(f,.2415,jx,jy); if(hole>0.){
      const float R1=.200, DEEP=.105; vec2 qi=f-k*DEEP; float r=R1*sqrt(a); vec3 lit=mix(col,WHITE,.18)*x; // the open area is the value
      float di=length(qi); vec3 wall=vec3(.0036,.0038,.0045); vec2 qw=f-k*DEEP*.5; float w=length(qw); vec2 nw=qw/max(w,1e-4); wall*=.6+1.4*max(0.,dot(nw,vec2(.45,.89)))*(.6+.4*sin(w*460.)*fine); wall+=lit*a*.22*smoothstep(.27,.19,w);
      // nine blades; each lies over the one before it, all the way round
      float worst=-1e3, own=0., next_=0.; vec2 bn=vec2(1.,0.); float swing=.55-1.25*sqrt(a);
      vec2 u0=vec2(cos(swing),sin(swing)); float s0=dot(qi,u0)-r, s=s0; vec2 un=u0; const mat2 step_=mat2(.7660444,.6427876,-.6427876,.7660444);
      for(int i=0;i<9;i++){ vec2 u1=i==8?u0:step_*un; float s_1=dot(qi,u1)-r; if(s>worst) worst=s; if(s>0.&&s_1<=0.){ own=s; next_=-s_1; bn=un; } s=s_1; un=u1; }
      vec3 blade=vec3(.0105,.0110,.0125)*(.55+1.5*pow(max(0.,dot(bn,normalize(vec2(-.62,-.78)))),2.)+.5*max(0.,dot(bn,vec2(.8,.6)))); blade*=1.-.62*exp(-next_*46.); blade+=vec3(.05,.052,.058)*smoothstep(px*1.6,0.,own)*step(.002,a); blade+=lit*exp(-max(0.,worst)*30.)*.085*step(.002,a);
      float open=clamp(.5-worst/px,0.,1.)*step(.0015,a); vec3 light=mix(col,WHITE,.10+.55*exp(-di*di*150.))*x*(.95+1.25*exp(-di*di*110.))+col*flash*.6; vec3 in_=mix(blade,light,open);
      in_=mix(wall,in_,inside(qi,R1+.004,jx,jy));
      // the front glass
      vec3 N=normalize(vec3(f*1.9,1.)); vec3 rr=reflect(-V,N); in_+=room(rr)*vec3(.80,.72,1.)*.085; in_+=vec3(.05,.09,.16)*pow(clamp(d/.2415,0.,1.),6.)*.10;
      body=mix(body,in_,hole);
    }
    c=mix(c,body,rim);
  }
  return c;
}`;
export const PLATE_FS = `
in vec2 vCell; flat in vec4 vGrid; flat in vec4 vMore; in vec3 vP; flat in vec4 vLamp; flat in float vGlow; out vec4 o;
${SCENE}${COLORS}
uniform sampler2D uDials, uLights; uniform float uGain, uPass;
float disc(vec2 p,float r,float px){ return clamp((r-length(p))/px+.5,0.,1.); }
${DIAL}
void main(){
  vec2 jx=dFdx(vCell), jy=dFdy(vCell), fw=abs(jx)+abs(jy); float px=max(fw.x,fw.y); vec2 n=vGrid.xy;
  // the glass the dials sit in
  vec2 e=min(vCell+1.2,n+1.2-vCell); float edge=clamp(min(e.x,e.y)/px+.5,0.,1.), here=vMore.w; if(edge<=0.) discard;
  float line=1.-smoothstep(0.,max(.10,px*1.2),abs(min(e.x,e.y)-.12)), slab=clamp((here-3.)/60.,0.,1.);
  vec3 world=normalize(uEye-vP); float ca=cos(vMore.x), sa=sin(vMore.x); vec3 V=vec3(world.x,dot(world,vec3(0.,-sa,ca)),dot(world,vec3(0.,ca,sa))); float fres=pow(1.-clamp(V.z,0.,1.),4.);
  vec3 c=vec3(.0032,.0036,.0046)+vec3(.012,.014,.018)*fres+vec3(.022,.021,.02)*line; float cover=edge*slab;
  vec2 id=floor(vCell), f=fract(vCell)-.5;
  if(id.x>=0.&&id.y>=0.&&id.x<n.x&&id.y<n.y&&id.y*n.x+id.x<here){
    ivec2 t=ivec2(vGrid.zw+id); vec2 wd=texelFetch(uDials,t,0).rg; float w=wd.x, turned=wd.y;
    float x=texelFetch(uLights,ivec2(id.y*n.x+id.x,int(vMore.z)),0).r; // the light below this dial
    float v=w*uGain, a=min(abs(v),1.6); vec3 col=tint(w); float near=smoothstep(15.,30.,1./px); vec3 far=vec3(0.);
    // far away a dial is a point; its brightness is its value
    if(near<1.){
      float r=mix(.30,.40,min(a,1.)), pt=disc(f,r,px);
      far=c+vec3(.0070,.0074,.0084)*disc(f,.37,px)+col*(pow(a,1.15)*.55)*pt+WHITE*x*.030*disc(f,.46,px);
      far+=mix(col,WHITE,.6)*turned*1.6*disc(f,.42,px); // it has just been nudged
      float through=a*x; far+=col*through*uPass*(pt*1.9+.35*exp(-dot(f,f)*7.));
    }
    if(near>0.){
      vec3 L=vLamp.xyz-vP; L=normalize(vec3(L.x,dot(L,vec3(0.,-sa,ca)),max(.05,dot(L,vec3(0.,ca,sa)))));
      vec3 k=dial(f,v,x,turned,V,jx,jy,L,vGlow);
      far=mix(far,k,near);
    }
    // as long as there is no slab yet, a dial brings its own round piece of it
    float own=max(smoothstep(.50,.47,length(f)),slab); c=mix(c,far*vMore.y+c*(1.-vMore.y),own); cover=max(cover,own*(1.-slab)+slab*edge);
  }
  o=vec4(c,cover);
}`;

/** Light on its way from a dial to its lamp: a beam for every dial that lets something through; from afar no more than a thread. */
export const THREAD_VS = `
${SCENE}${COLORS}
uniform sampler2D uDials, uLights, uPlates, uLampAt; uniform float uGain, uPass, uCells, uThick, uFocal; uniform vec2 uGridN, uBack; uniform float uBase;
out vec3 vCol; out float vAlong; out vec2 vSide; out float vBeam; flat out vec3 vTold;
void main(){
  int plate=gl_InstanceID/int(uCells), i=gl_InstanceID-plate*int(uCells); plate+=int(uBase);
  vec4 A=texelFetch(uPlates,ivec2(0,plate),0), G=texelFetch(uPlates,ivec2(1,plate),0), M=texelFetch(uPlates,ivec2(2,plate),0), L=texelFetch(uLampAt,ivec2(0,plate),0); float gap=texelFetch(uLampAt,ivec2(1,plate),0).g;
  vec2 id=vec2(float(i%int(uGridN.x)),float(i/int(uGridN.x)));
  float w=texelFetch(uDials,ivec2(G.zw+id),0).r, x=texelFetch(uLights,ivec2(i,int(M.z)),0).r, a_=min(abs(w*uGain),1.6), v=a_*x;
  vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1); vAlong=k.y; float side=k.x*2.-1.; vSide=vec2(0.,1.);
  float told=uBack.y*x*min(1.,abs(gap)*1.6); vTold=(gap>0.?vec3(1.,.80,.52):vec3(.42,.68,1.))*told;
  if((v<.035&&told<.03)||float(i)>=M.w){ gl_Position=vec4(2.,2.,2.,1.); vCol=vec3(0.); vBeam=0.; return; }
  vec2 q=(id+.5-uGridN*.5)*A.w; float c=cos(M.x), s=sin(M.x);
  vec3 a=A.xyz+vec3(q.x,-q.y*s,q.y*c), b=L.xyz+normalize(a-L.xyz)*L.w*.90;
  vec3 p=mix(a,b,k.y);
  vec4 A4=uCam*vec4(a,1.), B4=uCam*vec4(b,1.); vec2 d=(B4.xy/B4.w-A4.xy/A4.w)*uSize; vec2 nn=normalize(vec2(-d.y,d.x)+1e-5);
  // as wide as the iris is open, narrower towards the lamp, and never thinner than a hair
  vec4 h=uCam*vec4(p,1.); float px=uSize.y*uFocal/h.w, wide=mix(max(.200*sqrt(min(a_,1.)),.07*min(1.,told*3.)),.10,k.y)*A.w*px*1.15, t=max(uThick,wide); vBeam=clamp(wide/uThick-1.,0.,1.);
  h.xy+=nn*side*t/uSize*h.w; gl_Position=h; vSide=vec2(side,1.)*t*h.w; // the two together stay true across both triangles
  vCol=tint(w)*v*uPass*M.y*mix(1.,.42,vBeam);
}`;
export const THREAD_FS = `
in vec3 vCol; in float vAlong; in vec2 vSide; in float vBeam; flat in vec3 vTold; out vec4 o; uniform vec2 uBack;
void main(){ float e=max(0.,1.-abs(vSide.x/vSide.y)), a=clamp(vAlong,0.,1.), b=a*a*a; e=mix(e,e*e*(3.-2.*e)*(.6+.4*e),clamp(vBeam,0.,1.)); float run=1.-uBack.x, wave=exp(-pow((a-run)*7.,2.)); o=vec4(vCol*e*(.35+.65*(1.-a)+.5*b*b*(1.-vBeam))+vTold*e*wave*1.6,1.); }`;

/** The thin rods the lamps stand on. */
export const STEM_VS = `
layout(location=0) in vec4 aLamp; layout(location=1) in vec4 aGlow;
${SCENE}
uniform float uFocal, uThick; uniform vec2 uOnly; out vec2 vS; flat out float vGlow, vThin;
void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1); float foot=aLamp.y-aLamp.w*.97; vS=vec2(k.x*2.-1.,k.y); vGlow=aGlow.x; vThin=1.;
  if(foot<aLamp.w*.15||aLamp.w<.001||float(gl_InstanceID)<uOnly.x||float(gl_InstanceID)>=uOnly.y){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec4 h=uCam*vec4(aLamp.x,foot*k.y,aLamp.z,1.); float real=aLamp.w*.075*uSize.y*uFocal/h.w*.5, t=max(uThick,real+1.); vThin=clamp(real/uThick,.12,1.); h.x+=vS.x*t/uSize.x*h.w; gl_Position=h; }`;
export const STEM_FS = `
in vec2 vS; flat in float vGlow, vThin; out vec4 o;
void main(){ float x=vS.x, e=clamp((1.-abs(x))*2.2,0.,1.)*vThin; vec3 c=vec3(.020,.019,.018)+vec3(.34,.31,.27)*exp(-pow((x+.35)*3.4,2.))*.55+vec3(1.,.66,.34)*vGlow*.35*pow(clamp(vS.y,0.,1.),6.); o=vec4(c*mix(.35,1.,vS.y),e); }`;

/** Lamps: balls of opal glass. aLamp: middle and radius; aGlow: how bright (0 to 1), which sign it bears, what is left of its ring (0 to 1), how bright it SHOULD be. */
export const LAMP_VS = `
layout(location=0) in vec4 aLamp; layout(location=1) in vec4 aGlow;
${SCENE}
uniform vec3 uRight, uUp; uniform float uMirror; out vec2 vQ; flat out vec4 vGlow; flat out float vR;
void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 p=aLamp.xyz; if(uMirror>0.) p.y=-p.y; float s=uMirror>0.?-1.:1.;
  p+=(uRight*k.x+uUp*k.y*1.)*aLamp.w*1.9; vQ=vec2(k.x,k.y*s)*1.9; vGlow=aGlow; vR=aLamp.w; gl_Position=uCam*vec4(p,1.); }`;
export const LAMP_FS = `
in vec2 vQ; flat in vec4 vGlow; flat in float vR; out vec4 o;
uniform sampler2D uSigns; uniform float uMirror;
// how a lamp of brightness g looks: made so that the eye sees equal steps from 0 to 1
vec3 warm(float g){ return mix(vec3(1.,.46,.13),vec3(1.,.84,.62),clamp(g*1.1,0.,1.))*(g*.42+g*g*.34+g*g*g*g*1.05); }
void main(){
  float d=length(vQ), px=max(1e-4,fwidth(d)), g=clamp(vGlow.x,0.,1.), in_=clamp((1.-d)/px+.5,0.,1.); float z=sqrt(max(0.,1.-d*d));
  // opal glass: grey in the dark room, with the reflection of a softbox; when it is on the light fills it evenly
  vec3 N=vec3(vQ,z), R=vec3(2.*z*N.xy,2.*z*z-1.); float box=smoothstep(.13,.04,abs(R.x+.62))*smoothstep(.34,.16,abs(R.y-.52)), box2=smoothstep(.10,.02,abs(R.x-.80))*smoothstep(.45,.10,abs(R.y-.1));
  vec3 off=vec3(.017,.018,.021)*(.45+.75*max(0.,vQ.y*.5+z*.55-vQ.x*.3))+vec3(.030,.032,.037)*pow(1.-z,3.)+(vec3(.60,.64,.70)*box*.55+vec3(.30,.36,.46)*box2*.20)*(vGlow.y>=0.?.30:1.)*smoothstep(.10,.03,px);
  vec3 on=warm(g)*(.80+.34*z*z);
  float sign_=0.; if(vGlow.y>=0.){ vec2 t=vQ/.62*vec2(1.,-1.)*.5+.5; if(t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.) sign_=textureLod(uSigns,vec2((mod(vGlow.y,10.)+t.x)/10.,(floor(vGlow.y/10.)+t.y)/4.),clamp(log2(px*64./.62),0.,4.)).r*smoothstep(.25,.6,z); }
  vec3 c=off+on; c=mix(c,mix(vec3(.23,.22,.21)+on*.6,vec3(.0),smoothstep(.26,.42,g)),sign_*(.94+.06*g));
  // the ring round it says how bright it should be
  float ring=clamp((1.27-d)/px+.5,0.,1.)*clamp((d-1.13)/px+.5,0.,1.)*vGlow.z, hair=max(clamp((px*.7-abs(d-1.27))/px+.5,0.,1.),clamp((px*.7-abs(d-1.13))/px+.5,0.,1.))*vGlow.z; vec3 rc=warm(clamp(vGlow.w,0.,1.));
  // its light in the haze
  float halo=exp(-max(0.,d-1.)*3.4)*(1.-in_)*step(d,1.9)*smoothstep(1.9,1.2,d); vec3 h=vec3(1.,.62,.30)*(g*.08+g*g*.26)*halo;
  float m=uMirror>0.?uMirror:1.; o=vec4((c*in_+h+(rc*ring+vec3(.085,.082,.078)*hair)*(1.-in_))*m,max(in_,ring)*(uMirror>0.?0.:1.));
}`;

/** The table: black glass that mirrors a little of what stands on it, and the pad one writes on. */
export const TABLE_VS = `${SCENE} out vec3 vP; uniform vec4 uTable; void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1); vP=vec3(mix(uTable.x,uTable.z,k.x),0.,mix(uTable.y,uTable.w,k.y)); gl_Position=uCam*vec4(vP,1.); }`;
export const TABLE_FS = `
in vec3 vP; out vec4 o; ${SCENE}
uniform vec4 uGlowAt[10]; uniform vec4 uPad; uniform vec2 uFade; uniform sampler2D uInk; uniform float uPadOn;
void main(){
  vec3 c=vec3(.0016,.0018,.0024); for(int i=0;i<10;i++){ vec3 d=uGlowAt[i].xyz-vP; float r2=dot(d,d); float R=uGlowAt[i].y; c+=vec3(1.,.66,.34)*uGlowAt[i].w*R*R*R/(r2*sqrt(r2)+R*R*R*.6); }
  vec2 q=(vP.xz-uPad.xy)/uPad.z; vec2 a=abs(q); float px=fwidth(q.x); // the pad: -1 to 1
  float m=max(a.x,a.y); if(m<1.06){ float in_=clamp((1.-m)/px+.5,0.,1.); float rim=smoothstep(px*2.5,px*.5,abs(m-1.015)); c=mix(c,vec3(.010,.011,.014),in_*uPadOn); c+=vec3(.26,.24,.21)*rim*uPadOn;
    if(in_>0.){ float k=textureLod(uInk,q*.5+.5,0.).r; vec2 g=abs(fract((q*.5+.5)*28.)-.5); c+=vec3(1.,.93,.82)*(k*1.5)*uPadOn; c+=vec3(.010)*smoothstep(.44,.5,max(g.x,g.y))*uPadOn; } }
  float fade=exp(-pow(length(vP.xz-uEye.xz)*uFade.x,2.)); o=vec4(c*fade,1.);
}`;

export const FILM = `
in vec2 uv; out vec4 o; uniform sampler2D uPic; uniform vec2 uPx; uniform float uSeed, uBloom, uExpose;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 soft(float l){ vec2 e=exp2(l)*uPx*.75; return (textureLod(uPic,uv+e*vec2(1.,.4),l).rgb+textureLod(uPic,uv+e*vec2(-.4,1.),l).rgb+textureLod(uPic,uv+e*vec2(-1.,-.4),l).rgb+textureLod(uPic,uv+e*vec2(.4,-1.),l).rgb)*.25; }
void main(){
  vec3 c=max(vec3(0.),textureLod(uPic,uv,0.).rgb); vec3 g=soft(1.4)*.07+soft(2.6)*.15+soft(3.8)*.24+soft(5.1)*.24+soft(6.4)*.16; c+=g*uBloom;
  vec2 d=(uv-.5)*vec2(1.,.8); c*=1.-dot(d,d)*.5; c*=uExpose; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2));
  c+=(hash(gl_FragCoord.xy+uSeed*61.7)+hash(gl_FragCoord.yx+uSeed*37.1+9.)-1.)*.011; o=vec4(c,1.);
}`;
