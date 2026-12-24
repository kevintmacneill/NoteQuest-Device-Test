async function qualify(source){
 let checks=0;
 function assert(v,m){if(!v)throw new Error(m);checks++}
 const raw=source.match(/<script>([\s\S]*?)<\/script>/)[1];
 const detector=new Function(raw.slice(0,raw.indexOf("const el=id"))+";return detect")();
 const samples=(n,sr=48000,amp=.18)=>n===null?new Float32Array(4096):Float32Array.from({length:4096},(_,i)=>amp*(Math.sin(2*Math.PI*440*2**((n-69)/12)*i/sr)+.25*Math.sin(4*Math.PI*440*2**((n-69)/12)*i/sr)));
 for(const sr of [44100,48000])for(const n of [48,50,52,55,57,60,62,64,65,67,69,71,72,74,76,79,81,84])for(const amp of [.025,.18]){const p=detector(samples(n,sr,amp),sr);assert(p&&p.note===n&&Math.abs(p.cents)<10,"pitch "+sr+"/"+n+"/"+amp)}
 for(const x of [samples(null),new Float32Array(4096).fill(.3),samples(60,48000,.001),new Float32Array(4096).fill(NaN)])assert(detector(x,48000)===null,"quiet/invalid");
 function make({secure=true,permission="grant"}={}){
 const elements={},events={},wevents={},tracks=[],contexts=[],frames=new Map();let frameId=0,data=samples(null),resolvePermission,reads=0;
 const el=id=>elements[id]??=( {textContent:"",disabled:false,value:0} );
 const doc={getElementById:el,hidden:false,addEventListener:(k,fn)=>events[k]=fn};
 const stream=()=>{let t={readyState:"live",stops:0,stop(){this.stops++;this.readyState="ended"},addEventListener(k,fn){this[k]=fn}};tracks.push(t);return {getTracks:()=>[t],getAudioTracks:()=>[t]}};
 const nav={mediaDevices:{getUserMedia:()=>permission==="deny"?Promise.reject(Object.assign(Error("denied"),{name:"NotAllowedError"})):permission==="pending"?new Promise(resolve=>resolvePermission=()=>resolve(stream())):Promise.resolve(stream())}};
 class Audio {constructor(){this.currentTime=0;this.state="suspended";this.sampleRate=48000;this.closes=0;this.oscs=[];this.destination={};contexts.push(this)}async resume(){this.state="running"}async close(){this.closes++;this.state="closed"}createAnalyser(){return {getFloatTimeDomainData(b){reads++;b.set(data)}}}createMediaStreamSource(){return {connect(){}}}createOscillator(){const o={starts:0,stops:[],frequency:{setValueAtTime(v){o.hz=v}},connect(){},disconnect(){o.disconnected=true},start(t){o.starts++;o.startTime=t},stop(t){o.stops.push(t)}};this.oscs.push(o);return o}createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}}}}
 const win={isSecureContext:secure,addEventListener:(k,fn)=>wevents[k]=fn};
 new Function("document","window","navigator","location","AudioContext","requestAnimationFrame","cancelAnimationFrame",raw)(doc,win,nav,{protocol:secure?"https:":"content:"},Audio,fn=>{frames.set(++frameId,fn);return frameId},id=>frames.delete(id));
 function tick(n,dt=.09){data=n instanceof Float32Array?n:samples(n);contexts.at(-1).currentTime+=dt;const callbacks=[...frames.values()];frames.clear();callbacks.forEach(fn=>fn())}
 return {el,doc,events,wevents,tracks,contexts,frames,tick,reads:()=>reads,resolve:()=>resolvePermission()};
 }
 async function startReady(a){await a.el("start").onclick();for(let i=0;i<14;i++)a.tick(null)}
 const a=make();await startReady(a);assert(a.el("status").textContent.includes("active"),"start");assert(!a.el("exercise").disabled,"exercise available");
 a.el("exercise").onclick();const play=(n,k=3,dt=.09)=>{for(let i=0;i<k;i++)a.tick(n,dt)};
 play(60,4);assert(a.el("target").textContent.includes("C4"),"no quiet no match");
 play(null);const count=a.reads();play(60,3,.001);assert(a.reads()===count,"skip overlapping windows");assert(a.el("target").textContent.includes("C4"),"overlap cannot progress");
 play(61);assert(a.el("target").textContent.includes("Heard C♯4"),"wrong note");play(60,5);assert(a.el("target").textContent.includes("C4"),"wrong note requires quiet");
 play(null);play(60);assert(a.el("target").textContent.includes("D4"),"first match");
 play(62,6);assert(a.el("target").textContent.includes("D4"),"no release no advance");
 play(null);play(62);assert(a.el("target").textContent.includes("E4"),"second match");
 play(null);play(64);assert(a.el("target").textContent.includes("complete"),"complete");
 a.el("stop").onclick();assert(a.tracks[0].stops===1&&a.contexts[0].closes===1&&a.frames.size===0,"cleanup");
 const denied=make({permission:"deny"});await denied.el("start").onclick();assert(denied.el("status").textContent.includes("NotAllowedError")&&denied.contexts[0].closes===1&&!denied.el("start").disabled,"deny cleanup");
 const insecure=make({secure:false});await insecure.el("start").onclick();assert(insecure.contexts.length===0&&insecure.el("status").textContent.includes("unavailable"),"insecure");
 const late=make({permission:"pending"});let p=late.el("start").onclick();await Promise.resolve();await Promise.resolve();late.el("stop").onclick();late.resolve();await p;assert(late.tracks[0].stops===1&&late.contexts[0].closes===1&&late.frames.size===0,"late permission cleanup");
 const hidden=make();await hidden.el("start").onclick();hidden.doc.hidden=true;hidden.events.visibilitychange();assert(hidden.tracks[0].stops===1&&hidden.frames.size===0,"hidden cleanup");
 const ended=make();await ended.el("start").onclick();ended.tracks[0].ended();assert(ended.frames.size===0&&ended.contexts[0].closes===1,"ended cleanup");
 const gap=make();await startReady(gap);gap.el("exercise").onclick();for(let i=0;i<3;i++)gap.tick(null);gap.tick(60,.5);for(let i=0;i<4;i++)gap.tick(60);assert(gap.el("target").textContent.includes("C4"),"sampling gap disarms");
 const suspend=make();await suspend.el("start").onclick();suspend.contexts[0].state="suspended";suspend.tick(60);assert(suspend.frames.size===0&&suspend.tracks[0].stops===1,"suspension cleanup");
 const echo=make();await startReady(echo);echo.el("echo").onclick();
 const ec=echo.contexts[0],step=(n,k=3,dt=.09)=>{for(let i=0;i<k;i++)echo.tick(n,dt)};
 assert(ec.oscs.length===1&&ec.oscs[0].starts===1&&Math.abs(ec.oscs[0].hz-261.625565)<.001,"first model");
 assert(echo.el("exercise").disabled&&echo.el("model").disabled,"model locks mode and replay");
 const before=echo.reads();step(60,8);assert(echo.reads()===before&&echo.el("echoStatus").textContent.includes("Listen"),"no samples during tone or guard");
 echo.el("exercise").onclick();echo.el("echo").onclick();echo.el("model").onclick();assert(ec.oscs.length===1,"direct busy calls ignored");
 step(60,6);assert(echo.el("echoStatus").textContent.includes("play C4")&&!echo.el("echoStatus").textContent.includes("Matched"),"residual tone no match before quiet");
 step(null);step(61);assert(echo.el("echoStatus").textContent.includes("Heard C♯4"),"echo wrong note");
 step(60,4);assert(!echo.el("echoStatus").textContent.includes("Matched"),"wrong note cannot match without quiet");
 step(null);step(60);assert(echo.el("echoStatus").textContent.includes("for D4"),"first echo matched");
 step(null);step(62,6);assert(echo.el("echoStatus").textContent.includes("for D4")&&ec.oscs.length===1,"next needs explicit model");
 echo.el("model").onclick();assert(ec.oscs.length===2&&Math.abs(ec.oscs[1].hz-293.664768)<.001,"second model");
 step(62,12);step(null);step(62);assert(echo.el("echoStatus").textContent.includes("for E4"),"second echo matched");
 echo.el("model").onclick();step(64,12);step(null);step(64);assert(echo.el("echoStatus").textContent.includes("complete")&&echo.el("model").disabled,"echo complete");
 echo.el("echo").onclick();assert(ec.oscs.length===4,"restart after finish");echo.el("stop").onclick();assert(ec.oscs[3].disconnected&&ec.oscs[3].stops.length===2&&echo.tracks[0].stops===1&&echo.frames.size===0,"stop during model");
 const hideEcho=make();await startReady(hideEcho);hideEcho.el("echo").onclick();hideEcho.doc.hidden=true;hideEcho.events.visibilitychange();assert(hideEcho.contexts[0].oscs[0].disconnected&&hideEcho.frames.size===0,"hide during model");
 const replay=make();await startReady(replay);replay.el("echo").onclick();for(let i=0;i<12;i++)replay.tick(60);for(let i=0;i<3;i++)replay.tick(null);replay.el("model").onclick();assert(replay.contexts[0].oscs.length===2,"replay allowed after guard");for(let i=0;i<12;i++)replay.tick(60);assert(!replay.el("echoStatus").textContent.includes("Matched"),"replay clears quiet evidence");
 const calibration=make();await calibration.el("start").onclick();
 assert(calibration.el("exercise").disabled&&calibration.el("echo").disabled,"startup calibration blocks exercises");
 calibration.el("exercise").onclick();calibration.el("echo").onclick();assert(calibration.contexts[0].oscs.length===0,"direct calls cannot bypass");
 const noise=(level,seed)=>{let s=seed;return Float32Array.from({length:4096},()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return level*Math.sqrt(3)*(s/4294967296*2-1)})};
 for(let i=0;i<14;i++)calibration.tick(noise(.012,i+1));
 assert(!calibration.el("exercise").disabled&&calibration.el("calStatus").textContent.includes("Room calibrated"),"stable non-tonal noise calibrates");
 const floorText=calibration.el("calStatus").textContent;calibration.el("exercise").onclick();
 for(let i=0;i<3;i++)calibration.tick(noise(.012,i+31));
 for(let i=0;i<5;i++)calibration.tick(samples(60,48000,.025));
 assert(calibration.el("target").textContent.includes("C4"),"low signal below calibrated note floor");
 for(let i=0;i<3;i++){const bg=noise(.012,i+71),note=samples(60,48000,.18);calibration.tick(Float32Array.from(note,(v,j)=>v+bg[j]))}
 assert(calibration.el("target").textContent.includes("D4"),"strong correct note with calibrated background");
 assert(calibration.el("calStatus").textContent===floorText,"calibration frozen during exercise");
 calibration.el("recalibrate").onclick();assert(calibration.el("exercise").disabled&&calibration.el("target").textContent==="Calibrate before starting.","recalibration clears exercise");
 for(let i=0;i<60;i++)calibration.tick(60);
 assert(calibration.el("exercise").disabled&&calibration.el("calStatus").textContent.includes("not ready"),"tonal calibration times out closed");
 calibration.el("recalibrate").onclick();for(let i=0;i<14;i++)calibration.tick(null);
 assert(!calibration.el("exercise").disabled,"quiet retry recovers");
 calibration.el("echo").onclick();calibration.el("recalibrate").onclick();
 assert(calibration.el("recalibrate").disabled&&calibration.contexts[0].oscs.length===1,"no calibration during demonstration");
 calibration.el("stop").onclick();assert(calibration.el("exercise").disabled&&calibration.el("calStatus").textContent.includes("starts after"),"stop resets calibration");
 const loud=make();await loud.el("start").onclick();for(let i=0;i<60;i++)loud.tick(noise(.04,i+1));assert(loud.el("exercise").disabled&&loud.el("calStatus").textContent.includes("not ready"),"loud room fails closed");
 const weak=make();await weak.el("start").onclick();for(let i=0;i<60;i++)weak.tick(samples(60,48000,.004));assert(weak.el("exercise").disabled&&weak.el("calStatus").textContent.includes("not ready"),"quiet tonal room fails closed");
 const gapCal=make();await gapCal.el("start").onclick();for(let i=0;i<8;i++)gapCal.tick(null);gapCal.tick(null,.4);for(let i=0;i<6;i++)gapCal.tick(null);assert(gapCal.el("exercise").disabled,"gap resets calibration collection");for(let i=0;i<8;i++)gapCal.tick(null);assert(!gapCal.el("exercise").disabled,"fresh contiguous window qualifies");
 const dcTone=make();await dcTone.el("start").onclick();for(let i=0;i<60;i++)dcTone.tick(Float32Array.from(samples(60,48000,.004),v=>v+.25));assert(dcTone.el("exercise").disabled&&dcTone.el("calStatus").textContent.includes("not ready"),"DC-offset quiet tonal room fails closed");
 const clipCal=make();await clipCal.el("start").onclick();for(let i=0;i<60;i++){const x=new Float32Array(4096);x[0]=1;clipCal.tick(x)}assert(clipCal.el("exercise").disabled&&clipCal.el("calStatus").textContent.includes("not ready"),"clipped calibration fails closed");
 const floorClip=make();await floorClip.el("start").onclick();for(let i=0;i<14;i++)floorClip.tick(noise(.012,i+101));floorClip.el("exercise").onclick();for(let i=0;i<3;i++){const x=new Float32Array(4096);x[0]=1;floorClip.tick(x)}for(let i=0;i<5;i++)floorClip.tick(60);assert(floorClip.el("target").textContent.includes("C4"),"clipping cannot count as quiet");for(let i=0;i<3;i++)floorClip.tick(noise(.012,i+200));for(let i=0;i<3;i++)floorClip.tick(60);assert(floorClip.el("target").textContent.includes("D4"),"valid quiet recovers after clipping");
 const hideCal=make();await hideCal.el("start").onclick();hideCal.doc.hidden=true;hideCal.events.visibilitychange();assert(hideCal.tracks[0].stops===1&&hideCal.frames.size===0&&hideCal.el("exercise").disabled,"hide during calibration");
 const rep=make();await startReady(rep);rep.el("strikes").onclick();
 const repeat=(n,k=3,dt=.09)=>{for(let i=0;i<k;i++)rep.tick(n,dt)};
 const countAt=n=>rep.el("strikeStatus").textContent.startsWith(n+" / 5");
 assert(countAt(0),"repeat start");
 repeat(60,8);assert(countAt(0),"already sounding cannot start");
 repeat(null);repeat(60);assert(countAt(1),"first C strike");
 repeat(60,12);assert(countAt(1),"held C cannot count twice");
 for(const amp of [.12,.07,.025,.009,.004,.002])for(let i=0;i<3;i++)rep.tick(samples(60,48000,amp));
 repeat(60,6);assert(countAt(1),"low tonal decay cannot count as quiet");
 repeat(null);assert(rep.el("strikeDetail").textContent.includes("uncertain"),"weak decay span remains uncertain");
 repeat(60);assert(countAt(2),"second C after quiet");
 repeat(60,4);repeat(null,2);assert(!rep.el("strikeDetail").textContent.includes("not key hold time"),"no span reported before quiet confirmed");
 repeat(null,1);assert(rep.el("strikeDetail").textContent.includes("not key hold time"),"truthful tentative span after quiet");
 repeat(63);assert(countAt(2)&&rep.el("strikeStatus").textContent.includes("Heard D♯4"),"wrong pitch rejected");
 repeat(62,5);assert(countAt(2),"wrong pitch requires quiet");
 repeat(null);repeat(62);assert(countAt(3),"first D");
 repeat(null,2);repeat(62,6);assert(countAt(3),"short quiet cannot rearm");
 repeat(null);repeat(62);assert(countAt(4),"second D");
 repeat(null);repeat(60);assert(countAt(5)&&!rep.el("strikeStatus").textContent.includes("complete"),"final strike awaits quiet");
 repeat(null);assert(countAt(5)&&rep.el("strikeStatus").textContent.includes("complete"),"complete only after quiet");
 repeat(60,6);assert(countAt(5),"completed test no extra counts");
 rep.el("strikes").onclick();assert(countAt(0),"restart fresh");
 repeat(null);repeat(60,2);rep.tick(60,.5);repeat(60,6);assert(countAt(0),"gap invalidates pending candidate");
 repeat(null);repeat(60,2);repeat(60,5,.001);assert(countAt(0),"overlap cannot confirm strike");
 repeat(60,1);assert(countAt(1),"fresh third observation confirms");
 repeat(null);repeat(62,1);repeat(60,5);assert(countAt(1),"pitch change before confirmation requires quiet");
 repeat(null);repeat(60);assert(countAt(2),"fresh retry");
 rep.el("exercise").onclick();assert(rep.el("strikeStatus").textContent.includes("not active"),"other mode cancels strike evidence");
 rep.el("strikes").onclick();rep.el("recalibrate").onclick();assert(rep.el("strikes").disabled&&rep.el("strikeStatus").textContent.includes("Calibrate"),"recalibration cancels");
 for(let i=0;i<14;i++)rep.tick(null);rep.el("strikes").onclick();rep.doc.hidden=true;rep.events.visibilitychange();assert(rep.el("strikes").disabled&&rep.frames.size===0&&rep.el("strikeStatus").textContent.includes("Enable"),"hide cancels");
 return checks;
}
if(typeof module!=="undefined"&&require.main===module){const fs=require("node:fs");qualify(fs.readFileSync(process.argv[2]||"index.html","utf8")).then(n=>console.log(n+" checks passed")).catch(e=>{console.error(e);process.exitCode=1})}
