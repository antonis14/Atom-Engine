// Atom. Freestanding C++20, no allocator or operating system dependency.
// Inputs are flat float arrays. JS always verifies their sizes before copying.
constexpr unsigned capacity=1048576;
static float arena[capacity];
#include "navigation.hpp"
static float clamp(float x,float lo,float hi){return x<lo?lo:x>hi?hi:x;}
static float sq(float v){return v*v;}
static float smooth(float a){a=clamp(a,0,1);return a*a*(3-2*a);}
static float mix(float a,float b,float t){return a+(b-a)*t;}
static unsigned hash(unsigned u){
    u^=u>>16;u*=0x7feb352du;u^=u>>15;u*=0x846ca68bu;u^=u>>16;
    return u;
}
static float noise(int x,int y,unsigned seed){
    return float(hash(unsigned(x)*36109+unsigned(y)*98437+seed)&65535u)/32767.5f-1;
}
static bool finite(float x){return __builtin_isfinite(x);}
static bool validArena(unsigned n,float bound=1e12f){
 if(n>capacity)return false;
 for(unsigned i=0;i<n;i++)if(!(arena[i]>=-bound&&arena[i]<=bound))return false;
 return true;
}
static float sample(float x,float y,unsigned seed){
    if(!finite(x)||!finite(y))return 0;
    x=clamp(x,-1e9f,1e9f); y=clamp(y,-1e9f,1e9f);
    int i=(int)__builtin_floorf(x),j=(int)__builtin_floorf(y);
    float u=smooth(x-i),v=smooth(y-j);
    return mix(mix(noise(i,j,seed),noise(i+1,j,seed),u),
               mix(noise(i,j+1,seed),noise(i+1,j+1,seed),u),v);
}
extern "C" {
float* buffer(){return arena;}
unsigned limit(){return capacity;}
float ease(float t,int mode){
    switch(mode){case 1:return smooth(t);case 2:return t<1?0:1;case 3:return t*t;case 4:return 1-sq(1-t);default:return t;}
}
float drive(float value,float goal,float acceleration,float dt){
    float impulse=acceleration*dt;
    return value+clamp(goal-value,-impulse,impulse);
}
// Player movement with coyote time and jump buffering. The caller supplies
// [vx,vy,vz,coyote,jumpBuffer] and reads back the next target velocity.
int move(float x,float z,float speed,float jump,int grounded,int press,float dt,float acceleration){
    float len=__builtin_sqrtf(x*x+z*z);if(len>1){x/=len;z/=len;}
    arena[0]=drive(arena[0],x*speed,acceleration,dt);
    arena[2]=drive(arena[2],z*speed,acceleration,dt);
    arena[3]=grounded?.105f:clamp(arena[3]-dt,0,1);
    arena[4]=press?.14f:clamp(arena[4]-dt,0,1);
    if(arena[3]>0&&arena[4]>0&&arena[1]<.8f){
        arena[1]=jump;arena[3]=arena[4]=0;return 1;
    }return 0;
}
// Position deformation after primitive tessellation. Art uses Y-up.
void shape(unsigned count,float top,float shear,float curve){
    if(count>capacity||count%3)return;
    for(unsigned i=0;i<count;i+=3){
        float y=arena[i+1]+.5f;
        float scale=1+(top-1)*y;
        arena[i]=arena[i]*scale+shear*y+curve*4*y*(1-y);
        arena[i+2]*=scale;
    }
}
void terrain(unsigned count,unsigned seed,int octaves,float freq,float height){
    if(count%3||!validArena(count)||!finite(freq)||!finite(height)||__builtin_fabsf(height)>1e9f||octaves<1)return;
    for(unsigned i=0;i<count;i+=3){
        float x=arena[i],z=arena[i+2],amp=.5f,sum=0,f=freq;
        for(int k=0;k<octaves&&k<9;k++){
            sum+=sample(x*f,z*f,seed+k*1337)*amp;f*=2.05f;amp*=.51f;
        }
        arena[i+1]=sum*height;
    }
}
// P and displacement fields share the same topology. Fields may be vertex
// normals, smoothing offsets, directional drag vectors, or flattening offsets.
unsigned brush(unsigned n,float x,float y,float z,float radius,float strength,float sx,float sy,float sz){
    if(n>capacity/6||!(radius>0)||!finite(radius)||!finite(x)||!finite(y)||!finite(z)||!finite(strength)||!finite(sx)||!finite(sy)||!finite(sz)||__builtin_fabsf(strength)>1e12f||!validArena(n*6))return 0;
    unsigned hits=0;
    for(unsigned i=0;i<3*n;i+=3){
        float d2=sq((arena[i]-x)*sx)+sq((arena[i+1]-y)*sy)+sq((arena[i+2]-z)*sz);
        if(d2>=radius*radius)continue;
        float w=strength*smooth(1-__builtin_sqrtf(d2)/radius);
        for(unsigned j=0;j<3;j++)arena[i+j]+=w*arena[i+3*n+j];
        hits++;
    }
    return hits;
}
}
#include "geometry.hpp"
