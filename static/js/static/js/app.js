/* JalRaksha frontend integration.
 * API_BASE and the endpoint names below can be adjusted to match the backend API documentation.
 */
const API_BASE = "http://127.0.0.1:5000";
const API = {
  login: "/login", register: "/register",
  reports: "/disease-reports",
  alerts: "/get-alerts",
  history: "/get-history",
  riskLocations: "/map/risk-locations",
  waterSubmit: "/water-quality",
  riskPrediction: "/risk-prediction",
  actions: "/response-actions"
};
const TOKEN_KEY = "jalraksha_access_token", USER_KEY = "jalraksha_user";
let accessToken = localStorage.getItem(TOKEN_KEY);
let currentUser = null;
try { currentUser = JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch (_) { currentUser = null; }

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let response;
  try { response = await fetch(`${API_BASE}${path}`, { ...options, headers }); }
  catch (e) { throw new Error(`Cannot reach backend at ${API_BASE}. Is it running?`); }
  let body;
  try { body = await response.json(); } catch (_) { body = {}; }
  if (!response.ok) throw new Error(body.detail || body.error || body.message || `API error (${response.status})`);
  return body;
}
function setMessage(id, message, kind = "") { const el=$(id); if(!el)return;el.textContent=message;el.className="api-state"+(kind?` ${kind}`:""); }
function normalizeList(value){ if(Array.isArray(value))return value; if(value&&Array.isArray(value.data))return value.data; if(value&&Array.isArray(value.results))return value.results; if(value&&Array.isArray(value.items))return value.items; return []; }
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
const $ = id => document.getElementById(id);

function setLoggedIn(user){
  currentUser=user||{};localStorage.setItem(USER_KEY,JSON.stringify(currentUser));document.body.classList.remove("logged-out");
  const name=currentUser.name||currentUser.full_name||currentUser.email||"Signed in user",chip=document.querySelector(".user-chip");
  if(chip){chip.querySelector("b").textContent=name;chip.querySelector("small").textContent=currentUser.role||"Account";chip.querySelector(".avatar").textContent=name.slice(0,2).toUpperCase();}
  loadBackendData();
}
function setLoggedOut(){accessToken=null;currentUser=null;localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(USER_KEY);document.body.classList.add("logged-out");loginForm?.reset();}
const loginForm=$("loginForm"),registerForm=$("registerForm"),authTitle=$("authTitle"),authSubtitle=$("authSubtitle"),authSwitchText=$("authSwitchText");
function showLogin(){loginForm.classList.remove("hidden");registerForm.classList.add("hidden");authTitle.textContent="Welcome back";authSubtitle.textContent="Sign in to access the community health dashboard.";authSwitchText.innerHTML='New here? <button type="button" id="showRegister">Create an account</button>';$("showRegister").onclick=showRegister;setMessage("loginMessage","");setMessage("registerMessage","");}
function showRegister(){loginForm.classList.add("hidden");registerForm.classList.remove("hidden");authTitle.textContent="Create your account";authSubtitle.textContent="Register to access JalRaksha. Your role is assigned by the backend.";authSwitchText.innerHTML='Already registered? <button type="button" id="showLogin">Sign in</button>';$("showLogin").onclick=showLogin;setMessage("loginMessage","");setMessage("registerMessage","");}
$("showRegister").onclick=showRegister;
loginForm.addEventListener("submit",async e=>{e.preventDefault();const b=loginForm.querySelector("button[type=submit]");b.disabled=true;b.textContent="Signing in…";setMessage("loginMessage","");try{const result=await apiRequest(API.login,{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(loginForm)))});const token=result.access_token||result.token||result.jwt;if(!token)throw new Error("Backend login response did not include a token. Check API documentation.");accessToken=token;localStorage.setItem(TOKEN_KEY,token);setLoggedIn(result.user||result.profile||{email:loginForm.email.value});}catch(err){setMessage("loginMessage",err.message,"error");}finally{b.disabled=false;b.textContent="Sign in";}});
registerForm.addEventListener("submit",async e=>{e.preventDefault();const b=registerForm.querySelector("button[type=submit]");b.disabled=true;b.textContent="Creating account…";setMessage("registerMessage","");const form=Object.fromEntries(new FormData(registerForm));try{const result=await apiRequest(API.register,{method:"POST",body:JSON.stringify(form)});setMessage("registerMessage",result.message||"Account created. Please sign in.","success");registerForm.reset();setTimeout(showLogin,1200);}catch(err){setMessage("registerMessage",err.message,"error");}finally{b.disabled=false;b.textContent="Create account";}});
$("logoutBtn").addEventListener("click",setLoggedOut);
if(accessToken&&currentUser)setLoggedIn(currentUser);else setLoggedOut();

// Demo fallback data: only used when API endpoints are unavailable or return no records.
const demoReports=[
{id:1,village:"Kallur",date:"2026-11-22",cases:14,turbidity:9.2,rainfall:78,symptoms:"Diarrhoea and vomiting",status:"Under Investigation",notes:"Increase reported by local health worker",lat:15.3173,lng:75.7139},
{id:2,village:"Honnur",date:"2026-11-22",cases:9,turbidity:6.1,rainfall:61,symptoms:"Diarrhoea",status:"Reported",notes:"Water sample requested",lat:15.37,lng:75.78},
{id:3,village:"Belwadi",date:"2026-11-21",cases:7,turbidity:3.2,rainfall:28,symptoms:"Vomiting",status:"Action Taken",notes:"Chlorination carried out",lat:15.27,lng:75.65},
{id:4,village:"Mudalgi",date:"2026-11-20",cases:5,turbidity:2.1,rainfall:18,symptoms:"Diarrhoea",status:"Monitoring",notes:"Follow-up visit scheduled",lat:15.45,lng:75.70},
{id:5,village:"Hirekerur",date:"2026-11-19",cases:3,turbidity:1.8,rainfall:12,symptoms:"Diarrhoea",status:"Resolved",notes:"No new cases reported",lat:14.45,lng:75.40}];
let reports=[...demoReports],alerts=[],history=[],map,markers=[];
function riskOf(r){const explicit=r.risk_level||r.risk||r.prediction; if(typeof explicit==="string"&&["high","medium","low"].includes(explicit.toLowerCase()))return explicit[0].toUpperCase()+explicit.slice(1).toLowerCase();let score=0;const c=Number(r.cases||r.case_count||0),t=Number(r.turbidity||0),rain=Number(r.rainfall||0);if(c>=10)score+=3;else if(c>=5)score+=2;else if(c>=2)score++;if(t>=5)score+=2;else if(t>=2)score++;if(rain>=60)score+=2;else if(rain>=30)score++;return score>=5?"High":score>=3?"Medium":"Low";}
function riskClass(r){return r==="High"?"risk-high":r==="Medium"?"risk-medium":"risk-low";}
function statusClass(s){return s==="Under Investigation"?"status-investigation":["Action Taken","Monitoring","Resolved"].includes(s)?"status-action":"";}
function getVillage(r){return r.village||r.location||r.village_name||r.name||"Unknown location";}
function getCases(r){return Number(r.cases||r.case_count||r.total_cases||0);}
function renderDashboard(){
  $("totalCases").textContent=reports.reduce((n,r)=>n+getCases(r),0);
  $("villageCount").textContent=new Set(reports.map(r=>getVillage(r).toLowerCase())).size;
  $("highRiskCount").textContent=reports.filter(r=>riskOf(r)==="High").length;
  $("openActions").textContent=reports.filter(r=>!(["Resolved","Monitoring"].includes(r.status||r.action_status))).length;
  $("reportsTable").innerHTML=reports.slice().sort((a,b)=>String(b.date||b.created_at||"").localeCompare(String(a.date||a.created_at||""))).map(r=>{const risk=riskOf(r),status=r.status||r.action_status||"Reported";return `<tr><td>${escapeHtml(getVillage(r))}</td><td>${escapeHtml(r.date||r.created_at||"—")}</td><td>${getCases(r)}</td><td>${Number(r.turbidity||r.turbidity_ntu||0).toFixed(1)} NTU</td><td><span class="risk-badge ${riskClass(risk)}">${risk}</span></td><td><span class="status-badge ${statusClass(status)}">${escapeHtml(status)}</span></td></tr>`;}).join("");
  const ranked=[...reports].sort((a,b)=>(({High:3,Medium:2,Low:1}[riskOf(b)])-({High:3,Medium:2,Low:1}[riskOf(a)]))||getCases(b)-getCases(a));
  $("priorityList").innerHTML=ranked.slice(0,5).map(r=>`<div class="priority-item"><div class="priority-marker">⌖</div><div class="priority-info"><b>${escapeHtml(getVillage(r))}</b><small>${getCases(r)} cases · ${Number(r.turbidity||0)} NTU</small></div><span class="risk-badge ${riskClass(riskOf(r))}">${riskOf(r)}</span></div>`).join("");
  const actionItems=alerts.length?alerts:reports;
  $("actionList").innerHTML=actionItems.slice(0,6).map((r,i)=>{const id=r.id??r.alert_id??i,status=r.status||r.action_status||"Reported";return `<div class="action-item"><div class="action-line"><b>${escapeHtml(getVillage(r))} · ${riskOf(r)} risk</b><span class="status-badge ${statusClass(status)}">${escapeHtml(status)}</span></div><p>${escapeHtml(r.message||r.description||r.notes||"Review the reported cases and local water conditions.")}</p><div class="action-controls"><select aria-label="Update status" data-status-id="${escapeHtml(id)}">${["Reported","Under Investigation","Action Taken","Monitoring","Resolved"].map(s=>`<option ${s===status?"selected":""}>${s}</option>`).join("")}</select><button data-update-id="${escapeHtml(id)}">Update status</button></div></div>`;}).join("");
  document.querySelectorAll("[data-update-id]").forEach(btn=>btn.onclick=async()=>{const id=btn.dataset.updateId,select=document.querySelector(`[data-status-id="${CSS.escape(id)}"]`);try{await apiRequest(`${API.actions}/${encodeURIComponent(id)}`,{method:"PUT",body:JSON.stringify({status:select.value})});setMessage("alertsApiState","Response status updated on backend.","success");await loadAlerts();}catch(err){setMessage("alertsApiState",`Could not update backend action: ${err.message}. Status is not saved remotely.`,"error");}});
  renderMap();
}
function renderMap(){if(!map||!window.L)return;markers.forEach(m=>m.remove());markers=[];reports.forEach(r=>{const lat=Number(r.lat??r.latitude),lng=Number(r.lng??r.longitude);if(!Number.isFinite(lat)||!Number.isFinite(lng))return;const risk=riskOf(r),color=risk==="High"?"#d95b55":risk==="Medium"?"#e4a63c":"#28a879";const m=L.circleMarker([lat,lng],{radius:9,color:"#fff",weight:2,fillColor:color,fillOpacity:.95}).addTo(map);m.bindPopup(`<b>${escapeHtml(getVillage(r))}</b><br>${getCases(r)} cases<br>Risk: ${risk}<br>Status: ${escapeHtml(r.status||"Reported")}`);markers.push(m);});}
function initMap(){if(!window.L)return;map=L.map("map").setView([15.32,75.70],9);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"&copy; OpenStreetMap contributors",maxZoom:18}).addTo(map);}
async function loadReports(){try{const data=await apiRequest(API.reports,{method:"GET"});const arr=normalizeList(data);if(arr.length){reports=arr;setMessage("reportsApiState",`Connected · ${arr.length} report(s) received from backend.`,"success");}else{setMessage("reportsApiState","Backend returned no reports; showing demo data.");}}catch(e){reports=[...demoReports];setMessage("reportsApiState",`Backend reports unavailable; demo data shown (${e.message}).`,"error");}}
async function loadAlerts(){try{const data=await apiRequest(API.alerts);alerts=normalizeList(data);setMessage("alertsApiState",`Connected · ${alerts.length} alert(s) loaded.`,"success");}catch(e){alerts=[];setMessage("alertsApiState",`Alerts unavailable; showing report-based demo actions (${e.message}).`,"error");}renderDashboard();}
async function loadHistory(){try{const data=await apiRequest(API.history);history=normalizeList(data);$("historyTable").innerHTML=history.slice(0,10).map(r=>`<tr><td>${escapeHtml(r.location||r.village||r.source_name||"—")}</td><td>${escapeHtml(r.date||r.created_at||r.timestamp||"—")}</td><td>${escapeHtml(r.ph??r.pH??"—")}</td><td>${escapeHtml(r.turbidity??r.turbidity_ntu??"—")}</td><td>${escapeHtml(r.tds??"—")}</td></tr>`).join("");setMessage("historyApiState",`Connected · ${history.length} reading(s).`,"success");}catch(e){$("historyTable").innerHTML="";setMessage("historyApiState",`Water history unavailable (${e.message}).`,"error");}}
async function loadRiskLocations(){try{const data=await apiRequest(API.riskLocations);const list=normalizeList(data);if(list.length){reports=list.map(r=>({...r,village:getVillage(r),cases:getCases(r)}));}}catch(e){/* Risk map endpoint may be unavailable; report endpoint/demo records remain. */}}
async function loadBackendData(){await Promise.all([loadReports(),loadAlerts(),loadHistory(),loadRiskLocations()]);renderDashboard();}
$("refreshAlerts").onclick=loadAlerts;$("refreshHistory").onclick=loadHistory;

// Case-report submission.
const reportModal=$("reportModal");function openReport(){reportModal.classList.add("show");}function closeReport(){reportModal.classList.remove("show");}
$("openModal").onclick=openReport;$("closeModal").onclick=closeReport;$("cancelModal").onclick=closeReport;reportModal.addEventListener("click",e=>{if(e.target===reportModal)closeReport();});
$("reportForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.target,button=form.querySelector("button[type=submit]"),data=Object.fromEntries(new FormData(form));const payload={village:data.village.trim(),date:data.date,cases:Number(data.cases),symptoms:data.symptoms,turbidity:data.turbidity===""?null:Number(data.turbidity),rainfall:data.rainfall===""?null:Number(data.rainfall),notes:data.notes.trim()};if(!payload.village||!payload.date||payload.cases<1){alert("Please enter a village, date and valid case count.");return;}button.disabled=true;button.textContent="Submitting…";try{await apiRequest(API.reports,{method:"POST",body:JSON.stringify(payload)});setMessage("reportsApiState","Report submitted successfully to backend.","success");form.reset();closeReport();await loadReports();renderDashboard();}catch(err){// For demo testing, clearly keep the record locally if the API is offline.
  reports.unshift({...payload,id:Date.now(),status:"Reported",lat:null,lng:null});setMessage("reportsApiState",`Backend submit failed (${err.message}); report added only to this browser demo, not saved remotely.`,"error");form.reset();closeReport();renderDashboard();}finally{button.disabled=false;button.textContent="Save report";}});

// Water-quality submission, followed by risk prediction if backend provides a result.
const waterModal=$("waterModal");function openWater(){waterModal.classList.add("show");}function closeWater(){waterModal.classList.remove("show");}
$("openWaterModal").onclick=openWater;$("closeWaterModal").onclick=closeWater;$("cancelWaterModal").onclick=closeWater;waterModal.addEventListener("click",e=>{if(e.target===waterModal)closeWater();});
$("waterForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.target,button=form.querySelector("button[type=submit]"),v=Object.fromEntries(new FormData(form));const payload={location:v.location.trim(),ph:Number(v.ph),turbidity:Number(v.turbidity),temperature:v.temperature===""?null:Number(v.temperature),tds:v.tds===""?null:Number(v.tds),rainfall:v.rainfall===""?null:Number(v.rainfall),notes:v.notes.trim()};button.disabled=true;button.textContent="Submitting…";setMessage("waterMessage","Submitting water reading…");try{let result=await apiRequest(API.waterSubmit,{method:"POST",body:JSON.stringify(payload)});let prediction=result.risk_prediction||result.prediction||result.risk||result; if(!result.risk&&!result.prediction&&!result.risk_prediction){try{prediction=await apiRequest(API.riskPrediction,{method:"POST",body:JSON.stringify(payload)});}catch(_){prediction=result;}}const level=prediction.risk_level||prediction.risk||prediction.predicted_risk||prediction.label||"Prediction received";$("waterResult").classList.add("has-result");$("waterResult").innerHTML=`<strong>Reading submitted · ${escapeHtml(payload.location)}</strong><br>pH ${payload.ph} · Turbidity ${payload.turbidity} NTU · Temperature ${payload.temperature??"—"} °C · TDS ${payload.tds??"—"} · Rainfall ${payload.rainfall??"—"} mm<br><strong>Backend risk result: ${escapeHtml(level)}</strong><br>${escapeHtml(prediction.message||prediction.recommendation||result.message||"")}`;setMessage("waterMessage","Water reading successfully submitted.","success");form.reset();closeWater();await loadHistory();}catch(err){setMessage("waterMessage",`Submission failed: ${err.message}. Check the backend endpoint and API documentation.`,"error");}finally{button.disabled=false;button.textContent="Submit reading";}});

document.addEventListener("DOMContentLoaded",()=>{initMap();renderDashboard();});
