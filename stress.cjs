function stress(source,baseline){
 const detector=s=>{const raw=s.match(/<script>([\s\S]*?)<\/script>/)[1];return new Function(raw.slice(0,raw.indexOf("const el=id"))+";return detect")()};
 const detect=detector(source),old=baseline?detector(baseline):null;
 const profiles=[["clean",[1,.65,.35,.2,.12],0,0,2],["warm",[1,.4,.18,.06],.15,.00015,5],["bright",[.4,1,.65,.4,.18],.15,.0002,8],["weak",[.12,1,.07,.35,.04],.08,.0001,4],["moderate",[1,.65,.35,.2],.4,.00015,4],["heavy",[1,.65,.35,.2],.8,.0002,4],["attack",[.8,1,.5,.3,.2],.12,.0003,18],["weak-noisy",[.12,1,.07,.35,.04],.4,.0001,4],["bright-noisy",[.4,1,.65,.4,.18],.4,.0002,8],["sine-noisy",[1],.4,0,4]];
 function rng(seed){let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296*2-1)}
 function fixture(n,sr,p,cents,amp,seed){const rand=rng(seed),freq=440*2**((n-69+cents/100)/12),phase=p[1].map(()=>rand()*Math.PI),norm=Math.hypot(...p[1]);return Float32Array.from({length:4096},(_,i)=>{const t=i/sr;let v=0;for(let j=0;j<p[1].length;j++){const k=j+1;v+=p[1][j]*Math.sin(2*Math.PI*freq*k*Math.sqrt(1+p[3]*k*k)*t+phase[j])*Math.exp(-p[4]*(1+.14*j)*t)}return amp*(v/norm+p[2]*rand())})}
 let checks=0;function assert(v,m){if(!v)throw Error(m);checks++}
 const report=[];
 for(const p of profiles){const s={profile:p[0],correct:0,wrong:0,withheld:0,maxErrorCents:0,baselineCorrect:0,baselineWrong:0,baselineWithheld:0};
 for(const sr of [44100,48000])for(const n of [50,57,59,61,63,65,71,76,83])for(const c of [-30,-12,12,30]){
 const x=fixture(n,sr,p,c,.12,87123+n*37+sr+c*13),d=detect(x,sr),o=old?old(x,sr):null;
 if(!d)s.withheld++;else if(d.note!==n)s.wrong++;else{s.correct++;s.maxErrorCents=Math.max(s.maxErrorCents,Math.abs(d.cents-c))}
 if(old){if(!o)s.baselineWithheld++;else if(o.note!==n)s.baselineWrong++;else s.baselineCorrect++}
 assert(p[0]==="heavy"?d===null:d&&d.note===n&&Math.abs(d.cents-c)<=20,"fixture "+p[0]+"/"+sr+"/"+n+"/"+c+" "+JSON.stringify(d));
 }report.push(s)}
 let rejected=0;
 for(const sr of [44100,48000])for(let seed=1;seed<=16;seed++){
 const rand=rng(seed+sr),white=Float32Array.from({length:4096},()=>.3*rand()),colored=new Float32Array(4096);let prev=0;for(let i=0;i<colored.length;i++){prev=.7*prev+.3*rand();colored[i]=.4*prev}
 const impulse=new Float32Array(4096);impulse[(seed*197)%4096]=.8;
 const clipped=fixture(60,sr,profiles[0],0,.3,seed);clipped[seed*13]=1;
 const quiet=fixture(60,sr,profiles[0],0,.002,seed);
 for(const [label,x] of [["white",white],["colored",colored],["impulse",impulse],["clipped",clipped],["quiet",quiet]]){assert(detect(x,sr)===null,"false estimate "+label+"/"+sr+"/"+seed);rejected++}
 }
 return {checks,report,rejected};
}
if(typeof module!=="undefined"&&require.main===module){const fs=require("node:fs");try{console.log(JSON.stringify(stress(fs.readFileSync(process.argv[2]||"index.html","utf8"),process.argv[3]?fs.readFileSync(process.argv[3],"utf8"):null),null,2))}catch(e){console.error(e);process.exitCode=1}}
