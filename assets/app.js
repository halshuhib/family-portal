'use strict';
const $=s=>document.querySelector(s), KEY='familyPortalV1', SESS='familyPortalSession';
let state=load(), view='today', mailBox='inbox', pointsMonth='', lastTaskWhatsApp=null;
function load(){try{const st=Object.assign(FamilyCore.emptyState(),JSON.parse(localStorage.getItem(KEY)||'{}'));st.messages=st.messages||[];st.salary=st.salary||null;st.requests=st.requests||[];st.expenses=st.expenses||[];st.budget=st.budget||{monthly:null,months:{}};st.wifeAllowance=st.wifeAllowance||{amount:null,period:'monthly'};st.wifeAllowanceMovements=st.wifeAllowanceMovements||[];st.wifeSupportRequests=st.wifeSupportRequests||[];st.reward=st.reward||{description:'',targetPoints:null};st.version='0.12.10';return st}catch{return FamilyCore.emptyState()}}
function save(){localStorage.setItem(KEY,JSON.stringify(state));if(typeof queueCloudSync==='function')queueCloudSync()}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function uid(){return crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random()}
async function hash(p){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(p));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
function me(){return state.members.find(m=>m.id===sessionStorage.getItem(SESS))||null}
function notice(t){const n=$('#notice');n.textContent=t;n.classList.remove('hidden');setTimeout(()=>n.classList.add('hidden'),4500)}
function confirmBox(title,text){return new Promise(res=>{const m=$('#modal');$('#modalTitle').textContent=title;$('#modalText').textContent=text;m.classList.remove('hidden');$('#modalYes').onclick=()=>{m.classList.add('hidden');res(true)};$('#modalNo').onclick=()=>{m.classList.add('hidden');res(false)}})}
function audit(action){state.audit.push({id:uid(),by:me()?.id||'setup',action,at:new Date().toISOString()})}

// --- Firebase cloud sync (v0.12.10) ---
let useLocal=false;
let cloudUser=null,cloudFamilyId=null,cloudMe=null,cloudBootDone=false,cloudReady=false,cloudStatus='',cloudUnsub=null,lastSynced=null,syncQueue=Promise.resolve(),remoteParts={},remoteSingles={},remotePrivate={},pendingRemote=false,lastMigrationMessages=[];
function cloudMode(){return typeof FamilyCloud!=='undefined'&&FamilyCloud.isConfigured()}
function cloneState(x){return JSON.parse(JSON.stringify(x))}
function queueCloudSync(){
 if(!cloudMode()||!cloudFamilyId||!cloudMe||!lastSynced)return;
 const prev=lastSynced,next=cloneState(state);lastSynced=cloneState(state);
 syncQueue=syncQueue.then(()=>FamilyCloud.syncDiff(prev,next,cloudFamilyId,cloudMe))
  .catch(err=>{console.error(err);notice('حُفظ التغيير على هذا الجهاز وتعذرت مزامنته الآن. تحقق من الاتصال وسيُعاد عند الحفظ التالي.');lastSynced=prev;});
}
function assembleRemote(){
 const next=FamilyCore.emptyState();next.version='0.12.10';
 const merge=key=>{const map=new Map();for(const [k,docs] of Object.entries(remoteParts)){if(k.startsWith(key+':'))for(const d of docs)map.set(d.id,d)}return[...map.values()]};
 // لا تمسح المزامنة كلمة المرور المحلية: تُحفظ تجزئتها مطابقة بالبريد أو الجوال
 // حتى يبقى الدخول المحلي على هذا الجهاز ممكنًا بعد أي مزامنة سحابية.
 const localPass=m=>{const old=state.members.find(x=>x.pass&&((x.email&&FamilyCore.normalizeEmail(x.email)===FamilyCore.normalizeEmail(m.email))||(x.phone&&FamilyCore.normalizePhone(x.phone)===FamilyCore.normalizePhone(m.phone))));return old?old.pass:''};
 next.members=merge('members').map(m=>({...m,birthDate:(remotePrivate[m.id]||{}).birthDate||'',pass:localPass(m)}));
 for(const col of ['tasks','shopping','events','messages','requests','expenses','wifeAllowanceMovements','wifeSupportRequests','audit'])next[col]=merge(col);
 if(remoteSingles.salary!==undefined)next.salary=remoteSingles.salary;
 if(remoteSingles.budget)next.budget=remoteSingles.budget;
 if(remoteSingles.wifeAllowance)next.wifeAllowance=remoteSingles.wifeAllowance;
 if(remoteSingles.reward)next.reward=remoteSingles.reward;
 if(remoteSingles.settings)next.settings=remoteSingles.settings;
 return next;
}
function applyRemote(){
 if(!cloudMe||!cloudReady)return;
 const next=assembleRemote();
 if(!next.members.some(m=>m.id===cloudMe.id))return;
 cloudMe=next.members.find(m=>m.id===cloudMe.id);
 const strip=x=>{const c=cloneState(x);c.members.forEach(m=>delete m.pass);return JSON.stringify(c)};
 if(strip(next)===strip(state)){lastSynced=cloneState(next);return}
 const active=document.activeElement;
 if(active&&['INPUT','TEXTAREA','SELECT'].includes(active.tagName)){pendingRemote=true;return}
 state=next;lastSynced=cloneState(next);localStorage.setItem(KEY,JSON.stringify(state));
 sessionStorage.setItem(SESS,cloudMe.id);render();
}
document.addEventListener('focusout',()=>setTimeout(()=>{if(pendingRemote){pendingRemote=false;applyRemote()}},300));
function startCloudSubscription(){
 if(cloudUnsub)cloudUnsub();
 remoteParts={};remoteSingles={};remotePrivate={};cloudReady=false;
 cloudUnsub=FamilyCloud.subscribeFamily(cloudFamilyId,cloudMe,(key,data,idx)=>{
  if(key.startsWith('private:'))remotePrivate[key.slice(8)]=data;
  else if(Array.isArray(data))remoteParts[key+':'+idx]=data;
  else remoteSingles[key]=data;
  applyRemote();
 },(key,err)=>console.error('cloud subscribe',key,err),()=>{
  cloudReady=true;
  const next=assembleRemote();
  if(next.members.some(m=>m.id===cloudMe.id)){
   state=next;lastSynced=cloneState(next);localStorage.setItem(KEY,JSON.stringify(state));
   sessionStorage.setItem(SESS,cloudMe.id);
  }
  render();
 });
}
let waitingPoll=null,approvalWatch=null,approvalWatchUid=null,handleGeneration=0,cloudErrorDetail='';
async function handleCloudUser(user,forceServer){
 const generation=++handleGeneration;
 cloudUser=user;cloudBootDone=true;
 if(!user){cloudFamilyId=null;cloudMe=null;cloudStatus='';cloudErrorDetail='';stopApprovalWatch();if(cloudUnsub)cloudUnsub();cloudUnsub=null;render();return}
 try{
  // فحصا ربط العائلة والاعتماد بالتوازي: خطأ أحدهما لا يحجب الآخر، فرفض
  // قراءة userFamilies غير الموجود لا يمنع ظهور الاعتماد والتحول للإعداد.
  const [familyResult,ownerResult]=await Promise.allSettled([
   FamilyCloud.familyIdFor(user.uid,forceServer),
   FamilyCloud.isSystemOwner(user.uid,forceServer)]);
  if(generation!==handleGeneration)return cloudStatus; // نتيجة قديمة متأخرة لا تكتب فوق الأحدث
  const familyId=familyResult.status==='fulfilled'?familyResult.value:null;
  const approved=ownerResult.status==='fulfilled'&&ownerResult.value;
  if(familyId){
   const member=await FamilyCloud.memberDoc(familyId,user.uid);
   if(generation!==handleGeneration)return cloudStatus;
   if(!member&&!approved){cloudStatus='not-linked';cloudErrorDetail='';startApprovalWatch(user);render();return cloudStatus}
   if(member){cloudFamilyId=familyId;cloudMe=member;cloudStatus='';cloudErrorDetail='';stopApprovalWatch();startCloudSubscription();render();return 'family'}
   // ربط عائلة بلا عضوية ورب الأسرة معتمد: الإعداد/الترحيل يصلحه بدل انتظار لا ينتهي.
  }
  if(approved){cloudStatus='owner-setup';cloudErrorDetail='';stopApprovalWatch();render();return cloudStatus}
  const failure=[familyResult,ownerResult].find(r=>r.status==='rejected');
  if(failure)throw failure.reason;
  cloudStatus='waiting-approval';cloudErrorDetail='';startApprovalWatch(user);render();return cloudStatus;
 }catch(err){
  if(generation!==handleGeneration)return cloudStatus;
  console.error(err);cloudStatus='error';cloudErrorDetail=cloudErrorText(err);startApprovalWatch(user);render();return cloudStatus}
}
function stopApprovalWatch(){if(approvalWatch)approvalWatch();approvalWatch=null;approvalWatchUid=null}
function startApprovalWatch(user){
 if(!user||approvalWatchUid===user.uid)return;
 stopApprovalWatch();approvalWatchUid=user.uid;
 approvalWatch=FamilyCloud.watchSystemOwner(user.uid,exists=>{
  if(exists&&cloudUser&&cloudUser.uid===user.uid)handleCloudUser(user,true);
 },err=>{console.error('approval watch',err)});
}
// زر تحديث الحالة: مؤشر عمل ظاهر ونتيجة صريحة وقراءة من الخادم مباشرة،
// فلا يبدو الزر ميتًا إن بقيت الحالة كما هي.
async function refreshCloudStatus(btn){
 if(!cloudUser)return;
 const old=btn?btn.textContent:'';
 if(btn){btn.disabled=true;btn.textContent='جارٍ التحقق من الاعتماد…'}
 try{
  const st=await Promise.race([handleCloudUser(cloudUser,true),
   new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),15000))]);
  if(st==='owner-setup')notice('تم الاعتماد. أكمل إعداد بوابة عائلتك الآن.');
  else if(st==='family')notice('أنت داخل بوابة عائلتك.');
  else if(st==='waiting-approval')notice('لم يظهر الاعتماد بعد. تحقق أن تسجيل مدير النظام اكتمل في Firebase ثم اضغط تحديث الحالة مرة أخرى.');
  else if(st==='error')notice(cloudErrorDetail||'تعذر التحقق الآن. تحقق من الاتصال واضغط تحديث الحالة مرة أخرى.');
  else notice('تعذر التحقق الآن. تحقق من الاتصال واضغط تحديث الحالة مرة أخرى.');
 }catch(e){notice('تعذر التحقق الآن. تحقق من الاتصال واضغط تحديث الحالة مرة أخرى.')}
 finally{if(btn&&document.body.contains(btn)){btn.disabled=false;btn.textContent=old}}
}
function cloudErrorText(err){
 const code=String(err&&err.code||err&&err.message||'');
 if(code.includes('permission-denied'))return 'تعذر الوصول إلى بيانات العائلة. قد تكون قواعد العزل لم تُنشر بعد في Firebase أو حسابك غير مرتبط بالعائلة.';
 if(code.includes('auth/invalid-credential')||code.includes('auth/wrong-password')||code.includes('auth/user-not-found'))return 'رقم الجوال أو البريد أو كلمة المرور غير صحيحة. تحقق وحاول مرة أخرى.';
 if(code.includes('auth/email-already-in-use'))return 'هذا البريد مسجل أصلًا. سجّل الدخول به بدل إنشاء حساب جديد.';
 if(code.includes('auth/weak-password'))return 'كلمة المرور قصيرة. اجعلها 8 أحرف أو أكثر.';
 if(code.includes('phone-not-registered'))return 'رقم الجوال غير مسجل في بوابة العائلة. تحقق من الرقم أو ادخل بالبريد.';
 if(code.includes('unavailable')||code.includes('network'))return 'تعذر الوصول إلى Firebase من هذا المتصفح الآن. إن كنت داخل متصفح واتساب المدمج فافتح الرابط في سفاري مباشرة، ثم اضغط تحديث الحالة.';
 return 'تعذر إتمام العملية الآن. تحقق من البيانات والاتصال وحاول مرة أخرى.';
}
function downloadLocalBackup(){
 const blob=new Blob([FamilyCore.localBackupJson(state)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download='family-portal-backup-'+new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh'}).format(new Date())+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}

function cloudActive(){return cloudMode()&&cloudFamilyId&&!useLocal}
async function restoreLocalBackupFile(input){
 const file=input.files&&input.files[0];input.value='';if(!file)return;
 const m=me();if(!m||m.role!=='owner')return notice('استعادة نسخة العائلة بيد رب الأسرة فقط.');
 if(cloudActive())return notice('أنت داخل بالمزامنة السحابية: الاستعادة المحلية وحدها ستعود من السحابة، فلم تُستعد النسخة. ادخل بالدخول المحلي على هذا الجهاز للاستعادة المحلية، أو انتظر دعم استعادة سحابية كاملة.');
 try{
  const parsed=FamilyCore.parseLocalBackup(await file.text());
  const owner=parsed.state.members.find(x=>x.role==='owner');
  if(!owner||owner.id!==m.id)throw new Error('هذه النسخة ليست لعائلتك الحالية ولا تُستعاد في حسابك');
  if(!await confirmBox('تحذير استعادة نسخة عائلتك','ستُستبدل بيانات عائلتك الحالية على هذا الجهاز بنسخة «'+file.name+'» المؤرخة '+(parsed.exportedAt||'--')+'، وفيها '+parsed.state.members.length+' فرد و'+parsed.state.tasks.length+' مهمة و'+parsed.state.shopping.length+' طلب مقاضي. خذ نسخة احتياطية أولًا إن لم تفعل. هل تؤكد الاستعادة؟'))return;
  state=parsed.state;audit('استعادة رب الأسرة نسخة احتياطية لعائلته');save();view='settings';notice('استُعيدت نسخة عائلتك بنجاح.');render();
 }catch(e){notice('تعذرت الاستعادة: '+e.message)}
}
async function resetFamilyData(){
 const m=me();if(!m||m.role!=='owner')return notice('إعادة ضبط بيانات العائلة بيد رب الأسرة فقط.');
 if(cloudActive())return notice('أنت داخل بالمزامنة السحابية: إعادة الضبط المحلية وحدها ستعود من السحابة، فلم تُعد ضبط البيانات. ادخل بالدخول المحلي على هذا الجهاز لإعادة الضبط المحلية، أو انتظر دعم إعادة ضبط سحابية كاملة.');
 if(!await confirmBox('تحذير إعادة ضبط بيانات عائلتك','ستُمسح مهام عائلتك ومقاضيها ومواعيدها وبريدها الداخلي وطلبات الأبناء ومصروفاتها وبيانات الراتب والميزانية ومصروف الزوجة والمكافأة وسجلها على هذا الجهاز، وتبقى حسابات أفراد عائلتك وصلاحياتهم للدخول. لا تراجع بعدها إلا بنسخة احتياطية. هل تؤكد إعادة الضبط؟'))return;
 state=FamilyCore.resetFamilyState(state);audit('إعادة ضبط رب الأسرة بيانات عائلته');save();view='settings';notice('أُعيد ضبط بيانات عائلتك، وبقيت حسابات أفرادها للدخول.');render();
}
function localFallbackCard(){
 const localOwner=state.members.find(m=>m.role==='owner');
 if(!localOwner)return '';
 if(!localOwner.pass)return `<section class="card"><h3>الدخول المحلي على هذا الجهاز</h3><p>وجدنا عائلتك على هذا الجهاز (${state.members.length} فرد) لكن كلمة المرور المحلية غير محفوظة فيه، فلا يفتح الدخول المحلي. ادخل بالدخول السحابي أعلاه ببريدك المعتمد، أو استعد كلمة المرور من رابط الاستعادة.</p></section>`;
 return `<section class="card"><h3>الدخول المحلي على هذا الجهاز</h3><p>وجدنا حساب رب الأسرة وعائلته محليًا على هذا الجهاز (${state.members.length} فرد). اضغط الزر ثم ادخل برقم جوالك أو بريدك وكلمة مرورك المحلية التي أنشأت بها الحساب على هذا الجهاز، دون انتظار اعتماد السحابة. هذا الدخول لهذا الجهاز فقط ولا يزامن الجوال.</p><button id="localEntry" class="primary">دخول محلي كرب أسرة على هذا الجهاز</button></section>`;
}
function bindLocalEntry(){const b=$('#localEntry');if(b)b.onclick=()=>{useLocal=true;view='today';render()}}
function renderCloudLogin(app){
 const localOwner=state.members.find(m=>m.role==='owner');
 app.innerHTML=`<section class="card"><h2>من أين أدخل؟ — أنت مدير النظام ورب الأسرة معًا</h2>
 <p>في هذه البوابة الخاصة <b>حساب واحد لك</b> يجمع مدير النظام ورب الأسرة، ولا حساب مالك منفصل هنا. ادخل من نموذج «تسجيل الدخول» التالي ببريدك المعتمد وكلمة مرورك السحابية التي أنشأت بها الحساب.</p>
 <ol>
  <li>إن أنشأت حساب رب الأسرة <b>السحابي لهذه البوابة</b> من قبل: ادخل من نموذج «تسجيل الدخول» التالي بكلمة المرور التي أنشأته بها، ولا تنشئه ثانية.</li>
  <li>إن لم تنشئه بعد: <b>لا تستخدم نموذج الدخول</b>، فسيردك برسالة «غير صحيحة» لأن الحساب غير موجود أصلًا. أنشئه مرة واحدة من نموذج «حساب رب الأسرة لأول مرة» أسفل الصفحة ببريدك المعتمد وكلمة مرور تختارها لهذه البوابة.</li>
  <li>كلمة مرور بوابة العائلات التجارية أو كلمة مرورك المحلية على جهاز آخر لا تفتح هذا الدخول السحابي، إلا إن كنت أنشأت هذا الحساب السحابي بها نفسها.</li>
  <li>إن ظهرت «بانتظار اعتماد حساب رب الأسرة» فكلمة مرورك صحيحة والدخول متوقف على تسجيل حسابك مديرًا للنظام في Firebase ونشر قواعد العزل، لا على كلمة المرور.</li>
  <li>على كمبيوترك حيث عائلتك المحلية: اضغط «دخول محلي كرب أسرة على هذا الجهاز» وادخل بجوالك أو بريدك وكلمة مرورك المحلية، دون انتظار السحابة.</li>
 </ol></section>
 <section class="card"><h2>تسجيل الدخول</h2>
 <p>بوابة مغلقة لعائلتك فقط، وبياناتها متزامنة بين الكمبيوتر والجوال. الدخول برقم الجوال أو البريد وكلمة المرور، ولا يوجد تسجيل عام للأفراد.</p>
 <form id="cloudLogin"><label>رقم الجوال أو البريد الإلكتروني<input id="identifier" required autocomplete="username" placeholder="05xxxxxxxx أو البريد"></label>${passField('pass','كلمة المرور السحابية لهذه البوابة',true,'current-password')}<button class="primary">دخول</button></form>
 <div id="loginHelp" class="hidden"><p><b>لماذا رُفض الدخول؟</b> هذه الرسالة تعني أحد أمرين ولا يكشف النظام أيهما حمايةً للحساب: إما أن حساب رب الأسرة السحابي لم يُنشأ بعد في هذه البوابة، أو أن كلمة المرور غير كلمة إنشائه. كلمة مرور البوابة التجارية أو المحلية لا تفتحه إلا إن أنشأته بها.</p><div class="row"><button id="goSignup" type="button" class="primary">أول مرة هنا — إنشاء حساب رب الأسرة</button><button id="goReset" type="button">أنشأته قبلًا ونسيت كلمته — رابط استعادة</button></div></div>
 <p class="muted">إن نسيت كلمة المرور السحابية اكتب بريدك أعلاه واضغط زر الاستعادة؛ يصلك رابط واحد تضع منه كلمة جديدة بنفسك، ولا تطلب رابطًا ثانيًا قبل فتحه لأن الجديد يلغي السابق.</p><button id="cloudReset" type="button">نسيت كلمة المرور — أرسل رابط استعادة لبريدي</button></section>
 ${localFallbackCard()}
 ${localOwner?`<section class="card"><h3>ترحيل بيانات هذا الجهاز</h3><p>وجدنا عائلة محلية على هذا الجهاز (${state.members.length} فرد). رحّلها مرة واحدة من الكمبيوتر الذي فيه البيانات، دون حذف النسخة المحلية.</p><button id="startMigration" class="primary">بدء ترحيل بيانات هذا الجهاز</button></section>`:''}
 <section class="card"><h3>حساب رب الأسرة لأول مرة</h3><p class="muted">إن أنشأت هذا الحساب من قبل فلا تنشئه ثانية؛ ادخل من نموذج تسجيل الدخول أعلاه. ينشئ رب الأسرة حسابه ببريده المعتمد مرة واحدة، ثم يُسجَّل مديرًا للنظام من وحدة تحكم Firebase قبل إنشاء العائلة؛ وقبل هذا التسجيل تظهر شاشة انتظار الاعتماد وهي ليست خطأ في كلمة المرور. أفراد العائلة لا يسجلون أنفسهم؛ ينشئ رب الأسرة حساباتهم.</p>
 <form id="ownerSignup"><label>بريد رب الأسرة المعتمد<input id="ownerEmail" type="email" required autocomplete="email"></label>${passField('ownerPass','كلمة المرور')}<button class="primary">إنشاء حساب رب الأسرة</button></form></section>`;
 bindEyes();bindLocalEntry();
 $('#cloudReset').onclick=async()=>{const id=$('#identifier').value.trim();if(!id.includes('@'))return notice('اكتب بريدك الإلكتروني في حقل الدخول أولًا ثم اضغط زر الاستعادة.');try{await FamilyCloud.sendPasswordReset(id);notice('أُرسل رابط استعادة واحد إلى بريدك. افتحه وضع كلمة مرور جديدة بنفسك، ولا تطلب رابطًا آخر قبل فتحه.')}catch(err){notice(cloudErrorText(err))}};
 $('#cloudLogin').onsubmit=async e=>{e.preventDefault();try{await FamilyCloud.signIn($('#identifier').value,$('#pass').value)}catch(err){notice(cloudErrorText(err));const code=String(err&&err.code||err&&err.message||'');if(code.includes('invalid-credential')||code.includes('wrong-password')||code.includes('user-not-found')){$('#loginHelp').classList.remove('hidden');$('#loginHelp').scrollIntoView({behavior:'smooth',block:'center'})}}};
 const goSignup=$('#goSignup');if(goSignup)goSignup.onclick=()=>{const id=$('#identifier').value.trim();if(id.includes('@'))$('#ownerEmail').value=id;$('#ownerSignup').scrollIntoView({behavior:'smooth',block:'center'});$('#ownerPass').focus()};
 const goReset=$('#goReset');if(goReset)goReset.onclick=()=>$('#cloudReset').click();
 const mig=$('#startMigration');if(mig)mig.onclick=()=>{view='migrate';render()};
 $('#ownerSignup').onsubmit=async e=>{e.preventDefault();if($('#ownerPass').value.length<8)return notice('كلمة المرور قصيرة. اجعلها 8 أحرف أو أكثر.');try{await FamilyCloud.signUpOwner($('#ownerEmail').value,$('#ownerPass').value)}catch(err){notice(cloudErrorText(err));if(String(err&&err.code||'').includes('email-already-in-use')){const id=$('#identifier');id.value=$('#ownerEmail').value;$('#cloudLogin').scrollIntoView({behavior:'smooth',block:'center'});$('#pass').focus()}}};
}
function renderCloudWaiting(app){
 app.innerHTML=`<section class="card"><h2>${cloudStatus==='error'?'تعذر تحميل بوابة العائلة':'بانتظار اعتماد حساب رب الأسرة'}</h2>
 <p>${cloudStatus==='error'?(cloudErrorDetail||'تعذر الوصول إلى Firebase الآن. قد تكون قواعد العزل لم تُنشر بعد، أو الاتصال متعذرًا.')+' هذا خطأ وصول صريح، وليس معناه أن الاعتماد غير موجود.':'حسابك أُنشئ، لكن إنشاء العائلة لا يفتح إلا بعد تسجيل هذا الحساب مديرًا للنظام في Firebase. أفراد العائلة يدخلون بالحسابات التي ينشئها رب الأسرة لهم.'}</p>
 <p>البريد: <strong>${esc(cloudUser.email||'--')}</strong></p>
 <p>معرّف الحساب لتسجيل مدير النظام: <strong dir="ltr">${esc(cloudUser.uid)}</strong></p>
 <p><b>أنت مسجل دخولك أصلًا، ولا تحتاج كلمة مرور مرة أخرى.</b> بعد تسجيل حسابك مديرًا للنظام ونشر قواعد العزل في Firebase اضغط «تحديث الحالة»؛ ستتحول هذه الشاشة مباشرة إلى ${state.members.some(m=>m.role==='owner')?'«ترحيل بيانات هذا الجهاز» لنقل عائلتك المحلية إلى السحابة':'«إعداد بوابة العائلة» لإدخال اسمك وجوالك وتاريخ ميلادك مرة واحدة ثم إنشاء بوابة عائلتك'}. وتعيد البوابة التحقق تلقائيًا كل ١٥ ثانية ما دمت في هذه الشاشة.</p>
 <div class="row"><button id="cloudRefresh" type="button" class="primary">تحديث الحالة</button><button id="cloudLogout" type="button">تسجيل الخروج</button></div></section>${localFallbackCard()}`;bindLocalEntry();
 $('#cloudRefresh').onclick=e=>refreshCloudStatus(e.currentTarget);
 $('#cloudLogout').onclick=async e=>{const b=e.currentTarget;b.disabled=true;b.textContent='جارٍ تسجيل الخروج…';try{await FamilyCloud.signOut()}catch(err){b.disabled=false;b.textContent='تسجيل الخروج';notice(cloudErrorText(err))}};
 clearTimeout(waitingPoll);
 waitingPoll=setTimeout(()=>{if(cloudUser&&['waiting-approval','error','not-linked'].includes(cloudStatus))handleCloudUser(cloudUser,true)},15000);
}
function renderOwnerSetup(app){
 const localOwner=state.members.find(m=>m.role==='owner');
 if(localOwner&&view!=='profile-setup'){renderMigration(app);return}
 app.innerHTML=`<section class="card"><h2>إعداد بوابة العائلة</h2>
 <p>أنت مدير النظام ورب الأسرة. أدخل بياناتك مرة واحدة، ثم أنشئ حسابات زوجتك وأبنائك من إعدادات العائلة.</p>
 <form id="ownerSetup"><label>اسمك الكامل (رب الأسرة)<input id="name" required autocomplete="name"></label>
 <label>رقم الجوال<input id="phone" inputmode="tel" required autocomplete="tel" placeholder="05xxxxxxxx"></label>
 <label>البريد الإلكتروني<input value="${esc(cloudUser.email||'')}" disabled></label>
 <label>تاريخ ميلادك<input id="birthDate" type="date" max="${todayStr()}"></label>
 <button class="primary">إنشاء بوابة عائلتي</button></form></section>`;
 $('#ownerSetup').onsubmit=async e=>{e.preventDefault();
  if(!FamilyCore.validPhone($('#phone').value))return notice('رقم الجوال غير صحيح. أدخل رقمًا سعوديًا يبدأ بـ05.');
  if($('#birthDate').value&&!FamilyCore.validBirthDate($('#birthDate').value,todayStr()))return notice('تاريخ الميلاد غير صحيح.');
  try{
   const familyId=await FamilyCloud.ensureOwnerFamily(cloudUser,{name:FamilyCore.normalizeName($('#name').value),phone:$('#phone').value,birthDate:$('#birthDate').value||''});
   cloudFamilyId=familyId;cloudMe=await FamilyCloud.memberDoc(familyId,cloudUser.uid);cloudStatus='';
   startCloudSubscription();notice('أُنشئت بوابة عائلتك. أدخل أفراد عائلتك من إعدادات العائلة.');
  }catch(err){notice(cloudErrorText(err))}
 };
}
function renderMigration(app){
 const localOwner=state.members.find(m=>m.role==='owner');
 if(!localOwner){view='today';renderCloudLogin(app);return}
 const others=state.members.filter(m=>m.role!=='owner');
 app.innerHTML=`<section class="card"><h2>ترحيل بيانات هذا الجهاز إلى السحابة</h2>
 <p>سيُرحَّل ${state.members.length} فرد وكل المهام والطلبات والمقاضي والمواعيد والرسائل والمصروفات ومصروف الزوجة والراتب، دون حذف البيانات المحلية من هذا الجهاز. كلمات المرور المحلية لا تنتقل؛ ضع كلمة مؤقتة جديدة لكل فرد وأرسلها له واتساب.</p>
 <div class="row"><button id="downloadBackup">تنزيل نسخة احتياطية محلية أولًا</button></div>
 <form id="migrationForm">
 <label>بريد رب الأسرة المعتمد<input id="migEmail" type="email" required value="${esc(cloudUser?cloudUser.email:localOwner.email)}" ${cloudUser?'disabled':''}></label>
 ${cloudUser?'':passField('migPass','كلمة مرور حساب رب الأسرة السحابي')}
 ${others.map(m=>passField('migTemp-'+m.id,'كلمة مرور مؤقتة لـ'+esc(displayName(m)))).join('')}
 <label><input id="migBackupDone" type="checkbox" required> نزّلت النسخة الاحتياطية المحلية واحتفظت بها على جهازي</label>
 <button class="primary">ترحيل العائلة الآن</button></form>
 <div id="migrationOut">${lastMigrationMessages.map(x=>`<h4>رسالة واتساب لـ${esc(x.name)}</h4><textarea rows="6" readonly>${esc(x.text)}</textarea>`).join('')}</div>
 <p class="muted">إن لم يُسجَّل حسابك مديرًا للنظام بعد في Firebase سيتوقف الترحيل قبل كتابة بيانات العائلة ويعرض معرّف حسابك.</p></section>`;
 bindEyes();
 $('#downloadBackup').onclick=()=>{downloadLocalBackup();notice('نُزّلت النسخة الاحتياطية المحلية. احتفظ بها على جهازك ولا ترفعها لأي مكان.')};
 $('#migrationForm').onsubmit=async e=>{
  e.preventDefault();
  for(const m of others){if($('#migTemp-'+m.id).value.length<8)return notice('كلمة المرور المؤقتة لـ'+displayName(m)+' قصيرة. اجعلها 8 أحرف أو أكثر.')}
  if(!await confirmBox('ترحيل بوابة العائلة','ستُنشأ حسابات سحابية لأفراد العائلة وتُرفع بيانات هذا الجهاز إلى Firebase، وتبقى النسخة المحلية كما هي دون حذف. هل تؤكد الترحيل؟'))return;
  try{
   let user=cloudUser;
   if(!user){
    try{user=await FamilyCloud.signIn($('#migEmail').value,$('#migPass').value)}
    catch(err){
     if(String(err.code||'').includes('user-not-found')||String(err.code||'').includes('invalid-credential')){
      try{user=await FamilyCloud.signUpOwner($('#migEmail').value,$('#migPass').value)}
      catch(signupErr){notice(cloudErrorText(signupErr));return}
     }else{notice(cloudErrorText(err));return}
    }
    cloudUser=user;
   }
   if(!await FamilyCloud.isSystemOwner(user.uid,true)){cloudStatus='waiting-approval';render();return}
   const existingFamily=await FamilyCloud.familyIdFor(user.uid);
   const familyId=existingFamily||('family-'+user.uid);
   const mapKey='familyPortalMigrationMap';
   const idMap=JSON.parse(localStorage.getItem(mapKey)||'{}');
   idMap[localOwner.id]=user.uid;
   for(const m of others){
    if(idMap[m.id])continue;
    try{idMap[m.id]=await FamilyCloud.createMemberAccount(m.email,$('#migTemp-'+m.id).value)}
    catch(err){
     localStorage.setItem(mapKey,JSON.stringify(idMap));
     notice('تعذر إنشاء حساب '+displayName(m)+': '+cloudErrorText(err)+' إن كان حسابه موجودًا أصلًا يلزم ربطه من وحدة تحكم Firebase قبل إكمال الترحيل.');
     return;
    }
    localStorage.setItem(mapKey,JSON.stringify(idMap));
   }
   const plan=FamilyCore.buildCloudMigration(state,idMap,familyId);
   if(!plan.ok){notice('توقف الترحيل قبل أي كتابة: '+plan.errors.join('؛'));return}
   localStorage.setItem('familyPortalLocalBackupBeforeCloud',localStorage.getItem(KEY)||'');
   const result=await FamilyCloud.uploadMigration(plan);
   for(const m of state.members){
    await FamilyCloud.writeLoginIndex(familyId,{...m,id:idMap[m.id]});
   }
   lastMigrationMessages=others.map(m=>({name:displayName(m),text:FamilyCore.whatsappMessage(m,$('#migTemp-'+m.id).value,portalUrl(),state.members)}));
   notice('رُحّلت العائلة وتُحقق من '+result.verified+' من '+result.written+' مستند. انسخ رسائل واتساب وأرسلها لأفراد عائلتك.');
   cloudFamilyId=familyId;cloudMe=await FamilyCloud.memberDoc(familyId,user.uid);cloudStatus='';
   startCloudSubscription();
   setTimeout(()=>{const out=$('#migrationOut');if(out)out.innerHTML=lastMigrationMessages.map(x=>`<h4>رسالة واتساب لـ${esc(x.name)}</h4><textarea rows="6" readonly>${esc(x.text)}</textarea>`).join('')},1500);
  }catch(err){console.error(err);notice(cloudErrorText(err))}
 };
}

function displayName(member){return FamilyCore.displayName(member,state.members)}
function memberName(id){const member=state.members.find(m=>m.id===id);return member?displayName(member):'--'}
function todayStr(){return new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'})}
function dateLine(){$('#dateLine').textContent=FamilyCore.headerDateLine(new Date())}
function passField(id,label,required=true,autocomplete='new-password'){return `<div class="pass-wrap"><label>${label}<input id="${id}" type="password" autocomplete="${autocomplete}"${required?' required':''}></label><button type="button" class="eye-btn" data-eye="${id}" aria-label="إظهار كلمة المرور" title="إظهار كلمة المرور">👁️</button></div>`}
function bindEyes(){document.querySelectorAll('[data-eye]').forEach(b=>b.onclick=()=>{const i=document.getElementById(b.dataset.eye);i.type=i.type==='password'?'text':'password';b.textContent='👁️';const show=i.type==='password';b.setAttribute('aria-label',show?'إظهار كلمة المرور':'إخفاء كلمة المرور');b.title=show?'إظهار كلمة المرور':'إخفاء كلمة المرور'})}
function render(){
 dateLine(); const m=me(), app=$('#app');
 if(cloudMode()&&!useLocal){
  if(!cloudBootDone){app.innerHTML='<section class="card"><h2>بوابة عائلتنا</h2><p>جارٍ التحقق من تسجيل الدخول والمزامنة…</p></section>';return}
  if(view==='migrate'&&!cloudFamilyId){renderMigration(app);return}
  if(!cloudUser){renderCloudLogin(app);return}
  if(cloudStatus==='waiting-approval'||cloudStatus==='not-linked'||cloudStatus==='error'){renderCloudWaiting(app);return}
  if(cloudStatus==='owner-setup'){renderOwnerSetup(app);return}
  if(cloudFamilyId&&!cloudReady){app.innerHTML='<section class="card"><h2>بوابة عائلتنا</h2><p>جارٍ مزامنة بيانات عائلتك…</p></section>';return}
 }
 if(!state.members.some(x=>x.role==='owner')){app.innerHTML=`<section class="card"><h2>إعداد بوابة العائلة</h2><p>بوابة مغلقة لعائلتك فقط. أنشئ حسابك أولًا برقم جوالك وبريدك، ثم أدخل بيانات أفراد عائلتك بنفسك وضع لكل فرد كلمة مرور مؤقتة ترسلها له واتساب.</p><form id="setup"><label>اسمك الكامل (رب الأسرة)<input id="name" required autocomplete="name"></label><label>رقم الجوال<input id="phone" inputmode="tel" required autocomplete="tel" placeholder="05xxxxxxxx"></label><label>البريد الإلكتروني<input id="email" type="email" required autocomplete="email"></label><label>تاريخ ميلادك<input id="birthDate" type="date" max="${todayStr()}"></label>${passField('pass','كلمة المرور')}<button class="primary">إنشاء حسابي</button></form><p class="muted">البيانات محلية في هذا المتصفح حتى ربط Firebase واختبار حسابين. لا موقع ولا ملفات حساسة.</p></section>`;bindEyes();
  $('#setup').onsubmit=async e=>{e.preventDefault();if(!FamilyCore.validPhone($('#phone').value))return notice('رقم الجوال غير صحيح. أدخل رقمًا سعوديًا يبدأ بـ05.');if(!FamilyCore.validEmail($('#email').value))return notice('البريد الإلكتروني غير صحيح.');if($('#birthDate').value&&!FamilyCore.validBirthDate($('#birthDate').value,todayStr()))return notice('تاريخ الميلاد غير صحيح.');const member={id:uid(),name:FamilyCore.normalizeName($('#name').value),phone:FamilyCore.normalizePhone($('#phone').value),email:FamilyCore.normalizeEmail($('#email').value),pass:await hash($('#pass').value),role:'owner',birthDate:$('#birthDate').value||'',mustChangePassword:false};state.members.push(member);sessionStorage.setItem(SESS,member.id);audit('إنشاء حساب مدير العائلة');save();notice('تم إنشاء حسابك. أدخل أفراد عائلتك من إعدادات العائلة.');render()};return}
 if(!m){app.innerHTML=`<section class="card"><h2>تسجيل الدخول</h2><p>الدخول لأفراد العائلة الذين أنشأ مدير العائلة حساباتهم فقط، ولا يوجد تسجيل عام.</p><form id="login"><label>رقم الجوال أو البريد الإلكتروني<input id="identifier" required autocomplete="username" placeholder="05xxxxxxxx أو البريد"></label>${passField('pass','كلمة المرور',true,'current-password')}<button class="primary">دخول</button></form><p class="muted">إن نسيت كلمة المرور اطلب من مدير العائلة إعادة تعيينها وإرسال المؤقتة واتساب.</p></section>`;bindEyes();
  $('#login').onsubmit=async e=>{e.preventDefault();const u=FamilyCore.findByLogin(state.members,$('#identifier').value);const hp=await hash($('#pass').value);if(!u||u.pass!==hp)return notice('رقم الجوال أو البريد أو كلمة المرور غير صحيحة. تحقق وحاول مرة أخرى.');sessionStorage.setItem(SESS,u.id);notice('مرحبًا '+displayName(u));render()};return}
 if(m.mustChangePassword){app.innerHTML=`<section class="card"><h2>غيّر كلمة المرور المؤقتة</h2><p>مرحبًا ${esc(displayName(m))}. كلمة المرور التي أرسلها مدير العائلة مؤقتة، ويجب تغييرها الآن إلى كلمة خاصة بك قبل دخول البوابة.</p><form id="changePass">${passField('currentPass','كلمة المرور المؤقتة الحالية',true,'current-password')}${passField('newPass','كلمة المرور الجديدة')}${passField('newPass2','تأكيد كلمة المرور الجديدة')}<button class="primary">حفظ كلمة المرور الجديدة والدخول</button></form></section>`;bindEyes();
  $('#changePass').onsubmit=async e=>{e.preventDefault();
  if(cloudMode()&&cloudUser){
   if($('#newPass').value.length<8)return notice('كلمة المرور الجديدة قصيرة. اجعلها 8 أحرف أو أكثر.');
   if($('#newPass').value!==$('#newPass2').value)return notice('تأكيد كلمة المرور لا يطابق الجديدة.');
   if($('#newPass').value===$('#currentPass').value)return notice('اختر كلمة مرور مختلفة عن المؤقتة.');
   try{await FamilyCloud.updatePassword($('#currentPass').value,$('#newPass').value)}catch(err){return notice(cloudErrorText(err))}
   m.mustChangePassword=false;audit('تغيير كلمة المرور المؤقتة عند أول دخول');save();notice('تم تغيير كلمة المرور. مرحبًا بك في بوابة العائلة.');render();return;
  }
  if(await hash($('#currentPass').value)!==m.pass)return notice('كلمة المرور المؤقتة الحالية غير صحيحة.');if($('#newPass').value.length<8)return notice('كلمة المرور الجديدة قصيرة. اجعلها 8 أحرف أو أكثر.');if($('#newPass').value!==$('#newPass2').value)return notice('تأكيد كلمة المرور لا يطابق الجديدة.');if($('#newPass').value===$('#currentPass').value)return notice('اختر كلمة مرور مختلفة عن المؤقتة.');m.pass=await hash($('#newPass').value);m.mustChangePassword=false;audit('تغيير كلمة المرور المؤقتة عند أول دخول');save();notice('تم تغيير كلمة المرور. مرحبًا بك في بوابة العائلة.');render()};return}
 const pendingReq=state.requests.filter(r=>FamilyCore.visibleRequest(m,r)&&r.status==='pending').length;
 const myTaskAlerts=FamilyCore.activeAssignedTasks(state.tasks,m).length;
 const tabs=[['today','لوحة اليوم'],['tasks','مهام الأبناء والمشاوير'+(myTaskAlerts?' ('+myTaskAlerts+' تنبيه)':'')],['requests','طلبات الأبناء'+(pendingReq?' ('+pendingReq+' بانتظار الاعتماد)':'')],['points','النقاط والمكافآت'],['shopping','مقاضي وطلبات'],['events','مواعيد وتذكيرات'],['profile','بياناتي'],['mail','البريد الداخلي'+(FamilyCore.unreadMail(m,state.messages)?' ('+FamilyCore.unreadMail(m,state.messages)+' غير مقروء)':'')],['archive','المؤرشف']];if(m.role==='owner')tabs.push(['salary','راتبي'],['settings','إعدادات العائلة']);
 app.innerHTML=`<section class="card"><h2>مرحبًا: ${esc(displayName(m))}</h2><p><span class="badge">${esc(FamilyCore.ROLES[m.role])}</span>${m.birthDate?` <span class="badge">عمرك: ${esc(FamilyCore.formatAge(m.birthDate,todayStr()))}</span>`:''}</p><nav>${tabs.map(t=>`<button data-view="${t[0]}" class="${view===t[0]?'active':''}">${t[1]}</button>`).join('')}<button id="logout">تسجيل الخروج</button></nav></section><div id="body"></div>`;
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;render()});
 $('#logout').onclick=async()=>{if(await confirmBox('تسجيل الخروج','هل تريد تسجيل الخروج من بوابة العائلة؟')){sessionStorage.removeItem(SESS);if(!useLocal&&cloudMode()&&cloudUser)await FamilyCloud.signOut();else render()}};
 if(view==='salary'&&m.role!=='owner')view='today';
 ({today:renderToday,tasks:renderTasks,requests:renderRequests,points:renderPoints,shopping:renderShopping,events:renderEvents,mail:renderMail,profile:renderProfile,archive:renderArchive,salary:renderSalary,settings:renderSettings}[view]||renderToday)(m);
}
function empty(t){return `<p class="muted">${t}</p>`}
function renderToday(m){const d=FamilyCore.todayItems(state,m,todayStr());const bdays=FamilyCore.upcomingBirthdays(state.members,m,todayStr(),30);const dueAlerts=FamilyCore.taskDueAlerts(state.tasks,m,todayStr());$('#body').innerHTML=`<div class="grid">
 <section class="card"><h3>تنبيهات مهامي</h3><div class="big">${dueAlerts.length||'--'}</div>${dueAlerts.map(t=>`<p>🔔 ${esc(t.title)} — ${esc(t.label)} • الموعد: ${esc(t.dueDate)}${t.points?' • النقاط: '+esc(t.points):''}</p>`).join('')||empty('لا مهام موعدها اليوم أو غدًا أو متأخرة.')}</section>
 <section class="card"><h3>مهام اليوم</h3><div class="big">${d.tasks.length||'--'}</div>${d.tasks.map(t=>`<p>${esc(t.title)} — ${esc(memberName(t.assigneeId))}</p>`).join('')||empty('لا مهام اليوم.')}</section>
 <section class="card"><h3>طلبات لم تُشترَ</h3><div class="big">${d.shopping.length||'--'}</div>${d.shopping.slice(0,5).map(x=>`<p>${esc(x.name)}</p>`).join('')||empty('لا طلبات معلقة.')}</section>
 <section class="card"><h3>أعياد ميلاد قادمة</h3><div class="big">${bdays.length||'--'}</div>${bdays.map(b=>`<p>🎂 ${esc(b.name)} — ${b.daysUntil===0?'اليوم':b.daysUntil===1?'غدًا':'بعد '+b.daysUntil+' يوم'} (${esc(b.date)})، يتم ${b.turningAge} سنة</p>`).join('')||empty('لا أعياد ميلاد خلال 30 يومًا.')}</section>
 ${m.role==='owner'?(()=>{const c=FamilyCore.salaryCountdown(new Date());const mk=todayStr().slice(0,7);const tot=FamilyCore.salaryTotals(state.salary,mk);return `<section class="card"><h3>عدّاد نزول الراتب</h3><div class="big">${c.isToday?'اليوم':c.days+' يوم و'+c.hours+' ساعة'}</div><p>موعد الراتب القادم: ${esc(c.date)} (27 من كل شهر، وإن صادف الجمعة فـ26 وإن صادف السبت فـ28).</p><p>صافي الراتب الشهري: ${tot&&tot.netSalary!==null?esc(tot.netSalary.toLocaleString('ar-SA'))+' ريال':'-- أدخله من تبويب راتبي'}</p></section>`})():''}
 ${(()=>{const pend=state.requests.filter(r=>FamilyCore.visibleRequest(m,r)&&r.status==='pending');const mk=todayStr().slice(0,7);const myPts=FamilyCore.isChild(m)?FamilyCore.taskPointsInMonth(state.tasks,m.id,mk):null;const bs=FamilyCore.isParent(m)?FamilyCore.budgetSummary(state,mk):null;const wa=FamilyCore.isParent(m)?FamilyCore.wifeAllowanceSummary(state,todayStr()):null;return `<section class="card"><h3>طلبات الأبناء بانتظار الاعتماد</h3><div class="big">${pend.length||'--'}</div>${pend.slice(0,5).map(r=>`<p>${esc(r.title)} — ${esc(memberName(r.createdBy))} • ${r.costType==='paid'?'ذو تكلفة تقديرية '+esc(r.estimatedCost)+' ريال':'بلا تكلفة'}</p>`).join('')||empty('لا طلبات بانتظار الاعتماد.')}</section>
 ${myPts!==null?`<section class="card"><h3>نقاطي هذا الشهر</h3><div class="big">${myPts}</div><p>${state.reward.description?'مكافأة الشهر: '+esc(state.reward.description)+(state.reward.targetPoints?' عند '+esc(state.reward.targetPoints)+' نقطة':''):'لم يحدد الوالدان مكافأة الشهر بعد.'}</p></section>`:''}
 ${bs?`<section class="card"><h3>ميزانية البيت هذا الشهر</h3><div class="big">${bs.remaining===null?'--':esc(bs.remaining.toLocaleString('ar-SA'))+' ريال متبقٍ'}</div><p>الميزانية: ${bs.budget===null?'-- يحددها رب الأسرة من طلبات الأبناء':esc(bs.budget.toLocaleString('ar-SA'))+' ريال'} • المصروف المسجل: ${esc(bs.spent.toLocaleString('ar-SA'))} ريال • معتمد من الأب لم يُشترَ بعد: ${esc(bs.committed.toLocaleString('ar-SA'))} ريال</p></section>
 ${wa?`<section class="card"><h3>مصروف الزوجة — ${wa.period==='weekly'?'أسبوعي':'شهري'}</h3><div class="big">${wa.remaining===null?'--':esc(wa.remaining.toLocaleString('ar-SA'))+' ريال متبقٍ'}</div><p>${esc(wa.range.label)} • المصروف: ${wa.amount===null?'-- يضبطه رب الأسرة من طلبات الأبناء':esc(wa.amount.toLocaleString('ar-SA'))+' ريال'} • دعم وتحويلات أُضيفت: ${esc(wa.credits.toLocaleString('ar-SA'))} ريال • أُرجع للزوج: ${esc(wa.returns.toLocaleString('ar-SA'))} ريال • صُرف منه: ${esc(wa.spent.toLocaleString('ar-SA'))} ريال (مقاضي بيت ${esc(wa.wifeSpend.toLocaleString('ar-SA'))} وطلبات أبناء اعتمدتها الأم ${esc(wa.childRequestSpent.toLocaleString('ar-SA'))}) • معتمد منها لم يُشترَ بعد: ${esc(wa.committed.toLocaleString('ar-SA'))} ريال</p></section>`:''}`:''}`})()}
 <section class="card"><h3>مواعيد اليوم</h3><div class="big">${d.events.length||'--'}</div>${d.events.map(e=>`<p>${esc(e.title)} ${esc(e.time||'')}</p>`).join('')||empty('لا مواعيد اليوم.')}</section></div>`}
function itemActions(kind,id,status){return `<div class="row"><button data-act="toggle" data-kind="${kind}" data-id="${id}">${status==='done'?'إعادة فتح':'تم الإنجاز'}</button><button data-act="archive" data-kind="${kind}" data-id="${id}">أرشفة</button></div>`}
function bindActions(){document.querySelectorAll('[data-act]').forEach(b=>b.onclick=async()=>{const list=state[b.dataset.kind],x=list.find(y=>y.id===b.dataset.id);if(!x)return;
 if(b.dataset.act==='archive'){if(!await confirmBox('أرشفة عنصر','سيختفي «'+(x.title||x.name)+'» من القوائم النشطة ويمكن استعادته من المؤرشف. هل تؤكد؟'))return;x.archived=true;audit('أرشفة '+(x.title||x.name))}
 else if(b.dataset.act==='restore'){if(!await confirmBox('استعادة عنصر','سيعود «'+(x.title||x.name)+'» إلى القوائم النشطة. هل تؤكد؟'))return;x.archived=false;audit('استعادة '+(x.title||x.name))}
 else x.status=x.status==='done'?'new':'done';
 save();notice('تم حفظ التغيير.');render()})}
function taskStatusLabel(t){return {new:'جديدة بانتظار التنفيذ',claimed:'أكّد الابن إنجازها — بانتظار اعتماد أحد الوالدين',approved:'معتمدة'+(t.points?' — '+t.points+' نقطة':''),returned:'أُعيدت للتنفيذ',done:'منجزة'}[t.status]||t.status}
function portalUrl(){return location.origin+location.pathname}
function taskWaText(t){const assignee=state.members.find(x=>x.id===t.assigneeId);const assigner=state.members.find(x=>x.id===t.createdBy);return FamilyCore.taskWhatsappMessage(t,assignee,assigner,portalUrl(),state.members)}
function taskWaLink(t){const assignee=state.members.find(x=>x.id===t.assigneeId);return FamilyCore.whatsappLink(assignee,taskWaText(t))}
function taskWhatsAppBox(){if(!lastTaskWhatsApp)return'';return `<section class="card"><h4>تنبيه واتساب للمكلف جاهز</h4><p class="muted">انسخ الرسالة أو افتح واتساب برقم ${esc(lastTaskWhatsApp.assigneeName)} ثم أرسلها بنفسك. لا إرسال تلقائي من البوابة، وأُضيف للمكلف أيضًا تنبيه بريد داخلي داخل البوابة.</p><textarea id="taskWaText" rows="7" readonly>${esc(lastTaskWhatsApp.text)}</textarea><div class="row"><button id="copyTaskWa" class="primary">نسخ رسالة واتساب للمكلف</button>${lastTaskWhatsApp.link?`<a class="wa-link" href="${esc(lastTaskWhatsApp.link)}" target="_blank" rel="noopener">فتح واتساب للمكلف</a>`:'<span class="muted">لا رقم جوال صحيح للمكلف، فانسخ الرسالة وأرسلها بنفسك.</span>'}</div></section>`}
function bindTaskWhatsApp(m){const b=$('#copyTaskWa');if(b)b.onclick=async()=>notice(await copyText(lastTaskWhatsApp.text)?'نُسخت رسالة واتساب. الصقها للمكلف وأرسلها بنفسك.':'تعذر النسخ التلقائي. حدّد نص الرسالة وانسخه يدويًا.');
 document.querySelectorAll('[data-task-wa-copy]').forEach(btn=>btn.onclick=async()=>{const t=state.tasks.find(x=>x.id===btn.dataset.taskWaCopy);if(!t)return;const assignee=state.members.find(x=>x.id===t.assigneeId);lastTaskWhatsApp={taskId:t.id,assigneeName:memberName(t.assigneeId),text:taskWaText(t),link:taskWaLink(t)};notice(await copyText(lastTaskWhatsApp.text)?'نُسخت رسالة واتساب لـ'+memberName(t.assigneeId)+'. أرسلها بنفسك؛ لا إرسال تلقائي.':'تعذر النسخ التلقائي. الرسالة ظاهرة أعلى القائمة لنسخها يدويًا.');render()})}
function renderTasks(m){const list=state.tasks.filter(t=>FamilyCore.visibleTask(m,t,state.settings));const canAdd=FamilyCore.canAssignTask(m);const children=state.members.filter(x=>FamilyCore.isChild(x));
 const assignees=canAdd?state.members:[];
 $('#body').innerHTML=`<section class="card"><h3>مهام الأبناء والمشاوير</h3><p class="muted">المهام تصدر من الأب أو الأم فقط، وتُصنّف بحسب عمر الابن المحسوب من تاريخ ميلاده. يؤكد الابن إنجاز مهمته، ولا تُحتسب نقاطها إلا بعد اعتماد أحد الوالدين. عند التكليف يصل المكلف تنبيه بريد داخلي وعدّاد داخل البوابة وتنبيه قبل الموعد، ويظهر للمكلِّف زر نسخ رسالة واتساب وزر فتح واتساب برقم المكلف ليرسلها بنفسه؛ لا إرسال تلقائي.</p>
 ${canAdd?`<form id="add"><label>المهمة أو المشوار<input id="title" required></label><label>المسؤول<select id="assignee">${assignees.map(x=>{const band=FamilyCore.isChild(x)?FamilyCore.ageBand(x.birthDate,todayStr()):null;return `<option value="${x.id}">${esc(displayName(x))}${band?' — '+esc(band.label):FamilyCore.isChild(x)?' — أدخل تاريخ ميلاده لتصنيف العمر':''}</option>`}).join('')}</select></label><p id="bandHint" class="muted"></p><label>الموعد<input id="due" type="date" required></label><label>النقاط عند الاعتماد (للابن أو الابنة)<input id="points" type="number" min="0" step="1" inputmode="numeric"></label><label>ملاحظة<textarea id="note"></textarea></label><button class="primary">تكليف بالمهمة</button></form>`:empty('تكليف المهام من الأب أو الأم فقط. مهامك المسندة إليك تظهر أدناه، أكّد إنجازها بعد تنفيذها.')}</section>${taskWhatsAppBox()}${(()=>{const dueAlerts=FamilyCore.taskDueAlerts(state.tasks,m,todayStr());return dueAlerts.length?`<section class="card"><h3>تنبيه قبل الموعد — مهامي</h3>${dueAlerts.map(t=>`<p>🔔 ${esc(t.title)} — ${esc(t.label)} • الموعد: ${esc(t.dueDate)}</p>`).join('')}</section>`:''})()}
 <section class="card">${list.map(t=>{const assignee=state.members.find(x=>x.id===t.assigneeId);const band=assignee&&FamilyCore.isChild(assignee)?FamilyCore.ageBand(assignee.birthDate,todayStr()):null;return `<article class="item"><h4>${esc(t.title)}</h4><p>المسؤول: ${esc(memberName(t.assigneeId))}${band?' • فئة العمر: '+esc(band.label):''} • الموعد: ${esc(t.dueDate)} • الحالة: ${esc(taskStatusLabel(t))}${t.points?' • النقاط: '+esc(t.points):''}</p><p>كلّفها: ${esc(memberName(t.createdBy))}${t.approvedBy?' • اعتمدها: '+esc(memberName(t.approvedBy))+' في '+esc(t.approvedDate||''):''}</p>${t.note?`<p>${esc(t.note)}</p>`:''}
 <div class="row">${FamilyCore.canClaimTask(m,t)?`<button data-task-claim="${t.id}" class="primary">أكّدت إنجازها</button>`:''}${FamilyCore.canApproveTask(m,t)?`<button data-task-approve="${t.id}" class="primary">اعتماد الإنجاز واحتساب النقاط</button><button data-task-return="${t.id}">إعادة للتنفيذ</button>`:''}${FamilyCore.isParent(m)&&(t.status==='new'||t.status==='returned')?`<button data-task-wa-copy="${t.id}">نسخ رسالة واتساب للمكلف</button>${taskWaLink(t)?`<a class="wa-link" href="${esc(taskWaLink(t))}" target="_blank" rel="noopener">فتح واتساب للمكلف</a>`:''}`:''}${FamilyCore.isParent(m)?`<button data-act="archive" data-kind="tasks" data-id="${t.id}">أرشفة</button>`:''}</div></article>`}).join('')||empty('لا مهام بعد.'+(canAdd?' كلّف أول مهمة من النموذج أعلاه.':''))}</section>`;bindActions();bindTaskWhatsApp(m);
 document.querySelectorAll('[data-task-claim]').forEach(b=>b.onclick=()=>{const t=state.tasks.find(x=>x.id===b.dataset.taskClaim);if(!FamilyCore.canClaimTask(m,t))return;t.status='claimed';t.claimedDate=todayStr();audit('تأكيد ابن إنجاز مهمة');save();notice('أُرسل تأكيد الإنجاز. تُحتسب نقاطك بعد اعتماد الأب أو الأم.');render()});
 document.querySelectorAll('[data-task-approve]').forEach(b=>b.onclick=async()=>{const t=state.tasks.find(x=>x.id===b.dataset.taskApprove);if(!FamilyCore.canApproveTask(m,t))return;if(!await confirmBox('اعتماد إنجاز مهمة','ستُعتمد مهمة «'+t.title+'» لـ'+memberName(t.assigneeId)+(t.points?' وتُحتسب له '+t.points+' نقطة في هذا الشهر':'')+'. هل تؤكد؟'))return;t.status='approved';t.approvedBy=m.id;t.approvedDate=todayStr();audit('اعتماد والد إنجاز مهمة واحتساب نقاطها');save();notice('اعتُمد الإنجاز'+(t.points?' واحتُسبت '+t.points+' نقطة.':'.'));render()});
 document.querySelectorAll('[data-task-return]').forEach(b=>b.onclick=async()=>{const t=state.tasks.find(x=>x.id===b.dataset.taskReturn);if(!FamilyCore.canApproveTask(m,t))return;if(!await confirmBox('إعادة مهمة للتنفيذ','ستعود «'+t.title+'» إلى '+memberName(t.assigneeId)+' دون احتساب نقاط. هل تؤكد؟'))return;t.status='returned';audit('إعادة والد مهمة للتنفيذ');save();notice('أُعيدت المهمة للتنفيذ.');render()});
 const f=$('#add');if(f){const hint=()=>{const x=state.members.find(y=>y.id===$('#assignee').value);const band=x&&FamilyCore.isChild(x)?FamilyCore.ageBand(x.birthDate,todayStr()):null;$('#bandHint').textContent=band?('فئة عمر '+displayName(x)+': '+band.label+' — أمثلة مناسبة: '+band.examples+' — نقاط مقترحة: '+band.suggestedPoints):(x&&FamilyCore.isChild(x)?'أدخل تاريخ ميلاد '+displayName(x)+' من إعدادات العائلة لتصنيف مهامه بحسب عمره.':'');if(band&&!$('#points').value)$('#points').value=band.suggestedPoints};$('#assignee').onchange=()=>{$('#points').value='';hint()};hint();
 f.onsubmit=e=>{e.preventDefault();const assignee=state.members.find(x=>x.id===$('#assignee').value);const pts=$('#points').value.trim()===''?null:Number($('#points').value);if(pts!==null&&(!isFinite(pts)||pts<0))return notice('النقاط يجب أن تكون صفرًا أو أكثر.');const band=assignee&&FamilyCore.isChild(assignee)?FamilyCore.ageBand(assignee.birthDate,todayStr()):null;const task={id:uid(),title:$('#title').value.trim(),assigneeId:$('#assignee').value,dueDate:$('#due').value,note:$('#note').value.trim(),points:assignee&&FamilyCore.isChild(assignee)?(pts??(band?band.suggestedPoints:0)):null,ageBand:band?band.id:null,status:'new',createdBy:m.id,archived:false,createdAt:new Date().toISOString()};state.tasks.push(task);
 if(assignee&&assignee.id!==m.id){const mail=FamilyCore.taskAssignmentMail(task,m,assignee,state.members);state.messages.push({id:uid(),fromId:m.id,toIds:[assignee.id],group:false,subject:mail.subject,body:mail.body,readBy:[m.id],archivedBy:[],createdAt:new Date().toISOString(),taskId:task.id});}
 lastTaskWhatsApp={taskId:task.id,assigneeName:memberName(task.assigneeId),text:taskWaText(task),link:taskWaLink(task)};
 audit('تكليف والد بمهمة وتنبيه المكلف بالبريد الداخلي');save();notice('كُلّف '+memberName(task.assigneeId)+' بالمهمة، وأُضيف له تنبيه بريد داخلي. انسخ رسالة واتساب أو افتح واتساب وأرسلها بنفسك؛ لا إرسال تلقائي.');render()}}}
function requestStatusLabel(r){const src=r.costType==='paid'?FamilyCore.fundingSourceLabel(FamilyCore.requestFundingSource(r,state.members)):'';return {pending:'بانتظار اعتماد الأب أو الأم',approved:r.costType==='paid'?'معتمد — بانتظار الشراء، ويُصرف من '+src:'معتمد',rejected:'مرفوض'+(r.decisionNote?' — '+r.decisionNote:''),purchased:'تم شراؤه وخُصم من '+src,done:'منجز'}[r.status]||r.status}
function fundingSourceText(r){if(r.costType!=='paid')return 'بلا تكلفة — لا خصم';if(r.status==='pending')return 'مصدر الصرف يحدده من يعتمد: اعتماد الأم من مصروفها، واعتماد الأب من راتبه وميزانية البيت';if(r.status==='rejected')return 'لا خصم';return 'مصدر الصرف: '+FamilyCore.fundingSourceLabel(FamilyCore.requestFundingSource(r,state.members))+(r.decidedBy?' — اعتمده '+memberName(r.decidedBy):'')}
function wifeSupportStatusLabel(r){return {pending:'بانتظار اعتماد الزوج',approved:'معتمد — بيد الزوجة للصرف منه وإرجاع ما تبقى',rejected:'مرفوض من الزوج',settled:'مغلق — صُرف أو أُرجع كاملًا'}[r.status]||r.status}
function notifyMember(from,toId,subject,body){if(!toId||toId===from.id)return;state.messages.push({id:uid(),fromId:from.id,toIds:[toId],group:false,subject,body,readBy:[from.id],archivedBy:[],createdAt:new Date().toISOString()})}
function renderRequests(m){const list=state.requests.filter(r=>FamilyCore.visibleRequest(m,r)).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));const parents=state.members.filter(x=>FamilyCore.isParent(x));const mk=todayStr().slice(0,7);const bs=FamilyCore.budgetSummary(state,mk);const wa=FamilyCore.wifeAllowanceSummary(state,todayStr());const canRaise=FamilyCore.isChild(m);const supportList=[...(state.wifeSupportRequests||[])].filter(r=>!r.archived).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));const openSupports=supportList.filter(r=>r.status==='approved'&&FamilyCore.wifeSupportSummary(state,r).outstanding>0);const ledger=FamilyCore.wifeAllowanceLedger(state);const wifeMember=state.members.find(x=>x.role==='wife');const ownerMember=state.members.find(x=>x.role==='owner');
 $('#body').innerHTML=`
 ${FamilyCore.isParent(m)?`<section class="card"><h3>ميزانية البيت — شهر ${esc(mk)}</h3><div class="big">${bs.remaining===null?'--':esc(bs.remaining.toLocaleString('ar-SA'))+' ريال متبقٍ'}</div><p>الميزانية: ${bs.budget===null?'-- لم تُحدد بعد':esc(bs.budget.toLocaleString('ar-SA'))+' ريال'} • المصروف المسجل: ${esc(bs.spent.toLocaleString('ar-SA'))} ريال • طلبات معتمدة لم تُشترَ بعد: ${esc(bs.committed.toLocaleString('ar-SA'))} ريال${bs.remainingAfterCommitted!==null?' • المتبقي بعد شرائها: '+esc(bs.remainingAfterCommitted.toLocaleString('ar-SA'))+' ريال':''}</p>
 ${m.role==='owner'?`<form id="budgetForm"><label>ميزانية البيت الشهرية (ريال)<input id="budgetMonthly" type="number" min="0" step="0.01" inputmode="decimal" value="${state.budget.monthly??''}"></label><button class="primary">حفظ الميزانية</button></form>`:empty('يحدد رب الأسرة ميزانية البيت الشهرية، ويُخصم منها طلب الأبناء الذي يعتمده الأب ويُشترى، فيُصرف من راتبه.')}
 ${state.expenses.filter(e=>!e.archived&&FamilyCore.monthKeyOf(e.date)===mk).map(e=>`<p>مصروف: ${esc(e.title)} — ${esc(Number(e.amount).toLocaleString('ar-SA'))} ريال • ${esc(e.date)} • طلبه ${esc(memberName(e.requestedBy))} • مصدر الصرف: ${esc(FamilyCore.fundingSourceLabel(FamilyCore.expenseFundingSource(e)))}</p>`).join('')||empty('لا مصروفات مسجلة من طلبات الأبناء هذا الشهر.')}</section>
 <section class="card"><h3>مصروف الزوجة ورصيدها — ${wa.period==='weekly'?'أسبوعي':'شهري'}</h3><div class="big">${wa.remaining===null?'--':esc(wa.remaining.toLocaleString('ar-SA'))+' ريال رصيد متبقٍ لدى الزوجة'}</div><p>${esc(wa.range.label)} • المصروف الأساسي: ${wa.amount===null?'-- لم يُضبط بعد':esc(wa.amount.toLocaleString('ar-SA'))+' ريال'} • دعم معتمد أُضيف: ${esc(wa.supportCredits.toLocaleString('ar-SA'))} ريال • تحويلات دعم من الزوج: ${esc(wa.topUps.toLocaleString('ar-SA'))} ريال • أُرجع للزوج من متبقي الدعم: ${esc(wa.returns.toLocaleString('ar-SA'))} ريال • صُرف من رصيدها: ${esc(wa.spent.toLocaleString('ar-SA'))} ريال (مقاضي بيت سجلتها بنفسها ${esc(wa.wifeSpend.toLocaleString('ar-SA'))} وطلبات أبناء اعتمدتها ${esc(wa.childRequestSpent.toLocaleString('ar-SA'))}) • طلبات اعتمدتها الأم ولم تُشترَ بعد: ${esc(wa.committed.toLocaleString('ar-SA'))} ريال${wa.remainingAfterCommitted!==null?' • المتبقي بعد شرائها: '+esc(wa.remainingAfterCommitted.toLocaleString('ar-SA'))+' ريال':''}</p><p class="muted">قد تصرف الزوجة من مصروفها على مقاضي البيت من حسابها فيُخصم من رصيدها، أو ترفع للزوج طلب دعم مالي تقديري فيعتمده أو يرفضه؛ عند الاعتماد يزيد رصيدها بمبلغ الدعم، وتسجل صرفها منه وترجع ما تبقى إن زاد فيُخصم من رصيدها ويعاد للزوج. الزوج يطلع على رصيدها المتبقي ويمكنه دعمه بتحويل مبلغ لها. طلب الابن إن اعتمدته الأم خُصم من مصروفها، وإن اعتمده الأب صُرف من راتبه وميزانية البيت.</p>
 ${m.role==='owner'?`<form id="wifeAllowanceForm"><label>مبلغ مصروف الزوجة (ريال)<input id="wifeAllowanceAmount" type="number" min="0" step="0.01" inputmode="decimal" value="${state.wifeAllowance.amount??''}"></label><label>فترة المصروف<select id="wifeAllowancePeriod"><option value="weekly" ${state.wifeAllowance.period==='weekly'?'selected':''}>أسبوعي</option><option value="monthly" ${state.wifeAllowance.period!=='weekly'?'selected':''}>شهري</option></select></label><button class="primary">حفظ مصروف الزوجة</button></form>
 <form id="wifeTopUpForm"><h4>دعم رصيد الزوجة بتحويل مبلغ لها</h4><label>مبلغ التحويل (ريال)<input id="wifeTopUpAmount" type="number" min="0.01" step="0.01" inputmode="decimal" required></label><label>سبب التحويل<input id="wifeTopUpReason" placeholder="مثال: دعم مقاضي البيت"></label><button class="primary">تحويل الدعم إلى رصيد الزوجة</button></form>`:''}
 ${m.role==='wife'?`<form id="wifeSpendForm"><h4>تسجيل صرف من مصروفي على مقاضي البيت</h4><label>ما اشتريتِه<input id="wifeSpendTitle" required placeholder="مثال: مقاضي بيت أسبوعية"></label><label>المبلغ المصروف (ريال)<input id="wifeSpendAmount" type="number" min="0.01" step="0.01" inputmode="decimal" required></label><label>يُصرف من<select id="wifeSpendSource"><option value="">مصروفي ورصيدي العام</option>${openSupports.map(r=>`<option value="${r.id}">دعم معتمد: ${esc(r.reason)} — بقي منه ${esc(FamilyCore.wifeSupportSummary(state,r).outstanding.toLocaleString('ar-SA'))} ريال</option>`).join('')}</select></label><button class="primary">تسجيل الصرف وخصمه من رصيدي</button></form>
 <form id="wifeSupportForm"><h4>طلب دعم مالي تقديري من الزوج</h4><label>سبب الدعم<input id="wifeSupportReason" required placeholder="مثال: مقاضي بيت إضافية هذا الأسبوع"></label><label>المبلغ التقديري المطلوب (ريال)<input id="wifeSupportAmount" type="number" min="0.01" step="0.01" inputmode="decimal" required></label><button class="primary">رفع طلب الدعم إلى الزوج</button></form>`:''}
 <h4>طلبات دعم الزوجة</h4>${supportList.map(r=>{const ss=FamilyCore.wifeSupportSummary(state,r);return `<article class="item"><p><strong>${esc(r.reason)}</strong> • مبلغ تقديري: ${esc(Number(r.estimatedAmount).toLocaleString('ar-SA'))} ريال • الحالة: ${esc(wifeSupportStatusLabel(r))} • رُفع في ${esc(String(r.createdAt||'').slice(0,10))}${r.decidedDate?' • حُسم في '+esc(r.decidedDate):''}</p>${r.status==='approved'||r.status==='settled'?`<p>المعتمد: ${esc(ss.approvedAmount.toLocaleString('ar-SA'))} ريال • صُرف منه: ${esc(ss.spent.toLocaleString('ar-SA'))} ريال • أُرجع للزوج: ${esc(ss.returned.toLocaleString('ar-SA'))} ريال • بقي بيد الزوجة: ${esc(ss.outstanding.toLocaleString('ar-SA'))} ريال</p>`:''}
 ${FamilyCore.canDecideWifeSupport(m,r)?`<div class="row"><button data-support-approve="${r.id}" class="primary">اعتماد الدعم وإضافته لرصيدها</button><button data-support-reject="${r.id}">رفض طلب الدعم</button></div>`:''}
 ${FamilyCore.canReturnWifeSupport(state,m,r)?`<form data-support-return="${r.id}"><label>مبلغ متبقي الدعم المرجع إلى الزوج (ريال)<input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" value="${esc(ss.outstanding)}" required></label><button class="primary">إرجاع المتبقي إلى الزوج وخصمه من رصيدي</button></form>`:''}</article>`}).join('')||empty('لا طلبات دعم بعد. ترفعها الزوجة من حسابها بسبب ومبلغ تقديري، فيعتمدها الزوج أو يرفضها.')}
 <h4>سجل حركات مصروف الزوجة كاملًا</h4>${ledger.map(x=>`<p>${esc(x.date)} • ${esc(x.label)}${x.title?' — '+esc(x.title):''} • <strong>${x.signedAmount>0?'+':''}${esc(x.signedAmount.toLocaleString('ar-SA'))} ريال</strong> • سجلها ${esc(memberName(x.createdBy))}</p>`).join('')||empty('لا حركات بعد على مصروف الزوجة.')}</section>`:''}
 <section class="card"><h3>طلبات الأبناء</h3><p class="muted">طلب خاص يراه صاحب الطلب والوالد المرفوع إليه، وطلب عام للبيت يراه الجميع ويدخل قائمة المقاضي عند اعتماده. الطلب ذو التكلفة لا يُشترى إلا بعد اعتماد الأب أو الأم: إن اعتمدته الأم خُصم عند شرائه من مصروفها الأسبوعي أو الشهري، وإن اعتمده الأب صُرف من راتبه وميزانية البيت.</p>
 ${canRaise?`<form id="raise"><label>الطلب<input id="rTitle" required></label><label>نوع الطلب<select id="rScope"><option value="private">خاص بي</option><option value="general">عام للبيت</option></select></label><label>التكلفة<select id="rCostType"><option value="paid">ذو تكلفة مادية</option><option value="free">لا يكلف ماديًا</option></select></label><label>التكلفة التقديرية (ريال)<input id="rCost" type="number" min="0" step="0.01" inputmode="decimal"></label><label>السبب<textarea id="rReason"></textarea></label><label>الأولوية<select id="rPriority"><option>عادية</option><option>مهمة</option><option>عاجلة</option></select></label><label>أرفع الطلب إلى<select id="rTo"><option value="both">الأب والأم معًا</option>${parents.map(x=>`<option value="${x.id}">${esc(displayName(x))} — ${x.role==='owner'?'الأب':'الأم'}</option>`).join('')}</select></label><button class="primary">رفع الطلب</button></form>`:empty('رفع الطلبات من حساب الابن أو الابنة إلى الأب أو الأم أو كليهما. طلباتهم تظهر أدناه للاعتماد أو الرفض.')}</section>
 <section class="card">${list.map(r=>`<article class="item"><h4>${esc(r.title)}</h4><p>${r.scope==='general'?'طلب عام للبيت':'طلب خاص'} • ${r.costType==='paid'?'ذو تكلفة تقديرية '+esc(Number(r.estimatedCost).toLocaleString('ar-SA'))+' ريال':'بلا تكلفة'} • الأولوية: ${esc(r.priority||'عادية')}</p><p>طلبه: ${esc(memberName(r.createdBy))} • مرفوع إلى: ${(r.toParentIds||[]).map(id=>esc(memberName(id))).join(' و')} • الحالة: ${esc(requestStatusLabel(r))}</p>${r.reason?`<p>السبب: ${esc(r.reason)}</p>`:''}<p>${esc(fundingSourceText(r))}</p>${r.actualCost!==null&&r.actualCost!==undefined?`<p>التكلفة الفعلية المسجلة مصروفًا: ${esc(Number(r.actualCost).toLocaleString('ar-SA'))} ريال في ${esc(r.purchasedDate||'')}</p>`:''}
 ${FamilyCore.canDecideRequest(m,r)?`<div class="row"><button data-req-approve="${r.id}" class="primary">اعتماد الطلب</button><button data-req-reject="${r.id}">رفض</button></div>`:''}
 ${FamilyCore.canPurchaseRequest(m,r)?`<form data-req-buy="${r.id}"><label>التكلفة الفعلية عند الشراء (ريال)<input name="actual" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(r.estimatedCost)}" required></label><button class="primary">تم الشراء — سجّله واخصمه من ${esc(FamilyCore.fundingSourceLabel(FamilyCore.requestFundingSource(r,state.members)))}</button></form>`:''}
 ${FamilyCore.isParent(m)&&r.costType==='free'&&r.status==='approved'?`<div class="row"><button data-req-done="${r.id}" class="primary">تعليم كمنجز</button></div>`:''}
 </article>`).join('')||empty('لا طلبات بعد.')}</section>`;
 const bf=$('#budgetForm');if(bf)bf.onsubmit=async e=>{e.preventDefault();const v=$('#budgetMonthly').value.trim();const amount=v===''?null:Number(v);if(amount!==null&&(!isFinite(amount)||amount<0))return notice('أدخل ميزانية صحيحة لا تقل عن صفر، أو اتركها فارغة.');if(!await confirmBox('حفظ ميزانية البيت','ستتحدث ميزانية البيت الشهرية ويعاد حساب المتبقي فورًا. هل تؤكد؟'))return;state.budget.monthly=amount;audit('تحديد رب الأسرة ميزانية البيت');save();notice('حُفظت ميزانية البيت.');render()};
 const wf=$('#wifeAllowanceForm');if(wf)wf.onsubmit=async e=>{e.preventDefault();if(!FamilyCore.canSetWifeAllowance(m))return notice('ضبط مصروف الزوجة بيد رب الأسرة فقط.');const v=$('#wifeAllowanceAmount').value.trim();const amount=v===''?null:Number(v);const period=$('#wifeAllowancePeriod').value;if(!FamilyCore.validWifeAllowance(amount,period))return notice('أدخل مبلغ مصروف صحيحًا لا يقل عن صفر وفترة أسبوعية أو شهرية، أو اترك المبلغ فارغًا.');if(!await confirmBox('حفظ مصروف الزوجة','سيصبح مصروف الزوجة '+(amount===null?'غير مضبوط':amount+' ريال '+(period==='weekly'?'أسبوعيًا':'شهريًا'))+' ويعاد حساب رصيدها والمتبقي فورًا. طلبات الأبناء التي تعتمدها الأم وتُشترى تُخصم من مصروفها. هل تؤكد؟'))return;state.wifeAllowance={amount,period};audit('ضبط رب الأسرة مصروف الزوجة '+(period==='weekly'?'الأسبوعي':'الشهري'));save();notice('حُفظ مصروف الزوجة.');render()};
 const tf=$('#wifeTopUpForm');if(tf)tf.onsubmit=async e=>{e.preventDefault();if(!FamilyCore.canTopUpWifeAllowance(m))return notice('دعم رصيد الزوجة بتحويل بيد رب الأسرة فقط.');const amount=Number($('#wifeTopUpAmount').value);const reason=$('#wifeTopUpReason').value.trim();if(!FamilyCore.validMoneyAmount(amount))return notice('أدخل مبلغ تحويل أكبر من صفر.');const wa2=FamilyCore.wifeAllowanceSummary(state,todayStr());if(!await confirmBox('دعم رصيد الزوجة بتحويل','ستحوّل '+amount+' ريال إلى رصيد الزوجة'+(reason?' بسبب: '+reason:'')+'، فيزيد رصيدها المتبقي'+(wa2.remaining===null?' (مصروفها الأساسي غير مضبوط بعد، وسيظهر التحويل في سجل حركاتها)':' من '+wa2.remaining+' إلى '+(wa2.remaining+amount)+' ريال')+'. هل تؤكد التحويل؟'))return;state.wifeAllowanceMovements.push({id:uid(),type:'ownerTopUp',amount,title:reason||'دعم رصيد الزوجة',date:todayStr(),createdBy:m.id,archived:false});notifyMember(m,wifeMember&&wifeMember.id,'دعم رصيدك بتحويل من الزوج','حوّل الزوج '+amount+' ريال إلى رصيد مصروفك'+(reason?' بسبب: '+reason:'')+'. افتحي طلبات الأبناء لرؤية رصيدك وسجل حركاتك.');audit('دعم رب الأسرة رصيد الزوجة بتحويل مبلغ لها');save();notice('أُضيف التحويل إلى رصيد الزوجة وسجل حركاتها.');render()};
 const sf=$('#wifeSpendForm');if(sf)sf.onsubmit=async e=>{e.preventDefault();if(!FamilyCore.canRecordWifeSpend(m))return notice('تسجيل الصرف من مصروف الزوجة من حسابها فقط.');const title=$('#wifeSpendTitle').value.trim();const amount=Number($('#wifeSpendAmount').value);const supportRequestId=$('#wifeSpendSource').value||null;if(!FamilyCore.validWifeSpend(state,{title,amount,supportRequestId}))return notice(supportRequestId?'أدخل ما اشتريتِه ومبلغًا أكبر من صفر لا يتجاوز بقي الدعم المعتمد المختار.':'أدخل ما اشتريتِه ومبلغًا أكبر من صفر.');const wa2=FamilyCore.wifeAllowanceSummary(state,todayStr());const warn=wa2.remaining===null?' مصروفك الأساسي غير مضبوط بعد، وسيظهر الصرف في سجل حركاتك ويخصم عند ضبطه.':amount>wa2.remaining?' تنبيه: المبلغ أكبر من رصيدك المتبقي ('+wa2.remaining+' ريال) وسيصبح المتبقي سالبًا.':' سيصبح رصيدك المتبقي '+(wa2.remaining-amount)+' ريال.';if(!await confirmBox('تسجيل صرف من مصروفك على مقاضي البيت','سيُسجل صرف «'+title+'» بمبلغ '+amount+' ريال من '+(supportRequestId?'الدعم المعتمد المختار':'مصروفك ورصيدك العام')+' ويُخصم من رصيدك.'+warn+' هل تؤكدين؟'))return;state.wifeAllowanceMovements.push({id:uid(),type:'wifeSpend',amount,title,date:todayStr(),createdBy:m.id,supportRequestId,archived:false});if(supportRequestId){const r=state.wifeSupportRequests.find(x=>x.id===supportRequestId);if(r&&FamilyCore.wifeSupportSummary(state,r).outstanding===0)r.status='settled'}audit('تسجيل الزوجة صرفًا من مصروفها على مقاضي البيت');save();notice('سُجل الصرف وخُصم من رصيدك.');render()};
 const wf2=$('#wifeSupportForm');if(wf2)wf2.onsubmit=async e=>{e.preventDefault();if(!FamilyCore.canRequestWifeSupport(m))return notice('طلب الدعم المالي من حساب الزوجة فقط.');const req={id:uid(),reason:$('#wifeSupportReason').value.trim(),estimatedAmount:Number($('#wifeSupportAmount').value),status:'pending',createdBy:m.id,archived:false,createdAt:new Date().toISOString()};if(!FamilyCore.validWifeSupportRequest(req))return notice('أدخل سبب الدعم ومبلغًا تقديريًا أكبر من صفر.');if(!await confirmBox('رفع طلب دعم مالي تقديري إلى الزوج','سيُرفع طلب دعم بمبلغ تقديري '+req.estimatedAmount+' ريال بسبب: '+req.reason+'. إن اعتمده الزوج زاد رصيدك بالمبلغ، وتسجلين صرفك منه وترجعين ما تبقى إن زاد. هل تؤكدين الرفع؟'))return;state.wifeSupportRequests.push(req);notifyMember(m,ownerMember&&ownerMember.id,'طلب دعم مالي تقديري من الزوجة','طلبت الزوجة دعمًا ماليًا تقديريًا بمبلغ '+req.estimatedAmount+' ريال بسبب: '+req.reason+'. افتح طلبات الأبناء لاعتماده أو رفضه، وسترى رصيدها المتبقي وسجل حركاتها.');audit('رفع الزوجة طلب دعم مالي تقديري إلى الزوج');save();notice('رُفع طلب الدعم إلى الزوج. عند اعتماده يزيد رصيدك بالمبلغ.');render()};
 document.querySelectorAll('[data-support-approve]').forEach(b=>b.onclick=async()=>{const r=state.wifeSupportRequests.find(x=>x.id===b.dataset.supportApprove);if(!FamilyCore.canDecideWifeSupport(m,r))return;const wa2=FamilyCore.wifeAllowanceSummary(state,todayStr());if(!await confirmBox('اعتماد دعم مالي تقديري للزوجة','ستعتمد دعمًا بمبلغ '+r.estimatedAmount+' ريال بسبب: '+r.reason+'، ويُضاف فورًا إلى رصيد الزوجة'+(wa2.remaining===null?' (مصروفها الأساسي غير مضبوط بعد، وسيظهر الدعم في سجل حركاتها)':' فيصبح رصيدها المتبقي '+(wa2.remaining+Number(r.estimatedAmount))+' ريال')+'. تسجل الزوجة صرفها منه وترجع ما تبقى إن زاد. هل تؤكد الاعتماد؟'))return;r.status='approved';r.approvedAmount=Number(r.estimatedAmount);r.decidedBy=m.id;r.decidedDate=todayStr();state.wifeAllowanceMovements.push({id:uid(),type:'supportCredit',amount:Number(r.estimatedAmount),title:r.reason,date:todayStr(),createdBy:m.id,supportRequestId:r.id,archived:false});notifyMember(m,wifeMember&&wifeMember.id,'اعتُمد طلب الدعم المالي','اعتمد الزوج دعمًا بمبلغ '+r.estimatedAmount+' ريال بسبب: '+r.reason+' وأُضيف إلى رصيدك. سجلي صرفك منه من طلبات الأبناء، وأرجعي ما تبقى إن زاد.');audit('اعتماد الزوج دعمًا ماليًا تقديريًا للزوجة وإضافته لرصيدها');save();notice('اعتُمد الدعم وأُضيف إلى رصيد الزوجة.');render()});
 document.querySelectorAll('[data-support-reject]').forEach(b=>b.onclick=async()=>{const r=state.wifeSupportRequests.find(x=>x.id===b.dataset.supportReject);if(!FamilyCore.canDecideWifeSupport(m,r))return;if(!await confirmBox('رفض طلب دعم مالي','سيُرفض طلب دعم الزوجة بمبلغ تقديري '+r.estimatedAmount+' ريال بسبب: '+r.reason+' دون أي إضافة إلى رصيدها. هل تؤكد الرفض؟'))return;r.status='rejected';r.decidedBy=m.id;r.decidedDate=todayStr();notifyMember(m,wifeMember&&wifeMember.id,'رُفض طلب الدعم المالي','رُفض طلب الدعم بمبلغ تقديري '+r.estimatedAmount+' ريال بسبب: '+r.reason+'، ولم يُضف شيء إلى رصيدك.');audit('رفض الزوج طلب دعم مالي تقديري من الزوجة');save();notice('رُفض طلب الدعم دون إضافة إلى رصيد الزوجة.');render()});
 document.querySelectorAll('[data-support-return]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();const r=state.wifeSupportRequests.find(x=>x.id===f.dataset.supportReturn);if(!FamilyCore.canReturnWifeSupport(state,m,r))return;const amount=Number(f.amount.value);if(!FamilyCore.validWifeSupportReturn(state,r,amount))return notice('أدخل مبلغ إرجاع أكبر من صفر لا يتجاوز بقي الدعم المعتمد.');const ss=FamilyCore.wifeSupportSummary(state,r);if(!await confirmBox('إرجاع متبقي الدعم إلى الزوج','ستُرجعين '+amount+' ريال من متبقي دعم «'+r.reason+'» (بقي منه '+ss.outstanding+' ريال) إلى الزوج، ويُخصم المبلغ من رصيدك ويُسجل في حركات مصروفك. هل تؤكدين الإرجاع؟'))return;state.wifeAllowanceMovements.push({id:uid(),type:'supportReturn',amount,title:r.reason,date:todayStr(),createdBy:m.id,supportRequestId:r.id,archived:false});if(FamilyCore.wifeSupportSummary(state,r).outstanding===0)r.status='settled';notifyMember(m,ownerMember&&ownerMember.id,'أُرجع متبقي دعم إلى الزوج','أرجعت الزوجة '+amount+' ريال من متبقي دعم: '+r.reason+'، وخُصم من رصيدها وسُجل في حركات مصروفها.');audit('إرجاع الزوجة متبقي دعم مالي إلى الزوج');save();notice('أُرجع متبقي الدعم إلى الزوج وخُصم من رصيدك.');render()});
 const rf=$('#raise');if(rf)rf.onsubmit=e=>{e.preventDefault();const to=$('#rTo').value;const req={id:uid(),title:$('#rTitle').value.trim(),scope:$('#rScope').value,costType:$('#rCostType').value,estimatedCost:$('#rCostType').value==='paid'?Number($('#rCost').value):null,reason:$('#rReason').value.trim(),priority:$('#rPriority').value,toParentIds:to==='both'?parents.map(x=>x.id):[to],createdBy:m.id,status:'pending',archived:false,createdAt:new Date().toISOString()};if(!FamilyCore.validRequest(req))return notice(req.costType==='paid'?'أدخل عنوان الطلب وتكلفة تقديرية أكبر من صفر.':'أدخل عنوان الطلب.');state.requests.push(req);audit('رفع ابن طلبًا إلى والديه');save();notice('رُفع طلبك إلى '+(to==='both'?'الأب والأم':memberName(to))+'.');render()};
 document.querySelectorAll('[data-req-approve]').forEach(b=>b.onclick=async()=>{const r=state.requests.find(x=>x.id===b.dataset.reqApprove);if(!FamilyCore.canDecideRequest(m,r))return;const src=FamilyCore.fundingSourceForApprover(m);const srcLabel=FamilyCore.fundingSourceLabel(src);if(r.costType==='paid'&&src==='wifeAllowance'){const wa2=FamilyCore.wifeAllowanceSummary(state,todayStr());if(wa2.amount!==null&&Number(r.estimatedCost)>wa2.remaining&&!await confirmBox('تجاوز مصروف الزوجة','التكلفة التقديرية '+r.estimatedCost+' ريال أكبر من المتبقي من مصروفك ('+wa2.remaining+' ريال) في '+wa2.range.label+'. إن اعتمدتِ الطلب واشتري خُصم من مصروفك وأصبح المتبقي سالبًا. هل تؤكدين الاعتماد؟'))return;if(wa2.amount===null&&!await confirmBox('اعتماد طلب من مصروف الأم','لم يضبط رب الأسرة مصروفك بعد. إن اعتمدتِ الطلب واشتري سُجل خصمًا من مصروفك ويظهر أثره عند ضبطه. هل تؤكدين الاعتماد؟'))return}if(!await confirmBox('اعتماد طلب','سيُعتمد طلب «'+r.title+'» لـ'+memberName(r.createdBy)+(r.costType==='paid'?' بتكلفة تقديرية '+r.estimatedCost+' ريال، ومصدر صرفه '+srcLabel+' عند شرائه وتسجيل تكلفته الفعلية':'')+'. هل تؤكد؟'))return;r.status='approved';r.decidedBy=m.id;r.decidedDate=todayStr();r.fundingSource=r.costType==='paid'?src:null;if(r.scope==='general'&&!FamilyCore.duplicateShopping(state.shopping,r.title))state.shopping.push({id:uid(),name:r.title,category:'أخرى',status:'new',createdBy:r.createdBy,archived:false,requestId:r.id});audit('اعتماد والد طلب ابن ومصدر صرفه '+srcLabel);save();notice('اعتُمد الطلب.'+(r.costType==='paid'?' مصدر صرفه: '+srcLabel+'.':'')+(r.scope==='general'?' وأُضيف إلى قائمة المقاضي.':''));render()});
 document.querySelectorAll('[data-req-reject]').forEach(b=>b.onclick=async()=>{const r=state.requests.find(x=>x.id===b.dataset.reqReject);if(!FamilyCore.canDecideRequest(m,r))return;if(!await confirmBox('رفض طلب','سيُرفض طلب «'+r.title+'» لـ'+memberName(r.createdBy)+' دون أي خصم من مصروف الأم أو راتب الأب وميزانية البيت. هل تؤكد؟'))return;r.status='rejected';r.decidedBy=m.id;r.decidedDate=todayStr();audit('رفض والد طلب ابن');save();notice('رُفض الطلب.');render()});
 document.querySelectorAll('[data-req-buy]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();const r=state.requests.find(x=>x.id===f.dataset.reqBuy);if(!FamilyCore.canPurchaseRequest(m,r))return;const actual=Number(f.actual.value);if(!isFinite(actual)||actual<0)return notice('أدخل التكلفة الفعلية صحيحة.');const src=FamilyCore.requestFundingSource(r,state.members);const srcLabel=FamilyCore.fundingSourceLabel(src);if(src==='wifeAllowance'){const wa2=FamilyCore.wifeAllowanceSummary(state,todayStr());if(wa2.amount!==null&&actual>wa2.remaining&&!await confirmBox('تجاوز مصروف الزوجة','التكلفة الفعلية '+actual+' ريال أكبر من المتبقي من مصروف الزوجة ('+wa2.remaining+' ريال) في '+wa2.range.label+'. سيُخصم الشراء من مصروفها ويصبح المتبقي سالبًا. هل تؤكد الشراء؟'))return;if(wa2.amount===null&&!await confirmBox('تسجيل شراء من مصروف الأم','لم يُضبط مصروف الزوجة بعد. سيُسجل الشراء خصمًا من مصروفها ويظهر أثره عند ضبطه. هل تؤكد؟'))return}else{const bs2=FamilyCore.budgetSummary(state,todayStr().slice(0,7));if(bs2.budget!==null&&actual>bs2.remaining&&!await confirmBox('تجاوز ميزانية البيت','التكلفة الفعلية '+actual+' ريال أكبر من المتبقي من ميزانية هذا الشهر ('+bs2.remaining+' ريال). سيُصرف من راتب الأب ويصبح متبقي الميزانية سالبًا. هل تؤكد الشراء؟'))return;if(bs2.budget===null&&!await confirmBox('تسجيل شراء طلب','لم تُحدد ميزانية البيت بعد. سيُسجل المصروف من راتب الأب الآن ويُخصم عند تحديد الميزانية. هل تؤكد؟'))return}r.status='purchased';r.actualCost=actual;r.purchasedDate=todayStr();r.purchasedBy=m.id;r.fundingSource=src;state.expenses.push({id:uid(),title:r.title,amount:actual,date:todayStr(),requestId:r.id,requestedBy:r.createdBy,recordedBy:m.id,approvedBy:r.decidedBy||null,fundingSource:src,archived:false});const shop=state.shopping.find(x=>x.requestId===r.id);if(shop)shop.status='done';audit('شراء طلب معتمد وخصمه من '+srcLabel);save();notice('سُجل الشراء وخُصم من '+srcLabel+'.');render()});
 document.querySelectorAll('[data-req-done]').forEach(b=>b.onclick=()=>{const r=state.requests.find(x=>x.id===b.dataset.reqDone);r.status='done';audit('إنجاز طلب بلا تكلفة');save();notice('عُلّم الطلب كمنجز.');render()})}
function renderPoints(m){const current=todayStr().slice(0,7);if(!pointsMonth)pointsMonth=current;const months=[...new Set([current,...FamilyCore.pointsMonths(state.tasks)])];const children=state.members.filter(x=>FamilyCore.isChild(x)&&(FamilyCore.isParent(m)||x.id===m.id));
 $('#body').innerHTML=`<section class="card"><h3>النقاط والمكافآت الشهرية</h3><p class="muted">نقاط كل مهمة تُحتسب عند اعتماد الأب أو الأم إنجازها، وتُجمع لكل شهر على حدة. يبدأ شهر جديد تلقائيًا دون حذف سجل الأشهر السابقة، ويُكافأ المنجز بمكافأة يحددها الوالدان.</p>
 <label>الشهر<select id="pointsMonth">${months.map(x=>`<option value="${x}" ${x===pointsMonth?'selected':''}>${esc(x)}${x===current?' (الشهر الحالي)':''}</option>`).join('')}</select></label>
 <p>مكافأة الشهر: ${state.reward.description?esc(state.reward.description)+(state.reward.targetPoints?' — عند بلوغ '+esc(state.reward.targetPoints)+' نقطة':''):'-- لم يحددها الوالدان بعد'}</p>
 ${FamilyCore.isParent(m)?`<form id="rewardForm"><label>مكافأة المنجز هذا الشهر<input id="rewardDesc" value="${esc(state.reward.description||'')}" placeholder="مثال: رحلة عائلية أو هدية يختارها"></label><label>نقاط بلوغ المكافأة<input id="rewardTarget" type="number" min="1" step="1" inputmode="numeric" value="${state.reward.targetPoints??''}"></label><button class="primary">حفظ المكافأة</button></form>`:''}</section>
 <section class="card">${children.map(child=>{const pts=FamilyCore.taskPointsInMonth(state.tasks,child.id,pointsMonth);const done=FamilyCore.approvedTasksInMonth(state.tasks,child.id,pointsMonth);const band=FamilyCore.ageBand(child.birthDate,todayStr());const achieved=FamilyCore.rewardAchieved(pts,state.reward);return `<article class="item"><h4>${esc(displayName(child))}${band?' — '+esc(band.label):''}</h4><div class="big">${pts} نقطة</div><p>${achieved?'🏆 بلغ مكافأة الشهر: '+esc(state.reward.description):state.reward.targetPoints?'بقي له '+Math.max(0,state.reward.targetPoints-pts)+' نقطة لبلوغ المكافأة':'حدد الوالدان نقاط المكافأة لمعرفة المتبقي'}</p>${done.map(t=>`<p>✓ ${esc(t.title)} — ${esc(t.points||0)} نقطة • اعتمدها ${esc(memberName(t.approvedBy))} في ${esc(t.approvedDate||'')}</p>`).join('')||empty('لا مهام معتمدة لهذا الشهر بعد.')}</article>`}).join('')||empty('أضف الابن والابنة من إعدادات العائلة أولًا.')}</section>`;
 $('#pointsMonth').onchange=e=>{pointsMonth=e.target.value;render()};
 const rf=$('#rewardForm');if(rf)rf.onsubmit=async e=>{e.preventDefault();const target=$('#rewardTarget').value.trim()===''?null:Number($('#rewardTarget').value);if(target!==null&&(!isFinite(target)||target<1))return notice('نقاط المكافأة يجب أن تكون 1 أو أكثر.');if(!await confirmBox('حفظ مكافأة الشهر','ستظهر المكافأة ونقاط بلوغها للأبناء فورًا. هل تؤكد؟'))return;state.reward={description:$('#rewardDesc').value.trim(),targetPoints:target};audit('تحديد الوالدين مكافأة الشهر');save();notice('حُفظت مكافأة الشهر.');render()}}
function renderShopping(m){const list=state.shopping.filter(x=>!x.archived);const canAdd=FamilyCore.can(m,'shopping.add',state.settings);
 $('#body').innerHTML=`<section class="card"><h3>مقاضي وطلبات مشتركة</h3>${canAdd?`<form id="add"><label>الطلب<input id="name" required></label><label>التصنيف<select id="cat"><option>مقاضي بيت</option><option>صيدلية</option><option>مدرسة</option><option>صيانة</option><option>أخرى</option></select></label><button class="primary">إضافة طلب</button></form>`:empty('لا صلاحية لإضافة طلب.')}</section>
 <section class="card">${list.map(x=>`<article class="item"><h4>${esc(x.name)}</h4><p>${esc(x.category)} • طلبه ${esc(memberName(x.createdBy))} • ${x.status==='done'?'تم شراؤه':'مطلوب'}</p>${itemActions('shopping',x.id,x.status)}</article>`).join('')||empty('لا طلبات بعد.')}</section>`;bindActions();
 const f=$('#add');if(f)f.onsubmit=e=>{e.preventDefault();const name=$('#name').value.trim();if(FamilyCore.duplicateShopping(state.shopping,name))return notice('هذا الطلب موجود أصلًا في القائمة، فلم نكرره.');state.shopping.push({id:uid(),name,category:$('#cat').value,status:'new',createdBy:m.id,archived:false});save();notice('أُضيف الطلب إلى قائمة العائلة.');render()}}
function renderEvents(m){const list=state.events.filter(e=>FamilyCore.visibleEvent(m,e,state.settings));const canAdd=FamilyCore.isParent(m)&&FamilyCore.can(m,'events.add',state.settings);
 $('#body').innerHTML=`<section class="card"><h3>مواعيد وتذكيرات</h3><p class="muted">وثائق وسيارة ومدرسة وطبيب، دون أرقام وثائق حساسة.</p>${canAdd?`<form id="add"><label>العنوان<input id="title" required></label><label>النوع<select id="type"><option>موعد</option><option>وثيقة</option><option>سيارة</option><option>مدرسة</option><option>طبيب</option></select></label><label>التاريخ<input id="date" type="date" required></label><label>الوقت<input id="time" type="time"></label><label>من يراه؟<select id="scope"><option value="family">العائلة</option><option value="parents">الوالدان فقط</option><option value="private">أنا فقط</option></select></label><button class="primary">إضافة</button></form>`:empty('إضافة المواعيد للوالدين بحسب الصلاحيات الحالية.')}</section>
 <section class="card">${list.map(e=>`<article class="item"><h4>${esc(e.title)}</h4><p>${esc(e.type)} • ${esc(e.date)} ${esc(e.time||'')} • ${e.status==='done'?'منجز':'قادم'}</p>${canAdd?itemActions('events',e.id,e.status):''}</article>`).join('')||empty('لا مواعيد بعد.')}</section>`;bindActions();
 const f=$('#add');if(f)f.onsubmit=e=>{e.preventDefault();state.events.push({id:uid(),title:$('#title').value.trim(),type:$('#type').value,date:$('#date').value,time:$('#time').value,scope:$('#scope').value,ownerId:m.id,status:'new',archived:false});save();notice('أُضيف الموعد.');render()}}
function renderMail(m){const boxes=[['inbox','الوارد'],['sent','المرسل'],['unread','غير المقروء'],['archived','المؤرشف']];
 const list=state.messages.filter(x=>FamilyCore.visibleMail(m,x)).filter(x=>{const archived=(x.archivedBy||[]).includes(m.id);if(mailBox==='archived')return archived;if(archived)return false;if(mailBox==='sent')return x.fromId===m.id;if(mailBox==='unread')return x.fromId!==m.id&&!(x.readBy||[]).includes(m.id);return x.fromId!==m.id}).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 const recipients=FamilyCore.mailRecipients(m,state.members);
 $('#body').innerHTML=`<section class="card"><h3>بريد العائلة الداخلي</h3><p class="muted">رسائل فردية وجماعية داخل البوابة فقط، دون مرفقات في هذه النسخة. الأبناء يراسلون الوالدين أو العائلة جماعيًا، والوالدان يراسلان أي فرد.</p>
 <form id="compose"><label>إلى<select id="to"><option value="group">كل العائلة (جماعي)</option>${recipients.map(x=>`<option value="${x.id}">${esc(displayName(x))} — ${esc(FamilyCore.ROLES[x.role])}</option>`).join('')}</select></label><label>الموضوع<input id="subject" required maxlength="120"></label><label>الرسالة<textarea id="bodyText" required rows="5" maxlength="3000"></textarea></label><button class="primary">إرسال داخل البوابة</button></form></section>
 <section class="card"><nav>${boxes.map(b=>`<button data-mailbox="${b[0]}" class="${mailBox===b[0]?'active':''}">${b[1]}${b[0]==='unread'&&FamilyCore.unreadMail(m,state.messages)?' ('+FamilyCore.unreadMail(m,state.messages)+')':''}</button>`).join('')}</nav>
 ${list.map(x=>{const unread=x.fromId!==m.id&&!(x.readBy||[]).includes(m.id);return `<article class="item"><h4>${unread?'● ':''}${esc(x.subject)}</h4><p>من: ${esc(memberName(x.fromId))} • إلى: ${x.group?'كل العائلة':(x.toIds||[]).map(memberName).map(esc).join('، ')} • ${esc(new Date(x.createdAt).toLocaleString('ar-SA',{timeZone:'Asia/Riyadh'}))}${unread?' • غير مقروء':''}</p><p>${esc(x.body)}</p><div class="row">${unread?`<button data-mail-read="${x.id}">تعليم كمقروء</button>`:''}<button data-mail-archive="${x.id}">${(x.archivedBy||[]).includes(m.id)?'استعادة من الأرشيف':'أرشفة'}</button></div></article>`}).join('')||empty('لا رسائل هنا بعد.')}</section>`;
 document.querySelectorAll('[data-mailbox]').forEach(b=>b.onclick=()=>{mailBox=b.dataset.mailbox;render()});
 document.querySelectorAll('[data-mail-read]').forEach(b=>b.onclick=()=>{const x=state.messages.find(y=>y.id===b.dataset.mailRead);x.readBy=[...(x.readBy||[]),m.id];save();notice('عُلّمت الرسالة كمقروءة.');render()});
 document.querySelectorAll('[data-mail-archive]').forEach(b=>b.onclick=async()=>{const x=state.messages.find(y=>y.id===b.dataset.mailArchive);const archived=(x.archivedBy||[]).includes(m.id);if(!await confirmBox(archived?'استعادة رسالة':'أرشفة رسالة',(archived?'ستعود «':'ستختفي «')+x.subject+'» '+(archived?'إلى بريدك.':'من بريدك ويمكن استعادتها من مؤرشف البريد.')+' هل تؤكد؟'))return;x.archivedBy=archived?(x.archivedBy||[]).filter(id=>id!==m.id):[...(x.archivedBy||[]),m.id];audit((archived?'استعادة':'أرشفة')+' رسالة داخلية');save();notice(archived?'استُعيدت الرسالة.':'أُرشفت الرسالة.');render()});
 $('#compose').onsubmit=e=>{e.preventDefault();const to=$('#to').value;const group=to==='group';const toIds=group?state.members.filter(x=>x.id!==m.id).map(x=>x.id):[to];
  if(!group&&!recipients.some(x=>x.id===to))return notice('لا صلاحية لمراسلة هذا الفرد فرديًا. اختر أحد الوالدين أو كل العائلة.');
  if(!toIds.length)return notice('أضف أفراد العائلة أولًا قبل إرسال رسالة جماعية.');
  state.messages.push({id:uid(),fromId:m.id,toIds,group,subject:$('#subject').value.trim(),body:$('#bodyText').value.trim(),readBy:[m.id],archivedBy:[],createdAt:new Date().toISOString()});audit('إرسال رسالة داخلية '+(group?'جماعية':'فردية'));save();mailBox='sent';notice('أُرسلت الرسالة داخل بوابة العائلة.');render()}}
function money(v){return v===null||v===undefined?'--':Number(v).toLocaleString('ar-SA')+' ريال'}
function renderSalary(m){if(m.role!=='owner'){view='today';return renderToday(m)}
 const mk=todayStr().slice(0,7);const sal=state.salary||{};const ex=(sal.extras&&sal.extras[mk])||{};const tot=FamilyCore.salaryTotals(state.salary,mk);const c=FamilyCore.salaryCountdown(new Date());
 const val=v=>v===null||v===undefined?'':esc(v);
 const autoRet=tot&&tot.retirementIsAuto?tot.retirementDeduction:null;
 $('#body').innerHTML=`<section class="card"><h3>راتبي — لرب الأسرة فقط</h3><p class="muted">هذا القسم لا تراه بقية العائلة. أدخل قيمك بنفسك مرة واحدة، والإضافات والحسميات والدخل الإضافي لكل شهر على حدة، ويحسب النظام إجمالي الراتب وصافي الراتب الشهري تلقائيًا.</p>
 <div class="big">${c.isToday?'الراتب اليوم':c.days+' يوم و'+c.hours+' ساعة'}</div><p>موعد نزول الراتب القادم: ${esc(c.date)} — الراتب 27 من كل شهر، وإن صادف الجمعة يكون 26 وإن صادف السبت يكون 28.</p>
 <form id="salaryForm">
 <label>الراتب الأساسي (ريال)<input id="salBasic" type="number" min="0" step="0.01" inputmode="decimal" value="${val(sal.basic)}"></label>
 <label>بدل النقل (ريال)<input id="salTransport" type="number" min="0" step="0.01" inputmode="decimal" value="${val(sal.transportAllowance)}"></label>
 <label>بدل طبيعة عمل (ريال)<input id="salNature" type="number" min="0" step="0.01" inputmode="decimal" value="${val(sal.natureAllowance)}"></label>
 <label>مقدار البدلات (ريال)<input id="salAllow" type="number" min="0" step="0.01" inputmode="decimal" value="${val(sal.allowances)}"></label>
 <p>إجمالي الراتب: <strong>${money(tot&&tot.grossSalary)}</strong> <span class="muted">(الراتب الأساسي + بدل النقل + بدل طبيعة عمل + مقدار البدلات)</span></p>
 <label>خصم التقاعد (ريال)<input id="salRetirement" type="number" min="0" step="0.01" inputmode="decimal" placeholder="${autoRet!==null?'تلقائيًا 9% من الأساسي: '+autoRet:'اتركه فارغًا ليُحسب تلقائيًا 9% من الأساسي'}" value="${val(sal.retirementDeduction)}"></label>
 <p class="muted">خصم التقاعد يُحسب تلقائيًا 9% من الراتب الأساسي إن تركت الحقل فارغًا، ويمكنك تعديله بإدخال قيمة بنفسك.</p>
 <label>العلاوة السنوية (ريال)<input id="salAnnual" type="number" min="0" step="0.01" inputmode="decimal" value="${val(sal.annualIncrement)}"></label>
 <p class="muted">العلاوة السنوية للعلم فقط، لا تدخل ضمن صافي الراتب الشهري.</p>
 <h4>الإضافات والحسميات — شهر ${esc(mk)}</h4>
 <label>الحسميات (ريال)<input id="salDeductions" type="number" min="0" step="0.01" inputmode="decimal" value="${val(ex.deductions)}"></label>
 <label>الإضافات (ريال)<input id="salAdditions" type="number" min="0" step="0.01" inputmode="decimal" value="${val(ex.additions)}"></label>
 <label>إضافة مبلغ مقطوع (ريال)<input id="salLump" type="number" min="0" step="0.01" inputmode="decimal" value="${val(ex.lumpSum)}"></label>
 <h4>دخل إضافي — شهر ${esc(mk)}</h4>
 <label>عمل إضافي (ريال)<input id="salOvertime" type="number" min="0" step="0.01" inputmode="decimal" value="${val(ex.overtime)}"></label>
 <label>مكافآت (ريال)<input id="salRewards" type="number" min="0" step="0.01" inputmode="decimal" value="${val(ex.rewards)}"></label>
 <label>هبات (ريال)<input id="salGifts" type="number" min="0" step="0.01" inputmode="decimal" value="${val(ex.gifts)}"></label>
 <button class="primary">حفظ بيانات الراتب</button></form></section>
 <section class="card"><h3>صافي الراتب الشهري</h3>
 <div class="big">${money(tot&&tot.netSalary)}</div>
 <p>الراتب الأساسي: ${money(tot&&tot.basic)} • بدل النقل: ${money(tot&&tot.transportAllowance)} • بدل طبيعة عمل: ${money(tot&&tot.natureAllowance)} • مقدار البدلات: ${money(tot&&tot.allowances)}</p>
 <p>إجمالي الراتب: <strong>${money(tot&&tot.grossSalary)}</strong></p>
 <p>خصم التقاعد: <strong>${tot&&tot.retirementDeduction!==null?'- '+money(tot.retirementDeduction):'--'}</strong>${tot&&tot.retirementIsAuto?' (تلقائيًا 9% من الأساسي)':''} • الحسميات: <strong>${tot&&tot.deductions!==null?'- '+money(tot.deductions):'--'}</strong></p>
 <p>الإضافات: ${money(tot&&tot.additions)} • إضافة مبلغ مقطوع: ${money(tot&&tot.lumpSum)} • الدخل الإضافي (عمل إضافي ومكافآت وهبات): ${money(tot&&tot.extraTotal)}</p>
 <p>العلاوة السنوية: ${money(tot&&tot.annualIncrement)} <span class="muted">لا تدخل ضمن صافي الراتب الشهري</span></p>
 <p class="muted">الصافي = إجمالي الراتب − خصم التقاعد − الحسميات + الإضافات + إضافة مبلغ مقطوع + الدخل الإضافي الشهري.</p>
 <p>طلبات أبناء اعتمدتَها واشتريت هذا الشهر وصُرفت من راتبك وميزانية البيت: <strong>${esc(FamilyCore.budgetSummary(state,mk).spent.toLocaleString('ar-SA'))} ريال</strong> • طلبات اعتمدتها الأم تُخصم من مصروفها ولا تدخل هنا.</p></section>`;
 $('#salaryForm').onsubmit=async e=>{e.preventDefault();const g=id=>{const v=$(id).value.trim();return v===''?null:Number(v)};
  const vals=[g('#salBasic'),g('#salTransport'),g('#salNature'),g('#salAllow'),g('#salRetirement'),g('#salAnnual'),g('#salDeductions'),g('#salAdditions'),g('#salLump'),g('#salOvertime'),g('#salRewards'),g('#salGifts')];
  if(vals.some(v=>v!==null&&(!isFinite(v)||v<0)))return notice('أدخل مبالغ صحيحة لا تقل عن صفر، أو اترك الحقل فارغًا.');
  if(!await confirmBox('حفظ بيانات الراتب','ستتحدث مكونات راتبك وإضافات وحسميات ودخل هذا الشهر ويعاد حساب إجمالي الراتب وصافي الراتب الشهري وعدّاد النزول. هل تؤكد؟'))return;
  const extras={...(state.salary&&state.salary.extras||{})};extras[mk]={deductions:vals[6],additions:vals[7],lumpSum:vals[8],overtime:vals[9],rewards:vals[10],gifts:vals[11]};
  state.salary={basic:vals[0],transportAllowance:vals[1],natureAllowance:vals[2],allowances:vals[3],retirementDeduction:vals[4],annualIncrement:vals[5],extras};audit('تحديث بيانات راتب رب الأسرة');save();notice('حُفظت بيانات الراتب وحُسب صافي الراتب الشهري تلقائيًا.');render()}}

function renderProfile(m){
 $('#body').innerHTML=`<section class="card"><h3>بياناتي — تحديث بياناتي</h3>
 <p>الاسم: <strong>${esc(displayName(m))}</strong> • الدور: ${esc(FamilyCore.ROLES[m.role])}${m.birthDate?' • تاريخ الميلاد: '+esc(m.birthDate)+' • العمر: '+esc(FamilyCore.formatAge(m.birthDate,todayStr())):''}</p>
 <p class="muted">تحديث البيانات يكون فقط بتغيير كلمة المرور والبريد الإلكتروني ورقم الجوال. الاسم وتاريخ الميلاد والدور لا تُعدّل من هنا؛ تصحيح اسم الزوجة أو الاسم الأول للأبناء وتاريخ ميلادهم بيد رب الأسرة من إعدادات العائلة. يلزم إدخال كلمة مرورك الحالية للتحقق قبل أي تغيير.</p>
 <form id="profileForm">
 <label>رقم الجوال<input id="pPhone" inputmode="tel" required autocomplete="tel" placeholder="05xxxxxxxx" value="${esc(m.phone||'')}"></label>
 <label>البريد الإلكتروني<input id="pEmail" type="email" required autocomplete="email" value="${esc(m.email||'')}"></label>
 ${passField('pCurrent','كلمة المرور الحالية (للتحقق)',true,'current-password')}
 ${passField('pNew','كلمة مرور جديدة (اتركها فارغة إن لم ترد تغييرها)',false)}
 ${passField('pNew2','تأكيد كلمة المرور الجديدة',false)}
 <button class="primary">حفظ تحديث بياناتي</button></form></section>`;bindEyes();
 $('#profileForm').onsubmit=async e=>{e.preventDefault();
  const phone=FamilyCore.normalizePhone($('#pPhone').value),email=FamilyCore.normalizeEmail($('#pEmail').value);
  const current=$('#pCurrent').value,newPass=$('#pNew').value,newPass2=$('#pNew2').value;
  if(!FamilyCore.canUpdateOwnContact(m,m.id))return notice('لا يمكنك تحديث بيانات غيرك من هنا.');
  const err=FamilyCore.validateContactUpdate(state.members,m.id,phone,email);
  if(err==='invalid-phone')return notice('رقم الجوال غير صحيح. أدخل رقمًا سعوديًا يبدأ بـ05.');
  if(err==='invalid-email')return notice('البريد الإلكتروني غير صحيح.');
  if(err==='duplicate')return notice('رقم الجوال أو البريد مسجل لفرد آخر أصلًا.');
  if(err)return notice('تعذر تحديث البيانات. حدّث الصفحة وحاول مرة أخرى.');
  if(cloudMode()&&cloudUser){
   if(newPass||newPass2){
    if(!FamilyCore.validNewPassword(newPass,current))return notice('كلمة المرور الجديدة يجب أن تكون 8 أحرف أو أكثر ومختلفة عن الحالية.');
    if(newPass!==newPass2)return notice('تأكيد كلمة المرور لا يطابق الجديدة.');
   }
   const cloudChanges=[];if(phone!==FamilyCore.normalizePhone(m.phone))cloudChanges.push('رقم الجوال');if(email!==FamilyCore.normalizeEmail(m.email))cloudChanges.push('البريد الإلكتروني');if(newPass)cloudChanges.push('كلمة المرور');
   if(!cloudChanges.length)return notice('لا تغيير لتحديثه. عدّل الجوال أو البريد أو أدخل كلمة مرور جديدة.');
   if(!await confirmBox('تحديث بياناتي','سيتحدث '+cloudChanges.join(' و')+'. تغيير البريد يحتاج تأكيدًا من رابط يصل بريدك الجديد قبل أن يصبح بريد الدخول. الاسم وتاريخ الميلاد والدور لن تتغير. هل تؤكد؟'))return;
   try{
    if(newPass)await FamilyCloud.updatePassword(current,newPass);
    else await FamilyCloud.reauth(current);
    if(email!==FamilyCore.normalizeEmail(m.email))await FamilyCloud.verifyBeforeUpdateEmail(current,email);
   }catch(err){return notice(cloudErrorText(err))}
   FamilyCore.applyContactUpdate(state.members,m.id,phone,FamilyCore.normalizeEmail(m.email));
   if(newPass)m.mustChangePassword=false;
   audit('تحديث فرد بياناته بنفسه: '+cloudChanges.join(' و'));save();
   notice(email!==FamilyCore.normalizeEmail(m.email)?'أُرسل رابط تأكيد إلى بريدك الجديد. افتحه ليصبح بريد الدخول، وحُفظت بقية التغييرات.':'حُدّثت بياناتك: '+cloudChanges.join(' و')+'.');
   render();return;
  }
  if(await hash(current)!==m.pass)return notice('كلمة المرور الحالية غير صحيحة، فلم يتغير شيء.');
  if(newPass||newPass2){
   if(!FamilyCore.validNewPassword(newPass,current))return notice('كلمة المرور الجديدة يجب أن تكون 8 أحرف أو أكثر ومختلفة عن الحالية.');
   if(newPass!==newPass2)return notice('تأكيد كلمة المرور لا يطابق الجديدة.');
  }
  const changes=[];if(phone!==FamilyCore.normalizePhone(m.phone))changes.push('رقم الجوال');if(email!==FamilyCore.normalizeEmail(m.email))changes.push('البريد الإلكتروني');if(newPass)changes.push('كلمة المرور');
  if(!changes.length)return notice('لا تغيير لتحديثه. عدّل الجوال أو البريد أو أدخل كلمة مرور جديدة.');
  if(!await confirmBox('تحديث بياناتي','سيتحدث '+changes.join(' و')+' فورًا، وسيكون الدخول بعدها بالجوال أو البريد الجديد'+(newPass?' وكلمة المرور الجديدة':'')+'. الاسم وتاريخ الميلاد والدور لن تتغير من تحديث البيانات هذا. هل تؤكد؟'))return;
  FamilyCore.applyContactUpdate(state.members,m.id,phone,email);
  if(newPass){m.pass=await hash(newPass);m.mustChangePassword=false;}
  audit('تحديث فرد بياناته بنفسه: '+changes.join(' و'));save();notice('حُدّثت بياناتك: '+changes.join(' و')+'.');render()}}

function renderArchive(m){const kinds=[['tasks','مهمة'],['shopping','طلب'],['events','موعد']];const rows=kinds.flatMap(([k,label])=>state[k].filter(x=>x.archived&&(k!=='tasks'||FamilyCore.visibleTask(m,{...x,archived:false},state.settings))).map(x=>`<article class="item"><h4>${esc(x.title||x.name)}</h4><p>${label} مؤرشف</p><button data-act="restore" data-kind="${k}" data-id="${x.id}">استعادة</button></article>`));
 $('#body').innerHTML=`<section class="card"><h3>المؤرشف</h3>${rows.join('')||empty('لا عناصر مؤرشفة.')}</section>`;bindActions()}
let lastWhatsAppMessage='';
async function copyText(t){try{await navigator.clipboard.writeText(t);return true}catch{const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();const ok=document.execCommand('copy');ta.remove();return ok}}
function whatsappBox(){return lastWhatsAppMessage?`<div class="card"><h4>رسالة واتساب جاهزة</h4><p class="muted">انسخها وأرسلها بنفسك واتساب. كلمة المرور المؤقتة لا تُحفظ نصيًا في البوابة، وتختفي من هنا عند تحديث الصفحة.</p><textarea id="waText" rows="6" readonly>${esc(lastWhatsAppMessage)}</textarea><div class="row"><button id="copyWa" class="primary">نسخ رسالة واتساب</button></div></div>`:''}
function bindWhatsApp(){const b=$('#copyWa');if(b)b.onclick=async()=>notice(await copyText(lastWhatsAppMessage)?'نُسخت رسالة واتساب. الصقها لصاحب الحساب.':'تعذر النسخ التلقائي. حدّد نص الرسالة وانسخه يدويًا.')}
function renderSettings(m){if(m.role!=='owner')return;const s=state.settings;
 const memberOptions=state.members.filter(x=>x.role!=='owner').map(x=>`<option value="${x.id}">${esc(displayName(x))} — ${esc(FamilyCore.ROLES[x.role])}</option>`).join('');
 $('#body').innerHTML=`<section class="card"><h3>إدخال أفراد العائلة</h3>
 <p>أنت كرب أسرة تدخل بيانات كل فرد وتضع كلمة مرور مؤقتة ترسلها له واتساب بنفسك. عند أول دخول يُلزم بتغييرها.</p>
 <h4>كيف تدخل بيانات زوجتك الآن؟</h4>
 <ol>
 <li>اختر الدور: «الزوجة — شريكة إدارة البيت».</li>
 <li>أدخل اسمها الكامل كما هو، لأن نسبها يختلف عن نسبك، فلا يُلحق اسمها باسمك.</li>
 <li>أدخل رقم جوالها وبريدها الإلكتروني وتاريخ ميلادها.</li>
 <li>ضع كلمة مرور مؤقتة من 8 أحرف أو أكثر، ثم اضغط «إنشاء حساب الفرد».</li>
 <li>انسخ رسالة واتساب الجاهزة وأرسلها لها بنفسك؛ تدخل بجوالها أو بريدها وكلمة المرور المؤقتة، ثم تغيّرها عند أول دخول.</li>
 </ol>
 <p class="muted">للأبناء: أدخل الاسم الأول فقط، وسيكمل النظام الاسم الكامل ملحقًا باسمك كرب أسرة.</p>
 <form id="addMember">
 <label>الدور<select id="mRole"><option value="wife">الزوجة — شريكة إدارة البيت</option><option value="son">الابن</option><option value="daughter">الابنة</option></select></label>
 <label><span id="mNameLabel">اسم الزوجة الكامل</span><input id="mName" required autocomplete="off"></label>
 <p id="mNamePreview" class="muted"></p>
 <label>رقم الجوال<input id="mPhone" inputmode="tel" required placeholder="05xxxxxxxx"></label>
 <label>البريد الإلكتروني<input id="mEmail" type="email" required></label>
 <label>تاريخ الميلاد<input id="mBirthDate" type="date" max="${todayStr()}"></label>
 ${passField('mPass','كلمة المرور المؤقتة')}
 <button class="primary">إنشاء حساب الفرد</button></form><div id="waOut">${whatsappBox()}</div>
 <h4>أفراد العائلة</h4>${state.members.map(x=>`<p>${esc(displayName(x))} — ${esc(FamilyCore.ROLES[x.role])} — ${esc(x.phone||'--')} — ${esc(x.email||'--')}${x.birthDate?` — تاريخ الميلاد: ${esc(x.birthDate)} — العمر: ${esc(FamilyCore.formatAge(x.birthDate,todayStr()))}`:' — تاريخ الميلاد: --'}${x.mustChangePassword?' — بانتظار تغيير كلمة المرور المؤقتة':''}</p>`).join('')}</section>
 <section class="card"><h3>تصحيح اسم وتاريخ ميلاد فرد</h3>
 <p class="muted">كرب أسرة يحق لك تصحيح اسم زوجتك الكامل وتاريخ ميلادها، والاسم الأول لأبنائك وتاريخ ميلادهم. اسم الابن أو الابنة الكامل يلحقه النظام باسمك تلقائيًا. بقية تحديث البيانات كلمة المرور والبريد ورقم الجوال فقط.</p>
 <form id="correctMember">
 <label>الفرد<select id="cMember">${memberOptions}</select></label>
 <label><span id="cNameLabel">الاسم</span><input id="cName" required autocomplete="off"></label>
 <p id="cNamePreview" class="muted"></p>
 <label>تاريخ الميلاد<input id="cBirthDate" type="date" max="${todayStr()}"></label>
 <button class="primary">حفظ تصحيح الاسم وتاريخ الميلاد</button></form></section>
 <section class="card"><h3>تحديث جوال وبريد فرد</h3><p class="muted">هذا القسم لرقم الجوال والبريد فقط. تصحيح الاسم وتاريخ الميلاد من القسم أعلاه، وإعادة تعيين كلمة المرور المؤقتة أدناه، وكل فرد يستطيع تحديث جواله وبريده وكلمة مروره بنفسه من تبويب «بياناتي».</p><form id="editMember"><label>الفرد<select id="eMember">${memberOptions}</select></label><label>رقم الجوال<input id="ePhone" inputmode="tel" required placeholder="05xxxxxxxx"></label><label>البريد الإلكتروني<input id="eEmail" type="email" required></label><button class="primary">حفظ تحديث الجوال والبريد</button></form></section>
 <section class="card"><h3>إعادة تعيين كلمة مرور فرد</h3><p>في المزامنة السحابية يُرسل رابط استعادة إلى بريد الفرد ليضع كلمة مروره بنفسه، ولا تصل كلمة مروره إليك.</p><form id="resetPass"><label>الفرد<select id="rMember">${memberOptions}</select></label>${passField('rPass','كلمة المرور المؤقتة الجديدة (للنسخة المحلية فقط)',false)}<button class="primary">إرسال رابط الاستعادة</button></form></section>
 <section class="card"><h3>النسخة الاحتياطية وإعادة ضبط بيانات عائلتك</h3>
 <p>أنت رب الأسرة ومدير النظام: نسخة عائلتك تشمل أفرادها ومهامها ومقاضيها ومواعيدها وبريدها وطلباتها وراتبك وميزانيتها ومصروف الزوجة. ملف النسخة يحتوي تجزئات كلمات المرور، فاحتفظ به في مكان خاص ولا ترفعه أو ترسله لأحد.</p>
 <p class="muted">الاستعادة وإعادة الضبط تعملان في الدخول المحلي على هذا الجهاز؛ أثناء المزامنة السحابية تُرفضان صراحة حتى لا تعود البيانات من السحابة وكأن شيئًا لم يتغير.</p>
 <div class="row"><button id="backupFamily" type="button">أخذ نسخة احتياطية</button>
 <button id="restoreFamily" type="button">استعادة النسخة</button>
 <button id="resetFamily" class="danger" type="button">إعادة ضبط البيانات</button></div>
 <input id="restoreFamilyFile" type="file" accept="application/json,.json" hidden></section>
 <section class="card"><h3>الصلاحيات الافتراضية القابلة للتعديل</h3><form id="perms">
 <label><input type="checkbox" id="wifePartner" ${s.wifePartner?'checked':''}> زوجتي شريكة إدارة بيت</label>
 <label><input type="checkbox" id="childShopping" ${s.childCanAddShopping?'checked':''}> الأبناء يضيفون طلبات مقاضي</label>
 <p class="muted">تكليف المهام من الأب أو الأم فقط، ويرفع الأبناء طلباتهم من تبويب طلبات الأبناء.</p>
 <label><input type="checkbox" id="childEvents" ${s.childSeesFamilyEvents?'checked':''}> الأبناء يرون مواعيد العائلة</label>
 <button class="primary">حفظ الصلاحيات</button></form></section>`;bindEyes();bindWhatsApp();$('#backupFamily').onclick=()=>{downloadLocalBackup();notice('نُزّلت نسخة احتياطية لعائلتك. احتفظ بها في مكان خاص ولا ترسلها لأحد.')};$('#restoreFamily').onclick=()=>{if(cloudActive())return notice('أنت داخل بالمزامنة السحابية: الاستعادة المحلية وحدها ستعود من السحابة، فلم تُستعد النسخة. ادخل بالدخول المحلي على هذا الجهاز للاستعادة المحلية.');$('#restoreFamilyFile').click()};$('#restoreFamilyFile').onchange=e=>restoreLocalBackupFile(e.target);$('#resetFamily').onclick=resetFamilyData;
 const nameLabelForRole=role=>role==='wife'?'اسم الزوجة الكامل':role==='son'?'الاسم الأول للابن فقط':'الاسم الأول للابنة فقط';
 const namePreview=(role,entered)=>{const name=FamilyCore.normalizeName(entered);if(role==='wife')return name?'سيظهر اسمها كما أدخلته: '+name:'أدخل اسمها الكامل كما هو؛ لن يُلحق باسمك لأن نسبها يختلف.';const full=FamilyCore.memberNameForRole(role,name||(role==='son'?'اسم الابن':'اسم الابنة'),state.members);return 'أدخل الاسم الأول فقط، وسيظهر الاسم الكامل: '+full};
 const updateAddName=()=>{$('#mNameLabel').textContent=nameLabelForRole($('#mRole').value);$('#mNamePreview').textContent=namePreview($('#mRole').value,$('#mName').value)};
 $('#mRole').onchange=updateAddName;$('#mName').oninput=updateAddName;updateAddName();
 $('#addMember').onsubmit=async e=>{e.preventDefault();const role=$('#mRole').value,enteredName=FamilyCore.normalizeName($('#mName').value),phone=FamilyCore.normalizePhone($('#mPhone').value),email=FamilyCore.normalizeEmail($('#mEmail').value),temp=$('#mPass').value,birthDate=$('#mBirthDate').value;
  const nameError=FamilyCore.validateMemberName(role,enteredName);
  if(nameError==='first-name-only')return notice('للأبناء أدخل الاسم الأول فقط دون بقية الاسم، وسيكمل النظام الاسم الكامل ملحقًا باسمك.');
  if(nameError)return notice(role==='wife'?'أدخل اسم زوجتك الكامل.':'أدخل الاسم الأول فقط.');
  if(!FamilyCore.validPhone(phone))return notice('رقم الجوال غير صحيح. أدخل رقمًا سعوديًا يبدأ بـ05.');
  if(!FamilyCore.validEmail(email))return notice('البريد الإلكتروني غير صحيح.');
  if(temp.length<8)return notice('كلمة المرور المؤقتة قصيرة. اجعلها 8 أحرف أو أكثر.');
  if(birthDate&&!FamilyCore.validBirthDate(birthDate,todayStr()))return notice('تاريخ الميلاد غير صحيح.');
  if(FamilyCore.duplicateMember(state.members,phone,email))return notice('رقم الجوال أو البريد مسجل لفرد آخر أصلًا.');
  const u={id:uid(),name:FamilyCore.memberNameForRole(role,enteredName,state.members),phone,email,pass:'',role,birthDate:birthDate||'',mustChangePassword:true};
  if(FamilyCore.isChildRole(role))u.firstName=enteredName;
  if(cloudMode()&&cloudFamilyId){
   try{u.id=await FamilyCloud.createMemberAccount(email,temp);await FamilyCloud.createMemberDocs(cloudFamilyId,u)}
   catch(err){return notice(cloudErrorText(err))}
  }else u.pass=await hash(temp);
  state.members.push(u);audit('إنشاء حساب فرد من مدير العائلة');save();lastWhatsAppMessage=FamilyCore.whatsappMessage(u,temp,location.href,state.members);notice('أُنشئ حساب '+displayName(u)+'. انسخ رسالة واتساب وأرسلها له.');render()};
 const fillCorrection=()=>{const u=state.members.find(x=>x.id===$('#cMember').value);if(!u){$('#cNameLabel').textContent='الاسم';$('#cName').value='';$('#cBirthDate').value='';$('#cNamePreview').textContent='أضف زوجتك أو أحد أبنائك أولًا، ثم صحح الاسم أو تاريخ الميلاد من هنا.';return}$('#cNameLabel').textContent=nameLabelForRole(u.role);$('#cName').value=FamilyCore.isChild(u)?FamilyCore.childFirstName(u):FamilyCore.normalizeName(u.name);$('#cBirthDate').value=u.birthDate||'';$('#cNamePreview').textContent=namePreview(u.role,$('#cName').value)};
 $('#cMember').onchange=fillCorrection;$('#cName').oninput=()=>{const u=state.members.find(x=>x.id===$('#cMember').value);if(u)$('#cNamePreview').textContent=namePreview(u.role,$('#cName').value)};fillCorrection();
 $('#correctMember').onsubmit=async e=>{e.preventDefault();const u=state.members.find(x=>x.id===$('#cMember').value);if(!u)return notice('أضف زوجتك أو أحد أبنائك أولًا، ثم صحح الاسم أو تاريخ الميلاد.');
  const enteredName=FamilyCore.normalizeName($('#cName').value),birthDate=$('#cBirthDate').value;
  const err=FamilyCore.validateMemberCorrection(m,state.members,u.id,enteredName,birthDate,todayStr());
  if(err==='first-name-only')return notice('للأبناء صحح الاسم الأول فقط دون بقية الاسم، وسيكمل النظام الاسم الكامل ملحقًا باسمك.');
  if(err==='name-required')return notice(u.role==='wife'?'أدخل اسم زوجتك الكامل.':'أدخل الاسم الأول فقط.');
  if(err==='invalid-birth-date')return notice('تاريخ الميلاد غير صحيح.');
  if(err)return notice('تصحيح الاسم وتاريخ الميلاد لرب الأسرة فقط.');
  const currentEntered=FamilyCore.isChild(u)?FamilyCore.childFirstName(u):FamilyCore.normalizeName(u.name);
  if(enteredName===currentEntered&&birthDate===(u.birthDate||''))return notice('لا تغيير لتصحيحه. عدّل الاسم أو تاريخ الميلاد أولًا.');
  const oldDisplay=displayName(u),newDisplay=FamilyCore.memberNameForRole(u.role,enteredName,state.members);
  if(!await confirmBox('تصحيح اسم وتاريخ ميلاد فرد','سيتغير الاسم الظاهر من «'+oldDisplay+'» إلى «'+newDisplay+'»، وتاريخ الميلاد من '+(u.birthDate||'--')+' إلى '+(birthDate||'--')+'، ويُعاد حساب العمر وفئة مهام الأبناء وأعياد الميلاد فورًا. الجوال والبريد وكلمة المرور والدور لن تتغير. هل تؤكد؟'))return;
  FamilyCore.applyMemberCorrection(m,state.members,u.id,enteredName,birthDate,todayStr());audit('تصحيح رب الأسرة اسم وتاريخ ميلاد فرد');save();notice('صُحح اسم وتاريخ ميلاد '+displayName(u)+'.');render()};
 const fillEdit=()=>{const u=state.members.find(x=>x.id===$('#eMember').value);if(!u)return;$('#ePhone').value=u.phone||'';$('#eEmail').value=u.email||''};$('#eMember').onchange=fillEdit;fillEdit();
 $('#editMember').onsubmit=async e=>{e.preventDefault();const u=state.members.find(x=>x.id===$('#eMember').value);if(!u)return notice('أضف فردًا أولًا ثم حدّث جواله وبريده.');if(!FamilyCore.canOwnerUpdateContact(m,u))return notice('تحديث جوال وبريد الأفراد لرب الأسرة فقط، وبياناتك أنت من تبويب بياناتي.');
  const phone=FamilyCore.normalizePhone($('#ePhone').value),email=FamilyCore.normalizeEmail($('#eEmail').value);
  const err=FamilyCore.validateContactUpdate(state.members,u.id,phone,email);
  if(err==='invalid-phone')return notice('رقم الجوال غير صحيح. أدخل رقمًا سعوديًا يبدأ بـ05.');
  if(err==='invalid-email')return notice('البريد الإلكتروني غير صحيح.');
  if(err==='duplicate')return notice('رقم الجوال أو البريد مسجل لفرد آخر أصلًا.');
  if(err)return notice('تعذر تحديث البيانات. حدّث الصفحة وحاول مرة أخرى.');
  if(cloudMode()&&cloudFamilyId&&email!==FamilyCore.normalizeEmail(u.email))return notice('بريد دخول الفرد لا يغيره رب الأسرة من هنا حتى لا ينكسر دخوله. يغيّره الفرد بنفسه من تبويب بياناتي ويؤكده من رابط يصل بريده الجديد، ويمكنك تحديث رقم جواله هنا.');
  if(!await confirmBox('تحديث جوال وبريد فرد','سيتحدث رقم جوال وبريد '+displayName(u)+' فورًا ويكون دخوله بهما بعدها. الاسم وتاريخ الميلاد والدور وكلمة المرور لن تتغير من تحديث البيانات هذا. هل تؤكد؟'))return;
  FamilyCore.applyContactUpdate(state.members,u.id,phone,email);audit('تحديث رب الأسرة جوال وبريد فرد');save();notice('حُدّث جوال وبريد '+displayName(u)+'.');render()};
 $('#resetPass').onsubmit=async e=>{e.preventDefault();const u=state.members.find(x=>x.id===$('#rMember').value);if(!u)return notice('أضف فردًا أولًا ثم أعد تعيين كلمة مروره.');
  if(cloudMode()&&cloudFamilyId){
   if(!await confirmBox('إرسال رابط استعادة كلمة المرور','سيصل رابط استعادة إلى بريد '+displayName(u)+' ليضع كلمة مروره بنفسه. هل تؤكد الإرسال؟'))return;
   try{await FamilyCloud.sendPasswordReset(u.email)}catch(err){return notice(cloudErrorText(err))}
   u.mustChangePassword=true;audit('إرسال رابط استعادة كلمة مرور فرد');save();notice('أُرسل رابط الاستعادة إلى بريد '+displayName(u)+'. قد يصل في البريد غير المرغوب.');render();return;
  }
  const temp=$('#rPass').value;if(temp.length<8)return notice('كلمة المرور المؤقتة قصيرة. اجعلها 8 أحرف أو أكثر.');if(!await confirmBox('إعادة تعيين كلمة مرور','ستتوقف كلمة مرور '+displayName(u)+' الحالية فورًا وتلزمه المؤقتة الجديدة عند الدخول. هل تؤكد؟'))return;u.pass=await hash(temp);u.mustChangePassword=true;audit('إعادة تعيين كلمة مرور فرد');save();lastWhatsAppMessage=FamilyCore.whatsappMessage(u,temp,location.href,state.members);notice('أُعيد تعيين كلمة مرور '+displayName(u)+'. انسخ رسالة واتساب وأرسلها له.');render()};
 $('#perms').onsubmit=async e=>{e.preventDefault();if(!await confirmBox('تعديل الصلاحيات','ستتغير صلاحيات زوجتك وأبنائك فورًا. هل تؤكد؟'))return;s.wifePartner=$('#wifePartner').checked;s.childCanAddShopping=$('#childShopping').checked;s.childSeesFamilyEvents=$('#childEvents').checked;audit('تعديل الصلاحيات');save();notice('حُفظت الصلاحيات.');render()}}
const homeBtn=$('#homeBtn');if(homeBtn)homeBtn.onclick=async e=>{
 view='today';if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 window.scrollTo({top:0,behavior:'smooth'});
 // في شاشة انتظار الاعتماد «الرئيسية» هي هذه الشاشة نفسها: أعد التحقق من
 // الاعتماد من الخادم وأظهر النتيجة، بدل إعادة رسم الشاشة نفسها بصمت.
 if(cloudMode()&&!useLocal&&cloudUser&&['waiting-approval','error','not-linked'].includes(cloudStatus)){await refreshCloudStatus(e.currentTarget);return}
 if(cloudMode()&&!useLocal&&!cloudUser){render();notice('هذه الصفحة الرئيسية. ادخل من نموذج تسجيل الدخول ببريدك المعتمد وكلمة مرورك السحابية.');return}
 render();notice('أنت في الصفحة الرئيسية — لوحة اليوم.')};
const theme=$('#theme');theme.value=localStorage.getItem('familyPortalTheme')||'sky';document.body.dataset.theme=theme.value;theme.onchange=()=>{document.body.dataset.theme=theme.value;localStorage.setItem('familyPortalTheme',theme.value)};
render();
if(cloudMode())FamilyCloud.onAuth(user=>handleCloudUser(user,true));
