// Motor de imagen.
// Idea: el piso se ilumina con muchas luces pequeñas repartidas por ventanas, techo, paredes y suelo
// (cuánta sale de cada sitio lo dice luz.js). Cada luz tiene su mapa de sombras. Mientras mueves algo se usa
// un solo lote de luces; al parar se acumulan lotes distintos y las sombras salen suaves.
// Las lámparas y el sol van aparte: su luz directa se calcula en cada píxel, también con su mapa de sombras.
// Sobre una foto, los elementos fijos no se dibujan: solo oscurecen la foto donde un mueble quita luz y
// tapan los muebles que quedan detrás.
import * as THREE from './three.module.min.js';
import { LOFT, geometriaFija, superficies, caras, seVen, enSala, corta } from './piso.js';
import { TIPOS, geometria } from './muebles.js';
import { Luz, azarDe, lum, CIELO, INTENSIDAD } from './luz.js';
import { Estelas } from './estelas.js';

const COMUN = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow; precision highp sampler3D;
#define PI 3.14159265
uniform vec4 uLP[TODAS]; uniform vec4 uLN[TODAS]; uniform vec3 uLC[LUCES];
uniform sampler2DShadow uSom; uniform vec2 uZ; uniform float uTan;
uniform sampler2D uPie; uniform vec4 uTabla; uniform float uAlReves; uniform vec3 uCaja; uniform float uRebote; uniform float uSombra;
float sombra(int i, vec3 p){
  vec3 N=uLN[i].xyz, U=abs(N.y)>.9?vec3(0.,0.,1.):vec3(0.,1.,0.), R=normalize(cross(U,N)), B=cross(N,R), q=p-uLP[i].xyz;
  float z=dot(q,N); if(z<.03) return 1.;
  vec2 xy=vec2(dot(q,R),dot(q,B))/(z*uTan); if(max(abs(xy.x),abs(xy.y))>.985) return 1.;
  vec2 t=(vec2(float(i%LADO),float(i/LADO))+xy*.5+.5)/float(LADO);
  return textureLod(uSom, vec3(t, (uZ.x*z+uZ.y)/z*.5+.5), 0.);
}
float brillo(vec3 l, vec3 n, vec3 v, float ex){ vec3 h=normalize(l+v); float vh=max(dot(v,h),0.); return pow(max(dot(n,h),0.),ex)*(ex+8.)*.125*(.04+.96*pow(1.-vh,5.)); }
void luz(vec3 p, vec3 n, vec3 v, float br, out vec3 E, out vec3 E0, out vec3 S){
  E=vec3(0.); E0=E; S=E; float ex=mix(12.,90.,br);
  for(int i=0;i<LUCES;i++){
    vec3 d=uLP[i].xyz-p; float r2=dot(d,d)+1e-5; vec3 l=d*inversesqrt(r2);
    float ce=dot(-l,uLN[i].xyz), cr=dot(l,n); if(ce>.3&&cr>0.){
    float A=uLP[i].w, ven=uLN[i].w, f=A*ce/(PI*r2+A)*smoothstep(.3,.5,ce);
    f*=mix(1.,mix(.55,1.2,smoothstep(-.25,.45,l.y)),ven);
    float s=1.; if(uSombra>.5){ s=sombra(i,p+n*.014+l*.012); s=mix(s,1.,mix(uRebote,.03,ven)); }
    vec3 c=uLC[i]*f; E0+=c*cr; E+=c*cr*s;
    if(br>0.) S+=c*s*cr*brillo(l,n,v,ex); }
  }
}
// lámparas: uFP posición y tamaño; uFN hacia dónde y tipo (-2 todo alrededor, -1 una cara, el coseno del borde si es un haz); uFC color y qué mapa de sombras
uniform int uNF; uniform vec4 uFP[FOCOS]; uniform vec4 uFN[FOCOS]; uniform vec4 uFC[FOCOS];
// sol: uSol hacia dónde está y si lo hay
uniform vec4 uSol; uniform vec3 uSolC; uniform mat4 uSolM; uniform sampler2DShadow uSolS; uniform float uTope;
float lumi(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
uniform vec4 uVenP[VENTANAS]; uniform vec4 uVenU[VENTANAS]; uniform vec4 uVenV[VENTANAS];
// el sol solo entra por las ventanas: sin esto se cuela por las juntas de muros y techo. Lo de detrás del cristal lo decide el mapa
bool porVentana(vec3 p){
  for(int i=0;i<VENTANAS;i++){ vec3 P=uVenP[i].xyz, U=uVenU[i].xyz, V=uVenV[i].xyz, n=cross(U,V); float d=dot(uSol.xyz,n); if(d>-1e-5) continue; float s=dot(P-p,n)/d; if(s<-.35) continue;
    vec3 h=p+uSol.xyz*max(s,0.)-P; vec2 e=vec2(dot(h,U)/dot(U,U),dot(h,V)/dot(V,V)); if(e.x>-.02&&e.x<1.02&&e.y>-.02&&e.y<1.02) return true; }
  return false;
}
vec3 directa(vec3 p, vec3 n, vec3 v, float br, inout vec3 S){
  vec3 E=vec3(0.); float ex=mix(12.,90.,br);
  for(int i=0;i<FOCOS;i++){ if(i>=uNF) break;
    vec3 d=uFP[i].xyz-p; float r2=dot(d,d)+1e-6; vec3 l=d*inversesqrt(r2); float cr=dot(l,n); if(cr<=0.) continue;
    float ce=dot(-l,uFN[i].xyz), k=uFN[i].w, f=k<-1.5?1.:k<-.5?max(ce,0.):smoothstep(k,mix(k,1.,.35),ce); if(f<=0.) continue;
    f/=r2+uFP[i].w; int s=int(uFC[i].w); if(s>=0) f*=sombra(LUCES+s,p+n*.014+l*.012);
    vec3 c=uFC[i].rgb*f*cr; E+=c; if(br>0.) S+=c*brillo(l,n,v,ex); }
  if(uSol.w>.5){ float c=dot(n,uSol.xyz); if(c>0.&&porVentana(p)){ vec3 t=(uSolM*vec4(p+n*.025,1.)).xyz*.5+.5; vec3 q=uSolC*c*textureLod(uSolS,vec3(t.xy,t.z-.0012),0.); E+=q; if(br>0.) S+=q*min(brillo(uSol.xyz,n,v,ex),.6); } }
  return E;
}
// lo muy iluminado se comprime, como hace el ojo: una mancha de sol sigue teniendo dibujo
vec3 topar(vec3 E){ return E/(1.+lumi(E)*uTope); }
// uCara: luz que devuelve cada lado de la sala; uCaraM: su color y material. Ventanas: esquina, lado a lo largo y lado a lo alto
uniform vec3 uCara[6]; uniform vec4 uCaraM[6]; uniform vec3 uCielo; uniform float uDirecta;
// luz de la habitación vacía: una rejilla con seis direcciones por punto. uVol, la de ahora; uVol0, la de día sin hora
uniform sampler3D uVol; uniform sampler3D uVol0;
vec3 capa(sampler3D t, vec3 q, float d){ float y=clamp(q.y*NIVELES,.5,NIVELES-.5); return texture(t,vec3(q.x,q.z,(d*NIVELES+y)/(6.*NIVELES))).rgb; }
vec3 deRejilla(sampler3D t, vec3 p, vec3 n){ vec3 q=(p+n*.2)/uCaja, s=n*n; return s.x*capa(t,q,n.x>0.?0.:1.)+s.y*capa(t,q,n.y>0.?2.:3.)+s.z*capa(t,q,n.z>0.?4.:5.); }
vec3 ambiente(vec3 p, vec3 n){ return deRejilla(uVol,p,n); }
// luz con muebles = luz de la habitación vacía x parte de las luces que no queda tapada
vec3 iluminar(vec3 p, vec3 n, vec3 E, vec3 E0){ if(uDirecta>.5) return E; vec3 A=ambiente(p,n), e=A*.12+1e-4; return A*(E+e)/(E0+e); }
vec3 aLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045,c)); }
vec3 aSRGB(vec3 c){ c=max(c,0.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 altas(vec3 c){ float m=max(c.r,max(c.g,c.b)); if(m<.72) return c; return c*((.72+.28*(1.-exp(-(m-.72)/.28)))/m); }
float h1(float n){ return fract(sin(n)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float ru(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return ru(p)*.5+ru(p*2.03+7.1)*.27+ru(p*4.1+3.3)*.15+ru(p*8.3+1.7)*.08; }
// atenúa el detalle más fino que un píxel para que no parpadee
float fino(vec2 p){ vec2 w=fwidth(p); return clamp(1.3-max(w.x,w.y)*1.6,0.,1.); }
vec3 veta(vec3 c, vec3 q, float eje, float s){
  vec2 u=eje<.5?vec2(q.x,q.y*.7+q.z):eje<1.5?vec2(q.y,q.x+q.z*.8):vec2(q.z,q.x+q.y*.7);
  u+=vec2(s*17.3,s*5.7); float w=ru(vec2(u.x*1.1,u.y*5.))*2.2;
  float g=fbm(vec2(u.x*1.7,u.y*26.+w)); vec2 pf=vec2(u.x*7.,u.y*210.); float f=mix(.5,ru(pf),fino(pf));
  float t=.72+.42*g+.16*(f-.5)+(h1(s*91.)-.5)*.10; return c*t*mix(vec3(1.),vec3(1.04,1.,.93),g);
}
// uTabla: ancho, largo y desfase entre hileras (negativo: al azar). uAlReves: las tablas corren a lo largo de z
vec3 parquet(vec2 p, vec3 c){
  if(uAlReves>.5) p=p.yx;
  float rw=uTabla.x, ln=uTabla.y, r=p.y/rw, fr=floor(r), fy=fract(r), u=p.x/ln+(uTabla.z<0.?h1(fr*3.7+1.)*7.31:fr*uTabla.z), co=floor(u), fx=fract(u);
  float id=h2(vec2(fr,co)), id2=h2(vec2(co+3.,fr*1.7)); vec2 g=vec2(p.x+id*53.,p.y+id2*31.);
  float b=fbm(vec2(g.x*1.3,g.y*13.)); vec2 pf=vec2(g.x*5.,g.y*200.); float f=mix(.5,ru(pf),fino(pf));
  c*=uTabla.z<0.?(.80+.20*id+.30*b+.14*(f-.5))*(id2<.13?.80:1.):.86+.08*id+.24*b+.12*(f-.5); // la madera varía de una tabla a otra; la baldosa, poco
  vec2 e=vec2(min(fx,1.-fx)*ln,min(fy,1.-fy)*rw), w=fwidth(p)+.0008; float j=min(smoothstep(0.,1.,e.x/(.0012+w.x)),smoothstep(0.,1.,e.y/(.0012+w.y)));
  return c*mix(1.-.55*clamp(.0022/max(w.x,w.y),0.,1.),1.,j);
}
vec3 ladrillo(vec2 p, vec3 c){
  float rh=.066, ln=.252, r=p.y/rh, fr=floor(r), fy=fract(r), u=p.x/ln+mod(fr,2.)*.5, co=floor(u), fx=fract(u), a=h2(vec2(co,fr)), n=fbm(p*17.+a*9.);
  vec3 b=c*(.70+.50*a+.32*(n-.5)); b=mix(b,vec3(dot(b,vec3(.3,.5,.2)))*1.35,.18*h1(a*77.)); b=mix(b,vec3(.62,.55,.48),max(0.,fbm(p*1.7+4.)-.56)*1.5);
  vec2 e=vec2(min(fx,1.-fx)*ln,min(fy,1.-fy)*rh), w=fwidth(p)*.7+.0012; float m=min(smoothstep(.0045-w.x,.0045+w.x,e.x),smoothstep(.0045-w.y,.0045+w.y,e.y));
  return mix(vec3(.50,.45,.39),b,m);
}
vec3 material(float k, vec3 c, vec3 q, vec3 pm, vec3 n, float eje, float s){
  if(k<.5) return c;
  if(k<1.5) return veta(c,q,eje,s);
  if(k<2.5){ vec2 u=abs(n.y)>.6?q.xz:abs(n.x)>.6?q.zy:q.xy; vec2 t=u*1500.; float w=sin(t.x)*sin(t.y); float l=clamp(1.2-max(fwidth(t.x),fwidth(t.y))*.6,0.,1.); return c*(.98+.10*w*l+.07*(fbm(u*4.+s*7.)-.5)); }
  if(k<7.5&&k>6.5) return c*(.82+.5*ru(q.xy*vec2(60.,14.)));
  if(k<8.5&&k>7.5){ vec2 t=q.xz*190.; return c*(.86+.30*mix(.5,ru(t),fino(t))+.10*(fbm(q.xz*5.)-.5)); }
  if(k<9.5&&k>8.5) return c*(.86+.3*fbm(q.xz*7.+q.y*5.));
  if(k<10.5&&k>9.5) return n.y>.5?parquet(pm.xz,c):c*.6;
  if(k<11.5&&k>10.5) return abs(n.y)>.5?c*.7:ladrillo(vec2(q.x+q.z,q.y),c);
  if(k<16.5&&k>14.5) return c*(.93+.14*fbm(vec2(q.x*30.,q.y*1.3)+s*7.));
  if(k>17.5){ vec2 u=abs(n.y)>.5?pm.xz:abs(n.x)>.5?pm.zy:pm.xy; float f=abs(fbm(u*1.3+fbm(u*2.1)*1.6)-.5), g=abs(fbm(u*3.1+9.+fbm(u*4.)*1.2)-.5); return c*(1.-.34*smoothstep(.035,0.,f)-.16*smoothstep(.02,0.,g)-.05*fbm(u*2.)); }
  if(k<13.5&&k>12.5){ vec2 u=abs(n.y)>.5?pm.xz:abs(n.x)>.5?pm.zy:pm.xy; return c*(.72+.42*fbm(u*3.)+.14*fbm(u*37.)); }
  return c;
}
// reflejo aproximado: la habitación como una caja con sus ventanas
vec3 fondo(int i, vec2 u){ vec4 m=uCaraM[i]; return m.w>10.5&&m.w<11.5?ladrillo(u,m.rgb)*dot(uCara[i],vec3(.33))/dot(m.rgb,vec3(.33)):uCara[i]; }
vec3 entorno(vec3 p, vec3 r){
  r+=vec3(1e-4); vec3 a=(vec3(0.)-p)/r, b=(uCaja-p)/r, m=max(a,b); float t=max(0.,min(m.x,min(m.y,m.z))); vec3 q=p+r*t;
  if(t==m.y) return r.y>0.?uCara[3]:uCara[2]*(uCaraM[2].w>9.5&&uCaraM[2].w<10.5?parquet(q.xz,vec3(1.))*.95:vec3(1.));
  for(int i=0;i<VENTANAS;i++){ vec3 P=uVenP[i].xyz, U=uVenU[i].xyz, V=uVenV[i].xyz, n=cross(U,V); float d=dot(r,n); if(d>-1e-5) continue; float s=dot(P-p,n)/d; if(s<=0.) continue;
    vec3 h=p+r*s-P; vec2 e=vec2(dot(h,U)/dot(U,U),dot(h,V)/dot(V,V)); if(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.){ vec2 g=fract(e*vec2(uVenP[i].w,uVenU[i].w)); return min(g.x,g.y)<.05||max(g.x,g.y)>.95?vec3(.02):uCielo*1.15; } }
  if(t==m.x) return r.x<0.?fondo(0,q.zy):fondo(1,q.zy); return r.z>0.?fondo(5,q.xy):fondo(4,q.xy);
}
float pie(vec3 p, bool suelo){ vec4 t=texture(uPie,p.xz/uCaja.xz); float a=t.r*.42+t.g*.30; if(suelo) a=max(a,t.b*.35); return 1.-clamp(a,0.,.8); }
`;

const VERT = /* glsl */ `
in vec3 position; in vec3 normal; in vec3 aLocal; in vec3 aColor; in vec4 aMat;
uniform mat4 modelMatrix; uniform mat4 uVP; uniform vec2 uJit;
out vec3 vP; out vec3 vN; out vec3 vQ; out vec3 vC; flat out vec4 vM;
void main(){ vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; vN=mat3(modelMatrix)*normal; vQ=aLocal; vC=aColor; vM=aMat; gl_Position=uVP*p; gl_Position.xy+=uJit*gl_Position.w; }`;

const FRAG =
  COMUN +
  /* glsl */ `
in vec3 vP; in vec3 vN; in vec3 vQ; in vec3 vC; flat in vec4 vM; out vec4 oC;
uniform vec3 uOjo; uniform vec4 uOrto; uniform vec3 uExpo; uniform vec4 uPend; uniform vec3 uPlano; uniform float uAlfa; uniform vec4 uMaq; uniform float uMedia; uniform float uPaso; uniform float uVelo; uniform float uBrillo;
// grano que cambia en cada pasada: al acumularlas, lo que descarta parte de los píxeles se ve translúcido
float grano(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uPaso*.61803399); }
void main(){
  vec3 v=uOrto.w>.5?uOrto.xyz:normalize(uOjo-vP), n=normalize(vN); float k=vM.x, br=vM.y;
  if(uVelo>.5&&grano()>mix(1.,.2,smoothstep(.7,1.5,vP.y))) discard; // en la maqueta, lo que separa espacios se desvanece hacia arriba
  if(k>13.5&&k<14.5){ oC=vec4(uPlano,uAlfa); return; }
  if(k>16.5&&k<17.5){ if(uPaso<.5||grano()>.16) discard; } else if(k>15.5&&k<16.5&&grano()>.62) discard; // vidrio y visillo
  bool tela2=k>14.5&&k<16.5; if((tela2||k>6.5&&k<7.5||k>5.5&&k<6.5)&&dot(n,v)<0.) n=-n; // hojas, cortinas y pantallas: dos caras
  if(k>5.5&&k<6.5) br=0.;
  vec3 c=material(k,vC,vQ,vP,n,vM.z,vM.w), E,E0,S, L;
  luz(vP,n,v,br,E,E0,S);
  E=iluminar(vP,n,E,E0); if(tela2) E=E*.82+ambiente(vP,-n)*(k>15.5?.42:.16);
  if(uDirecta<.5){ E+=directa(vP,n,v,br,S); if(tela2){ vec3 z=vec3(0.); E+=directa(vP,-n,v,0.,z)*(k>15.5?.4:.14); } if(uTope>0.) E=topar(E); }
  // maqueta: algo de relleno, y se suaviza la diferencia entre la ventana y el fondo. uMaq: relleno, gris, suavizado
  if(uMaq.x>0.){ E=mix(E,vec3(dot(E,vec3(.33))),uMaq.y)+uMaq.x; E*=pow(max(dot(E,vec3(.33)),1e-4)/uMedia,-uMaq.z); }
  if(vP.y<.03&&n.y>.8) E*=pie(vP,k>9.5);
  L=c*E;
  if(k>16.5&&k<17.5) L=entorno(vP,reflect(-v,n))+S; else if(k>5.5&&k<6.5) L=vC*(E*.55+dot(E0,vec3(.33))*.35+uCara[5]*.28+vM.y*uBrillo/uExpo);
  else if(k>3.5&&k<4.5) L=entorno(vP,reflect(-v,n))*.86+c*E*.05;
  else { float fr=.04+.96*pow(1.-max(dot(n,v),0.),5.);
    if(k>4.5) { if(k<5.5) L=c*E+entorno(vP,reflect(-v,n))*(fr*.8+.012); else L+=S*.5; }
    else if(k>2.5&&k<3.5) L=c*E*.45+vC*(entorno(vP,reflect(-v,n))*br*.8+S*2.);
    else L+=S+(br>.45?entorno(vP,reflect(-v,n))*fr*br*.6:vec3(0.)); }
  oC=vec4(aSRGB(altas(L*uExpo*exp(clamp(dot(vP.xz-uPend.zw,uPend.xy),-.7,.7)))),uAlfa);
}`;

// la foto, oscurecida donde los muebles quitan luz
// Sin hora, solo se oscurece. Con hora, se le quita la luz con la que se hizo y se le pone la de ahora
const FRAG_FOTO =
  COMUN +
  /* glsl */ `
in vec3 vP; in vec3 vN; in vec3 vQ; in vec3 vC; flat in vec4 vM; out vec4 oC;
uniform sampler2D uFoto; uniform vec4 uEnc; uniform vec2 uRes; uniform float uSim;
void main(){
  vec3 n=normalize(vN), E,E0,S; if((vM.x>17.5||vM.x>10.5&&vM.x<13.5)&&vM.z>.5) n=vec3(sin(vM.z-1.),0.,cos(vM.z-1.)); // pared: siempre su cara interior
  luz(vP,n,vec3(0.,1.,0.),0.,E,E0,S);
  vec2 uv=((gl_FragCoord.xy/uRes*2.-1.)-uEnc.zw)/uEnc.xy*.5+.5; vec3 c=aLin(texture(uFoto,uv).rgb);
  if(uSim>.5){
    vec3 A=ambiente(vP,n), e=A*.05+1e-4, N=topar(A*clamp((E+e)/(E0+e),0.,1.)+directa(vP,n,vec3(0.,1.,0.),0.,S)), R=deRejilla(uVol0,vP,n);
    c=altas(c*N/(R+.02*lumi(R)+1e-3));
  } else { vec3 e=ambiente(vP,n)*.05+1e-4; c*=clamp((E+e)/(E0+e),0.,1.); }
  if(vP.y<.03&&n.y>.8) c*=pie(vP,true);
  oC=vec4(aSRGB(c),1.);
}`;
// lo que se ve por las ventanas y puertas de la foto. uFuera: cómo está ahora la calle
const FRAG_VIDRIO = /* glsl */ `precision highp float; out vec4 oC; uniform sampler2D uFoto; uniform vec4 uEnc; uniform vec2 uRes; uniform vec4 uFuera;
void main(){ vec2 uv=((gl_FragCoord.xy/uRes*2.-1.)-uEnc.zw)/uEnc.xy*.5+.5; vec3 c=texture(uFoto,uv).rgb; if(uFuera.w>.5){ c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c))*uFuera.rgb; c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); } oC=vec4(c,1.); }`;
// sombra del objeto suelto (miniaturas)
const FRAG_SUELTA =
  COMUN +
  /* glsl */ `in vec3 vP; in vec3 vN; in vec3 vQ; in vec3 vC; flat in vec4 vM; out vec4 oC;
void main(){ vec3 E,E0,S; luz(vP,vec3(0.,1.,0.),vec3(0.,1.,0.),0.,E,E0,S); float a=1.-dot(E,vec3(.333))/max(dot(E0,vec3(.333)),1e-5); a=max(a,0.)*.5*smoothstep(2.4,1.2,length(vP.xz-uCaja.xz*.5)); oC=vec4(0.,0.,0.,a); }`;

const VERT_PANT = /* glsl */ `in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

const HALTON = [
  [0, 0],
  [0.5, 0.333],
  [0.25, 0.667],
  [0.75, 0.111],
  [0.125, 0.444],
  [0.625, 0.778],
  [0.375, 0.222],
  [0.875, 0.556],
  [0.0625, 0.889],
  [0.5625, 0.037],
  [0.3125, 0.37],
  [0.8125, 0.704],
  [0.1875, 0.148],
  [0.6875, 0.481],
  [0.4375, 0.815],
  [0.9375, 0.259],
];

const NIVELES = 5; // alturas de la rejilla de luz

export class Motor {
  constructor(lienzo) {
    this.lienzo = lienzo;
    const gl = lienzo.getContext('webgl2', {
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('sin webgl2');
    const r = (this.r = new THREE.WebGLRenderer({ canvas: lienzo, context: gl, antialias: true, alpha: true }));
    r.autoClear = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.sortObjects = false;
    r.info.autoReset = true;
    this.movil = matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 700;
    this.LUCES = this.movil ? 16 : 24;
    this.SOMBRAS = this.movil ? 9 : 12; // lámparas con sombra propia
    this.FOCOS = this.movil ? 14 : 20;
    this.LADO = this.movil ? 5 : 6;
    this.TAM = this.movil ? 384 : 448;
    this.lotes = this.movil ? 16 : 20;
    this.flotante = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.cam = new THREE.Camera();
    this.escM = new THREE.Scene();
    this.escF = new THREE.Scene();
    this.escC = new THREE.Scene();
    this.escP = new THREE.Scene();
    for (const e of [this.escM, this.escF, this.escC, this.escP]) {
      e.matrixAutoUpdate = false;
      e.matrixWorldAutoUpdate = false;
    }
    this.luzLoft = new Luz(superficies(), LOFT.ventanas, [LOFT.W, LOFT.H, LOFT.D], this.LUCES, seVen);
    this._recursos();
    this._fijo();
    this.items = new Map();
    this.modo = 'maqueta';
    this.fotos = {};
    this.n = 0;
    this.sucioSombra = true;
    this.lote0 = null;
    this.expoBase = this._expoBase();
    this.relleno = (0.1 * 0.74) / this.expoBase;
    this.U.uMedia.value = 0.8 / this.expoBase;
    this.ponLuz(null);
  }

  _recursos() {
    const n = this.TAM * this.LADO,
      f = THREE.NearestFilter;
    const z = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
    z.compareFunction = THREE.LessEqualCompare;
    z.minFilter = z.magFilter = THREE.LinearFilter;
    this.rtS = new THREE.WebGLRenderTarget(n, n, {
      depthTexture: z,
      minFilter: f,
      magFilter: f,
      format: THREE.RGBAFormat,
    });
    this.rtS.scissorTest = false;
    const near = 0.03,
      far = 13,
      tan = Math.tan((72 * Math.PI) / 180);
    const pie = () =>
      new THREE.WebGLRenderTarget(this.movil ? 640 : 960, Math.round(((this.movil ? 640 : 960) * LOFT.D) / LOFT.W), {
        depthBuffer: false,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
    this.rtP = [pie(), pie(), pie()];
    this.U = {
      uLP: { value: new Float32Array((this.LUCES + this.SOMBRAS) * 4) },
      uLN: { value: new Float32Array((this.LUCES + this.SOMBRAS) * 4) },
      uLC: { value: new Float32Array(this.LUCES * 3) },
      uNF: { value: 0 },
      uFP: { value: new Float32Array(this.FOCOS * 4) },
      uFN: { value: new Float32Array(this.FOCOS * 4) },
      uFC: { value: new Float32Array(this.FOCOS * 4) },
      uSol: { value: new THREE.Vector4() },
      uSolC: { value: new THREE.Vector3() },
      uSolM: { value: new THREE.Matrix4() },
      uSolS: { value: null },
      uTope: { value: 0 },
      uSim: { value: 0 },
      uFuera: { value: new THREE.Vector4(1, 1, 1, 0) },
      uBrillo: { value: 0.4 },
      uMaq: { value: new THREE.Vector4() },
      uSom: { value: z },
      uZ: { value: new THREE.Vector2((far + near) / (far - near), (-2 * far * near) / (far - near)) },
      uTan: { value: tan },
      uPie: { value: this.rtP[2].texture },
      uCaja: { value: new THREE.Vector3(LOFT.W, LOFT.H, LOFT.D) },
      uTabla: { value: new THREE.Vector4(...LOFT.suelo.tabla, 0) },
      uAlReves: { value: LOFT.suelo.sentido === 'z' ? 1 : 0 },
      uRebote: { value: 0.3 },
      uSombra: { value: 1 },
      uCara: { value: this.luzLoft.caras.map(c => new THREE.Vector3(...c)) },
      uCaraM: { value: caras().map(c => new THREE.Vector4(...c.color, c.k)) },
      ...this._uVentanas(LOFT.ventanas),
      uCielo: { value: new THREE.Vector3(...CIELO) },
      uDirecta: { value: 0 },
      uMedia: { value: 1 },
      uPaso: { value: 0 },
      uVP: { value: new THREE.Matrix4() },
      uJit: { value: new THREE.Vector2() },
      uOjo: { value: new THREE.Vector3() },
      uOrto: { value: new THREE.Vector4() },
      uExpo: { value: new THREE.Vector3(1, 1, 1) },
      uPend: { value: new THREE.Vector4() },
      uFoto: { value: null },
      uEnc: { value: new THREE.Vector4(1, 1, 0, 0) },
      uRes: { value: new THREE.Vector2(1, 1) },
    };
    const def = {
      LUCES: this.LUCES,
      TODAS: this.LUCES + this.SOMBRAS,
      FOCOS: this.FOCOS,
      LADO: this.LADO,
      VENTANAS: Math.max(1, LOFT.ventanas.length),
      NIVELES: NIVELES.toFixed(1),
    };
    this.vol0 = this._volumen(this.luzLoft.volumen(enSala, NIVELES));
    this.U.uVol = { value: this.vol0 };
    this.U.uVol0 = { value: this.vol0 };
    this._mapaSol(4);
    const mat = (frag, extra = {}, u = {}) =>
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: 'precision highp float;' + VERT,
        fragmentShader: frag,
        defines: def,
        uniforms: {
          ...this.U,
          uPlano: { value: new THREE.Color(0.09, 0.1, 0.11) },
          uAlfa: { value: 1 },
          uVelo: { value: 0 },
          ...u,
        },
        side: THREE.DoubleSide,
        ...extra,
      });
    this.mMueble = mat(FRAG);
    this.mSepara = mat(FRAG);
    this.mFijo = mat(FRAG, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
    this.mFoto = mat(FRAG_FOTO, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
    this.mSuelta = mat(FRAG_SUELTA, { transparent: true, depthWrite: false });
    this.mCinta = u =>
      mat(
        FRAG,
        { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 },
        u,
      );
    this.mSombra = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      uniforms: {
        uP: { value: new THREE.Vector3() },
        uN: { value: new THREE.Vector3() },
        uZ: this.U.uZ,
        uTan: this.U.uTan,
      },
      vertexShader:
        'precision highp float; in vec3 position; in vec4 aMat; flat out float k; uniform mat4 modelMatrix; uniform vec3 uP,uN; uniform vec2 uZ; uniform float uTan; void main(){ k=aMat.x; vec3 q=(modelMatrix*vec4(position,1.)).xyz-uP, U=abs(uN.y)>.9?vec3(0.,0.,1.):vec3(0.,1.,0.), R=normalize(cross(U,uN)), B=cross(uN,R); float z=dot(q,uN); gl_Position=vec4(dot(q,R)/uTan,dot(q,B)/uTan,uZ.x*z+uZ.y,z); }',
      // el vidrio y las pantallas de las lámparas no dan sombra; el visillo, la mitad
      fragmentShader:
        'precision highp float; flat in float k; out vec4 o; void main(){ if((k>16.5&&k<17.5)||(k>5.5&&k<6.5)||(k>15.5&&k<16.5&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<.5)) discard; o=vec4(1.); }',
    });
    this.mSombraSol = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      uniforms: { uSolM: this.U.uSolM },
      vertexShader:
        'precision highp float; in vec3 position; in vec4 aMat; flat out float k; uniform mat4 modelMatrix; uniform mat4 uSolM; void main(){ k=aMat.x; gl_Position=uSolM*modelMatrix*vec4(position,1.); }',
      fragmentShader: this.mSombra.fragmentShader,
    });
    // huella de contacto con el suelo: qué hay justo encima de cada punto
    this.mPie = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms: { uCaja: this.U.uCaja },
      vertexShader:
        'precision highp float; in vec3 position; in vec4 aMat; uniform mat4 modelMatrix; uniform vec3 uCaja; out float y; flat out float k; void main(){ vec3 p=(modelMatrix*vec4(position,1.)).xyz; y=p.y; k=aMat.x; gl_Position=vec4(p.x/uCaja.x*2.-1.,p.z/uCaja.z*2.-1.,0.,1.); }',
      fragmentShader:
        'precision highp float; in float y; flat in float k; out vec4 o; void main(){ float r=(k>7.5&&k<8.5)?1.:0.; if(r<.5&&y<.0) discard; float a=exp(-max(y-.012,0.)/.05); o=vec4(r>.5?0.:a, r>.5?0.:exp(-max(y-.012,0.)/.22), r, 1.); }',
    });
    this.mBorron = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } },
      vertexShader: 'precision highp float;' + VERT_PANT,
      fragmentShader:
        'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; uniform vec2 d; void main(){ vec4 s=vec4(0.); float a=0., b=0.; for(int i=-10;i<=10;i++){ float f=float(i); float w=exp(-f*f/5.), g=exp(-f*f/50.); vec4 c=texture(t,vUv+d*f); vec4 e=texture(t,vUv+d*f*1.6); s.r+=c.r*w; s.b+=c.b*w; a+=w; s.g+=e.g*g; b+=g; } o=vec4(s.r/a,s.g/b,s.b/a,1.); }',
    });
    this.mCopia = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { t: { value: null }, a: { value: 1 }, m: { value: 0 } },
      vertexShader: 'precision highp float;' + VERT_PANT,
      fragmentShader:
        'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; uniform float a; uniform float m; void main(){ vec4 c=texture(t,vUv); o=m>.5?vec4(c.rgb,a):vec4(c.rgb,1.); }',
    });
    this.mFondo = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: { uFoto: this.U.uFoto, uEnc: this.U.uEnc, uRes: this.U.uRes, uFuera: this.U.uFuera },
      vertexShader: 'precision highp float;' + VERT_PANT,
      fragmentShader: FRAG_VIDRIO,
    });
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.pant = this._malla(q, this.mCopia);
    this.escP.add(this.pant);
  }
  _volumen({ nx, nz, n, v }) {
    const t = new THREE.Data3DTexture(Uint16Array.from(v, THREE.DataUtils.toHalfFloat), nx, nz, n);
    t.format = THREE.RGBAFormat;
    t.type = THREE.HalfFloatType;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  }
  // sombra del sol: el piso entero visto desde él. Se hace grande la primera vez que hace falta
  _mapaSol(n) {
    if (this.rtSol?.width === n) return;
    this.rtSol?.dispose();
    const z = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
    z.compareFunction = THREE.LessEqualCompare;
    z.minFilter = z.magFilter = THREE.LinearFilter;
    this.rtSol = new THREE.WebGLRenderTarget(n, n, { depthTexture: z, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); // prettier-ignore
    this.r.setRenderTarget(this.rtSol);
    this.r.clear(true, true, false);
    this.r.setRenderTarget(null);
    this.U.uSolS.value = z;
  }
  // el shader recibe siempre el mismo número de ventanas; si sobran, van con tamaño cero
  _uVentanas(l) {
    const n = Math.max(1, LOFT.ventanas.length),
      v4 = (a, w) => new THREE.Vector4(...a, w),
      t = Array.from(
        { length: n },
        (_, i) => l[i] || { p: [0, 0, 0], u: [0, 0, 0], v: [0, 0, 0], n: [0, 0, 1], w: 0, h: 0, hojas: 1, filas: 1 },
      );
    const cara = ([x, , z]) => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 0 : 1) : z > 0 ? 4 : 5);
    return {
      uVenP: { value: t.map(v => v4(v.p, v.hojas)) },
      uVenU: {
        value: t.map(v =>
          v4(
            v.u.map(k => k * v.w),
            v.filas,
          ),
        ),
      },
      uVenV: {
        value: t.map(v =>
          v4(
            v.v.map(k => k * v.h),
            cara(v.n),
          ),
        ),
      },
    };
  }
  _malla(g, m) {
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.matrixWorldAutoUpdate = false;
    return o;
  }
  _geo(d) {
    const g = new THREE.BufferGeometry();
    for (const [k, t] of [
      ['position', 3],
      ['normal', 3],
      ['aLocal', 3],
      ['aColor', 3],
      ['aMat', 4],
    ])
      g.setAttribute(k, new THREE.BufferAttribute(d[k], t));
    return g;
  }

  _fijo() {
    this.fijo = {};
    for (const [k, d] of Object.entries(geometriaFija())) {
      if (!d.datos.position.length) continue;
      const m = this._malla(this._geo(d.datos), this.mFijo);
      this.fijo[k] = { ...d, m };
      this.escF.add(m);
    }
  }
  // exposición para que una pared blanca salga clara en planta y maqueta
  _expoBase() {
    const L = this.luzLoft,
      e = L.sup
        .map((s, i) => (s.tipo === 'pared' || s.tipo === 'techo' ? lum(L.de(i)) : 0))
        .filter(Boolean)
        .sort((a, b) => a - b);
    const m = e[(e.length * 0.6) | 0];
    return 0.74 / m;
  }

  // ---------- fotos ----------
  // La foto se sube a la gráfica como píxeles sueltos, ya del revés y con lados múltiplos de 4. Safari en iPhone
  // deja en negro algunas imágenes cuando se le pasan tal cual
  async cargarFoto(id, imagen, cam) {
    const W = imagen.width & ~3,
      H = imagen.height & ~3,
      c = document.createElement('canvas'),
      x = c.getContext('2d', { willReadFrequently: true });
    c.width = W;
    c.height = H;
    let d;
    for (let i = 0; i < 6; i++) {
      x.setTransform(1, 0, 0, -1, 0, H);
      x.drawImage(imagen, 0, 0, W, H);
      d = x.getImageData(0, 0, W, H).data;
      let luz = 0;
      for (let k = 0; k < d.length; k += 40004) luz += d[k] + d[k + 1] + d[k + 2];
      if (luz) break;
      await new Promise(r => setTimeout(r, 150)); // aún sin descifrar
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    c.width = 200;
    c.height = Math.round((H * 200) / W);
    x.drawImage(imagen, 0, 0, c.width, c.height);
    const peq = x.getImageData(0, 0, c.width, c.height),
      t = new THREE.DataTexture(new Uint8Array(d.buffer), W, H);
    t.colorSpace = THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.flipY = false;
    // con niveles reducidos se ve más limpia; si la gráfica no los hace bien, sin ellos
    for (const niveles of [true, false]) {
      t.generateMipmaps = niveles;
      t.minFilter = niveles ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.needsUpdate = true;
      this.r.initTexture(t);
      if (this._fotoBien(t, d)) break;
      t.dispose();
    }
    t.source.data = { width: W, height: H, data: null }; // ya está en la gráfica: aquí sobra
    this.fotos[id] = { t, W, H, peq };
    this.camaraFoto(id, cam);
  }
  // compara lo que ha llegado a la gráfica con la imagen de partida
  _fotoBien(t, d) {
    const r = this.r,
      n = 16,
      rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false }),
      px = new Uint8Array(n * n * 4),
      media = (l, paso) => {
        let s = 0,
          k = 0;
        for (let i = 0; i < l.length; i += paso) {
          s += l[i] + l[i + 1] + l[i + 2];
          k++;
        }
        return s / k / 3;
      };
    this._copia({ texture: t }, rt, 1);
    r.readRenderTargetPixels(rt, 0, 0, n, n, px);
    r.setRenderTarget(null);
    rt.dispose();
    return Math.abs(media(px, 4) - media(d, 5012)) < 30;
  }
  camaraFoto(id, cam) {
    const f = this.fotos[id],
      V = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(cam.pitch, cam.yaw, cam.roll, 'YXZ'));
    V.setPosition(cam.x, cam.y, cam.z);
    V.invert();
    const a = f.W / f.H,
      n = 0.05,
      z = 40,
      P = new THREE.Matrix4().set(
        2 * cam.f,
        0,
        0,
        0,
        0,
        2 * cam.f * a,
        0,
        0,
        0,
        0,
        -(z + n) / (z - n),
        (-2 * z * n) / (z - n),
        0,
        0,
        -1,
        0,
      );
    f.VP = P.multiply(V);
    f.cam = cam;
    Object.assign(f, this._expoFoto(f));
    if (this.fotoId === id) this.tocar();
  }
  // Compara las paredes blancas de la foto con la luz calculada: de ahí salen brillo y tono de los muebles.
  // El móvil comprime la diferencia entre la ventana y el fondo; «pend» es cuánto cambia el brillo por metro en x y en z
  _expoFoto(f) {
    const L = this.luzLoft,
      r = [[], [], []],
      sitio = [],
      v = new THREE.Vector4(),
      lin = c => {
        c /= 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
    const o = [f.cam.x, f.cam.y, f.cam.z],
      tapa = p =>
        LOFT.fijos.some(b => {
          const t = corta(o, [p[0] - o[0], p[1] - o[1], p[2] - o[2]], b);
          return t !== null && t < 0.985;
        });
    L.sup.forEach((s, i) => {
      if (s.tipo !== 'pared' && s.tipo !== 'techo') return;
      const d = [f.cam.x - s.p[0], f.cam.y - s.p[1], f.cam.z - s.p[2]];
      if (d[0] * s.n[0] + d[1] * s.n[1] + d[2] * s.n[2] < 0.1) return;
      v.set(...s.p, 1).applyMatrix4(f.VP);
      if (v.w < 0.1) return;
      const u = (v.x / v.w) * 0.5 + 0.5,
        w = 0.5 - (v.y / v.w) * 0.5;
      if (u < 0.02 || u > 0.98 || w < 0.02 || w > 0.98 || tapa(s.p)) return;
      const j = ((w * f.peq.height) | 0) * f.peq.width + ((u * f.peq.width) | 0),
        px = f.peq.data;
      for (let k = 0; k < 3; k++) r[k].push(lin(px[j * 4 + k]) / L.neutra.B[i * 3 + k]);
      sitio.push([s.p[0], s.p[2], Math.log((r[0].at(-1) + r[1].at(-1) + r[2].at(-1)) / 3 + 1e-3)]);
    });
    if (sitio.length < 6) return { expo: [this.expoBase, this.expoBase, this.expoBase], pend: [0, 0, 0, 0] };
    const media = (l, q) => [...l].sort((a, b) => a - b)[(l.length * q) | 0],
      cx = media(
        sitio.map(q => q[0]),
        0.5,
      ),
      cz = media(
        sitio.map(q => q[1]),
        0.5,
      );
    // recta por mínimos cuadrados, quitando peso a lo que no encaja (un mueble de cocina, un reflejo)
    let b = [media(sitio.map(q => q[2]), 0.55), 0, 0]; // prettier-ignore
    for (let it = 0; it < 12; it++) {
      const M = [0, 0, 0, 0, 0, 0],
        y = [0, 0, 0];
      for (const [x, z, l] of sitio) {
        const f = [1, x - cx, z - cz],
          e = l - b[0] - b[1] * f[1] - b[2] * f[2],
          p = 1 / (1 + (e / 0.2) ** 2);
        M[0] += p;
        M[1] += p * f[1];
        M[2] += p * f[2];
        M[3] += p * f[1] * f[1] + 0.4;
        M[4] += p * f[1] * f[2];
        M[5] += p * f[2] * f[2] + 0.4;
        for (let k = 0; k < 3; k++) y[k] += p * l * f[k];
      }
      const s = new THREE.Matrix3().set(M[0], M[1], M[2], M[1], M[3], M[4], M[2], M[4], M[5]).invert();
      b = new THREE.Vector3(...y).applyMatrix3(s).toArray();
    }
    const g = sitio.map(([x, z]) => Math.exp(b[1] * (x - cx) + b[2] * (z - cz)));
    return {
      expo: r.map(l =>
        media(
          l.map((v, i) => v / g[i]),
          0.55,
        ),
      ),
      pend: [b[1], b[2], cx, cz],
    };
  }

  // ---------- muebles ----------
  poner(id, datos, separa) {
    let i = this.items.get(id);
    if (i) {
      i.geometry.dispose();
      i.geometry = this._geo(datos);
    } else {
      i = this._malla(this._geo(datos), separa ? this.mSepara : this.mMueble);
      this.items.set(id, i);
      this.escM.add(i);
    }
    this.tocar(true);
  }
  mover(id, x, y, z, giro) {
    const i = this.items.get(id);
    if (!i) return;
    i.matrixWorld.makeRotationY((-giro * Math.PI) / 180).setPosition(x, y, z);
    this.tocar(true);
  }
  quitar(id) {
    const i = this.items.get(id);
    if (!i) return;
    i.geometry.dispose();
    this.escM.remove(i);
    this.items.delete(id);
    this.tocar(true);
  }
  vaciar() {
    for (const id of [...this.items.keys()]) this.quitar(id);
  }

  // marcas en el suelo: [{p:[[x,z],…] polígono, color:[r,g,b], alfa}]
  marcas(l) {
    for (const o of [...this.escC.children]) {
      o.geometry.dispose();
      o.material.dispose();
      this.escC.remove(o);
    }
    for (const q of l) {
      const v = [],
        n = q.p.length,
        y = q.y ?? 0.018;
      for (let i = 1; i < n - 1; i++) for (const a of [q.p[0], q.p[i], q.p[i + 1]]) v.push(a[0], y, a[1]);
      const k = v.length / 3,
        g = this._geo({
          position: new Float32Array(v),
          normal: new Float32Array(k * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
          aLocal: new Float32Array(v),
          aColor: new Float32Array(k * 3).map((_, i) => q.color[i % 3]),
          aMat: new Float32Array(k * 4).map((_, i) => (i % 4 === 0 ? (q.plano ? 14 : 0) : 0)),
        });
      const m = this.mCinta({ uAlfa: { value: q.alfa ?? 1 }, uPlano: { value: new THREE.Color(...q.color) } });
      this.escC.add(this._malla(g, m));
    }
    this.tocar();
  }

  tocar(sombra) {
    this.n = 0;
    if (sombra) this.sucioSombra = true;
  }

  // ---------- qué luz hay ----------
  // null: la de día, sin hora. Si no, lo que devuelve «situacion» en luces.js, en lux
  ponLuz(e) {
    const L = this.luzLoft,
      U = this.U,
      m0 = (this.m0 ||= L.media(L.neutra)),
      maqueta = LOFT.convexo ? 0 : 0.5;
    this.focos = [];
    this.solar = null;
    if (!e) {
      L.usa(L.neutra);
      U.uVol.value = this.vol0;
      U.uNF.value = U.uSol.value.w = U.uTope.value = U.uSim.value = U.uFuera.value.w = 0;
      U.uBrillo.value = 0.5;
      this.maq = [this.relleno, 0.62, maqueta];
      this.lux = null;
    } else {
      const r = { ven: e.ven, B: e.r.B.slice(), E: e.r.E.slice() },
        lux = Math.max(0.02, L.media(r)),
        // el ojo se adapta, pero no del todo: con poca luz se ve más oscuro
        b = 1.1 / (1 + (18 / lux) ** 0.7),
        // y se hace al color: una bombilla cálida se ve cálida, no naranja. A un color vivo no llega a hacerse
        t = L.tono(r),
        g = L.tono(L.neutra).map((v, i) => (v / Math.max(0.3, Math.min(1.7, t[i]))) ** 0.6),
        k = g.map(v => ((1.35 * b * m0) / lux / lum(g.map((v, i) => v * t[i]))) * v);
      this.lux = lux;
      for (const l of [r.B, r.E]) for (let i = 0; i < l.length; i++) l[i] *= k[i % 3];
      r.ven = r.ven.map(c => c.map((v, i) => v * k[i]));
      L.usa(r);
      this.vol1?.dispose();
      this.vol1 = this._volumen(L.volumen(enSala, NIVELES));
      U.uVol.value = this.vol1;
      U.uTope.value = 0.3 / m0;
      U.uSim.value = 1;
      U.uBrillo.value = 1.9 - 1.3 * Math.min(1, b);
      this.maq = [this.relleno * b * 0.45, 0.2, maqueta ? 0.4 : 0.12];
      // la calle, vista desde dentro con los ojos hechos a esta luz
      const f = Math.min(1, (e.calle * b * 1.2) / lux) / (1 + (60 / e.calle) ** 0.7);
      U.uFuera.value.set(...e.tinte.map((v, i) => (v * f * g[i]) / lum(g)), 1);
      if (e.sol && e.ven.some((_, i) => !e.tapa([-L.ven[i].n[0], -L.ven[i].n[2]]))) {
        this._mapaSol(this.movil ? 1536 : 2048);
        this.solar = e.dir;
        U.uSol.value.set(...e.dir, 1);
        U.uSolC.value.set(...e.sol.map((v, i) => v * k[i]));
      } else U.uSol.value.w = 0;
      this.kLuz = k;
      this.ponFocos(e.focos);
    }
    U.uCara.value = L.caras.map(c => new THREE.Vector3(...c));
    U.uCielo.value.set(...L.fuera);
    this.lote0 = null;
    this.s0 = false;
    this.tocar(true);
  }

  // las lámparas encendidas. Mientras se arrastra una basta con esto: su luz directa va con ella y los rebotes, al soltarla
  ponFocos(l) {
    if (!this.lux) return;
    const U = this.U;
    // primero las más potentes, que son las que se quedan con mapa de sombras
    this.focos = [...l].sort((a, b) => b.lm - a.lm).slice(0, this.FOCOS);
    this.focos.forEach((f, i) => {
      const I = f.lm * INTENSIDAD[f.tipo](f);
      U.uFN.value.set([...f.n, f.tipo === 'todo' ? -2 : f.tipo === 'cara' ? -1 : f.cos], i * 4);
      U.uFC.value.set([...f.rgb.map((v, j) => v * I * this.kLuz[j]), i < this.SOMBRAS ? i : -1], i * 4);
    });
    U.uNF.value = this.focos.length;
    this.s0 = false;
    this.tocar(true);
  }

  // ---------- pasadas ----------
  _luces(l) {
    this.U.uLP.value.set(l.P);
    this.U.uLN.value.set(l.N);
    this.U.uLC.value.set(l.C);
  }
  // las lámparas tienen tamaño: en cada pasada su luz sale de un punto distinto, y así la sombra tiene penumbra
  _focos(l, k) {
    const R = azarDe(k * 331 + 7),
      U = this.U;
    this.focos.forEach((f, i) => {
      const q = f.p.map(v => v + (k ? (R() - 0.5) * 1.6 * f.r : 0));
      U.uFP.value.set([...q, f.r ** 2 + 0.0004], i * 4);
      if (i >= this.SOMBRAS) return;
      l.P.push(...q, 0);
      l.N.push(...f.n, 0);
    });
  }
  _sombras(l, esc = this.escM) {
    const r = this.r,
      u = this.mSombra.uniforms,
      n = this.TAM,
      rt = this.rtS;
    esc.overrideMaterial = this.mSombra;
    r.setRenderTarget(rt);
    rt.viewport.set(0, 0, n * this.LADO, n * this.LADO);
    r.setRenderTarget(rt);
    r.clear(true, true, false);
    for (let i = 0; i < l.P.length / 4; i++) {
      u.uP.value.fromArray(l.P, i * 4);
      u.uN.value.fromArray(l.N, i * 4);
      rt.viewport.set((i % this.LADO) * n, ((i / this.LADO) | 0) * n, n, n);
      r.setRenderTarget(rt);
      r.render(esc, this.cam);
    }
    esc.overrideMaterial = null;
  }
  // el piso y los muebles vistos desde el sol; k mueve el sol un poco, que también tiene tamaño
  _sombraSol(k) {
    if (!this.solar) return;
    const r = this.r,
      R = azarDe(k * 77 + 3),
      d = new THREE.Vector3(...this.solar),
      x = new THREE.Vector3(0, 1, 0).cross(d).normalize(),
      y = new THREE.Vector3().crossVectors(d, x);
    if (k) d.addScaledVector(x, (R() - 0.5) * 0.011).addScaledVector(y, (R() - 0.5) * 0.011).normalize(); // prettier-ignore
    const eje = [x, y, d].map(e => {
      let a = 1e9,
        b = -1e9;
      for (const X of [-0.2, LOFT.W + 0.2])
        for (const Y of [-0.1, LOFT.H + 0.1])
          for (const Z of [-0.2, LOFT.D + 0.2]) {
            const v = e.x * X + e.y * Y + e.z * Z;
            a = Math.min(a, v);
            b = Math.max(b, v);
          }
      return [e, 2 / (b - a), (a + b) / (b - a)];
    });
    eje[2] = [eje[2][0], -eje[2][1], -eje[2][2]]; // más cerca del sol, menos profundidad
    this.U.uSolM.value.set(...eje.flatMap(([e, m, c]) => [e.x * m, e.y * m, e.z * m, -c]), 0, 0, 0, 1);
    for (const o of Object.values(this.fijo)) o.m.visible = true;
    r.setRenderTarget(this.rtSol);
    r.clear(true, true, false);
    for (const esc of [this.escF, this.escM]) {
      esc.overrideMaterial = this.mSombraSol;
      r.render(esc, this.cam);
      esc.overrideMaterial = null;
    }
  }
  _pies(esc = this.escM) {
    const r = this.r,
      [a, b, c] = this.rtP,
      w = a.width,
      h = a.height;
    esc.overrideMaterial = this.mPie;
    r.setRenderTarget(a);
    r.setClearColor(0, 0);
    r.clear();
    r.render(esc, this.cam);
    esc.overrideMaterial = null;
    const m = this.pant.material;
    this.pant.material = this.mBorron;
    const u = this.mBorron.uniforms;
    u.t.value = a.texture;
    u.d.value.set(1 / w, 0);
    r.setRenderTarget(b);
    r.render(this.escP, this.cam);
    u.t.value = b.texture;
    u.d.value.set(0, 1 / h);
    r.setRenderTarget(c);
    r.render(this.escP, this.cam);
    this.pant.material = m;
  }
  // vista: { modo, VP, ojo, orto, enc: [escala x, y, desplazamiento x, y] y caja visible de la foto, foto }
  _dibujar(rt, v, w, h, jit, paso = 0) {
    const r = this.r,
      U = this.U;
    U.uPaso.value = paso;
    r.setRenderTarget(rt);
    if (rt) rt.viewport.set(0, 0, w, h);
    else r.setViewport(0, 0, w, h);
    if (rt) r.setRenderTarget(rt);
    U.uVP.value.copy(v.VP);
    U.uJit.value.set((jit[0] * 2) / w, (jit[1] * 2) / h);
    U.uOjo.value.set(...v.ojo);
    U.uOrto.value.set(0, 1, 0, v.orto ? 1 : 0);
    U.uRes.value.set(w, h);
    r.setClearColor(new THREE.Color(...v.fondo), 1);
    r.clear();
    const f = v.modo === 'foto' ? this.fotos[v.foto] : null;
    U.uMaq.value.set(...(f ? [0, 0, 0] : this.maq), 0);
    if (f) {
      const q = [
        (v.caja[0] * w) / v.sw,
        ((v.sh - v.caja[1] - v.caja[3]) * h) / v.sh,
        (v.caja[2] * w) / v.sw,
        (v.caja[3] * h) / v.sh,
      ].map(Math.round);
      if (rt) {
        rt.scissor.set(...q);
        rt.scissorTest = true;
        r.setRenderTarget(rt);
      } else {
        r.setScissor(...q);
        r.setScissorTest(true);
      }
      U.uFoto.value = f.t;
      U.uEnc.value.set(...v.enc);
      U.uExpo.value.set(...f.expo);
      U.uPend.value.set(...f.pend);
      this.pant.material = this.mFondo;
      r.render(this.escP, this.cam);
      this.pant.material = this.mCopia;
      for (const o of Object.values(this.fijo)) {
        o.m.visible = o.foto;
        o.m.material = this.mFoto;
      }
    } else {
      const e = this.expoBase;
      U.uExpo.value.set(e, e, e * 0.985);
      U.uPend.value.set(0, 0, 0, 0);
      // en la maqueta se quitan los muros que quedan entre la cámara y la sala
      for (const o of Object.values(this.fijo)) {
        o.m.material = this.mFijo;
        o.m.visible = v.orto
          ? o.planta
          : o.maqueta && (!o.normal || o.normal.reduce((t, n, i) => t + n * (v.ojo[i] - o.punto[i]), 0) > 0);
      }
    }
    this.mSepara.uniforms.uVelo.value = f || v.orto ? 0 : 1;
    r.render(this.escF, this.cam);
    r.render(this.escM, this.cam);
    if (!v.limpia) r.render(this.escC, this.cam);
    if (f) {
      if (rt) {
        rt.scissorTest = false;
        r.setRenderTarget(rt);
      } else r.setScissorTest(false);
    }
  }
  _objetivos(w, h) {
    if (this.rtA && this.rtA.width === w && this.rtA.height === h) return;
    this.rtA?.dispose();
    this.rtB?.dispose();
    const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rtA = new THREE.WebGLRenderTarget(w, h, o);
    this.rtB = new THREE.WebGLRenderTarget(w, h, { ...o, type: THREE.HalfFloatType, depthBuffer: false });
  }
  _preparar(k) {
    const l = k ? this.luzLoft.lote(k) : (this.lote0 ||= this.luzLoft.lote(0)),
      t = { P: [...l.P], N: [...l.N] };
    this._luces(l);
    this._focos(t, k);
    this.U.uLP.value.set(t.P);
    this.U.uLN.value.set(t.N);
    this._sombras(t);
    this._sombraSol(k);
  }
  // ---------- aire ----------
  // campo y minutos por celda, de aire.js; null para quitarlo
  ponAire(campo, min) {
    if (!campo) this.aire = null;
    else (this.aire = this.estelas ||= new Estelas(this.movil ? 380 : 620, this.U)).pon(campo, min);
    this.tocar();
  }
  // las estelas van encima de la imagen ya acabada. Para que pasen por detrás de los muebles hace falta la profundidad,
  // que se dibuja aparte y sin color
  _aire(v, w, h, dt) {
    const r = this.r,
      U = this.U;
    if (!this.puesta && this.n > 1) this._copia(this.rtB, null, 1, w, h);
    else if (!this.puesta) this._dibujar(null, v, w, h, [0, 0]);
    this.mFondoZ ||= new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      colorWrite: false,
      // un poco más lejos, para que el tinte del suelo no parpadee contra el propio suelo
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 4,
      uniforms: { uVP: U.uVP },
      vertexShader:
        'precision highp float; in vec3 position; in vec4 aMat; flat out float k; uniform mat4 modelMatrix; uniform mat4 uVP; void main(){ k=aMat.x; gl_Position=uVP*modelMatrix*vec4(position,1.); }',
      // las cortinas finas y los cristales dejan ver lo que hay detrás
      fragmentShader:
        'precision highp float; flat in float k; out vec4 o; void main(){ if(k>15.5&&k<17.5) discard; o=vec4(1.); }',
    });
    U.uVP.value.copy(v.VP);
    U.uRes.value.set(w, h);
    r.setRenderTarget(null);
    r.setViewport(0, 0, w, h);
    r.clear(false, true, false);
    const foto = v.modo === 'foto';
    if (foto) {
      r.setScissor(...[v.caja[0] * w / v.sw, (v.sh - v.caja[1] - v.caja[3]) * h / v.sh, v.caja[2] * w / v.sw, v.caja[3] * h / v.sh].map(Math.round)); // prettier-ignore
      r.setScissorTest(true);
    }
    for (const esc of [this.escF, this.escM]) {
      esc.overrideMaterial = this.mFondoZ;
      r.render(esc, this.cam);
      esc.overrideMaterial = null;
    }
    this.aire.mat.uniforms.uGrueso.value = Math.max(1, w / (this.lienzo.clientWidth || w)) * 1.55;
    // a quien pide menos movimiento se le enseñan las estelas quietas
    this.calma ??= matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (!this.calma) this.aire.paso(dt);
    else if (this.aire.nuevo) for (let i = 0; i < 90; i++) this.aire.paso(0.04);
    this.aire.nuevo = false;
    r.render(this.aire.esc, this.cam);
    if (foto) r.setScissorTest(false);
  }
  // un fotograma; devuelve false cuando la imagen ya está acabada
  fotograma(v, w, h, vivo, dt = 0) {
    this.puesta = false; // si en este fotograma ya se ha dibujado la imagen en pantalla
    const sigue = this._imagen(v, w, h, vivo);
    if (!this.aire) return sigue;
    this._aire(v, w, h, dt);
    return sigue || !this.calma;
  }
  _imagen(v, w, h, vivo) {
    if (this.n === 0) {
      if (this.sucioSombra) {
        this._pies();
        this.sucioSombra = false;
        this.s0 = false;
      }
      if (!this.s0) {
        this._preparar(0);
        this.s0 = true;
      } else this._luces(this.lote0);
      this._dibujar(null, v, w, h, [0, 0]);
      this.puesta = true;
      this.n = 1;
      return true;
    }
    if (vivo || !this.flotante) return false;
    if (this.n > this.lotes) return false;
    this._objetivos(w, h);
    this.s0 = false;
    this._preparar(this.n);
    const j = HALTON[(this.n - 1) % 16];
    this._dibujar(this.rtA, v, w, h, [j[0] - 0.5, j[1] - 0.5], this.n);
    this._copia(this.rtA, this.rtB, 1 / this.n);
    if (this.n >= 3 || this.aire) {
      this._copia(this.rtB, null, 1, w, h);
      this.puesta = true;
    }
    this.n++;
    return this.n <= this.lotes;
  }
  _copia(de, a, alfa, w, h) {
    const r = this.r,
      u = this.mCopia.uniforms;
    u.t.value = de.texture;
    u.a.value = alfa;
    u.m.value = 1;
    r.setRenderTarget(a);
    if (!a) r.setViewport(0, 0, w, h);
    r.render(this.escP, this.cam);
  }

  // imagen fija a un canvas 2D. muebles: lista opcional [{tipo,p,x,z,giro,y,sem}] para ver otra distribución
  fija(v, w, h, lotes = 8, muebles = null) {
    const guard = this.escM,
      r = this.r;
    let esc = guard,
      tmp = [];
    if (muebles) {
      esc = new THREE.Scene();
      esc.matrixAutoUpdate = false;
      esc.matrixWorldAutoUpdate = false;
      for (const m of muebles) {
        const o = this._malla(
          this._geo(geometria(m.tipo, m.p, m.sem)),
          TIPOS[m.tipo].separa ? this.mSepara : this.mMueble,
        );
        o.matrixWorld.makeRotationY((-m.giro * Math.PI) / 180).setPosition(m.x, m.p.y || 0, m.z);
        esc.add(o);
        tmp.push(o);
      }
      this.escM = esc;
    }
    const A = new THREE.WebGLRenderTarget(w, h),
      B = new THREE.WebGLRenderTarget(w, h, {
        type: this.flotante ? THREE.HalfFloatType : THREE.UnsignedByteType,
        depthBuffer: false,
      }),
      C = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    this._pies();
    const n = this.flotante ? lotes : 1;
    for (let k = 1; k <= n; k++) {
      this._preparar(n === 1 ? 0 : k + 40);
      const j = HALTON[(k - 1) % 16];
      this._dibujar(A, { ...v, limpia: true }, w, h, [j[0] - 0.5, j[1] - 0.5], k);
      this._copia(A, B, 1 / k);
    }
    this._copia(B, C, 1);
    const px = new Uint8Array(w * h * 4);
    r.readRenderTargetPixels(C, 0, 0, w, h, px);
    r.setRenderTarget(null);
    A.dispose();
    B.dispose();
    C.dispose();
    for (const o of tmp) o.geometry.dispose();
    this.escM = guard;
    this.tocar(true);
    return aLienzo(px, w, h);
  }

  // miniatura de un mueble suelto, con luz de estudio y fondo transparente
  miniatura(tipo, p, w, h, sem = 3, abierto) {
    if (!this.estudio) {
      const cj = [5, 3.2, 5],
        S = [],
        bl = [0.8, 0.8, 0.79];
      const add = (o, u, v, n) => {
        for (let i = 0; i < 5; i++)
          for (let j = 0; j < 5; j++)
            S.push({
              p: [0, 1, 2].map(k => o[k] + (u[k] * (i + 0.5)) / 5 + (v[k] * (j + 0.5)) / 5),
              n,
              u: u.map(a => a / 5),
              v: v.map(a => a / 5),
              du: 1,
              dv: 1,
              a: (Math.hypot(...u) * Math.hypot(...v)) / 25,
              c: bl,
              tipo: 'pared',
            });
      };
      const X = [5, 0, 0],
        Y = [0, 3.2, 0],
        Z = [0, 0, 5];
      add([0, 0, 0], X, Z, [0, 1, 0]);
      add([0, 3.2, 0], X, Z, [0, -1, 0]);
      add([0, 0, 0], Z, Y, [1, 0, 0]);
      add([5, 0, 0], Z, Y, [-1, 0, 0]);
      add([0, 0, 5], X, Y, [0, 0, -1]);
      const L = new Luz(
        S,
        [{ p: [0.05, 1.3, 1.6], u: [0, 0, 1], v: [0, 1, 0], n: [0.93, -0.2, 0.3], w: 2.3, h: 1.9 }],
        cj,
        this.LUCES,
      );
      L.lote = function (k) {
        const l = Luz.prototype.lote.call(this, k),
          R = azarDe(k + 5),
          nv = Math.round(this.n * 0.375);
        for (let i = 0; i < nv; i++) {
          l.P[i * 4] = 0.4;
          l.P[i * 4 + 1] = 1.7 + R() * 1.4;
          l.P[i * 4 + 2] = 3.1 + R() * 1.8;
          l.P[i * 4 + 3] = 0.9;
          const n = [0.74, -0.36, -0.57];
          l.N[i * 4] = n[0];
          l.N[i * 4 + 1] = n[1];
          l.N[i * 4 + 2] = n[2];
        }
        return l;
      };
      const g = new THREE.BufferGeometry(),
        v = [0, 0, 0, 0, 0, 5, 5, 0, 5, 0, 0, 0, 5, 0, 5, 5, 0, 0],
        n = 6;
      this.sueloMin = this._malla(
        this._geo({
          position: new Float32Array(v),
          normal: new Float32Array(18),
          aLocal: new Float32Array(v),
          aColor: new Float32Array(18),
          aMat: new Float32Array(24),
        }),
        this.mSuelta,
      );
      this.estudio = L;
    }
    const L = this.estudio,
      U = this.U,
      r = this.r,
      esc = new THREE.Scene();
    esc.matrixAutoUpdate = false;
    esc.matrixWorldAutoUpdate = false;
    const m = this._malla(this._geo(geometria(tipo, p, sem, abierto)), this.mMueble);
    m.matrixWorld.makeTranslation(2.5, 0, 2.5);
    esc.add(m);
    const alt = p.h + (tipo === 'escritorio' || tipo === 'tv' ? 0.4 : 0),
      R = Math.hypot(p.w, alt, p.d) / 2,
      c = new THREE.PerspectiveCamera(22, w / h, 0.1, 40),
      D = (Math.max(R, 0.42) / Math.sin((11 * Math.PI) / 180)) * 1.02,
      el = p.h < 0.05 ? 0.75 : 0.3,
      az = 0.62;
    c.position.set(
      2.5 + Math.sin(az) * Math.cos(el) * D,
      alt / 2 + Math.sin(el) * D,
      2.5 + Math.cos(az) * Math.cos(el) * D,
    );
    c.lookAt(2.5, alt / 2, 2.5);
    c.updateMatrixWorld();
    const sv = { caja: U.uCaja.value.clone(), cara: U.uCara.value, nf: U.uNF.value, sol: U.uSol.value.w, brillo: U.uBrillo.value }; // prettier-ignore
    U.uNF.value = U.uSol.value.w = 0;
    U.uBrillo.value = 0.55;
    U.uCaja.value.set(5, 3.2, 5);
    U.uCara.value = L.caras.map(q => new THREE.Vector3(...q));
    U.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    U.uOjo.value.copy(c.position);
    U.uOrto.value.set(0, 1, 0, 0);
    U.uExpo.value.setScalar(3.3);
    U.uDirecta.value = 1;
    U.uMaq.value.set(0, 0, 0, 0);
    this._pies(esc);
    const A = new THREE.WebGLRenderTarget(w, h),
      px = new Uint8Array(w * h * 4),
      ac = new Float32Array(w * h * 4),
      n = 16;
    for (let k = 1; k <= n; k++) {
      const l = L.lote(k);
      this._luces(l);
      this._sombras(l, esc);
      r.setRenderTarget(A);
      r.setClearColor(0, 0);
      r.clear();
      const j = HALTON[k % 16];
      U.uPaso.value = k;
      U.uJit.value.set(((j[0] - 0.5) * 2) / w, ((j[1] - 0.5) * 2) / h);
      esc.remove(m);
      esc.add(this.sueloMin);
      r.render(esc, this.cam);
      esc.remove(this.sueloMin);
      esc.add(m);
      r.render(esc, this.cam);
      r.readRenderTargetPixels(A, 0, 0, w, h, px);
      for (let i = 0; i < px.length; i += 4) {
        const a = px[i + 3] / 255;
        ac[i] += px[i] * a;
        ac[i + 1] += px[i + 1] * a;
        ac[i + 2] += px[i + 2] * a;
        ac[i + 3] += a;
      }
    }
    for (let i = 0; i < px.length; i += 4) {
      const a = ac[i + 3];
      if (a) for (let k = 0; k < 3; k++) px[i + k] = ac[i + k] / a;
      px[i + 3] = (a / n) * 255;
    }
    m.geometry.dispose();
    A.dispose();
    U.uCaja.value.copy(sv.caja);
    U.uCara.value = sv.cara;
    U.uDirecta.value = 0;
    U.uNF.value = sv.nf;
    U.uSol.value.w = sv.sol;
    U.uBrillo.value = sv.brillo;
    r.setRenderTarget(null);
    this.tocar(true);
    return aLienzo(px, w, h);
  }
}
function aLienzo(px, w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d'),
    d = x.createImageData(w, h);
  for (let y = 0; y < h; y++) d.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  x.putImageData(d, 0, 0);
  return c;
}

// ---------- vistas ----------
export function vistaFoto(motor, id, sw, sh, z, fondo) {
  // z: {k, x, y} zoom y desplazamiento en px CSS
  const f = motor.fotos[id],
    e = Math.min(sw / f.W, sh / f.H) * z.k,
    pw = f.W * e,
    ph = f.H * e,
    sx = pw / sw,
    sy = ph / sh,
    tx = (2 * z.x) / sw,
    ty = (-2 * z.y) / sh;
  const Z = new THREE.Matrix4().set(sx, 0, 0, tx, 0, sy, 0, ty, 0, 0, 1, 0, 0, 0, 0, 1);
  return {
    modo: 'foto',
    foto: id,
    VP: Z.multiply(f.VP),
    ojo: [f.cam.x, f.cam.y, f.cam.z],
    enc: [sx, sy, tx, ty],
    fondo,
    sw,
    sh,
    caja: [sw / 2 + z.x - pw / 2, sh / 2 + z.y - ph / 2, pw, ph],
  };
}
// el plano se gira cuando el piso es alargado en un sentido y la pantalla en el otro
export function vistaPlanta(sw, sh, z, fondo, sup = 0, margen = 0.5) {
  // sup: píxeles de arriba que tapan las pestañas
  const W = LOFT.W,
    D = LOFT.D,
    v = sh > sw * 1.05 === W >= D,
    e = Math.min(sw / ((v ? D : W) + 2 * margen), (sh - sup) / ((v ? W : D) + (sup ? 1 : 2) * margen)) * z.k,
    sx = (2 * e) / sw,
    sy = (2 * e) / sh,
    a = 5,
    b = -1,
    tx = (2 * z.x) / sw,
    ty = -(2 * z.y + sup) / sh,
    VP = new THREE.Matrix4();
  if (v)
    VP.set(
      0,
      0,
      sx,
      (-sx * D) / 2 + tx,
      sy,
      0,
      0,
      (-sy * W) / 2 + ty,
      0,
      -2 / (a - b),
      0,
      (a + b) / (a - b),
      0,
      0,
      0,
      1,
    );
  else
    VP.set(
      sx,
      0,
      0,
      (-sx * W) / 2 + tx,
      0,
      0,
      -sy,
      (sy * D) / 2 + ty,
      0,
      -2 / (a - b),
      0,
      (a + b) / (a - b),
      0,
      0,
      0,
      1,
    );
  return { modo: 'planta', orto: true, esc: e, vertical: v, VP, ojo: [W / 2, 50, D / 2], fondo };
}
// desde dónde se ve la maqueta al abrir: el lado largo del piso, a lo largo de la pantalla
export function anguloInicial(sw, sh) {
  const alta = sh > sw * 1.05,
    el = alta ? 0.98 : 0.84;
  return { el, az: alta === LOFT.W >= LOFT.D ? -1.36 : -0.46, ...LOFT.vista?.[alta ? 'vertical' : 'horizontal'] };
}
function camaraMaqueta(a, o, d) {
  const c = new THREE.PerspectiveCamera(26, a, 0.3, 120);
  c.position.set(
    o.x + Math.sin(o.az) * Math.cos(o.el) * d,
    0.7 + Math.sin(o.el) * d,
    o.z + Math.cos(o.az) * Math.cos(o.el) * d,
  );
  c.lookAt(o.x, 0.7, o.z);
  c.updateMatrixWorld();
  return c;
}
// distancia a la que el piso entero cabe justo en pantalla con ese ángulo
export function encuadre(sw, sh, o, sup = 0) {
  let d = 60;
  const p = new THREE.Vector3(),
    r = { az: o.az, el: o.el, x: LOFT.W / 2, z: LOFT.D / 2 },
    a = sw / sh;
  for (let i = 0; i < 14; i++) {
    const c = camaraMaqueta(a, r, d),
      q = c.position;
    let m = 0;
    for (const w of LOFT.muros) {
      const ve = (q.x - w.a[0]) * w.n[0] + (q.z - w.a[1]) * w.n[1] > 0;
      for (const [x, z] of [w.a, w.b])
        for (const y of ve ? [0, LOFT.H] : [0]) {
          p.set(x, y, z).project(c);
          m = Math.max(m, Math.abs(p.x), (Math.abs(p.y) * 1.07) / (1 - sup / sh));
        }
    }
    d *= 0.35 + (0.65 * m) / 0.95;
  }
  return d;
}
export function vistaMaqueta(sw, sh, o, fondo, sup = 0) {
  // o: {az, el, k, x, z, d0}
  const c = camaraMaqueta(sw / sh, o, (o.d0 || encuadre(sw, sh, o, sup)) / o.k),
    baja = new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, -sup / sh, 0, 0, 1, 0, 0, 0, 0, 1);
  return {
    modo: 'maqueta',
    VP: baja.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse),
    ojo: c.position.toArray(),
    fondo,
  };
}
const _v = new THREE.Vector4(),
  _m = new THREE.Matrix4();
export function proyectar(v, p, sw, sh) {
  _v.set(p[0], p[1], p[2], 1).applyMatrix4(v.VP);
  const w = _v.w;
  return { x: ((_v.x / w) * 0.5 + 0.5) * sw, y: (0.5 - (_v.y / w) * 0.5) * sh, w };
}
export function rayo(v, x, y, sw, sh) {
  _m.copy(v.VP).invert();
  const X = (x / sw) * 2 - 1,
    Y = 1 - (y / sh) * 2,
    un = z => {
      _v.set(X, Y, z, 1).applyMatrix4(_m);
      return [_v.x / _v.w, _v.y / _v.w, _v.z / _v.w];
    };
  const a = un(-1),
    b = un(0.9),
    d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l = Math.hypot(...d);
  return { o: a, d: d.map(q => q / l) };
}
