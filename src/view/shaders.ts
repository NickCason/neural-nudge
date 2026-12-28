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
float grain(float x){ float i=floor(x), f=fract(x); return mix(fract(sin(i*91.7)*437.3),fract(sin((i+1.)*91.7)*437.3),f*f*(3.-2.*f)); }
// a softbox on the left behind, a fainter one on the right: what the front glass shows of the room
vec3 room(vec3 r){ float a=smoothstep(.10,.0,abs(r.x+.46))*smoothstep(.62,.30,abs(r.y+.42)), b=smoothstep(.16,.02,abs(r.x-.62))*smoothstep(.5,.2,abs(r.y+.05)); return vec3(.92,.96,1.)*a+vec3(.55,.66,.85)*b*.35+vec3(.012,.013,.016)*(.4+.6*max(0.,-r.y)); }
// metal turned on a lathe: its scratches run in circles, so a light becomes two bright wedges. n: straight out from the middle
float wedge(vec2 n,vec3 V,vec3 L,float sharp){ vec2 h=normalize(L+V).xy; float t=h.y*n.x-h.x*n.y, q=dot(h,n); return exp(-t*t*sharp-q*q*3.2); }
// how much of a pixel lies inside a circle: at one depth the edge is equally wide for all of them, so it is worked out once
#define IN(R) clamp(((R)-d)*e+.5,0.,1.)
#define INQ(R) clamp(((R)-dq)*eq+.5,0.,1.)
float five(float x){ x=max(0.,x); float y=x*x; return y*y*x; }
float eight(float x){ x=max(0.,x); x*=x; x*=x; return x*x; }
vec3 dial(vec2 f,float v,float x,float flash,vec3 V,vec2 jx,vec2 jy,vec3 toLamp,float glow){
  float a=min(abs(v),1.), px=max(length(jx),length(jy)), way=v>=0.?1.:-1., some=step(.002,a); vec3 col=tint(v); vec2 k=V.xy/max(V.z,.22);
  float d=length(f); vec2 n=f/max(d,1e-4); float e=1./across(n,jx,jy), an=atan(f.x,-f.y); const float FULLWAY=2.55; float turn=a*FULLWAY;
  // the slab of black glass, with a tick for every tenth
  vec3 c=vec3(.0041,.0045,.0057);
  float ti=an/FULLWAY*10., tn=round(ti), big=(abs(tn)<.5||abs(tn)>9.5)?1.:0.;
  float tick=step(abs(tn),10.5)*clamp((mix(.0022,.0036,big)-abs(ti-tn)*FULLWAY*.1*d)/across(vec2(-n.y,n.x),jx,jy)+.5,0.,1.)*IN(mix(.462,.474,big))*(1.-IN(.444)); c+=vec3(.30,.29,.27)*tick*mix(.55,1.,big);
  // the groove round the ring; on its floor a line of light that shows how far the dial is turned
  vec2 q=f-k*.030; float dq=length(q); vec2 nq=q/max(dq,1e-4); float eq=1./across(nq,jx,jy), pa=across(vec2(-nq.y,nq.x),jx,jy)/max(dq,1e-4), aq=atan(q.x,-q.y), A=aq*way;
  float lane=INQ(.421)*(1.-INQ(.393)), on=clamp(A/pa+.5,0.,1.)*clamp((turn-A)/pa+.5,0.,1.), soft_=smoothstep(-.10,.12,A)*smoothstep(-.10,.12,turn-A)*some;
  vec3 g=vec3(.0012)+vec3(.020,.021,.024)*lane*clamp((FULLWAY-abs(aq))/pa+.5,0.,1.)+col*lane*on*(1.15+.5*flash)+col*soft_*.10*(1.-lane*on);
  c=mix(c,g,IN(.430)); c+=vec3(.13,.135,.15)*(IN(.433)-IN(.429))*(.35+.65*max(0.,dot(n,vec2(.45,.89))));
  float B=an*way; c+=col*smoothstep(-.16,.10,B)*smoothstep(-.16,.10,turn-B)*exp(-max(0.,d-.430)*38.)*step(.430,d)*.085*some; // and shines a little onto the glass
  // the ring one turns: notches at the rim, a polished edge, a brushed top with a white line
  float rim=IN(.378); if(rim>0.){
    float fine=clamp(.010/px,0.,1.), top=IN(.352), notch=.5+.5*sin((an-turn*way)*72.);
    vec3 body=vec3(.016,.017,.019)*(.5+1.1*max(0.,dot(n,vec2(-.5524,-.8336))))*mix(1.,.35+1.3*notch,fine)+col*on*.05*notch;
    vec3 br=vec3(.0105,.0110,.0125)*(1.+.30*fine*(grain(d*420.)-.5))+vec3(.30,.315,.34)*wedge(n,V,vec3(-.4657,-.6707,.5775),62.)*(1.+.5*fine*(grain(d*310.)-.5))+vec3(.050,.060,.080)*wedge(n,V,vec3(.7885,.1011,.6066),46.)+vec3(1.,.66,.34)*(glow*.06*wedge(n,V,toLamp,30.));
    body=mix(body,br,top);
    // edges cut with a diamond: thin, bright, and brightest where they face a light
    float s1=.10+five(dot(n,vec2(-.5026,-.8645)))+.32*eight(dot(n,vec2(.9939,.1104)))+glow*.5*five(dot(n,normalize(toLamp.xy+1e-4))), s2=.10+.95*five(dot(n,vec2(.5026,.8645)))+.3*eight(dot(n,vec2(-.9939,.1104)));
    body+=vec3(.86,.90,.98)*(((top-IN(.3485))*s1+(IN(.2475)-IN(.2415))*s2)*.62);
    vec2 m=vec2(sin(turn)*way,-cos(turn)); float along=dot(f,m), mark=clamp((.0085-abs(f.y*m.x-f.x*m.y))/across(vec2(-m.y,m.x),jx,jy)+.5,0.,1.)*smoothstep(.262,.262+px,along)*smoothstep(.338,.338-px,along); body=mix(body,vec3(.76,.728,.672),mark);
    // down the barrel to the iris
    float hole=IN(.2415); if(hole>0.){
      const float R1=.200, DEEP=.105; float root=sqrt(a), r=R1*root; vec3 lit=mix(col,WHITE,.18)*x; // the open area is the value
      vec2 qw=f-k*DEEP*.5; float w=length(qw); vec3 wall=vec3(.0036,.0038,.0045)*(.6+1.4*max(0.,dot(qw,vec2(.45,.89))/max(w,1e-4))*(.6+.4*sin(w*460.)*fine))+lit*a*.22*smoothstep(.27,.19,w);
      // nine blades; each lies over the one before it, all the way round. Which one is seen here follows from the angle alone.
      vec2 qi=f-k*DEEP; float di=length(qi); const float STEP=.6981317; float swing=.55-1.25*root, th=atan(qi.y,qi.x)-swing, worst=di*cos(th-round(th/STEP)*STEP)-r;
      float t=floor((th+acos(clamp(r/max(di,1e-5),0.,1.)))/STEP)*STEP, out_=step(0.,worst), own=(di*cos(th-t)-r)*out_, next_=(r-di*cos(th-t-STEP))*out_; vec2 bn=vec2(cos(t+swing),sin(t+swing)); float bl=max(0.,dot(bn,vec2(-.6223,-.7828)));
      vec3 blade=vec3(.0105,.0110,.0125)*(.55+1.5*bl*bl+.5*max(0.,dot(bn,vec2(.8,.6))))*(1.-.62*exp(-next_*46.))+vec3(.05,.052,.058)*smoothstep(px*1.6,0.,own)*some+lit*exp(-max(0.,worst)*30.)*.085*some;
      float open=clamp(.5-worst/px,0.,1.)*step(.0015,a), dd=di*di; vec3 light=mix(col,WHITE,.10+.55*exp(-dd*150.))*x*(.95+1.25*exp(-dd*110.))+col*flash*.6;
      vec3 in_=mix(wall,mix(blade,light,open),clamp((R1+.004-di)/across(qi/max(di,1e-4),jx,jy)+.5,0.,1.));
      // the front glass
      float rand=clamp(d/.2415,0.,1.), r3=rand*rand*rand; in_+=room(reflect(-V,normalize(vec3(f*1.9,1.))))*vec3(.068,.0612,.085)+vec3(.005,.009,.016)*r3*r3;
      body=mix(body,in_,hole);
    }
    c=mix(c,body,rim);
  }
  return c;
}`;
/** The same dial from afar: a point whose brightness is its value. px: how many cells a pixel is wide. */
const SPECK = `
float disc(vec2 p,float r,float px){ return clamp((r-length(p))/px+.5,0.,1.); }
vec3 speck(vec2 f,float v,float x,float turned,float pass,float px){
  float a=min(abs(v),1.6), r=mix(.30,.40,min(a,1.)), pt=disc(f,r,px), through=a*x; vec3 col=tint(v);
  return vec3(.0070,.0074,.0084)*disc(f,.37,px)+col*(pow(a,1.15)*.55)*pt+WHITE*x*.030*disc(f,.46,px)+mix(col,WHITE,.6)*turned*1.6*disc(f,.42,px)+col*through*pass*(pt*1.9+.35*exp(-dot(f,f)*7.));
}`;
export const PLATE_FS = `
in vec2 vCell; flat in vec4 vGrid; flat in vec4 vMore; in vec3 vP; flat in vec4 vLamp; flat in float vGlow; out vec4 o;
${SCENE}${COLORS}
uniform sampler2D uDials, uLights; uniform float uGain, uPass, uLit, uVeil;
${SPECK}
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
    float v=w*uGain, near=smoothstep(15.,30.,1./px); vec3 far=vec3(0.);
    if(near<1.) far=c+speck(f,v,x,turned,uPass,px);
    if(near>0.){
      vec3 L=vLamp.xyz-vP; L=normalize(vec3(L.x,dot(L,vec3(0.,-sa,ca)),max(.05,dot(L,vec3(0.,ca,sa)))));
      vec3 k=dial(f,v,x,turned,V,jx,jy,L,vGlow);
      far=mix(far,k,near);
    }
    // as long as there is no slab yet, a dial brings its own round piece of it
    float own=max(smoothstep(.50,.47,length(f)),slab); c=mix(c,far*vMore.y+c*(1.-vMore.y),own); cover=max(cover,own*(1.-slab)+slab*edge);
  }
  o=vec4(c*uLit,cover*uVeil);
}`;

/** Light on its way from a dial to its lamp: a beam for every dial that lets something through; from afar no more than a thread. */
export const THREAD_VS = `
${SCENE}${COLORS}
uniform sampler2D uDials, uLights, uPlates, uLampAt, uWhich; uniform float uGain, uPass, uCells, uThick, uFocal; uniform vec2 uGridN, uBack; uniform float uBase;
out vec3 vCol; out float vAlong; out vec2 vSide; out float vBeam; flat out vec3 vTold;
void main(){
  int plate=gl_InstanceID/int(uCells), i=gl_InstanceID-plate*int(uCells); plate+=int(uBase);
  vec4 A=texelFetch(uPlates,ivec2(0,plate),0), G=texelFetch(uPlates,ivec2(1,plate),0), M=texelFetch(uPlates,ivec2(2,plate),0); i=int(texelFetch(uWhich,ivec2(i,int(M.z)),0).r+.5); vec4 L=texelFetch(uLampAt,ivec2(0,plate),0); float gap=texelFetch(uLampAt,ivec2(1,plate),0).g;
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
in vec2 vS; flat in float vGlow, vThin; out vec4 o; uniform float uLit, uVeil;
void main(){ float x=vS.x, e=clamp((1.-abs(x))*2.2,0.,1.)*vThin; vec3 c=vec3(.020,.019,.018)+vec3(.34,.31,.27)*exp(-pow((x+.35)*3.4,2.))*.55+vec3(1.,.66,.34)*vGlow*.35*pow(clamp(vS.y,0.,1.),6.); o=vec4(c*mix(.35,1.,vS.y)*uLit,e*uVeil); }`;

/** Lamps: balls of opal glass. aLamp: middle and radius; aGlow: how bright (0 to 1), which sign it bears, what is left of its ring (0 to 1), how bright it SHOULD be. */
export const LAMP_VS = `
layout(location=0) in vec4 aLamp; layout(location=1) in vec4 aGlow;
${SCENE}
uniform vec3 uRight, uUp; uniform float uMirror; uniform vec4 uGlass; out vec2 vQ; out vec3 vP; flat out vec4 vGlow; flat out float vR;
void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 p=aLamp.xyz; if(uMirror>0.) p.y=-p.y; float s=uMirror>0.?-1.:1.;
  p+=(uRight*k.x+uUp*k.y*1.)*aLamp.w*1.9; vQ=vec2(k.x,k.y*s)*1.9; vP=p; vGlow=aGlow; vR=aLamp.w; gl_Position=uCam*vec4(p,1.);
  // In a slab: a mirror image is seen in the glass, so it is as far away as the glass is there, and only what stands before the glass can hide it.
  if(uMirror>0.&&uGlass.z>uGlass.x) gl_Position.z-=(uCam*vec4(uEye,1.)).z*p.y/uEye.y; }`;
/** A ball of opal glass. q: place on it (1 is its edge), px: how much of that a pixel is, glow, sign (-1 for none), how much of its ring is there, how bright it should be. */
const BALL = `
uniform sampler2D uSigns;
// how a lamp of brightness g looks: made so that the eye sees equal steps from 0 to 1
vec3 warm(float g){ return mix(vec3(1.,.46,.13),vec3(1.,.84,.62),clamp(g*1.1,0.,1.))*(g*.42+g*g*.34+g*g*g*g*1.05); }
vec4 ball(vec2 q,float px,float glow,float sign,float ringed,float wish){
  float d=length(q), g=clamp(glow,0.,1.), in_=clamp((1.-d)/px+.5,0.,1.); float z=sqrt(max(0.,1.-d*d));
  // opal glass: grey in the dark room, with the reflection of a softbox; when it is on the light fills it evenly
  vec3 N=vec3(q,z), R=vec3(2.*z*N.xy,2.*z*z-1.); float box=smoothstep(.13,.04,abs(R.x+.62))*smoothstep(.34,.16,abs(R.y-.52)), box2=smoothstep(.10,.02,abs(R.x-.80))*smoothstep(.45,.10,abs(R.y-.1));
  vec3 off=vec3(.017,.018,.021)*(.45+.75*max(0.,q.y*.5+z*.55-q.x*.3))+vec3(.030,.032,.037)*pow(1.-z,3.)+(vec3(.60,.64,.70)*box*.55+vec3(.30,.36,.46)*box2*.20)*(sign>=0.?.30:1.)*smoothstep(.10,.03,px);
  vec3 on=warm(g)*(.80+.34*z*z);
  float sign_=0.; if(sign>=0.){ vec2 t=q/.62*vec2(1.,-1.)*.5+.5; if(t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.) sign_=textureLod(uSigns,vec2((mod(sign,10.)+t.x)/10.,(floor(sign/10.)+t.y)/4.),clamp(log2(px*64./.62),0.,4.)).r*smoothstep(.25,.6,z); }
  vec3 c=off+on; c=mix(c,mix(vec3(.23,.22,.21)+on*.6,vec3(.0),smoothstep(.26,.42,g)),sign_*(.94+.06*g));
  // the ring round it says how bright it should be
  float ring=clamp((1.27-d)/px+.5,0.,1.)*clamp((d-1.13)/px+.5,0.,1.)*ringed, hair=max(clamp((px*.7-abs(d-1.27))/px+.5,0.,1.),clamp((px*.7-abs(d-1.13))/px+.5,0.,1.))*ringed;
  // its light in the haze
  float halo=exp(-max(0.,d-1.)*3.4)*(1.-in_)*step(d,1.9)*smoothstep(1.9,1.2,d); vec3 h=vec3(1.,.62,.30)*(g*.08+g*g*.26)*halo;
  return vec4(c*in_+h+(warm(clamp(wish,0.,1.))*ring+vec3(.085,.082,.078)*hair)*(1.-in_),max(in_,ring));
}`;
export const LAMP_FS = `
in vec2 vQ; in vec3 vP; flat in vec4 vGlow; flat in float vR; out vec4 o; uniform float uMirror, uLit, uVeil; uniform vec3 uEye; uniform vec4 uGlass;
${BALL}
// How much of a mirror image is there: only what one sees through the slab (left, rear, right, front), and none of it beside.
float within(){ float d=uEye.y-vP.y; vec2 q=uEye.xz+(vP.xz-uEye.xz)*(uEye.y/max(d,1e-4)), px=max(fwidth(q),vec2(1e-5)), e=min(q-uGlass.xy,uGlass.zw-q)/px; return d>0.?clamp(min(e.x,e.y)+.5,0.,1.):0.; }
void main(){ vec4 c=ball(vQ,max(1e-4,fwidth(length(vQ))),vGlow.x,vGlow.y,vGlow.z,vGlow.w); c.rgb*=uLit; c*=uVeil; float w=within(); if(uGlass.z<=uGlass.x) w=1.; o=uMirror>0.?vec4(c.rgb*uMirror*w,0.):c; }`;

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

/**
 * The plain: 175 billion dials. No picture of it exists anywhere; every pixel works out where it looks, which of the
 * 771,860 copies that is, which plate, which dial, and what that dial is set to. One tile holds the reader and the writer.
 * uA: middle of the first plate (x, z), steps to the next (x, z). uB: plates in a row, in all, cells across, down.
 * uC: size of a cell, dials on a plate, plates in a row of the sheet, its first line. uD: lamp: how high, how far behind, radius; and first sign.
 */
const GRIDS = `
uniform vec4 uA[4], uB[4], uC[4], uD[4]; uniform vec4 uTile; // left edge, rear edge, width, depth
uniform sampler2D uDials, uDialsB; uniform vec2 uGains;
struct Spot { int g; int j; int i; vec2 f; vec2 q; float unit; };
uniform vec3 uSplit; // the four fields lie apart: x between reader and writer, z between the front plates and the last ones of each
Spot spotAt(vec2 l){
  int g=l.x<uSplit.x?(l.y>uSplit.y?0:1):(l.y>uSplit.z?2:3); vec4 A=uA[g], B=uB[g]; float u=uC[g].x; Spot s=Spot(-1,0,-1,vec2(0.),vec2(0.),u);
  vec2 id=floor((l-A.xy)/A.zw+.5), q=(l-A.xy-id*A.zw)/u+B.zw*.5, e=min(q+1.2,B.zw+1.2-q), k=floor(q); float j=id.y*B.x+id.x, i=k.y*B.z+k.x;
  bool on=min(id.x,id.y)>=0.&&id.x<B.x&&j<B.y&&min(e.x,e.y)>=0.; s.g=on?g:-1; s.j=int(max(0.,j)+.5); s.q=q; s.f=fract(q)-.5;
  s.i=on&&min(k.x,k.y)>=0.&&k.x<B.z&&k.y<B.w&&i<uC[g].y?int(i+.5):-1; return s;
}
float turnOf(Spot s){ int g=s.g, row=int(uC[g].z), ax=int(uB[g].z); ivec2 t=ivec2((s.j%row)*ax+s.i%ax,int(uC[g].w)+(s.j/row)*int(uB[g].w)+s.i/ax);
  return g<2?texelFetch(uDials,t,0).r*uGains.x:texelFetch(uDialsB,t,0).r*uGains.y; }
`;
/** One tile seen from straight above and in the dark, one texel a unit; its mipmaps are what one sees from far away. */
export const BAKE_FS = `
in vec2 uv; out vec4 o; ${COLORS}${SPECK}${GRIDS}
void main(){ vec3 c=vec3(0.); float n=0.;
  for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec2 l=uTile.xy+uv*uTile.zw+(vec2(float(x),float(y))-1.5)*.25; Spot s=spotAt(l); vec3 k=vec3(.0016,.0018,.0024);
    if(s.g>=0){ k=vec3(.0032,.0036,.0046); if(s.i>=0) k+=speck(s.f,turnOf(s),0.,0.,0.,.25/s.unit); } c+=k; n+=1.; }
  o=vec4(c/n,1.); }`;
/** What every part of the plain has to know: where it looks, which copies are there, and what lies under each. */
const PLAIN = `
in vec2 uv; out vec4 o; uniform vec2 uSize; ${COLORS}
uniform vec3 uEye, uRight, uUp, uFwd; uniform vec4 uLens; // half the width and height at distance 1, and the shift of the lens
uniform ivec2 uOrigin; uniform vec2 uReach; uniform ivec4 uExtra; uniform ivec3 uPin; uniform float uTime, uPass, uCity;
uniform sampler2D uShow, uFar; uniform vec4 uWin[24]; uniform vec4 uMean; const int V=12;
${GRIDS}
uint stir(uint a){ a^=a>>16; a*=0x45d9f3bu; a^=a>>16; a*=0x45d9f3bu; a^=a>>16; return a; }
uint idOf(ivec2 T){ return stir((uint(T.x)*73856093u)^(uint(T.y)*19349663u)); }
float there(ivec2 T){ vec2 a=clamp(uReach-abs(vec2(T))+1.,0.,1.); float v=a.x*a.y; ivec2 h=ivec2(uReach+.5); int r=T.y-h.y; if(r>0&&uExtra.w>0&&abs(T.x)<=h.x&&(r<=uExtra.x||(r==uExtra.x+1&&T.x+h.x<uExtra.y))) v=1.; return v; }
// light falls on the plain in waves; under each copy lies a picture of its own, and now and then the next one
uniform vec4 uRing[7]; // middle (x, z), how far out, how strong
float ring(vec2 p,vec4 r){ float w=.018+.04*r.z, d=length((p-r.xy)*vec2(1.,.92)), x=(d-r.z)/w, y=(d-r.z*.72)/(w*1.7); return r.w*(1.5*exp(-x*x)+.45*exp(-y*y)); }
float wave(vec2 T){ vec2 p=T*uTile.zw/6e5; return .10+ring(p,uRing[0])+ring(p,uRing[1])+ring(p,uRing[2])+ring(p,uRing[3])+ring(p,uRing[4])+ring(p,uRing[5])+ring(p,uRing[6]); }
struct Copy { int v; float on; };
Copy copyAt(ivec2 T,float rain){ uint id=idOf(T); float r=float(id&1023u)/1024., n=uTime*(.17+.12*float((id>>10)&255u)/256.)+r*7., f=fract(n); int v=int(stir(id+uint(int(floor(n))))%uint(V)); float on=smoothstep(0.,.14,f)*smoothstep(1.,.86,f)*rain;
  if(T==uPin.xy){ v=uPin.z; on=1.; } return Copy(v,on); }
float showOf(int kind,int i,Copy c){ return texelFetch(uShow,ivec2(i,kind*V+c.v),0).r*c.on; }
`;
const LOOK = `
  vec2 n=uv*2.-1.-uLens.zw; vec3 d=uFwd+uRight*n.x*uLens.x+uUp*n.y*uLens.y; if(d.y>-1e-4){ o=vec4(0.,0.,0.,1.); return; }
  float t=-uEye.y/d.y; vec2 P=uEye.xz+d.xz*t, jx=dFdx(P), jy=dFdy(P); float px=max(length(jx),length(jy)); vec3 dn=normalize(d);
  vec2 q=P-uTile.xy, Tf=floor(q/uTile.zw), l=q-Tf*uTile.zw+uTile.xy; ivec2 T=ivec2(Tf)+uOrigin; float th=there(T), rain=uCity>.01?mix(1.,wave(vec2(T)),uCity):1.; Copy me=copyAt(T,rain);
`;
/**
 * The plain is drawn in two goes, so that no program gets too large (some browsers stand still while one is built): first
 * the ground with its dials, then the lamps over it. `close`: with the dials as things one can look into; without, it is
 * much sooner built, and enough from higher up.
 */
export const groundFs = (close: boolean) => `${PLAIN}${SPECK}${close ? DIAL : ''}
void main(){${LOOK}
  vec3 dark=vec3(.0016,.0018,.0024), c=dark;
  if(th>0.){
    // near enough: the dial itself
    vec3 k=dark;
    if(px<1.1){ Spot s=spotAt(l); if(s.g>=0){ float u=px/s.unit; vec2 e=min(s.q+1.2,uB[s.g].zw+1.2-s.q); float line=1.-smoothstep(0.,max(.10,u*1.2),abs(min(e.x,e.y)-.12)); k=vec3(.0032,.0036,.0046)+vec3(.022,.021,.02)*line;
        if(s.i>=0){ int kind=s.g+(s.g>1?1:0); float w=turnOf(s), x=showOf(kind,s.i,me); vec3 a=speck(s.f,w,x,0.,uPass,u);
${close ? `          float near=smoothstep(15.,30.,1./u); if(near>0.){ vec2 id=vec2(float(s.j%int(uB[s.g].x)),float(s.j/int(uB[s.g].x))); vec2 at=uA[s.g].xy+id*uA[s.g].zw+vec2(0.,uD[s.g].y); vec3 L=normalize(vec3(at.x-l.x,at.y-l.y,uD[s.g].x)), E=-dn;
            a=mix(a,dial(s.f,w,x,0.,vec3(E.x,E.z,E.y),jx/s.unit,jy/s.unit,L,showOf(kind+1,s.j,me))-k,near); }` : ''}
          k+=a; } } }
    // farther away: the tile, seen from above and made smaller; light falls on a seventh of it
    vec3 f=dark; if(px>.55){ vec3 m=textureGrad(uFar,(l-uTile.xy)/uTile.zw,jx/uTile.zw,jy/uTile.zw).rgb; f=dark+(m-dark)*(1.+4.*uMean.x*me.on)*mix(1.15,.34,uCity)+WHITE*.02*uMean.x*me.on; }
    c=mix(dark,mix(k,f,smoothstep(.55,1.1,px)),th);
  }
  // and from the very top: so many copies in a pixel that only their mean is left, and as much restlessness as the mean of so many still has
  { float all=smoothstep(.03,.26,.66*max(length(jx),length(jy))/uTile.w); if(all>0.&&th>0.){
      vec2 foot=vec2(length(vec2(jx.x,jy.x)),length(vec2(jx.y,jy.y)))/uTile.zw, lv=max(vec2(0.),ceil(log2(max(foot,vec2(1e-3))))); ivec2 sh=ivec2(lv); ivec2 cl=ivec2(T.x>>sh.x,T.y>>sh.y); uint id=idOf(cl+ivec2(sh.x*977,sh.y*1493));
      float many=exp2(lv.x+lv.y), r=float(id&1023u)/1023., f=fract(uTime*(.10+.10*float((id>>10)&255u)/256.)+r*9.); float spark=pow(r,9.)*10.*(.25+.75*smoothstep(0.,.3,f)*smoothstep(1.,.7,f))*1.4;
      float sp=mix(1.,spark,1./sqrt(max(1.,many*.16))); c+=uMean.y*mix(vec3(1.,.50,.17),vec3(1.,.80,.52),clamp(sp*.32*rain,0.,1.))*sp*rain*all*th*(1.+uCity*26.)*1.7; } }
  o=vec4(c,1.);
}`;
export const LIGHTS_FS = `${PLAIN}${BALL}
struct Hit { float s; vec2 q; float px; int g; float j; ivec2 T; float Rv; };
Hit hit(Hit old,int g,vec3 d,vec3 dn){
  vec4 A=uA[g], B=uB[g], D=uD[g]; float tt=(D.x-uEye.y)/d.y, upx=tt*uLens.y*2./uSize.y, Rv=max(D.z,.66*upx), keep=1.-smoothstep(.22,.44,Rv/min(abs(A.z),abs(A.w)));
  vec2 a=uEye.xz+d.xz*tt-uTile.xy, Af=floor(a/uTile.zw), m=a-Af*uTile.zw+uTile.xy, at0=A.xy+vec2(0.,D.y), id=floor((m-at0)/A.zw+.5); ivec2 T=ivec2(Af)+uOrigin; float j=id.y*B.x+id.x;
  vec2 off=m-at0-id*A.zw; vec3 oc=vec3(off.x,0.,off.y), w=oc-dn*dot(oc,dn); float thin=D.z/Rv, s=thin*thin*keep*there(T);
  bool on=tt>0.&&min(id.x,id.y)>=0.&&id.x<B.x&&j<B.y&&dot(w,w)<Rv*Rv*3.61&&s>0.; vec2 q=vec2(dot(w,uRight),dot(w,uUp))/Rv;
  // where the glow of one lies over another, the nearer middle counts
  if(on&&(old.s<=0.||dot(q,q)<dot(old.q,old.q))) return Hit(s,q,upx/Rv,g,j,T,Rv); return old;
}
void main(){${LOOK}
  vec4 c=vec4(0.);
  // lamps, each at its height above the table: four quick looks for the one on the way of this look, then it is drawn
  float city=1.+uCity*26.; Hit best=Hit(0.,vec2(9.),1.,0,0.,ivec2(0),1.); best=hit(best,0,d,dn); best=hit(best,1,d,dn); best=hit(best,2,d,dn); best=hit(best,3,d,dn);
  if(best.s>0.){ Copy k=me; if(best.T!=T) k=copyAt(best.T,rain); float R=uD[best.g].z, thin=R/best.Rv; vec4 b=ball(best.q,best.px,showOf(best.g+(best.g>1?2:1),int(best.j+.5),k),uD[best.g].w<0.?-1.:uD[best.g].w+best.j,0.,0.);
    c=vec4(b.rgb*mix(city,1.,smoothstep(.4,1.,thin)),b.a)*best.s; }
  // farther still: of every copy only its two answers, the brightest digit and the brightest letter
  for(int g=0;g<2;g++){
    float h=uD[g*2+1].x, tt=(h-uEye.y)/d.y; if(tt<=0.) continue; vec2 A=uEye.xz+d.xz*tt; float upx=tt*uLens.y*2./uSize.y, R=uD[g*2+1].z, Rv=max(R,.66*upx), gap=min(abs(uA[g*2+1].z),abs(uA[g*2+1].w));
    float keep=smoothstep(.22,.44,Rv/gap)*(1.-smoothstep(.30,.55,Rv/uTile.w))*2.2; if(keep<=0.) continue;
    vec2 a=A-uTile.xy, Af=floor(a/uTile.zw), m=a-Af*uTile.zw+uTile.xy; ivec2 Ta=ivec2(Af)+uOrigin; float ht=there(Ta); if(ht<=0.) continue; Copy k=me; if(Ta!=T) k=copyAt(Ta,rain);
    vec4 W=uWin[g*V+k.v]; vec3 oc=vec3(m.x-W.x,0.,m.y-W.y), w=oc-dn*dot(oc,dn); float r=length(w)/Rv, thin=R/Rv; c.rgb+=warm(W.z*k.on)*clamp((1.-r)*Rv/upx+.5,0.,1.)*thin*thin*keep*ht*city;
  }
  o=c;
}`;
