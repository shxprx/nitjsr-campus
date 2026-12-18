import {distance, closestNode, inside, projectGPS, shortestPath} from './pathfinder.js';

export function walking({graph,places,boundary,screen,frame,request,select,clear}) {
  const $ = id => document.getElementById(id);
  const from=$('fromPlace'),to=$('toPlace'),panel=$('walker'),overlay=$('routeOverlay');
  const gps=$('locate'),notice=$('gpsInfo');
  const stops=places.filter(p=>p.directions && Number.isInteger(p.approach)).sort((a,b)=>a.n.localeCompare(b.n));
  const names=new Map(stops.map(p=>[p.slug,p]));
  const gate='nit-main-gate';
  const current='device';
  let active=false,fix=null,watch=null,epoch=0,route=null,firstFix=false,ageTimer;
  // Device positions are never put into browser storage, network requests or the share URL.
  from.add(new Option('My live location',current));
  for(const p of stops) {
    for(const field of [from,to]) field.add(new Option(p.n+(p.source==='OSM'?'':' ≈'),p.slug));
  }
  function say(message) {
    notice.textContent=message;
    notice.hidden=!message;
    request();
  }
  function stopLocation(message='') {
    ++epoch;clearTimeout(ageTimer);
    if(watch!==null)navigator.geolocation.clearWatch(watch);
    watch=null;fix=null;firstFix=false;
    gps.setAttribute('aria-pressed','false');
    gps.querySelector('span').textContent='Live GPS';
    say(message);
    if(active && from.value===current)calculate(false);
    request();
  }
  function startLocation() {
    if(watch!==null)return;
    if(!window.isSecureContext||!navigator.geolocation){
      stopLocation('Live GPS needs HTTPS and a browser that supports location. Choose a start place instead.');return;
    }
    const key=++epoch;
    firstFix=true;
    gps.setAttribute('aria-pressed','true');
    gps.querySelector('span').textContent='Stop GPS';
    say('Waiting for location permission…');
    function update(pos) {
      if(key!==epoch)return;
      const {latitude,longitude,accuracy}=pos.coords;
      const xy=projectGPS(latitude,longitude);
      const near=closestNode(graph,xy);
      const onCampus=inside(xy,boundary) || near.gap<12;
      const good=Number.isFinite(accuracy)&&accuracy<=60;
      const usable=onCampus&&good&&near.gap<=95;
      fix={xy,accuracy,onCampus,usable,...near};
      say(!onCampus?'Outside the campus map. Choose a campus start point.':
        !good?'GPS accuracy ±'+Math.round(accuracy)+' m. Waiting for a better fix.':
        !usable?'No mapped walking path within 95 m. Choose a starting place.':
        'GPS active · ±'+Math.ceil(accuracy)+' m');
      clearTimeout(ageTimer);
      ageTimer=setTimeout(()=>{if(key===epoch){fix=null;say('Waiting for a fresh GPS position…');if(active&&from.value===current)calculate(false)}},65000);
      if(active&&from.value===current)calculate(firstFix&&usable);
      else if(firstFix&&onCampus&&good&&!active)frame([xy],false);
      if(usable)firstFix=false;
      request();
    }
    function failed(e) {
      if(key!==epoch)return;
      if(e.code===1)stopLocation('Location denied. Allow location in your browser or choose a starting place.');
      else{clearTimeout(ageTimer);fix=null;firstFix=true;say('Position unavailable. Waiting for GPS. You can choose a start place instead.');if(active&&from.value===current)calculate(false)}
    }
    try{watch=navigator.geolocation.watchPosition(update,failed,{enableHighAccuracy:true,maximumAge:5000,timeout:18000})}
    catch(e){stopLocation('Your browser blocked location. Select a campus landmark instead.')}
  }
  gps.onclick=()=>{
    if(watch!==null){stopLocation();return}
    if(active){from.value=current;calculate(false)}
    startLocation();
  };
  window.addEventListener('pagehide',()=>stopLocation());
  const coords=p=>[p.x,p.z,p.y];
  function endNode(p){
    return Array.isArray(p.entrance)&&p.entrance.length===2 ?
      closestNode(graph,projectGPS(...p.entrance)).index : p.approach;
  }
  function gap(p,i) {
    return Math.round(distance(p.entrance?projectGPS(...p.entrance):coords(p),graph[i]));
  }
  function fit() {
    if(route)frame(route.extent,true);
  }
  function calculate(refit=true) {
    const source=names.get(from.value),target=names.get(to.value);
    const trip=$('trip'),note=$('walkNote');
    route=null;
    $('reverseWalk').disabled=!source;
    $('fitPath').disabled=true;
    request();
    if(!target)return;
    if(!source&&!fix?.usable) {
      trip.textContent=watch===null?'Start live GPS or pick a starting place.':'Waiting for a usable campus position…';
      note.textContent='Location stays on this device. You can turn it off with Stop GPS.';
      return;
    }
    const start=source?endNode(source):fix.index,end=endNode(target);
    const result=shortestPath(graph,start,end);
    if(!result){trip.textContent='No connected walking path found.';note.textContent='Try another starting place.';return}
    const line=result.path.map(i=>graph[i]);
    const extent=[...line,coords(target),source?coords(source):fix.xy];
    const offStart=source?gap(source,start):Math.round(fix.gap),offEnd=gap(target,end);
    route={line,extent,source,target};
    const len=Math.round(result.length);
    const duration=Math.max(1,Math.ceil(len/75));
    trip.textContent=len===0?'Both points use the same road access.':(len>=1000?(len/1000).toFixed(2)+' km':len+' m')+'  ·  about '+duration+' min walking';
    const uncertain=[source,target].some(p=>p&&p.source!=='OSM');
    const gaps=[];
    if(offStart>4)gaps.push('starts '+offStart+' m from '+(source?'the first pin':'your position'));
    if(offEnd>4)gaps.push('ends '+offEnd+' m from the destination pin');
    note.textContent='Shortest mapped path'+(gaps.length?' '+gaps.join(' and '):'')+'. '+
      (uncertain?'Approximate pin. ':'')+'Check gates and signs on site.';
    $('fitPath').disabled=false;
    if(refit)fit();
  }
  function show(p) {
    clear();active=true;panel.hidden=false;
    document.body.classList.add('routing');
    const target=names.has(p?.slug)?p.slug:'central-library';
    from.value=fix?.usable?current:target===gate?'central-library':gate;
    to.value=target;
    calculate();
  }
  function close(){
    active=false;route=null;panel.hidden=true;
    document.body.classList.remove('routing');
    request();
  }
  $('closeWalk').onclick=()=>{const target=names.get(to.value);close();if(target)select(target)};
  $('planWalk').onclick=()=>show(null);
  $('fitPath').onclick=fit;
  from.onchange=()=>{if(from.value===current)startLocation();calculate()};
  to.onchange=()=>calculate();
  $('reverseWalk').onclick=()=>{if(from.value!==current){const a=from.value;from.value=to.value;to.value=a;calculate()}};
  const label=(x,y,c,txt)=>'<g transform="translate('+x+' '+y+')"><path d="M-7 -6 L0 1 7 -6" fill="'+c+'"/><circle cy="-16" r="12" stroke="white" stroke-width="2.5" fill="'+c+'"/><text y="-11.7" text-anchor="middle" font-family="Nunito,sans-serif" font-weight="1000" font-size="12" fill="white">'+txt+'</text></g>';
  function draw() {
    let svg='';
    if(active&&route){
      const pts=route.line.map(p=>screen(...p)),a=pts[0],b=pts[pts.length-1];
      const coords=pts.map(([x,y])=>x.toFixed(1)+','+y.toFixed(1)).join(' ');
      for(const [color,width] of [['#18304d88',10],['#ffffff',8],['#145ce4',5]]){
        svg+='<polyline points="'+coords+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round"/>';
      }
      let acc=0;
      for(let i=1;i<pts.length;i++){
        const dx=pts[i][0]-pts[i-1][0],dy=pts[i][1]-pts[i-1][1];
        acc+=Math.hypot(dx,dy);
        if(acc>85&&i<pts.length-3){
          svg+='<path transform="translate('+pts[i].join(' ')+') rotate('+(Math.atan2(dy,dx)*180/Math.PI)+')" d="M-3 -4 2 0 -3 4" fill="none" stroke="#104ec5" stroke-width="5" stroke-linecap="round"/><path transform="translate('+pts[i].join(' ')+') rotate('+(Math.atan2(dy,dx)*180/Math.PI)+')" d="M-3 -4 2 0 -3 4" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"/>';
          acc=0;
        }
      }
      for(const [p,color] of [[route.source,'#135ccc'],[route.target,'#db562e']])if(p){
        const [u,v]=screen(p.x,p.z,p.y);
        svg+='<circle cx="'+u+'" cy="'+v+'" r="5" fill="'+color+'" stroke="white" stroke-width="2"/>';
      }
      if(distance(a,b)>18)svg+=label(...a,'#125bc7','A');
      svg+=label(...b,'#c44624',distance(a,b)>18?'B':'='); 
    }
    if(fix?.onCampus){
      const [x,z]=fix.xy, altitude=graph[fix.index][2]+1.5;
      const [cx,cy]=screen(x,z,altitude);
      const ring=Array.from({length:40},(_,i)=>{const rad=Math.min(200,fix.accuracy),a=i*Math.PI/20;return screen(x+Math.cos(a)*rad,z+Math.sin(a)*rad,altitude).join(',')}).join(' ');
      svg+='<polygon fill="#228cff25" points="'+ring+'" stroke="#166bed80"/><circle cx="'+cx+'" cy="'+cy+'" r="9" fill="#1578f9" stroke="white" stroke-width="3"/>';
    }
    overlay.innerHTML=svg;
  }
  return {show,close,draw,fit,stopLocation,get active(){return active}};
}
