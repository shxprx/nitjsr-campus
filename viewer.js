import * as T from './vendor/three.module.min.js';
import {addActions, readPlace, updateURL} from './navigation.js';
import {walking} from './walk.js';
import {streetExplorer} from './street.js';

async function resource(path) {
  const response = await fetch('./' + path);
  if (!response.ok) throw Error('Cannot load ' + path);
  return response;
}
async function loadData() {
  const get = path => resource('data/' + path + '.json').then(r => r.json());
  return Promise.all([get('places'),get('boundary'),get('roads'),get('walk')]);
}
async function start() {
const [places, boundary, roads, graph] = await loadData();
let street, terrain, walker;
const initial = readPlace(places, roads);

const $=s=>document.getElementById(s), canvas=$('world'), tags=$('tags');
const icons={
 search:'<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
 down:'<path d="m6 9 6 6 6-6"/>',plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
 plan:'<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15M15 6v15"/>',
 label:'<path d="m3 4 9-1 9 9-9 9-9-9z"/><circle cx="8" cy="8" r="1.4"/>',
 fit:'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="3"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
 close:'<path d="m5 5 14 14M19 5 5 19"/>',
 campus:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
 academic:'<path d="m2 9 10-6 10 6zM4 18h16M2 21h20M6 9v9m4-9v9m4-9v9m4-9v9"/>',
 hostel:'<path d="M4 21V4h11v17M15 9h5v12M2 21h20M7 8h1m3 0h1M7 12h1m3 0h1M8 21v-5h3v5"/>',
 sports:'<circle cx="12" cy="12" r="9.4"/><path d="M3 12h18M12 3v18M5 5c6 3 6 11 0 14M19 5c-6 3-6 11 0 14"/>',
 gate:'<path d="M3 21V5h18v16M3 9h18M7 9v12m10-12v12M2 21h6m8 0h6M6 3h12"/>',
 pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>'
};
const icon=i=>'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">'+icons[i]+'</svg>';
for(const e of document.querySelectorAll('[data-i]'))e.innerHTML=icon(e.dataset.i);
const ink={Academics:'#2c80a7',Hostels:'#d96c3f',Sports:'#4e9660',Food:'#ca4d53',Campus:'#8260ac',Outdoors:'#239c8b'};
const names=new Map(places.map(p=>[p.id,p]));
const PI=Math.PI, sin=Math.sin,cos=Math.cos,clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
let renderer, scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,9000), ready=false;
const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),-6),pickable=[],taglist=[];
let W=innerWidth,H=innerHeight,small=W<690,scale,selected=null,labels=true,preset=0,animation,frame=0;
const state={x:0,z:0,y:6,a:.57,e:.66,span:1130};
const presets=[['Campus','campus'],['Academics','academic',-232,-137,493,2.67,.68,16,500],['Hostels','hostel',-235,310,450,-.32,.72,6,650],['Sports','sports',-430,76,296,.45,.7,14,355],['Main gate','gate',824,-146,46,-.97,.27,16,72]];
function bounds(a,e,pts=boundary){
 let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
 for(let [x,z] of pts){
  let u=x*cos(a)-z*sin(a),v=x*sin(a)+z*cos(a);
  l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v)
 }
 let u=(l+r)/2,v=(t+b)/2,span=Math.max((r-l+45)/(W/H*(small?.87:.90)),((b-t)*sin(e)+56*cos(e))/(small?.615:.758));
 return {x:u*cos(a)+v*sin(a),z:-u*sin(a)+v*cos(a)-span*(small?.012:.005),y:4,a,e,span}
}
function pending(){if(!frame)frame=requestAnimationFrame(render)}
function fly(q,ms=720){
 let start={...state},goal={...state,...q};
 goal.a=start.a+Math.atan2(sin(goal.a-start.a),cos(goal.a-start.a));
 goal.span=clamp(goal.span,34,Math.max(3600,H/W*2200));
 if(!ms||matchMedia('(prefers-reduced-motion: reduce)').matches){Object.assign(state,goal);animation=null}
 else animation={start,goal,t:performance.now(),ms};
 pending()
}
function view(i,ms=720){
 if(walker?.active)walker.close();preset=i;clearSelection();hideMenu();updateNav();
 if(!i){fly(bounds(small?1.16:.56,small?1.10:.595),ms);return}
 let [,,x,z,span,a,e,y,wide]=presets[i];
 fly({x,z,span:Math.max(span,wide*H/W),a,e,y},ms)
}
function updateNav(){
 [...$('views').children].forEach((el,i)=>el.setAttribute('aria-pressed',preset===i))
}
function resize(){
 W=innerWidth;H=innerHeight;small=W<690;
 if(renderer){renderer.setPixelRatio(Math.min(devicePixelRatio*(W<1500?1.2:1.05),small?1.55:1.85));renderer.setSize(W,H,false);sizeInk()}
 if(street?.active){street.render();return}
 if(walker?.active){walker.fit();pending();return}
 if(preset!==null)view(preset,0);else if(selected)focus(selected,0);pending()
}
function setCam(){
 let {x,z,y,a,e,span}=state,u=span*W/(H*2);
 camera.left=-u;camera.right=u;camera.top=span/2;camera.bottom=-span/2;
 camera.position.set(x+3500*sin(a)*cos(e),y+3500*sin(e),z+3500*cos(a)*cos(e));
 camera.lookAt(x,y,z);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 scale=H/span;
}
function render(now){
 frame=0;
 if(animation){
  let {start,goal,t,ms}=animation,f=clamp((now-t)/ms,0,1),s=f*f*(3-2*f);
  for(let k in state)state[k]=start[k]+(goal[k]-start[k])*s;
  state.span=Math.exp(Math.log(start.span)*(1-s)+Math.log(goal.span)*s);
  if(f<1)pending();else animation=null
 }
 if(!ready||street?.active)return;
 setCam();paint();drawLabels();walker?.draw();
 document.body.classList.toggle('closeup',state.span<850||preset===4||!!selected);
 $('needle').style.transform='rotate('+state.a+'rad)';$('top').setAttribute('aria-pressed',state.e>1.55);
 $('ghost').style.opacity=String(clamp((state.span-500)/400,0,1));
 let len=[1,2,5,10,20,25,50,100,200,250,500,1000].filter(x=>x*scale<(small?75:104)).pop()||1;
 $('ruler').style.width=(len*scale)+'px';$('scale').firstElementChild.textContent=len+' m'
}
function point(x,y,z){return new T.Vector3(x,y,z).project(camera)}
function drawLabels(){
 if(!labels||walker?.active)return;
 let pos=[],taken=[],span=state.span,cap=small?6:span>850?11:13, sel=selected;
 let ui=[$('walkTools'),$('gpsInfo'),$('finder').firstElementChild,$('brand'),$('north'),$('tools'),$('views'),$('detail'),$('credits'),$('scale'),$('hints')];
 for(let e of ui){let b=e.getBoundingClientRect();if(b.width>0)taken.push([b.left-6,b.top-6,b.right+6,b.bottom+6])}
 const hit=(v,z)=>v[0]<z[2]&&v[2]>z[0]&&v[1]<z[3]&&v[3]>z[1];
 for(let o of taglist){
  let p=o.p,f=sel===p, v=point(p.x,p.y,p.z);
  o.el.hidden=true;
  if(v.x < -1.04 || v.x>1.04||v.y < -1.05||v.y>1.08)continue;
  if(!f&&((span>850&&p.p<42)||(span>500&&p.p<19)||(sel&&span<280&&p.p<24)))continue;
  if(!f&&sel&&Math.hypot(p.x-sel.x,p.z-sel.z)<span*.235)continue;
  pos.push({...o,f,x:(v.x+1)*W/2,y:(1-v.y)*H/2})
 }
 pos.sort((a,b)=>Number(b.f)-Number(a.f)||b.p.p-a.p.p);
 let n=0;
 for(let {p,el,f,x,y,w,h} of pos){
  if(n>=cap)break;
  let stem=f?34:span>800?18:24;
  if(f){w+=17;h+=5}
  let r=[x-w/2-5,y-stem-h-5,x+w/2+5,y+5];
  if(r[0]<4||r[2]>W-4||r[1]<3||r[3]>H-10||taken.some(b=>hit(r,b)))continue;
  taken.push(r);n++;
  el.style.left=Math.round(x)+'px';el.style.top=Math.round(y)+'px';el.style.setProperty('--stem',stem+'px');el.classList.toggle('chosen',f);el.hidden=false
 }
}
function addLabels(){
 for(let p of places){
  let el=document.createElement('button');el.className='pin';el.style.setProperty('--dot',ink[p.g]);el.title=p.n;
  el.innerHTML='<span class="dot"></span>'+p.short+(p.source!=='OSM'?'<em>≈</em>':'');
  el.onclick=()=>focus(p);tags.appendChild(el);taglist.push({el,p})
 }
 for(let o of taglist){o.w=o.el.offsetWidth;o.h=o.el.offsetHeight;o.el.hidden=true}
}
function clearSelection(){
 if(selected)updateURL(null);
 selected=null;$('detail').hidden=true;$('hints').hidden=false;
}
function focus(p,ms=750){
 if(walker?.active)walker.close();hideMenu();selected=p;preset=null;updateNav();
 let s=$('detail');s.hidden=false;$('hints').hidden=true;
 s.style.setProperty('--dot',ink[p.g]);
 let note=p.note, confidence=p.source==='OSM'?'Mapped location':p.source==='Inferred'?'Unconfirmed site':'Approximate';
 s.innerHTML='<button class="x" aria-label="Close place">'+icon('close')+'</button><div class="kicker">'+p.g+'</div><h2>'+p.n+'</h2><p>'+note+'</p><div class="row">'+(p.floors?'<span class="pill">'+p.floors+(p.floors===1?' storey':' storeys')+'</span>':'')+'<span class="pill '+(p.source==='OSM'?'':'warn')+'">'+confidence+'</span></div><span class="loc">'+icon('pin')+p.ll[0].toFixed(5)+'° N &nbsp; '+p.ll[1].toFixed(5)+'° E</span>';
 addActions(s,p,()=>{walker.stopLocation();street.enter(p)},()=>walker.show(p));
 updateURL(p);
 s.scrollTop=0;
 s.firstChild.onclick=()=>{clearSelection();pending()};
 let a=p.id==='gate'?-.97:(p.angle??.52),e=p.id==='gate'?.27:p.id==='r13902179'?.39:p.g==='Sports'||p.g==='Outdoors'?.9:.52;
 let span=Math.max(p.r*.75,p.r*H/W*(small?1.35:1.08)),u=small?0:-span*.08,v=small?span*.086/sin(e):0;
 if(p.id==='gate'){fly({x:824,z:-146,a,e,y:16,span:Math.max(46,67*H/W)},ms);return}
 fly({x:p.x+u*cos(a)+v*sin(a),z:p.z-u*sin(a)+v*cos(a),a,e,y:p.y-(p.floors?p.floors*1.65:3),span},ms)
}
function pointerRay(x,y){
 ray.setFromCamera(new T.Vector2(x/W*2-1,1-y/H*2),camera);return ray
}
function clickPlace(x,y){if(walker?.active)return;
 let obj=pointerRay(x,y).intersectObjects(pickable,false)[0];
 let p=obj&&names.get(obj.object.userData.placeId);
 if(!p){
  let d=23;
  for(let item of places){let v=point(item.x,item.y,item.z),dist=Math.hypot((v.x+1)*W/2-x,(1-v.y)*H/2-y);
   if(dist<d){d=dist;p=item}}
 }
 if(p)focus(p);else{clearSelection();pending()}
}
function pan(dx,dy){
 let {a,e}=state,du=-dx/scale,dv=-dy/scale/Math.max(.23,sin(e));
 state.x=clamp(state.x+du*cos(a)+dv*sin(a),-760,990);
 state.z=clamp(state.z-du*sin(a)+dv*cos(a),-805,765)
}
function manual(){animation=null;preset=null;updateNav();pending()}
function zoom(by,x=W/2,y=H/2){
 manual();let old=state.span;state.span=clamp(old*by,32,Math.max(3400,H/W*2200));
 pan((x-W/2)*(state.span/old-1),(y-H/2)*(state.span/old-1));scale=H/state.span
}
const fingers=new Map();let startPt,dragged=false,dist0,avg0;
function pair(){let [a,b]=[...fingers.values()];return [Math.hypot(a.x-b.x,a.y-b.y),{x:(a.x+b.x)/2,y:(a.y+b.y)/2}]}
canvas.onpointerdown=e=>{
 if(!ready||street?.active)return;hideMenu();canvas.setPointerCapture(e.pointerId);
 let p={x:e.clientX,y:e.clientY};fingers.set(e.pointerId,p);
 if(fingers.size===1){startPt=p;dragged=false}
 else if(fingers.size===2){dragged=true;[dist0,avg0]=pair()}
};
canvas.onpointermove=e=>{
 let p=fingers.get(e.pointerId);if(!p)return;let x=e.clientX,y=e.clientY;fingers.set(e.pointerId,{x,y});
 if(fingers.size===2){
  let [dist,avg]=pair();zoom(dist0/Math.max(dist,1),avg.x,avg.y);pan(avg.x-avg0.x,avg.y-avg0.y);dist0=dist;avg0=avg;return
 }
 if(!dragged&&Math.hypot(x-startPt.x,y-startPt.y)<4)return;dragged=true;manual();
 if(e.shiftKey||e.buttons!==1||state.e>1.56){pan(x-p.x,y-p.y)}
 else{state.a-=(x-p.x)*.0062;state.e=clamp(state.e+(y-p.y)*.005,.122,1.53)}
};
canvas.onpointerup=e=>{if(fingers.has(e.pointerId)&&!dragged&&e.button===0)clickPlace(e.clientX,e.clientY);fingers.delete(e.pointerId)};
canvas.onpointercancel=e=>fingers.delete(e.pointerId);canvas.oncontextmenu=e=>e.preventDefault();
canvas.addEventListener('wheel',e=>{e.preventDefault();if(ready)zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?18:1)*.0012,-.55,.55)),e.clientX,e.clientY)},{passive:false});
$('plus').onclick=()=>zoom(.72);$('minus').onclick=()=>zoom(1.38);$('home').onclick=()=>view(0);
$('top').onclick=()=>{let e=state.e>1.55?.675:PI/2-.0001;
 if(preset===0)fly(bounds(e>1.55?0:small?1.16:.56,e));
 else fly({a:e>1.55?0:.56,e})};
$('north').onclick=()=>{if(preset===0)fly(bounds(0,state.e));else fly({a:0})};
$('showlabels').onclick=()=>{labels=!labels;tags.hidden=!labels;$('showlabels').setAttribute('aria-pressed',labels);pending()};
for(let [i,[name,symbol]] of presets.entries()){
 let button=document.createElement('button');button.innerHTML=icon(symbol)+name;button.onclick=()=>view(i);$('views').appendChild(button)
}
const query=$('query'),menu=$('menu');let cat='All';
function hideMenu(){
 menu.hidden=true;query.value='';query.blur();$('reveal').setAttribute('aria-expanded','false');$('reveal').innerHTML=icon('down')
}
function openMenu(){cat='All';menu.hidden=false;$('reveal').setAttribute('aria-expanded','true');$('reveal').innerHTML=icon('close');filter()}
function filter(){
 $('cats').innerHTML='';
 for(let g of ['All',...Object.keys(ink)]){
  let b=document.createElement('button');b.textContent=g;if(cat===g)b.className='on';b.onclick=()=>{cat=g;filter()};$('cats').appendChild(b)
 }
 let r=$('results');r.innerHTML='';let keyword=query.value.toLowerCase().trim(),filtered=places.filter(p=>(cat==='All'||p.g===cat)&&[p.n,p.short,p.note,p.g,...(p.aliases || []),p.id==='r13902179'?'djl hc djlhc lhc new building lecture hall complex':'',p.id==='517536774'?'main building admin':'',p.id==='r5374575'?'RLB girls hostel':''].join(' ').toLowerCase().includes(keyword));
 filtered.sort((a,b)=>Number(!a.n.toLowerCase().startsWith(keyword))-Number(!b.n.toLowerCase().startsWith(keyword))||b.p-a.p);
 for(let p of filtered){
  let b=document.createElement('button');b.className='result';b.style.setProperty('--dot',ink[p.g]);
  b.innerHTML='<span class="dot"></span><span>'+p.n+'<small>'+p.g+(p.source==='OSM'?'':' · approximate')+'</small></span>';
  b.onclick=()=>focus(p);r.appendChild(b)
 }
 if(!filtered.length)r.innerHTML='<div class="empty">No matching place in this model.</div>';r.scrollTop=0
}
query.onfocus=openMenu;query.oninput=filter;query.onkeydown=e=>{if(e.key==='Enter')$('results').querySelector('button')?.click();if(e.key==='ArrowDown'){$('results').querySelector('button')?.focus();e.preventDefault()}};
$('reveal').onclick=()=>{if(menu.hidden)query.focus();else hideMenu()};
document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!$('finder').contains(e.target))hideMenu()});
$('credits').onclick=()=>$('notes').showModal();$('notes').querySelector('.x').onclick=()=>$('notes').close();
document.addEventListener('keydown',e=>{
 if($('notes').open||e.target.tagName==='SELECT')return;
 if(walker?.active&&e.key==='Escape'){view(0);return}
 if(e.key==='Escape'){if(!menu.hidden)hideMenu();else clearSelection();pending();return}
 if(e.target===query||!ready)return;
 if(e.key==='/'){e.preventDefault();query.focus();return}
 if(e.key==='Home')view(0);if(e.key==='+'||e.key==='=')zoom(.8);if(e.key==='-')zoom(1.25);
 const a={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,60],ArrowDown:[0,-60]}[e.key];
 if(a){e.preventDefault();manual();pan(...a)}
});
async function unpack(id) {
 if (id==='mapdata') return (await resource('data/campus.geojson')).arrayBuffer();
 const compressed = await (await resource('assets/campus.bin')).arrayBuffer();
 return new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
$('getdata').onclick=async()=>{
 let b=await unpack('mapdata'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([b],{type:'application/geo+json'}));a.download='NIT-Jamshedpur.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
};
function shade(id,tex){
 return new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{atlas:{value:tex}},defines:{TYPE:id},
  vertexShader:`
  varying vec3 location;varying vec3 pigment;varying vec2 u;
  #if TYPE != 1
  attribute vec4 color;
  #endif
  void main(){
    vec4 p=vec4(position,1.);
    #ifdef USE_INSTANCING
    p=instanceMatrix*p;
    #endif
    #if TYPE != 1
    pigment=color.rgb;
    #endif
    u=uv;location=p.xyz;
    gl_Position=projectionMatrix*modelViewMatrix*p;
  }`,
  fragmentShader:`
  uniform sampler2D atlas;
  varying vec3 location;varying vec3 pigment;varying vec2 u;
  void main(){
   vec3 n=normalize(cross(dFdx(location),dFdy(location)));
   vec3 sun=normalize(vec3(-.64,1.,-.37));
   float lam=dot(n,sun);
   vec3 c=pigment;
   #if TYPE == 1
    c=texture2D(atlas,u).rgb;
    c*=.965+.135*(lam-.68);
   #elif TYPE == 2
    float light=lam>.64?1.14:lam>.19?1.:lam>-.23?.84:.67;
    c*=mix(vec3(.68,.85,1.11),vec3(1.04,1.035,.95),smoothstep(-.57,.74,lam))*light;
   #else
    float sunband=lam>.59?1.02:lam>.28?.93:lam>-.05?.79:lam>-.45?.67:.54;
    c*=mix(vec3(.75,.88,1.09),vec3(1.05,1.02,.98),smoothstep(-.52,.76,lam))*sunband;
   #endif
   if (gl_FragCoord.w < 0.9999 || gl_FragCoord.w > 1.0001) {
     c=mix(c,vec3(.61,.85,.95),.58*smoothstep(65.,640.,distance(location,cameraPosition)));
   } else c=mix(c,vec3(.63,.86,.96),.135*smoothstep(.388,.49,gl_FragCoord.z));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`
 })
}
const paper=new T.Scene(),pcam=new T.OrthographicCamera(-1,1,1,-1,0,1);
let rt,fx;
function sizeInk(){
 const dim=renderer.getDrawingBufferSize(new T.Vector2());
 if(!rt){
  rt=new T.WebGLRenderTarget(dim.x,dim.y,{samples:small?0:4,depthTexture:new T.DepthTexture(dim.x,dim.y,T.UnsignedIntType),minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  fx=new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms:{paint:{value:rt.texture},zbuf:{value:rt.depthTexture},pixel:{value:new T.Vector2()},metres:{value:1.0}},
   vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`
   varying vec2 v;uniform sampler2D paint;uniform sampler2D zbuf;uniform vec2 pixel;uniform float metres;
   float d(vec2 uv){return min(.495,texture2D(zbuf,uv).r);}
   void main(){
    vec4 src=texture2D(paint,v);
    if(src.a<.001){gl_FragColor=vec4(0.);return;}
    float center=d(v);
    vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
    float jump=max(abs(d(v+dx)+d(v-dx)-2.*center),abs(d(v+dy)+d(v-dy)-2.*center))*8999.;
    float line=smoothstep(1.6*metres+.35,4.3*metres+1.6,jump);
    vec3 c=src.rgb/max(.001,src.a);
    float lum=dot(c,vec3(.26,.61,.13));
    c=mix(vec3(lum),c,1.11);
    c=c*vec3(1.035,1.024,1.01)+vec3(.002,.001,.007);
    c=mix(c,vec3(.018,.039,.064),line*mix(.40,.21,smoothstep(.45,1.65,metres)));
    gl_FragColor=vec4(c,src.a);
    #include <colorspace_fragment>
   }`});
  paper.add(new T.Mesh(new T.PlaneGeometry(2,2),fx))
 }else rt.setSize(dim.x,dim.y);
 fx.uniforms.pixel.value.set(1/dim.x,1/dim.y)
}
function paint(){
 fx.uniforms.metres.value=state.span/rt.height;
 renderer.setRenderTarget(rt);renderer.render(scene,camera);
 renderer.setRenderTarget(null);renderer.render(paper,pcam)
}
async function main(){
 renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 renderer.setClearColor(0,0);resize();
 let buf=await unpack('glbdata');let len=new DataView(buf).getUint32(12,true);
 let gl=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,len))),start=28+len;
 function attr(id){
  let a=gl.accessors[id],v=gl.bufferViews[a.bufferView],T1=({5126:Float32Array,5121:Uint8Array,5123:Uint16Array,5125:Uint32Array})[a.componentType];
  let size=({VEC2:2,VEC3:3,VEC4:4,SCALAR:1})[a.type];
  return new T.BufferAttribute(new T1(buf,start+v.byteOffset,size*a.count),size,!!a.normalized)
 }
 let img=gl.bufferViews[gl.images[0].bufferView],url=URL.createObjectURL(new Blob([new Uint8Array(buf,start+img.byteOffset,img.byteLength)],{type:'image/jpeg'}));
 let tex=await new T.TextureLoader().loadAsync(url);URL.revokeObjectURL(url);tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 let mats=gl.materials.map((_,i)=>shade(i,tex));let objects=new Map();
 gl.nodes.forEach(n=>{if(n.mesh==null)return;let v=objects.get(n.mesh)||[];v.push(n);objects.set(n.mesh,v)});
 for(let [index,list] of objects){
  let p=gl.meshes[index].primitives[0],geo=new T.BufferGeometry();
  for(let [w,key] of [['POSITION','position'],['COLOR_0','color'],['TEXCOORD_0','uv']])if(p.attributes[w]!=null)geo.setAttribute(key,attr(p.attributes[w]));
  geo.setIndex(attr(p.indices));let obj;
  if(list.length>1){
   obj=new T.InstancedMesh(geo,mats[p.material],list.length);
   list.forEach((v,i)=>obj.setMatrixAt(i,new T.Matrix4().compose(new T.Vector3(...(v.translation||[0,0,0])),new T.Quaternion(...(v.rotation||[0,0,0,1])),new T.Vector3(...(v.scale||[1,1,1])))))
  }else{
   obj=new T.Mesh(geo,mats[p.material]);obj.userData=list[0].extras||{};
   if(obj.userData.walkOnly)obj.layers.set(1);
   if(names.has(obj.userData.placeId))pickable.push(obj)
  }
  if(p.material===1)terrain=obj;
  scene.add(obj)
 }
 walker=walking({
   graph,places,boundary,request:pending,select:p=>focus(p),
   clear:()=>{clearSelection();hideMenu();preset=null;updateNav()},
   screen:(x,z,y)=>{const v=point(x,y,z);return [(1+v.x)*W/2,(1-v.y)*H/2]},
   frame:(pts,route)=>{
     if(!route){clearSelection();hideMenu()}
     preset=null;updateNav();
     const e=1.25,dx=pts.map(p=>p[0]),dy=pts.map(([x,z,y=5])=>z*sin(e)-(y-5)*cos(e));
     const l=Math.min(...dx),r=Math.max(...dx),t=Math.min(...dy),b=Math.max(...dy);
     const panel=$('walker').getBoundingClientRect();
     const horizontal=route&&W>690&&H<=600;
     const left=horizontal?panel.right+25:36,right=small?68:88;
     const top=horizontal?48:route?Math.max(100,$('gpsInfo').getBoundingClientRect().bottom+35):0;
     const bottom=route&&!horizontal?H-panel.top+30:horizontal?40:0;
     const span=route?Math.max(140,(r-l+12)*H/Math.max(90,W-left-right),(b-t+12)*H/Math.max(70,H-top-bottom)):260;
     const x=(r+l)/2-(left-right)*span/(2*H),z=((b+t)/2-(top-bottom)*span/(2*H))/sin(e);
     fly({x,z,a:0,e,y:5,span},430);
   }
 });
 street=streetExplorer({renderer,scene,terrain,canvas,roads,leave:p=>{focus(p,0);canvas.focus({preventScroll:true})}});
 await document.fonts.ready;
 addLabels();ready=true;$('loading').hidden=true;
 window.addEventListener('resize',resize);
 if(initial.place) {
   focus(initial.place,0);
   if(initial.street)street.enter(initial.place,initial.stop,initial.heading);
 } else view(0,0);
 window.modelReady=true;
}
await main();
}
start().catch(e=>{
 console.error(e);
 document.querySelector('#loading span').textContent='The 3D view could not load. Check your connection or try a browser with WebGL 2.';
});
