// Drawing programs for the paint demo: one bonnet, half bare and half protected. Water is a set of drops with volume,
// drawn into a height field so touching drops truly join, then shaded as lenses that bend the paint behind them.
export const DROP_VERTEX = `#version 300 es
in vec2 q;in vec4 a;in vec4 b;uniform vec2 S;uniform float Y;out vec2 d;out vec4 k;
void main(){d=q*1.5;k=b;vec2 p=a.xy+q*a.z*1.5*vec2(1.,a.w);gl_Position=vec4(p.x/S.x*2.-1.,(1.-p.y/S.y*2.)*Y,0,1);}`;

export const DROP_HEIGHT = `#version 300 es
precision highp float;in vec2 d;in vec4 k;out vec4 o;
void main(){float e=dot(d,d)/2.25;if(e>1.)discard;float f=(1.-e)*(1.-e)*(1.-e);o=f*k;}`;

export const SCREEN_VERTEX = `#version 300 es
in vec2 q;out vec2 u;void main(){u=vec2(q.x*.5+.5,.5-q.y*.5);gl_Position=vec4(q,0,1);}`;

export const PAINT_SCENE = `#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform sampler2D F;uniform vec2 S;uniform vec3 C;uniform float T,M,G;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.55+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.15;}
/* the tubes, mirrored in the bonnet's gentle curve */
float along(vec2 p){float x=p.x/S.x,y=p.y/S.y;return x*1.0+y*.34-.16*y*y;}
vec3 panel(vec2 p,float side){float y=p.y/S.y,l=along(p),v=0.,z=0.,w=mix(.026,.0085,side);
 for(int i=0;i<4;i++){float c=.12+.335*float(i),e=abs(l-c)/w,t=.8+.2*sin(float(i)*2.7);v+=t/(1.+pow(e,mix(2.2,4.,side)));z+=t*exp(-abs(l-c)*mix(11.,15.,side));}
 float fall=smoothstep(1.5,-.1,y);vec3 b=C*(.34+.5*fall)+C*z*.55*mix(.8,1.,side);
 b+=C*(h1(floor(p*1.6))-.5)*.06*(.4+z);
 float hz=mix(.42,.95,side);b=mix(b,vec3(.90,.95,1.),clamp(v,0.,1.)*hz*(.45+.55*fall));
 if(side<.5){b=mix(b,vec3(dot(b,vec3(.33)))*1.05+.02,.16);
  for(int i=0;i<4;i++){vec2 c=vec2((.12+.335*float(i)-y*.34+.16*y*y)*S.x,p.y);float n=abs(l-(.12+.335*float(i)));vec2 r=p-vec2(c.x,S.y*.42);float R=length(r),s=ns(vec2(R*.95,atan(r.y,r.x)*2.6+float(i)*9.));b+=vec3(.8,.88,1.)*smoothstep(.80,.97,s)*.13*exp(-n*13.);}}
 return b;}
vec3 room(vec3 r){float l=r.x+r.y*.30,v=0.;for(int i=0;i<4;i++)v+=smoothstep(.075,.03,abs(l-(-.80+.44*float(i))));v*=smoothstep(.35,-.05,r.y)*smoothstep(-.99,-.80,r.y)*step(-.2,r.z);return vec3(.95,.98,1.)*v*1.5+vec3(.10,.12,.15)*(.6-.6*r.y);}
struct W{float s;vec2 g;float r;};
W water(vec2 p){vec2 e=vec2(1.,0);vec4 c=texture(F,p/S);float q0=1.8;
 #define SS(X) (1.-(1.-pow(max(texture(F,(X)/S).r,0.)+1e-6,.33333))*2.25)
 float s=1.-(1.-pow(max(c.r,0.)+1e-6,.33333))*2.25;W w;w.s=s;w.r=c.r>1e-4?c.g/c.r:4.;
 w.g=vec2(SS(p+e.xy)-SS(p-e.xy),SS(p+e.yx)-SS(p-e.yx))*.5;return w;}
void main(){vec2 p=u*S;float side=step(S.x*.5,p.x),px=1./G;
 vec2 pw=p;if(side<.5&&M<.5)pw+=(vec2(ns(p*.045),ns(p*.045+31.))-.5)*13.+(vec2(ns(p*.12),ns(p*.12+11.))-.5)*4.5;
 /* keep each half's water on its own side of the tape */
 pw.x=side<.5?min(pw.x,S.x*.5-1.5):max(pw.x,S.x*.5+1.5);
 vec3 col=panel(p,side);
 if(M<.5){vec4 m=texture(F,pw/S);
  /* dried marks: chalky rings on bare paint */
  if(side<.5&&m.b>.002){float s=1.-(1.-pow(m.b,.33333))*2.25,d=clamp(m.a/m.b,0.,1.);float ring=exp(-pow((s-.10)/.13,2.))+.42*exp(-pow((s-.42)/.10,2.)),in_=smoothstep(0.,.2,s);float g=.7+.6*ns(p*.5);col=mix(col,vec3(.80,.85,.90),d*g*(ring*.42+in_*.12));}
  vec2 L=vec2(-.35,-1.);W sh=water(pw+L*mix(1.2,3.2,side));float a0=smoothstep(-.25,.5,sh.s);
  W w=water(pw);float fw=max(length(w.g)*px,.02),al=smoothstep(-fw*.6,fw*.6,w.s);
  col*=1.-a0*(1.-al)*mix(.30,.50,side);
  if(al>.003){float s=max(w.s,0.),r=clamp(w.r,1.,16.);vec2 t=-r*w.g*.5;float z=sqrt(s);vec3 n;
   if(side<.5){float k=exp(-3.2*s);t*=k*.75;n=normalize(vec3(t,.35+.65*(1.-k*.6)));}
   else{float l=length(t);t*=min(1.,.985/max(l,1e-3));n=normalize(vec3(t,max(z,.10)));}
   vec2 bend=n.xy*mix(5.,r*1.15,side);vec3 c=panel(p-bend,mix(.75,1.,side));
   vec3 R=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);float F0=.03+.97*pow(1.-n.z,5.);
   if(side<.5){float e=exp(-pow((s-.10)/.17,2.)),up=dot(n.xy,normalize(vec2(-.3,-1.)));c=c*.93;c+=room(R)*.10;
    c*=1.-e*.62*smoothstep(.0,.5,up);c+=(C*1.2+vec3(.16,.18,.2))*e*smoothstep(.0,.55,-up)*.95;c+=vec3(.85,.93,1.)*exp(-pow((s-.30)/.13,2.))*smoothstep(.10,.45,up)*.42;}
   else{float up=dot(n.xy,normalize(vec2(-.3,-1.)));c*=.95-.62*smoothstep(.1,.95,up)*smoothstep(.95,.2,n.z)-.30*smoothstep(.55,.12,n.z);
    c+=(C*1.5+.12)*pow(max(0.,-up),2.2)*smoothstep(.12,.5,n.z)*.85;
    float hl=smoothstep(1.1,3.,r);c+=room(R)*mix(.35,.62,hl)*(.55+F0);vec2 H=n.xy-vec2(-.30,-.46);c+=vec3(1.)*exp(-dot(H,H)*mix(26.,70.,hl))*.95;}
   col=mix(col,c,al);}
 }else{vec4 m=texture(F,(p+(vec2(ns(p*.42),ns(p*.42+9.))-.5)*4.)/S);
  if(side<.5){float s=1.-(1.-pow(m.r+1e-6,.33333))*2.25,j=s+(ns(p*.8)-.5)*.22;float a=smoothstep(.0,.14,j),b=smoothstep(.34,.50,j);
   vec2 o2=vec2(-.8,-1.4);float sl=1.-(1.-pow(texture(F,(p+o2)/S).r+1e-6,.33333))*2.25;
   col=mix(col,C*.16,smoothstep(-.35,.0,j)*(1.-a)*.55);col=mix(col,vec3(.84,.86,.88),a*.92*(1.-b));col=mix(col,vec3(.40,.42,.45)+.12*ns(p*1.2),b*.9);col*=1.-.42*smoothstep(.1,.6,s-sl)*a;}
  else{vec4 a=texture(F,(p+vec2(1,0))/S),b=texture(F,(p-vec2(1,0))/S),c=texture(F,(p+vec2(0,1))/S),d=texture(F,(p-vec2(0,1))/S);vec2 g=vec2(a.r-b.r,c.r-d.r);
   if(dot(g,g)>1e-7){vec3 k=panel(p+g*30.,1.);k+=vec3(.85,.93,1.)*clamp(g.y*.9+g.x*.35,-.3,.5);col=k;}}}
 float t=abs(p.x-S.x*.5);col=mix(col,vec3(.96),smoothstep(1.3,.6,t)*.85);col*=1.-.16*smoothstep(5.,1.,t)*step(1.,t);
 col=col/(1.+max(vec3(0),col-.85));o=vec4(pow(max(col,0.),vec3(.92)),1);}`;

export const STONE = `#version 300 es
precision highp float;in vec2 d;in vec4 k;out vec4 o;float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 e=mat2(cos(k.y),sin(k.y),-sin(k.y),cos(k.y))*d;float A=atan(e.y,e.x),R=.86+.13*cos(A*2.+k.x)+.09*cos(A*3.+k.x*3.)+.05*cos(A*5.+k.x*7.),r=length(e)/R;if(k.w>.5){o=vec4(0,0,0,smoothstep(1.3,.2,r)*.4*k.z);return;}
 float a=smoothstep(1.,1.-k.z,r);vec2 q=e/R;float z=sqrt(max(0.,1.-r*r));vec3 n=normalize(vec3(d/R+(vec2(ns(q*3.+k.x),ns(q*3.+k.x+5.))-.5)*.9,z+.2));float l=max(0.,dot(n,normalize(vec3(-.35,-.8,.6))));vec3 c=vec3(.44,.41,.38)*(.18+1.15*l)*(.75+.5*ns(q*7.+k.x*2.));o=vec4(c*a,a);}`;
