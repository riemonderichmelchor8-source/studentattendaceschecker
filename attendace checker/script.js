const SCHOOL='EULOGIO "AMANG" RODRIGUEZ INSTITUTE OF SCIENCE AND TECHNOLOGY';
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>ymd(new Date());
const nowT=()=>{const d=new Date();return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`};
const mins=t=>{const [a,b]=t.split(':');return +a*60+ +b};
const addDays=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return ymd(d)};
const t12=t=>{if(!t)return '—';const [h,m]=t.split(':');return `${(+h%12)||12}:${m} ${+h<12?'AM':'PM'}`};

/* Data */
let db={strands:["STEM","ICT","ABM"],sections:[{grade:"11",name:"EMERALD",strand:"STEM"}],
teachers:[{id:"TCH-001",fn:"REYMARK",mn:"CORMO",ln:"LONGINO",pw:"1234",secs:["STEM 11 - EMERALD"]}],
students:[],att:[],lock:{},set:{start:"07:30",grace:15}};
try{const s=localStorage.getItem("attdb");if(s)db=Object.assign(db,JSON.parse(s))}catch(e){}
db.teachers.forEach(t=>{if(!t.secs)t.secs=t.sec?[t.sec]:[]});
if(db.att.some(a=>a.type)){const m={};
db.att.forEach(a=>{if(!a.type)return;const k=a.sid+a.date;
m[k]=m[k]||{sid:a.sid,name:a.name,date:a.date,in:"",out:"",status:"Present"};
const t=(a.time||"").length===5?a.time+":00":"00:00:00";
if(a.type==="IN"&&!m[k].in)m[k].in=t;else if(a.type==="OUT")m[k].out=t});
db.att=Object.values(m)}
const save=()=>{try{localStorage.setItem("attdb",JSON.stringify(db))}catch(e){}};
let user=null,page="dash",stream=null,lastScan=0,filt="",q="",secF="",edS=null,edT=null,prof=null,rng="day",idle=null,currentQR={id:"",name:""};

/* Helpers */
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const full=s=>`${s.ln}, ${s.fn} ${s.mn?s.mn[0]+".":""}`;
const secNames=()=>db.sections.map(s=>`${s.strand} ${s.grade} - ${s.name}`);
const active=()=>db.students.filter(s=>!s.arch);
const tbl=(h,rows)=>`<div class="tw"><table><thead><tr>${h.map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.length?rows.join(""):`<tr><td colspan="${h.length}" class="empty">No data</td></tr>`}</tbody></table></div>`;
const opts=(arr,sel)=>arr.map(s=>`<option ${s===sel?"selected":""}>${esc(s)}</option>`).join("");
const badge=s=>`<span class="badge ${s}">${s}</span>`;
function toast(msg,kind=""){const t=$("toast");t.textContent=msg;t.className="toast "+kind;clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.add("hide"),2400)}
async function hash(s){try{const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("attsys:"+s));return "h:"+[...new Uint8Array(b)].map(x=>pad(x.toString(16))).join("")}catch(e){return "p:"+btoa(unescape(encodeURIComponent(s)))}}
function beep(ok){try{const c=new(window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator();o.frequency.value=ok?880:220;o.connect(c.destination);o.start();setTimeout(()=>{o.stop();c.close()},ok?120:300)}catch(e){}}
function dl(name,data,type){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click()}
const csvOf=rows=>rows.map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");

/* Attendance logic */
const secObj=n=>db.sections.find(x=>`${x.strand} ${x.grade} - ${x.name}`===n);
const lateLimit=sec=>{const o=secObj(sec)||{};return mins(o.start||db.set.start)+ +(o.grace??db.set.grace)};
const getRec=(sid,d)=>db.att.find(a=>a.sid===sid&&a.date===d);
function statusOn(sid,d){const r=getRec(sid,d);if(r)return r.status;
if(d===today()&&mins(nowT())<=lateLimit((db.students.find(s=>s.id===sid)||{}).sec))return "Not Yet";return "Absent"}
function schoolDays(r,d){let from=d,to=d;
if(r==="week"){const x=new Date(d+'T12:00:00'),w=(x.getDay()+6)%7;from=addDays(d,-w);to=addDays(from,6)}
if(r==="month"){from=d.slice(0,8)+"01";const x=new Date(from+'T12:00:00');x.setMonth(x.getMonth()+1);x.setDate(0);to=ymd(x)}
const out=[];for(let k=from;k<=to&&k<=today();k=addDays(k,1)){const w=new Date(k+'T12:00:00').getDay();if(r==="day"||(w>0&&w<6))out.push(k)}return out}

/* Navigation & login */
function go(v){["home","login","app","scanner"].forEach(x=>$(x).classList.add("hide"));stopCam();
if(v==="login"){$("lid").value="";$("lpw").value="";$("login").classList.remove("hide")}
else if(v==="scanner"){$("scanner").classList.remove("hide");startCam();renderRecent();$("manual").focus()}
else if(v==="app"){$("app").classList.remove("hide");nav()}
else $("home").classList.remove("hide")}
async function doLogin(e){e.preventDefault();
const id=$("lid").value.trim(),pw=$("lpw").value;const L=db.lock[id]||{n:0,until:0};
if(L.until>Date.now())return toast(`Account locked. Try again in ${Math.ceil((L.until-Date.now())/1000)}s`,"bad");
const t=db.teachers.find(t=>t.id===id),h=await hash(pw);
if(t&&(t.pw===h||t.pw===pw)){t.pw=h;delete db.lock[id];save();user=t;page="dash";resetIdle();return go("app")}
L.n++;if(L.n>=5){L.until=Date.now()+60000;L.n=0}db.lock[id]=L;save();toast("Invalid ID or password","bad")}
function logout(){user=null;clearTimeout(idle);go("home")}
function resetIdle(){clearTimeout(idle);if(user)idle=setTimeout(()=>{logout();toast("Logged out due to inactivity","warn")},600000)}
["click","keydown","mousemove","touchstart"].forEach(ev=>document.addEventListener(ev,()=>{if(user)resetIdle()}));
const NAVS=[["dash","Dashboard"],["att","Attendance"],["sum","Summary"],["students","Students"],["teachers","Teachers"],["strands","Strands & Sections"],["settings","Settings"]];
function nav(){$("sb").innerHTML=`<h2>Teacher</h2>`+NAVS.map(([k,l])=>`<a class="${k===page?"on":""}" onclick="page='${k}';prof=null;nav()">${l}</a>`).join("")+`<button class="btn r s" onclick="logout()" style="width:70px">Logout</button>`;render()}

/* Pages */
function render(){let h="";
if(page==="dash"){
const d=today(),st=active().map(s=>statusOn(s.id,d)),c=k=>st.filter(x=>x===k).length;
const days=[6,5,4,3,2,1,0].map(n=>addDays(d,-n));
const cnt=days.map(x=>db.att.filter(a=>a.date===x).length),mx=Math.max(1,...cnt);
const abs={};schoolDays("month",d).forEach(x=>{if(x===d)return;active().forEach(s=>{if(!getRec(s.id,x))abs[s.id]=(abs[s.id]||0)+1})});
const top=Object.entries(abs).sort((a,b)=>b[1]-a[1]).slice(0,5);
const recent=db.att.slice(-6).reverse();
h=`<h1>Dashboard</h1><p class="school">Class start: ${db.set.start} (grace ${db.set.grace} min) — <a href="#" onclick="page='settings';nav();return false">change</a></p><div class="grid">
<div class="card"><h3>Students</h3><span class="big">${active().length}</span></div>
<div class="card"><h3>Teachers</h3><span class="big">${db.teachers.length}</span></div>
<div class="card"><h3>Sections</h3><span class="big">${db.sections.length}</span></div>
<div class="card"><h3>Present</h3><span class="big" style="color:var(--green)">${c("Present")}</span></div>
<div class="card"><h3>Late</h3><span class="big" style="color:var(--amb)">${c("Late")}</span></div>
<div class="card"><h3>Absent</h3><span class="big" style="color:var(--red)">${c("Absent")}</span></div>
<div class="card"><h3>Not Yet Checked In</h3><span class="big">${c("Not Yet")}</span></div></div>
<div class="grid"><div class="card"><h3>Daily attendance (last 7 days)</h3><div class="chart">${days.map((x,i)=>`<div><i style="height:${cnt[i]/mx*90}px"></i>${cnt[i]}<br>${x.slice(5)}</div>`).join("")}</div></div>
<div class="card"><h3>Attendance rate per section (today)</h3>${secNames().map(sn=>{
const l=active().filter(s=>s.sec===sn),p=l.filter(s=>getRec(s.id,d)).length,pc=l.length?Math.round(p/l.length*100):0;
return `<div style="margin:8px 0">${esc(sn)} — ${pc}% (${p}/${l.length})<div class="pb"><i style="width:${pc}%"></i></div></div>`}).join("")||"No sections"}</div></div>
<div class="grid"><div class="card"><h3>Recent activity</h3>${tbl(["Student","In","Out","Status"],recent.map(a=>`<tr><td>${esc(a.name)}</td><td>${t12(a.in)}</td><td>${t12(a.out)}</td><td>${badge(a.status)}</td></tr>`))}</div>
<div class="card"><h3>Most frequently absent (this month)</h3>${tbl(["Student","Absences"],top.map(([id,n])=>{const s=db.students.find(x=>x.id===id);return `<tr><td>${esc(full(s))}</td><td>${n}</td></tr>`}))}</div></div>`}
else if(page==="strands"){
h=`<h1>Manage Strands & Sections</h1><div class="grid">
<div class="card"><h3>Add Strand</h3><label>Strand Name</label><input id="sn"><button class="btn r" style="margin-top:12px" onclick="addStrand()">Save Strand</button></div>
<div class="card"><h3>Add Section</h3><label>Grade Level</label><select id="sg"><option value="">Select Grade</option><option>11</option><option>12</option></select>
<label>Section Name</label><input id="sc"><label>Class start time (optional)</label><input type="time" id="sst"><label>Strand</label><select id="ss"><option value="">Select Strand</option>${opts(db.strands)}</select>
<button class="btn r" style="margin-top:12px" onclick="addSection()">Save Section</button></div>
<div class="card"><h3>Strands</h3>${tbl(["Strand","Action"],db.strands.map((s,i)=>`<tr><td>${esc(s)}</td><td><button class="btn r s" onclick="del('strands',${i})">Delete</button></td></tr>`))}</div>
<div class="card"><h3>Sections</h3>${tbl(["Section","Strand","Start time","Action"],db.sections.map((s,i)=>`<tr><td>${s.grade} - ${esc(s.name)}</td><td>${esc(s.strand)}</td><td><input type="time" value="${s.start||db.set.start}" style="width:auto" onchange="db.sections[${i}].start=this.value;save();toast('Start time updated','ok')"></td><td><button class="btn r s" onclick="del('sections',${i})">Delete</button></td></tr>`))}</div></div>`}
else if(page==="teachers"){
const t=edT?db.teachers.find(x=>x.id===edT):null;
h=`<h1>Manage Teachers</h1><div class="grid">
<div class="card"><h3>${t?"Edit":"Add"} Teacher</h3>
<label>ID Number</label><input id="ti" value="${esc(t?.id)}" ${t?"disabled":""}>
<label>First Name</label><input id="tf" value="${esc(t?.fn)}"><label>Middle Name</label><input id="tm" value="${esc(t?.mn)}"><label>Last Name</label><input id="tl" value="${esc(t?.ln)}">
<label>${t?"New Password (leave blank to keep)":"Password"}</label><input id="tp" type="password" ${t?"":'value="1234"'}>
<label>Sections (hold Ctrl/Cmd for multiple)</label><select id="ts" multiple size="4">${secNames().map(n=>`<option ${t&&t.secs.includes(n)?"selected":""}>${esc(n)}</option>`).join("")}</select>
<button class="btn g" style="margin-top:12px" onclick="saveTeacher()">${t?"Update":"Save"} Teacher</button>
${t?`<button class="btn gy" style="margin-top:12px" onclick="edT=null;render()">Cancel</button>`:""}</div>
<div class="card"><h3>Teachers List</h3>${tbl(["ID","Name","Sections","Action"],db.teachers.map(x=>`<tr><td>${esc(x.id)}</td><td>${esc(x.ln+", "+x.fn)}</td><td>${esc(x.secs.join("; "))}</td>
<td><button class="btn s" onclick="edT='${esc(x.id)}';render()">Edit</button> <button class="btn r s" onclick="delTeacher('${esc(x.id)}')">Delete</button></td></tr>`))}</div></div>`}
else if(page==="students"){
const s=edS?db.students.find(x=>x.id===edS):null;
const list=db.students.filter(x=>(!secF||x.sec===secF)&&(!q||(x.id+full(x)).toLowerCase().includes(q.toLowerCase())));
h=`<div class="top"><h1>Students</h1></div>
<div class="card"><div class="bar">${s?"Edit":"Add"} Student</div><div class="grid">
<div><label>Student ID Number</label><input id="si" value="${esc(s?.id)}" ${s?"disabled":""}></div>
<div><label>First Name</label><input id="sf" value="${esc(s?.fn)}"></div><div><label>Middle Name</label><input id="sm" value="${esc(s?.mn)}"></div>
<div><label>Last Name</label><input id="sl" value="${esc(s?.ln)}"></div>
<div><label>Section</label><select id="sx">${opts(secNames(),s?.sec)}</select></div></div>
<div class="row" style="margin-top:12px"><button class="btn g" onclick="saveStudent()">${s?"Update":"Save"} Student</button>${s?`<button class="btn gy" onclick="edS=null;render()">Cancel</button>`:""}
<label class="btn p" style="margin:0">Import CSV<input type="file" accept=".csv" class="hide" onchange="importCSV(this)"></label>
<span class="school">CSV: ID, First, Middle, Last, Section</span></div></div>
<div class="card"><h3>Student List</h3><div class="row"><input id="sq" placeholder="Search ID or name" value="${esc(q)}" oninput="q=this.value;render();$('sq').focus()">
<select onchange="secF=this.value;render()"><option value="">All sections</option>${opts(secNames(),secF)}</select></div>
${tbl(["ID","Name","Section","Actions"],list.map(x=>`<tr><td>${esc(x.id)}</td><td>${esc(full(x))} ${x.arch?badge("Archived"):""}</td><td>${esc(x.sec||"")}</td><td>
<button class="btn s" onclick="showQR('${esc(x.id)}')">QR</button> <button class="btn s p" onclick="prof='${esc(x.id)}';render()">Profile</button>
<button class="btn s gy" onclick="edS='${esc(x.id)}';render();scrollTo(0,0)">Edit</button>
<button class="btn s r" onclick="archive('${esc(x.id)}')">${x.arch?"Restore":"Archive"}</button></td></tr>`))}
<div id="qrwrap" class="hide" style="text-align:center"><div id="qrbox"></div><div id="qrlbl"></div>
<button class="btn g s" style="margin-top:8px" onclick="downloadQR()">⬇ Download ID Card</button></div></div>
${prof?profileHTML(prof):""}`}
else if(page==="att"){
const list=db.att.filter(a=>(!filt||a.date===filt)&&(!q||(a.sid+a.name).toLowerCase().includes(q.toLowerCase()))&&(!secF||(db.students.find(s=>s.id===a.sid)||{}).sec===secF));
h=`<div class="top"><h1>Attendance History</h1></div><div class="card"><div class="bar">Students Attendance</div>
<div class="row">Date: <input type="date" id="fd" value="${filt}" onchange="filt=this.value;render()"><input placeholder="Search ID or name" value="${esc(q)}" oninput="q=this.value;render();this.focus()">
<select onchange="secF=this.value;render()"><option value="">All sections</option>${opts(secNames(),secF)}</select>
<button class="btn s gy" onclick="filt='';q='';secF='';render()">Reset</button></div>
${tbl(["Date","ID #","Student","Time In","Time Out","Status","Action"],list.slice().reverse().map(a=>`<tr><td>${a.date}</td><td>${esc(a.sid)}</td><td>${esc(a.name)}</td><td>${t12(a.in)}</td><td>${t12(a.out)}</td><td>${badge(a.status)}</td>
<td><button class="btn r s" onclick="delAtt('${a.sid}','${a.date}')">✕</button></td></tr>`))}</div>`}
else if(page==="sum"){
const d=filt||today(),days=schoolDays(rng,d);let rows,hd;
const list=active().filter(s=>!secF||s.sec===secF);
if(rng==="day"){hd=["Student","Section","Time In","Time Out","Status"];
rows=list.map(s=>{const r=getRec(s.id,d);const st=statusOn(s.id,d);return `<tr><td>${esc(full(s))}</td><td>${esc(s.sec)}</td><td>${t12(r?.in)}</td><td>${t12(r?.out)}</td><td>${badge(st==="Not Yet"?"Absent":st)}</td></tr>`})}
else{hd=["Student","Section","Present","Late","Absent","Rate"];
rows=list.map(s=>{let p=0,l=0;days.forEach(x=>{const r=getRec(s.id,x);if(r)r.status==="Late"?l++:p++});
const a=days.length-p-l;return `<tr><td>${esc(full(s))}</td><td>${esc(s.sec)}</td><td>${p}</td><td>${l}</td><td>${a}</td><td>${days.length?Math.round((p+l)/days.length*100):0}%</td></tr>`})}
h=`<div class="top"><h1>Attendance Summary</h1></div><div class="card">
<div class="po"><h2>${esc(SCHOOL)}</h2>Attendance Report — ${rng.toUpperCase()} of ${d}<br>Section: ${esc(secF||"All")} | Teacher: ${esc(user.ln+", "+user.fn)}</div>
<div class="bar">Attendance</div><div class="row no-print">
<select onchange="rng=this.value;render()"><option value="day" ${rng==="day"?"selected":""}>Daily</option><option value="week" ${rng==="week"?"selected":""}>Weekly</option><option value="month" ${rng==="month"?"selected":""}>Monthly</option></select>
<input type="date" value="${d}" onchange="filt=this.value;render()"><select onchange="secF=this.value;render()"><option value="">All sections</option>${opts(secNames(),secF)}</select>
<button class="btn g s" onclick="exportCSV()">Export CSV</button><button class="btn p s" onclick="window.print()">Print / Save PDF</button></div>
${tbl(hd,rows)}<div class="po" style="margin-top:50px">Teacher's signature: ______________________ &nbsp; Date: ____________</div></div>`}
else if(page==="settings"){
h=`<h1>Settings</h1><div class="grid"><div class="card"><h3>Attendance Rules</h3>
<label>Class start time</label><input type="time" id="st" value="${db.set.start}"><label>Grace period (minutes)</label><input type="number" id="gr" min="0" value="${db.set.grace}">
<p class="school">Default for all sections. Time In after start + grace = Late. Each section can have its own start time under Strands & Sections.</p><button class="btn g" onclick="saveSet()">Save</button></div>
<div class="card"><h3>Change Password</h3><label>Current</label><input type="password" id="cp"><label>New</label><input type="password" id="np"><button class="btn p" style="margin-top:12px" onclick="changePw()">Change Password</button></div>
<div class="card"><h3>Backup & Restore</h3><button class="btn g" onclick="dl('attendance_backup_'+today()+'.json',JSON.stringify(db),'application/json')">Download backup</button>
<label class="btn" style="margin-top:12px;display:inline-block">Restore backup<input type="file" accept=".json" class="hide" onchange="restore(this)"></label></div></div>`}
$("main").innerHTML=h}
function profileHTML(id){const s=db.students.find(x=>x.id===id);if(!s)return "";
const days=schoolDays("month",today());let p=0,l=0;
days.forEach(d=>{const r=getRec(id,d);if(r)r.status==="Late"?l++:p++});
return `<div class="card"><div class="bar">Profile: ${esc(full(s))} (${esc(id)})</div><p>${esc(s.sec)} — this month: ${p} present, ${l} late, ${days.length-p-l} absent</p>
${tbl(["Date","In","Out","Status"],db.att.filter(a=>a.sid===id).reverse().map(a=>`<tr><td>${a.date}</td><td>${t12(a.in)}</td><td>${t12(a.out)}</td><td>${badge(a.status)}</td></tr>`))}
<button class="btn gy s" style="margin-top:8px" onclick="prof=null;render()">Close</button></div>`}

/* Actions */
function del(k,i){if(confirm("Delete this item?")){db[k].splice(i,1);save();render()}}
function addStrand(){const v=$("sn").value.trim().toUpperCase();if(!v)return toast("Enter strand name","bad");if(db.strands.includes(v))return toast("Already exists","bad");db.strands.push(v);save();toast("Strand added","ok");render()}
function addSection(){const g=$("sg").value,n=$("sc").value.trim().toUpperCase(),s=$("ss").value;if(!g||!n||!s)return toast("Fill in all fields","bad");db.sections.push({grade:g,name:n,strand:s,start:$("sst").value||""});save();toast("Section added","ok");render()}
async function saveTeacher(){
const sel=[...$("ts").selectedOptions].map(o=>o.value),pw=$("tp").value;
if(edT){const t=db.teachers.find(x=>x.id===edT);
Object.assign(t,{fn:$("tf").value.trim().toUpperCase(),mn:$("tm").value.trim().toUpperCase(),ln:$("tl").value.trim().toUpperCase(),secs:sel});
if(pw)t.pw=await hash(pw);edT=null;toast("Teacher updated","ok")}
else{const t={id:$("ti").value.trim(),fn:$("tf").value.trim().toUpperCase(),mn:$("tm").value.trim().toUpperCase(),ln:$("tl").value.trim().toUpperCase(),pw:await hash(pw||"1234"),secs:sel};
if(!t.id||!t.fn||!t.ln)return toast("Fill in required fields","bad");
if(db.teachers.some(x=>x.id===t.id))return toast("ID already exists","bad");
db.teachers.push(t);toast("Teacher added","ok")}
save();render()}
function delTeacher(id){if(id===user.id)return toast("You can't delete your own account","bad");if(confirm("Delete teacher?")){db.teachers=db.teachers.filter(t=>t.id!==id);save();render()}}
function saveStudent(){
const f=()=>({fn:$("sf").value.trim().toUpperCase(),mn:$("sm").value.trim().toUpperCase(),ln:$("sl").value.trim().toUpperCase(),sec:$("sx").value});
if(edS){Object.assign(db.students.find(x=>x.id===edS),f());edS=null;toast("Student updated","ok")}
else{const s={id:$("si").value.trim(),...f()};
if(!s.id||!s.fn||!s.ln)return toast("Fill in required fields","bad");
if(db.students.some(x=>x.id===s.id))return toast("ID already exists","bad");
db.students.push(s);toast("Student added","ok")}
save();render()}
function archive(id){const s=db.students.find(x=>x.id===id);s.arch=!s.arch;save();toast(s.arch?"Archived (records kept)":"Restored","ok");render()}
function delAtt(sid,d){if(confirm("Delete this record?")){db.att=db.att.filter(a=>!(a.sid===sid&&a.date===d));save();render()}}
function importCSV(inp){const f=inp.files[0];if(!f)return;const r=new FileReader();
r.onload=()=>{let n=0,sk=0;
r.result.split(/\r?\n/).forEach((ln,i)=>{const c=ln.split(",").map(x=>x.trim().replace(/^"|"$/g,""));
if(c.length<4||!c[0]||(i===0&&/id/i.test(c[0])))return;
if(db.students.some(s=>s.id===c[0])){sk++;return}
db.students.push({id:c[0],fn:c[1].toUpperCase(),mn:c[2].toUpperCase(),ln:c[3].toUpperCase(),sec:c[4]||secNames()[0]||""});n++});
save();toast(`Imported ${n}, skipped ${sk} duplicates`,"ok");render()};r.readAsText(f)}
function saveSet(){db.set={start:$("st").value||"07:30",grace:Math.max(0,+$("gr").value||0)};save();toast("Settings saved","ok")}
async function changePw(){const c=await hash($("cp").value);if(user.pw!==c&&user.pw!==$("cp").value)return toast("Current password is wrong","bad");if($("np").value.length<4)return toast("New password: at least 4 characters","bad");user.pw=await hash($("np").value);save();toast("Password changed","ok");$("cp").value=$("np").value=""}
function restore(inp){const f=inp.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{
const d=JSON.parse(r.result);if(!d.students||!d.teachers||!d.att)throw 0;
if(!confirm("Replace all current data?"))return;db=d;save();toast("Backup restored","ok");logout()}catch(e){toast("Invalid backup file","bad")}};r.readAsText(f)}

/* QR / ID */
function showQR(id){const s=db.students.find(x=>x.id===id);
currentQR={id,name:s?full(s):id,sec:s?.sec||""};
$("qrwrap").classList.remove("hide");$("qrbox").innerHTML="";
try{new QRCode($("qrbox"),{text:id,width:180,height:180})}catch(e){$("qrbox").textContent=id}
$("qrlbl").textContent=currentQR.name+" ("+id+")";
$("qrwrap").scrollIntoView({behavior:"smooth"})}
function downloadQR(){const src=$("qrbox").querySelector("canvas");if(!src)return toast("QR not ready","bad");
const W=300,c=document.createElement("canvas");c.width=W;c.height=400;const x=c.getContext("2d");
x.fillStyle="#fff";x.fillRect(0,0,W,400);x.fillStyle="#1a6ff0";x.fillRect(0,0,W,50);
x.fillStyle="#fff";x.textAlign="center";x.font="bold 11px Arial";
x.fillText('EULOGIO "AMANG" RODRIGUEZ INST. OF SCI. & TECH.',W/2,30,W-10);
x.drawImage(src,60,70,180,180);x.fillStyle="#000";x.font="bold 16px Arial";
x.fillText(currentQR.name,W/2,285,W-10);x.font="14px Arial";
x.fillText("ID: "+currentQR.id,W/2,312);x.fillText(currentQR.sec,W/2,336,W-10);
const a=document.createElement("a");a.href=c.toDataURL("image/png");a.download=`ID_${currentQR.id}.png`;a.click();toast("ID card downloaded","ok")}

/* Export */
function exportCSV(){const d=filt||today(),days=schoolDays(rng,d),list=active().filter(s=>!secF||s.sec===secF);let rows;
if(rng==="day")rows=[["ID","Student","Section","Date","Time In","Time Out","Status"],...list.map(s=>{const r=getRec(s.id,d);return [s.id,full(s),s.sec,d,r?.in||"",r?.out||"",r?r.status:"Absent"]})];
else rows=[["ID","Student","Section","Present","Late","Absent"],...list.map(s=>{let p=0,l=0;days.forEach(x=>{const r=getRec(s.id,x);if(r)r.status==="Late"?l++:p++});return [s.id,full(s),s.sec,p,l,days.length-p-l]})];
dl(`attendance_${rng}_${d}.csv`,"\ufeff"+csvOf(rows),"text/csv;charset=utf-8")}

/* Scanner */
function show(big,sub,kind){$("big").textContent=big;$("bigsub").textContent=sub;$("big").style.color=kind==="ok"?"var(--green)":kind==="warn"?"var(--amb)":"var(--red)";toast(big,kind==="ok"?"ok":kind);beep(kind!=="bad")}
function record(id){id=id.trim();if(!id)return;
const s=db.students.find(x=>x.id===id);
if(!s)return show("Not found","No student with ID "+id,"bad");
if(s.arch)return show("Archived","This student is no longer active","bad");
const d=today(),t=nowT();let r=getRec(id,d);
if(!r){const late=mins(t)>lateLimit(s.sec);
r={sid:id,name:full(s),date:d,in:t,out:"",status:late?"Late":"Present",inTs:Date.now()};db.att.push(r);
show("Time In — "+r.status,`${full(s)} at ${t12(t)}`,late?"warn":"ok")}
else if(!r.out){if(Date.now()-(r.inTs||0)<60000)return show("Already scanned",`${full(s)} timed in at ${t12(r.in)}`,"warn");
r.out=t;show("Time Out",`${full(s)} at ${t12(t)}`,"ok")}
else return show("Already completed",`${full(s)}: in ${t12(r.in)}, out ${t12(r.out)}`,"warn");
save();renderRecent()}
function renderRecent(){$("recent").innerHTML=db.att.slice(-5).reverse().map(a=>`<tr><td>${t12(a.out||a.in)}</td><td>${esc(a.name)}</td><td>${a.out?"OUT":"IN"}</td><td>${badge(a.status)}</td></tr>`).join("")||`<tr><td colspan="4" class="empty">No records</td></tr>`}
$("manual").addEventListener("keydown",e=>{if(e.key==="Enter"){record(e.target.value);e.target.value=""}});
async function startCam(){$("camMsg").textContent="";
try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}});
const v=$("vid");v.srcObject=stream;await v.play();
if(!("BarcodeDetector" in window)){$("camMsg").textContent="QR detection isn't supported in this browser. Type the ID above.";return}
const det=new BarcodeDetector({formats:["qr_code"]});
const loop=async()=>{if(!stream)return;try{const c=await det.detect(v);if(c.length&&Date.now()-lastScan>2500){lastScan=Date.now();record(c[0].rawValue)}}catch(e){}setTimeout(loop,300)};
loop()}
catch(e){$("camMsg").textContent=e&&e.name==="NotAllowedError"?"Camera permission denied. Allow camera access in the browser, or type the ID above.":"Camera unavailable. Type the Student ID above instead."}}
function stopCam(){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}}
setInterval(()=>{$("clock").textContent="© 2025 "+SCHOOL+" | "+new Date().toLocaleString()},1000);
