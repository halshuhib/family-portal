const assert=require('assert');const C=require('../assets/core.js');
const owner={id:'o',role:'owner'},wife={id:'w',role:'wife'},son={id:'s',role:'son'},daughter={id:'d',role:'daughter'};
assert.equal(C.can(owner,'settings'),true);
assert.equal(C.can(wife,'tasks.add'),true);
assert.equal(C.can(son,'shopping.add'),true);
assert.equal(C.can(son,'events.add'),false);
const s=C.emptyState();s.settings.childCanAddShopping=false;assert.equal(C.can(son,'shopping.add',s.settings),false);
assert.equal(C.visibleTask(son,{assigneeId:'s',createdBy:'o'},C.DEFAULT_SETTINGS),true);
assert.equal(C.visibleTask(son,{assigneeId:'d',createdBy:'o'},C.DEFAULT_SETTINGS),false);
assert.equal(C.visibleTask(wife,{assigneeId:'d',createdBy:'o'},C.DEFAULT_SETTINGS),true);
assert.equal(C.visibleEvent(son,{scope:'parents',ownerId:'o'},C.DEFAULT_SETTINGS),false);
assert.equal(C.visibleEvent(daughter,{scope:'family',ownerId:'o'},C.DEFAULT_SETTINGS),true);
assert.equal(C.duplicateShopping([{name:'حليب',status:'new'}],' حليب '),true);
assert.equal(C.duplicateShopping([{name:'حليب',status:'done'}],'حليب'),false);
const st=C.emptyState();st.tasks.push({title:'م',assigneeId:'s',createdBy:'o',dueDate:'2026-12-24',status:'new'});st.shopping.push({name:'خبز',status:'new'});st.events.push({title:'موعد',scope:'family',ownerId:'o',date:'2026-12-24'});
const t=C.todayItems(st,son,'2026-12-24');assert.equal(t.tasks.length+t.shopping.length+t.events.length,3);

assert.equal(C.normalizePhone('+966 55 123 4567'),'0551234567');
assert.equal(C.validPhone('0551234567'),true);assert.equal(C.validPhone('123'),false);
assert.equal(C.validEmail('A@B.com'),true);
const mem=[{id:'w',name:'زوجة',phone:'0551234567',email:'wife@example.com',role:'wife'}];
assert.equal(C.findByLogin(mem,'+966551234567').id,'w');
assert.equal(C.findByLogin(mem,'WIFE@example.com').id,'w');
assert.equal(C.duplicateMember(mem,'0551234567','other@example.com'),true);
assert.equal(C.duplicateMember(mem,'0559999999','wife@example.com'),true);
const wa=C.whatsappMessage(mem[0],'Temp1234','https://example.test/');assert.ok(wa.includes('Temp1234')&&wa.includes('0551234567'));

assert.equal(C.canMail(owner,son),true);assert.equal(C.canMail(son,owner),true);assert.equal(C.canMail(son,daughter),false);
const mail={fromId:'o',toIds:['w','s'],readBy:['o'],archivedBy:[]};
assert.equal(C.visibleMail(son,mail),true);assert.equal(C.visibleMail(daughter,mail),false);
assert.equal(C.unreadMail(son,[mail]),1);assert.equal(C.unreadMail(owner,[mail]),0);

assert.equal(C.validBirthDate('2010-06-15','2026-12-23'),true);
assert.equal(C.validBirthDate('2027-01-01','2026-12-23'),false);
assert.equal(C.validBirthDate('2010-02-30','2026-12-23'),false);
assert.deepEqual(C.ageFromBirthDate('2010-06-15','2026-12-23'),{years:16,months:6});
assert.deepEqual(C.ageFromBirthDate('2010-12-25','2026-12-23'),{years:15,months:11});
assert.equal(C.formatAge('2010-06-15','2026-12-23'),'16 سنة و6 أشهر');
assert.equal(C.formatAge('','2026-12-23'),'--');
assert.equal(C.canSeeBirthDate(owner,son),true);assert.equal(C.canSeeBirthDate(wife,son),true);
assert.equal(C.canSeeBirthDate(son,son),true);assert.equal(C.canSeeBirthDate(son,daughter),false);
const fam=[{id:'o',name:'أب',role:'owner',birthDate:'1980-01-10'},{id:'s',name:'ابن',role:'son',birthDate:'2010-12-25'},{id:'d',name:'ابنة',role:'daughter',birthDate:'2012-03-01'}];
const up=C.upcomingBirthdays(fam,owner,'2026-12-23',30);assert.equal(up.length,2);assert.equal(up[0].name,'ابن');assert.equal(up[0].daysUntil,2);assert.equal(up[0].turningAge,16);
const upSon=C.upcomingBirthdays(fam,son,'2026-12-23',30);assert.equal(upSon.length,1);assert.equal(upSon[0].memberId,'s');

assert.equal(C.canSeeSalary(owner),true);assert.equal(C.canSeeSalary(wife),false);assert.equal(C.canSeeSalary(son),false);
assert.equal(C.salaryDateForMonth(2026,12),'2026-12-27'); // Sunday: stays 27
assert.equal(C.salaryDateForMonth(2027,8),'2027-08-26'); // Friday 27 -> 26
assert.equal(C.salaryDateForMonth(2027,2),'2027-02-28'); // Saturday 27 -> 28
assert.deepEqual(C.nextSalaryDate('2026-12-23'),{date:'2026-12-27',daysUntil:4,isToday:false});
assert.deepEqual(C.nextSalaryDate('2026-12-27'),{date:'2026-12-27',daysUntil:0,isToday:true});
assert.deepEqual(C.nextSalaryDate('2026-12-28'),{date:'2027-01-27',daysUntil:30,isToday:false});
assert.deepEqual(C.nextSalaryDate('2027-08-26'),{date:'2027-08-26',daysUntil:0,isToday:true});
assert.deepEqual(C.nextSalaryDate('2027-08-27'),{date:'2027-09-27',daysUntil:31,isToday:false});
const cd=C.salaryCountdown(new Date('2026-12-23T10:00:00+03:00'));assert.equal(cd.date,'2026-12-27');assert.equal(cd.days,3);assert.equal(cd.hours,14);
const tot=C.salaryTotals({basic:10000,allowances:1000,natureAllowance:2500,extras:{'2026-12':{overtime:500,rewards:200,gifts:100}}},'2026-12');
assert.equal(tot.baseTotal,13500);assert.equal(tot.extraTotal,800);assert.equal(tot.grandTotal,14300);
assert.equal(C.salaryTotals(null,'2026-12'),null);
assert.equal(C.salaryTotals({basic:null,allowances:null,natureAllowance:null,extras:{}},'2026-12').grandTotal,null);
console.log('family-portal core tests: 56/56 passed');
