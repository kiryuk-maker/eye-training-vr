import * as T from './three.module.js'

// Baked geometry for the quiet path, grass and Japanese stone lanterns.
export function buildGrove(root,r,batch){
 const xyz=[],rgb=[],poles=[]
 function triangle(a,b,c,col,level=1){
  const tint=new T.Color(col).multiplyScalar(level)
  for(const p of [a,b,c]){xyz.push(...p);rgb.push(tint.r,tint.g,tint.b)}
 }
 function pedestal(x,y,z,base,top,h,col,n=6){
  const pos=(a,b,k)=>[x+Math.cos(a*2*Math.PI/n)*b,y+k,z+Math.sin(a*2*Math.PI/n)*b]
  for(let i=0;i<n;i++){
   const a=pos(i,base,0),b=pos(i+1,base,0),c=pos(i,top,h),d=pos(i+1,top,h),shade=.68+.27*Math.cos(i*2*Math.PI/n)
   triangle(a,b,c,col,shade);triangle(b,d,c,col,shade)
   if(top)triangle(c,d,[x,y+h,z],col,1.15)
  }
 }
 const ground=-1.8
 const path=t=>.85*Math.sin(t*.34)*Math.min(1,Math.abs(t)/4)
 for(let i=0;i<260;i++){
  const a=r()*Math.PI*2,d=2.35+23*r(),x=d*Math.cos(a),z=d*Math.sin(a)
  if(z<0&&Math.abs(x)<.285*d+1&&d<16)continue
  if(z<0&&z>-4.1&&Math.abs(x)<3.55)continue
  const w=.054+r()*.083,lean=(r()-.5)*.084
  poles.push([x,5,z,w,14,w,0,0,lean,[0x297760,0x235e50,0x39775a,0x1c564a][i%4]])
  for(let j=0;j<5;j++){
   const h=.6+r()*6.5,s=r()<.5?-1:1
   const px=x-(h-5)*Math.sin(lean),len=s*(.48+r()*.76)
   triangle([px,h,z],[px,h+.042,z],[px+len,h+.37,z],0x184a3a)
   for(let k=0;k<7;k++){
    const t=.22+k*.115,ax=px+t*len,ay=h+.37*t
    const dx=s*(.16+r()*.46),dy=(k%2?1:-1)*(.13+r()*.32),dz=(r()-.5)*.6
    const start=[ax,ay,z],end=[ax+dx,ay+dy-.08,z+dz],c=[0x256448,0x448256,0x155749][k%3]
    const b=[ax+dx*.45,ay+dy*.5+.06,z+dz*.4],e=[b[0]+.04,b[1]-.096,b[2]+.055]
    triangle(start,b,e,c,.85);triangle(b,e,end,c,1.08)
   }
  }
 }
 const trunks=batch(new T.CylinderGeometry(.72,1,1,7,1,true),poles.length,i=>poles[i])
 // Use a filtered stripe on the stem instead of a separate mesh for each joint.
 trunks.material.onBeforeCompile=shader=>{
  shader.vertexShader='varying float joint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n joint=position.y*17.0+instanceMatrix[3].x;')
  shader.fragmentShader='varying float joint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float aa=min(.2,fwidth(joint));
    float edge=abs(fract(joint)-.5);
    float band=1.-smoothstep(.02,.042+aa,edge);
    diffuseColor.rgb*=1.+.58*band*(1.-smoothstep(.035,.16,aa));`)
 }
 const floor=new T.Mesh(new T.CircleGeometry(55,64),new T.MeshBasicMaterial({color:0x102e2d}))
 floor.rotation.x=-Math.PI/2;floor.position.y=ground;root.add(floor)
 for(let j=0;j<52;j++){
  const z=3-j*.51,x=path(z),y=ground+.026
  const w=.7+r()*.21,slant=.045*Math.sin(j*13)
  for(let k=0;k<8;k++){
   const pt=t=>[x+Math.cos(t*.785398)*w,y,z+Math.sin(t*.785398)*.235+slant*Math.cos(t*.785398)]
   triangle([x,y,z],pt(k),pt(k+1),[0x2a4948,0x324e4c,0x365351][j%3])
  }
 }
 for(let i=0;i<260;i++){
  const a=r()*6.283,d=1.2+r()*16,x=d*Math.sin(a),z=d*Math.cos(a)
  if(Math.abs(x-path(z))<1.17)continue
  const w=.12+r()*.5
  pedestal(x,ground-.03,z,w,.56*w,w*.46,0x193d37,5)
  for(let j=0;j<13;j++){
   const px=x+(r()-.5)*.83,pz=z+(r()-.5)*.83
   triangle([px-.04,ground,pz],[px+.04,ground,pz+.035],[px+r()*.6-.3,ground+.18+r()*.42,pz+r()*.56-.28],[0x347052,0x205744,0x4a8554][j%3])
  }
 }
 for(let i=0;i<4;i++)for(const s of [-1,1]){
  const z=-3.7-i*3.7,x=path(z)+s*(2.06+.2*i)
  pedestal(x,ground,z,.34,.22,.17,0x3a5250)
  pedestal(x,ground+.17,z,.15,.104,.58,0x39504d)
  pedestal(x,ground+.75,z,.24,.29,.11,0x55716a)
  pedestal(x,ground+.86,z,.178,.178,.26,0xffbc65)
  for(let j=0;j<4;j++)pedestal(x+.168*Math.cos(j*1.571),ground+.86,z+.168*Math.sin(j*1.571),.03,.03,.28,0x243b39,4)
  pedestal(x,ground+1.12,z,.39,.09,.21,0x405f56,8)
  pedestal(x,ground+1.33,z,.08,.014,.15,0x57816d)
 }
 for(let i=0;i<60;i++){
  const a=i*Math.PI/30,d=16+2.1*Math.sin(3*a)
  pedestal(Math.cos(a)*d,ground-.18,Math.sin(a)*d,3.1,.72,1.5+.85*Math.sin(8*a)+.45*Math.cos(17*a),0x123831,7)
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 root.add(new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})))
 const pts=[]
 for(let i=0;i<175;i++){
  const a=r()*6.28,d=2.4+r()*10,x=d*Math.sin(a),z=d*Math.cos(a)
  if(z<0&&Math.abs(x)<d*.25+.3)continue
  pts.push(x,r()*3.9-1.54,z)
 }
 const geo=new T.BufferGeometry(),clock={value:0}
 geo.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 const fireflies=new T.Points(geo,new T.ShaderMaterial({
  transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:{clock},
  vertexShader:`uniform float clock;varying float strength;
  void main(){
   vec3 p=position;
   float phase=p.x*3.2+p.z*1.3;
   p.y+=.10*sin(phase+clock*.66);
   p.x+=.08*cos(phase+clock*.47);
   vec4 mv=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*mv;
   gl_PointSize=clamp(72./max(.25,-mv.z),3.,23.);
   strength=(.68+.22*sin(phase+clock*.8))*(1.-smoothstep(5.,14.,-mv.z));
  }`,
  fragmentShader:`varying float strength;
  void main(){
   float d=length(gl_PointCoord-.5);
   float a=(1.-smoothstep(.015,.085,d))+.39*exp(-8.*d)*(1.-smoothstep(.25,.5,d));
   gl_FragColor=vec4(.64,1.,.32,strength*a);
  }`
 }))
 root.add(fireflies)
 return t=>{clock.value=t}
}
