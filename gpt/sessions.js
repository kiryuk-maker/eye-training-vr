const legacyKey='nagi-gpt-v1'
const prefix='nagi-gpt-session:'
const volatile=new Map()
const pad=n=>String(n).padStart(2,'0')
export const key=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
export const fmt=s=>(s>=60?Math.floor(s/60)+'分':'')+(s%60||!s?s%60+'秒':'')
export const relevant=k=>k===null||k===legacyKey||k.startsWith(prefix)
function valid(a){
 return a&&typeof a.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)&&
 key(new Date(a.date+'T12:00:00'))===a.date&&typeof a.time==='string'&&
 /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)&&['VR','通常画面'].includes(a.mode)&&
 Number.isInteger(a.sec)&&a.sec>0&&a.sec<=300
}
function parse(s){try{return JSON.parse(s)}catch{return null}}
export function readSessions(){
 const rows=[]
 try{
  const old=parse(localStorage.getItem(legacyKey))
  if(Array.isArray(old))for(const a of old)if(valid(a))rows.push(a)
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i)
   if(!k?.startsWith(prefix)||volatile.has(k))continue
   const row=parse(localStorage.getItem(k))
   if(valid(row))rows.push(row)
  }
 }catch{}
 rows.push(...volatile.values())
 return rows.sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time)||(b.started||0)-(a.started||0))
}
export function begin(xr,course,duration,now=performance.now(),start=new Date()){
 return {xr,course,duration,start,elapsed:0,last:now,id:prefix+crypto.randomUUID(),written:0}
}
export function save(run){
 const sec=Math.min(run.duration,Math.floor(run.elapsed/1000))
 if(sec<1)return false
 const d=run.start
 const row={started:d.getTime(),course:run.course,date:key(d),time:pad(d.getHours())+':'+pad(d.getMinutes()),mode:run.xr?'VR':'通常画面',sec}
 run.written=sec
 try{
  localStorage.setItem(run.id,JSON.stringify(row))
  volatile.delete(run.id)
  return true
 }catch{volatile.set(run.id,row);return false}
}
export function tick(run,now=performance.now()){
 const delta=now-run.last
 run.last=now
 if(run.xr&&run.xr.visibilityState!=='visible')return
 if(delta>0&&delta<1000)run.elapsed=Math.min(run.duration*1000,run.elapsed+delta)
 if(run.elapsed>=1000*(run.written+5))save(run)
}
