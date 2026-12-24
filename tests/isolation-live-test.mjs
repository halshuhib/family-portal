// اختبار عزل حي بحسابات حقيقية — يُشغَّل فقط بعد إنشاء مشروع Firebase
// ونشر قواعد docs/firestore.rules من وحدة التحكم. لا يُشغَّل الآن لأنه لا
// مشروع بعد. ينشئ أربعة حسابات اختبار (رب أسرة، زوجة، ابن، غريب) وعائلة
// اختبار، ويتحقق أن كل دور يرى ما له فقط. عائلة الاختبار تبقى بعد التشغيل
// (القواعد تمنع الحذف من العميل) وتُحذف من وحدة التحكم يدويًا.
// التشغيل: FIREBASE_API_KEY=... FIREBASE_PROJECT_ID=... node tests/isolation-live-test.mjs
// مفتاح الويب ليس كلمة مرور؛ لا تضع كلمة مرور أي حساب حقيقي هنا أبدًا.
import crypto from 'node:crypto';

const API_KEY = process.env.FIREBASE_API_KEY;
const PROJECT = process.env.FIREBASE_PROJECT_ID;
if (!API_KEY || !PROJECT) {
  console.error('يلزم FIREBASE_API_KEY وFIREBASE_PROJECT_ID من إعدادات مشروع Firebase.');
  process.exit(2);
}
const stamp = Date.now();
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
let passed = 0, failed = 0;
function check(label, cond) {
  if (cond) { passed++; console.log('ناجح:', label); }
  else { failed++; console.log('فاشل:', label); }
}
const S = v => ({ stringValue: String(v) });
const B = v => ({ booleanValue: !!v });
const N = v => ({ doubleValue: Number(v) });
const A = arr => ({ arrayValue: { values: arr.map(S) } });

async function signUp(name) {
  const email = `family-portal-test-${name}-${stamp}@example.com`;
  const password = crypto.randomBytes(18).toString('base64url');
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const j = await r.json();
  if (!r.ok) throw new Error('signUp ' + name + ': ' + JSON.stringify(j));
  return { email, uid: j.localId, token: j.idToken };
}
async function fs(user, method, path, fields) {
  const r = await fetch(`${FS}/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` },
    body: fields ? JSON.stringify({ fields }) : undefined
  });
  return r.status;
}
const create = (user, collectionPath, docId, fields) =>
  fs(user, 'POST', `${collectionPath}?documentId=${docId}`, fields);
const get = (user, path) => fs(user, 'GET', path);
const patch = (user, path, fields) => fs(user, 'PATCH', path, fields);

const owner = await signUp('owner');
const wife = await signUp('wife');
const son = await signUp('son');
const outsider = await signUp('outsider');
const fam = `test-family-${stamp}`;
const base = `families/${fam}`;

check('رب الأسرة ينشئ عائلته', await create(owner, 'families', fam,
  { ownerId: S(owner.uid), schemaVersion: N(1) }) === 200);
check('رب الأسرة ينشئ عضويته (إعداد أول)', await create(owner, `${base}/members`, owner.uid,
  { name: S('رب الأسرة'), phone: S('0550000001'), email: S(owner.email), role: S('owner'), mustChangePassword: B(false) }) === 200);
check('رب الأسرة يضيف الزوجة', await create(owner, `${base}/members`, wife.uid,
  { name: S('الزوجة كاملة'), phone: S('0550000002'), email: S(wife.email), role: S('wife'), mustChangePassword: B(true) }) === 200);
check('رب الأسرة يضيف الابن', await create(owner, `${base}/members`, son.uid,
  { name: S('ابن'), firstName: S('ابن'), phone: S('0550000003'), email: S(son.email), role: S('son'), mustChangePassword: B(true) }) === 200);
check('تاريخ ميلاد الابن في مستنده الخاص', await create(owner, `${base}/members/${son.uid}/private`, 'profile',
  { birthDate: S('2015-03-03') }) === 200);
check('راتب رب الأسرة يُحفظ', await create(owner, `${base}/salary`, 'current',
  { basic: N(1000) }) === 200);
check('مهمة للابن من الأم', await create(wife, `${base}/tasks`, 'task1',
  { title: S('مهمة اختبار'), assigneeId: S(son.uid), createdBy: S(wife.uid), status: S('new'), points: N(10), dueDate: S('2026-12-24') }) === 200);

check('الغريب لا يقرأ العائلة', await get(outsider, base) === 403);
check('الغريب لا يقرأ الأعضاء', await get(outsider, `${base}/members/${owner.uid}`) === 403);
check('الغريب لا يسرد العائلات', await get(outsider, 'families') === 403);
check('الزوجة لا تقرأ راتب رب الأسرة', await get(wife, `${base}/salary/current`) === 403);
check('الابن لا يقرأ راتب رب الأسرة', await get(son, `${base}/salary/current`) === 403);
check('رب الأسرة يقرأ راتبه', await get(owner, `${base}/salary/current`) === 200);
check('الأم تقرأ تاريخ ميلاد ابنها', await get(wife, `${base}/members/${son.uid}/private/profile`) === 200);
check('الغريب لا يقرأ تاريخ الميلاد الخاص', await get(outsider, `${base}/members/${son.uid}/private/profile`) === 403);
check('الابن يؤكد إنجاز مهمته', await patch(son, `${base}/tasks/task1`,
  { title: S('مهمة اختبار'), assigneeId: S(son.uid), createdBy: S(wife.uid), status: S('claimed'), points: N(10), dueDate: S('2026-12-24'), claimedDate: S('2026-12-23') }) === 200);
check('الابن لا يعتمد نقاطه بنفسه', await patch(son, `${base}/tasks/task1`,
  { title: S('مهمة اختبار'), assigneeId: S(son.uid), createdBy: S(wife.uid), status: S('approved'), points: N(999), dueDate: S('2026-12-24') }) === 403);
check('لا أحد يسجل نفسه مالك نظام من العميل', await create(outsider, 'systemOwners', outsider.uid,
  { note: S('محاولة') }) === 403);
check('الغريب لا يكتب في عائلة غيره', await create(outsider, `${base}/shopping`, 'x1',
  { name: S('اختراق'), createdBy: S(outsider.uid) }) === 403);

console.log(`\nاختبار العزل الحي: ${passed} ناجح، ${failed} فاشل`);
console.log('عائلة الاختبار', fam, 'تبقى في المشروع وتُحذف من وحدة التحكم يدويًا مع حسابات الاختبار الأربعة.');
process.exit(failed ? 1 : 0);
