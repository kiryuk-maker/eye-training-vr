const settingsKey='nagi-gpt-controls-v1'
export const defaults={speed:1,depth:1,size:1}
const choices={
 speed:[['ゆっくり',.65],['標準',1]],
 depth:[['固定',0],['控えめ',.45],['標準',1]],
 size:[['標準',1],['大きめ',1.45]]
}
export function settings(onChange){
 const state={...defaults}
 try{
  const data=JSON.parse(localStorage.getItem(settingsKey))
  for(const [k,opts] of Object.entries(choices)){
   if(opts.some(([,n])=>data?.[k]===n))state[k]=data[k]
  }
 }catch{}
 const panel=document.getElementById('controls')
 function render(){
  for(const [key,opts] of Object.entries(choices)){
   const group=panel.querySelector('[data-opt="'+key+'"]')
   Array.from(group.children).forEach((b,i)=>{
    const active=opts[i][1]===state[key]
    b.setAttribute('aria-pressed',active)
   })
  }
  onChange(state)
 }
 function apply(){
  render()
  try{localStorage.setItem(settingsKey,JSON.stringify(state))}catch{}
 }
 for(const [key,opts] of Object.entries(choices)){
  const group=panel.querySelector('[data-opt="'+key+'"]')
  for(const [label,value] of opts){
   const b=document.createElement('button')
   b.textContent=label
   b.onclick=()=>{state[key]=value;apply()}
   group.append(b)
  }
 }
 document.getElementById('resetControls').onclick=()=>{Object.assign(state,defaults);apply()}
 render()
 return state
}
const smooth=n=>n<=0?0:n>=1?1:n*n*(3-2*n)
export function trajectory(id,elapsed,duration,settings){
 // Keep the first second still, then ease into the path. Real time governs the timer.
 const t=Math.max(0,elapsed-1)*settings.speed
 const p=t*Math.PI/6
 const gain=smooth(t/3)*smooth((duration-elapsed)/3)
 let x,y,z
 switch(id){
  case 1:x=.73*Math.sin(p);y=1.6*Math.cos(p);z=2.5;break
  case 2:x=Math.sin(.8*p);y=.94*Math.sin(1.6*p);z=2.52-.66*Math.cos(.8*p);break
  case 3:x=.36*Math.sin(.5*p);y=1.68*Math.sin(p);z=2.44+.54*Math.sin(.5*p);break
  default:x=Math.sin(p);y=Math.sin(p*2)*Math.sin(p/5);z=2.62-.93*Math.cos(.6*p)
 }
 return {x:x*gain,y:y*gain,depth:2.5+(z-2.5)*gain*settings.depth,size:settings.size}
}
