const initialReports = [
  {id:1,village:"Kallur",date:"2026-11-22",cases:14,turbidity:9.2,rainfall:78,symptoms:"Diarrhoea and vomiting",status:"Under Investigation",notes:"Increase reported by local health worker",lat:15.3173,lng:75.7139},
  {id:2,village:"Honnur",date:"2026-11-22",cases:9,turbidity:6.1,rainfall:61,symptoms:"Diarrhoea",status:"Reported",notes:"Water sample requested",lat:15.37,lng:75.78},
  {id:3,village:"Belwadi",date:"2026-11-21",cases:7,turbidity:3.2,rainfall:28,symptoms:"Vomiting",status:"Action Taken",notes:"Chlorination carried out",lat:15.27,lng:75.65},
  {id:4,village:"Mudalgi",date:"2026-11-20",cases:5,turbidity:2.1,rainfall:18,symptoms:"Diarrhoea",status:"Monitoring",notes:"Follow-up visit scheduled",lat:15.45,lng:75.70},
  {id:5,village:"Hirekerur",date:"2026-11-19",cases:3,turbidity:1.8,rainfall:12,symptoms:"Diarrhoea",status:"Resolved",notes:"No new cases reported",lat:14.45,lng:75.40}
];
let reports = [...initialReports];
const $ = id => document.getElementById(id);
function riskFor(r){
  // Transparent demo heuristic only; replace with your trained ML model/API.
  let score = 0;
  if(r.cases >= 10) score += 3; else if(r.cases >= 5) score += 2; else if(r.cases >= 2) score += 1;
  if(r.turbidity >= 5) score += 2; else if(r.turbidity >= 2) score += 1;
  if(r.rainfall >= 60) score += 2; else if(r.rainfall >= 30) score += 1;
  return score >= 5 ? "High" : score >= 3 ? "Medium" : "Low";
}
function riskClass(risk){return risk==="High"?"risk-high":risk==="Medium"?"risk-medium":"risk-low"}
function statusClass(status){return status==="Under Investigation"?"status-investigation":status==="Action Taken"||status==="Monitoring"||status==="Resolved"?"status-action":""}
function render(){
  $("totalCases").textContent=reports.reduce((s,r)=>s+r.cases,0);
  $("villageCount").textContent=new Set(reports.map(r=>r.village.toLowerCase())).size;
  $("highRiskCount").textContent=reports.filter(r=>riskFor(r)==="High").length;
  $("openActions").textContent=reports.filter(r=>!["Resolved","Monitoring"].includes(r.status)).length;
  $("reportsTable").innerHTML=reports.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(r=>`
    <tr><td>${escapeHtml(r.village)}</td><td>${r.date}</td><td>${r.cases}</td><td>${Number(r.turbidity||0).toFixed(1)} NTU</td>
    <td><span class="risk-badge ${riskClass(riskFor(r))}">${riskFor(r)}</span></td>
    <td><span class="status-badge ${statusClass(r.status)}">${r.status}</span></td></tr>`).join("");
  const ranked=[...reports].sort((a,b)=>({High:3,Medium:2,Low:1}[riskFor(b)]-{High:3,Medium:2,Low:1}[riskFor(a)] || b.cases-a.cases));
  $("priorityList").innerHTML=ranked.slice(0,5).map(r=>`
    <div class="priority-item"><div class="priority-marker">⌖</div><div class="priority-info"><b>${escapeHtml(r.village)}</b><small>${r.cases} reported cases · ${r.turbidity||0} NTU turbidity</small></div><span class="risk-badge ${riskClass(riskFor(r))}">${riskFor(r)}</span></div>`).join("");
  $("actionList").innerHTML=reports.slice().sort((a,b)=>({High:3,Medium:2,Low:1}[riskFor(b)]-{High:3,Medium:2,Low:1}[riskFor(a)])).slice(0,5).map(r=>`
    <div class="action-item"><div class="action-line"><b>${escapeHtml(r.village)} · ${riskFor(r)} risk</b><span class="status-badge ${statusClass(r.status)}">${r.status}</span></div>
    <p>${escapeHtml(r.notes||"Review the reported cases and local water conditions.")}</p>
    <div class="action-controls"><select aria-label="Update status" data-status-id="${r.id}">${["Reported","Under Investigation","Action Taken","Monitoring","Resolved"].map(s=>`<option ${s===r.status?"selected":""}>${s}</option>`).join("")}</select><button data-update-id="${r.id}">Update status</button></div></div>`).join("");
  document.querySelectorAll("[data-update-id]").forEach(btn=>btn.addEventListener("click",()=>{
    const id=Number(btn.dataset.updateId), select=document.querySelector(`[data-status-id="${id}"]`);
    const item=reports.find(r=>r.id===id); if(item){item.status=select.value;render();}
  }));
  renderMap();
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
let map, markers=[];
function renderMap(){
  if(!map || !window.L)return;
  markers.forEach(m=>m.remove());markers=[];
  reports.forEach(r=>{
    const risk=riskFor(r), color=risk==="High"?"#d95b55":risk==="Medium"?"#e4a63c":"#28a879";
    if(r.lat==null||r.lng==null)return;
    const marker=L.circleMarker([r.lat,r.lng],{radius:9,color:"#fff",weight:2,fillColor:color,fillOpacity:.95}).addTo(map);
    marker.bindPopup(`<b>${escapeHtml(r.village)}</b><br>${r.cases} cases<br>Risk: ${risk}<br>Status: ${escapeHtml(r.status)}`);
    markers.push(marker);
  });
}
function initMap(){
  if(!window.L)return;
  map=L.map("map").setView([15.32,75.70],9);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'&copy; OpenStreetMap contributors',maxZoom:18}).addTo(map);
  renderMap();
}
const modal=$("reportModal");
function openModal(){modal.classList.add("show");}
function closeModal(){modal.classList.remove("show");}
$("openModal").addEventListener("click",openModal);
$("closeModal").addEventListener("click",closeModal);
$("cancelModal").addEventListener("click",closeModal);
modal.addEventListener("click",e=>{if(e.target===modal)closeModal();});
$("reportForm").addEventListener("submit",e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.target).entries());
  const report={id:Date.now(),village:data.village.trim(),date:data.date,cases:Number(data.cases),turbidity:Number(data.turbidity||0),rainfall:Number(data.rainfall||0),symptoms:data.symptoms,status:"Reported",notes:data.notes.trim(),lat:null,lng:null};
  if(!report.village||!report.date||report.cases<1){alert("Please enter a village, date and valid case count.");return;}
  reports.unshift(report);render();e.target.reset();closeModal();
});
document.addEventListener("DOMContentLoaded",()=>{initMap();render();});
