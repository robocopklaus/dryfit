// Path-traces the sample Living room as a grey-board model on cork, its Pieces' outlines taped to the floor.
// clang -O3 -ffast-math model.c -o model && ./model <light|dark> <w> <h> <spp> <row0> <row1> > part.rgb
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct{double x,y,z;}V;
static V v(double x,double y,double z){V r={x,y,z};return r;}
static V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);}
static V mul(V a,double s){return v(a.x*s,a.y*s,a.z*s);}
static V had(V a,V b){return v(a.x*b.x,a.y*b.y,a.z*b.z);}
static double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V nrm(V a){return mul(a,1/sqrt(dot(a,a)));}
static V cross(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
static V hex(int h){double c[3]={(h>>16&255)/255.,(h>>8&255)/255.,(h&255)/255.};for(int i=0;i<3;i++)c[i]=pow(c[i],2.2);return v(c[0],c[1],c[2]);}
static unsigned long long S;
static double rnd(void){S^=S<<13;S^=S>>7;S^=S<<17;return (S>>11)/9007199254740992.;}
static double h2(int x,int y,int s){unsigned n=x*374761393u+y*668265263u+s*2147483647u;n=(n^(n>>13))*1274126177u;return ((n^(n>>16))&0xffffff)/16777215.;}
static double ns(double x,double y,int s){int i=floor(x),j=floor(y);double f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);
 return (h2(i,j,s)*(1-f)+h2(i+1,j,s)*f)*(1-g)+(h2(i,j+1,s)*(1-f)+h2(i+1,j+1,s)*f)*g;}
enum{BOARD,CARD,DARK,CORK,DESK,LEAF,RULER};
typedef struct{V c,h;double co,si;int m,seg;}B; // of a RULER, seg is its print, and its ends are round
static B b[80];static int n;
static void box(double x0,double y0,double z0,double x1,double y1,double z1,int m){b[n++]=(B){v((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),v((x1-x0)/2,(y1-y0)/2,(z1-z0)/2),1,0,m};}
static void leaf(double hx,double hy,double len,double deg,double H){double a=deg*M_PI/180,c=cos(a),s=sin(a);b[n++]=(B){v(hx+c*len/2,hy+s*len/2,H/2),v(len/2,.02,H/2),c,s,LEAF};}
typedef struct{double x0,y0,x1,y1,w;int red;}T;
static T t[40];static int tn;
static void strip(double x0,double y0,double x1,double y1,int red){t[tn++]=(T){x0,y0,x1,y1,.105,red};}
static void outline(double x0,double y0,double x1,double y1,int red){double o=.1,k=.012; // four strips, each running past one corner
 strip(x0-o,y0+k,x1+.03,y0-k,red);strip(x1-k,y0-o,x1+k,y1+.03,red);strip(x1+o,y1-k,x0-.03,y1+k,red);strip(x0+k,y1+o,x0-k,y0-.03,red);}
static int dark,mat,rul;static unsigned char*tx[8];static int tw[8],thh[8];static V C[9];enum{DESKC,WALL,TOP,BASE,FLOOR,TAPE,NOFIT,CARDC,CHIM};
static int inRoom(double x,double y){return x>0&&y>0&&x<6&&(y<3||(x<3.5&&y<5));}
static V albedo(int m,V p,V nn,B*q){
 if(m==RULER){if(nn.z<.5)return hex(0xe9dfc4);double x=p.x-q->c.x,y=p.y-q->c.y,l=x*q->co+y*q->si,w=-x*q->si+y*q->co;int i=(l+q->h.x)/(2*q->h.x)*tw[q->seg],j=(q->h.y-w)/(2*q->h.y)*thh[q->seg];i=i<0?0:i>=tw[q->seg]?tw[q->seg]-1:i;j=j<0?0:j>=thh[q->seg]?thh[q->seg]-1:j;
  double e=q->h.x-q->h.y,a=fabs(l)-e;if(a*a+w*w<.0022)return hex(0xb98a3c);unsigned char*c=tx[q->seg]+3*(j*tw[q->seg]+i);return hex(c[0]<<16|c[1]<<8|c[2]);}
 double u=fabs(nn.z)>.5?p.x:(fabs(nn.x)>.5?p.y:p.x),w=fabs(nn.z)>.5?p.y:p.z;
 if(m==DESK)return C[DESKC];
 if(m==CARD)return mul(C[CARDC],.97+.03*ns(u*60,w*60,3));
 if(m==LEAF)return C[CARDC];
 if(m==DARK)return mul(C[CHIM],.9+.15*ns(u*90,w*90,4));
 if(m==BOARD){double f=.93+.05*ns(u*30,w*120,1)+.05*ns(u*140,w*140,2);V c=C[WALL];if(nn.z>.5)c=C[TOP];return mul(c,f);}
 // cork, and on it the floor's card and the tape
 V c;
 if(nn.z>.5&&inRoom(p.x,p.y)){c=mul(C[FLOOR],.98+.02*ns(p.x*50,p.y*50,8));if(mat){double gx=fabs(p.x-round(p.x*2)/2),gy=fabs(p.y-round(p.y*2)/2);if(gx<.008||gy<.008)c=add(mul(c,.62),mul(hex(0xf3f0c0),.38));}
  int hit=0,red=0,st=0;double e=1;
  for(int i=0;i<tn;i++){T q=t[i];double dx=q.x1-q.x0,dy=q.y1-q.y0,L=sqrt(dx*dx+dy*dy);dx/=L;dy/=L;double a=(p.x-q.x0)*dx+(p.y-q.y0)*dy,d=-(p.x-q.x0)*dy+(p.y-q.y0)*dx;
   double j=.012*(ns(d*160,i*7,21)-.5)+.008*(ns(d*500,i*7,22)-.5);
   if(fabs(d)<q.w/2&&a>j&&a<L+j){hit++;red=q.red;st=fmod(a+d+9,.13)<.065;e*=.94+.1*ns(a*9,d*260,30+i);}}
  if(hit){V k=red?(st?C[NOFIT]:v(.93,.93,.92)):C[TAPE];if(red){c=mul(k,e);return c;}c=mul(had(k,hit>1?mul(k,1.15):v(1,1,1)),e);if(hit>1)c=add(mul(c,.75),mul(k,.22));}
  return c;}
 if(mat){double gx=fabs(p.x-round(p.x*2)/2),gy=fabs(p.y-round(p.y*2)/2);int mx=((int)lround(p.x*2))&1,my=((int)lround(p.y*2))&1;c=C[BASE];
  if(gx<(mx?.005:.012)||gy<(my?.005:.012))c=add(mul(c,.62),mul(hex(0xf3f0c0),.38));return mul(c,.98+.03*ns(p.x*60,p.y*60,12));}
 if(C[BASE].x!=hex(0xcdb594).x)return mul(C[BASE],.96+.05*ns(u*50,w*50,12));
 double g=.62*ns(u*16,w*16,5)+.38*ns(u*42,w*42,6);c=mul(C[BASE],.78+.36*g);
 if(ns(u*34,w*34,9)>.8)c=mul(c,.55);if(ns(u*70,w*70,10)>.88)c=mul(c,.7);if(ns(u*52,w*52,11)>.86)c=mul(c,1.22);
 return c;}
static int hitB(V o,V d,double*tt,V*nn){double best=1e9;int id=-1;V bn=v(0,0,1);
 for(int i=0;i<n;i++){B*q=&b[i];double px=o.x-q->c.x,py=o.y-q->c.y,pz=o.z-q->c.z;
  double lx=px*q->co+py*q->si,ly=-px*q->si+py*q->co,dx=d.x*q->co+d.y*q->si,dy=-d.x*q->si+d.y*q->co;
  double ix=1/(fabs(dx)<1e-12?1e-12:dx),iy=1/(fabs(dy)<1e-12?1e-12:dy),iz=1/(fabs(d.z)<1e-12?1e-12:d.z);
  double ax=-lx*ix-fabs(ix)*q->h.x,bx=-lx*ix+fabs(ix)*q->h.x,ay=-ly*iy-fabs(iy)*q->h.y,by=-ly*iy+fabs(iy)*q->h.y,az=-pz*iz-fabs(iz)*q->h.z,bz=-pz*iz+fabs(iz)*q->h.z;
  if(q->m==RULER){ // the box between two round ends: each end a cylinder, all three cut by the same two planes
   double R=q->h.y,E=q->h.x-R,za=az,zb=bz,bt=1e9;V bm=v(0,0,1);
   for(int e=-1;e<=1;e++){double ta,te;V m1;if(e==0){double x0=-lx*ix-fabs(ix)*E,x1=-lx*ix+fabs(ix)*E;ta=x0>ay?x0:ay;te=x1<by?x1:by;m1=v(dy>0?q->si:-q->si,dy>0?-q->co:q->co,0);}
    else{double cx=lx-e*E,A=dx*dx+dy*dy,Bq=cx*dx+ly*dy,Cq=cx*cx+ly*ly-R*R,D=Bq*Bq-A*Cq;if(D<0)continue;D=sqrt(D);ta=(-Bq-D)/A;te=(-Bq+D)/A;double hx=(cx+ta*dx)/R,hy=(ly+ta*dy)/R;m1=v(hx*q->co-hy*q->si,hx*q->si+hy*q->co,0);}
    double t0=ta>za?ta:za,t1=te<zb?te:zb;if(t0<t1&&t0>1e-5&&t0<bt){bt=t0;bm=ta>za?m1:v(0,0,d.z>0?-1:1);}}
   if(bt<best){best=bt;id=i;bn=bm;}continue;}
  double a=ax>ay?ax:ay;a=a>az?a:az;double e=bx<by?bx:by;e=e<bz?e:bz;
  if(a<e&&a>1e-5&&a<best){best=a;id=i;if(a==ax)bn=v(dx>0?-q->co:q->co,dx>0?-q->si:q->si,0);else if(a==ay)bn=v(dy>0?q->si:-q->si,dy>0?-q->co:q->co,0);else bn=v(0,0,d.z>0?-1:1);}}
 if(d.z<0){double a=(-.3-o.z)/d.z;if(a>1e-5&&a<best){best=a;id=-2;bn=v(0,0,1);}}
 *tt=best;*nn=bn;return id;}
int main(int c,char**a){dark=!strcmp(a[1],"dark");int W=atoi(a[2]),H=atoi(a[3]),spp=atoi(a[4]),r0=atoi(a[5]),r1=atoi(a[6]);
 // then nine colours: desk, walls, their cut edge, base, floor, tape, tape where a Piece does not fit, card, chimney; `mat` lays the model on a cutting mat ruled each 500 mm, `ruler` makes its walls a folding ruler, `mat-ruler` does both
 for(int i=0;i<9;i++)C[i]=hex(strtol(a[7+i],0,16));mat=c>16&&strstr(a[16],"mat");rul=c>16&&strstr(a[16],"ruler");
 double Z=.8,k=.1;
 if(mat||rul)box(-60,-60,-.3,60,60,0,CORK);else box(-.75,-.75,-.3,6.75,5.75,0,CORK);
 if(rul){FILE*f=fopen("ruler.tex","rb");for(int i=0;i<8;i++){int wh[2];fread(wh,4,2,f);tw[i]=wh[0];thh[i]=wh[1];tx[i]=malloc(3*wh[0]*wh[1]);fread(tx[i],3,wh[0]*wh[1],f);}fclose(f);
  // each from the end its print counts from, lapped in turn under and over its neighbours
  double g[8][5]={{4.71,-.21,6.21,-.21,0},{6.21,-.21,6.21,3.21,1},{3.71,3.21,6.21,3.21,0},{3.71,3.21,3.71,5.21,1},{3.21,5.21,3.71,5.21,0},{-.21,5.21,1.59,5.21,0},{-.21,-.21,-.21,5.21,1},{-.21,-.21,3.39,-.21,0}};
  for(int i=0;i<8;i++){double*q=g[i],x=q[2]-q[0],y=q[3]-q[1],L=sqrt(x*x+y*y);b[n++]=(B){v((q[0]+q[2])/2,(q[1]+q[3])/2,.045+.09*q[4]),v(L/2+.21,.21,.045),x/L,y/L,RULER,i};}
 }else{ box(-k,-k,0,3.6,0,Z,BOARD);box(4.5,-k,0,6+k,0,Z,BOARD);box(6,0,0,6+k,3+k,Z,BOARD);box(3.5+k,3,0,6,3+k,Z,BOARD);box(3.5,3,0,3.5+k,5+k,Z,BOARD);
 box(3,5,0,3.5,5+k,Z,BOARD);box(-k,5,0,1.8,5+k,Z,BOARD);box(-k,0,0,0,5,Z,BOARD);}
 leaf(4.5,0.02,.9,92,Z);leaf(3,4.98,.8,-110,Z);leaf(1.8,4.98,.4,-62,Z);
 box(2,2,0,2.5,2.4,Z,DARK);box(1.9,2.4,0,2.6,2.9,.5,BOARD);
 for(int i=0;i<6;i++)box(.4,3.6+i*.2,0,1.4,3.8+i*.2,(i+1)*Z/6,CARD);
 // the Armchair and the Side table where they fit, and the Armchair's outline where it does not
 double x=4.85,y=1.95;box(x+.02,y+.1,.08,x+.78,y+.78,.4,CARD);box(x,y+.08,0,x+.15,y+.8,.6,CARD);box(x+.65,y+.08,0,x+.8,y+.8,.6,CARD);box(x,y+.64,0,x+.8,y+.8,.95,CARD);
 double u=4.1,w=2.2;box(u,w,.5,u+.45,w+.45,.55,CARD);for(int i=0;i<4;i++){double p=u+.02+(i&1)*.37,q=w+.02+(i>>1)*.37;box(p,q,0,p+.04,q+.04,.5,CARD);}
 outline(x,y,x+.8,y+.8,0);outline(u,w,u+.45,w+.45,0);outline(3.7,.65,4.5,1.45,1);
 V look=v(3.05,2.35,.1),dir=nrm(v(.5,-.78,1.08));V eye=add(look,mul(dir,24)),f=mul(dir,-1),rt=nrm(cross(f,v(0,0,1))),up=cross(rt,f);
 double fov=tan(10.2*M_PI/180),as=(double)W/H,sx=.33,sy=.0;V L=nrm(v(-.72,-.25,.8));V sun=dark?v(1.25,1.2,1.12):v(1.42,1.38,1.31),sky=dark?v(.30,.32,.36):v(.52,.545,.585);
 for(int j=r0;j<r1;j++)for(int i=0;i<W;i++){V s=v(0,0,0);S=88172645463325252ull^((unsigned long long)(j*W+i+1)*0x9E3779B97F4A7C15ull);for(int q=0;q<8;q++)rnd();
  for(int q=0;q<spp;q++){double px=((i+rnd())/W*2-1)*as-sx*as,py=1-(j+rnd())/H*2-sy;V o=eye,d=nrm(add(f,add(mul(rt,px*fov),mul(up,py*fov)))),th=v(1,1,1);
   for(int bo=0;bo<4;bo++){double tt;V nn;int id=hitB(o,d,&tt,&nn);if(id==-1){if(bo)s=add(s,had(th,sky));break;}
    V p=add(o,mul(d,tt));int m=id==-2?DESK:b[id].m;th=had(th,albedo(m,p,nn,id<0?b:&b[id]));o=add(p,mul(nn,1e-4));
    V l=nrm(add(L,mul(v(rnd()-.5,rnd()-.5,rnd()-.5),.16)));double cs=dot(l,nn);double t2;V n2;if(cs>0&&hitB(o,l,&t2,&n2)==-1)s=add(s,mul(had(th,sun),cs*.42));
    double r=2*M_PI*rnd(),z=1-2*rnd(),q2=sqrt(1-z*z);d=nrm(add(nn,v(q2*cos(r)*.999,q2*sin(r)*.999,z*.999)));}}
  s=mul(s,1./spp);double o[3]={s.x,s.y,s.z};for(int q=0;q<3;q++){double g=o[q];g=g>.8?.8+.2*(1-exp(-(g-.8)/.2)):g;putchar((int)(255*pow(g,1/2.2)+.5+(rnd()-.5)*.6));}}
 return 0;}
