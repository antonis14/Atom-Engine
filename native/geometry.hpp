// Shared arena: bind positions, two joint indices and a weight per vertex,
// then 4x4 transforms in Three.js column-major order. Positions are replaced.
extern "C" int skin(unsigned count,unsigned bones){
 if(!bones||bones>128||count>(capacity-16*bones)/6||!validArena(6*count+16*bones))return 0;
 const float* links=arena+3*count;
 const float* matrices=links+3*count;
 for(unsigned i=0;i<count;i++){
  const float* link=links+i*3;
  if(!(link[2]>=0&&link[2]<=1))return 0;
  for(unsigned k=0;k<2;k++)
   if(!(link[k]>=0&&link[k]<bones)||unsigned(link[k])!=link[k])return 0;
 }
 for(unsigned i=0;i<count;i++){
  float* v=arena+3*i;
  const float* link=links+3*i;
  const float* a=matrices+16*unsigned(link[0]);
  const float* b=matrices+16*unsigned(link[1]);
  float x=v[0],y=v[1],z=v[2];
  for(int k=0;k<3;k++){
   float left=a[k]*x+a[k+4]*y+a[k+8]*z+a[k+12];
   float right=b[k]*x+b[k+4]*y+b[k+8]*z+b[k+12];
   v[k]=mix(left,right,link[2]);
  }
 }
 return 1;
}
static float areaResult;
extern "C" float lastArea(){return areaResult;}
// Indexed triangles after positions. Compute double area using cross product.
extern "C" int inspectTriangles(unsigned vertices,unsigned triangles){
 if(vertices>capacity/3||triangles>capacity/3-vertices||!validArena(3*vertices,1e7f))return -1;
 unsigned degenerate=0;
 float area=0;
 for(unsigned i=0;i<triangles;i++){
  const float* f=arena+3*(vertices+i);
  for(int k=0;k<3;k++)if(!(f[k]>=0&&f[k]<vertices)||unsigned(f[k])!=f[k])return -1;
  const float *a=arena+3*unsigned(f[0]),*b=arena+3*unsigned(f[1]),*c=arena+3*unsigned(f[2]);
  float x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
  float u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
  float length=__builtin_sqrtf(sq(y*w-z*v)+sq(z*u-x*w)+sq(x*v-y*u));
  if(length<=1e-12f)degenerate++;
  area+=.5f*length;
 }
 areaResult=area;
 return degenerate;
}
extern "C" int blendFrame(unsigned count,float t,int mode){
 if(count>capacity/2||!validArena(2*count)||!(t>=0&&t<=1))return 0;
 float weight=ease(t,mode);
 for(unsigned i=0;i<count;i++)arena[i]=mix(arena[i],arena[i+count],weight);
 return 1;
}

// Layout: 3n positions, 3n normals, n tuples of [indices(4),weights(4)], 16b matrices.
// Validate everything before modifying either stream.
extern "C" int skin4(unsigned count,unsigned bones){
 if(!bones||bones>128||count>(capacity-16*bones)/14||!validArena(14*count+16*bones,1e7f))return 0;
 const float* links=arena+6*count;
 const float* matrices=links+8*count;
 static float normal[128][9];
 for(unsigned b=0;b<bones;b++){
   const float* m=matrices+16*b;
   float* N=normal[b];
   for(unsigned c=0;c<3;c++){
     const float *u=m+4*((c+1)%3),*v=m+4*((c+2)%3);
     for(unsigned k=0;k<3;k++)N[c*3+k]=u[(k+1)%3]*v[(k+2)%3]-u[(k+2)%3]*v[(k+1)%3];
   }
   float det=m[0]*N[0]+m[1]*N[1]+m[2]*N[2];
   if(__builtin_fabsf(det)<1e-10f)return 0;
   for(unsigned k=0;k<9;k++)N[k]/=det;
 }
 for(unsigned i=0;i<count;i++){
   const float* l=links+i*8;float total=0;
   for(unsigned j=0;j<4;j++){
     if(l[j]<0||l[j]>=bones||l[j]!=unsigned(l[j])||l[j+4]<0)return 0;
     total+=l[j+4];
   }
   if(!(total>0))return 0;
 }
 for(unsigned i=0;i<count;i++){
   const float* l=links+8*i;
   float *p=arena+3*i,*n=p+3*count;
   float total=l[4]+l[5]+l[6]+l[7];
   float out[3]={},dir[3]={};
   for(unsigned j=0;j<4;j++){
     float w=l[j+4]/total;
     const float *m=matrices+16*unsigned(l[j]),*N=normal[unsigned(l[j])];
     for(unsigned k=0;k<3;k++){
       out[k]+=w*(m[k]*p[0]+m[4+k]*p[1]+m[8+k]*p[2]+m[12+k]);
       dir[k]+=w*(N[k]*n[0]+N[3+k]*n[1]+N[6+k]*n[2]);
     }
   }
   float s=0;for(float d:dir)if(__builtin_fabsf(d)>s)s=__builtin_fabsf(d);
   if(s>0)for(float& d:dir)d/=s;
   float length=__builtin_sqrtf(sq(dir[0])+sq(dir[1])+sq(dir[2]));
   for(int k=0;k<3;k++){p[k]=out[k];n[k]=length?dir[k]/length:0;}
 }
 return 1;
}
