// One seed tuple per particle. CPU position attribute is the initial framing sample.
export const particleVertex = `
#include <fog_pars_vertex>
attribute vec3 seedA,seedB;
attribute vec2 slot;
uniform int type;
uniform bool planar,customColor;
uniform float pixels,t,width,factor,life,gravity,endScale;
uniform vec3 wind,baseTint,endTint;
varying vec4 col;
void main(){
 float age=seedA.x,a=seedA.y,b=seedA.z,c=seedB.x,d=seedB.y,e=seedB.z;
 float u=fract(age+t*(.56+b*.73)),r=width*c;
 float x=0.,y=0.,z=0.,sz=.09,opacity=sin(u*3.14159265);
 vec3 color=mix(baseTint,endTint,u);
 if(type==1){
  bool spark=mod(slot.x,7.)==0.;
  r=(.06+.33*sqrt(c))*width*(1.-u*.86);
  x=sin(a)*r+sin(t*5.-u*5.)*u*.117;z=cos(a)*r;
  y=.05+u*(spark?2.15:1.44)*(.61+e*.6);
  sz=spark?.047+e*.038:(.67+.17*d)*(1.-u*.84);
  if(!spark)opacity=min(1.,u*15.+.3)*(1.-u*u)*.94;
  color=spark?baseTint:mix(baseTint,endTint,min(1.,u*1.5+c*.19));
 }else if(type==7){
  r=(.3+b)*u*width*1.77;x=cos(a)*r;z=sin(a)*r;y=4.*u*(1.-u)*(.55+c*1.7);sz=.09*(1.-u)+.035;
 }else if(type==5){
  a+=t*2.2+u*1.6;r=(.5+b*.44)*width;x=sin(a)*r;z=cos(a)*r;y=u*2.5-.48+sin(a*2.)*.19;sz=.115+.14*e;
 }else if(type==2||type==8){
  if(type==2)u=fract(t*1.95+age);
  x=(b-.5)*width*7.+sin(t*2.+e*8.)*.18;z=(d-.5)*width*5.;y=4.5-u*4.5;
  sz=type==2?.29:.065+.122*c;opacity=min(1.,min(4.*u,5.*(1.-u)))*.95;
 }else if(type==6||type==10){
  r=width*(.25+u)*(c+.23);x=sin(a+t)*r+u*.48;z=cos(a+t)*r;y=u*(type==6?2.4:.39);sz=.47+u*.95;opacity*=.27;
 }else if(type==11){
  u=fract(t*.78);r=(1.-pow(1.-u,4.))*width*(.6+1.5*e);x=cos(a)*r;z=sin(a)*r;
  y=r*(b*1.69-.22)+u*(.56-1.47*u);sz=.12+(1.-u)*d*.51;opacity=pow(1.-u,1.5);
 }else if(type==12){
  x=width*(cos(a+t*.4)*1.78+c-.5);y=.9+.85*sin(a+t)+e;z=width*sin(t+b*18.);sz=.1+.09*e;opacity=.38+.61*opacity;
 }else if(type==3){
  x=sin(a+u)*r;z=cos(a+u)*r;y=u*(2.+d);sz=.1+.42*b;opacity*=.86;
 }else if(type==4){
  x=(e-.5)*width*4.+sin(u*9.)*.11;z=(b-.5)*2.;y=3.1-u*3.1;sz=.165;
  if(!customColor)color=.2+.75*clamp(abs(fract(c+vec3(0.,.66667,.33333))*6.-3.)-1.,0.,1.);
 }else if(type==9){
  u=slot.y;y=2.55*u;x=width*(.14*sin(floor(t*14.)+u*13.)+.075*sin(u*28.+floor(t*13.)));
  z=.07*c;sz=.16;opacity=.3+.7*pow(abs(cos(t*12.)),2.);
 }
 float seconds=type==9?0.:u*life;
 vec3 p=(vec3(x,y,z)+wind*seconds-vec3(0.,.5*gravity*seconds*seconds,0.))*factor;
 if(planar)p.z=.16;
 vec4 mvPosition=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*mvPosition;
 float sc=projectionMatrix[1][1]*pixels;
 if(projectionMatrix[2][3]<0.)sc/=max(.1,-mvPosition.z);
 gl_PointSize=clamp(sz*mix(1.,endScale,u)*factor*sc,1.4,196.);
 col=vec4(color,opacity);
 #include <fog_vertex>
}`
