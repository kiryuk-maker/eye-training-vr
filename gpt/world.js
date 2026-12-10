import * as T from './three.module.js'

export function lakeWorld(){
 const scene=new T.Scene(),root=new T.Group()
 scene.add(root)
 let seed=37
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 const clock={value:0}
 function mesh(geo,mat,x=0,y=0,z=0){
  const obj=new T.Mesh(geo,mat)
  obj.position.set(x,y,z);root.add(obj);return obj
 }
 const sky=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
   varying vec3 v;
   void main(){
    vec3 d=normalize(v);
    float h=max(0.,d.y);
    vec3 c=mix(vec3(.98,.65,.64),vec3(.29,.36,.70),smoothstep(.0,.29,h));
    c=mix(c,vec3(.025,.055,.19),smoothstep(.19,.74,h));
    float k=length(d-normalize(vec3(.46,.36,-1.)));
    c+=vec3(.34,.24,.12)*exp(-6.*k)+vec3(.25,.17,.08)*exp(-22.*k);
    c=mix(c,vec3(1.,.944,.798),1.-smoothstep(.064,.066,k));
    gl_FragColor=vec4(c,1.);
   }`
 })
 mesh(new T.SphereGeometry(180,64,32),sky).renderOrder=-2
 const vertices=[],colors=[]
 function tri(a,b,c,color){
  vertices.push(...a,...b,...c)
  const rgb=new T.Color(color)
  for(let i=0;i<3;i++)colors.push(rgb.r,rgb.g,rgb.b)
 }
 for(let i=0;i<2350;i++){
  let a=rand()*6.283,h=.13+.87*rand(),l=Math.sqrt(1-h*h),x=Math.sin(a)*l*155,z=Math.cos(a)*l*155,y=h*155
  if(new T.Vector3(x,y,z).normalize().distanceTo(new T.Vector3(.46,.36,-1).normalize())<.07)continue
  const r=.06+rand()**4*.26
  tri([x-r,y,z-r],[x+r,y,z+r],[x,y+r*1.7,z],rand()<.3?0xfff7df:0xb3c4ff)
 }
 const water=-1.6
 for(let j=0;j<3;j++){
  const radius=[118,74,42][j],n=480,rows=[]
  for(let i=0;i<n;i++){
   let a=i/n*Math.PI*2,s=Math.sin(a),c=-Math.cos(a)
   let h=.155-.043*j+.038*Math.sin(a*7+j)+.018*Math.cos(17*a+j)+.008*Math.sin(39*a)+rand()*.009
   rows.push([[s*radius,h*radius,c*radius],[s*radius*.81,water-.1,c*radius*.81]])
  }
  for(let i=0;i<n;i++){
   const [a,b]=rows[i],[c,d]=rows[(i+1)%n],col=[0x8176a6,0x50558b,0x303e73][j]
   tri(a,b,c,col);tri(b,c,d,col)
  }
 }
 function cone(x,y,z,w,h,color,n=7){
  let pt=i=>[x+w*Math.sin(i*2*Math.PI/n),y,z+w*Math.cos(i*2*Math.PI/n)]
  for(let i=0;i<n;i++)tri(pt(i),pt(i+1),[x,y+h,z],new T.Color(color).multiplyScalar(.74+.35*Math.cos(i*2*Math.PI/n)))
 }
 function pine(x,y,z,h,col){
  cone(x,y,z,h*.026,h*.85,col)
  for(let k=0;k<5;k++)cone(x,y+h*(.14+.136*k),z,h*(.183-.023*k),h*(.43-.02*k),col)
 }
  for(let i=0;i<160;i++){
  const a=i*Math.PI/80,b=(i+1)*Math.PI/80
  const edge=(angle,r,y)=>[Math.sin(angle)*r,water+y,Math.cos(angle)*r]
  const p=edge(a,26,-.06),q=edge(b,26,-.06),u=edge(a,31,.56),v=edge(b,31,.56)
  tri(p,q,u,0x172b4d);tri(q,u,v,0x172b4d)
 }
 for(let i=0;i<560;i++){
  let a=rand()*6.283,r=28+rand()*4
  pine(Math.sin(a)*r,water,Math.cos(a)*r,1+rand()*2.3,0x1c3056)
 }
 for(let sign of [-1,1]){
  for(let j=0;j<3;j++){
   let z=[-16,-7,1][j],x=sign*[11,7,6][j],w=[6,3.5,3.8][j]
   cone(x,water-.35,z,w*1.2,1.5,0x111f39,18)
   for(let i=0;i<42;i++){
    let a=rand()*6.283,r=rand()*.91
    pine(x+Math.sin(a)*r*w,water+1.1-r*1.22,z+Math.cos(a)*r*w,1.2+rand()*(j+2.4),[0x15274b,0x0e203d,0x091931][j])
   }
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
 const surface=new T.ShaderMaterial({
  uniforms:{t:clock},side:T.DoubleSide,
  vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
  varying vec2 p;uniform float t;
  void main(){
   float r=length(p);
   float a=p.x-.46*p.y;
   float w=sin(p.y*23.+t+sin(p.x*4.+t*.34))+sin(p.y*13.-t*.7+p.x*.9)+sin(p.x*2.3+p.y*7.+t*.41);
   float f=exp(-abs(a+w*.26)/(r*.046+.07))*smoothstep(0.,2.4,w)*smoothstep(2.,6.,r);
   vec3 c=mix(vec3(.036,.105,.206),vec3(.34,.39,.64),smoothstep(1.,23.,r));
   c+=vec3(.025,.032,.048)*w*.45+vec3(.91,.65,.42)*f;
   gl_FragColor=vec4(c,1.);
  }`
 })
 mesh(new T.PlaneGeometry(260,260),surface,0,water,0).rotation.x=-Math.PI/2
 const block=new T.BoxGeometry(),boxes=[]
 function box(x,y,z,w,h,d,color){boxes.push({x,y,z,w,h,d,color})}
 for(let i=0;i<29;i++)box(0,-1.22,2.4-i*.18,1.94,.12,.171,i%2?0x413855:0x493e5c)
 const lightCanvas=document.createElement('canvas');lightCanvas.width=lightCanvas.height=128
 const ctx=lightCanvas.getContext('2d'),glow=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [p,c] of [[0,'#ffffffff'],[.2,'#ffffff99'],[.52,'#ffffff25'],[1,'#ffffff00']])glow.addColorStop(p,c)
 ctx.fillStyle=glow;ctx.fillRect(0,0,128,128)
 const map=new T.CanvasTexture(lightCanvas)
 function shine(parent,x,y,z,size,color){
  let o=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  o.scale.setScalar(size);o.position.set(x,y,z);parent.add(o)
 }
 for(let x of [-.94,.94])for(let z of [-2.47,-.6,1.4]){
  box(x,-1.14,z,.16,1.15,.16,0x231f36)
  box(x,-.46,z,.134,.2,.134,0xffbb69)
  box(x,-.34,z,.19,.05,.19,0x322741)
  shine(root,x,-.46,z,.87,0xff932e)
 }
 const dock=new T.InstancedMesh(block,new T.MeshBasicMaterial(),boxes.length)
 boxes.forEach(({x,y,z,w,h,d,color},i)=>{
  dock.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z))
  dock.setColorAt(i,new T.Color(color))
 })
 root.add(dock)
 const orb=mesh(new T.SphereGeometry(.044,24,16),new T.MeshBasicMaterial({color:0xfffddd}))
 shine(orb,0,0,0,.43,0xffbf42)
 const ring=mesh(new T.TorusGeometry(.063,.0018,6,48),new T.MeshBasicMaterial({color:0xffea91}))
 orb.add(ring)
 return {scene,root,update(t,x,y){
  clock.value=t*.42
  const depth=2.62-.93*Math.cos(t*Math.PI/10)
  orb.position.set(x*.224*depth,y*.102*depth,-depth)
  orb.lookAt(root.position)
 },dispose(){
  root.traverse(o=>{if(o.geometry&&!o.isSprite)o.geometry.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose()})
  map.dispose()
 }}
}

