// Atom navigation. Each call consumes a row-major collision grid in arena.
// Non-zero cells are occupied. Returns the indices from start to the closest
// reachable cell to goal. Edges that cut across a blocked corner are rejected.
// Bounded storage keeps search allocations independent of the frame rate.
namespace nav {
constexpr int MaxWidth=128, MaxCells=MaxWidth*MaxWidth;
static int parent[MaxCells], cost[MaxCells], priority[MaxCells], slot[MaxCells], heap[MaxCells];
static int size, width, height, goal;
static int abs(int a) {return a<0?-a:a;}
static int distance(int index) {
    const int dx=abs(index%width-goal%width), dy=abs(index/width-goal/width);
    return 10*(dx+dy)-6*(dx<dy?dx:dy);
}
static bool earlier(int a,int b) {
    return priority[a]<priority[b] || (priority[a]==priority[b] && cost[a]>cost[b]);
}
static void place(int i,int cell) {heap[i]=cell;slot[cell]=i;}
static void rise(int cell) {
    int i=slot[cell]<0 ? size++ : slot[cell];
    while(i>0) {
        int j=(i-1)/2;
        if(!earlier(cell,heap[j]))break;
        place(i,heap[j]);i=j;
    }
    place(i,cell);
}
static int pop() {
    const int cell=heap[0], last=heap[--size];
    if(size) {
        int i=0;
        while(i*2+1<size){
            int j=i*2+1;
            if(j+1<size&&earlier(heap[j+1],heap[j]))j++;
            if(!earlier(heap[j],last))break;
            place(i,heap[j]);i=j;
        }
        place(i,last);
    }
    slot[cell]=-2;
    return cell;
}
}
extern "C" int route(int w,int h,int start,int end) {
    using namespace nav;
    if(w<1||h<1||w>MaxWidth||h>MaxWidth||start<0||end<0||start>=w*h||end>=w*h)return 0;
    width=w;height=h;goal=end;size=0;
    for(int i=0;i<w*h;i++)slot[i]=arena[i]!=0?-3:-1;
    parent[start]=-1;cost[start]=0;priority[start]=distance(start);
    rise(start);
    int best=start,hBest=distance(start);
    while(size>0) {
        const int cell=pop(),x=cell%w,y=cell/w;
        const int heuristic=distance(cell);
        if(heuristic<hBest){hBest=heuristic;best=cell;}
        if(cell==goal)break;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++) {
            if((!i&&!j)||x+i<0||x+i>=w||y+j<0||y+j>=h)continue;
            int nb=cell+j*w+i;
            if(slot[nb]<=-2)continue;
            if(i&&j&&(slot[cell+i]==-3||slot[cell+j*w]==-3))continue;
            int value=cost[cell]+(i&&j?14:10);
            if(slot[nb]>=0&&value>=cost[nb])continue;
            cost[nb]=value;priority[nb]=value+distance(nb);parent[nb]=cell;
            rise(nb);
        }
    }
    int count=0;
    for(int cell=best;cell>=0;cell=parent[cell])count++;
    int j=count;
    for(int cell=best;cell>=0;cell=parent[cell])arena[--j]=float(cell);
    return count;
}
