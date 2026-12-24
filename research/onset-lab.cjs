// Experimental offline PCM onset extraction, not used by the live device page.
function analyseOnsets(samples,sr,detect,mode="energy"){
 if(!["energy","period-residual"].includes(mode)||![44100,48000].includes(sr)||!(samples instanceof Float32Array)||samples.length>sr*10||typeof detect!=="function")return {status:"INVALID_INPUT",events:[],uncertain:[]};
 for(const v of samples)if(!Number.isFinite(v)||Math.abs(v)>=.99)return {status:"INVALID_AUDIO",events:[],uncertain:[]};
 const hop=Math.round(sr*.010),win=4096,levels=[];
 for(let i=0;i+hop<=samples.length;i+=hop){let sum=0,sq=0;for(let j=i;j<i+hop;j++){const v=samples[j];sum+=v;sq+=v*v}levels.push(Math.sqrt(Math.max(0,sq/hop-(sum/hop)**2)))}
 const events=[],uncertain=[];let last=-Infinity,period=null;
 function residual(k){if(period===null||k*hop<Math.ceil(period))return 0;let s=0;for(let i=k*hop;i<(k+1)*hop;i++){const p=i-period,j=Math.floor(p),frac=p-j,pred=samples[j]*(1-frac)+samples[j+1]*frac;s+=(samples[i]-pred)**2}return Math.sqrt(s/hop)}
 for(let k=3;k<levels.length;k++){
  if(k-last<8)continue;
  const prev=(levels[k-1]+levels[k-2]+levels[k-3])/3,cur=levels[k];
  const rise=cur>=.018&&cur-prev>=.012&&cur>=1.55*Math.max(.003,prev)&&cur-levels[k-1]>=.008;
  let changed=false;if(mode==="period-residual"&&period!==null){const e=residual(k),p=(residual(k-1)+residual(k-2)+residual(k-3))/3;changed=cur>=.018&&e>=.016&&e-p>=.012&&e>=2*Math.max(.003,p)}
  if(!rise&&!changed)continue;last=k;
  const at=k*hop;
  if(at+win+hop>samples.length){uncertain.push({sample:at,reason:"INCOMPLETE_CONFIRMATION"});continue}
  const a=detect(samples.subarray(at,at+win),sr),b=detect(samples.subarray(at+hop,at+hop+win),sr);
  if(!a||!b||a.note!==b.note||Math.abs(a.cents)>35||Math.abs(b.cents)>35){uncertain.push({sample:at,reason:"PITCH_UNCERTAIN"});continue}
  events.push({sample:at,ms:at*1000/sr,note:a.note});period=sr/a.hz;
 }
 return {status:"EXPERIMENTAL",events,uncertain,intervalsMs:events.slice(1).map((e,i)=>(e.sample-events[i].sample)*1000/sr)};
}

function rng(seed){let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296*2-1)}
function generate(sr,notes,seconds,noise=0,seed=1){
 const random=rng(seed),x=new Float32Array(Math.round(sr*seconds));
 for(const e of notes){const start=Math.round(e.t*sr),f=440*2**((e.n-69)/12),phase=e.phase||0;
  for(let i=start;i<x.length;i++){const t=(i-start)/sr;if(e.end!=null&&i/sr>=e.end)break;
   const a=Math.min(1,t/.003)*Math.exp(-t*(e.decay||5));const theta=2*Math.PI*f*t+phase;
   x[i]+=e.a*a*(Math.sin(theta)+.4*Math.sin(2*theta)+.2*Math.sin(3*theta));
  }}
 for(let i=0;i<x.length;i++)x[i]+=noise*random();
 return x
}
function testOnsets(analyse,detect,mode){
 const rows=[];let assertions=0,passed=0,failed=[];
 function check(ok,label){assertions++;if(ok)passed++;else failed.push(label)}
 function analyze(x,sr){return analyse(x,sr,detect,mode)}
 for(const sr of [44100,48000])for(const n of [55,60,64,69])for(const gap of [.15,.25,.5])for(const noise of [0,.005]){
  const notes=[{t:.2,n,a:.15,decay:5},{t:.2+gap,n,a:.17,decay:5},{t:.2+2*gap,n,a:.18,decay:5}];
  for(const e of notes)e.phase=2*Math.PI*440*2**((n-69)/12)*(e.t-.2);
  const res=analyze(generate(sr,notes,1+2*gap,noise,Math.round(sr+n+gap*1000)),sr);
  const ok=res.events.length===3&&res.events.every((e,i)=>e.note===n&&Math.abs(e.ms-notes[i].t*1000)<=20);
  rows.push({sr,n,gap,noise,expected:3,observed:res.events.length,ok,maxErrorMs:ok?Math.max(...res.events.map((e,i)=>Math.abs(e.ms-notes[i].t*1000))):null});
  check(ok,"aligned retrigger "+JSON.stringify({sr,n,gap,noise,res}));
  check(res.intervalsMs.length===2&&res.intervalsMs.every(v=>Math.abs(v-gap*1000)<=20),"interval "+JSON.stringify({sr,n,gap,noise,res}));
 }
 for(const sr of [44100,48000]){
  check(analyze(generate(sr,[{t:.2,n:60,a:.2,decay:1}],2),sr).events.length===1,"held decay one candidate "+sr);
  for(const noise of [0,.005,.015,.04])check(analyze(generate(sr,[],1,noise,19),sr).events.length===0,"noise only "+sr+"/"+noise);
  const impulse=new Float32Array(sr);impulse[Math.round(sr*.2)]=.8;check(analyze(impulse,sr).events.length===0,"impulse "+sr);
  const clip=generate(sr,[{t:.2,n:60,a:.2}],1);clip[100]=1;check(analyze(clip,sr).status==="INVALID_AUDIO","clip "+sr);
  const invalid=clip.slice();invalid[0]=NaN;check(analyze(invalid,sr).status==="INVALID_AUDIO","NaN "+sr);
 }
 check(analyze(new Float32Array(1),22050).status==="INVALID_INPUT","rate");
 check(analyze(new Float32Array(480001),48000).status==="INVALID_INPUT","length");
 const challenges=[];for(const sr of [44100,48000]){
  for(const phase of [0,Math.PI/2,Math.PI,3*Math.PI/2])for(const amp of [.04,.08,.15]){
   const res=analyze(generate(sr,[{t:.2,n:60,a:.2,decay:2},{t:.4,n:60,a:amp,decay:2,phase}],1,.004,11),sr);
   challenges.push({type:"arbitrary-phase/soft-restrike",sr,phase,amp,observed:res.events.length,expected:2,correct:res.events.length===2&&res.events.every((e,i)=>e.note===60&&Math.abs(e.ms-[200,400][i])<=20),events:res.events});
  }
  const x=Float32Array.from({length:sr},(_,i)=>{const t=i/sr;return t<.2?0:(t<.5?.04:.16)*Math.sin(2*Math.PI*261.625565*t)});
  const res=analyze(x,sr);challenges.push({type:"amplitude-jump-without-new-key-strike",sr,expected:1,observed:res.events.length,correct:res.events.length===1&&res.events[0].note===60,events:res.events});
 }
 return {mode,assertions,passed,failed,rows,challenges};
}

if(typeof module!=="undefined"&&require.main===module){const fs=require("node:fs"),crypto=require("node:crypto");const path=process.argv[2]||"index.html",html=fs.readFileSync(path,"utf8");const sha=crypto.createHash("sha1").update("blob "+Buffer.byteLength(html)+"\0").update(html).digest("hex");if(sha!=="ece4711e9d7c55617ef2514ba53075c0a3044397"){console.error("Use the exact v0.6 index.html");process.exitCode=1}else{const raw=html.match(/<script>([\s\S]*?)<\/script>/)[1];const detect=new Function(raw.split("const el=id")[0]+";return detect")();const results=["energy","period-residual"].map(mode=>testOnsets(analyseOnsets,detect,mode));console.log(JSON.stringify({disposition:"RESEARCH_ONLY_NOT_QUALIFIED",results},null,2));if(results.some(r=>r.failed.length))process.exitCode=1}}
