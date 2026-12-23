'use strict';
const FamilyCore=(()=>{
 const ROLES={owner:'مدير العائلة',wife:'الزوجة — شريكة إدارة البيت',son:'الابن',daughter:'الابنة'};
 const DEFAULT_SETTINGS={wifePartner:true,wifeSections:{tasks:true,shopping:true,events:true},childCanAddShopping:true,childCanAddTask:true,childSeesFamilyEvents:true};
 function emptyState(){return{version:'0.2.0',members:[],tasks:[],shopping:[],events:[],messages:[],settings:structuredClone(DEFAULT_SETTINGS),audit:[]};}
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
 function normalizePhone(v){let d=String(v||'').replace(/\D/g,'');if(d.startsWith('00966'))d=d.slice(2);if(d.startsWith('966'))d='0'+d.slice(3);return d;}
 function normalizeEmail(v){return String(v||'').trim().toLowerCase();}
 function validPhone(v){return /^05\d{8}$/.test(normalizePhone(v));}
 function validEmail(v){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(v));}
 function findByLogin(members,identifier){const id=String(identifier||'').trim();const phone=normalizePhone(id),email=normalizeEmail(id);return members.find(m=>(phone&&normalizePhone(m.phone)===phone)||(email&&normalizeEmail(m.email)===email))||null;}
 function duplicateMember(members,phone,email,exceptId){const ph=normalizePhone(phone),em=normalizeEmail(email);return members.some(m=>m.id!==exceptId&&((ph&&normalizePhone(m.phone)===ph)||(em&&normalizeEmail(m.email)===em)));}
 function whatsappMessage(member,tempPassword,url){return 'السلام عليكم '+member.name+'، أنشأت لك حسابًا في بوابة عائلتنا: '+url+'\nالدخول برقم جوالك '+normalizePhone(member.phone)+' أو بريدك '+normalizeEmail(member.email)+'\nكلمة المرور المؤقتة: '+tempPassword+'\nعند أول دخول سيطلب منك تغييرها إلى كلمة مرور خاصة بك.';}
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
 function upcomingBirthdays(members,viewer,todayStr,withinDays=30){const t=parseDate(todayStr);if(!t)return[];return members.filter(m=>m.birthDate&&canSeeBirthDate(viewer,m)).map(m=>{const b=parseDate(m.birthDate);if(!b)return null;const mk=y=>{const d=new Date(Date.UTC(y,b.getUTCMonth(),b.getUTCDate()));if(d.getUTCMonth()!==b.getUTCMonth())d.setUTCDate(0);return d;};let next=mk(t.getUTCFullYear());if(next<t)next=mk(t.getUTCFullYear()+1);const days=Math.round((next-t)/86400000);return{memberId:m.id,name:m.name,date:next.toISOString().slice(0,10),daysUntil:days,turningAge:next.getUTCFullYear()-b.getUTCFullYear()};}).filter(x=>x&&x.daysUntil<=withinDays).sort((a,b)=>a.daysUntil-b.daysUntil);}
 function todayItems(state,member,dateStr){return{tasks:state.tasks.filter(t=>visibleTask(member,t,state.settings)&&t.dueDate===dateStr&&t.status!=='done'),shopping:state.shopping.filter(x=>!x.archived&&x.status!=='done'),events:state.events.filter(e=>visibleEvent(member,e,state.settings)&&e.date===dateStr)};}
 return{ROLES,DEFAULT_SETTINGS,emptyState,isParent,can,visibleTask,visibleEvent,duplicateShopping,todayItems,normalizePhone,normalizeEmail,validPhone,validEmail,findByLogin,duplicateMember,whatsappMessage,canMail,mailRecipients,visibleMail,unreadMail,validBirthDate,ageFromBirthDate,formatAge,canSeeBirthDate,upcomingBirthdays};
})();
if(typeof module!=='undefined')module.exports=FamilyCore;
