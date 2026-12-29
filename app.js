'use strict';
const {decodeHeartRate,stats,zoneIndex,duration}=CardioCore;
const $=id=>document.getElementById(id), KEY='flostone.history.v1', SETTINGS='flostone.settings.v1';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
let history=read(KEY,[]);if(!Array.isArray(history))history=[];
let maxHR=Number(read(SETTINGS,{}).maxHR)||null;
let device=null, characteristic=null, connecting=false, mode='none', live=null, lastAt=0, contact=null, session=null, demoTimer=null, demoStart=0;
const zoneNames=['Below 50%','Zone 1','Zone 2','Zone 3','Zone 4','Zone 5'], zoneColors=['#838b87','#8197c0','#8bc5c6','#c7fb77','#efbd6a','#ff907d'];
const now=()=>performance.now();
function elapsed(){return session?session.acc+(session.state==='running'?(now()-session.since)/1000:0):0;}
function notice(msg=''){$('notice').textContent=msg;$('notice').classList.toggle('show',Boolean(msg));}
function setMode(next){mode=next;live=null;lastAt=0;contact=null;renderConnection();}
function renderConnection(){
  $('dot').className='dot '+(mode==='sensor'?'live':mode==='demo'?'demo':'');
  $('deviceTitle').textContent=mode==='demo'?'Simulation mode':device?.name||'Polar H10';
  $('deviceStatus').textContent=connecting?'Connecting…':mode==='sensor'?'Connected via Bluetooth':mode==='demo'?'Synthetic readings — not your heart rate':'Not connected';
  $('connect').disabled=connecting||mode==='sensor'||session?.source==='demo';$('disconnect').disabled=mode!=='sensor'||connecting;
  $('demo').disabled=connecting||mode==='sensor'||session?.source==='sensor';$('demo').textContent=mode==='demo'?'Exit demo':'Try demo';
}
function receive(m){
  contact=m.contact;lastAt=now();live=m.contact===false||!Number.isFinite(m.bpm)||m.bpm<=0?null:m.bpm;
  if(session?.state==='running'&&session.source===mode){if(live!==null)session.samples.push({t:elapsed(),bpm:live,rr:m.rr||[]});else closeReading();}
  render();
}
function onMeasurement(e){try{receive(decodeHeartRate(e.target.value));}catch{notice('A malformed Bluetooth measurement was ignored.');}}
function cleanup(){if(characteristic){characteristic.removeEventListener('characteristicvaluechanged',onMeasurement);characteristic=null;}}
function closeReading(){const last=session?.samples.at(-1);if(last&&last.end===undefined)last.end=elapsed();}
function disconnected(){closeReading();cleanup();if(mode==='sensor'){setMode('none');notice('Sensor disconnected. The workout timer continues; reconnect to resume heart-rate recording.');}render();}
async function connect(){
  if(!navigator.bluetooth||!window.isSecureContext){notice('Bluetooth requires a supported Chrome/Edge browser on HTTPS or localhost. You can still try demo mode.');return;}
  if(mode==='demo')stopDemo();notice();connecting=true;renderConnection();
  try{
    const selected=await navigator.bluetooth.requestDevice({filters:[{services:['heart_rate']},{namePrefix:'Polar H10'}],optionalServices:['heart_rate']});
    if(device)device.removeEventListener('gattserverdisconnected',disconnected);device=selected;device.addEventListener('gattserverdisconnected',disconnected);
    const gatt=await device.gatt.connect();const service=await gatt.getPrimaryService('heart_rate');characteristic=await service.getCharacteristic('heart_rate_measurement');
    characteristic.addEventListener('characteristicvaluechanged',onMeasurement);setMode('sensor');await characteristic.startNotifications();notice();
  }catch(e){cleanup();if(device?.gatt?.connected)device.gatt.disconnect();setMode('none');notice(e.name==='NotFoundError'?'No sensor selected. Wear the H10 and try again.':`Could not connect: ${e.message}. Check Bluetooth and other connected apps.`);}
  finally{connecting=false;render();}
}
function stopDemo(){clearInterval(demoTimer);demoTimer=null;setMode('none');}
function toggleDemo(){if(session)return notice('Finish the current workout before changing input modes.');if(mode==='demo'){stopDemo();notice();render();return;}setMode('demo');notice('Demo uses synthetic heart-rate values. Demo sessions are clearly labeled.');demoStart=now();const tick=()=>{const t=(now()-demoStart)/1000;receive({bpm:Math.round(118+18*Math.sin(t/22)+4*Math.sin(t/3)),contact:true,rr:[]});};tick();demoTimer=setInterval(tick,1000);render();}
function start(){if(session||mode==='none')return;session={id:crypto.randomUUID(),started:new Date().toISOString(),activity:$('activity').value,source:mode,maxHR,state:'running',acc:0,since:now(),samples:[]};notice();render();}
function freeze(){session.acc=elapsed();session.state='paused';closeReading();}
function pause(){if(!session)return;if(session.state==='running')freeze();else{session.state='running';session.since=now();}render();}
function finish(){if(!session)return;if(session.state==='running')freeze();const {id,started,activity,source,maxHR,samples,acc}=session;const record={id,started,ended:new Date().toISOString(),duration:acc,activity,source,maxHR,samples,summary:stats(samples,acc,maxHR)};
  const next=[record,...history];try{localStorage.setItem(KEY,JSON.stringify(next));history=next;}catch{notice('Could not save locally. Export this workout to keep its data; then free browser storage and try Finish again.');download(JSON.stringify(record,null,2),`flostone-${id}.json`,'application/json');render();return;}
  session=null;notice();render();showTab('history');
}
function render(){
  renderConnection();const t=elapsed(), effectiveMax=session?session.maxHR:maxHR, recent=live!==null&&now()-lastAt<3500;const s=session?stats(session.samples,t,session.maxHR):{avg:null,peak:null,seconds:0,zones:[0,0,0,0,0,0],count:0};
  $('bpm').textContent=recent?live:'—';$('readingStatus').textContent=recent?(mode==='demo'?'Simulated reading':(effectiveMax?zoneNames[zoneIndex(live,effectiveMax)]+' · live sensor':'Live sensor reading')):contact===false?'Check strap contact':mode==='none'?'Connect your chest strap to begin.':'Waiting for a fresh reading…';
  $('average').textContent=s.avg??'—';$('peak').textContent=s.peak??'—';$('timer').textContent=duration(t);$('activity').disabled=!!session;
  $('start').disabled=!!session||mode==='none'||connecting;$('pause').disabled=!session;$('finish').disabled=!session;$('pause').textContent=session?.state==='paused'?'Resume':'Pause';
  $('sessionState').textContent=session?(session.source==='demo'?'Demo · ':'')+(session.state==='running'?'Recording':'Paused'):'Ready to train';
  $('coverage').textContent=session?`${s.count} HR readings · ${duration(s.seconds)} with HR coverage`:'Heart-rate samples will be logged during the workout.';
  const max=session?session.maxHR:maxHR;$('zoneHint').textContent=max?`Based on ${max} BPM personal maximum · recorded time only`:'Set your personal maximum HR in Settings to see zones.';
  $('zones').replaceChildren();zoneNames.forEach((name,i)=>{const row=document.createElement('div');row.className='zone';const label=document.createElement('span');label.textContent=name;const bar=document.createElement('div');bar.className='zonebar';const fill=document.createElement('i');fill.style.background=zoneColors[i];fill.style.width=`${s.seconds?100*s.zones[i]/s.seconds:0}%`;bar.append(fill);const value=document.createElement('span');value.className='zone-time';value.textContent=max?duration(s.zones[i]):'—';row.append(label,bar,value);$('zones').append(row);});
  drawChart(session?.samples||[],t);
}
function drawChart(samples,t){const canvas=$('chart');if(canvas.offsetWidth===0)return;const width=canvas.clientWidth,height=canvas.clientHeight,dpr=devicePixelRatio||1;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);const c=canvas.getContext('2d');c.scale(dpr,dpr);const left=36,top=12,right=12,bottom=26,w=width-left-right,h=height-top-bottom;const start=Math.max(0,t-300),end=Math.max(300,t),visible=samples.filter(s=>s.t>=start);const lo=Math.min(40,...visible.map(s=>s.bpm)),hi=Math.max(200,...visible.map(s=>s.bpm));const x=s=>left+(s-start)/(end-start)*w,y=b=>top+h-(b-lo)/(hi-lo)*h;c.font='11px system-ui';c.fillStyle='#a4b0a8';c.strokeStyle='#303b35';for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4,py=y(v);c.beginPath();c.moveTo(left,py);c.lineTo(width-right,py);c.stroke();c.fillText(Math.round(v),0,py+4);}for(let i=0;i<=4;i++){const v=start+(end-start)*i/4;c.textAlign=i===4?'right':i===0?'left':'center';c.fillText(duration(v).slice(3),x(v),height-5);}c.textAlign='left';c.strokeStyle='#c7fb77';c.fillStyle='#c7fb77';c.lineWidth=2;c.beginPath();let prev=null;for(const s of visible){if(!prev||s.t-prev.t>3||prev.end!==undefined)c.moveTo(x(s.t),y(s.bpm));else c.lineTo(x(s.t),y(s.bpm));prev=s;}c.stroke();if(prev){c.beginPath();c.arc(x(prev.t),y(prev.bpm),3,0,Math.PI*2);c.fill();}else{c.fillStyle='#a4b0a8';c.textAlign='center';c.fillText('Start a workout to plot your readings',left+w/2,top+h/2);}}
function download(value,filename,type){const url=URL.createObjectURL(new Blob([value],{type}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function csv(record){const lines=['active_seconds,heart_rate_bpm,rr_intervals_ms'];for(const sample of record.samples)lines.push(`${sample.t.toFixed(3)},${sample.bpm},"${(sample.rr||[]).map(v=>v.toFixed(2)).join(';')}"`);download(lines.join('\n'),`flostone-${record.source}-${record.started.slice(0,10)}-${record.id.slice(0,8)}.csv`,'text/csv');}
function element(tag,txt,cls){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;}
function renderHistory(){const real=history.filter(r=>r.source==='sensor'),total=real.reduce((a,r)=>a+r.duration,0);$('historySummary').replaceChildren();for(const [label,value] of [['Real workouts',real.length],['Training time',duration(total)],['Demo workouts',history.length-real.length]]){const p=element('div',undefined,'panel');p.append(element('div',label,'eyebrow'),element('div',String(value),'smallval'));$('historySummary').append(p);}$('historyList').replaceChildren();if(!history.length){$('historyList').append(element('div','No saved sessions yet. Finish a workout to see it here.','empty'));return;}for(const r of history){const row=element('div',undefined,'history-row'),a=element('div'),b=element('div'),c=element('div'),actions=element('div',undefined,'history-actions');a.append(element('strong',r.activity+(r.source==='demo'?' · Demo':'')),element('small',new Date(r.started).toLocaleString()));b.append(element('strong',duration(r.duration)),element('small','Active duration'));c.append(element('strong',`${r.summary.avg??'—'} / ${r.summary.peak??'—'} BPM`),element('small','Avg / peak'));const detail=element('button','Details','ghost');detail.onclick=()=>{const existing=row.nextElementSibling;if(existing?.classList.contains('session-detail')){existing.remove();detail.textContent='Details';return;}const panel=element('div',undefined,'session-detail');panel.append(element('p',`HR coverage: ${duration(r.summary.seconds)} · ${r.summary.count} readings`));if(r.maxHR){panel.append(element('p',`Maximum HR used: ${r.maxHR} BPM`));r.summary.zones.forEach((v,i)=>panel.append(element('p',`${zoneNames[i]}: ${duration(v)}`)));}else panel.append(element('p','No maximum HR was configured for this workout.'));row.after(panel);detail.textContent='Hide details';};const exp=element('button','CSV','ghost');exp.onclick=()=>csv(r);const del=element('button','Delete','danger ghost');del.onclick=()=>{if(!confirm('Delete this workout from this browser?'))return;const next=history.filter(x=>x.id!==r.id);try{localStorage.setItem(KEY,JSON.stringify(next));history=next;renderHistory();}catch{alert('Could not update browser storage.');}};actions.append(detail,exp,del);row.append(a,b,c,actions);$('historyList').append(row);}}
function showTab(tab){for(const id of ['workout','history','settings'])$(id).hidden=id!==tab;document.querySelectorAll('.tab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===tab)));if(tab==='history')renderHistory();if(tab==='settings')$('maxHR').value=maxHR??'';if(tab==='workout')render();}
$('connect').onclick=connect;$('disconnect').onclick=()=>{if(device?.gatt?.connected)device.gatt.disconnect();else disconnected();};$('demo').onclick=toggleDemo;$('start').onclick=start;$('pause').onclick=pause;$('finish').onclick=finish;
$('exportAll').onclick=()=>download(JSON.stringify(history,null,2),'flostone-history.json','application/json');
$('saveSettings').onclick=()=>{const input=$('maxHR');if(input.value&&!input.checkValidity())return input.reportValidity();const next=input.value?Number(input.value):null;try{localStorage.setItem(SETTINGS,JSON.stringify({maxHR:next}));maxHR=next;$('settingsStatus').textContent='Saved. Changes apply to future sessions.';render();}catch{$('settingsStatus').textContent='Could not save settings.';}};
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));window.addEventListener('resize',render);window.addEventListener('beforeunload',e=>{if(session){e.preventDefault();e.returnValue='';}});setInterval(render,500);render();
