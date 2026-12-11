import {key,fmt,readSessions,save,begin,tick,relevant} from './sessions.js'
import {worldFor,courses} from './courses.js?v=motion3'
import {settings,trajectory} from './controls.js'
import * as T from './three.module.js'
const $=id=>document.getElementById(id)
const icons={help:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17v.2',moon:'M20 15A9 9 0 0 1 9 4A9 9 0 1 0 20 15Z',clock:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0 M12 6v6l4 2',vr:'M5 5h14q3 0 3 4v7q0 3-3 3h-3l-3-3h-2l-3 3H5q-3 0-3-3V9q0-4 3-4Z M7 11v1M17 11v1',screen:'M3 4h18v13H3Z M12 17v3M8 20h8',cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4M17 3v4M3 10h18M8 14h1M12 14h1M16 14h1M8 17h1M12 17h1',info:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M12 11v6M12 7v.3'}
document.querySelectorAll('i').forEach(i=>i.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i.dataset.i]+'"/></svg>')
const pad=n=>String(n).padStart(2,'0')
let selected=new Date(),records=readSessions()
function calendar(){
const y=selected.getFullYear(),m=selected.getMonth(),prefix=key(selected).slice(0,7),list=records.filter(a=>a.date.startsWith(prefix)),days=new Set(list.map(a=>a.date)),sum=list.reduce((s,a)=>s+a.sec,0)
$('month').textContent=y+'年'+(m+1)+'月'
document.querySelectorAll('.stats div').forEach((d,i)=>d.firstChild.textContent=(prefix===key(new Date()).slice(0,7)?'今月':(m+1)+'月')+(i?'の実施日数':'の合計'))
$('total').innerHTML='<span>'+Math.floor(sum/60)+'</span>分'+(sum%60?'<span>'+sum%60+'</span>秒':'')
$('count').innerHTML='<span>'+days.size+'</span>日'
$('days').innerHTML=[...'日月火水木金土'].map(d=>'<label>'+d+'</label>').join('')+'<div></div>'.repeat(new Date(y,m,1).getDay())
for(let i=1;i<=new Date(y,m+1,0).getDate();i++){
let date=new Date(y,m,i),k=key(date),b=document.createElement('button')
b.setAttribute('aria-pressed',k===key(selected));if(k===key(new Date()))b.setAttribute('aria-current','date');b.textContent=i;b.className=[k===key(selected)?'picked':'',k===key(new Date())?'today':'',days.has(k)?'done':''].join(' ')
b.setAttribute('aria-label',k+(days.has(k)?' 記録あり':''));b.onclick=()=>{selected=date;calendar()};$('days').append(b)}
let day=list.filter(a=>a.date===key(selected))
$('date').textContent=(m+1)+'月'+selected.getDate()+'日（'+'日月火水木金土'[selected.getDay()]+'）'+(day.length?'　合計 '+fmt(day.reduce((s,a)=>s+a.sec,0)):'')
$('logs').textContent=day.length?'':'この日の記録はありません'
for(let a of day){let row=document.createElement('div');for(let v of [a.time,courses[Number.isInteger(a.course)?a.course:0]?.[0]||courses[0][0],a.mode,fmt(a.sec)]){let s=document.createElement('span');s.textContent=v;row.append(s)}$('logs').append(row)}
}
calendar()
function refresh(){records=readSessions();calendar()}
window.addEventListener('storage',e=>{if(relevant(e.key)&&!run)refresh()})
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
$('today').onclick=()=>{selected=new Date();refresh()}
for(let [id,n] of [['prev',-1],['next',1]])$(id).onclick=()=>{selected=new Date(selected.getFullYear(),selected.getMonth()+n,1);if(key(selected).slice(0,7)===key(new Date()).slice(0,7))selected=new Date();calendar()}
function notice(t,msg){$('title').textContent=t;$('message').innerHTML=msg;$('modal').showModal()}
$('close').onclick=()=>$('modal').close()
$('help').onclick=()=>notice('使い方・注意点','Questのブラウザでこのページを開き、座って正面を向いてから「VRでスタート」を押してください。最初は1分から。光は正面で1秒静止したあと、ゆっくり動き始めます。「光の動きと大きさ」で速さ、奥行き、大きさを調整できます。光を無理なく目で追い、自然にまばたきします。時間になると自動で終了します。<p>途中でやめるにはコントローラーのトリガーを押すか、システムメニューからVRを終了します。頭痛、吐き気、かすみ、二重に見えるなどの症状があればすぐに外し、症状が続く場合は眼科に相談してください。</p><p>緑の点が記録のある日です。日付を押すと開始時刻、コース、表示時間がわかります。日付をまたぐ場合は開始日にまとめます。途中経過は5秒ごとに保存します。視線は測定しません。記録はこのブラウザのローカルストレージに保存され、同じドメイン内の他のページからも読み取り可能です。記録をサーバーに送信する機能はありません。サイトデータを消すと記録は失われます。</p><b>医学的な根拠</b><p><a href="https://pubmed.ncbi.nlm.nih.gov/37740051/" target="_blank" rel="noopener noreferrer">眼の運動と近視の研究レビュー</a>では近視の予防・進行抑制効果は限定的です。この練習で視力が回復する根拠はありません。<a href="https://www.nei.nih.gov/eye-health-information/eye-conditions-and-diseases/convergence-insufficiency" target="_blank" rel="noopener noreferrer">輻輳不全の治療</a>には専門的な評価が必要です。</p><a href="https://learn.microsoft.com/en-us/windows/mixed-reality/design/comfort" target="_blank" rel="noopener noreferrer">VRの焦点と奥行きについて</a>')
let view=null,screenRenderer=null,cam=null
let course=0
function updateTip(prefs){
 const summary=[]
 if(prefs.speed!==1)summary.push('ゆっくり')
 if(course!==1&&prefs.depth!==1)summary.push(prefs.depth?'奥行き控えめ':'奥行き固定')
 if(prefs.size!==1)summary.push('大きめ')
 $('settingSummary').textContent=summary.join(' ・ ')||'標準'
 $('depthTip').textContent=course===1?'星の軌道は奥行き固定です。':prefs.depth===0?'光は前後に動きません。':'光が手前と奥を行き来します。'
 document.querySelector('[data-opt="depth"]').closest('.setting').style.display=course===1?'none':'flex'
 document.querySelector('.caption p').textContent=course===0&&!prefs.depth?'左右に波を描く光を、目で追ってみましょう。':courses[course][2]
}
const controls=settings(updateTip)
function preview(){
 const [name]=courses[course]
 $('sceneName').textContent=name+' ・ 3D'
 updateTip(controls)
 $('lake').hidden=course!==0
 const art=document.querySelector('.art')
 art.dataset.course=course
 screenRenderer?.domElement.remove()
 if(!course)return
 try{
  screenRenderer??=new T.WebGLRenderer({antialias:true})
  screenRenderer.setPixelRatio(1);screenRenderer.setSize(960,480,false);screenRenderer.domElement.removeAttribute("style")
  const sample=worldFor(course)
  sample.update(1,.95,-.38,2.5,controls.size)
  art.prepend(screenRenderer.domElement)
  screenRenderer.render(sample.scene,new T.PerspectiveCamera(55,2,.05,220))
  sample.dispose()
 }catch{$('lake').hidden=false}
}
courses.forEach(([name,kind],id)=>{
 const b=document.createElement('button')
 b.textContent=name
 const label=document.createElement('span');label.textContent=kind;b.append(label)
 b.setAttribute('aria-pressed',id===0)
 b.onclick=()=>{
  if(busy)return
  course=id
  Array.from($('courses').children).forEach((btn,i)=>btn.setAttribute('aria-pressed',id===i))
  preview()
 }
 $('courses').append(b)
})
let duration=60,run=null,busy=false
document.querySelectorAll('.times button').forEach(b=>b.onclick=()=>{if(busy)return;duration=parseInt(b.textContent)*60;document.querySelectorAll('.times button').forEach(a=>a.setAttribute('aria-pressed',a===b))})
function start(xr){
 run=begin(xr,course,duration)
 run.controls={...controls}
 document.querySelector('main').inert=true
 document.querySelector('header').inert=true
}
function end(){
 if(!run)return
 const current=run
 run=null
 busy=false
 document.querySelector('main').inert=false
 document.querySelector('header').inert=false
 $('stage').hidden=true
 const sec=Math.floor(current.elapsed/1000)
 const saved=save(current)
 if(sec)selected=current.start
 refresh()
 if(view){view.dispose();view=null;screenRenderer.domElement.remove()}
 if(course)preview()
 const result=sec?courses[current.course][0]+' ・ '+fmt(sec)+(saved?'を記録しました。':'（このタブを閉じると記録が失われます）。'):'1秒未満のため記録されません。'
 notice('トレーニング終了',result+'<p>'+(current.xr?'ヘッドセットを外して、':'画面から目を離して、')+'遠くを見ながら目を休めましょう。</p>')
}
function step(){
 tick(run)
 const t=run.elapsed/1000
 return {...trajectory(run.course,t,run.duration,run.controls),left:Math.max(0,Math.ceil(run.duration-t))}
}
function flat(){
 if(!run||run.xr)return
 const {x,y,depth,size,left}=step();if(!left)return end()
 if(view){
  const w=innerWidth,h=innerHeight
  if(cam.aspect!==w/h||screenRenderer.domElement.clientWidth!==w||screenRenderer.domElement.clientHeight!==h){
   cam.aspect=w/h;cam.fov=Math.max(58,2*Math.atan(.32/cam.aspect)*180/Math.PI)
   cam.updateProjectionMatrix();screenRenderer.setSize(w,h)
  }
  view.update(run.elapsed/1000,x,y,depth,size);screenRenderer.render(view.scene,cam)
 }else{
  $('orb').style.transform='translate(-50%,-50%) scale('+(size*2.5/depth)+')';$('orb').style.left=50+x*26+'%';$('orb').style.top=50+y*14+'%'
 }
 $('timer').textContent=pad(Math.floor(left/60))+':'+pad(left%60);requestAnimationFrame(flat)
}
$('flat').onclick=()=>{
 if(busy)return
 busy=true
 try{
  screenRenderer??=new T.WebGLRenderer({antialias:true})
  screenRenderer.setPixelRatio(Math.min(devicePixelRatio,1.4))
  cam=new T.PerspectiveCamera(58,0,.05,220)
  view=worldFor(course);$('stage').prepend(screenRenderer.domElement);$('orb').hidden=true
 }catch{
  view=null;$('orb').hidden=false;$('stage').style.backgroundImage='linear-gradient(#07173299,#07173299),url('+$('lake').toDataURL()+')'
 }
 $('stage').hidden=false;start(null);flat()
}
$('stop').onclick=end
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run&&!run.xr)end()})
window.addEventListener('pagehide',end)
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&run&&!run.xr)end()})
let xrRenderer=null
$('vr').onclick=async()=>{
 if(busy)return
 busy=true
 let session,world,renderer
 let exiting=false,ready=false,ended=false
 const events=new AbortController()
 const opts={signal:events.signal}
 function leave(){
  if(exiting||ended)return
  exiting=true
  session.end().catch(()=>{exiting=false})
 }
 function cleanup(){
  if(ended)return
  ended=true
  events.abort()
  renderer?.setAnimationLoop(null)
  world?.dispose()
  if(run?.xr===session)end()
  busy=false
 }
 try{
  session=await navigator.xr.requestSession('immersive-vr')
  session.addEventListener('end',cleanup,{once:true})
  if(!xrRenderer||xrRenderer.getContext().isContextLost()){
   xrRenderer?.dispose()
   xrRenderer=new T.WebGLRenderer({antialias:true})
   xrRenderer.xr.enabled=true
   xrRenderer.xr.setReferenceSpaceType('local')
  }
  renderer=xrRenderer
  renderer.domElement.addEventListener('webglcontextlost',leave,opts)
  world=worldFor(course)
  const camera=new T.PerspectiveCamera(65,1,.05,220)
  const {scene,root:group}=world
  session.addEventListener('visibilitychange',()=>{
   if(run?.xr!==session)return
   run.last=performance.now()
   if(session.visibilityState!=='visible')save(run)
  },opts)
  session.addEventListener('select',()=>{
   if(run?.xr===session&&run.elapsed>900)leave()
  },opts)
  await renderer.xr.setSession(session)
  if(ended)return
  const space=renderer.xr.getReferenceSpace()
  let center=true
  space.addEventListener('reset',()=>{center=true},opts)
  renderer.setAnimationLoop((time,frame)=>{
   if(exiting||ended||!frame)return
   const pose=session.visibilityState==='visible'?frame.getViewerPose(space):null
   if(!pose||!pose.views.length){
    if(run?.xr===session)run.last=performance.now()
    return
   }
   if(center){
    group.position.copy(pose.transform.position)
    group.rotation.y=new T.Euler().setFromQuaternion(new T.Quaternion().copy(pose.transform.orientation),'YXZ').y
    center=false
   }
   if(!ready){ready=true;start(session)}
   if(run?.xr!==session)return leave()
   const {x,y,depth,size,left}=step()
   world.update(run.elapsed/1000,x,y,depth,size)
   renderer.render(scene,camera)
   if(!left)leave()
  })
 }catch(err){
  if(session&&!ended)await session.end().catch(()=>{})
  cleanup()
  if(renderer){renderer.dispose();xrRenderer=null}
  const message=err.name==='NotAllowedError'||err.name==='SecurityError'
   ?'VRの開始が許可されませんでした。Questブラウザでこのページを直接開き、サイトのVRアクセスを許可してから再度お試しください。'
   :'Questのブラウザでこのページを直接開いてください。PCやスマホでは「通常画面でスタート」で試せます。'
  notice('VRを開始できませんでした',message)
 }
}
