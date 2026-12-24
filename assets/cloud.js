'use strict';
/*
 * طبقة Firebase لبوابة عائلتنا — مشروع Family Portal على Spark المجاني.
 * إعدادات الويب ليست كلمة مرور ولا سرًا؛ الحماية بقواعد Firestore.
 * لا بريد مالك نظام مكتوب هنا: يُسجَّل معرّف حسابه في systemOwners من
 * وحدة تحكم Firebase مرة واحدة، ولا تسمية لمالك منصة في الواجهة.
 */
const FamilyCloud = (() => {
  const CONFIG = {
    apiKey: 'AIzaSyCSgWqW4zg2WkGqbL8fUpdKHsZl0hCqcUw',
    authDomain: 'family-portal-5ea8f.firebaseapp.com',
    projectId: 'family-portal-5ea8f',
    storageBucket: 'family-portal-5ea8f.firebasestorage.app',
    messagingSenderId: '169773425308',
    appId: '1:169773425308:web:9691cbcb2e0c53d0370359'
  };
  const COLLECTIONS = ['tasks', 'shopping', 'events', 'messages', 'requests',
    'expenses', 'wifeAllowanceMovements', 'wifeSupportRequests', 'audit'];
  const SINGLE_DOCS = {
    salary: 'salary/current', budget: 'budget/current',
    wifeAllowance: 'wifeAllowance/current', reward: 'reward/current',
    settings: 'settings/current'
  };

  function isConfigured() {
    return !!CONFIG.apiKey && typeof firebase !== 'undefined';
  }
  function app() {
    if (!isConfigured()) throw new Error('cloud-not-configured');
    return firebase.apps.length ? firebase.app() : firebase.initializeApp(CONFIG);
  }
  function auth() { return app().auth(); }
  function db() { return app().firestore(); }
  function clean(value) {
    if (Array.isArray(value)) return value.map(clean);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (v !== undefined && k !== 'pass') out[k] = clean(v);
      }
      return out;
    }
    return value;
  }
  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  function onAuth(cb) { return auth().onAuthStateChanged(cb); }
  function currentUser() { return auth().currentUser; }
  async function signIn(identifier, password) {
    const id = String(identifier || '').trim();
    let email = id;
    if (!id.includes('@')) {
      const phone = FamilyCore.normalizePhone(id);
      if (!FamilyCore.validPhone(phone)) throw new Error('invalid-identifier');
      const snap = await db().collection('loginIndex').doc(await sha256Hex(phone)).get();
      if (!snap.exists) throw new Error('phone-not-registered');
      email = snap.data().authEmail;
    }
    const cred = await auth().signInWithEmailAndPassword(FamilyCore.normalizeEmail(email), password);
    return cred.user;
  }
  async function signUpOwner(email, password) {
    const cred = await auth().createUserWithEmailAndPassword(FamilyCore.normalizeEmail(email), password);
    return cred.user;
  }
  async function signOut() { await auth().signOut(); }
  async function createMemberAccount(email, tempPassword) {
    const secondary = firebase.initializeApp(CONFIG, 'member-provisioning-' + Date.now());
    try {
      const cred = await secondary.auth().createUserWithEmailAndPassword(
        FamilyCore.normalizeEmail(email), tempPassword);
      const uid = cred.user.uid;
      await secondary.auth().signOut();
      return uid;
    } finally { await secondary.delete(); }
  }
  async function reauth(password) {
    const user = currentUser();
    if (!user) throw new Error('not-signed-in');
    const cred = firebase.auth.EmailAuthProvider.credential(user.email, password);
    await user.reauthenticateWithCredential(cred);
    return user;
  }
  async function updatePassword(currentPassword, newPassword) {
    const user = await reauth(currentPassword);
    await user.updatePassword(newPassword);
  }
  async function verifyBeforeUpdateEmail(currentPassword, newEmail) {
    const user = await reauth(currentPassword);
    await user.verifyBeforeUpdateEmail(FamilyCore.normalizeEmail(newEmail));
  }
  async function sendPasswordReset(email) {
    await auth().sendPasswordResetEmail(FamilyCore.normalizeEmail(email));
  }
  // forceServer: قراءة من الخادم مباشرة لا من ذاكرة المتصفح، حتى يظهر
  // اعتماد مدير النظام فور تسجيله في وحدة التحكم دون انتظار تحديث الذاكرة.
  // لا يُبتلع أي خطأ هنا: رفض الصلاحية أو تعذر الاتصال ليس «لم يُعتمد بعد»،
  // وابتلاعه كان يعرض انتظارًا كاذبًا رغم وجود مستند الاعتماد ونشر القواعد.
  async function getDoc(ref, forceServer) {
    if (!forceServer) return ref.get();
    // لا رجوع لذاكرة المتصفح أبدًا عند طلب الخادم: الذاكرة الفارغة تعيد
    // «المستند غير موجود» فيظهر انتظار كاذب رغم وجود الاعتماد (بلاغ جوال
    // حسين 2026-12-24 على v0.12.9). أي فشل يُرفع صريحًا أو يُعالج بـREST.
    return ref.get({ source: 'server' });
  }
  // قراءة بوابة الاعتماد عبر REST مباشرة برمز دخول المستخدم نفسه: اتصال
  // HTTPS بسيط لا يعتمد على قناة Firestore الحية (WebChannel) التي قد
  // تتعطل داخل متصفحات التطبيقات المدمجة كواتساب على الجوال، فكان فحص
  // الاعتماد يفشل أو يقرأ ذاكرة فارغة رغم صحة المشروع والقواعد والمستند.
  // القواعد نفسها تحكم REST: لا يقرأ إلا مستنده هو.
  function restFieldValue(field) {
    if (!field || typeof field !== 'object') return null;
    if ('stringValue' in field) return field.stringValue;
    if ('booleanValue' in field) return field.booleanValue;
    if ('integerValue' in field) return Number(field.integerValue);
    if ('doubleValue' in field) return field.doubleValue;
    return null;
  }
  async function restGetDoc(path) {
    const user = currentUser();
    if (!user) throw new Error('not-signed-in');
    const token = await user.getIdToken();
    const url = 'https://firestore.googleapis.com/v1/projects/' + CONFIG.projectId
      + '/databases/(default)/documents/' + path.split('/').map(encodeURIComponent).join('/');
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (res.status === 404) return { exists: false, data: null };
    if (!res.ok) {
      const err = new Error('rest-' + res.status);
      err.code = res.status === 403 ? 'permission-denied' : 'unavailable';
      throw err;
    }
    const body = await res.json();
    const data = {};
    for (const [k, v] of Object.entries(body.fields || {})) data[k] = restFieldValue(v);
    return { exists: true, data };
  }
  // بوابتا الدخول (الاعتماد وربط العائلة): REST أولًا عند طلب الخادم،
  // فإن تعذر فقراءة SDK من الخادم، ولا ذاكرة متصفح في أي حال.
  async function gateDoc(collection, uid, forceServer) {
    if (!forceServer) {
      const snap = await getDoc(db().collection(collection).doc(uid), false);
      return { exists: snap.exists, data: snap.exists ? snap.data() : null };
    }
    try { return await restGetDoc(collection + '/' + uid); }
    catch (restErr) {
      const snap = await getDoc(db().collection(collection).doc(uid), true);
      return { exists: snap.exists, data: snap.exists ? snap.data() : null };
    }
  }
  async function familyIdFor(uid, forceServer) {
    const doc = await gateDoc('userFamilies', uid, forceServer);
    return doc.exists ? doc.data.familyId : null;
  }
  async function isSystemOwner(uid, forceServer) {
    const doc = await gateDoc('systemOwners', uid, forceServer);
    return doc.exists;
  }
  // مستمع حي لمستند الاعتماد: الخادم يدفع ظهوره فور إنشائه أو نشر القواعد،
  // فلا تعتمد الشاشة على نتيجة قراءة سلبية قديمة في ذاكرة المتصفح ولا على
  // ضغط الزر. لقطات الذاكرة تُتجاهل حتى لا تعيد حالة انتظار قديمة.
  function watchSystemOwner(uid, onChange, onError) {
    return db().collection('systemOwners').doc(uid).onSnapshot(
      { includeMetadataChanges: true },
      snap => { if (!snap.metadata.fromCache) onChange(snap.exists); },
      err => onError && onError(err));
  }
  async function memberDoc(familyId, uid) {
    const snap = await db().collection('families').doc(familyId)
      .collection('members').doc(uid).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
  }
  function memberData(member) {
    const data = {
      name: member.name || '', phone: FamilyCore.normalizePhone(member.phone),
      email: FamilyCore.normalizeEmail(member.email), role: member.role,
      mustChangePassword: !!member.mustChangePassword
    };
    if (member.firstName) data.firstName = member.firstName;
    return data;
  }
  async function writeLoginIndex(familyId, member, authEmail) {
    const phone = FamilyCore.normalizePhone(member.phone);
    if (!FamilyCore.validPhone(phone)) return;
    await db().collection('loginIndex').doc(await sha256Hex(phone)).set({
      authEmail: FamilyCore.normalizeEmail(authEmail || member.email),
      familyId, uid: member.id
    });
  }
  async function deleteLoginIndex(phone) {
    const normalized = FamilyCore.normalizePhone(phone);
    if (!FamilyCore.validPhone(normalized)) return;
    await db().collection('loginIndex').doc(await sha256Hex(normalized)).delete();
  }
  async function createMemberDocs(familyId, member) {
    const base = db().collection('families').doc(familyId);
    await base.collection('members').doc(member.id).set(memberData(member));
    await base.collection('members').doc(member.id)
      .collection('private').doc('profile').set({ birthDate: member.birthDate || '' });
    await db().collection('userFamilies').doc(member.id)
      .set({ familyId, role: member.role });
    await writeLoginIndex(familyId, member);
  }
  async function ensureOwnerFamily(user, profile) {
    const existing = await familyIdFor(user.uid);
    if (existing) return existing;
    const familyId = 'family-' + user.uid;
    const famRef = db().collection('families').doc(familyId);
    const snap = await famRef.get().catch(() => null);
    if (!snap || !snap.exists) {
      await famRef.set({ ownerId: user.uid, schemaVersion: 1, createdAt: new Date().toISOString() });
    }
    const member = { ...profile, id: user.uid, email: user.email, role: 'owner', mustChangePassword: false };
    await createMemberDocs(familyId, member);
    return familyId;
  }

  // رفع الترحيل على مراحل حتى ترى القواعد العائلة والأعضاء قبل بقية
  // المستندات. المسارات ثابتة فإعادة المحاولة لا تكرر شيئًا.
  function migrationPhase(path) {
    if (/^families\/[^/]+$/.test(path)) return 0;
    if (/\/members\/[^/]+$/.test(path)) return 1;
    if (/\/private\/profile$/.test(path)) return 2;
    if (/^userFamilies\//.test(path)) return 3;
    if (/^loginIndex\//.test(path)) return 4;
    return 5;
  }
  async function uploadMigration(plan) {
    if (!plan || !plan.ok) throw new Error('migration-plan-not-ok');
    const firestore = db();
    const docs = [...plan.docs].sort((a, b) => migrationPhase(a.path) - migrationPhase(b.path));
    let phase = -1;
    for (let i = 0; i < docs.length;) {
      phase = migrationPhase(docs[i].path);
      const group = [];
      while (i < docs.length && migrationPhase(docs[i].path) === phase && group.length < 400) {
        group.push(docs[i++]);
      }
      const batch = firestore.batch();
      for (const d of group) batch.set(firestore.doc(d.path), clean(d.data), { merge: true });
      await batch.commit();
    }
    let verified = 0;
    for (const d of docs) {
      const snap = await firestore.doc(d.path).get().catch(() => null);
      if (snap && snap.exists) verified++;
    }
    return { written: docs.length, verified };
  }

  function queriesFor(familyId, me) {
    const base = db().collection('families').doc(familyId);
    const parent = me.role === 'owner' || me.role === 'wife';
    const q = [];
    const add = (key, query) => q.push({ key, query });
    add('members', base.collection('members'));
    if (parent) add('tasks', base.collection('tasks'));
    else {
      add('tasks', base.collection('tasks').where('assigneeId', '==', me.id));
      add('tasks', base.collection('tasks').where('createdBy', '==', me.id));
    }
    add('shopping', base.collection('shopping'));
    if (parent) {
      add('events', base.collection('events').where('scope', 'in', ['family', 'parents']));
      add('events', base.collection('events').where('ownerId', '==', me.id));
      add('requests', base.collection('requests').where('toParentIds', 'array-contains', me.id));
      add('requests', base.collection('requests').where('scope', '==', 'general'));
      add('expenses', base.collection('expenses'));
      add('wifeAllowanceMovements', base.collection('wifeAllowanceMovements'));
      add('wifeSupportRequests', base.collection('wifeSupportRequests'));
    } else {
      add('events', base.collection('events').where('scope', '==', 'family'));
      add('events', base.collection('events').where('ownerId', '==', me.id));
      add('requests', base.collection('requests').where('createdBy', '==', me.id));
      add('requests', base.collection('requests').where('scope', '==', 'general'));
    }
    add('messages', base.collection('messages').where('fromId', '==', me.id));
    add('messages', base.collection('messages').where('toIds', 'array-contains', me.id));
    if (me.role === 'owner') add('audit', base.collection('audit'));
    return q;
  }

  // اشتراك حي: onData(key, docsOrDoc) لكل مجموعة/مستند مفرد/تاريخ ميلاد خاص.
  // ما لا تسمح به القواعد لدور يفشل وحده دون كسر البقية.
  function subscribeFamily(familyId, me, onData, onError, onReady) {
    const base = db().collection('families').doc(familyId);
    const unsubs = [];
    const privateUnsubs = new Map();
    const parent = me.role === 'owner' || me.role === 'wife';
    const queryList = queriesFor(familyId, me);
    let pendingFirst = queryList.length;
    const firstDone = () => { if (--pendingFirst <= 0 && onReady) onReady(); };
    queryList.forEach(({ key, query }, queryIndex) => {
      let first = true;
      unsubs.push(query.onSnapshot(snap => {
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        onData(key, docs, queryIndex);
        if (first) { first = false; firstDone(); }
        if (key === 'members') {
          for (const member of docs) {
            if (!parent && member.id !== me.id) continue;
            if (privateUnsubs.has(member.id)) continue;
            const unsub = base.collection('members').doc(member.id)
              .collection('private').doc('profile').onSnapshot(
                ps => onData('private:' + member.id, ps.exists ? ps.data() : null),
                err => onError && onError('private', err));
            privateUnsubs.set(member.id, unsub);
          }
        }
      }, err => { if (first) { first = false; firstDone(); } onError && onError(key, err); }));
    });
    const singles = [['reward', true], ['settings', true]];
    if (parent) singles.push(['budget', true], ['wifeAllowance', true]);
    if (me.role === 'owner') singles.push(['salary', true]);
    for (const [key] of singles) {
      unsubs.push(base.doc(SINGLE_DOCS[key]).onSnapshot(
        snap => onData(key, snap.exists ? snap.data() : null),
        err => onError && onError(key, err)));
    }
    return () => {
      unsubs.forEach(u => u());
      privateUnsubs.forEach(u => u());
    };
  }

  function changedFields(before, after) {
    const out = {};
    const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
    for (const k of keys) {
      if (k === 'id' || k === 'pass' || k === 'birthDate') continue;
      if (JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k])) {
        out[k] = after?.[k] === undefined
          ? firebase.firestore.FieldValue.delete() : clean(after[k]);
      }
    }
    return out;
  }

  // مزامنة فروق الحالة: إنشاء الجديد وتحديث الحقول المتغيرة فقط، حتى
  // تحترم الكتابة قواعد كل دور (المكلف يؤكد فقط، الرسالة علامات فقط...).
  async function syncDiff(prev, next, familyId, me) {
    const base = db().collection('families').doc(familyId);
    const writes = [];
    const prevMembers = new Map((prev.members || []).map(m => [m.id, m]));
    for (const member of next.members || []) {
      const before = prevMembers.get(member.id);
      if (!before) continue; // إنشاء الأعضاء يتم صراحة بحساب Auth أولًا
      const fields = changedFields(memberData(before), memberData(member));
      if (Object.keys(fields).length) {
        writes.push(base.collection('members').doc(member.id).update(fields));
      }
      if ((before.birthDate || '') !== (member.birthDate || '')) {
        writes.push(base.collection('members').doc(member.id)
          .collection('private').doc('profile')
          .set({ birthDate: member.birthDate || '' }, { merge: true }));
      }
      if (FamilyCore.normalizePhone(before.phone) !== FamilyCore.normalizePhone(member.phone)
          || FamilyCore.normalizeEmail(before.email) !== FamilyCore.normalizeEmail(member.email)) {
        writes.push((async () => {
          await writeLoginIndex(familyId, member,
            member.id === me.id && currentUser() ? currentUser().email : member.email);
          if (FamilyCore.normalizePhone(before.phone) !== FamilyCore.normalizePhone(member.phone)) {
            await deleteLoginIndex(before.phone).catch(() => {});
          }
        })());
      }
    }
    for (const col of COLLECTIONS) {
      const beforeMap = new Map((prev[col] || []).map(x => [x.id, x]));
      for (const item of next[col] || []) {
        if (!item || !item.id) continue;
        const before = beforeMap.get(item.id);
        const ref = base.collection(col).doc(item.id);
        if (!before) writes.push(ref.set(clean(item)));
        else {
          const fields = changedFields(before, item);
          if (Object.keys(fields).length) writes.push(ref.update(fields));
        }
      }
    }
    for (const [key, path] of Object.entries(SINGLE_DOCS)) {
      if (JSON.stringify(prev[key] ?? null) !== JSON.stringify(next[key] ?? null)
          && next[key] !== null && next[key] !== undefined) {
        writes.push(base.doc(path).set(clean(next[key])));
      }
    }
    await Promise.all(writes);
    return writes.length;
  }

  return { CONFIG, isConfigured, onAuth, currentUser, signIn, signUpOwner, signOut,
    createMemberAccount, reauth, updatePassword, verifyBeforeUpdateEmail, sendPasswordReset,
    familyIdFor, isSystemOwner, watchSystemOwner, restGetDoc, memberDoc, createMemberDocs, ensureOwnerFamily,
    writeLoginIndex, uploadMigration, subscribeFamily, syncDiff, sha256Hex, clean };
})();
if (typeof module !== 'undefined') module.exports = FamilyCloud;
