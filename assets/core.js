'use strict';
const FamilyCore=(()=>{
 const ROLES={owner:'مدير العائلة',wife:'الزوجة — شريكة إدارة البيت',son:'الابن',daughter:'الابنة'};
 const DEFAULT_SETTINGS={wifePartner:true,wifeSections:{tasks:true,shopping:true,events:true},childCanAddShopping:true,childCanAddTask:true,childSeesFamilyEvents:true};
 function emptyState(){return{version:'0.12.11',members:[],salary:null,tasks:[],shopping:[],events:[],messages:[],requests:[],expenses:[],budget:{monthly:null,months:{}},wifeAllowance:{amount:null,period:'monthly'},wifeAllowanceMovements:[],wifeSupportRequests:[],reward:{description:'',targetPoints:null},settings:structuredClone(DEFAULT_SETTINGS),audit:[]};}
 function isParent(m){return m&&(m.role==='owner'||m.role==='wife');}
 function can(m,action,settings=DEFAULT_SETTINGS){
  if(!m)return false; if(m.role==='owner')return true;
  if(m.role==='wife')return settings.wifePartner&&!!settings.wifeSections[action.split('.')[0]];
  if(action==='shopping.add')return !!settings.childCanAddShopping;
  if(action==='tasks.add')return !!settings.childCanAddTask;
  if(action==='events.view')return !!settings.childSeesFamilyEvents;
  return ['tasks.view','shopping.view'].includes(action);
 }
 function visibleTask(m,t,settings){return !!m&&!t.archived&&(isParent(m)&&can(m,'tasks.view',settings)||t.assigneeId===m.id||t.createdBy===m.id);}
 function visibleEvent(m,e,settings){return !!m&&!e.archived&&(e.scope==='family'&&can(m,'events.view',settings)||e.scope==='parents'&&isParent(m)||e.ownerId===m.id);}
 function normalizePhone(v){let d=String(v||'').replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/\D/g,'');if(d.startsWith('00966'))d=d.slice(2);if(d.startsWith('966'))d='0'+d.slice(3);return d;}
 function normalizeEmail(v){return String(v||'').trim().toLowerCase();}
 function validPhone(v){return /^05\d{8}$/.test(normalizePhone(v));}
 function validEmail(v){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(v));}
 function findByLogin(members,identifier){const id=String(identifier||'').trim();const phone=normalizePhone(id),email=normalizeEmail(id);return members.find(m=>(phone&&normalizePhone(m.phone)===phone)||(email&&normalizeEmail(m.email)===email))||null;}
 function duplicateMember(members,phone,email,exceptId){const ph=normalizePhone(phone),em=normalizeEmail(email);return members.some(m=>m.id!==exceptId&&((ph&&normalizePhone(m.phone)===ph)||(em&&normalizeEmail(m.email)===em)));}
 // --- Family names and head-of-family corrections (v0.7.0) ---
 function normalizeName(v){return String(v||'').trim().replace(/\s+/g,' ');}
 function ownerMember(members){return (members||[]).find(m=>m.role==='owner')||null;}
 function isChildRole(role){return role==='son'||role==='daughter';}
 function childFirstName(member){if(!member)return '';const explicit=normalizeName(member.firstName);if(explicit)return explicit.split(' ')[0];return normalizeName(member.name).split(' ')[0]||'';}
 function displayName(member,members){if(!member)return '--';const stored=normalizeName(member.name);if(!isChildRole(member.role))return stored||'--';const first=childFirstName(member);const owner=ownerMember(members);const ownerName=normalizeName(owner&&owner.name);if(!first)return stored||'--';if(member.firstName)return ownerName?first+' '+ownerName:first;if(!stored.includes(' '))return ownerName?stored+' '+ownerName:stored;return stored;}
 function memberNameForRole(role,enteredName,members){const name=normalizeName(enteredName);if(!isChildRole(role))return name;const owner=ownerMember(members);const ownerName=normalizeName(owner&&owner.name);return ownerName?name+' '+ownerName:name;}
 function validateMemberName(role,enteredName){const name=normalizeName(enteredName);if(!name)return 'name-required';if(isChildRole(role)&&name.includes(' '))return 'first-name-only';return null;}
 function canOwnerCorrectMember(actor,target){return !!actor&&actor.role==='owner'&&!!target&&['wife','son','daughter'].includes(target.role);}
 function validateMemberCorrection(actor,members,memberId,enteredName,birthDate,todayStr){const target=(members||[]).find(m=>m.id===memberId);if(!target)return 'member-not-found';if(!canOwnerCorrectMember(actor,target))return 'not-allowed';const nameError=validateMemberName(target.role,enteredName);if(nameError)return nameError;if(birthDate&&!validBirthDate(birthDate,todayStr))return 'invalid-birth-date';return null;}
 function applyMemberCorrection(actor,members,memberId,enteredName,birthDate,todayStr){if(validateMemberCorrection(actor,members,memberId,enteredName,birthDate,todayStr))return null;const target=members.find(m=>m.id===memberId);const name=normalizeName(enteredName);if(isChildRole(target.role)){target.firstName=name;target.name=memberNameForRole(target.role,name,members);}else{target.name=name;delete target.firstName;}target.birthDate=birthDate||'';return target;}
 // --- Member data update: password, email and phone only ---
 function validateContactUpdate(members,memberId,phone,email){if(!members.some(m=>m.id===memberId))return 'member-not-found';if(!validPhone(phone))return 'invalid-phone';if(!validEmail(email))return 'invalid-email';if(duplicateMember(members,phone,email,memberId))return 'duplicate';return null;}
 function applyContactUpdate(members,memberId,phone,email){if(validateContactUpdate(members,memberId,phone,email))return null;const m=members.find(x=>x.id===memberId);m.phone=normalizePhone(phone);m.email=normalizeEmail(email);return m;}
 function canUpdateOwnContact(actor,targetId){return !!actor&&actor.id===targetId;}
 function canOwnerUpdateContact(actor,target){return !!actor&&actor.role==='owner'&&!!target&&target.id!==actor.id;}
 function validNewPassword(newPass,currentPass){return typeof newPass==='string'&&newPass.length>=8&&newPass!==currentPass;}
 function whatsappMessage(member,tempPassword,url,members){return 'السلام عليكم '+displayName(member,members||[member])+'، أنشأت لك حسابًا في بوابة عائلتنا: '+url+'\nالدخول برقم جوالك '+normalizePhone(member.phone)+' أو بريدك '+normalizeEmail(member.email)+'\nكلمة المرور المؤقتة: '+tempPassword+'\nعند أول دخول سيطلب منك تغييرها إلى كلمة مرور خاصة بك.';}
 function canMail(sender,recipient){if(!sender||!recipient||sender.id===recipient.id)return false;if(isParent(sender))return true;return isParent(recipient);}
 function mailRecipients(sender,members){return members.filter(x=>canMail(sender,x));}
 function visibleMail(member,mail){return !!member&&!!mail&&(mail.fromId===member.id||(mail.toIds||[]).includes(member.id));}
 function unreadMail(member,messages){return messages.filter(x=>visibleMail(member,x)&&x.fromId!==member.id&&!(x.readBy||[]).includes(member.id)&&!(x.archivedBy||[]).includes(member.id)).length;}
 function duplicateShopping(items,name){const n=name.trim().replace(/\s+/g,' ');return items.some(x=>!x.archived&&x.status!=='done'&&x.name.trim().replace(/\s+/g,' ')===n);}
 function parseDate(v){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v||''));if(!m)return null;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3]?d:null;}
 function validBirthDate(v,todayStr){const d=parseDate(v);if(!d)return false;const t=parseDate(todayStr)||new Date();return d<=t&&d.getUTCFullYear()>=1900;}
 function ageFromBirthDate(birthDate,todayStr){const b=parseDate(birthDate),t=parseDate(todayStr);if(!b||!t||b>t)return null;let years=t.getUTCFullYear()-b.getUTCFullYear(),months=t.getUTCMonth()-b.getUTCMonth();if(t.getUTCDate()<b.getUTCDate())months--;if(months<0){years--;months+=12;}return{years,months};}
 function formatAge(birthDate,todayStr){const a=ageFromBirthDate(birthDate,todayStr);if(!a)return '--';const y=a.years===0?'':a.years===1?'سنة واحدة':a.years===2?'سنتان':a.years+' سنة';const mo=a.months===0?'':a.months===1?'شهر واحد':a.months===2?'شهران':a.months+' أشهر';return [y,mo].filter(Boolean).join(' و')||'أقل من شهر';}
 function canSeeBirthDate(viewer,member){return !!viewer&&!!member&&(isParent(viewer)||viewer.id===member.id);}
 function upcomingBirthdays(members,viewer,todayStr,withinDays=30){const t=parseDate(todayStr);if(!t)return[];return members.filter(m=>m.birthDate&&canSeeBirthDate(viewer,m)).map(m=>{const b=parseDate(m.birthDate);if(!b)return null;const mk=y=>{const d=new Date(Date.UTC(y,b.getUTCMonth(),b.getUTCDate()));if(d.getUTCMonth()!==b.getUTCMonth())d.setUTCDate(0);return d;};let next=mk(t.getUTCFullYear());if(next<t)next=mk(t.getUTCFullYear()+1);const days=Math.round((next-t)/86400000);return{memberId:m.id,name:displayName(m,members),date:next.toISOString().slice(0,10),daysUntil:days,turningAge:next.getUTCFullYear()-b.getUTCFullYear()};}).filter(x=>x&&x.daysUntil<=withinDays).sort((a,b)=>a.daysUntil-b.daysUntil);}
 function canSeeSalary(m){return !!m&&m.role==='owner';}
 function salaryDateForMonth(year,month){let day=27;const dow=new Date(Date.UTC(year,month-1,27)).getUTCDay();if(dow===5)day=26;else if(dow===6)day=28;return new Date(Date.UTC(year,month-1,day)).toISOString().slice(0,10);}
 function nextSalaryDate(todayStr){const t=parseDate(todayStr);if(!t)return null;let y=t.getUTCFullYear(),mo=t.getUTCMonth()+1;let d=salaryDateForMonth(y,mo);if(d<todayStr){mo++;if(mo>12){mo=1;y++;}d=salaryDateForMonth(y,mo);}const days=Math.round((parseDate(d)-t)/86400000);return{date:d,daysUntil:days,isToday:days===0};}
 function salaryCountdown(now){const n=now instanceof Date?now:new Date(now);if(isNaN(n))return null;const todayStr=n.toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});const next=nextSalaryDate(todayStr);if(!next)return null;const target=new Date(next.date+'T00:00:00+03:00');const ms=Math.max(0,target-n);return{date:next.date,days:Math.floor(ms/86400000),hours:Math.floor(ms%86400000/3600000),isToday:next.isToday};}
 function num(v){const n=Number(v);return v===''||v===null||v===undefined||!isFinite(n)||n<0?null:n;}
 function round2(v){return Math.round((v+Number.EPSILON)*100)/100;}
 function salaryTotals(salary,monthKey){if(!salary)return null;
  const basic=num(salary.basic),transport=num(salary.transportAllowance),nature=num(salary.natureAllowance),allowances=num(salary.allowances);
  const annualIncrement=num(salary.annualIncrement);
  const ex=(salary.extras&&salary.extras[monthKey])||{};
  const overtime=num(ex.overtime),rewards=num(ex.rewards),gifts=num(ex.gifts);
  const additions=num(ex.additions),deductions=num(ex.deductions),lumpSum=num(ex.lumpSum);
  const grossParts=[basic,transport,nature,allowances];
  const grossSalary=grossParts.some(x=>x!==null)?round2(grossParts.reduce((a,x)=>a+(x||0),0)):null;
  const manualRetirement=num(salary.retirementDeduction);
  const retirementDeduction=manualRetirement!==null?round2(manualRetirement):(basic!==null?round2(basic*0.09):null);
  const extraParts=[overtime,rewards,gifts];
  const extraTotal=extraParts.some(x=>x!==null)?round2(extraParts.reduce((a,x)=>a+(x||0),0)):null;
  const hasNet=grossSalary!==null||retirementDeduction!==null||deductions!==null||additions!==null||lumpSum!==null||extraTotal!==null;
  const netSalary=hasNet?round2((grossSalary||0)-(retirementDeduction||0)-(deductions||0)+(additions||0)+(lumpSum||0)+(extraTotal||0)):null;
  return{basic,transportAllowance:transport,natureAllowance:nature,allowances,grossSalary,retirementDeduction,retirementIsAuto:manualRetirement===null&&basic!==null,deductions,annualIncrement,additions,lumpSum,overtime,rewards,gifts,extraTotal,netSalary,baseTotal:grossSalary,grandTotal:netSalary};}
 // --- Header date: Hijri (Umm al-Qura) + Gregorian, no duplication (v0.12.0) ---
 // Bare 'ar-SA' defaults to the Islamic calendar in iPhone Safari, which made
 // both halves Hijri. Pin each calendar explicitly: islamic-umalqura for the
 // Hijri half and gregory for the Gregorian half, whatever the device default.
 function headerDateLine(date){const d=date instanceof Date?date:new Date(date);if(isNaN(d))return '--';
  const hijri=d.toLocaleDateString('ar-SA-u-ca-islamic-umalqura',{timeZone:'Asia/Riyadh',weekday:'long',day:'numeric',month:'long',year:'numeric'});
  let gregorian=d.toLocaleDateString('ar-SA-u-ca-gregory',{timeZone:'Asia/Riyadh',day:'numeric',month:'long',year:'numeric'});
  if(!gregorian.trim().endsWith('م'))gregorian+=' م';
  return hijri+' • '+gregorian;}
 function todayItems(state,member,dateStr){return{tasks:state.tasks.filter(t=>visibleTask(member,t,state.settings)&&t.dueDate===dateStr&&t.status!=='done'&&t.status!=='approved'),shopping:state.shopping.filter(x=>!x.archived&&x.status!=='done'),events:state.events.filter(e=>visibleEvent(member,e,state.settings)&&e.date===dateStr)};}
 // --- Child requests, household budget, age-banded tasks, monthly points (v0.4.0) ---
 const AGE_BANDS=[
  {id:'under6',label:'أقل من 6 سنوات',min:0,max:5,examples:'ترتيب ألعابه، وضع ملابسه في مكانها',suggestedPoints:5},
  {id:'6to9',label:'6 إلى 9 سنوات',min:6,max:9,examples:'ترتيب غرفته، تجهيز حقيبة المدرسة، سقي النبات',suggestedPoints:10},
  {id:'10to12',label:'10 إلى 12 سنة',min:10,max:12,examples:'غسل الصحون، ترتيب المجلس، مساعدة في المقاضي',suggestedPoints:15},
  {id:'13to15',label:'13 إلى 15 سنة',min:13,max:15,examples:'تنظيف السيارة من الداخل، تجهيز وجبة بسيطة، متابعة أخ أصغر في واجب',suggestedPoints:20},
  {id:'16plus',label:'16 سنة فأكثر',min:16,max:200,examples:'مشوار قريب، صيانة بسيطة، تنظيم مخزن أو ملفات',suggestedPoints:25}];
 function ageBand(birthDate,todayStr){const a=ageFromBirthDate(birthDate,todayStr);if(!a)return null;return AGE_BANDS.find(b=>a.years>=b.min&&a.years<=b.max)||null;}
 function isChild(m){return !!m&&(m.role==='son'||m.role==='daughter');}
 function canAssignTask(m){return isParent(m);}
 function canClaimTask(m,t){return !!m&&!!t&&t.assigneeId===m.id&&(t.status==='new'||t.status==='returned');}
 function canApproveTask(m,t){return isParent(m)&&!!t&&t.status==='claimed';}
 function monthKeyOf(dateStr){return String(dateStr||'').slice(0,7);}
 function taskPointsInMonth(tasks,memberId,monthKey){return (tasks||[]).filter(t=>t.assigneeId===memberId&&t.status==='approved'&&monthKeyOf(t.approvedDate||t.dueDate)===monthKey).reduce((a,t)=>a+(Number(t.points)||0),0);}
 function approvedTasksInMonth(tasks,memberId,monthKey){return (tasks||[]).filter(t=>t.assigneeId===memberId&&t.status==='approved'&&monthKeyOf(t.approvedDate||t.dueDate)===monthKey);}
 function pointsMonths(tasks){return [...new Set((tasks||[]).filter(t=>t.status==='approved').map(t=>monthKeyOf(t.approvedDate||t.dueDate)).filter(Boolean))].sort().reverse();}
 function rewardAchieved(points,reward){const target=reward?num(reward.targetPoints):null;return target!==null&&target>0&&points>=target;}
 function validRequest(r){if(!r||!String(r.title||'').trim())return false;if(!['private','general'].includes(r.scope))return false;if(!['paid','free'].includes(r.costType))return false;if(r.costType==='paid'&&!(Number(r.estimatedCost)>0))return false;if(!Array.isArray(r.toParentIds)||!r.toParentIds.length)return false;return true;}
 function visibleRequest(m,r){if(!m||!r||r.archived)return false;if(r.createdBy===m.id)return true;if(isParent(m)&&(r.toParentIds||[]).includes(m.id))return true;if(r.scope==='general')return true;return false;}
 function canDecideRequest(m,r){return isParent(m)&&!!r&&(r.toParentIds||[]).includes(m.id)&&r.status==='pending';}
 function canPurchaseRequest(m,r){return isParent(m)&&!!r&&r.costType==='paid'&&r.status==='approved';}
 function budgetForMonth(budget,monthKey){if(!budget)return null;const override=budget.months?num(budget.months[monthKey]):null;return override!==null?override:num(budget.monthly);}
 function budgetSummary(state,monthKey){const budget=budgetForMonth(state.budget,monthKey);const spent=(state.expenses||[]).filter(e=>!e.archived&&monthKeyOf(e.date)===monthKey&&expenseFundingSource(e)!=='wifeAllowance').reduce((a,e)=>a+(Number(e.amount)||0),0);const committed=(state.requests||[]).filter(r=>!r.archived&&r.costType==='paid'&&r.status==='approved'&&requestFundingSource(r,state.members)!=='wifeAllowance').reduce((a,r)=>a+(Number(r.estimatedCost)||0),0);return{budget,spent,committed,remaining:budget===null?null:budget-spent,remainingAfterCommitted:budget===null?null:budget-spent-committed};}
 // --- Wife allowance + request funding source (v0.9.0) ---
 // A paid child request is funded by whoever approved it: mother-approved
 // purchases deduct from the wife's weekly/monthly allowance; father-approved
 // purchases are paid from his salary and the household budget. Legacy
 // expenses/requests without a stored source stay on the household budget.
 function fundingSourceForApprover(m){if(!m)return null;if(m.role==='wife')return 'wifeAllowance';if(m.role==='owner')return 'ownerSalary';return null;}
 function requestFundingSource(r,members){if(!r||r.costType!=='paid')return null;if(r.fundingSource==='wifeAllowance'||r.fundingSource==='ownerSalary')return r.fundingSource;const decider=(members||[]).find(m=>m.id===r.decidedBy);return fundingSourceForApprover(decider)||'ownerSalary';}
 function expenseFundingSource(e){return e&&e.fundingSource==='wifeAllowance'?'wifeAllowance':'ownerSalary';}
 function fundingSourceLabel(source){return source==='wifeAllowance'?'مصروف الأم':'راتب الأب وميزانية البيت';}
 function canSetWifeAllowance(m){return !!m&&m.role==='owner';}
 function validWifeAllowance(amount,period){return ['weekly','monthly'].includes(period)&&(amount===null||amount===undefined||(isFinite(Number(amount))&&Number(amount)>=0));}
 function allowancePeriod(dateStr,period){const d=parseDate(dateStr);if(!d)return null;const iso=x=>x.toISOString().slice(0,10);
  if(period==='weekly'){const start=new Date(d);start.setUTCDate(d.getUTCDate()-d.getUTCDay());const end=new Date(start);end.setUTCDate(start.getUTCDate()+6);return{period:'weekly',key:'week-'+iso(start),start:iso(start),end:iso(end),label:'الأسبوع من '+iso(start)+' إلى '+iso(end)};}
  const start=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1));const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0));return{period:'monthly',key:iso(start).slice(0,7),start:iso(start),end:iso(end),label:'شهر '+iso(start).slice(0,7)};}
 function wifeAllowanceSummary(state,dateStr){const cfg=state.wifeAllowance||{};const period=['weekly','monthly'].includes(cfg.period)?cfg.period:'monthly';const amount=num(cfg.amount);const range=allowancePeriod(dateStr,period);
  const inRange=d=>!!range&&d>=range.start&&d<=range.end;
  const childRequestSpent=(state.expenses||[]).filter(e=>!e.archived&&expenseFundingSource(e)==='wifeAllowance'&&inRange(e.date)).reduce((a,e)=>a+(Number(e.amount)||0),0);
  const moves=(state.wifeAllowanceMovements||[]).filter(x=>!x.archived&&inRange(x.date));
  const sumType=t=>moves.filter(x=>x.type===t).reduce((a,x)=>a+(Number(x.amount)||0),0);
  const wifeSpend=sumType('wifeSpend'),supportCredits=sumType('supportCredit'),topUps=sumType('ownerTopUp'),returns=sumType('supportReturn');
  const credits=supportCredits+topUps,spent=childRequestSpent+wifeSpend;
  const committed=(state.requests||[]).filter(r=>!r.archived&&r.costType==='paid'&&r.status==='approved'&&requestFundingSource(r,state.members)==='wifeAllowance').reduce((a,r)=>a+(Number(r.estimatedCost)||0),0);
  const remaining=amount===null?null:round2(amount+credits-returns-spent);
  return{amount,period,range,spent:round2(spent),childRequestSpent:round2(childRequestSpent),wifeSpend:round2(wifeSpend),credits:round2(credits),supportCredits:round2(supportCredits),topUps:round2(topUps),returns:round2(returns),committed:round2(committed),remaining,remainingAfterCommitted:remaining===null?null:round2(remaining-committed)};}
 // --- Wife allowance movements, support requests and owner top-ups (v0.10.0) ---
 // The wife may spend from her own allowance on household groceries, or ask
 // her husband for estimated financial support: approval credits her balance,
 // she records spending from that support, and any leftover she returns is
 // deducted from her balance and handed back to him. The head of family sees
 // her remaining balance and may top it up by a transfer. Every movement is
 // kept in one ledger for both parents; child-request purchases already
 // recorded as wifeAllowance expenses appear in the same ledger without
 // being counted twice. Support/top-up money is tracked in her ledger only,
 // so it is never double-counted in the household budget.
 const WIFE_MOVEMENT_LABELS={wifeSpend:'صرف الزوجة من مصروفها على مقاضي البيت',supportCredit:'دعم مالي معتمد من الزوج',supportReturn:'إرجاع متبقي دعم إلى الزوج',ownerTopUp:'دعم رصيد الزوجة بتحويل من الزوج',childRequestSpend:'شراء طلب ابن اعتمدته الأم'};
 function validMoneyAmount(v){const n=Number(v);return isFinite(n)&&n>0;}
 function canRecordWifeSpend(m){return !!m&&m.role==='wife';}
 function canRequestWifeSupport(m){return !!m&&m.role==='wife';}
 function canDecideWifeSupport(m,r){return !!m&&m.role==='owner'&&!!r&&!r.archived&&r.status==='pending';}
 function canTopUpWifeAllowance(m){return !!m&&m.role==='owner';}
 function validWifeSupportRequest(r){return !!r&&!!String(r.reason||'').trim()&&validMoneyAmount(r.estimatedAmount);}
 function wifeSupportSummary(state,r){if(!r)return null;const approvedAmount=r.status==='approved'||r.status==='settled'?Number(r.approvedAmount??r.estimatedAmount)||0:0;
  const moves=(state.wifeAllowanceMovements||[]).filter(x=>!x.archived&&x.supportRequestId===r.id);
  const spent=moves.filter(x=>x.type==='wifeSpend').reduce((a,x)=>a+(Number(x.amount)||0),0);
  const returned=moves.filter(x=>x.type==='supportReturn').reduce((a,x)=>a+(Number(x.amount)||0),0);
  return{approvedAmount:round2(approvedAmount),spent:round2(spent),returned:round2(returned),outstanding:round2(Math.max(0,approvedAmount-spent-returned))};}
 function canReturnWifeSupport(state,m,r){return !!m&&m.role==='wife'&&!!r&&!r.archived&&r.status==='approved'&&wifeSupportSummary(state,r).outstanding>0;}
 function validWifeSupportReturn(state,r,amount){return !!r&&r.status==='approved'&&validMoneyAmount(amount)&&Number(amount)<=wifeSupportSummary(state,r).outstanding+0.001;}
 function validWifeSpend(state,spend){if(!spend||!String(spend.title||'').trim()||!validMoneyAmount(spend.amount))return false;
  if(!spend.supportRequestId)return true;
  const r=(state.wifeSupportRequests||[]).find(x=>x.id===spend.supportRequestId);
  return !!r&&r.status==='approved'&&Number(spend.amount)<=wifeSupportSummary(state,r).outstanding+0.001;}
 function wifeAllowanceLedger(state){const moves=(state.wifeAllowanceMovements||[]).filter(x=>!x.archived).map(x=>({id:x.id,type:x.type,label:WIFE_MOVEMENT_LABELS[x.type]||x.type,title:x.title||x.reason||'',amount:round2(Number(x.amount)||0),signedAmount:round2((x.type==='supportCredit'||x.type==='ownerTopUp'?1:-1)*(Number(x.amount)||0)),date:x.date,createdBy:x.createdBy||null,supportRequestId:x.supportRequestId||null}));
  const childSpends=(state.expenses||[]).filter(e=>!e.archived&&expenseFundingSource(e)==='wifeAllowance').map(e=>({id:e.id,type:'childRequestSpend',label:WIFE_MOVEMENT_LABELS.childRequestSpend,title:e.title||'',amount:round2(Number(e.amount)||0),signedAmount:round2(-(Number(e.amount)||0)),date:e.date,createdBy:e.recordedBy||e.approvedBy||null,supportRequestId:null,requestId:e.requestId||null}));
  return [...moves,...childSpends].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.id).localeCompare(String(a.id)));}
 // --- Task WhatsApp alerts + in-portal due alerts (v0.8.0) ---
 // WhatsApp is manual only: the portal prepares the message and an optional
 // wa.me link; the assigner copies or opens it and sends it themself.
 function whatsappPhone(v){const p=normalizePhone(v);return validPhone(p)?'966'+p.slice(1):null;}
 function taskWhatsappMessage(task,assignee,assigner,url,members){
  const lines=['السلام عليكم '+displayName(assignee,members||[assignee])+'، عندك مهمة جديدة في بوابة عائلتنا:','المهمة: '+String(task.title||'').trim(),'الموعد: '+(task.dueDate||'--')];
  if(task.points!==null&&task.points!==undefined&&task.points!=='')lines.push('النقاط عند اعتماد الإنجاز: '+task.points);
  if(String(task.note||'').trim())lines.push('ملاحظة: '+String(task.note).trim());
  lines.push('كلّفها: '+displayName(assigner,members||[assigner]));
  if(url)lines.push('رابط البوابة: '+url);
  lines.push('بعد تنفيذها ادخل البوابة وأكّد إنجازها من مهام الأبناء والمشاوير.');
  return lines.join('\n');}
 function whatsappLink(member,text){const ph=whatsappPhone(member&&member.phone);return ph?'https://wa.me/'+ph+'?text='+encodeURIComponent(text||''):null;}
 function taskAssignmentMail(task,assigner,assignee,members){
  const lines=['كلّفك '+displayName(assigner,members||[assigner])+' بمهمة جديدة: '+String(task.title||'').trim(),'الموعد: '+(task.dueDate||'--')];
  if(task.points!==null&&task.points!==undefined&&task.points!=='')lines.push('النقاط عند اعتماد الإنجاز: '+task.points);
  if(String(task.note||'').trim())lines.push('ملاحظة: '+String(task.note).trim());
  lines.push('افتح تبويب مهام الأبناء والمشاوير، وبعد تنفيذها أكّد إنجازها.');
  return{subject:'مهمة جديدة: '+String(task.title||'').trim(),body:lines.join('\n')};}
 function activeAssignedTasks(tasks,member){return (tasks||[]).filter(t=>!!member&&t.assigneeId===member.id&&!t.archived&&(t.status==='new'||t.status==='returned'));}
 function taskDueAlerts(tasks,member,todayStr){const t=parseDate(todayStr);if(!t||!member)return[];return activeAssignedTasks(tasks,member).map(task=>{const d=parseDate(task.dueDate);if(!d)return null;const daysUntil=Math.round((d-t)/86400000);if(daysUntil>1)return null;const kind=daysUntil<0?'overdue':daysUntil===0?'today':'tomorrow';const label=daysUntil<0?'متأخرة منذ '+Math.abs(daysUntil)+(Math.abs(daysUntil)===1?' يوم':' أيام'):daysUntil===0?'موعدها اليوم':'موعدها غدًا — تنبيه قبل الموعد';return{...task,daysUntil,kind,label};}).filter(Boolean).sort((a,b)=>a.daysUntil-b.daysUntil||String(a.title).localeCompare(String(b.title)));}
 // --- Cloud migration planner: local state -> Firestore docs (study, not published) ---
 // Pure planning only: given the local state and a map from each local member id
 // to that member's Firebase Auth uid, produce the exact documents to write.
 // Password hashes never leave the device (Auth owns passwords); birth dates go
 // to members/{uid}/private/profile; every member reference is remapped to the
 // Auth uid. Item document ids keep their local ids, so re-running the upload
 // overwrites the same documents instead of duplicating them (idempotent).
 const MEMBER_REF_FIELDS=['assigneeId','createdBy','decidedBy','purchasedBy','recordedBy','approvedBy','requestedBy','ownerId','fromId','by'];
 const MEMBER_REF_LIST_FIELDS=['toIds','toParentIds','readBy','archivedBy'];
 function remapMemberRefs(item,idMap,warnings,collection){
  const out={...item};
  for(const f of MEMBER_REF_FIELDS){
   if(out[f]!==undefined&&out[f]!==null&&out[f]!==''){
    if(idMap[out[f]])out[f]=idMap[out[f]];
    else warnings.push(collection+': مرجع عضو غير معروف في '+f+' ('+out[f]+')');
   }
  }
  for(const f of MEMBER_REF_LIST_FIELDS){
   if(Array.isArray(out[f]))out[f]=out[f].map(x=>{
    if(idMap[x])return idMap[x];
    warnings.push(collection+': مرجع عضو غير معروف في '+f+' ('+x+')');return x;
   });
  }
  return out;
 }
 function buildCloudMigration(state,idMap,familyId){
  const errors=[],warnings=[],docs=[];
  const members=(state&&state.members)||[];
  const owners=members.filter(m=>m.role==='owner');
  if(!familyId)errors.push('لا معرّف عائلة سحابية بعد.');
  if(owners.length!==1)errors.push('يلزم رب أسرة واحد بالضبط، والموجود '+owners.length+'.');
  for(const m of members){
   if(!idMap||!idMap[m.id])errors.push('لا حساب سحابي بعد للعضو: '+(m.name||m.id));
   if(!validPhone(m.phone))errors.push('جوال غير صحيح للعضو: '+(m.name||m.id));
   if(!validEmail(m.email))errors.push('بريد غير صحيح للعضو: '+(m.name||m.id));
   if(duplicateMember(members,m.phone,m.email,m.id))errors.push('جوال أو بريد مكرر للعضو: '+(m.name||m.id));
  }
  if(errors.length)return{ok:false,errors,warnings,docs:[],counts:{}};
  const base='families/'+familyId;
  docs.push({path:base,data:{ownerId:idMap[owners[0].id],schemaVersion:1,migratedFromLocal:true}});
  for(const m of members){
   const uid=idMap[m.id];
   const data={name:m.name||'',phone:normalizePhone(m.phone),email:normalizeEmail(m.email),role:m.role,mustChangePassword:!!m.mustChangePassword};
   if(m.firstName)data.firstName=m.firstName;
   docs.push({path:base+'/members/'+uid,data});
   docs.push({path:base+'/members/'+uid+'/private/profile',data:{birthDate:m.birthDate||''}});
   docs.push({path:'userFamilies/'+uid,data:{familyId,role:m.role}});
  }
  const collections=['tasks','shopping','events','messages','requests','expenses','wifeAllowanceMovements','wifeSupportRequests','audit'];
  for(const col of collections){
   for(const item of (state[col]||[])){
    if(!item||!item.id){warnings.push(col+': عنصر بلا معرّف تُرك دون ترحيل.');continue;}
    docs.push({path:base+'/'+col+'/'+item.id,data:{...remapMemberRefs(item,idMap,warnings,col),migratedFromLocal:true}});
   }
  }
  if(state.salary)docs.push({path:base+'/salary/current',data:{...state.salary}});
  if(state.budget)docs.push({path:base+'/budget/current',data:{...state.budget}});
  if(state.wifeAllowance)docs.push({path:base+'/wifeAllowance/current',data:{...state.wifeAllowance}});
  if(state.reward)docs.push({path:base+'/reward/current',data:{...state.reward}});
  if(state.settings)docs.push({path:base+'/settings/current',data:JSON.parse(JSON.stringify(state.settings))});
  const counts={};
  for(const d of docs){const key=d.path.split('/').slice(0,3).join('/');counts[key]=(counts[key]||0)+1;}
  // A document must never carry a local password hash to the cloud.
  for(const d of docs){if(d.data&&'pass' in d.data)delete d.data.pass;}
  return{ok:true,errors,warnings,docs,counts};
 }
 function localBackupJson(state,now=Date.now()){
  // Full local backup for the head of family's own device only: it contains
  // password hashes, so it is downloaded locally and never uploaded anywhere.
  return JSON.stringify({kind:'family-portal-family-backup',scope:'family',version:'0.12.11',
   exportedAt:new Date(now).toISOString(),app:'family-portal',state},null,2);
 }
 function parseLocalBackup(input){
  let obj=input;
  if(typeof input==='string'){try{obj=JSON.parse(input)}catch(e){throw new Error('الملف ليس نسخة احتياطية صالحة؛ اختر ملف نسخة بوابة عائلتنا الذي نزّلته')}}
  if(!obj||obj.app!=='family-portal'||!obj.state||typeof obj.state!=='object')
   throw new Error('هذه ليست نسخة احتياطية لبوابة عائلتنا؛ اختر ملف نسختها');
  const raw=obj.state;
  if(!Array.isArray(raw.members)||!raw.members.some(m=>m&&m.role==='owner'))
   throw new Error('نسخة العائلة ناقصة أو تالفة: لا حساب رب أسرة فيها');
  const st={...emptyState(),...JSON.parse(JSON.stringify(raw))};
  for(const k of['tasks','shopping','events','messages','requests','expenses','wifeAllowanceMovements','wifeSupportRequests','audit'])
   if(!Array.isArray(st[k]))st[k]=[];
  st.salary=st.salary||null;st.budget=st.budget||{monthly:null,months:{}};
  st.wifeAllowance=st.wifeAllowance||{amount:null,period:'monthly'};
  st.reward=st.reward||{description:'',targetPoints:null};
  st.settings={...structuredClone(DEFAULT_SETTINGS),...(st.settings||{})};
  st.version='0.12.11';
  return{exportedAt:obj.exportedAt||null,state:st};
 }
 // إعادة ضبط بيانات العائلة لرب الأسرة: تبقى حسابات الأفراد والصلاحيات للدخول،
 // وتُمسح بيانات البيت اليومية والراتب والميزانية والمصروف والمكافأة والسجل.
 function resetFamilyState(state){
  const next=JSON.parse(JSON.stringify(state));
  next.tasks=[];next.shopping=[];next.events=[];next.messages=[];next.requests=[];
  next.expenses=[];next.salary=null;next.budget={monthly:null,months:{}};
  next.wifeAllowance={amount:null,period:'monthly'};next.wifeAllowanceMovements=[];
  next.wifeSupportRequests=[];next.reward={description:'',targetPoints:null};next.audit=[];
  next.version='0.12.11';return next;
 }
 return{ROLES,DEFAULT_SETTINGS,AGE_BANDS,emptyState,buildCloudMigration,localBackupJson,parseLocalBackup,resetFamilyState,isParent,isChild,can,visibleTask,visibleEvent,duplicateShopping,todayItems,normalizePhone,normalizeEmail,validPhone,validEmail,findByLogin,duplicateMember,normalizeName,ownerMember,isChildRole,childFirstName,displayName,memberNameForRole,validateMemberName,canOwnerCorrectMember,validateMemberCorrection,applyMemberCorrection,validateContactUpdate,applyContactUpdate,canUpdateOwnContact,canOwnerUpdateContact,validNewPassword,whatsappMessage,canMail,mailRecipients,visibleMail,unreadMail,validBirthDate,ageFromBirthDate,formatAge,canSeeBirthDate,upcomingBirthdays,canSeeSalary,salaryDateForMonth,nextSalaryDate,salaryCountdown,salaryTotals,ageBand,canAssignTask,canClaimTask,canApproveTask,monthKeyOf,taskPointsInMonth,approvedTasksInMonth,pointsMonths,rewardAchieved,validRequest,visibleRequest,canDecideRequest,canPurchaseRequest,budgetForMonth,budgetSummary,fundingSourceForApprover,requestFundingSource,expenseFundingSource,fundingSourceLabel,canSetWifeAllowance,validWifeAllowance,allowancePeriod,wifeAllowanceSummary,WIFE_MOVEMENT_LABELS,validMoneyAmount,canRecordWifeSpend,canRequestWifeSupport,canDecideWifeSupport,canTopUpWifeAllowance,validWifeSupportRequest,wifeSupportSummary,canReturnWifeSupport,validWifeSupportReturn,validWifeSpend,wifeAllowanceLedger,whatsappPhone,taskWhatsappMessage,whatsappLink,taskAssignmentMail,activeAssignedTasks,taskDueAlerts,headerDateLine};
})();
if(typeof module!=='undefined')module.exports=FamilyCore;
