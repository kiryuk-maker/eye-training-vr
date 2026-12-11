import * as T from './three.module.js'

// Batch the fixed reef in one vertex-coloured mesh. Keep a clear cone in front of the viewer.
export function buildReef(root,r){
 const positions=[],colors=[]
 const vec=(x,y,z)=>new T.Vector3(x,y,z)
 function face(a,b,c,col,shade=1){
  for(const v of [a,b,c]){
   positions.push(v.x,v.y,v.z)
   colors.push(col.r*shade,col.g*shade,col.b*shade)
  }
 }
 function oval(x,y,z,w,h,d,color,steps=7,rows=4){
  const col=new T.Color(color),phase=r()*.9
  let prev
  for(let j=0;j<=rows;j++){
   const q=j*Math.PI/rows,ring=[]
   for(let i=0;i<steps;i++){
    const a=i*2*Math.PI/steps+phase
    ring.push(vec(x+w*Math.sin(q)*Math.cos(a),y-h*Math.cos(q),z+d*Math.sin(q)*Math.sin(a)))
   }
   if(prev)for(let i=0;i<steps;i++){
    const n=(i+1)%steps,k=.38+.58*j/rows+.09*Math.cos(i+phase)
    if(j>1)face(prev[i],prev[n],ring[i],col,k)
    if(j<rows)face(ring[i],prev[n],ring[n],col,k+.035)
   }
   prev=ring
  }
 }
 function branch(a,len,angle,tilt,thick,color,n){
  const b=a.clone().add(vec(len*Math.sin(angle),len*Math.cos(angle),tilt*len))
  const u=vec(Math.cos(angle),-Math.sin(angle),0),v=vec(0,0,1)
  const at=(pt,i,radius)=>pt.clone().addScaledVector(u,Math.cos(i*Math.PI/2)*radius).addScaledVector(v,Math.sin(i*Math.PI/2)*radius)
  for(let i=0;i<4;i++){
   const p=at(a,i,thick),q=at(a,i+1,thick),s=at(b,i,thick*.73),t=at(b,i+1,thick*.73)
   face(p,q,s,color,[.95,.74,.44,.68][i])
   face(q,t,s,color,[1,.81,.52,.74][i])
  }
  if(!n){
   oval(b.x,b.y,b.z,thick,thick*1.22,thick,color.clone().lerp(new T.Color(0xffdfbb),.38),4,2)
   return
  }
  for(const sign of [-1,1])branch(b,len*(.59+.27*r()),angle*.74+sign*(.25+.58*r()),r()*.65-.325,thick*.71,color,n-1)
 }
 for(let i=0;i<145;i++){
  const a=r()*6.283,d=2.3+r()*18,w=.25+r()*1.16
  const x=d*Math.cos(a),z=d*Math.sin(a)
  if(z<0&&Math.abs(x)<d*.3)continue
  oval(x,-2.08,z,w,w*(.44+r()*.34),w*.88,[0x1b5971,0x1f7584,0x27516c][i%3])
 }
 // The far ridge frames the sand channel on both sides.
 for(let i=0;i<42;i++){
  const a=i*Math.PI/21,d=18+Math.sin(3*a)*2.2,w=2.2+.7*Math.cos(11*a)
  const h=1.22+.75*Math.sin(5*a)+.38*Math.cos(9*a)
  oval(Math.sin(a)*d,-1.98,-Math.cos(a)*d,w,h,w,0x11405a,8,4)
 }
 const palette=[0xf77a75,0xda6799,0xe4a463,0x4dc6aa,0x987ad0]
 for(let i=0;i<46;i++){
  const a=i*2.4,d=4+r()*12
  let x=d*Math.cos(a),z=d*Math.sin(a)
  if(z<0&&Math.abs(x)<.44*d+1.1)continue
  branch(vec(x,-2.02,z),.43+r()*.52,0,0,.067,new T.Color(palette[i%5]),4)
 }
 for(const side of [-1,1]){
  for(let i=0;i<6;i++){
   const z=-3.9-i*1.23,x=side*(2.75+i*.66+r()*.38)
   const w=.86+r()*.49
   oval(x,-1.82,z,w,.64,w,0x1e596b)
   branch(vec(x,-1.51,z),.5+r()*.26,side*.11,.08,.062,new T.Color(palette[(i+(side===1?0:2))%5]),4)
   for(let j=0;j<12;j++){
    const t=r()*6.28,b=.11+r()*.15
    oval(x+Math.cos(t)*.63,-1.44+r()*.19,z+Math.sin(t)*.61,b,b*(.67+r()),b,palette[(i+2)%5],6,3)
   }
  }
 }
 for(let i=0;i<72;i++){
  const a=r()*6.283,d=2.6+r()*12,x=Math.cos(a)*d,z=Math.sin(a)*d
  if(z<0&&Math.abs(x)<.4*d+.6)continue
  for(let j=0;j<8;j++){
   const w=.035+r()*.046,h=.38+r()*.72,dx=r()-.5,dz=r()-.5
   const base=vec(x+dx*.26,-1.96,z+dz*.26),tip=vec(x+dx,h-1.96,z+dz)
   const p=vec(x+dx*.61-w,-1.96+h*.56,z+dz*.5),q=p.clone().add(vec(2*w,0,.03))
   const c=new T.Color([0x199386,0x43b396,0x1c817f][j%3])
   face(base,p,q,c,.51);face(tip,p,q,c,.9)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 root.add(new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})))
 const clock={value:0}
 const floor=new T.Mesh(new T.PlaneGeometry(120,120),new T.ShaderMaterial({
  uniforms:{clock},vertexShader:`varying vec2 p;
   void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;uniform float clock;
  void main(){
   float d=length(p);
   vec2 q=p*2.25;
   q+=.55*sin(q.yx*1.4+clock)+.26*cos(q.xy*2.1-clock*.7);
   float v=sin(q.x*2.2)+sin(q.y*2.5)+sin(q.x*1.4+q.y*1.6);
   float caustic=1.-smoothstep(.0,.31,abs(v));
   float light=.47+.31*sin(p.x*.8+p.y*.43)+.22*cos(p.y*1.8);
   vec3 col=mix(vec3(.044,.22,.29),vec3(.22,.54,.58),light);
   col+=vec3(.078,.138,.144)*caustic*light*(1.-smoothstep(5.,14.,d));
   gl_FragColor=vec4(mix(col,vec3(.031,.316,.431),smoothstep(3.,21.,d)),1.);
  }`
 }))
 floor.rotation.x=-Math.PI/2;floor.position.y=-1.9;root.add(floor)
 // A distant shoal stays above the target path.
 const fish=[],shades=[]
 for(let i=0;i<15;i++){
  const x=-8+r()*5.5,y=2.8+r()*2.3,z=-10-r()*5,w=.18+r()*.34
  const p=[[1,0],[.16,.36],[-.9,0],[.1,-.32],[-1.32,.35],[-1.32,-.35],[-.69,0],[.64,.24],[.62,-.22],[-.18,.48],[-.38,.16]]
  for(const j of [0,1,2,0,2,3,4,5,6,0,7,1,0,3,8,1,9,10]){
   fish.push(x+w*p[j][0],y+w*p[j][1],z)
   shades.push(.009,.064,.091)
  }
 }
 const schoolGeometry=new T.BufferGeometry()
 schoolGeometry.setAttribute('position',new T.Float32BufferAttribute(fish,3))
 schoolGeometry.setAttribute('color',new T.Float32BufferAttribute(shades,3))
 const school=new T.Mesh(schoolGeometry,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}))
 root.add(school)
 return t=>{clock.value=t*.16;school.position.x=.65*Math.sin(t*.13);school.position.y=.1*Math.sin(t*.33)}
}
