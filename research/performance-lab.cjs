"use strict";
// Offline synthetic event evaluator. No microphone adapter, rewards or mastery.
function evaluatePerformance(input){
 const hold=(reason)=>({status:"HELD",reason,learnerErrors:null,diagnostic:null});
 if(!input||input.source!=="SYNTHETIC")return hold("UNSUPPORTED_SOURCE");
 const {reference,events,capture}=input;
 const finite=Number.isFinite,note=n=>Number.isInteger(n)&&n>=0&&n<=127;
 if(!reference||!Array.isArray(reference.notes)||reference.notes.length<1||reference.notes.length>128||!finite(reference.bpm)||reference.bpm<30||reference.bpm>240||!finite(reference.endBeat)||reference.endBeat<=0||reference.endBeat>256)return hold("INVALID_REFERENCE");
 const beatMs=60000/reference.bpm,refs=reference.notes;
 if(refs.some((n,i)=>!n||!note(n.note)||!finite(n.beat)||n.beat<0||n.beat>=reference.endBeat||(i>0&&n.beat<=refs[i-1].beat)))return hold("INVALID_REFERENCE");
 if(!capture||capture.complete!==true||capture.interrupted!==false||capture.startMs!==0||!finite(capture.endMs)||capture.endMs<reference.endBeat*beatMs||capture.endMs>reference.endBeat*beatMs+beatMs)return hold("INCOMPLETE_CAPTURE");
 if(!Array.isArray(events)||events.length>256)return hold("INVALID_EVENTS");
 const ids=new Set();
 for(let i=0;i<events.length;i++){const e=events[i];if(!e||typeof e.id!=="string"||!e.id||ids.has(e.id)||!note(e.note)||!finite(e.onsetMs)||e.onsetMs<0||e.onsetMs>=capture.endMs||!finite(e.uncertaintyMs)||e.uncertaintyMs<0||e.uncertaintyMs>Math.min(30,beatMs*.05)||(i>0&&e.onsetMs<=events[i-1].onsetMs))return hold("INVALID_OR_UNCERTAIN_EVENTS");ids.add(e.id);if(e.certainty!=="CONFIRMED")return hold("UNCERTAIN_OBSERVATION");}
 // Uncertainty intervals must not reverse event order or cross capture boundary.
 if(events.some((e,i)=>e.onsetMs-e.uncertaintyMs<0||e.onsetMs+e.uncertaintyMs>=capture.endMs||(i>0&&events[i-1].onsetMs+events[i-1].uncertaintyMs>=e.onsetMs-e.uncertaintyMs)))return hold("UNCERTAIN_EVENT_ORDER");
 const n=refs.length,m=events.length,dp=Array.from({length:n+1},()=>Array.from({length:m+1},()=>[]));
 dp[0][0]=[{cost:0,prev:null,op:null}];
 // Distinct paths, including ties: conservatively hold if the runner-up is close.
 const extend=(dest,from,op,cost)=>{for(const p of from)dest.push({cost:p.cost+cost,prev:p,op});};
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){if(i===0&&j===0)continue;let a=[];
  if(i)extend(a,dp[i-1][j],{kind:"MISSING",ri:i-1},100);
  if(j)extend(a,dp[i][j-1],{kind:"EXTRA",ei:j-1},100);
  if(i&&j){const ref=refs[i-1],ev=events[j-1],delta=ev.onsetMs-ref.beat*beatMs,abs=Math.abs(delta);
   if(abs+ev.uncertaintyMs<=beatMs*.6)extend(a,dp[i-1][j-1],{kind:ev.note===ref.note?"MATCH":"WRONG_PITCH",ri:i-1,ei:j-1},(ev.note===ref.note?0:90)+Math.round(abs/beatMs*100));
  }
  a.sort((x,y)=>x.cost-y.cost);dp[i][j]=a.slice(0,2);
 }
 const [best,alternate]=dp[n][m];
 if(alternate&&alternate.cost-best.cost<=5)return hold("AMBIGUOUS_ALIGNMENT");
 const alignment=[];for(let p=best;p&&p.op;p=p.prev)alignment.push(p.op);alignment.reverse();
 const rows=alignment.map(op=>{const ref=op.ri===undefined?null:refs[op.ri],ev=op.ei===undefined?null:events[op.ei];
  const row={kind:op.kind,referenceIndex:op.ri??null,eventId:ev?.id??null,expectedNote:ref?.note??null,observedNote:ev?.note??null,expectedOnsetMs:ref?ref.beat*beatMs:null,observedOnsetMs:ev?.onsetMs??null,timing:null};
  if(op.kind==="MATCH"){const delta=ev.onsetMs-row.expectedOnsetMs,u=ev.uncertaintyMs,tol=beatMs*.15,low=delta-u,high=delta+u;
   const classification=low>=-tol&&high<=tol?"ON_TIME":high< -tol?"EARLY":low>tol?"LATE":"INDETERMINATE";
   row.timing={classification,offsetMs:delta,uncertaintyMs:u};
  }
  return row;
 });
 const counts={MATCH:0,WRONG_PITCH:0,MISSING:0,EXTRA:0,ON_TIME:0,EARLY:0,LATE:0,INDETERMINATE:0};
 for(const row of rows){counts[row.kind]++;if(row.timing)counts[row.timing.classification]++}
 return {status:"SYNTHETIC_DIAGNOSTIC",learnerErrors:null,diagnostic:{referenceBpm:reference.bpm,beatMs,counts,rows,alignmentCost:best.cost,alternativeMargin:alternate?alternate.cost-best.cost:null}};
}

function qualify(evaluate){
 let checks=0;const examples={};function assert(v,m){if(!v)throw Error(m);checks++}
 const reference={bpm:120,endBeat:5,notes:[{note:60,beat:1},{note:60,beat:2},{note:62,beat:3},{note:64,beat:4}]};
 const event=(id,n,t,u=0)=>({id,note:n,onsetMs:t,uncertaintyMs:u,certainty:"CONFIRMED"});
 const perfect=[event("a",60,500),event("b",60,1000),event("c",62,1500),event("d",64,2000)];
 const req=(events=perfect,over={})=>({source:"SYNTHETIC",reference,capture:{complete:true,interrupted:false,startMs:0,endMs:2500},events,...over});
 function run(name,events,expected,over={}){const r=evaluate(req(events,over));assert(r.status==="SYNTHETIC_DIAGNOSTIC",name+" "+JSON.stringify(r));for(const [k,v] of Object.entries(expected))assert(r.diagnostic.counts[k]===v,name+" "+k);assert(r.learnerErrors===null,"no learner judgment");examples[name]=r.diagnostic;return r.diagnostic;}
 const held=(name,events,reason,over={})=>{const r=evaluate(req(events,over));assert(r.status==="HELD"&&r.reason===reason&&r.diagnostic===null&&r.learnerErrors===null,name+" "+JSON.stringify(r))};
 run("perfect",perfect,{MATCH:4,ON_TIME:4,EXTRA:0,MISSING:0,WRONG_PITCH:0});
 run("wrong_note",[...perfect.slice(0,2),event("c",63,1500),perfect[3]],{MATCH:3,WRONG_PITCH:1,ON_TIME:3});
 run("missed_note",[perfect[0],perfect[2],perfect[3]],{MATCH:3,MISSING:1,EXTRA:0});
 run("extra_note",[perfect[0],event("x",65,750),...perfect.slice(1)],{MATCH:4,EXTRA:1,MISSING:0});
 run("timing",[event("a",60,390),event("b",60,1110),event("c",62,1500),event("d",64,2075,10)],{MATCH:4,EARLY:1,LATE:1,ON_TIME:1,INDETERMINATE:1});
 run("empty_complete",[],{MISSING:4,MATCH:0});
 run("all_late",perfect.map(e=>({...e,onsetMs:e.onsetMs+120})),{MATCH:4,LATE:4});
 run("timing_boundary",perfect.map(e=>({...e,onsetMs:e.onsetMs+75})),{MATCH:4,ON_TIME:4});
 held("ambiguous_repeat",[event("x",60,750),perfect[2],perfect[3]],"AMBIGUOUS_ALIGNMENT");
 held("near_tie_repeat",[event("x",60,755),perfect[2],perfect[3]],"AMBIGUOUS_ALIGNMENT");
 held("real_input",perfect,"UNSUPPORTED_SOURCE",{source:"MICROPHONE"});
 held("unqualified_onset",perfect.map(e=>({...e,certainty:"TENTATIVE"})),"UNCERTAIN_OBSERVATION");
 held("interruption",perfect,"INCOMPLETE_CAPTURE",{capture:{complete:true,interrupted:true,startMs:0,endMs:2500}});
 held("short_capture",perfect,"INCOMPLETE_CAPTURE",{capture:{complete:true,interrupted:false,startMs:0,endMs:2000}});
 held("not_complete",perfect,"INCOMPLETE_CAPTURE",{capture:{complete:false,interrupted:false,startMs:0,endMs:2500}});
 held("duplicate_id",[perfect[0],{...perfect[1],id:"a"},...perfect.slice(2)],"INVALID_OR_UNCERTAIN_EVENTS");
 held("out_of_order",[perfect[1],perfect[0]],"INVALID_OR_UNCERTAIN_EVENTS");
 held("overlap_uncertainty",[event("a",60,500,15),event("b",60,520,15)],"UNCERTAIN_EVENT_ORDER");
 held("invalid_time",[event("a",60,NaN)],"INVALID_OR_UNCERTAIN_EVENTS");
 held("high_uncertainty",[event("a",60,500,31)],"INVALID_OR_UNCERTAIN_EVENTS");
 held("bad_pitch",[event("a",128,500)],"INVALID_OR_UNCERTAIN_EVENTS");
 held("chord_reference",perfect,"INVALID_REFERENCE",{reference:{...reference,notes:[{note:60,beat:1},{note:64,beat:1}]}});
 held("bad_tempo",perfect,"INVALID_REFERENCE",{reference:{...reference,bpm:0}});
 // Exhaustive deterministic single edit and timing tests for 32 distinct patterns x 3 tempi.
 let generated=0;for(const bpm of [60,90,120])for(let mask=0;mask<32;mask++){
  const ms=60000/bpm,notes=Array.from({length:5},(_,i)=>({note:60+((mask>>i)&1)*2,beat:i+1})),ref={bpm,endBeat:6,notes};
  const good=notes.map((n,i)=>event("e"+i,n.note,n.beat*ms));const over={reference:ref,capture:{complete:true,interrupted:false,startMs:0,endMs:6*ms}};
  const check=(es,expected)=>{const input=req(es,over),before=JSON.stringify(input),r=evaluate(input);assert(r.status==="SYNTHETIC_DIAGNOSTIC","generated "+bpm+"/"+mask+" "+JSON.stringify(r));for(const [k,v] of Object.entries(expected))assert(r.diagnostic.counts[k]===v,"generated count "+k);const c=r.diagnostic.counts;assert(c.MATCH+c.WRONG_PITCH+c.MISSING===notes.length,"reference partition");assert(c.MATCH+c.WRONG_PITCH+c.EXTRA===es.length,"event partition");assert(c.ON_TIME+c.EARLY+c.LATE+c.INDETERMINATE===c.MATCH,"timing partition");assert(JSON.stringify(input)===before,"input immutable");assert(JSON.stringify(evaluate(input))===JSON.stringify(r),"deterministic replay");generated++};
  check(good,{MATCH:5,ON_TIME:5});
  for(let i=0;i<5;i++){
   check(good.filter((_,j)=>j!==i),{MATCH:4,MISSING:1,EXTRA:0});
   check(good.map((e,j)=>j===i?{...e,note:67}:e),{MATCH:4,WRONG_PITCH:1,MISSING:0});
   check(good.map((e,j)=>j===i?{...e,onsetMs:e.onsetMs+ms*.2}:e),{MATCH:5,LATE:1,ON_TIME:4});
  }
 }
 // Independent exhaustive enumeration of paths for short inputs (cost oracle).
 let oracleCases=0;for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(const delta of [-200,0,200]){
  const notes=[{note:60+(a&1)*2,beat:1},{note:60+((a>>1)&1)*2,beat:2}];
  const es=[event("x",60+(b&1)*2,500+delta),event("y",60+((b>>1)&1)*2,1000)];
  const costs=[];function walk(i,j,c){if(i===2&&j===2){costs.push(c);return}if(i<2)walk(i+1,j,c+100);if(j<2)walk(i,j+1,c+100);if(i<2&&j<2){const d=Math.abs(es[j].onsetMs-notes[i].beat*500);if(d<=300)walk(i+1,j+1,c+(es[j].note===notes[i].note?0:90)+Math.round(d/5));}}walk(0,0,0);costs.sort((a,b)=>a-b);
  const r=evaluate(req(es,{reference:{bpm:120,endBeat:3,notes},capture:{complete:true,interrupted:false,startMs:0,endMs:1500}}));
  assert(costs[1]-costs[0]<=5?r.reason==="AMBIGUOUS_ALIGNMENT":r.diagnostic?.alignmentCost===costs[0]&&r.diagnostic.alternativeMargin===costs[1]-costs[0],"oracle");oracleCases++;
 }
 return {checks,generated,oracleCases,examples};
}

if(typeof module!=="undefined"){module.exports={evaluatePerformance,qualify};if(require.main===module){try{console.log(JSON.stringify(qualify(evaluatePerformance),null,2))}catch(e){console.error(e);process.exitCode=1}}}
