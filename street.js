import * as T from './vendor/three.module.min.js';
import {updateURL} from './navigation.js';

// Roads are a graph of eye-level preview points. They do not encode pedestrian access.
export function streetExplorer({renderer,scene,terrain,canvas,roads,leave}) {
  const camera = new T.PerspectiveCamera(67,1,.13,2600);
  camera.layers.enable(1);
  const level = new Map(), ray = new T.Raycaster();
  const panel = document.getElementById('street');
  const turn = document.getElementById('turns');
  const mini = document.getElementById('roadMini');
  const title = document.getElementById('streetTitle');
  const button = document.getElementById('backMap');
  let stop = 0, heading = 0, pitch = .06, place, drag, frame = 0, active = false;
  const direction = (x,z) => Math.atan2(x-roads[stop][0],roads[stop][1]-z);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const targetBearing = () => direction(place.x,place.z);
  // Thin only the illustrative trees that would hide a destination from the road.
  // Keep all real footprints, walls and terrain in both views.
  const trees = scene.children.filter(o=>o.isInstancedMesh).map(o=>[o,o.instanceMatrix.array.slice()]);
  function clearSightLine(restore=false) {
    const [x,z]=roads[stop];
    const dx=place.x-x, dz=place.z-z, dist=Math.hypot(dx,dz)||1;
    for (const [mesh,original] of trees) {
      const active=mesh.instanceMatrix.array;
      active.set(original);
      if (!restore) for (let i=0;i<active.length;i+=16) {
        const u=active[i+12]-x,v=active[i+14]-z;
        const along=(dx*u+dz*v)/dist, across=Math.abs(dx*v-dz*u)/dist;
        if (Math.hypot(u,v)<5 || (along>0 && along<Math.min(48,dist) && across<5+along*.13)) {
          active[i+13]=-80;
        }
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  function altitude(i) {
    if (!level.has(i)) {
      const [x,z]=roads[i];
      ray.set(new T.Vector3(x,200,z),new T.Vector3(0,-1,0));
      level.set(i,ray.intersectObject(terrain,false)[0]?.point.y ?? 0);
    }
    return level.get(i);
  }
  function drawMini(){
    const ctx=mini.getContext('2d');
    const [x,z]=roads[stop];
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,300,300);
    ctx.translate(150,150);
    ctx.scale(1.34,1.34);
    ctx.lineCap='round';
    ctx.beginPath();
    for(const [a,b,edges] of roads) {
      if(Math.abs(x-a)>130 || Math.abs(z-b)>130) continue;
      for(const j of edges) {
        ctx.moveTo(a-x,b-z);ctx.lineTo(roads[j][0]-x,roads[j][1]-z);
      }
    }
    ctx.strokeStyle='#c9bda3';ctx.lineWidth=10;ctx.stroke();
    ctx.strokeStyle='#fffdf2';ctx.lineWidth=6;ctx.stroke();
    ctx.save();ctx.rotate(heading);ctx.beginPath();ctx.moveTo(0,0);
    ctx.arc(0,0,82,-2.17,-.97);ctx.closePath();
    ctx.fillStyle='#20749453';ctx.fill();ctx.restore();
    function marker(x,z,r,c){
      ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
      ctx.lineWidth=2.5;ctx.strokeStyle='white';ctx.stroke();
    }
    let d=Math.min(99,Math.hypot(place.x-x,place.z-z));
    marker(Math.sin(targetBearing())*d,-Math.cos(targetBearing())*d,8,'#e86133');
    marker(0,0,7,'#196389');
    ctx.fillStyle='#15374b';ctx.font='bold 16px sans-serif';ctx.textAlign='center';ctx.fillText('N',0,-88);
  }
  function render() {
    frame = 0;
    if (!active) return;
    const [x,z,neighbors]=roads[stop];
    camera.aspect=canvas.clientWidth/canvas.clientHeight;
    camera.fov=camera.aspect<1?83:65;
    camera.updateProjectionMatrix();
    camera.position.set(x,altitude(stop)+2.18,z);
    camera.rotation.set(pitch,-heading,0,'YXZ');
    renderer.setRenderTarget(null);
    renderer.render(scene,camera);
    drawMini();
    const list=neighbors.map(id=>({id,ang:wrap(direction(...roads[id])-heading)})).sort((a,b)=>a.ang-b.ang);
    for (let i=0;i<list.length;i++){
      const {id,ang}=list[i],b=turn.children[i];
      b.dataset.stop=id;
      b.firstElementChild.style.transform='rotate('+ang+'rad)';
      b.lastElementChild.textContent=Math.round(Math.hypot(roads[id][0]-x,roads[id][1]-z))+' m';
      b.setAttribute('aria-label','Move '+b.lastElementChild.textContent+' along the road, '+Math.round(ang*180/Math.PI)+' degrees from current heading');
    }
    const offset=wrap(targetBearing()-heading);
    document.getElementById('bearing').style.transform='rotate('+offset+'rad)';
    document.getElementById('distance').textContent=Math.round(Math.hypot(place.x-x,place.z-z))+' m to pin · direct';
  }
  const request=()=>{if(!frame)frame=requestAnimationFrame(render)};
  function show(i,face) {
    stop=i;heading=face??targetBearing();pitch=.062;
    clearSightLine();
    turn.replaceChildren();
    for (const n of roads[i][2]) {
      const b=document.createElement('button');
      b.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M12 1 22 22 12 17 2 22Z"/></svg><span></span>';
      b.onclick=()=>move(Number(b.dataset.stop));
      turn.append(b);
    }
    updateURL(place,{stop,heading});
    render();
  }
  function move(i){
    const bearing=direction(...roads[i]);
    show(i,bearing);
  }
  function enter(p,i=p.view,face){
    active=true;place=p;panel.hidden=false;
    title.textContent=p.n;
    document.body.classList.add('street');
    show(i,face);button.focus({preventScroll:true});
  }
  function close(){
    active=false;drag=null;panel.hidden=true;clearSightLine(true);
    document.body.classList.remove('street');
    leave(place);
  }
  button.onclick=close;
  document.getElementById('face').onclick=()=>{heading=targetBearing();pitch=.062;request();updateURL(place,{stop,heading})};
  document.getElementById('restartWalk').onclick=()=>show(place.view);
  function bind(name,handler) {
    canvas.addEventListener(name,e=>{
      if(!active)return;
      e.stopImmediatePropagation();e.preventDefault();handler(e);
    },{capture:true,passive:false});
  }
  bind('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,a:heading,b:pitch,id:e.pointerId}});
  bind('pointermove',e=>{
    if(!drag || drag.id!==e.pointerId)return;
    heading=wrap(drag.a-(e.clientX-drag.x)*.006);
    pitch=Math.max(-1.16,Math.min(1.25,drag.b+(e.clientY-drag.y)*.004));
    request();
  });
  bind('pointerup',()=>{drag=null;updateURL(place,{stop,heading})});
  bind('pointercancel',()=>{drag=null});
  bind('wheel',()=>{});
  document.addEventListener('keydown',e=>{
    if(!active)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape'){close();return}
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      heading=wrap(heading+(e.key==='ArrowLeft'?-.25:.25));request();
    } else {
      const angle=heading+(e.key==='ArrowUp'?0:Math.PI);
      const score=i=>Math.abs(wrap(direction(...roads[i])-angle));
      move([...roads[stop][2]].sort((a,b)=>score(a)-score(b))[0]);
    }
  },true);
  return {enter,get active(){return active},render};
}

