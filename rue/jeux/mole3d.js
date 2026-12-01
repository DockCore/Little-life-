// ===== WHACK-A-MOLE : moteur de rendu 3D (WebGL) =====
// Le plateau, les trous, les supports des personnages et le maillet sont de la vraie géométrie 3D :
// - les trous sont percés dans le plateau (le dessus du plateau est découpé au pixel près), avec un rebord en laiton arrondi,
//   une paroi intérieure et un fond : le personnage qui descend disparaît vraiment derrière le rebord ;
// - éclairage physique simplifié (GGX + Fresnel + lumière d'ambiance ciel/sol), ombres dynamiques (carte d'ombres filtrée),
//   occlusion ambiante autour des trous, rendu tonal ACES ; arrière-plan flou (profondeur de champ) et vignettage ;
// - le visage d'origine (photo détourée) est posé tel quel comme texture sur un support 3D courbé : ni retouché ni ré-éclairé,
//   ses couleurs et proportions sont exactement celles de l'image.
// Les règles, scores et le rythme du jeu restent dans mole.js : ce moteur ne fait que dessiner et dire où sont les trous à l'écran.
(function(){
const M4={
 id(){return[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]},
 mul(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s}return o},
 persp(f,asp,n,fa){const t=1/Math.tan(f/2);return[t/asp,0,0,0,0,t,0,0,0,0,(fa+n)/(n-fa),-1,0,0,2*fa*n/(n-fa),0]},
 ortho(l,r,b,t,n,f){return[2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]},
 look(e,c,u){const z=nrm([e[0]-c[0],e[1]-c[1],e[2]-c[2]]),x=nrm(crs(u,z)),y=crs(z,x);return[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1]},
 tr(x,y,z){return[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]},
 sc(x,y,z){return[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1]},
 rx(a){const c=Math.cos(a),s=Math.sin(a);return[1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]},
 ry(a){const c=Math.cos(a),s=Math.sin(a);return[c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]},
 rz(a){const c=Math.cos(a),s=Math.sin(a);return[c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]},
 ap(m,v){const x=v[0],y=v[1],z=v[2],w=v.length>3?v[3]:1;return[m[0]*x+m[4]*y+m[8]*z+m[12]*w,m[1]*x+m[5]*y+m[9]*z+m[13]*w,m[2]*x+m[6]*y+m[10]*z+m[14]*w,m[3]*x+m[7]*y+m[11]*z+m[15]*w]}};
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}function crs(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function nrm(a){const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]}
const chain=(...m)=>m.reduce((a,b)=>M4.mul(a,b));

// ---------- géométrie ----------
// surface de révolution : profil [[rayon,hauteur],...] (du bas vers le haut), normales calculées sur le profil ; ao optionnelle par point
function lathe(prof,seg,ao){const P=[],N=[],U=[],A=[],I=[],n=prof.length;
 const pn=prof.map((p,i)=>{const a=prof[Math.max(0,i-1)],b=prof[Math.min(n-1,i+1)],dr=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dr,dy)||1;return[dy/l,-dr/l]});
 for(let i=0;i<n;i++)for(let j=0;j<=seg;j++){const t=j/seg*Math.PI*2,c=Math.cos(t),s=Math.sin(t),[r,y]=prof[i],[nr,ny]=pn[i];P.push(r*c,y,r*s);N.push(nr*c,ny,nr*s);U.push(j/seg,i/(n-1));A.push(ao?ao[i]:1)}
 for(let i=0;i<n-1;i++)for(let j=0;j<seg;j++){const a=i*(seg+1)+j,b=a+seg+1;I.push(a,a+1,b,a+1,b+1,b)}return{P,N,U,A,I}}
// contour de rectangle arrondi balayé par un profil [[décalage vers l'extérieur, hauteur],...] : plateau et caisse
function sweepRR(hw,hd,rad,prof,cs){const path=[];const cs4=[[hw-rad,hd-rad,0],[-(hw-rad),hd-rad,Math.PI/2],[-(hw-rad),-(hd-rad),Math.PI],[hw-rad,-(hd-rad),Math.PI*1.5]];
 cs4.forEach(([cx,cz,a0])=>{for(let k=0;k<=cs;k++){const a=a0+k/cs*Math.PI/2;path.push([cx,cz,Math.cos(a),Math.sin(a)])}});
 const P=[],N=[],U=[],A=[],I=[],n=prof.length,m=path.length;const pn=prof.map((p,i)=>{const a=prof[Math.max(0,i-1)],b=prof[Math.min(n-1,i+1)],dr=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dr,dy)||1;return[dy/l,-dr/l]});
 for(let i=0;i<n;i++)for(let j=0;j<=m;j++){const q=path[j%m],[o,y]=prof[i],[no,ny]=pn[i];P.push(q[0]+q[2]*(rad+o),y,q[1]+q[3]*(rad+o));N.push(q[2]*no,ny,q[3]*no);U.push(j/m,i/(n-1));A.push(1)}
 for(let i=0;i<n-1;i++)for(let j=0;j<m;j++){const a=i*(m+1)+j,b=a+m+1;I.push(a,b,a+1,a+1,b,b+1)}return{P,N,U,A,I}}
function quadXZ(hw,hd,y,nx,nz){const P=[],N=[],U=[],A=[],I=[];for(let i=0;i<=nz;i++)for(let j=0;j<=nx;j++){P.push(-hw+2*hw*j/nx,y,-hd+2*hd*i/nz);N.push(0,1,0);U.push(j/nx,i/nz);A.push(1)}
 for(let i=0;i<nz;i++)for(let j=0;j<nx;j++){const a=i*(nx+1)+j,b=a+nx+1;I.push(a,b,a+1,a+1,b,b+1)}return{P,N,U,A,I}}
// support du visage : surface légèrement courbée (cylindre + bombé) aux proportions exactes de l'image
function faceMesh(w,h,bend,bulge,nx,ny){const P=[],N=[],U=[],A=[],I=[],R=w/bend;for(let i=0;i<=ny;i++)for(let j=0;j<=nx;j++){const u=j/nx,v=i/ny,a=(u-.5)*bend,yy=(v-.5)*h,bz=bulge*(1-Math.pow(2*v-1,2));
  P.push(Math.sin(a)*R,yy,(Math.cos(a)-1)*R+bz*Math.cos(a));N.push(Math.sin(a),0,Math.cos(a));U.push(u,1-v);A.push(1)}
 for(let i=0;i<ny;i++)for(let j=0;j<nx;j++){const a=i*(nx+1)+j,b=a+nx+1;I.push(a,a+1,b,a+1,b+1,b)}return{P,N,U,A,I}}
function merge(...gs){const o={P:[],N:[],U:[],A:[],I:[]};gs.forEach(g=>{const b=o.P.length/3;o.P.push(...g.P);o.N.push(...g.N);o.U.push(...g.U);o.A.push(...g.A);g.I.forEach(i=>o.I.push(i+b))});return o}
function xform(g,m){const P=[],N=[];for(let i=0;i<g.P.length;i+=3){const p=M4.ap(m,[g.P[i],g.P[i+1],g.P[i+2],1]),n=nrm(M4.ap(m,[g.N[i],g.N[i+1],g.N[i+2],0]));P.push(p[0],p[1],p[2]);N.push(n[0],n[1],n[2])}return{P,N,U:g.U,A:g.A,I:g.I}}

// ---------- shaders ----------
const V_MAIN=`attribute vec3 aP;attribute vec3 aN;attribute vec2 aU;attribute float aA;uniform mat4 uM,uVP,uL;varying vec3 vW,vN;varying vec2 vU;varying float vA;varying vec4 vS;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=mat3(uM)*aN;vU=aU;vA=aA;vS=uL*vec4(w.xyz+normalize(mat3(uM)*aN)*.018,1.);gl_Position=uVP*w;}`;
const F_HEAD=`precision highp float;varying vec3 vW,vN;varying vec2 vU;varying float vA;varying vec4 vS;uniform sampler2D uSh;uniform vec3 uCam,uLd,uCol;uniform vec4 uMat;uniform vec3 uHole[9];uniform float uT,uShR;
float unp(vec4 c){return dot(c,vec4(1.,1./255.,1./65025.,1./16581375.));}
float shadow(vec3 n){vec3 p=vS.xyz/vS.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 1.;float b=.0012+.002*(1.-max(dot(n,uLd),0.));float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){s+=step(p.z-b,unp(texture2D(uSh,p.xy+vec2(float(i),float(j))*uShR)));}return s/9.;}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
`;
const F_MAIN=F_HEAD+`#define BWV 1.84
uniform float uKind;uniform float uEmi;
void main(){vec3 n=normalize(vN),v=normalize(uCam-vW),l=uLd;vec3 alb=lin(uCol);float rough=uMat.x,metal=uMat.y,ao=vA;
 // 1 = dessus du plateau (feutre) percé par les trous ; 2 = bois de la caisse ; 3 = paroi/fond des trous ; 4 = laiton brossé
 if(uKind<1.5&&uKind>.5){vec2 qq=abs(vW.xz)-vec2(1.66-.14);if(length(max(qq,0.))-.14>0.)discard;float dm=9.;for(int i=0;i<9;i++){dm=min(dm,length(vW.xz-uHole[i].xy));}if(dm<uHole[0].z)discard;
  float f=vn(vW.xz*90.)*.5+vn(vW.xz*31.+7.)*.5;alb*=.82+.3*f;ao*=1.-.55*exp(-(dm-uHole[0].z)*9.)*.9;ao*=1.-.25*exp(-(dm-uHole[0].z)*30.);
  float e=max(abs(vW.x)-1.64,abs(vW.z)-1.64);ao*=1.-.35*smoothstep(-.12,.0,e);rough=.86;}
 if(uKind>1.5&&uKind<2.5){vec2 q=vec2(vW.x+vW.z*.6,vW.y*.35+vW.z*.2);float g=vn(q*vec2(2.5,26.)+vn(q*4.)*2.)*.6+vn(q*vec2(9.,90.))*.4;alb*=.78+.32*g;rough=.34+.12*g;}
 if(uKind>2.5&&uKind<3.5){float d=clamp(-vW.y/.9,0.,1.);ao*=mix(.75,.06,sqrt(d));}
 if(uKind>5.5){vec2 qq=abs(vW.xz)-vec2(BWV-.32);float dd=length(max(qq,0.))-.47;ao*=.25+.75*smoothstep(0.,.9,dd);float fall=exp(-max(dd,0.)*.55);alb*=fall*(.85+.15*vn(vW.xz*vec2(1.5,14.)));}
 if(uKind>3.5&&uKind<4.5){float br=vn(vec2(atan(vW.z-.0,vW.x)*60.,vW.y*400.));rough=uMat.x+.12*br;}
 float sh=shadow(n);float nl=max(dot(n,l),0.);vec3 h=normalize(l+v);float nh=max(dot(n,h),0.),nv=max(dot(n,v),.001),a=rough*rough,a2=a*a;
 float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.));float k=(rough+1.)*(rough+1.)/8.;float G=nv/(nv*(1.-k)+k)*nl/(nl*(1.-k)+k);
 vec3 F0=mix(vec3(.04),alb,metal);vec3 F=F0+(1.-F0)*pow(1.-max(dot(h,v),0.),5.);vec3 spec=D*G*F/max(4.*nv*nl,.001);
 vec3 kd=(1.-F)*(1.-metal);vec3 sun=vec3(1.,.93,.82)*3.1;
 vec3 col=(kd*alb/3.14159+spec)*sun*nl*sh;
 // lumière d'ambiance : ciel chaud au-dessus, sol sombre en dessous ; reflets du « studio » selon la rugosité
 vec3 sky=mix(vec3(.08,.07,.07),vec3(.42,.40,.38),n.y*.5+.5);col+=kd*alb*sky*ao*.85;
 vec3 r=reflect(-v,n);vec3 env=mix(vec3(.26,.2,.15),vec3(1.1,.98,.84),smoothstep(-.35,.8,r.y))*(1.-rough*.7);env+=vec3(.5,.42,.32)*pow(max(dot(r,normalize(vec3(-.7,.3,.6))),0.),6.)*(1.-rough);env+=vec3(1.4,1.25,1.05)*pow(max(dot(r,normalize(vec3(.6,.7,-.4))),0.),mix(400.,8.,rough))*(1.-rough);
 vec3 Fr=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);col+=env*Fr*ao*mix(.6,1.,sh);
 // rebord du dos/velours : léger éclat rasant sur le tissu des supports
 if(uKind>4.5&&uKind<5.5){col+=alb*vec3(.55,.6,.75)*pow(1.-nv,3.)*.9*ao;}
 col+=alb*uEmi;
 col=aces(col*1.05);gl_FragColor=vec4(pow(col,vec3(1./2.2)),1.);}`;
// visage : l'image d'origine telle quelle (aucun éclairage, aucune retouche) ; seul ajout : les croix sur les yeux quand on le touche (comme avant)
const F_FACE=`precision highp float;varying vec3 vW,vN;varying vec2 vU;varying float vA;varying vec4 vS;uniform sampler2D uTex;uniform float uHit,uBack;uniform vec4 uEyes;uniform float uRatio;
float seg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
void main(){vec4 t=texture2D(uTex,vU);if(uBack>.5){if(t.a<.35)discard;gl_FragColor=vec4(t.rgb*.32+vec3(.035,.025,.02),1.);return;}
 if(t.a<.02)discard;vec3 c=t.rgb;
 if(uHit>.5){vec2 p=vec2(vU.x,vU.y*uRatio);float d=9.;for(int i=0;i<2;i++){vec2 e=i==0?uEyes.xy:uEyes.zw;e.y*=uRatio;float s=.075;d=min(d,min(seg(p,e-vec2(s),e+vec2(s)),seg(p,e+vec2(-s,s),e+vec2(s,-s))));}
  c=mix(c,vec3(0.),smoothstep(.026,.016,d));}
 gl_FragColor=vec4(c,t.a);}`;
const V_SH=`attribute vec3 aP;attribute vec2 aU;uniform mat4 uM,uL;varying vec2 vU;varying float vZ;varying vec3 vW;void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vec4 p=uL*w;vU=aU;vZ=p.z/p.w*.5+.5;gl_Position=p;}`;
const F_SH=`precision highp float;varying vec2 vU;varying float vZ;varying vec3 vW;uniform sampler2D uTex;uniform float uTx,uKind;uniform vec3 uHole[9];
void main(){if(uTx>.5&&texture2D(uTex,vU).a<.5)discard;if(uKind>.5){for(int i=0;i<9;i++){if(length(vW.xz-uHole[i].xy)<uHole[i].z)discard;}}vec4 e=fract(vZ*vec4(1.,255.,65025.,16581375.));e-=e.yzww*vec4(1./255.,1./255.,1./255.,0.);gl_FragColor=e;}`;
const V_BG=`attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,.9999,1.);}`;
// arrière-plan : salle sombre et chaude, lumières lointaines floues (profondeur de champ)
const F_BG=`precision highp float;varying vec2 vP;uniform float uAsp,uT;
void main(){vec2 p=vP*vec2(uAsp,1.);vec3 c=mix(vec3(.018,.015,.016),vec3(.11,.075,.06),smoothstep(-1.,1.2,vP.y));
 for(int i=0;i<9;i++){float fi=float(i);vec2 q=vec2(sin(fi*2.4+.3)*1.3*uAsp,.35+.55*fract(fi*.618));float r=.09+.07*fract(fi*.37);float d=length(p-q);
  vec3 bc=mix(vec3(1.,.62,.32),vec3(.45,.6,1.),fract(fi*.53));c+=bc*.07*smoothstep(r,r*.55,d)*(.75+.25*sin(uT*.6+fi));}
 c*=1.-.35*length(vP*vec2(.7,.9));gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);}`;

// ---------- moteur ----------
const E3={ok:null,cv:null,gl:null,t:0,last:0,hs:[],cam:null,shake:0};
const HS=1.06,RH=.335,RR=.46,DEPTH=1.45,BW=1.84,BD=1.84;
const HOLES=[...Array(9)].map((_,i)=>[(i%3-1)*HS,(Math.floor(i/3)-1)*HS]);
function compile(gl,vs,fs){const p=gl.createProgram();[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].forEach(([t,s])=>{const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));gl.attachShader(p,sh)});
 gl.bindAttribLocation(p,0,'aP');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));const u={};const nu=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
 for(let i=0;i<nu;i++){const a=gl.getActiveUniform(p,i),nm=a.name.replace(/\[0\]$/,'');u[nm]=gl.getUniformLocation(p,nm)}const at={};['aP','aN','aU','aA'].forEach(k=>at[k]=gl.getAttribLocation(p,k));return{p,u,at}}
function mesh(gl,g){const b=k=>{const o=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,o);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g[k]),gl.STATIC_DRAW);return o};
 const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);const big=g.P.length/3>65535;gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,big?new Uint32Array(g.I):new Uint16Array(g.I),gl.STATIC_DRAW);
 return{P:b('P'),N:b('N'),U:b('U'),A:b('A'),I:ib,n:g.I.length,big}}
function init(){if(E3.ok!==null)return E3.ok;E3.ok=false;try{
 const cv=document.createElement('canvas');const gl=cv.getContext('webgl',{antialias:true,alpha:false,depth:true,stencil:false,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});if(!gl)return false;
 if(!gl.getExtension('OES_element_index_uint')){}E3.cv=cv;E3.gl=gl;
 E3.pm=compile(gl,V_MAIN,F_MAIN);E3.pf=compile(gl,V_MAIN,F_FACE);E3.ps=compile(gl,V_SH,F_SH);E3.pb=compile(gl,V_BG,F_BG);
 // carte d'ombres (profondeur empaquetée en RGBA : fonctionne sur tous les téléphones WebGL 1)
 const SZ=1024;E3.shSz=SZ;E3.shT=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,E3.shT);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,SZ,SZ,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST));[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE));
 E3.shF=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,E3.shF);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,E3.shT,0);
 const rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,SZ,SZ);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 E3.bg=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,E3.bg);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 build(gl);E3.ok=true}catch(e){console.warn('Whack-a-Mole 3D indisponible, rendu 2D conservé',e);E3.ok=false}return E3.ok}
function build(gl){const G={};
 // plateau : dessus en feutre (découpé par les trous dans le shader), bordure biseautée en bois, caisse profonde
 G.top=mesh(gl,quadXZ(BW-.2,BD-.2,0,48,48));G.floor=mesh(gl,quadXZ(9,9,-2.4,8,8));
 G.frame=mesh(gl,sweepRR(BW,BD,.32,[[.15,-2.4],[.15,-.08],[.14,.0],[.11,.045],[.05,.06],[.0,.035],[-.06,.0],[-.2,-.001]],8));
 // trou : rebord en laiton (tore arrondi) + paroi + fond
 const rim=[],ao=[];const N=14;for(let i=0;i<=N;i++){const a=Math.PI*(i/N);rim.push([(RH+RR)/2+Math.cos(a)*(RR-RH)/2,.045*Math.sin(a)+.0])}
 G.rim=mesh(gl,lathe(rim,48));
 G.wall=mesh(gl,merge(lathe([[RH*.995,.012],[RH*.995,-DEPTH]],40,[1,.2]),lathe([[RH,-DEPTH],[0,-DEPTH]],40,[.2,.2])));
 // support du personnage : corps arrondi en velours, col en laiton ; variante dorée
 const body=[[0,0],[.2,0],[.262,.06],[.272,.18],[.262,.32],[.235,.4],[.18,.455],[.12,.49],[.1,.53],[0,.535]];G.body=mesh(gl,lathe(body,36));
 const col=[];for(let i=0;i<=10;i++){const a=i/10*Math.PI*2;col.push([.118+Math.cos(a)*.03,.5+Math.sin(a)*.03])}G.collar=mesh(gl,lathe(col,28));
 // couronne de la taupe dorée
 const band=lathe([[.15,0],[.16,.0],[.165,.07],[.15,.075],[.145,.0]],28);let crown=band;for(let k=0;k<6;k++){const a=k/6*Math.PI*2,sp=lathe([[.03,0],[.026,.04],[0,.085]],10),ball=lathe([[0,.07],[.018,.08],[.02,.09],[.015,.1],[0,.105]],10);crown=merge(crown,xform(merge(sp,ball),chain(M4.tr(Math.cos(a)*.155,.06,Math.sin(a)*.155),M4.rz(-Math.cos(a)*.25),M4.rx(Math.sin(a)*.25))))}G.crown=mesh(gl,crown);
 // maillet : tête cylindrique cerclée de laiton, manche en bois
 const head=lathe([[0,-.27],[.13,-.27],[.155,-.25],[.16,-.2],[.16,.2],[.155,.25],[.13,.27],[0,.27]],32);G.mHead=mesh(gl,xform(head,M4.rz(Math.PI/2)));
 const ring=lathe([[.165,-.03],[.172,0],[.165,.03]],32);G.mRing=mesh(gl,merge(xform(ring,chain(M4.tr(-.21,0,0),M4.rz(Math.PI/2))),xform(ring,chain(M4.tr(.21,0,0),M4.rz(Math.PI/2)))));
 G.mHandle=mesh(gl,lathe([[.035,0],[.04,.1],[.036,.75],[.045,.85],[.03,.9],[0,.91]],16));
 G.face=mesh(gl,faceMesh(.6,.6/(226/320),.95,.055,18,22));G.faceBack=G.face;
 E3.G=G;
 // texture du visage d'origine (sans lissage destructif : mip-maps désactivées, filtrage linéaire de l'image exacte)
 E3.faceT=null}
function faceTex(img){const gl=E3.gl;if(E3.faceT||!img||!img.complete||!img.naturalWidth)return E3.faceT;const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE));E3.faceT=t;return t}
function bindMesh(pr,m){const gl=E3.gl,at=pr.at;[['aP',m.P,3],['aN',m.N,3],['aU',m.U,2],['aA',m.A,1]].forEach(([k,b,n])=>{const l=at[k];if(l<0||l==null)return;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,0,0)});
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.I)}
function drawMesh(pr,m){const gl=E3.gl;bindMesh(pr,m);gl.drawElements(gl.TRIANGLES,m.n,m.big?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,0)}
const hexc=h=>{const v=parseInt(h.slice(1),16);return[(v>>16)/255,((v>>8)&255)/255,(v&255)/255]};
const MAT={top:['#24453c',.86,0,1],floor:['#3a2a20',.7,0,6],wood:['#4a2a1a',.4,0,2],hole:['#140f0c',.9,0,3],brass:['#c9a259',.3,1,4],body:['#3a4152',.66,0,5],gold:['#e7b84a',.24,1,4],goldBody:['#e9bb4f',.28,1,0],mWood:['#8a5a34',.5,0,2],mHead:['#2b2627',.55,0,0],steel:['#b9c0c8',.22,1,4]};

// ---------- état visuel de chaque trou (ressorts : inclinaison, écrasement, oscillation) ----------
function hstate(i){return E3.hs[i]||(E3.hs[i]={ang:0,av:0,sq:0,sv:0,sw:0,swv:0,hit:false,last:null,rise:0})}
const easeOutBack=t=>{const c=1.5;t=Math.min(1,Math.max(0,t));return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)};
function animate(WM,dt){const ev=[];WM.holes.forEach((H,i)=>{const s=hstate(i),m=H.m;
 if(m&&m!==s.last){s.last=m;s.hit=false;s.av+=(Math.random()<.5?-1:1)*2.2;s.swv+=(Math.random()-.5)*3;ev.push({k:'rise',i})}
 if(m&&m.st=='hit'&&!s.hit){s.hit=true;s.av-=11;s.sv+=9;E3.shake=Math.max(E3.shake,m.gold?.022:.014);ev.push({k:'hit',i,gold:m.gold})}
 if(!m){s.last=null;s.hit=false}
 const k=95,d=9.5;s.av+=(-k*s.ang-d*s.av)*dt;s.ang+=s.av*dt;s.sv+=(-140*s.sq-11*s.sv)*dt;s.sq+=s.sv*dt;s.swv+=(-40*s.sw-4*s.swv)*dt;s.sw+=s.swv*dt});return ev}
// hauteur affichée : sortie avec accélération puis léger dépassement, rentrée qui accélère ; mêmes fenêtres de frappe que les règles
function shown(m){if(!m)return 0;if(m.st=='rise')return easeOutBack(m.y);if(m.st=='sink'){const y=Math.max(0,m.y);return 1-Math.pow(1-y,2)}if(m.st=='hit')return m.y>=1?1:Math.max(0,m.y*m.y*(3-2*m.y));return 1}

// ---------- caméra adaptée à l'écran ----------
function camera(w,h,top){const asp=w/h,fov=(asp<.8?30:28)*Math.PI/180,pitch=(asp<.8?64:50)*Math.PI/180;const tgt=[0,.1,.15];
 const pts=[];[-1,1].forEach(sx=>[-1,1].forEach(sz=>[0.07,-.55].forEach(y=>pts.push([sx*(BW+.16),y,sz*(BD+.16)]))));HOLES.forEach(([x,z])=>pts.push([x-.3,1.2,z],[x+.3,1.2,z]));
 function mk(D){const eye=[tgt[0],tgt[1]+Math.sin(pitch)*D,tgt[2]+Math.cos(pitch)*D];const V=M4.look(eye,tgt,[0,1,0]),P=M4.persp(fov,asp,.1,40);return{V,P,VP:M4.mul(P,V),eye}}
 const vy0=1-2*((top+4)/h),vy1=-1+2*(6/h),room=vy0-vy1;
 const ext=c=>{let x=0,y0=9,y1=-9;pts.forEach(p=>{const q=M4.ap(c.VP,p);x=Math.max(x,Math.abs(q[0]/q[3]));y0=Math.min(y0,q[1]/q[3]);y1=Math.max(y1,q[1]/q[3])});return{x,y0,y1}};
 let lo=2,hi=30;for(let it=0;it<40;it++){const mid=(lo+hi)/2,e=ext(mk(mid));if(e.x<=.965&&e.y1-e.y0<=room)hi=mid;else lo=mid}
 const cam=mk(hi),e=ext(cam),off=(vy0+vy1)/2-(e.y0+e.y1)/2;cam.VP=M4.mul(M4.tr(0,off,0),cam.VP);return cam}
// ---------- rendu d'une image ----------
// WM : état du jeu (mole.js) ; w,h : taille du jeu ; k : pixels par unité ; top : hauteur du bandeau ; demo : animation de l'accueil
function render(WM,w,h,k,top,FACE,opt){if(!init())return null;const gl=E3.gl,cv=E3.cv,now=performance.now()/1000;const dt=Math.min(.05,E3.last?now-E3.last:.016);E3.last=now;E3.t+=dt;
 const kk=Math.min(k,Math.sqrt(1.6e6/(w*h)))*((opt&&opt.q)||1);const W=Math.max(2,Math.round(w*kk)),H=Math.max(2,Math.round(h*kk));if(cv.width!=W||cv.height!=H){cv.width=W;cv.height=H}
 if(!E3.cam||E3.cw!=w||E3.ch!=h||E3.ct!=top){E3.cam=camera(w,h,top);E3.cw=w;E3.ch=h;E3.ct=top}
 const ev=animate(WM,dt);E3.shake=Math.max(0,E3.shake-dt*.12);const sk=E3.shake>0?[Math.sin(E3.t*90)*E3.shake,Math.cos(E3.t*77)*E3.shake]:[0,0];
 const cam=E3.cam;let VP=cam.VP;if(sk[0]||sk[1])VP=M4.mul(M4.tr(sk[0],sk[1],0),VP);
 // lumière principale : haut, gauche, devant ; projection orthographique ajustée au plateau
 const Ld=nrm([-.55,1,.62]);const LV=M4.look([Ld[0]*6,Ld[1]*6,Ld[2]*6],[0,0,0],[0,1,0]),LP=M4.ortho(-2.5,2.5,-2.5,2.5,1,12),LVP=M4.mul(LP,LV);
 // liste des objets à dessiner
 const O=[],F=[];const tex=faceTex(FACE&&FACE.img);
 O.push({m:'floor',mat:MAT.floor,M:M4.id()},{m:'top',mat:MAT.top,M:M4.id()},{m:'frame',mat:MAT.wood,M:M4.id()});
 const scr=[];WM.holes.forEach((Hh,i)=>{const[x,z]=HOLES[i],T=M4.tr(x,0,z);O.push({m:'rim',mat:MAT.brass,M:T},{m:'wall',mat:MAT.hole,M:T});
  const m=Hh.m,s=hstate(i);let y=shown(m);if(opt&&opt.demo&&i==4)y=opt.demo.y;
  const info={y,top:null};if(y>.001&&(m||(opt&&opt.demo&&i==4))){const gold=m?m.gold:false,ex=m?m.ex:'joie',hit=m?m.st=='hit':opt.demo.hit;
   const base=-1.38+y*1.18+(hit?-.02:0),breath=m&&m.st=='up'?Math.sin(E3.t*5+i)*.012:0,sq=1-Math.max(-.12,Math.min(.18,s.sq*.09));
   const tilt=(FACE&&FACE.tilt&&FACE.tilt[ex])||0;
   const R=chain(M4.tr(x,base+breath,z+.02),M4.rz(-tilt*.9+s.sw*.05),M4.rx(-s.ang*.045),M4.sc(1/Math.sqrt(sq),sq,1/Math.sqrt(sq)));
   O.push({m:'body',mat:gold?MAT.goldBody:MAT.body,M:R,emi:gold?.12+.08*Math.sin(E3.t*8):0},{m:'collar',mat:gold?MAT.gold:MAT.brass,M:R});
   const FH=.6/(226/320),FM=chain(R,M4.tr(0,.5+FH*.47,.115),M4.rx(-.12));
   if(gold)O.push({m:'crown',mat:MAT.gold,M:chain(FM,M4.tr(0,FH*.5-.03,-.04),M4.rx(-.08)),emi:.25});
   F.push({M:FM,hit,i,z});info.FM=FM;info.FH=FH}
  scr.push(info)});
 // maillet en 3D : suit le doigt (ou la case du clavier) et s'abat quand on frappe
 let hm=null;const ham=WM.ham||{};if(opt&&opt.hammer){const p=opt.hammer;hm=p}
 if(hm){const a=(1-hm.sw)*.95+.12,HL=.88;// pivot : la main, au bout du manche ; le coup fait tourner le maillet autour d'elle
  const B=chain(M4.tr(hm.x,hm.y+.17,hm.z),M4.ry(.95),M4.tr(0,HL*Math.sin(.35),HL*Math.cos(.35)),M4.rx(a),M4.tr(0,-HL*Math.sin(.35),-HL*Math.cos(.35)));
  O.push({m:'mHead',mat:MAT.mHead,M:B},{m:'mRing',mat:MAT.brass,M:B},{m:'mHandle',mat:MAT.mWood,M:chain(B,M4.rx(Math.PI/2-.35))})}
 // ---- passe 1 : ombres ----
 gl.bindFramebuffer(gl.FRAMEBUFFER,E3.shF);gl.viewport(0,0,E3.shSz,E3.shSz);gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.disable(gl.CULL_FACE);
 const ps=E3.ps;gl.useProgram(ps.p);gl.uniformMatrix4fv(ps.u.uL,false,LVP);gl.uniform1f(ps.u.uTx,0);const hu0=[];HOLES.forEach(([x,z])=>hu0.push(x,z,RH+.01));gl.uniform3fv(ps.u.uHole,hu0);
 O.forEach(o=>{if(o.m=='wall'||o.m=='floor')return;gl.uniform1f(ps.u.uKind,o.m=='top'?1:0);gl.uniformMatrix4fv(ps.u.uM,false,o.M);drawMesh(ps,E3.G[o.m])});gl.uniform1f(ps.u.uKind,0);
 if(tex){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(ps.u.uTex,1);gl.uniform1f(ps.u.uTx,1);F.forEach(f=>{gl.uniformMatrix4fv(ps.u.uM,false,f.M);drawMesh(ps,E3.G.face)})}
 // ---- passe 2 : image ----
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.disable(gl.DEPTH_TEST);gl.useProgram(E3.pb.p);gl.uniform1f(E3.pb.u.uAsp,w/h);gl.uniform1f(E3.pb.u.uT,E3.t);gl.bindBuffer(gl.ARRAY_BUFFER,E3.bg);for(let a=1;a<4;a++)gl.disableVertexAttribArray(a);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 gl.enable(gl.DEPTH_TEST);const pm=E3.pm;gl.useProgram(pm.p);gl.uniformMatrix4fv(pm.u.uVP,false,VP);gl.uniformMatrix4fv(pm.u.uL,false,LVP);gl.uniform3fv(pm.u.uCam,cam.eye);gl.uniform3fv(pm.u.uLd,Ld);gl.uniform1f(pm.u.uT,E3.t);gl.uniform1f(pm.u.uShR,1/E3.shSz);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,E3.shT);gl.uniform1i(pm.u.uSh,0);const hu=[];HOLES.forEach(([x,z])=>hu.push(x,z,RH+.01));gl.uniform3fv(pm.u.uHole,hu);
 O.forEach(o=>{const mt=o.mat;gl.uniformMatrix4fv(pm.u.uM,false,o.M);gl.uniform3fv(pm.u.uCol,hexc(mt[0]));gl.uniform4f(pm.u.uMat,mt[1],mt[2],0,0);gl.uniform1f(pm.u.uKind,mt[3]);gl.uniform1f(pm.u.uEmi,o.emi||0);drawMesh(pm,E3.G[o.m])});
 if(tex){const pf=E3.pf;gl.useProgram(pf.p);gl.uniformMatrix4fv(pf.u.uVP,false,VP);gl.uniformMatrix4fv(pf.u.uL,false,LVP);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(pf.u.uTex,1);
  const ey=FACE.eyes;gl.uniform4f(pf.u.uEyes,ey[0][0],ey[0][1],ey[1][0],ey[1][1]);gl.uniform1f(pf.u.uRatio,320/226);
  // dos du support (épaisseur sombre) puis visage d'origine, du fond vers l'avant
  F.sort((a,b)=>a.z-b.z);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  F.forEach(f=>{gl.uniform1f(pf.u.uHit,f.hit?1:0);gl.uniform1f(pf.u.uBack,1);gl.uniformMatrix4fv(pf.u.uM,false,chain(f.M,M4.tr(0,0,-.022),M4.sc(1.015,1.012,1)));drawMesh(pf,E3.G.face);
   gl.uniform1f(pf.u.uBack,0);gl.uniformMatrix4fv(pf.u.uM,false,f.M);drawMesh(pf,E3.G.face)});gl.disable(gl.BLEND)}
 // ---- positions à l'écran (toucher, effets, textes) ----
 const toS=p=>{const c=M4.ap(VP,p);return[(c[0]/c[3]*.5+.5)*w,(1-(c[1]/c[3]*.5+.5))*h]};
 WM.holes.forEach((Hh,i)=>{const[x,z]=HOLES[i],c=toS([x,0,z]),l=toS([x-RR,0,z]),r=toS([x+RR,0,z]),f=toS([x,0,z+RR]),b=toS([x,0,z-RR]);Hh.cx=c[0];Hh.cy=c[1];Hh.r=(r[0]-l[0])/2*RH/RR*1.25;Hh.ry=Math.max(3,(f[1]-b[1])/2);
  const s=scr[i];Hh.box=null;if(s&&s.FM){const pts=[[-.31,-s.FH*.5,0],[.31,-s.FH*.5,0],[-.31,s.FH*.5,0],[.31,s.FH*.5,0]].map(p=>{const q=M4.ap(s.FM,p);return toS([q[0],q[1],q[2]])});
   let x0=9e9,x1=-9e9,y0=9e9;pts.forEach(p=>{x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1])});Hh.box={x0,x1,y0:Math.min(y0,c[1]),y1:c[1]+Hh.ry,top:y0}}});
 E3.toS=toS;return{cv,ev}}
// point du plateau sous un point de l'écran (pour placer le maillet)
function unproject(sx,sy,w,h,py){const cam=E3.cam;if(!cam)return null;const inv=inv4(cam.VP);if(!inv)return null;const nx=sx/w*2-1,ny=1-sy/h*2;const a=M4.ap(inv,[nx,ny,-1,1]),b=M4.ap(inv,[nx,ny,1,1]);const A=[a[0]/a[3],a[1]/a[3],a[2]/a[3]],B=[b[0]/b[3],b[1]/b[3],b[2]/b[3]];const t=(py-A[1])/(B[1]-A[1]);return[A[0]+(B[0]-A[0])*t,py,A[2]+(B[2]-A[2])*t]}
function inv4(m){const a=m,o=new Array(16);const b00=a[0]*a[5]-a[1]*a[4],b01=a[0]*a[6]-a[2]*a[4],b02=a[0]*a[7]-a[3]*a[4],b03=a[1]*a[6]-a[2]*a[5],b04=a[1]*a[7]-a[3]*a[5],b05=a[2]*a[7]-a[3]*a[6],b06=a[8]*a[13]-a[9]*a[12],b07=a[8]*a[14]-a[10]*a[12],b08=a[8]*a[15]-a[11]*a[12],b09=a[9]*a[14]-a[10]*a[13],b10=a[9]*a[15]-a[11]*a[13],b11=a[10]*a[15]-a[11]*a[14];
 let d=b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06;if(!d)return null;d=1/d;
 o[0]=(a[5]*b11-a[6]*b10+a[7]*b09)*d;o[1]=(a[2]*b10-a[1]*b11-a[3]*b09)*d;o[2]=(a[13]*b05-a[14]*b04+a[15]*b03)*d;o[3]=(a[10]*b04-a[9]*b05-a[11]*b03)*d;o[4]=(a[6]*b08-a[4]*b11-a[7]*b07)*d;o[5]=(a[0]*b11-a[2]*b08+a[3]*b07)*d;o[6]=(a[14]*b02-a[12]*b05-a[15]*b01)*d;o[7]=(a[8]*b05-a[10]*b02+a[11]*b01)*d;
 o[8]=(a[4]*b10-a[5]*b08+a[7]*b06)*d;o[9]=(a[1]*b08-a[0]*b10-a[3]*b06)*d;o[10]=(a[12]*b04-a[13]*b02+a[15]*b00)*d;o[11]=(a[9]*b02-a[8]*b04-a[11]*b00)*d;o[12]=(a[5]*b07-a[4]*b09-a[6]*b06)*d;o[13]=(a[0]*b09-a[1]*b07+a[2]*b06)*d;o[14]=(a[13]*b01-a[12]*b03-a[14]*b00)*d;o[15]=(a[8]*b03-a[9]*b01+a[10]*b00)*d;return o}
window.MOLE3D={init,render,unproject,E3,HOLES,shown,get ok(){return E3.ok}};
})();
