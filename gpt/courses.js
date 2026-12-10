import * as T from './three.module.js'
import {lakeWorld} from './world.js'

export const courses=[
 ['月夜の湖','遠近','手前と奥をゆっくり行き来する光を、目で追ってみましょう。'],
 ['星の軌道','円運動','星空にゆっくりと円を描く光を、目で追ってみましょう。'],
 ['珊瑚の海','８の字','海の中で横向きの８の字を描く光を、目で追ってみましょう。'],
 ['蛍の竹林','上下','竹林をふわりと昇り降りする光を、目で追ってみましょう。']
]
export function motion(id,t){
 const p=t*Math.PI/6
 if(id===1)return [Math.sin(p)*.73,Math.cos(p)*1.6]
 if(id===2)return [Math.sin(p*.8),Math.sin(p*1.6)*.94]
 if(id===3)return [.36*Math.sin(p*.5),1.68*Math.sin(p)]
 return [Math.sin(p),Math.sin(p*2)*Math.sin(p/5)]
}

export function worldFor(id){
 if(!id)return lakeWorld()
 const scene=new T.Scene(),root=new T.Group()
 scene.add(root)
 let seed=120
 const r=()=> (seed=seed*16807%2147483647)/2147483647
 const space=id===1,sea=id===2
 const fog=space?0x151238:sea?0x08617e:0x205552
 scene.background=new T.Color(fog)
 scene.fog=new T.FogExp2(fog,space?.009:sea?.064:.075)
 const add=(geometry,material,x,y,z)=>{
  const obj=new T.Mesh(geometry,material)
  obj.position.set(x,y,z);root.add(obj);return obj
 }
 const basic=(color,extra)=>new T.MeshBasicMaterial({color,...extra})
 const sky=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  uniforms:{mode:{value:id}},
  fragmentShader:`varying vec3 v;uniform int mode;
   void main(){
    vec3 d=normalize(v);float h=d.y;
    float l=length(d-normalize(vec3(.48,.7,-1.)));
    vec3 c;
    if(mode==1){
     float a=h-.25*d.x-.09*sin(d.x*7.);
     c=vec3(.026,.035,.124)+vec3(.18,.075,.25)*exp(-abs(a)*4.)+vec3(.045,.08,.18)*exp(-l*2.);
    }else{
     float beam=.5+.25*sin(38.*d.x+17.*h)+.25*sin(61.*d.x+31.*h);
     c=mix(mode==2?vec3(.005,.07,.19):vec3(.018,.07,.09),mode==2?vec3(.025,.53,.64):vec3(.21,.49,.39),smoothstep(-.45,.82,h));
     c+=vec3(.47,.63,.52)*exp(-l*3.)*(.65+.35*beam);
    }
    gl_FragColor=vec4(c,1.);
   }`})
 add(new T.SphereGeometry(125,48,32),sky,0,0,0).renderOrder=-1
 const dust=new T.BufferGeometry(),points=[]
 for(let i=0;i<(space?4500:270);i++){
  let a=r()*6.283,b=r()*2-1,d=space?40+r()*48:3+r()*16
  points.push(d*Math.cos(a)*Math.sqrt(1-b*b),d*b,d*Math.sin(a)*Math.sqrt(1-b*b))
 }
 dust.setAttribute('position',new T.Float32BufferAttribute(points,3))
 const specks=new T.Points(dust,new T.PointsMaterial({color:space?0xe4e2ff:sea?0x9bf4ff:0xf6ff77,size:space?.16:sea?.018:.055,transparent:true,opacity:.8,fog:false}))
 root.add(specks)
 const sun=new T.DirectionalLight(0xffedda,2.25)
 sun.position.set(-6,8,3);root.add(sun,new T.HemisphereLight(0xb7dcff,0x774866,1.3))
 function batch(geometry,count,make,lit=true){
  const obj=new T.InstancedMesh(geometry,lit?new T.MeshLambertMaterial():basic(0xffffff),count)
  const dummy=new T.Object3D()
  for(let i=0;i<count;i++){
   const [x,y,z,w,h,d,rx,ry,rz,color]=make(i)
   dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,ry,rz);dummy.updateMatrix()
   obj.setMatrixAt(i,dummy.matrix);obj.setColorAt(i,new T.Color(color))
  }
  root.add(obj);return obj
 }
 let bubbles
 if(space){
  const planet=add(new T.SphereGeometry(3.3,64,40),new T.MeshLambertMaterial({color:0xb594e8}),9,5.4,-18)
  for(const [a,b,col] of [[4,4.4,0x8a72c9],[4.5,5.5,0xc7baff],[5.62,5.72,0xffe6c0],[5.8,6.1,0x756fc9]]){
   const ring=add(new T.RingGeometry(a,b,112),basic(col,{side:T.DoubleSide,transparent:true,opacity:.74}),0,0,0)
   planet.add(ring);ring.rotation.set(1.36,-.33,.12)
  }
  add(new T.SphereGeometry(6,48,32),new T.MeshLambertMaterial({color:0x4865b9}),-10,-8,-14)
  batch(new T.DodecahedronGeometry(),115,()=>{
   let a=r()*6.283,d=4+r()*20,w=.07+r()*.4
   return [d*Math.cos(a),-2.5-r()*3,d*Math.sin(a),w,w*.68,w*.9,r()*4,r()*3,r()*5,0x665887]
  })
 }else{
  add(new T.CircleGeometry(60,64),basic(sea?0x164560:0x102e2d),0,-1.85,0).rotation.x=-Math.PI/2
  batch(new T.IcosahedronGeometry(1,1),280,()=>{
   let a=r()*6.283,d=2+r()*23,w=.22+r()*1.2
   return [Math.cos(a)*d,-1.94,Math.sin(a)*d,w,w*(.2+r()*.5),w*.82,0,a,0,sea?0x275673:0x1c4540]
  })
  if(sea){
   const branches=[]
   function coral(x,y,z,len,angle,color,n){
    let dx=Math.sin(angle)*len,dy=Math.cos(angle)*len
    branches.push([x+dx/2,y+dy/2,z,len*.11,len*1.09,len*.11,0,0,-angle,color])
    if(n)for(let sign of [-1,1])coral(x+dx,y+dy,z,len*(.6+.23*r()),angle+sign*(.25+r()*.52),color,n-1)
   }
   for(let i=0;i<78;i++){
    const a=r()*6.28,d=2.4+r()*14,x=Math.cos(a)*d
    if(Math.abs(x)<d*.34+1.25||d<3.8)continue
    coral(x,-1.87,Math.sin(a)*d,.55+r()*.5,0,[0xff797e,0xe9a067,0x9969c0,0x52d6bb][i%4],4)
   }
   batch(new T.CylinderGeometry(.71,1,1,5),branches.length,i=>branches[i])
   bubbles=batch(new T.TorusGeometry(1,.045,4,18),70,()=>{
    const w=.015+r()*.07
    return [(r()<.5?-1:1)*(1.65+r()*6),r()*9-3,-3-r()*9,w,w,w,0,0,0,0x80e3ef]
   },false)
  }else{
   const stalks=[],nodes=[],leaves=[]
   for(let i=0;i<260;i++){
    const a=r()*6.28,d=2.2+r()*23,x=Math.cos(a)*d,z=Math.sin(a)*d,w=.05+r()*.12
    if(z<0&&Math.abs(x)<.32*d&&d<13)continue
    stalks.push([x,4,z,w,12,w,0,0,0,[0x296855,0x164d47,0x41835c][i%3]])
    for(let j=0;j<11;j++)nodes.push([x,-1.6+j*.89,z,w*1.07,.052,w*1.07,0,0,0,0x55945d])
    for(let j=0;j<16;j++)leaves.push([x+r()-.5,r()*6+.85,z+r()-.5,.09,.51,.04,r(),r()*4,r()*3,0x387a51])
   }
   batch(new T.CylinderGeometry(.8,1,1,8),stalks.length,i=>stalks[i])
   batch(new T.CylinderGeometry(1,1,1,8),nodes.length,i=>nodes[i])
   batch(new T.OctahedronGeometry(),leaves.length,i=>leaves[i])
  }
 }
 const orb=add(new T.SphereGeometry(.046,24,16),basic(0xfffce1),0,0,0)
 const ring=add(new T.TorusGeometry(.068,.002,6,48),basic(0xffed99),0,0,0)
 orb.add(ring)
 const glow=new T.Sprite(new T.SpriteMaterial({map:glowMap(),transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 glow.scale.setScalar(.46);orb.add(glow)
 return {scene,root,update(t,x,y){
  const d=space?2.5:sea?2.52-.66*Math.cos(t*Math.PI/7.5):2.44+.54*Math.sin(t*Math.PI/12)
  orb.position.set(d*.224*x,d*.102*y,-d);orb.lookAt(root.position)
  if(!space)specks.position.y=.22*Math.sin(t*.43)
  if(bubbles)bubbles.position.y=1.1*Math.sin(t*.19)
 },dispose(){
  root.traverse(o=>{if(o.geometry&&!o.isSprite)o.geometry.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose()})
  glow.material.map.dispose()
 }}
}
function glowMap(){
 const c=document.createElement('canvas');c.width=c.height=128
 const g=c.getContext('2d'),gradient=g.createRadialGradient(64,64,0,64,64,64)
 gradient.addColorStop(0,'#fffaca');gradient.addColorStop(.25,'#ffce5555');gradient.addColorStop(1,'#ffab2200')
 g.fillStyle=gradient;g.fillRect(0,0,128,128);return new T.CanvasTexture(c)
}

