import {key,fmt} from './sessions.js'
const $=id=>document.getElementById(id)
const weekdays='日月火水木金土'
const shortTime=n=>n<60?n+'秒':n<6000?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):Math.floor(n/60)+'分'
function span(value){
 const el=document.createElement('span')
 el.textContent=value
 return el
}
export function drawCalendar(selected,records,courses,choose){
 const y=selected.getFullYear(),m=selected.getMonth()
 const current=key(selected),prefix=current.slice(0,7),today=key(new Date())
 const days=new Map()
 let sum=0
 for(const a of records){
  if(a.date.slice(0,7)!==prefix)continue
  sum+=a.sec
  if(!days.has(a.date))days.set(a.date,{sec:0,rows:[]})
  const group=days.get(a.date)
  group.sec+=a.sec
  group.rows.push(a)
 }
 $('month').textContent=y+'年'+(m+1)+'月'
 const label=prefix===today.slice(0,7)?'今月':(m+1)+'月'
 document.querySelectorAll('.stats div').forEach((d,i)=>d.firstChild.textContent=label+(i?'の実施日数':'の合計'))
 $('total').replaceChildren(span(Math.floor(sum/60)),'分')
 if(sum%60)$('total').append(span(sum%60),'秒')
 $('count').replaceChildren(span(days.size),'日')
 const grid=$('days'),focus=grid.contains(document.activeElement)
 const fragment=document.createDocumentFragment()
 for(const w of weekdays){
  const el=document.createElement('label')
  el.textContent=w;fragment.append(el)
 }
 for(let i=0;i<new Date(y,m,1).getDay();i++)fragment.append(document.createElement('div'))
 const max=new Date(y,m+1,0).getDate()
 for(let i=1;i<=max;i++){
  const date=new Date(y,m,i),k=key(date),b=document.createElement('button'),info=days.get(k)
  b.setAttribute('aria-pressed',k===current)
  if(k===today)b.setAttribute('aria-current','date')
  b.append(String(i))
  b.className=[k===current?'picked':'',k===today?'today':'',info?'done':''].join(' ')
  const caption=k+'（'+weekdays[date.getDay()]+'）'+(info?' '+info.rows.length+'回 合計'+fmt(info.sec):' 記録なし')
  b.setAttribute('aria-label',caption)
  b.title=caption
  if(info){
   const tag=document.createElement('small')
   tag.textContent=shortTime(info.sec)
   b.append(tag)
  }
  b.onclick=()=>choose(date)
  b.onkeydown=e=>{
   const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key]
   if(!delta)return
   e.preventDefault()
   choose(new Date(y,m,i+delta))
  }
  fragment.append(b)
 }
 grid.replaceChildren(fragment)
 if(focus)grid.querySelector('.picked').focus({preventScroll:true})
 const day=days.get(current),rows=day?.rows||[]
 $('date').textContent=(m+1)+'月'+selected.getDate()+'日（'+weekdays[selected.getDay()]+'）'+(day?'　'+rows.length+'回 合計 '+fmt(day.sec):'')
 const logs=$('logs')
 const offset=logs.dataset.day===current?logs.scrollTop:0
 logs.dataset.day=current
 logs.textContent=day?'':'この日の記録はありません'
 for(const a of rows){
  const row=document.createElement('div')
  const id=Number.isInteger(a.course)&&courses[a.course]?a.course:0
  row.append(span(a.time),span(courses[id][0]),span(a.mode),span(fmt(a.sec)))
  logs.append(row)
 }
 logs.scrollTop=offset
}
