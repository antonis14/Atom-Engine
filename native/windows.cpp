typedef void* HANDLE;
typedef wchar_t WCHAR;
typedef unsigned long DWORD;
typedef long long INT_PTR;
#define MAX_PATH 260
#define GENERIC_READ 0x80000000
#define GENERIC_WRITE 0x40000000
#define FILE_SHARE_READ 1
#define FILE_SHARE_WRITE 2
#define FILE_SHARE_DELETE 4
#define OPEN_EXISTING 3
#define CREATE_NEW 1
#define FILE_END 2
#define MEM_COMMIT 4096
#define MEM_RESERVE 8192
#define PAGE_READWRITE 4
#define FILE_ATTRIBUTE_NORMAL 128
#define SW_SHOWNORMAL 1
#define NULL nullptr
extern "C" {
__declspec(dllimport) DWORD GetModuleFileNameW(HANDLE,WCHAR*,DWORD);
__declspec(dllimport) DWORD GetTempPathW(DWORD,WCHAR*);
__declspec(dllimport) int DeleteFileW(WCHAR*);
__declspec(dllimport) HANDLE CreateFileW(WCHAR*,DWORD,DWORD,void*,DWORD,DWORD,HANDLE);
__declspec(dllimport) DWORD SetFilePointer(HANDLE,long,long*,DWORD);
__declspec(dllimport) int ReadFile(HANDLE,void*,DWORD,DWORD*,void*);
__declspec(dllimport) int WriteFile(HANDLE,void*,DWORD,DWORD*,void*);
__declspec(dllimport) void* VirtualAlloc(void*,unsigned long long,DWORD,DWORD);
__declspec(dllimport) int CloseHandle(HANDLE);
__declspec(dllimport) void ExitProcess(DWORD);
__declspec(dllimport) HANDLE ShellExecuteW(HANDLE,const WCHAR*,WCHAR*,void*,void*,int);
__declspec(dllimport) int GetFileSizeEx(HANDLE,long long*);
__declspec(dllimport) int VirtualFree(void*,unsigned long long,DWORD);
__declspec(dllimport) int BCryptGenRandom(HANDLE,unsigned char*,DWORD,DWORD);
}
static constexpr DWORD footer=12;
static HANDLE invalid(){return (HANDLE)(INT_PTR)-1;}
static WCHAR path[32768],file[MAX_PATH];
static int extract(){
 DWORD length=GetModuleFileNameW(NULL,path,32768);
 if(!length||length>=32768)return 1;
 DWORD base=GetTempPathW(MAX_PATH,file);
 if(!base||base>MAX_PATH-42)return 1;
 HANDLE in=CreateFileW(path,GENERIC_READ,FILE_SHARE_READ,NULL,OPEN_EXISTING,0,NULL);
 if(in==invalid())return 2;
 long long total=0;
 DWORD n=0,r=0;
 char magic[8];
 void* data=NULL;
 int error=3;
 do {
   if(!GetFileSizeEx(in,&total)||total<=footer||total>0x7fffffff)break;
   if(SetFilePointer(in,-long(footer),NULL,FILE_END)==0xffffffff)break;
   if(!ReadFile(in,magic,8,&r,NULL)||r!=8)break;
   bool ok=true;
   for(int i=0;i<8;i++)if(magic[i]!="ATOMHTML"[i])ok=false;
   if(!ok||!ReadFile(in,&n,4,&r,NULL)||r!=4||n<15||n>63000000||n+footer>=total)break;
   if(SetFilePointer(in,-long(n+footer),NULL,FILE_END)==0xffffffff)break;
   data=VirtualAlloc(NULL,n,MEM_COMMIT|MEM_RESERVE,PAGE_READWRITE);
   if(!data||!ReadFile(in,data,n,&r,NULL)||r!=n)break;
   for(int i=0;i<15;i++)if(((char*)data)[i]!="<!doctype html>"[i])ok=false;
   if(!ok)break;
   error=4;
   for(int attempt=0;attempt<16;attempt++){
     unsigned char bytes[16];
     if(BCryptGenRandom(NULL,bytes,16,2)<0)break;
     for(int j=0;j<4;j++)file[base+j]=L"Atom"[j];
     for(int j=0;j<32;j++)file[base+4+j]=L"0123456789abcdef"[(bytes[j/2]>>(4*(j%2)))&15];
     for(int j=0;j<6;j++)file[base+36+j]=L".html"[j];
     HANDLE out=CreateFileW(file,GENERIC_WRITE,0,NULL,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,NULL);
     if(out==invalid())continue;
     bool written=WriteFile(out,data,n,&r,NULL)&&r==n;
     if(CloseHandle(out)&&written)error=0;
     else DeleteFileW(file);
     break;
   }
 } while(false);
 if(data)VirtualFree(data,0,0x8000);
 CloseHandle(in);
 return error;
}
extern "C" void start(){
 int result=extract();
 if(!result&&(INT_PTR)ShellExecuteW(NULL,L"open",file,NULL,NULL,SW_SHOWNORMAL)<=32){
   DeleteFileW(file);
   result=5;
 }
 ExitProcess(result);
}
