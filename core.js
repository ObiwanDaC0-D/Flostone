/* Bluetooth SIG Heart Rate Measurement (0x2A37). */
(function(root){
  function decodeHeartRate(v){
    if(v.byteLength<2) throw Error('Incomplete measurement');
    const flags=v.getUint8(0), wide=Boolean(flags&1); let i=1;
    if(v.byteLength<i+(wide?2:1)) throw Error('Incomplete heart rate');
    const bpm=wide?v.getUint16(i,true):v.getUint8(i); i+=wide?2:1;
    const contact=flags&4?Boolean(flags&2):null;
    if(flags&8){if(v.byteLength<i+2)throw Error('Incomplete energy field');i+=2;}
    const rr=[]; if(flags&16){while(i+1<v.byteLength){rr.push(v.getUint16(i,true)*1000/1024);i+=2;}}
    return {bpm,contact,rr};
  }
  function stats(samples,elapsed,maxHR){
    const valid=samples.filter(s=>Number.isFinite(s.bpm)&&s.bpm>0&&s.t>=0&&s.t<=elapsed);
    let sum=0, seconds=0, peak=null;const zones=[0,0,0,0,0,0];
    for(let i=0;i<valid.length;i++){
      const s=valid[i];peak=Math.max(peak||0,s.bpm);
      const dt=Math.max(0,Math.min(3,(valid[i+1]?.t??elapsed)-s.t,(s.end??elapsed)-s.t,elapsed-s.t));
      // Never bridge sensor outages or pauses. A reading is valid for up to 3 s.
      sum+=s.bpm*dt;seconds+=dt;
      if(maxHR)zones[zoneIndex(s.bpm,maxHR)]+=dt;
    }
    return {avg:seconds?Math.round(sum/seconds):valid.length?Math.round(valid.reduce((a,s)=>a+s.bpm,0)/valid.length):null,peak,seconds,zones,count:valid.length};
  }
  function zoneIndex(bpm,max){const p=bpm/max;return p<.5?0:p<.6?1:p<.7?2:p<.8?3:p<.9?4:5;}
  function duration(s){let n=Math.floor(Math.max(0,s));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');}
  const api={decodeHeartRate,stats,zoneIndex,duration};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CardioCore=api;
})(globalThis);
