'use strict';
const FamilyCore=(()=>{
 const ROLES={owner:'مدير العائلة',wife:'الزوجة — شريكة إدارة البيت',son:'الابن',daughter:'الابنة'};
 const DEFAULT_SETTINGS={wifePartner:true,wifeSections:{tasks:true,shopping:true,events:true},childCanAddShopping:true,childCanAddTask:true,childSeesFamilyEvents:true};
 function emptyState(){return{version:'0.1.0',members:[],invites:[],tasks:[],shopping:[],events:[],settings:structuredClone(DEFAULT_SETTINGS),audit:[]};}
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
 function inviteValid(inv,now=Date.now()){return !!inv&&!inv.usedBy&&!inv.archived&&inv.expiresAt>now;}
 function duplicateShopping(items,name){const n=name.trim().replace(/\s+/g,' ');return items.some(x=>!x.archived&&x.status!=='done'&&x.name.trim().replace(/\s+/g,' ')===n);}
 function todayItems(state,member,dateStr){return{tasks:state.tasks.filter(t=>visibleTask(member,t,state.settings)&&t.dueDate===dateStr&&t.status!=='done'),shopping:state.shopping.filter(x=>!x.archived&&x.status!=='done'),events:state.events.filter(e=>visibleEvent(member,e,state.settings)&&e.date===dateStr)};}
 return{ROLES,DEFAULT_SETTINGS,emptyState,isParent,can,visibleTask,visibleEvent,inviteValid,duplicateShopping,todayItems};
})();
if(typeof module!=='undefined')module.exports=FamilyCore;
