// Atom native behaviour, compiled as a freestanding C++20 scene module.
// No DOM, I/O, host filesystem or network access. Functions are linked by the player.
#pragma once
namespace atom {
struct Vec3 { float x=0,y=0,z=0; };
using Id=int;
inline constexpr Id none=-1;
#define API(n) __attribute__((import_module("atom"), import_name(n)))
extern "C" {
 API("ray") Id _ray(float,float,float,float,float,float,float,int);
 API("get") float _get(Id,int);
 API("find") Id _find(const char*,int,int);
 API("key") int _key(const char*,int);
 API("cmd") void _cmd(int,Id,float,float,float,const char*,const char*);
}
#undef API
inline float time=0,dt=0;
inline int count=0,score=0;
inline Id player=none;
inline Id object(const char* name){return _find(name,0,0);}
inline Id tagged(const char* tag,int nth=0){return _find(tag,1,nth);}
inline bool key(const char* code){return _key(code,0);}
inline bool hit(const char* code){return _key(code,1);}
inline Vec3 position(Id o){return {_get(o,0),_get(o,1),_get(o,2)};}
inline Vec3 velocity(Id o){return {_get(o,3),_get(o,4),_get(o,5)};}
// Closest intersection with the scene snapshot's world-space bounding boxes.
inline Id raycast(Vec3 origin,Vec3 direction,float range=1000,Id ignore=none){
 return _ray(origin.x,origin.y,origin.z,direction.x,direction.y,direction.z,range,ignore);
}
inline Vec3 getRotation(Id o){return {_get(o,6),_get(o,7),_get(o,8)};}
inline Vec3 getScale(Id o){return {_get(o,9),_get(o,10),_get(o,11)};}
inline unsigned getColor(Id o){return unsigned(_get(o,12));}
inline bool onKey(const char* code){return hit(code);}
inline float lerp(float a,float b,float t){return a+(b-a)*t;}
inline float distance(Vec3 a,Vec3 b){float x=a.x-b.x,y=a.y-b.y,z=a.z-b.z;return __builtin_sqrtf(x*x+y*y+z*z);}
inline float distance(Id a,Id b){return distance(position(a),position(b));}
inline void position(Id o,float x,float y,float z=0){_cmd(0,o,x,y,z,0,0);}
inline void velocity(Id o,float x,float y,float z=0){_cmd(1,o,x,y,z,0,0);}
inline void move(Id o,float x,float y=0,float z=0){_cmd(2,o,x,y,z,0,0);}
inline void rotate(Id o,float x,float y,float z=0){_cmd(3,o,x,y,z,0,0);}
inline void scale(Id o,float x,float y,float z){_cmd(4,o,x,y,z,0,0);}
inline void impulse(Id o,float x,float y,float z=0){_cmd(5,o,x,y,z,0,0);}
inline void effect(Id o,const char* fx){_cmd(6,o,0,0,0,fx,0);}
inline void color(Id o,const char* hex){_cmd(7,o,0,0,0,hex,0);}
inline void animate(Id o,const char* name){_cmd(8,o,0,0,0,name,0);}
inline void destroy(Id o){_cmd(9,o,0,0,0,0,0);}
inline void playSound(const char* name){_cmd(10,none,0,0,0,name,0);}
inline void hud(const char* text,float seconds=2){_cmd(11,none,seconds,0,0,text,0);}
inline void log(const char* text){_cmd(12,none,0,0,0,text,0);}
inline void addScore(int amount=1){_cmd(13,none,amount,0,0,0,0);}
inline void win(const char* text="Você venceu!"){_cmd(14,none,0,0,0,text,0);}
inline void lose(const char* text="Fim de jogo"){_cmd(15,none,0,0,0,text,0);}
inline void scene(const char* name){_cmd(16,none,0,0,0,name,0);}
inline void spawn(const char* type,float x,float y,float z=0,const char* hex="#f79742"){_cmd(17,none,x,y,z,type,hex);}
}
#ifndef ATOM_EXPLICIT_NAMESPACE
using namespace atom;
#endif
