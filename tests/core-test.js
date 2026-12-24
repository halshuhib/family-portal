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
const up=C.upcomingBirthdays(fam,owner,'2026-12-23',30);assert.equal(up.length,2);assert.equal(up[0].name,'ابن أب');assert.equal(up[0].daysUntil,2);assert.equal(up[0].turningAge,16);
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
// v0.5.0 net salary: gross = basic+transport+nature+allowances; retirement auto 9% of basic (editable);
// net = gross - retirement - deductions + additions + lumpSum + monthly extra income; annual increment excluded.
const tot=C.salaryTotals({basic:10000,transportAllowance:600,natureAllowance:2500,allowances:400,annualIncrement:450,extras:{'2026-12':{deductions:150,additions:300,lumpSum:1000,overtime:500,rewards:200,gifts:100}}},'2026-12');
assert.equal(tot.grossSalary,13500);assert.equal(tot.retirementDeduction,900);assert.equal(tot.retirementIsAuto,true);
assert.equal(tot.extraTotal,800);assert.equal(tot.netSalary,13500-900-150+300+1000+800);
assert.equal(tot.annualIncrement,450); // shown for information only, excluded from net above
const totManual=C.salaryTotals({basic:10000,transportAllowance:600,natureAllowance:2500,allowances:400,retirementDeduction:800,extras:{}},'2026-12');
assert.equal(totManual.retirementDeduction,800);assert.equal(totManual.retirementIsAuto,false);assert.equal(totManual.netSalary,13500-800);
const totRound=C.salaryTotals({basic:12345.67,extras:{}},'2026-12');
assert.equal(totRound.retirementDeduction,1111.11);assert.equal(totRound.netSalary,11234.56);
assert.equal(C.salaryTotals(null,'2026-12'),null);
assert.equal(C.salaryTotals({basic:null,transportAllowance:null,allowances:null,natureAllowance:null,extras:{}},'2026-12').netSalary,null);
assert.equal(C.salaryTotals({basic:null,transportAllowance:null,allowances:null,natureAllowance:null,extras:{}},'2026-12').grossSalary,null);
// v0.4.0: child requests, budget, age-banded tasks, monthly points
assert.equal(C.emptyState().version,'0.12.10');
assert.equal(C.ageBand('2021-06-01','2026-12-23').id,'under6');
assert.equal(C.ageBand('2018-06-01','2026-12-23').id,'6to9');
assert.equal(C.ageBand('2014-06-01','2026-12-23').id,'10to12');
assert.equal(C.ageBand('2012-06-01','2026-12-23').id,'13to15');
assert.equal(C.ageBand('2009-06-01','2026-12-23').id,'16plus');
assert.equal(C.ageBand('','2026-12-23'),null);
assert.equal(C.canAssignTask(owner),true);assert.equal(C.canAssignTask(wife),true);assert.equal(C.canAssignTask(son),false);
const childTask={id:'t1',assigneeId:'s',createdBy:'o',status:'new',points:15,dueDate:'2026-12-24'};
assert.equal(C.canClaimTask(son,childTask),true);assert.equal(C.canClaimTask(daughter,childTask),false);
assert.equal(C.canApproveTask(wife,childTask),false);
childTask.status='claimed';assert.equal(C.canApproveTask(owner,childTask),true);assert.equal(C.canApproveTask(son,childTask),false);
const pointTasks=[{assigneeId:'s',status:'approved',points:15,approvedDate:'2026-12-24'},{assigneeId:'s',status:'approved',points:10,approvedDate:'2026-12-30'},{assigneeId:'s',status:'claimed',points:99,approvedDate:'2026-12-30'},{assigneeId:'s',status:'approved',points:7,approvedDate:'2027-01-02'},{assigneeId:'d',status:'approved',points:20,approvedDate:'2026-12-24'}];
assert.equal(C.taskPointsInMonth(pointTasks,'s','2026-12'),25);
assert.equal(C.taskPointsInMonth(pointTasks,'s','2027-01'),7);
assert.deepEqual(C.pointsMonths(pointTasks),['2027-01','2026-12']);
assert.equal(C.rewardAchieved(25,{targetPoints:25}),true);assert.equal(C.rewardAchieved(24,{targetPoints:25}),false);assert.equal(C.rewardAchieved(99,{targetPoints:null}),false);
const paidReq={id:'r1',title:'حذاء',scope:'private',costType:'paid',estimatedCost:200,reason:'للمدرسة',priority:'مهمة',toParentIds:['o'],createdBy:'s',status:'pending'};
assert.equal(C.validRequest(paidReq),true);
assert.equal(C.validRequest({...paidReq,estimatedCost:0}),false);
assert.equal(C.validRequest({...paidReq,costType:'free',estimatedCost:null}),true);
assert.equal(C.validRequest({...paidReq,toParentIds:[]}),false);
assert.equal(C.visibleRequest(son,paidReq),true);assert.equal(C.visibleRequest(owner,paidReq),true);
assert.equal(C.visibleRequest(wife,paidReq),false);assert.equal(C.visibleRequest(daughter,paidReq),false);
assert.equal(C.visibleRequest(daughter,{...paidReq,scope:'general'}),true);
assert.equal(C.canDecideRequest(owner,paidReq),true);assert.equal(C.canDecideRequest(wife,paidReq),false);
assert.equal(C.canPurchaseRequest(owner,paidReq),false);
paidReq.status='approved';assert.equal(C.canPurchaseRequest(wife,paidReq),true);assert.equal(C.canPurchaseRequest(son,paidReq),false);
const bst=C.emptyState();bst.budget={monthly:3000,months:{'2026-12':2500}};
bst.requests=[{costType:'paid',status:'approved',estimatedCost:200},{costType:'paid',status:'pending',estimatedCost:500}];
bst.expenses=[{amount:300,date:'2026-12-10'},{amount:100,date:'2026-11-10'}];
assert.equal(C.budgetForMonth(bst.budget,'2026-12'),2500);assert.equal(C.budgetForMonth(bst.budget,'2027-01'),3000);
assert.deepEqual(C.budgetSummary(bst,'2026-12'),{budget:2500,spent:300,committed:200,remaining:2200,remainingAfterCommitted:2000});
assert.equal(C.budgetSummary(C.emptyState(),'2026-12').remaining,null);
// v0.6.0: member data update is password/email/phone only
const fam2=[{id:'o',name:'أب',role:'owner',phone:'0550000001',email:'o@example.com',birthDate:'1980-01-10'},{id:'w',name:'زوجة',role:'wife',phone:'0550000002',email:'w@example.com',birthDate:'1985-05-05'},{id:'s',name:'ابن',role:'son',phone:'0550000003',email:'s@example.com',birthDate:'2012-03-01'}];
assert.equal(C.validateContactUpdate(fam2,'s','0550000009','new@example.com'),null);
assert.equal(C.validateContactUpdate(fam2,'s','123','new@example.com'),'invalid-phone');
assert.equal(C.validateContactUpdate(fam2,'s','0550000009','bad'),'invalid-email');
assert.equal(C.validateContactUpdate(fam2,'s','0550000002','new@example.com'),'duplicate');
assert.equal(C.validateContactUpdate(fam2,'s','0550000009','w@example.com'),'duplicate');
assert.equal(C.validateContactUpdate(fam2,'x','0550000009','new@example.com'),'member-not-found');
assert.equal(C.validateContactUpdate(fam2,'s','+966550000003','S@example.com'),null);
const updated=C.applyContactUpdate(fam2,'s','+966 55 000 0009','New@Example.com');
assert.equal(updated.phone,'0550000009');assert.equal(updated.email,'new@example.com');
assert.equal(updated.name,'ابن');assert.equal(updated.birthDate,'2012-03-01');assert.equal(updated.role,'son');
assert.equal(C.applyContactUpdate(fam2,'s','0550000002','x@example.com'),null);
assert.equal(fam2[2].phone,'0550000009');
assert.equal(C.canUpdateOwnContact(fam2[2],'s'),true);assert.equal(C.canUpdateOwnContact(fam2[2],'w'),false);
assert.equal(C.canOwnerUpdateContact(fam2[0],fam2[1]),true);assert.equal(C.canOwnerUpdateContact(fam2[1],fam2[2]),false);
assert.equal(C.validNewPassword('NewPass123','OldPass123'),true);
assert.equal(C.validNewPassword('short','OldPass123'),false);
assert.equal(C.validNewPassword('OldPass123','OldPass123'),false);

// v0.7.0: wife keeps her full name; children enter first name only and display appended to head of family.
// Only the head of family corrects wife/children name and birth date; other data update stays password/email/phone.
const famNames=[
 {id:'o',name:'حسين يوسف الشهيب',role:'owner',phone:'0550000001',email:'o@example.com',birthDate:'1980-01-10'},
 {id:'w',name:'فاطمة محمد العتيبي',role:'wife',phone:'0550000002',email:'w@example.com',birthDate:'1985-05-05'},
 {id:'s',firstName:'عبدالعزيز',name:'عبدالعزيز حسين يوسف الشهيب',role:'son',phone:'0550000003',email:'s@example.com',birthDate:'2012-03-01'},
 {id:'d',name:'نورة',role:'daughter',phone:'0550000004',email:'d@example.com',birthDate:'2014-04-02'}];
assert.equal(C.displayName(famNames[1],famNames),'فاطمة محمد العتيبي');
assert.equal(C.displayName(famNames[2],famNames),'عبدالعزيز حسين يوسف الشهيب');
assert.equal(C.displayName(famNames[3],famNames),'نورة حسين يوسف الشهيب');
assert.equal(C.memberNameForRole('daughter','سارة',famNames),'سارة حسين يوسف الشهيب');
assert.equal(C.memberNameForRole('wife','فاطمة محمد العتيبي',famNames),'فاطمة محمد العتيبي');
assert.equal(C.validateMemberName('son','عبدالعزيز حسين'),'first-name-only');
assert.equal(C.validateMemberName('wife','فاطمة محمد العتيبي'),null);
assert.equal(C.canOwnerCorrectMember(famNames[0],famNames[1]),true);
assert.equal(C.canOwnerCorrectMember(famNames[1],famNames[2]),false);
assert.equal(C.validateMemberCorrection(famNames[0],famNames,'s','عبدالله','2012-02-30','2026-12-23'),'invalid-birth-date');
const correctedSon=C.applyMemberCorrection(famNames[0],famNames,'s','عبدالله','2012-03-02','2026-12-23');
assert.equal(correctedSon.firstName,'عبدالله');
assert.equal(C.displayName(correctedSon,famNames),'عبدالله حسين يوسف الشهيب');
assert.equal(correctedSon.birthDate,'2012-03-02');
const correctedWife=C.applyMemberCorrection(famNames[0],famNames,'w','فاطمة محمد السبيعي','1985-05-06','2026-12-23');
assert.equal(C.displayName(correctedWife,famNames),'فاطمة محمد السبيعي');
assert.equal(correctedWife.birthDate,'1985-05-06');
assert.equal(C.applyMemberCorrection(famNames[1],famNames,'d','هند','2014-04-03','2026-12-23'),null);
assert.equal(famNames[3].name,'نورة');
assert.ok(C.whatsappMessage(famNames[2],'Temp1234','https://example.test/',famNames).includes('عبدالله حسين يوسف الشهيب'));

// v0.8.0: task WhatsApp alert is manual (copy/open, never auto-sent) + in-portal counter/mail/due alerts
const waFam=[
 {id:'o',name:'حسين يوسف الشهيب',role:'owner',phone:'0550000001',email:'o@example.com'},
 {id:'w',name:'فاطمة محمد العتيبي',role:'wife',phone:'0550000002',email:'w@example.com'},
 {id:'s',firstName:'علي',name:'علي حسين يوسف الشهيب',role:'son',phone:'+966 55 000 0003',email:'s@example.com'}];
const waTask={id:'wt',title:'توصيل أمك بيت أهلها',assigneeId:'s',createdBy:'o',dueDate:'2026-12-24',points:25,note:'مر خالتك وخذ منها الأغراض',status:'new'};
const waText=C.taskWhatsappMessage(waTask,waFam[2],waFam[0],'https://halshuhib.github.io/family-portal/',waFam);
assert.ok(waText.includes('علي حسين يوسف الشهيب')); // 1 assignee full name
assert.ok(waText.includes('توصيل أمك بيت أهلها')); // 2 title
assert.ok(waText.includes('2026-12-24')); // 3 due date
assert.ok(waText.includes('25')); // 4 points
assert.ok(waText.includes('مر خالتك وخذ منها الأغراض')); // 5 note
assert.ok(waText.includes('https://halshuhib.github.io/family-portal/')); // 6 portal link
assert.ok(!C.taskWhatsappMessage({...waTask,points:null,note:''},waFam[2],waFam[0],'',waFam).includes('النقاط')); // 7 no fake points/note lines
assert.equal(C.whatsappPhone('+966 55 000 0003'),'966550000003'); // 8
assert.equal(C.whatsappPhone('123'),null); // 9
const waLink=C.whatsappLink(waFam[2],waText);
assert.ok(waLink.startsWith('https://wa.me/966550000003?text=')); // 10 opens WhatsApp to assignee number
assert.equal(decodeURIComponent(waLink.split('?text=')[1]),waText); // 11 message prefilled, user sends themself
assert.equal(C.whatsappLink({phone:'123'},waText),null); // 12 invalid phone -> copy only
const taskMail=C.taskAssignmentMail(waTask,waFam[0],waFam[2],waFam);
assert.ok(taskMail.subject.includes('توصيل أمك بيت أهلها')); // 13 internal mail subject
assert.ok(taskMail.body.includes('2026-12-24')&&taskMail.body.includes('25')); // 14 internal mail due+points
const alertTasks=[
 {id:'a1',title:'غدًا',assigneeId:'s',status:'new',dueDate:'2026-12-24'},
 {id:'a2',title:'اليوم',assigneeId:'s',status:'returned',dueDate:'2026-12-23'},
 {id:'a3',title:'متأخرة',assigneeId:'s',status:'new',dueDate:'2026-12-20'},
 {id:'a4',title:'بعيدة',assigneeId:'s',status:'new',dueDate:'2026-12-30'},
 {id:'a5',title:'معتمدة',assigneeId:'s',status:'approved',dueDate:'2026-12-23'},
 {id:'a6',title:'لغيره',assigneeId:'w',status:'new',dueDate:'2026-12-23'},
 {id:'a7',title:'مؤرشفة',assigneeId:'s',status:'new',dueDate:'2026-12-23',archived:true}];
assert.equal(C.activeAssignedTasks(alertTasks,waFam[2]).length,4); // 15 counter: active assigned only
const dueAlerts=C.taskDueAlerts(alertTasks,waFam[2],'2026-12-23');
assert.deepEqual(dueAlerts.map(x=>x.id),['a3','a2','a1']); // 16 overdue, today, tomorrow (before due)
assert.equal(dueAlerts[2].kind,'tomorrow'); // 17
assert.ok(dueAlerts[2].label.includes('غدًا')); // 18
assert.equal(C.taskDueAlerts(alertTasks,waFam[1],'2026-12-23').length,1); // 19 assignee only

// v0.9.0: wife weekly/monthly allowance; mother-approved paid requests deduct
// from her allowance, father-approved from his salary + household budget.
assert.deepEqual(C.emptyState().wifeAllowance,{amount:null,period:'monthly'}); // 1
assert.equal(C.canSetWifeAllowance(owner),true); // 2 head of family sets it
assert.equal(C.canSetWifeAllowance(wife),false); // 3
assert.equal(C.validWifeAllowance(500,'weekly'),true); // 4
assert.equal(C.validWifeAllowance(500,'daily'),false); // 5
assert.equal(C.validWifeAllowance(-1,'monthly'),false); // 6
assert.equal(C.fundingSourceForApprover(wife),'wifeAllowance'); // 7 mother approves -> her allowance
assert.equal(C.fundingSourceForApprover(owner),'ownerSalary'); // 8 father approves -> his salary
assert.equal(C.fundingSourceForApprover(son),null); // 9
const fundFam=[owner,wife,son];
assert.equal(C.requestFundingSource({costType:'paid',fundingSource:'wifeAllowance',decidedBy:'o'},fundFam),'wifeAllowance'); // 10 stored source wins
assert.equal(C.requestFundingSource({costType:'paid',decidedBy:'w'},fundFam),'wifeAllowance'); // 11 inferred from approver
assert.equal(C.requestFundingSource({costType:'paid',decidedBy:'o'},fundFam),'ownerSalary'); // 12
assert.equal(C.requestFundingSource({costType:'paid'},fundFam),'ownerSalary'); // 13 legacy stays household budget
assert.equal(C.requestFundingSource({costType:'free',decidedBy:'w'},fundFam),null); // 14 free: no deduction
assert.deepEqual(C.allowancePeriod('2026-12-23','monthly'),{period:'monthly',key:'2026-12',start:'2026-12-01',end:'2026-12-31',label:'شهر 2026-12'}); // 15
assert.equal(C.allowancePeriod('2026-12-23','weekly').start,'2026-12-20'); // 16 Wednesday -> week starts Sunday
assert.equal(C.allowancePeriod('2026-12-23','weekly').end,'2026-12-26'); // 17 Saturday end
assert.equal(C.allowancePeriod('2026-12-20','weekly').start,'2026-12-20'); // 18 Sunday starts its own week
const wst=C.emptyState();wst.members=fundFam;wst.wifeAllowance={amount:1000,period:'monthly'};wst.budget={monthly:3000,months:{}};
wst.requests=[
 {costType:'paid',status:'approved',estimatedCost:200,fundingSource:'wifeAllowance',decidedBy:'w'},
 {costType:'paid',status:'approved',estimatedCost:400,fundingSource:'ownerSalary',decidedBy:'o'},
 {costType:'paid',status:'pending',estimatedCost:999}];
wst.expenses=[
 {amount:300,date:'2026-12-10',fundingSource:'wifeAllowance'},
 {amount:100,date:'2026-11-10',fundingSource:'wifeAllowance'},
 {amount:250,date:'2026-12-11',fundingSource:'ownerSalary'}];
const wsum=C.wifeAllowanceSummary(wst,'2026-12-23');
assert.equal(wsum.spent,300); // 19 only her current-period purchases
assert.equal(wsum.committed,200); // 20 only mother-approved unpaid
assert.equal(wsum.remaining,700); // 21 balance left
assert.equal(wsum.remainingAfterCommitted,500); // 22 after buying approved
assert.equal(C.budgetSummary(wst,'2026-12').spent,250); // 23 household budget excludes mother's allowance
assert.equal(C.budgetSummary(wst,'2026-12').committed,400); // 24 only father-approved committed there
wst.wifeAllowance={amount:500,period:'weekly'};
wst.expenses=[{amount:300,date:'2026-12-21',fundingSource:'wifeAllowance'},{amount:100,date:'2026-12-19',fundingSource:'wifeAllowance'}];
const wweek=C.wifeAllowanceSummary(wst,'2026-12-23');
assert.equal(wweek.spent,300); // 25 previous week excluded
assert.equal(wweek.remaining,200); // 26 weekly remaining
wst.wifeAllowance={amount:null,period:'monthly'};
assert.equal(C.wifeAllowanceSummary(wst,'2026-12-23').remaining,null); // 27 unset allowance shows --, no fake balance
assert.equal(C.fundingSourceLabel('wifeAllowance'),'مصروف الأم'); // 28
assert.equal(C.fundingSourceLabel('ownerSalary'),'راتب الأب وميزانية البيت'); // 29

// v0.10.0: wife spends from her allowance on household groceries, or asks her
// husband for estimated support (approval credits her balance, she records
// spending from it and returns any leftover); owner sees her remaining
// balance and may top it up by transfer; full movement ledger for parents.
assert.deepEqual(C.emptyState().wifeAllowanceMovements,[]); // 1
assert.deepEqual(C.emptyState().wifeSupportRequests,[]); // 2
assert.equal(C.canRecordWifeSpend(wife),true); // 3 wife records her own spend
assert.equal(C.canRecordWifeSpend(owner),false); // 4
assert.equal(C.canRequestWifeSupport(wife),true); // 5 wife raises support request
assert.equal(C.canRequestWifeSupport(son),false); // 6
assert.equal(C.canTopUpWifeAllowance(owner),true); // 7 husband tops up by transfer
assert.equal(C.canTopUpWifeAllowance(wife),false); // 8
assert.equal(C.validMoneyAmount(250),true); // 9
assert.equal(C.validMoneyAmount(0),false); // 10
assert.equal(C.validWifeSupportRequest({reason:'مقاضي بيت',estimatedAmount:400}),true); // 11 reason + estimated amount
assert.equal(C.validWifeSupportRequest({reason:'',estimatedAmount:400}),false); // 12
assert.equal(C.validWifeSupportRequest({reason:'مقاضي',estimatedAmount:0}),false); // 13
const sup={id:'sup1',reason:'مقاضي بيت إضافية',estimatedAmount:400,status:'pending',createdBy:'w'};
assert.equal(C.canDecideWifeSupport(owner,sup),true); // 14 husband approves or rejects
assert.equal(C.canDecideWifeSupport(wife,sup),false); // 15
const mst=C.emptyState();mst.members=fundFam;mst.wifeAllowance={amount:1000,period:'monthly'};mst.budget={monthly:3000,months:{}};
mst.wifeSupportRequests=[{...sup,status:'approved',approvedAmount:400,decidedBy:'o'}];
mst.expenses=[{id:'e1',title:'طلب ابن',amount:300,date:'2026-12-10',fundingSource:'wifeAllowance',recordedBy:'w'}];
mst.wifeAllowanceMovements=[
 {id:'m1',type:'supportCredit',amount:400,title:sup.reason,date:'2026-12-11',createdBy:'o',supportRequestId:'sup1'},
 {id:'m2',type:'wifeSpend',amount:250,title:'مقاضي بيت',date:'2026-12-12',createdBy:'w',supportRequestId:'sup1'},
 {id:'m3',type:'wifeSpend',amount:100,title:'مقاضي من مصروفها',date:'2026-12-13',createdBy:'w',supportRequestId:null},
 {id:'m4',type:'ownerTopUp',amount:200,title:'دعم رصيدها',date:'2026-12-14',createdBy:'o'},
 {id:'m5',type:'supportReturn',amount:150,title:sup.reason,date:'2026-12-15',createdBy:'w',supportRequestId:'sup1'},
 {id:'m6',type:'wifeSpend',amount:999,title:'شهر سابق',date:'2026-11-15',createdBy:'w',supportRequestId:null}];
const ssum=C.wifeSupportSummary(mst,mst.wifeSupportRequests[0]);
assert.equal(ssum.approvedAmount,400); // 16
assert.equal(ssum.spent,250); // 17 spent from the approved support
assert.equal(ssum.returned,150); // 18 leftover returned to husband
assert.equal(ssum.outstanding,0); // 19 nothing left in her hand from support
const msum=C.wifeAllowanceSummary(mst,'2026-12-23');
assert.equal(msum.supportCredits,400); // 20 approval credited her balance
assert.equal(msum.topUps,200); // 21 husband transfer credited her balance
assert.equal(msum.credits,600); // 22
assert.equal(msum.returns,150); // 23 return deducted from her balance
assert.equal(msum.wifeSpend,350); // 24 her grocery spend this period only
assert.equal(msum.childRequestSpent,300); // 25 mother-approved child requests
assert.equal(msum.spent,650); // 26 total deducted spend, no double count
assert.equal(msum.remaining,800); // 27 1000 + 600 - 150 - 650
assert.equal(C.budgetSummary(mst,'2026-12').spent,0); // 28 her ledger never double-counts household budget
const ledger=C.wifeAllowanceLedger(mst);
assert.equal(ledger.length,7); // 29 movements + child-request expense in one ledger
assert.equal(ledger[0].id,'m5'); // 30 newest first
assert.equal(ledger.find(x=>x.id==='m1').signedAmount,400); // 31 credit is positive
assert.equal(ledger.find(x=>x.id==='e1').type,'childRequestSpend'); // 32
assert.equal(ledger.find(x=>x.id==='e1').signedAmount,-300); // 33 deduction is negative
mst.wifeSupportRequests[0].status='approved';
mst.wifeAllowanceMovements=mst.wifeAllowanceMovements.filter(x=>x.id!=='m5');
assert.equal(C.wifeSupportSummary(mst,mst.wifeSupportRequests[0]).outstanding,150); // 34 leftover before return
assert.equal(C.canReturnWifeSupport(mst,wife,mst.wifeSupportRequests[0]),true); // 35 wife returns leftover
assert.equal(C.canReturnWifeSupport(mst,owner,mst.wifeSupportRequests[0]),false); // 36
assert.equal(C.validWifeSupportReturn(mst,mst.wifeSupportRequests[0],150),true); // 37 return up to outstanding
assert.equal(C.validWifeSupportReturn(mst,mst.wifeSupportRequests[0],151),false); // 38 never return more than leftover
assert.equal(C.validWifeSpend(mst,{title:'مقاضي',amount:150,supportRequestId:'sup1'}),true); // 39 spend up to support leftover
assert.equal(C.validWifeSpend(mst,{title:'مقاضي',amount:151,supportRequestId:'sup1'}),false); // 40
assert.equal(C.validWifeSpend(mst,{title:'مقاضي من مصروفها',amount:500,supportRequestId:null}),true); // 41 own allowance spend
assert.equal(C.validWifeSpend(mst,{title:'',amount:50,supportRequestId:null}),false); // 42 title required
mst.wifeAllowance={amount:null,period:'monthly'};
assert.equal(C.wifeAllowanceSummary(mst,'2026-12-23').remaining,null); // 43 unset base allowance shows --, movements still ledgered


// --- Header date Hijri + Gregorian without duplication (v0.12.0) ---
const hd=C.headerDateLine(new Date('2026-12-23T23:11:00+03:00'));
assert.ok(hd.includes('رجب')&&hd.includes('١٤٤٨')); // 1 Hijri Umm al-Qura half
assert.ok(hd.includes('ديسمبر')&&hd.includes('٢٠٢٦')); // 2 Gregorian half, not a second Hijri
assert.equal((hd.match(/رجب/g)||[]).length,1); // 3 no duplicated Hijri date
assert.equal((hd.match(/الأربعاء/g)||[]).length,1); // 4 weekday shown once
assert.ok(hd.includes('هـ')&&hd.includes(' م')); // 5 both eras labelled
assert.equal(new Intl.DateTimeFormat('ar-SA-u-ca-gregory').resolvedOptions().calendar,'gregory'); // 6 Gregorian pinned explicitly for iPhone Safari
assert.equal(new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura').resolvedOptions().calendar,'islamic-umalqura'); // 7 Hijri pinned explicitly
assert.equal(C.headerDateLine('not-a-date'),'--'); // 8 invalid date is explicit, never fake
const appSrc=require('fs').readFileSync(__dirname+'/../assets/app.js','utf8');
assert.ok(appSrc.includes('الدخول المحلي على هذا الجهاز')); // local head entry not blocked by cloud approval
assert.ok(appSrc.includes('cloudMode()&&!useLocal')); // local mode bypasses cloud gate, local password still checked below
assert.ok(appSrc.includes('sendPasswordReset')); // cloud password recovery by email link

// --- Backup / restore / reset for head of family (v0.12.5) ---
const bkState=C.emptyState();
bkState.members=[{id:'o1',name:'رب الأسرة',role:'owner',phone:'0500000001',email:'a@example.sa',pass:'hash'}];
bkState.tasks=[{id:'t1',title:'مهمة'}];bkState.salary={basic:1000};bkState.budget.monthly=500;
const bkParsed=C.parseLocalBackup(C.localBackupJson(bkState,Date.UTC(2026,11,24)));
assert.equal(bkParsed.state.members[0].id,'o1'); // 1 new backup parses
assert.equal(bkParsed.state.salary.basic,1000); // 2 salary in family backup
assert.equal(C.parseLocalBackup(JSON.stringify({app:'family-portal',exportedAt:'2026-01-01',state:bkState})).state.tasks.length,1); // 3 old backup format still parses
assert.throws(()=>C.parseLocalBackup('{"app":"other","state":{}}')); // 4 foreign file rejected
assert.throws(()=>C.parseLocalBackup('not json')); // 5 invalid json rejected
const bkReset=C.resetFamilyState(bkState);
assert.equal(bkReset.members.length,1); // 6 reset keeps family accounts
assert.equal(bkReset.tasks.length,0); // 7 reset clears family data
assert.equal(bkReset.salary,null); // 8 reset clears salary data
assert.equal(bkReset.budget.monthly,null); // 9 reset clears budget
assert.ok(appSrc.includes('أخذ نسخة احتياطية')&&appSrc.includes('استعادة النسخة')&&appSrc.includes('إعادة ضبط البيانات')); // 10 three buttons in owner settings
assert.ok(appSrc.includes('تحذير استعادة نسخة عائلتك')&&appSrc.includes('تحذير إعادة ضبط بيانات عائلتك')); // 11 warnings before restore/reset
assert.ok(appSrc.includes('cloudActive()')); // 12 cloud restore/reset explicitly guarded
// --- v0.12.7: clear owner/head entry, Arabic digits, local pass preserved ---
assert.equal(C.normalizePhone('٠٥٠٠٠٠٠٠٠١'),'0500000001'); // 1 Arabic-Indic digits in mobile
assert.equal(C.findByLogin(bkState.members,'٠٥٠٠٠٠٠٠٠١').id,'o1'); // 2 login by Arabic-digit mobile
assert.ok(appSrc.includes('من أين أدخل؟ — أنت مدير النظام ورب الأسرة معًا')); // 3 one-account guide
assert.ok(appSrc.includes('localPass(m)')); // 4 cloud sync preserves local password hash
assert.ok(appSrc.includes('كلمة المرور المحلية غير محفوظة')); // 5 explicit state if local pass missing
// --- v0.12.7: cloud login refusal explained, correct autocomplete ---
assert.ok(appSrc.includes('loginHelp')); // 1 persistent inline help on invalid credential
assert.ok(appSrc.includes('أول مرة هنا — إنشاء حساب رب الأسرة')); // 2 first-time path from the refusal itself
assert.ok(appSrc.includes('لا تستخدم نموذج الدخول')); // 3 guide: no cloud account yet = login form rejects
assert.ok(appSrc.includes("'current-password'")); // 4 login fields autocomplete current, not new
assert.ok(appSrc.includes('email-already-in-use')); // 5 signup of existing account routes back to login
// --- v0.12.10: refresh/home buttons visibly work after approval ---
const cloudSrc=require('fs').readFileSync(__dirname+'/../assets/cloud.js','utf8');
assert.ok(appSrc.includes('refreshCloudStatus')); // 1 refresh has explicit handler
assert.ok(appSrc.includes('جارٍ التحقق من الاعتماد')); // 2 busy indicator on refresh
assert.ok(appSrc.includes('لم يظهر الاعتماد بعد')); // 3 explicit result if still waiting
assert.ok(appSrc.includes('تم الاعتماد')); // 4 explicit result when approved
assert.ok(cloudSrc.includes("source: 'server'")); // 5 forced server read, not browser cache
assert.ok(appSrc.includes('أنت مسجل دخولك أصلًا')); // 6 no password again after approval
assert.ok(appSrc.includes('waitingPoll')); // 7 auto recheck while waiting
assert.ok(appSrc.includes('أنت في الصفحة الرئيسية')); // 8 home button visible effect
// --- v0.12.10: approval must appear despite cache/read errors ---
assert.ok(!cloudSrc.includes('catch { return false; }')); // 1 approval read error not swallowed as not-approved
assert.ok(cloudSrc.includes('watchSystemOwner')); // 2 live approval listener
assert.ok(cloudSrc.includes('snap.metadata.fromCache')); // 3 stale cache snapshots ignored
assert.ok(appSrc.includes('Promise.allSettled')); // 4 family-link error cannot block approval check
assert.ok(appSrc.includes('handleGeneration')); // 5 stale async result cannot overwrite newer state
assert.ok(appSrc.includes('startApprovalWatch')); // 6 waiting screen watches approval live
assert.ok(appSrc.includes("cloudStatus='error';cloudErrorDetail=cloudErrorText(err)")); // 7 explicit error, not false waiting
assert.ok(appSrc.includes('handleCloudUser(user,true)')); // 8 boot/refresh reads from server
// --- v0.12.10: approval gate reads via REST, never empty cache ---
assert.ok(cloudSrc.includes('restGetDoc')); // 1 REST gate read exists
assert.ok(cloudSrc.includes('firestore.googleapis.com/v1/projects/')); // 2 REST targets configured project
assert.ok(cloudSrc.includes("gateDoc('systemOwners'")); // 3 approval via gateDoc
assert.ok(cloudSrc.includes("gateDoc('userFamilies'")); // 4 family link via gateDoc
assert.ok(!cloudSrc.includes("includes('unavailable')) return ref.get()")); // 5 no cache fallback on unavailable
assert.ok(cloudSrc.includes('getIdToken')); // 6 REST uses signed-in user token, rules still govern
assert.ok(appSrc.includes('متصفح واتساب المدمج')); // 7 explicit in-app browser guidance on unavailable
assert.equal(C.emptyState().version,'0.12.10'); // 8 version bumped
console.log('family-portal core tests: 300/300 passed');
