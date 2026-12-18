// Coordinates are metres east and south of the campus origin.
// Edges in walk.json are undirected. Each node stores [east, south, altitude, neighbours].
export const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
export const projectGPS = (latitude,longitude) => [(longitude-86.147)*102694.9,(22.7755-latitude)*110742.2];
export function closestNode(graph, point) {
  let gap=Infinity, index=-1;
  for(let i=0;i<graph.length;i++){
    const d=distance(graph[i],point);
    if(d<gap){index=i;gap=d}
  }
  return {index,gap};
}
export function inside(point,polygon) {
  const [x,z]=point;
  let odd=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [ax,az]=polygon[i], [bx,bz]=polygon[j];
    if((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax)odd=!odd;
  }
  return odd;
}
// A* with a straight-line lower bound and actual mapped segment lengths.
export function shortestPath(graph,start,goal) {
  if(!graph[start]||!graph[goal]) return null;
  const cost=new Float64Array(graph.length).fill(Infinity);
  const parent=new Int32Array(graph.length).fill(-1);
  const score=new Float64Array(graph.length);
  const queue=new Set([start]);
  cost[start]=0;
  while(queue.size) {
    let u=-1;
    for(const id of queue) if(u===-1||score[id]<score[u])u=id;
    if(u===goal){
      const path=[];
      for(let i=u;i>=0;i=parent[i])path.push(i);
      return {path:path.reverse(),length:cost[u]};
    }
    queue.delete(u);
    for(const v of graph[u][3]){
      const next=cost[u]+distance(graph[u],graph[v]);
      if(next>=cost[v])continue;
      cost[v]=next;parent[v]=u;
      score[v]=next+distance(graph[v],graph[goal]);
      queue.add(v);
    }
  }
  return null;
}
