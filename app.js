"use strict";
const $=id=>document.getElementById(id);
const fmt=(x,n=2)=>Number(x).toLocaleString("en-US",{minimumFractionDigits:n,maximumFractionDigits:n});
const sum=a=>a.reduce((s,v)=>s+v,0);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const zero=()=>meta.chemicals.map(()=>0);
let meta,currentStage="overview",data=null,frame=null,focus=null,timer=null,request=0,scenario="";
const cache=new Map();
const stages={
 start_up:["01 / START UP","Plant start-up","Follow the plant from empty equipment through the feed ramp and initial production."],
 operation:["02 / OPERATION","Normal operation","Continue from the start-up checkpoint toward the converged steady state."],
 shutdown:["03 / SHUT DOWN","Maintenance changeover","Select equipment to isolate. The identical standby unit takes over without stopping the rest of the plant."]
};
const positions={"R-100":[180,260],"T-100":[475,260],"R-101":[770,260],"T-201":[1065,260],"T-301":[1360,260],"T-101":[420,605],"R-201":[920,605],"T-401":[1360,605],"X-302":[920,915],"T-501":[510,915]};
const sinks={"PRETREATMENT_WASTE":[420,837,"Pretreatment waste"],"SALT_WASTE":[1120,1120,"Salt waste"],"BIODIESEL":[1230,990,"Biodiesel product"],"HEAVY_RESIDUE":[1460,990,"Heavy residue"],"LIGHT_WASTE":[350,1225,"Light waste"],"GLYCEROL":[660,1225,"Glycerol product"]};
const links={
 "R-100:out":["M263 260H392",327,260,"Effluent"],
 "T-100:top":["M558 260H687",622,260,"Oil-rich"],
 "T-100:bottom":["M475 312V510H420V553",475,425,"Polar phase"],
 "T-101:top":["M337 605H77V300H97",96,467,"Recycle","recycle"],
 "T-101:bottom":["M420 657V803",420,730,"Waste"],
 "R-101:out":["M853 260H982",917,260,"Reactor out"],
 "T-201:top":["M1065 208V112H815V208",940,112,"Recycle","recycle"],
 "T-201:bottom":["M1148 260H1277",1212,260,"Bottoms"],
 "T-301:top":["M1401 312V500H1360V553",1401,425,"Biodiesel-rich"],
 "T-301:bottom":["M1319 312V475H920V553",1110,475,"Glycerol-rich"],
 "R-201:out":["M920 657V863",920,760,"Neutralised"],
 "X-302:top":["M837 915H593",715,915,"Liquid phase"],
 "X-302:bottom":["M1003 915H1120V1086",1120,1010,"Solids"],
 "T-401:top":["M1320 657V780H1230V956",1230,805,"Product"],
 "T-401:bottom":["M1400 657V780H1460V956",1460,805,"Residue"],
 "T-501:top":["M470 967V1100H350V1191",350,1100,"Light phase"],
 "T-501:bottom":["M550 967V1100H660V1191",660,1100,"Glycerol"]
};
const feeds={"R-100":["M180 110V208",180,83,"Oil + MeOH + acid"],"T-100":["M475 110V208",475,83,"Glycerol"],"R-101":["M725 110V208",725,83,"MeOH + NaOH"],"T-301":["M1360 110V208",1360,83,"Wash water"],"R-201":["M710 605H837",765,605,"Phosphoric acid"]};
const color={normal:"#416157",recycle:"#72977c",feed:"#a18a34",drain:"#b16d38"};
function getFrame(){return data.frames[Number($("time").value)]}
function stop(){if(timer){clearInterval(timer);timer=null}$("play").textContent="▶ Play"}
function play(){if(timer){stop();return}if(Number($("time").value)>=data.frames.length-1)$("time").value=0;update();$("play").textContent="Ⅱ Pause";timer=setInterval(()=>{let n=Number($("time").value);if(n>=data.frames.length-1){stop();return}$("time").value=n+1;update()},100)}
async function fetchJSON(name){if(cache.has(name))return cache.get(name);const r=await fetch("data/"+name+".json");if(!r.ok)throw Error("Unable to load "+name);const j=await r.json();cache.set(name,j);return j}
async function loadStage(stage){
 stop();const token=++request;currentStage=stage;focus=null;data=null;
 document.querySelectorAll("nav button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.stage===stage)));
 $("overview").hidden=stage!=="overview";$("dashboard").hidden=stage==="overview";
 if(stage==="overview")return;
 const [number,title,desc]=stages[stage];$("stageEyebrow").textContent="STAGE "+number;$("stageTitle").textContent=title;$("stageDescription").textContent=desc;$("scenarioPanel").hidden=stage!=="shutdown";$("content").hidden=true;$("loading").hidden=false;$("loading").classList.remove("loading-error");
 if(stage==="shutdown"&&!scenario){$("loading").textContent="Select a unit above to load its maintenance simulation.";return}
 $("loading").textContent="Loading chemical-resolved simulation…";
 try{const j=await fetchJSON(stage==="shutdown"?"shutdown-"+scenario:stage);if(token!==request)return;data=j;$("time").max=j.frames.length-1;$("time").value=stage==="shutdown"?0:j.frames.length-1;$("t0").textContent=fmt(j.frames[0].t,0)+" h";$("t1").textContent=fmt(j.frames.at(-1).t,0)+" h";$("loading").hidden=true;$("content").hidden=false;
 $("source").textContent=meta.source;
 $("balance").textContent="Final closure: mass "+Math.abs(j.balance.mass_residual_kg).toExponential(2)+" kg · energy "+Math.abs(j.balance.energy_residual_kj).toExponential(2)+" kJ.";
 if(stage==="shutdown")$("scenarioText").textContent="4 h changeover · 2 h drainage · 168 h recovery. A and B have independent inventories and flows.";
 update();
 }catch(e){if(token!==request)return;$("loading").textContent=e.message;$("loading").classList.add("loading-error")}
}
function svgText(x,y,text,size=13,fill="#172b25",anchor="middle",weight="400"){return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+fill+'" text-anchor="'+anchor+'" font-weight="'+weight+'">'+esc(text)+'</text>'}
function vectorLabel(x,y,label,vec,id,kind="normal"){
 const selected=$("chemical").value;
 const values=meta.chemicals.map((k,i)=>[k,vec[i]]).filter(([k,v])=>selected==="all"?v>0.00005:k===selected);
 const lines=values.length||1,h=36+lines*15,w=128;
 let s='<g class="edge-label" role="button" tabindex="0" data-focus="'+esc(id)+'" aria-label="'+esc(label)+' mass flow"><rect x="'+(x-w/2)+'" y="'+(y-h/2)+'" width="'+w+'" height="'+h+'" rx="5" fill="#ffffff" stroke="#dce4dc"/>';
 s+=svgText(x,y-h/2+13,label,11.5,color[kind],"middle","650");
 s+=svgText(x,y-h/2+27,fmt(sum(vec),2)+" kg/h total",10.5,"#586a63");
 if(!values.length)s+=svgText(x,y-h/2+43,"No flow",12,"#586a63");
 values.forEach(([k,v],i)=>{const yy=y-h/2+43+i*15;s+=svgText(x-w/2+8,yy,k,12.5,"#335447","start","600")+svgText(x+w/2-8,yy,v>0&&v<.005?"<0.01":fmt(v),12.5,"#172b25","end")});
 return s+"</g>"
}
function path(d,kind="normal"){return '<path d="'+d+'" class="stream-path" stroke="'+color[kind]+'" '+(kind==="normal"?'':'stroke-dasharray="'+(kind==="recycle"?"6 4":"3 4")+'"')+' marker-end="url(#arrow-'+kind+')"/>'}
function statusColor(s){return s==="online"?"#557c4e":s==="changeover"?"#a18a34":s==="draining"?"#b16d38":"#9daaa3"}
function drawNode(e){
 const [x,y]=positions[e.id],isPair=currentStage==="shutdown"&&e.id===scenario;
 const units=isPair?["A","B"]:["A"];
 let s='<g class="node" data-focus="unit:'+e.id+'" role="button" tabindex="0" aria-label="'+esc(e.id+" "+e.name)+'"><rect x="'+(x-83)+'" y="'+(y-52)+'" width="166" height="104" rx="8" fill="#edf3ee" stroke="#527060" stroke-width="1.5"/>';
 s+=svgText(x,y-34,e.id,15,"#163d34","middle","700");
 const names=e.name.length>26?e.name.split(" "):[e.name]; 
 if(names.length>1){let cut=Math.ceil(names.length/2);s+=svgText(x,y-19,names.slice(0,cut).join(" "),11.5)+svgText(x,y-6,names.slice(cut).join(" "),11.5)}else{s+=svgText(x,y-17,e.name,11.5)}
 for(const slot of units){const u=frame.units[e.id+":"+slot];if(!u)continue;
 const xx=isPair?x+(slot==="A"?-40:40):x,ww=isPair?74:146;
 s+='<rect x="'+(xx-ww/2)+'" y="'+(y+2)+'" width="'+ww+'" height="42" rx="4" fill="white" stroke="'+statusColor(u.s)+'" stroke-width="1.5"/>';
 s+=svgText(xx,y+16,(isPair?slot+" · ":"")+u.s,10.8,statusColor(u.s),"middle","650")+svgText(xx,y+32,fmt(sum(u.o),1)+" kg/h",11.6,"#172b25","middle","600");
 }
 return s+"</g>"
}
function draw(){
 let paths="",labels="",nodes="";
 meta.connections.forEach((c,i)=>{const key=c.source+":"+c.port,[d,x,y,label,kind="normal"]=links[key];paths+=path(d,kind);labels+=vectorLabel(x,y,label,frame.streams[i],"stream:"+i,kind)});
 for(const [tag,[d,x,y,label]] of Object.entries(feeds)){const i=meta.equipment.findIndex(e=>e.id===tag);paths+=path(d,"feed");labels+=vectorLabel(x,y,label,frame.feeds[i],"feed:"+tag,"feed")}
 Object.entries(sinks).forEach(([key,[x,y,name]])=>{nodes+='<g><rect x="'+(x-95)+'" y="'+(y-34)+'" width="190" height="68" rx="5" fill="'+(["BIODIESEL","GLYCEROL"].includes(key)?"#e9f2cf":"#fff")+'" stroke="#b3c2b2"/>'+svgText(x,y-6,name,14,"#163d34","middle","650")+svgText(x,y+15,fmt(sum(frame.streams[meta.connections.findIndex(c=>c.target===key)]),2)+" kg/h",12.5)+"</g>"});
 meta.equipment.forEach(e=>{nodes+=drawNode(e)});
 if(currentStage==="shutdown"){
 const [x,y]=positions[scenario]; 
 // A/B flows and drain are visible in the selected equipment's detail.
 const d=frame.drain;
 if(sum(d)>0)nodes+='<g class="edge-label" data-focus="drain" role="button" tabindex="0"><rect x="18" y="1262" width="350" height="35" rx="4" fill="#fff3e5" stroke="#b16d38"/>'+svgText(193,1284,"Maintenance drain: "+fmt(sum(d),3)+" kg/h",13,"#965328","middle","650")+"</g>";
 }
 $("diagram").innerHTML='<defs>'+Object.entries(color).map(([k,c])=>'<marker id="arrow-'+k+'" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="'+c+'"/></marker>').join("")+'</defs>'+paths+labels+nodes;
 $("diagram").querySelectorAll("[data-focus]").forEach(el=>{const activate=()=>{focus=el.dataset.focus;drawDetail()};el.addEventListener("click",activate);el.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();activate()}})});
}
function detailVector(title,vec){return '<h4>'+esc(title)+' · '+fmt(sum(vec),3)+' kg/h</h4><div class="detail-grid">'+meta.chemicals.map((k,i)=>'<span><b title="'+esc(meta.chemical_names[k])+'">'+esc(k)+'</b><span>'+fmt(vec[i],4)+'</span></span>').join("")+'</div>'}
function drawDetail(){
 if(!focus){$("detail").hidden=true;return}
 const [kind,key]=focus.split(":");
 let html='<button id="closeDetail" aria-label="Close stream details">Close</button>';
 if(kind==="stream"){
 const i=Number(key),c=meta.connections[i];
 html+=detailVector(c.source+" / "+c.port+" to "+c.target,frame.streams[i]);
 if(currentStage==="shutdown"&&c.source===scenario)for(const slot of ["A","B"]){const u=frame.units[c.source+":"+slot];html+=detailVector(c.source+slot+" / "+c.port,u.p[c.port])}
 if(currentStage==="shutdown"&&c.target===scenario)for(const slot of ["A","B"]){const totalIn=frame.units[c.target+":"+slot].i,all=frame.units[c.target+":A"].i.map((v,j)=>v+frame.units[c.target+":B"].i[j]),ratio=sum(all)>0?sum(totalIn)/sum(all):0;html+=detailVector("Allocated to "+c.target+slot,frame.streams[i].map(v=>v*ratio))}
 }else if(kind==="feed"){html+=detailVector(key+" fresh feed",frame.feeds[meta.equipment.findIndex(e=>e.id===key)])}
 else if(kind==="unit"){
  const eq=meta.equipment.find(e=>e.id===key);
  for(const slot of currentStage==="shutdown"&&key===scenario?["A","B"]:["A"]){const u=frame.units[key+":"+slot];html+='<h3>'+esc(key+slot+" — "+eq.name)+'</h3><p class="muted">'+esc(u.s)+" · "+fmt(u.m,2)+" kg inventory · "+fmt(u.T,1)+" °C</p>"+detailVector("Inlet",u.i)+detailVector("Outlet",u.o);if(u.p)for(const [port,v] of Object.entries(u.p))html+=detailVector(port+" outlet",v)}
 }else if(kind==="drain")html+=detailVector("Maintenance drain from "+scenario+"A",frame.drain);
 $("detail").innerHTML=html;$("detail").hidden=false;$("closeDetail").onclick=()=>{focus=null;drawDetail()};
}
function update(){
 if(!data)return;frame=getFrame();
 const elapsed=frame.t-data.frames[0].t;
 $("clock").textContent=fmt(frame.t,2)+" h"+(currentStage==="shutdown"?" · "+fmt(elapsed,2)+" h since changeover":"");
 $("phase").textContent=currentStage==="start_up"?(frame.t<4?"Feed ramp":"Plant stabilization"):currentStage==="operation"?(frame.t===data.frames.at(-1).t?"Converged checkpoint":"Approaching steady state"):elapsed<4?"A/B changeover":elapsed<6?"Isolate and drain":"Standby online";
 $("output").textContent=fmt(frame.q);$("purity").textContent=fmt(100*frame.purity,3);$("heat").textContent=fmt(frame.heat,1);$("cool").textContent=fmt(frame.cool,1);
 draw();drawDetail();
}
async function init(){
 try{meta=await fetchJSON("meta");for(const e of meta.equipment)$("scenario").insertAdjacentHTML("beforeend",'<option value="'+esc(e.id)+'">'+esc(e.id+" — "+e.name)+'</option>');for(const k of meta.chemicals)$("chemical").insertAdjacentHTML("beforeend",'<option value="'+esc(k)+'">'+esc(k+" — "+meta.chemical_names[k])+'</option>');
 document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>loadStage(b.dataset.stage));
 $("scenario").onchange=()=>{scenario=$("scenario").value;loadStage("shutdown")};
 $("time").oninput=()=>{stop();update()};$("end").onclick=()=>{stop();$("time").value=data.frames.length-1;update()};$("play").onclick=play;$("chemical").onchange=()=>{draw();drawDetail()};
 loadStage("overview");
 }catch(e){$("loading").textContent=e.message;}
}
init();
