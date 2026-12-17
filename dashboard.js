
const $=id=>document.getElementById(id),pct=x=>(100*x).toFixed(1)+'%',names=['头部','左腕','右腕','Grid'],color=i=>['#2861cd','#ca6420','#00836a','#9250b0','#b64062','#418293'][i%6];
let state={},node=null,key='',frame=0,view=0,arm=1,playing=true,locked=false,loaded=false,zoom=null,reviewFrames=[],rp=0,obs=imageForDashboard(),cache=new Map(),pending=false;
const ready=()=>state.alive&&state.phase==='等待选择';
function buttons(id,items,active,fn){$(id).replaceChildren(...items.map((s,i)=>{let b=document.createElement('button');b.textContent=s;b.className=i===active?'active':'';b.onclick=()=>fn(i);return b}))}
function tabs(){buttons('views',names,view,i=>{view=i;tabs();layout()});buttons('arms',['左臂','右臂'],arm,i=>{arm=i;tabs();draw()})}
function inputSetup(){
 const robot=$('inputMode').value==='s1', playback=$('demoSource').value==='replay';
 $('demoSetup').hidden=robot;$('armSetup').hidden=!robot;
 $('prompt').placeholder=robot?'留空按所选手臂执行挂杯任务':'留空按示教选臂';
 $('auto').disabled=robot||state.alive;
 $('start').disabled=robot?!state.station:!$('ep').value;
 $('inputNote').textContent=robot?'每轮用真机三视角和实测状态，保留任务首帧与最近 8 帧。'+(state.station==='execute'?'每段动作须在工作站确认。网页停止不能替代实体急停。':'只读预演，不驱动机器人。'):
 playback?'每 32 帧从录像更新三视角和状态。所选动作不改变下一轮观测。':'选择候选后，用预测末帧和动作末状态进入下一轮。';
}
$('inputMode').onchange=$('demoSource').onchange=inputSetup;
async function takeAndExpand(){
 if(state.auto){await send('manual');if($('message').textContent)return}
 $('sampling').showModal()
}
async function send(action,extra={}){if(offline||session.headless)return;
 if(pending)return;
 if(action==='expand'&&!ready())return;
 let data={action,node:state.node,run:state.run,...extra};
 for(let k of ['ep','count','keep','steps','limit'])data[k]=+$(k).value;
 for(let k of ['auto','vary'])data[k]=$(k).checked;
 data.prompt=$('prompt').value;
 if(action==='start'){
  data.source=$('inputMode').value==='s1'?'s1':$('demoSource').value;
  if(data.source==='s1'){data.arm=$('robotArm').value;data.auto=false}
 }
 if(state.source==='s1'&&['best','pick'].includes(action)){
  data.confirm=state.settings.permission;
  if(data.confirm==='execute'&&!window.confirm('将候选 '+((extra.pick??node.best)+1)+' 提交至 S1 工作站，请现场确认工作区安全。'))return;
 }
 if(['expand','start'].includes(action)&&(!Number.isInteger(data.count)||!Number.isInteger(data.keep)||data.count>32||data.keep<1||data.keep>8||data.keep>data.count)){alert('采样数最多 32，保留数为 1–8 且不能超过采样数');return}
 pending=true;
 try{let res=await fetch(endpoint+'/control',{method:'POST',headers:{'X-Token':session.token,'Content-Type':'application/json'},body:JSON.stringify(data)});if(!res.ok)throw Error(await res.json());$('message').textContent='';document.querySelectorAll('dialog[open]').forEach(d=>d.close())}catch(e){$('message').textContent=e.message}
 setTimeout(()=>pending=false,650)
}
function pic(i,k){return '<figure onclick="openView('+i+','+k+')"><canvas id="im'+i+'_'+k+'" width="320" height="180"></canvas><figcaption>'+names[k]+'</figcaption></figure>'}
$('obs').innerHTML=[0,1,2].map(k=>pic(-1,k)).join('')
function layout(){
 if(!node)return;
 let cs=node.candidates;
 $('cards').style.setProperty('--n',Math.min(4,Math.max(2,cs.length)));
 $('cards').innerHTML=cs.map(({id:i})=>`<article id="card${i}" style="--c:${color(i)}"><div class="between"><h2>候选 ${i+1}</h2><b id="tag${i}" class="badge"></b></div><div class="tiles">${[view,...[0,1,2,3].filter(k=>k!==view)].map(k=>pic(i,k)).join('')}</div><div class="between"><div><small id="metric${i}">末帧进度</small><div class="score" id="score${i}"></div></div><small id="now${i}"></small></div><div class="meter"><i id="bar${i}"></i></div><small id="gr${i}"></small><details><summary>查看采样指令</summary><div id="label${i}"></div></details><button id="choose${i}" onclick="send('pick',{pick:${i}})"></button></article>`).join('');
 updateCards();draw();if(offline)markChosen(state,state.node)
}
function updateCards(){for(let c of node.candidates){
 const i=c.id,w=i===node.best,p=c.scores?.at(-1);
 $('card'+i).classList.toggle('win',w);$('tag'+i).textContent=w?'✓ 推荐':c.status==='MVA'?'去噪中':c.status;
 const card=$('card'+i),hero=card.querySelector('figure');
 if(!c.frames){
 card.dataset.note=hero.dataset.note=c.status==='MVA'?'正在生成 · '+c.step+' / '+state.steps:c.status==='渲染 Grid'?'正在渲染控制视频':'排队中';
 }else{delete card.dataset.note;delete hero.dataset.note}
 $('metric'+i).textContent=c.scores?'末帧预测进度':c.frames?'正在评分':c.status==='MVA'?'去噪步数':'等待画面';
 $('score'+i).textContent=c.scores?pct(p):c.status==='MVA'?c.step+' / '+state.steps:'—';
 $('bar'+i).style.cssText='background:'+color(i)+';width:'+Math.max(0,Math.min(100,100*(c.scores?p:c.step/state.steps)))+'%';
 $('choose'+i).className=w?'primary':'';$('choose'+i).textContent=w?(state.auto&&!state.atLimit?'立即采用':'选择这条并继续'):'选择候选 '+(i+1)+' →';if(state.source==='s1')$('choose'+i).textContent=c.blocked?'检查未通过':state.settings.permission==='execute'?'提交候选 '+(i+1)+' 至工作站':'仅记录选择并重新采集';
 $('choose'+i).disabled=!ready()||!!(state.source==='s1'&&c.blocked);
 if(c.blocked){$('tag'+i).textContent='仅预览';$('choose'+i).title=$('tag'+i).title=c.blocked}
 $('label'+i).textContent=c.label;
}}
function go(f){playing=false;frame=Math.min(31,Math.max(0,Math.round(f)));draw()}
function openView(i,k){if(i>=0&&!node.candidates[i]?.frames)return;zoom=[i,k];$('zt').textContent=(i<0?'当前观测':'候选 '+(i+1))+' · '+names[k];$('big').hidden=false;$('large').hidden=true;$('zs').max=31;$('zoom').showModal();draw()}
let movieState;
function openMovie(){
 movieState={node:node.id,run:state.run,rounds:node.depth+Number(node.best!=null)};
 $('movieFps').value='15';
 $('movieInfo').textContent='EP '+state.ep+' · 当前分支 · '+movieState.rounds+' 轮。固定三视角主画面，右侧对比候选，底部展示全程进度和选择记录。';
 $('movieMsg').textContent='';movieLength();$('saveMovie').showModal()
}
function movieLength(){
 $('movieLength').textContent='合并视频 · '+(movieState.rounds*32/+$('movieFps').value).toFixed(1)+' 秒 · 1600 × 1080';
}
async function saveVideo(){
 const btn=$('download'),msg=$('movieMsg');
 btn.disabled=true;msg.textContent='正在合成视频，请保持页面打开…';
 try{
 const res=await fetch(endpoint+'/export',{method:'POST',headers:{'X-Token':session.token,'Content-Type':'application/json'},body:JSON.stringify({...movieState,fps:+$('movieFps').value})});
 if(!res.ok)throw Error(res.status===403?'请刷新网页后重试':await res.json());
 const a=document.createElement('a');a.href=URL.createObjectURL(await res.blob());
 a.download=res.headers.get('Content-Disposition').split('filename=')[1];a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 msg.textContent='已发起下载，服务器也已保留副本。'
 }catch(e){msg.textContent=e.message}finally{btn.disabled=false}
}
function review(){if(offline)return archiveReview();
 let n=node,parts=[];if(n.best!=null)parts.push(n.candidates[n.selected??n.best].frames);
 while(n.parent!==null){let id=n.choice;n=state.nodes[n.parent];parts.push(n.candidates[id].frames)}
 reviewFrames=parts.reverse().flat();if(!reviewFrames.length)return;
 zoom=null;rp=0;playing=true;$('zt').textContent=state.source==='s1'?'模型预测回放 · 非实拍':'分支回放 · 末轮预览推荐动作';$('big').hidden=true;$('large').hidden=false;$('zs').max=reviewFrames.length-1;$('zoom').showModal();draw()
}
$('seek').oninput=e=>go(+e.target.value);$('zs').oninput=e=>{if(zoom)go(+e.target.value);else{rp=+e.target.value;playing=false;draw()}}
function paint(){
 if(!node)return
 for(let k=0;k<3;k++)if(obs.naturalWidth)$('im-1_'+k).getContext('2d').drawImage(obs,384*k,0,384,216,0,0,320,180);
 for(let c of node.candidates){
 if(!c.frames)continue;
 let img=cache.get(c.frames[frame]);if(!img?.naturalWidth)continue;
 [0,2,3,1].forEach((q,k)=>$('im'+c.id+'_'+k).getContext('2d').drawImage(img,q%2*320,Math.floor(q/2)*180,320,180,0,0,320,180))
 }
 if($('zoom').open&&zoom)$('big').getContext('2d').drawImage($('im'+zoom.join('_')),0,0,640,360)
}
function draw(){
 if(!node)return;
 $('seek').value=frame;$('counter').textContent=String(frame+1).padStart(2,'0')+' / 32';$('play').textContent=playing?'Ⅱ 暂停':'▶ 播放';
 if($('zoom').open){$('zp').textContent=$('play').textContent;$('zs').value=zoom?frame:rp;$('ztm').textContent=zoom?$('counter').textContent:(rp+1)+' / '+reviewFrames.length;if(!zoom)$('large').src=source(reviewFrames[rp])}
 for(let c of node.candidates){
 if(c.frames)for(let j=0;j<6;j++){let url=c.frames[(frame+j)%32];if(!cache.has(url)){let im=imageForDashboard();cache.set(url,im);im.onload=paint;im.src=source(url)}}
 if(c.grip)$('gr'+c.id).textContent='夹爪指令　左 '+Math.round(c.grip[frame][0])+'　右 '+Math.round(c.grip[frame][1]);
 if(c.scores)$('now'+c.id).textContent='当前 '+pct(c.scores[2+Math.floor((frame+1)/4)])
 }
 paint();graphs()
}
let last=0;
function animate(t){if(playing&&node&&(node.candidates.some(c=>c.frames||node.mva===false&&c.xyz)||($("zoom").open&&!zoom))&&!document.hidden&&t-last>=1000/(30*+$('speed').value)){last=t;if($('zoom').open&&!zoom)rp=(rp+1)%reviewFrames.length;else frame=(frame+1)%32;draw()}requestAnimationFrame(animate)}animate(0);
function graphs(){
 let cs=node.candidates.filter(c=>c.xyz),scores=cs.filter(c=>c.scores),all=scores.flatMap(c=>c.scores.slice(2)),lo=Math.floor(Math.min(0,...all)*10)/10,hi=Math.ceil(Math.max(.1,...all)*10)/10;
 const x=k=>48+445*k/32,y=p=>154-(p-lo)*138/(hi-lo);
 $('legend').innerHTML=scores.map(c=>'<b style="color:'+color(c.id)+'">● '+(c.id+1)+'　'+pct(c.scores[2+Math.floor((frame+1)/4)])+'</b>　').join('');
 $('plot').innerHTML=[lo,(lo+hi)/2,hi].map(p=>`<path d="M48 ${y(p)}H493" stroke="#e1e7ef"/><text x="2" y="${y(p)+4}" font-size="12">${Math.round(p*100)}%</text>`).join('')+[0,8,16,24,32].map(k=>`<text x="${x(k)-6}" y="175" font-size="12">${k}</text>`).join('')+scores.map(c=>`<polyline fill="none" stroke="${color(c.id)}" stroke-width="2.5" points="${c.scores.slice(2).map((p,k)=>[x(k*4),y(p)].join(',')).join(' ')}"/>`).join('')+`<path stroke="#233855" stroke-dasharray="4 3" d="M${x(frame+1)} 8V154"/>`;
 if(!cs.length){$('xy').innerHTML='';$('distance').textContent='等待动作轨迹';return}
 let pts=cs.flatMap(c=>c.xyz.map(p=>p[arm])),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),X=Math.min(...xs),Y=Math.min(...ys),sx=Math.max(...xs)-X,sy=Math.max(...ys)-Y,scale=Math.min(380/(sx+.001),146/(sy+.001))
 let pt=p=>[215+(p[arm][0]-X-sx/2)*scale,90-(p[arm][1]-Y-sy/2)*scale]
 $('xy').innerHTML=cs.map(c=>{let [u,v]=pt(c.xyz[frame]);return `<polyline fill="none" stroke="${color(c.id)}" stroke-width="2" points="${c.xyz.map(pt).join(' ')}"/><circle fill="${color(c.id)}" cx="${u}" cy="${v}" r="5"/>`}).join('')
 let dist=Math.max(...cs.flatMap(a=>cs.map(b=>Math.hypot(...a.xyz[frame][arm].map((p,k)=>p-b.xyz[frame][arm][k])))))
 $('distance').textContent='当前最大空间距离 '+(100*dist).toFixed(1)+' cm · 含高度差'
}
$('plot').onpointermove=$('plot').onclick=e=>{let b=$('plot').getBoundingClientRect();go(((e.clientX-b.left)/b.width*510-48)*32/445-1)};
document.onkeydown=e=>{if(!node||/INPUT|SELECT|BUTTON|SUMMARY/.test(e.target.tagName)||document.querySelector('dialog[open]'))return;if(e.code==='Space'){e.preventDefault();playing=!playing}if(e.key==='ArrowLeft')go(frame-1);if(e.key==='ArrowRight')go(frame+1)}

function duration(t){
 const sec=Math.ceil(t);
 return sec<60?sec+' 秒':Math.floor(sec/60)+' 分'+(sec%60?' '+sec%60+' 秒':'')
}
function showWait(s,cs,done){
 const t=s.timing||{}, m=cs.filter(c=>c.frames).length, n=cs.length||s.settings.keep;
 const cur=cs.find(c=>!c.frames), live=s.alive, completed=ready();
 const status=cur?.status==='MVA'?'去噪 '+cur.step+' / '+s.steps:cur?.status==='渲染 Grid'?'渲染 Grid':s.phase;
 const where=cur?'候选 '+(cur.id+1)+' / '+n+' · ':'';
 $('decision').hidden=!completed;
 $('wait').classList.toggle('hold',s.paused);
 $('workTitle').textContent=!s.alive?'已结束':s.paused?'已暂停 · 右侧为恢复后用时':completed?'本轮评分完成':where+status;
 $('workBar').parentElement.title='按候选处理阶段估算本轮进度，完成 Grid 占 50%，去噪占 40%，出帧和评分各占 5%';
 $('workBar').style.width=100*cs.reduce((v,c)=>v+(c.scores?1:c.frames ? .95 : c.xyz ? .5+.4*Math.min(1,c.step/s.steps):0),0)/n+'%';
 $('workInfo').textContent='画面 '+m+'/'+n+'　评分 '+done+'/'+n+'　本轮已用 '+(t.spent==null?'—':duration(t.spent));
 const eta=x=>!live?'—':x==null?'估算中':x<=0?'等待出帧':'约 '+duration(x);
 $('nextTime').textContent=m===n?'已出齐':eta(t.next);
 $('roundTime').textContent=completed?'已完成':eta(t.round);
 $('totalTime').textContent=completed&&s.atLimit?'已完成':!s.auto?'手动模式':eta(t.total);
 $('times').title='依据本任务已生成的 '+(t.samples||0)+' 条视频估算，含每轮自动等待和约 2 秒评分收尾。暂停时间不计入。';
 if(!completed)$('detail').textContent=(s.paused?'暂停中 · ':'')+where+status+' · 已用 '+duration(t.stage||0);
 $('transportBox').hidden=!m;
 $('playLabel').textContent='同步回放 · '+m+' 条';
}

const starts=session.starts,filters=['splitFilter','armFilter','resultFilter','epSearch'];
const modes={success:'成功',missing:'抓空',drop:'滑落',deviate:'偏移',wrongplaces:'位置错误',unstable:'不稳定',wrong:'错误'};
for(const mode of new Set(Object.values(starts).map(v=>v.mode)))$('resultFilter').add(new Option(mode==='success'?'成功':(modes[mode]||mode)+' · '+mode,mode));
function previewStart(){
 const ep=$('ep').value;
 $('startViews').hidden=$('captions').hidden=$('start').disabled=!ep;
 if(ep&&!offline&&!stationPage)$('startViews').src=endpoint+'/starts/'+ep+'.jpg';
}
function fillStarts(preferred){
 const [split,side,result,query]=filters.map(k=>$(k).value.trim());
 const arr=Object.values(starts).filter(v=>(!split||v.split===split)&&(!side||v.arm===side)&&(!result||(result==='failure'?v.mode!=='success':result===v.mode))&&String(v.ep).padStart(6,'0').includes(query));
 const list=$('ep'),prev=preferred??list.value;
 list.replaceChildren(...arr.map(v=>new Option(v.split+' '+v.ep+' · '+v.arm+'臂 · '+(modes[v.mode]||v.mode),v.ep)));
 if(arr.some(v=>v.ep==prev))list.value=prev;
 $('numStarts').textContent=arr.length+' / '+Object.keys(starts).length+' 条 · 结果标签来自真实示教';
 $('shuffle').disabled=state.alive||arr.length<2;
 previewStart()
}
for(const id of filters)$(id).oninput=()=>fillStarts();
$('shuffle').onclick=()=>{let el=$('ep');el.selectedIndex=(el.selectedIndex+1+Math.floor(Math.random()*(el.length-1)))%el.length;previewStart()};
$('ep').onchange=previewStart;fillStarts(197);
let changingRoute=false
$('mvaToggle').onclick=async()=>{
 if(!session.headless||!state.alive||changingRoute)return
 changingRoute=true
 const mva=!state.next_mva
 $('mvaToggle').disabled=true
 try{
  const r=await fetch(endpoint+'/mode',{method:'POST',headers:{'X-Token':session.token,'Content-Type':'application/json'},
   body:JSON.stringify({run:state.run,mva}),signal:AbortSignal.timeout(4000)})
  if(!r.ok)throw Error()
  $('message').textContent=''
 }catch{$('message').textContent='切换未确认，请以实际轮次显示为准。'}
 finally{changingRoute=false}
}
function render(s){
 if(stationPage){
  if(!s.live||s.station!==session.station||!!s.headless!==!!session.headless)return stationUnavailable()
  $('stationHelp').hidden=$('retryStation').hidden=true
  $('stationStatus').textContent=s.run?'已连接工控机。当前任务结束后，重新运行部署脚本可开始下一次观测。':'已连接工控机。新建任务后选择左臂或右臂，开始采样时获取真实首帧。'
  if(session.headless){
   document.body.dataset.monitor='1'
   $('stationLegacy').hidden=true
   $('routePanel').hidden=false
   $('stationStatus').textContent='工控机独立运行 · '+(s.station==='execute'?'每段动作须在现场终端确认':'仅观测，不执行动作')+'。关闭网页不影响取动作。'
   $('mvaToggle').setAttribute('aria-checked',String(s.next_mva))
   $('mvaToggle').textContent='下一轮 MVA · '+(s.next_mva?'开':'关')
   $('mvaToggle').disabled=changingRoute||!s.alive||s.planning_round>=s.settings?.limit
   $('routeStatus').textContent=(s.planning_round?'第 '+s.planning_round+' 轮 · '+(s.active_mva?'MVA + Value 筛选':'Lumo3 单条直出'):'等待工控机启动')+'　'+(s.phase||'')+'　切换不改变当前动作。'
  }
  if(!s.run){
   $('inputMode').value='s1'
   $('auto').checked=false
   $('welcome').querySelector('h1').textContent='开始 S1 真机观测'
  }
 }
 const robot=s.settings?.source==='s1', playback=s.settings?.source==='replay', exec=robot&&s.settings.permission==='execute';
 $('stationOption').disabled=!s.station;
 $('stationOption').textContent='真机推理 · '+(s.station==='execute'?'现场逐段确认':s.station?'只读观测':'未配置工作站');
 if(s.settings&&s.run!==state.run){
 $('inputMode').value=robot?'s1':'offline';$('demoSource').value=playback?'replay':'simulation';$('robotArm').value=s.settings.arm||'左';
 $('sampling').close();$('config').close();
 for(let k of ['steps','limit','ep','prompt','keep','count'])$(k).value=s.settings[k]
 for(let k of ['auto','vary'])$(k).checked=s.settings[k]
 filters.forEach(k=>$(k).value='');fillStarts(s.settings.ep);
 arm=(robot?s.settings.arm:starts[s.settings.ep]?.arm)==='右'?1:0;tabs()
 }
 if(state?.alive&&!s.alive)$('auto').checked=true;
 state=s;$('mode').textContent=stationPage&&!s.run?'S1 · 只读':!s.live?'只读回放':robot?(exec?'S1 · 现场确认':'S1 · 只读'):playback?'离线开环':'离线推演';
 if(!s.live){if(!loaded){$('report').src='/replay';$('report').hidden=false;loaded=true}return}
 $('live').hidden=false;
 $('shuffle').disabled=s.alive||$('ep').length<2;for(let k of [...filters,'inputMode','demoSource','robotArm','steps','limit','ep','prompt','auto'])$(k).disabled=s.alive;
 if(stationPage)$('inputMode').disabled=true
 inputSetup();$('take').hidden=robot||!s.alive;$('take').textContent=s.auto?'手动接管':'恢复自动';
 $('auto').checked=s.alive?s.auto:$('auto').checked;
 $('start').hidden=s.alive;$('setup').textContent=s.alive?'任务设置':'新建任务';
 $('configInfo').textContent=s.alive?'任务运行中，模型与指令已固定。可在追加候选时修改采样数量。':'配置完成后设置采样数量。';
 $('expand').disabled=s.alive&&!ready();$('sampleTitle').textContent=s.alive?'同一观测 · 追加候选':'设置采样';
 $('help').textContent=s.alive?'已生成的候选与分数都会保留，新增动作使用本轮相同的观测和随机噪声。':'每轮按动作差异筛选，再分别生成未来 32 帧。';
 $('pause').hidden=$('stop').hidden=!s.alive;$('pause').textContent=s.paused?'恢复推理':'暂停推理';$('pause').disabled=ready()&&!s.paused;
 $('more').disabled=$('best').disabled=!ready();$('replay').disabled=!s.nodes?.length;
 $('welcome').hidden=!!s.nodes?.length;$('layout').hidden=!s.nodes?.length;
 $('reason').textContent=s.alive?(s.phase||'正在启动')+' · '+(s.detail||'请等待模型加载'):stationPage&&!s.run?'每轮用头部、左右腕相机和实测状态更新观测。':(s.detail||'选择示教，从真实首帧开始推演。');
 $('welcome').querySelector('button').hidden=s.alive;
 if(!s.nodes?.length){$('movie').disabled=true;node=null;key='';$('title').textContent='挂杯任务';$('round').textContent='';return}
 node=s.nodes[s.node];let cs=node.candidates,done=cs.filter(c=>c.scores).length;
 const direct=node.mva===false
 document.body.toggleAttribute('data-direct',direct)
 $('movie').disabled=robot||playback||(!node.depth&&node.best==null);
 $('title').textContent='挂杯任务 · '+(robot?'S1 '+s.settings.arm+'臂':starts[s.settings.ep].split+' '+s.settings.ep);
 $('round').textContent='第 '+(node.depth+1)+' / '+s.settings.limit+' 轮　'+(s.auto?'自动':'手动');
 $('source').textContent=robot?'S1 三视角':playback?'录制帧 '+node.frame:node.depth?'MVA 末帧':'真实首帧';
 $('terminalFrame').hidden=!node.terminalObs;
 if(node.terminalObs&&$('terminalImage').getAttribute('src')!==source(node.terminalObs))$('terminalImage').src=source(node.terminalObs);
 $('timelineHint').textContent=robot?'真机不能回退。候选视频是模型预测。':playback?'下一轮按录制时间推进。':'点击历史节点可从该轮重新选择。';
 $('feedback').textContent=robot?(exec?'逐段现场确认':'只读 · 不驱动机器人')+' · '+(node.depth?'首帧 + 最近 8 帧实测':'首帧补齐历史'):playback?'动作不改变录制观测':'';
 $('pause').hidden=robot||!s.alive;
 $('replay').textContent=robot||playback?'▷ 预测回放':'▷ 分支回放';
 $('instruction').textContent=s.prompt;
 $('stage').textContent=!s.alive?'已结束':s.paused?'已暂停':s.phase;
 $('detail').textContent=ready()?'等待确认下一段 32 帧动作':s.detail||'';
 const genStep=s.backbone?.match(/step-(\d+)\.safetensors$/)?.[1]||'1880';
 const valueStep=s.value?.match(/step-(\d+)\.safetensors$/)?.[1]||'1000';
 const valueBase=s.value_backbone?.match(/step-(\d+)\.safetensors$/)?.[1]||'1880';
 $('model').textContent='MVA '+genStep+' · Value '+valueStep+'（底座 '+valueBase+'） · '+s.steps+' 步去噪';
 $('state').textContent=node.state.map(x=>x.toFixed(3)).join('  ');
 let n=cs.length,steps=cs.reduce((a,c)=>a+c.step,0),sampled=node.sampled||0;
 $('meters').innerHTML=[['Policy 采样',sampled+' 条',sampled?1:0],['Grid 渲染',cs.filter(c=>c.xyz).length,n],['MVA 生成',steps,n*s.steps],['Value 评分',done,n]].map(([label,v,t],i)=>`<div class="between"><small>${label}</small><b class="mono">${v}${i?' / '+t:''}</b></div><div class="meter"><i style="width:${100*(i?v/Math.max(t,1):t)}%"></i></div>`).join('')
 $('compare').textContent='候选对比 · '+n+' 条';
 let best=cs[node.best],ranked=cs.filter(c=>c.scores&&(!robot||!c.blocked)).map(c=>c.scores.at(-1)).sort((a,b)=>b-a)
 $('rec').textContent=best?.scores?'推荐候选 '+(1+node.best)+'　'+pct(best.scores.at(-1)):s.phase;
 $('gap').textContent=best?.scores?(ranked.length>1?'领先第二名 '+((ranked[0]-ranked[1])*100).toFixed(2)+' 个百分点 · ':'')+'按末帧预测进度排序':'已完成 '+done+' / '+n+' 条评分';
 const timed=ready()&&s.auto&&!s.atLimit&&!s.paused;
 $('stage').textContent=ready()?(s.paused?'已暂停':s.atLimit?'已达轮数上限':timed?'自动推进':'人工接管'):$('stage').textContent;
 $('detail').textContent=ready()?(s.paused?'恢复推理后继续':s.atLimit?'本次推演已完成，可回放或手动延长':timed?'无需操作，倒计时后继续':'请选择动作，或恢复自动'):$('detail').textContent;
 $('best').textContent=timed?'立即继续 · '+Math.ceil(s.remaining??5)+' 秒':best?'使用推荐动作 →':'等待评分';
 if(timed)$('rec').textContent='即将自动选择候选 '+(node.best+1)+' · '+pct(best.scores.at(-1));
 if(timed)$('gap').textContent+=' · 追加候选将切换到手动';
 $('choose'+(node.best??0))?.classList.toggle('primary',!!best);

 showWait(s,cs,done);
 if(robot){
  $('best').disabled=!ready()||!best;
  $('best').textContent=exec?'提交推荐至工作站':'记录推荐并重新采集';
  $('stage').textContent=ready()?'人工选择':s.phase;
  $('detail').textContent=s.detail||'';
  if(ready()&&!best)$('rec').textContent='暂无可用候选';
  if(node.execution)$('feedback').textContent+=' · 末轮执行 '+node.execution.executed_steps+' / 32 步';
 }
 if(session.headless){
  $('stage').textContent=s.phase
  $('round').textContent='第 '+(node.depth+1)+' / '+s.settings.limit+' 轮 · 工控机'
  $('detail').textContent=s.detail||''
  $('workTitle').textContent=s.phase
  if(direct){
   $('compare').textContent='Lumo3 直接输出 · 32 帧动作'
   $('model').textContent='保留动作与 FK 校验，不生成预测视频'
   $('meters').textContent='Policy 采样 '+sampled+' 条'
   $('workInfo').textContent='仅显示实测观测和动作轨迹'
   $('rec').textContent='Lumo3 直出'
   $('gap').textContent='本轮未评分'
   $('transportBox').hidden=!cs[0]?.xyz
   $('playLabel').textContent='轨迹帧'
  }
 }
 if(playback&&ready()){
  $('detail').textContent='只记录本轮选择，后续观测来自录像';
  if(!timed)$('best').textContent='记录推荐并读下一段';
 }
 if(!s.alive&&s.detail)$('detail').textContent=s.detail;
 
 let next=[s.run,s.node,n,ready()].join('/');
 if(next!==key){
 key=next;cache.clear();$('zoom').close();frame=0;
 obs=imageForDashboard();obs.onload=paint;obs.src=source(node.obs);
 $('timeline').replaceChildren(...s.nodes.map(n=>{let b=document.createElement('button');b.disabled=robot||playback||!ready()||n.id===s.node;b.className=n.id===s.node?'current':'';b.textContent='R'+(n.depth+1)+(n.parent===null?' 起点':' · '+n.parent+'→'+(n.choice+1));b.title='节点 '+n.id;b.onclick=()=>send('back',{target:n.id});return b}))
 $('timeline').scrollLeft=$('timeline').children[s.node].offsetLeft-$('timeline').firstChild.offsetLeft
 let a=node,history=[];while(a.parent!==null){let k=a.choice;a=s.nodes[a.parent];history.unshift('第 '+(a.depth+1)+' 轮 · 选择 '+(k+1)+'　'+(a.candidates[k].scores?pct(a.candidates[k].scores.at(-1)):'Lumo3 直出'))}
 $('history').innerText=history.join('\n');layout()
 }else{updateCards();draw();if(offline)markChosen(state,state.node)}
}
async function poll(){try{render(await(await fetch(endpoint+'/state',{signal:AbortSignal.timeout(5000)})).json());misses=0}catch(e){if(stationPage)return stationUnavailable();$('mode').textContent='连接中断 · 重试中';console.error(e);if(++misses>=3){location.hash='history';return}}setTimeout(poll,650)}
