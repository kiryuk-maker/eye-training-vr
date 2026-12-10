(()=>{
const c=document.querySelector('canvas'),g=c.getContext('2d')
let seed=319
const r=()=> (seed=seed*16807%2147483647)/2147483647
function grad(y,h,...colors){let a=g.createLinearGradient(0,y,0,h);colors.forEach((s,i)=>a.addColorStop(i/(colors.length-1),s));g.fillStyle=a;g.fillRect(0,y,1800,h-y)}
function dot(x,y,d,color){g.fillStyle=color;g.beginPath();g.arc(x,y,d,0,7);g.fill()}
grad(0,610,'#122457','#344e99','#8a89ce','#ffbdac')
for(let i=0;i<480;i++){let x=r()*1800,y=r()*490;dot(x,y,r()*1.8+.3,'rgba(255,255,255,'+r()+')');if(i%40===0){g.fillStyle='#fff9';g.fillRect(x-6,y,12,1);g.fillRect(x,y-7,1,14)}}
let glow=g.createRadialGradient(1320,302,60,1320,302,380)
glow.addColorStop(0,'#fff4ce99');glow.addColorStop(1,'#ffc8ba00');dot(1320,302,380,glow);dot(1320,302,91,'#fff4d7')
for(let i=0;i<75;i++){let x=r()*1800,y=370+r()*180;g.fillStyle='#ffdec226';g.beginPath();g.ellipse(x,y,r()*190,r()*4,0,0,7);g.fill()}
function pine(x,y,h,col){g.fillStyle=col;g.fillRect(x-h*.013,y-h,h*.026,h);for(let j=1;j<10;j++){let w=h*(.025+j*.016),b=y-h+h*j*.095;g.beginPath();g.moveTo(x,b-h*.11);g.lineTo(x-w,b+h*.1);g.lineTo(x,b+h*.06);g.lineTo(x+w,b+h*.1);g.fill()}}
function ridge(pts,col,trees=0){let noise=0;for(let x=0;x<1800;x+=2){let a=x/1800*(pts.length-1),b=Math.floor(a);noise=noise*.93+(r()-.5)*5;let y=pts[b]+(pts[b+1]-pts[b])*(a-b)+noise+4*Math.sin(x/22);g.fillStyle=col;g.fillRect(x,y,2,610-y);if(trees&&r()<.42)pine(x,y,trees*(.3+r()),col)}}
ridge([430,470,420,500,462,390,451,365,470,510,460,394,365],'#716fae')
ridge([380,430,482,450,500,530,490,439,510,556,490,440,374],'#495998')
ridge([375,420,470,540,510,560,585,538,499,430],'#2b437b',22)
ridge([430,477,500,565,590,607,620,606,550,480],'#172e5b',48)
grad(610,900,'#959cdb','#526fb1','#1a3867')
g.save();g.translate(0,1220);g.scale(1,-1);g.globalAlpha=.44;g.drawImage(c,0,305,1800,305,0,305,1800,305);g.restore()
for(let i=0;i<1800;i++){let y=r()*290;g.fillStyle=i%2?'#cadfff30':'#10285630';g.fillRect(r()*1800,610+y,r()*85,1+r()*2);if(i<420){g.fillStyle='#ffedbe66';g.fillRect(1320+(r()-.5)*(90+y*.95)-29,610+y,r()*62,1+r()*3)}}
for(let side of [0,1]){for(let x=0;x<720;x++){let y=645+x*.39+Math.sin(x/70)*10+(side?75:0);let X=side?1799-x:x;g.fillStyle='#0c2044';g.fillRect(X,y,1,900-y);if(r()<.14)pine(X,y+15,(1-x/720)**2*(60+r()*270)+15,'#0c2044')}}
let shade=g.createLinearGradient(0,0,1160,0);shade.addColorStop(0,'#08193c99');shade.addColorStop(1,'#08193c00');g.fillStyle=shade;g.fillRect(0,0,1200,900)
})()

