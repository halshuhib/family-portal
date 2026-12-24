'use strict';
// اختبارات محلية لخطة ربط Firebase: ترحيل البيانات المحلية دون فقدان،
// وفحص ثابت لقواعد العزل. لا تتصل بأي مشروع حقيقي ولا تنشر شيئًا.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../assets/core.js');

let n = 0;
const ok = (cond, label) => { n++; assert.ok(cond, label); };

// --- حالة محلية تمثيلية بأربعة أفراد وبيانات مترابطة ---
const s = C.emptyState();
s.members = [
  { id: 'local-owner', name: 'رب الأسرة', phone: '0550000001', email: 'Owner@Example.com', pass: 'HASH-OWNER', role: 'owner', birthDate: '1980-01-01', mustChangePassword: false },
  { id: 'local-wife', name: 'الزوجة كاملة', phone: '0550000002', email: 'wife@example.com', pass: 'HASH-WIFE', role: 'wife', birthDate: '1982-02-02', mustChangePassword: true },
  { id: 'local-son', name: 'ابن رب الأسرة', firstName: 'ابن', phone: '0550000003', email: 'son@example.com', pass: 'HASH-SON', role: 'son', birthDate: '2015-03-03', mustChangePassword: true }
];
s.tasks = [{ id: 't1', title: 'مهمة', assigneeId: 'local-son', createdBy: 'local-wife', status: 'approved', points: 10, dueDate: '2026-12-24' }];
s.messages = [{ id: 'm1', fromId: 'local-owner', toIds: ['local-wife', 'local-son'], subject: 'تنبيه', body: 'نص', readBy: ['local-owner'], archivedBy: [] }];
s.requests = [{ id: 'r1', title: 'طلب', createdBy: 'local-son', toParentIds: ['local-owner', 'local-wife'], scope: 'private', costType: 'paid', estimatedCost: 50, status: 'approved', decidedBy: 'local-wife', fundingSource: 'wifeAllowance' }];
s.expenses = [{ id: 'e1', title: 'طلب', amount: 50, date: '2026-12-23', requestId: 'r1', requestedBy: 'local-son', recordedBy: 'local-wife', approvedBy: 'local-wife', fundingSource: 'wifeAllowance' }];
s.salary = { basic: 1000, extras: {} };
s.budget = { monthly: 2000, months: {} };
s.wifeAllowance = { amount: 500, period: 'monthly' };
s.reward = { description: 'مكافأة', targetPoints: 100 };
s.audit = [{ id: 'a1', by: 'local-owner', action: 'إنشاء', at: '2026-12-23T00:00:00Z' }];

const idMap = { 'local-owner': 'uid-owner', 'local-wife': 'uid-wife', 'local-son': 'uid-son' };
const plan = C.buildCloudMigration(s, idMap, 'fam1');
ok(plan.ok, 'خطة الترحيل سليمة: ' + plan.errors.join('؛'));
const byPath = Object.fromEntries(plan.docs.map(d => [d.path, d.data]));

ok(byPath['families/fam1'].ownerId === 'uid-owner', 'مالك العائلة هو حساب رب الأسرة السحابي');
ok(byPath['families/fam1/members/uid-wife'].name === 'الزوجة كاملة', 'اسم الزوجة الكامل كما هو');
ok(byPath['families/fam1/members/uid-son'].firstName === 'ابن', 'الاسم الأول للابن محفوظ');
ok(!('pass' in byPath['families/fam1/members/uid-owner']), 'لا تجزئة كلمة مرور تصعد للسحابة');
ok(!('birthDate' in byPath['families/fam1/members/uid-son']), 'تاريخ الميلاد ليس في مستند العضو العام');
ok(byPath['families/fam1/members/uid-son/private/profile'].birthDate === '2015-03-03', 'تاريخ الميلاد في المستند الخاص');
ok(byPath['userFamilies/uid-wife'].familyId === 'fam1', 'ربط الزوجة بعائلتها للدخول من أي جهاز');
ok(byPath['families/fam1/tasks/t1'].assigneeId === 'uid-son', 'مرجع المكلف رُحّل لمعرّف الحساب');
ok(byPath['families/fam1/tasks/t1'].createdBy === 'uid-wife', 'مرجع منشئ المهمة رُحّل');
ok(JSON.stringify(byPath['families/fam1/messages/m1'].toIds) === '["uid-wife","uid-son"]', 'مستقبلو الرسالة رُحّلوا');
ok(JSON.stringify(byPath['families/fam1/requests/r1'].toParentIds) === '["uid-owner","uid-wife"]', 'الوالدان المرفوع إليهما الطلب رُحّلا');
ok(byPath['families/fam1/expenses/e1'].recordedBy === 'uid-wife', 'مسجل المصروف رُحّل');
ok(byPath['families/fam1/salary/current'].basic === 1000, 'الراتب في مستنده الخاص برب الأسرة');
ok(byPath['families/fam1/budget/current'].monthly === 2000, 'ميزانية البيت رُحّلت');
ok(byPath['families/fam1/wifeAllowance/current'].amount === 500, 'مصروف الزوجة رُحّل');
ok(plan.warnings.length === 0, 'لا تحذيرات مراجع مجهولة: ' + plan.warnings.join('؛'));
ok(plan.docs.every(d => !JSON.stringify(d.data).includes('HASH-')), 'لا أي تجزئة كلمة مرور في كل المستندات');

// إعادة التشغيل بنفس الخطة تكتب نفس المسارات (لا تكرار عند إعادة المحاولة).
const again = C.buildCloudMigration(s, idMap, 'fam1');
ok(JSON.stringify(again.docs.map(d => d.path)) === JSON.stringify(plan.docs.map(d => d.path)), 'إعادة الترحيل على نفس المسارات دون تكرار');

// رفض آمن: عضو بلا حساب سحابي أو جوال مكرر يوقف الخطة قبل أي كتابة.
const missing = C.buildCloudMigration(s, { 'local-owner': 'uid-owner' }, 'fam1');
ok(!missing.ok && missing.docs.length === 0, 'عضو بلا حساب سحابي يوقف الترحيل كليًا');
const dupState = JSON.parse(JSON.stringify(s));
dupState.members[1].phone = dupState.members[0].phone;
ok(!C.buildCloudMigration(dupState, idMap, 'fam1').ok, 'جوال مكرر يوقف الترحيل (الدخول بالجوال فريد)');
const orphan = JSON.parse(JSON.stringify(s));
orphan.tasks[0].assigneeId = 'ghost';
const orphanPlan = C.buildCloudMigration(orphan, idMap, 'fam1');
ok(orphanPlan.ok && orphanPlan.warnings.length === 1, 'مرجع مجهول تحذير صريح لا فقدان صامت');

// النسخة الاحتياطية المحلية كاملة وتبقى على جهاز رب الأسرة فقط.
const backup = JSON.parse(C.localBackupJson(s));
ok(backup.state.members.length === 3 && backup.state.salary.basic === 1000, 'النسخة الاحتياطية المحلية كاملة قبل الترحيل');

// --- فحص ثابت لقواعد العزل ---
const rules = fs.readFileSync(path.join(__dirname, '..', 'docs', 'firestore.rules'), 'utf8');
const has = (needle, label) => ok(rules.includes(needle), label);
has('match /systemOwners/{uid}', 'سجل مالك النظام الضمني موجود');
has('allow create, update, delete: if false;\n    }\n\n    // ربط كل حساب', 'سجل مالك النظام لا يُكتب من العميل');
has('match /loginIndex/{phoneHash}', 'فهرس الدخول بالجوال موجود');
has('allow list: if false;', 'فهرس الجوال: قراءة مفردة فقط والسرد ممنوع');
has('request.resource.data.uid == request.auth.uid', 'الفرد يحدّث فهرس دخوله عند تغيير جواله');
has("familyData(familyId).ownerId == request.auth.uid", 'إعداد رب الأسرة الأول ممكن (لا باب مغلق)');
has("match /salary/{id}", 'مستند الراتب موجود');
ok(/match \/salary\/\{id\} \{[^}]*allow read, create, update: if isOwner\(familyId\);/.test(rules), 'الراتب لرب الأسرة وحده');
ok(!/match \/salary\/\{id\} \{[^}]*isSystemOwner/.test(rules), 'مالك النظام لا يقرأ الراتب بصفته تلك');
ok(!/match \/private\/\{doc\} \{[^}]*allow read: if[^;]*isSystemOwner/.test(rules), 'مالك النظام لا يقرأ تواريخ الميلاد الخاصة بصفته تلك');
has("request.resource.data.status == 'claimed'", 'المكلف يؤكد إنجازه فقط ولا يعتمد نقاطه');
has(".hasOnly(['readBy', 'archivedBy'])", 'الرسائل لا يعدّل نصها غير مرسلها');
has('match /{document=**} { allow read, write: if false; }', 'رفض افتراضي شامل لما عدا المذكور');
ok((rules.match(/allow delete: if (?!false)/g) || []).length === 1
  && rules.includes('resource.data.uid == request.auth.uid'),
  'الحذف الوحيد المسموح فهرس دخول الجوال عند تغيير الرقم، وبقية البيانات أرشفة بدل حذف');
has('function migratedCreate(familyId)', 'ترحيل البيانات التاريخية بيد رب الأسرة وحده');
ok(plan.docs.filter(d=>d.path.includes('/tasks/')).every(d=>d.data.migratedFromLocal===true), 'مستندات الترحيل التاريخية موسومة');
has("member(familyId).role == 'wife'", 'الزوجة لا تحسم طلب دعمها بنفسها');

// طبقة الربط خاملة دون إعدادات مشروع حقيقي، ولا بريد مالك نظام في الكود العام.
const cloud = fs.readFileSync(path.join(__dirname, '..', 'assets', 'cloud.js'), 'utf8');
ok(cloud.includes("projectId: 'family-portal-5ea8f'"), 'إعدادات مشروع Family Portal مضبوطة');
const app=fs.readFileSync(path.join(__dirname,'..','assets','app.js'),'utf8');
const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
ok(index.includes('firebase-auth-compat.js')&&index.includes('assets/cloud.js'),'واجهة الدخول السحابي محملة');
ok(app.includes('renderMigration')&&app.includes('queueCloudSync'),'الترحيل والمزامنة مربوطان بالتطبيق');
ok(!app.includes('waiting-approval')&&rules.includes('allow create: if isSystemOwner()'),'إنشاء العائلة مقيد بالاعتماد في قواعد الخادم دون شاشة انتظار في العميل');
ok(!/@gmail\.com/.test(cloud) && !/@gmail\.com/.test(rules), 'لا بريد شخصي في الكود العام أو القواعد');

console.log('family-portal firebase plan tests: ' + n + '/' + n + ' passed');
