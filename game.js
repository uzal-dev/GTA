import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const mount = document.querySelector('#game');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b9ca);
scene.fog = new THREE.Fog(0x87b9ca, 125, 360);
const camera = new THREE.PerspectiveCamera(62, innerWidth/innerHeight, .1, 700);
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xc9edff,0x3b4650,2.0));
const sun = new THREE.DirectionalLight(0xffe2b0,2.2);sun.position.set(-90,130,70);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);

const mat=(color,roughness=.85)=>new THREE.MeshStandardMaterial({color,roughness});
const grass=mat(0x426b55),road=mat(0x252b35),sidewalk=mat(0x89969a),lineMat=mat(0xf0d78a),buildingMats=[0xe5a18d,0x83b9c7,0xd8bd85,0x9e9acb,0xb6c7c4,0xd58eaa];
const boxGeo=new THREE.BoxGeometry(1,1,1);
function cube(parent,x,y,z,sx,sy,sz,material){const m=new THREE.Mesh(boxGeo,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
cube(scene,0,-1,-0,360,2,360,grass);
const roads=[];
for(let i=-4;i<=4;i++){let p=i*40;cube(scene,p,.04,0,10,.12,340,road);cube(scene,0,.05,p,340,.12,10,road);
 for(let d=-160;d<=160;d+=12){if(Math.abs(d-Math.round(d/40)*40)>6){cube(scene,p,.115,d,.18,.025,4,lineMat);cube(scene,d,.12,p,4,.025,.18,lineMat)}}
}
const obstacles=[];
for(let i=-4;i<4;i++)for(let j=-4;j<4;j++){
 const x=i*40+20,z=j*40+20;
 cube(scene,x,.1,z,29,.2,29,sidewalk);
 if((i+j)%5===0){cube(scene,x,.22,z,25,.15,25,mat(0x5f9568));for(const dx of [-8,8])for(const dz of [-8,8]){cube(scene,x+dx,1.5,z+dz,.8,3,.8,mat(0x73513b));const crown=cube(scene,x+dx,4,z+dz,4,3.5,4,mat(0x34724b));crown.castShadow=true;}continue;}
 const w=18+Math.random()*6,d=18+Math.random()*6,h=9+Math.random()*24;
 const b=cube(scene,x,h/2+.2,z,w,h,d,buildingMats[Math.floor(Math.random()*buildingMats.length)]);
 cube(scene,x,h*.75+.2,z,w+.2,.65,d+.2,mat(0x35485a));
 obstacles.push({x,z,w,d});
 // lit window bands
 for(let yy=3;yy<h-2;yy+=4)cube(scene,x,yy,z,w+.08,.55,d+.08,mat(0x53677a));
}
function blocked(x,z,r=1){if(Math.abs(x)>166||Math.abs(z)>166)return true;return obstacles.some(o=>Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r)}
function carModel(color=0xff812d){const g=new THREE.Group();const body=cube(g,0,.85,0,2.2,.8,4.2,mat(color,.45));cube(g,0,1.48,-.25,1.8,.7,2.1,mat(0x253d4d,.35));for(const x of [-1.12,1.12])for(const z of [-1.35,1.35]){const w=cube(g,x,.42,z,.35,.8,.85,mat(0x11151b));}for(const x of [-.7,.7])cube(g,x,.95,2.12,.4,.18,.12,mat(0xfff2b0));return g}
function personModel(){const g=new THREE.Group();cube(g,0,.9,0,.65,1,.4,mat(0xe85e89));cube(g,0,1.65,0,.48,.48,.48,mat(0xc99472));for(const x of [-.19,.19])cube(g,x,.3,0,.2,.6,.25,mat(0x26334a));return g}
const player=personModel();scene.add(player);player.position.set(5.5,0,-3);
const car=carModel();scene.add(car);car.position.set(2.5,0,0);
let driving=false,speed=0,cash=0,jobs=0,heading=0,day=0;
const traffic=[];
for(let i=0;i<12;i++){const vertical=i%2===0, lane=(Math.floor(Math.random()*9)-4)*40+(Math.random()<.5?-2.5:2.5),p=(Math.random()*280)-140;const c=carModel([0x48a9c8,0xd8d8d2,0x9c8bc4,0xe4c35b][i%4]);scene.add(c);if(vertical){c.position.set(lane,0,p);c.rotation.y=0;c.userData.axis='z';c.userData.dir=i%4<2?1:-1}else{c.position.set(p,0,lane);c.rotation.y=Math.PI/2;c.userData.axis='x';c.userData.dir=i%4<2?1:-1}traffic.push(c)}
const marker=new THREE.Group();const ring=new THREE.Mesh(new THREE.TorusGeometry(3,.22,8,32),new THREE.MeshBasicMaterial({color:0xffd36b}));ring.rotation.x=Math.PI/2;ring.position.y=.3;marker.add(ring);const beam=new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,12,10),new THREE.MeshBasicMaterial({color:0xffd36b,transparent:true,opacity:.35}));beam.position.y=6;marker.add(beam);scene.add(marker);
let target={x:120,z:80};function newJob(){let x,z;do{x=(Math.floor(Math.random()*7)-3)*40;z=(Math.floor(Math.random()*7)-3)*40}while(Math.hypot(x-player.position.x,z-player.position.z)<65);target={x,z};marker.position.set(x,0,z);document.querySelector('#mission').textContent='Deliver the package to the gold beacon.';toast('New delivery available — follow the gold beacon!')}
function toast(t){const el=document.querySelector('#toast');el.textContent=t;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2600)}
newJob();

const keys={};addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(e.key.toLowerCase()))e.preventDefault();if(e.key.toLowerCase()==='f')toggleCar();if(e.key.toLowerCase()==='r')resetCar();if(e.key.toLowerCase()==='h')document.querySelector('#helpPanel').classList.toggle('open')});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
document.querySelector('#closeHelp').onclick=()=>document.querySelector('#helpPanel').classList.remove('open');
document.querySelectorAll('[data-key]').forEach(b=>{const k=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=true});['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>keys[k]=false))});
document.querySelector('[data-action="enter"]').onclick=toggleCar;
function toggleCar(){if(!driving){if(Math.hypot(player.position.x-car.position.x,player.position.z-car.position.z)<6){driving=true;player.visible=false;toast('You are driving. Complete the delivery!')}else toast('Walk closer to your orange car first.')}else if(Math.abs(speed)<2){driving=false;player.visible=true;player.position.set(car.position.x+3,0,car.position.z);player.rotation.y=car.rotation.y;speed=0;toast('You left the vehicle.')}else toast('Stop the car before exiting.')}
function resetCar(){car.position.set(2.5,0,0);car.rotation.y=0;speed=0;toast('Vehicle returned to the starting point.')}
const clock=new THREE.Clock();const temp=new THREE.Vector3();
function moveActor(obj,dx,dz,r=0.6){let hit=false;if(!blocked(obj.position.x+dx,obj.position.z,r))obj.position.x+=dx;else hit=true;if(!blocked(obj.position.x,obj.position.z+dz,r))obj.position.z+=dz;else hit=true;return hit}
function update(dt){
 const f=(keys.w?1:0)-(keys.s?1:0),turn=(keys.a?1:0)-(keys.d?1:0);
 if(!driving){heading+=turn*2.6*dt;const v=f*(keys.shift?11:6);moveActor(player,-Math.sin(heading)*v*dt,Math.cos(heading)*v*dt,.5);player.rotation.y=heading}
 else{speed+=f*19*dt;speed*=Math.exp(-(keys[' ']?5:(f?0.45:1.15))*dt);speed=THREE.MathUtils.clamp(speed,-9,29);car.rotation.y+=turn*1.8*dt*Math.sign(speed||1);const dx=-Math.sin(car.rotation.y)*speed*dt,dz=Math.cos(car.rotation.y)*speed*dt;if(moveActor(car,dx,dz,1.4)){speed*=-.22;toast('Careful! You hit an obstacle.')} }
 for(const t of traffic){const axis=t.userData.axis,dir=t.userData.dir;if(axis==='z'){t.position.z+=dir*8*dt;if(t.position.z>165)t.position.z=-165;if(t.position.z< -165)t.position.z=165}else{t.position.x+=dir*8*dt;if(t.position.x>165)t.position.x=-165;if(t.position.x< -165)t.position.x=165}}
 const active=driving?car:player;const dist=Math.hypot(active.position.x-target.x,active.position.z-target.z);if(dist<5){jobs++;const reward=250+jobs*50;cash+=reward;toast(`Delivery complete! +$${reward}`);newJob()}
 document.querySelector('#cash').textContent='$'+cash;document.querySelector('#jobs').textContent=jobs;document.querySelector('#vehicle').textContent=driving?'DRIVING':'ON FOOT';document.querySelector('#distance').textContent=Math.round(dist)+' m TO DESTINATION';
 marker.rotation.y+=dt*.8;marker.children[1].material.opacity=.22+.13*Math.sin(performance.now()*.004);
 // camera follows from behind
 const a=driving?car:player;const h=driving?car.rotation.y:heading;const back=driving?13:9;temp.set(a.position.x+Math.sin(h)*back,driving?7:6,a.position.z-Math.cos(h)*back);camera.position.lerp(temp,1-Math.exp(-4*dt));camera.lookAt(a.position.x,1.5,a.position.z);
 // gentle day/night cycle
 day+=dt;const daylight=.72+.28*Math.sin(day*.035);sun.intensity=1.1+daylight;scene.background.setRGB(.035+.28*daylight,.075+.38*daylight,.12+.48*daylight);scene.fog.color.copy(scene.background);
 drawMap(active);
}
function drawMap(active){const c=document.querySelector('#minimap'),ctx=c.getContext('2d'),w=c.width;ctx.clearRect(0,0,w,w);ctx.fillStyle='#101d28';ctx.fillRect(0,0,w,w);ctx.strokeStyle='#667783';ctx.lineWidth=5;for(let i=-4;i<=4;i++){const p=w/2+i*40/360*w;ctx.beginPath();ctx.moveTo(p,0);ctx.lineTo(p,w);ctx.stroke();ctx.beginPath();ctx.moveTo(0,p);ctx.lineTo(w,p);ctx.stroke()}const dot=(x,z,color,r)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(w/2+x/360*w,w/2+z/360*w,r,0,Math.PI*2);ctx.fill()};dot(target.x,target.z,'#ffd36b',4);dot(car.position.x,car.position.z,'#ff812d',4);dot(active.position.x,active.position.z,'#58e6e0',4)}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);update(dt);renderer.render(scene,camera)}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
document.querySelector('#loading').style.opacity='0';setTimeout(()=>document.querySelector('#loading').remove(),550);
