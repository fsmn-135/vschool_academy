// 1. مفاتيح الربط السحابي (ضع بيانات مشروعك في Supabase هنا)
const SUPABASE_URL = 'https://dvxronjpjnhynipqxtih.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_5H3cfu2Mq1ZPQ87HybAcWA_bVDW3ove';
let dbClient = null;

function getDB() {
    if (!dbClient && window.supabase && SUPABASE_URL !== 'YOUR_NEW_SUPABASE_URL') {
        dbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return dbClient;
}

// 2. التقويم الهجري والميلادي والوقت الفعلي
function getTimeStamp() {
    const now = new Date();
    return {
        hijri: new Intl.DateTimeFormat('ar-SA-u-ca-islamic', { year: 'numeric', month: 'long', day: 'numeric' }).format(now),
        gregorian: new Intl.DateTimeFormat('ar-SA', { year: 'numeric', month: 'long', day: 'numeric' }).format(now),
        time: now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone
    };
}

function initClock(targetId) {
    const el = document.getElementById(targetId);
    if (!el) return;
    const render = () => {
        const s = getTimeStamp();
        el.innerHTML = `📅 ${s.hijri} هـ | ${s.gregorian} م — ⏰ ${s.time} (${s.tz})`;
    };
    render();
    setInterval(render, 1000);
}

// 3. الصلاحيات وحالة الاتصال
function canDo(user, permissionKey) {
    if (!user) return false;
    if (user.role === 'admin') return true;
    return Boolean(user.permissions && user.permissions[permissionKey] === true);
}

async function setOnlineStatus(userId, state) {
    const db = getDB();
    if (!db || !userId) return;
    await db.from('users').update({ is_online: state, last_seen: new Date().toISOString() }).eq('id', userId);
}

// 4. الأرشيف الشامل وحفظ الإجراءات والوسائط
async function recordActivity(user, actionType, contentType = 'text', details = '', mediaUrl = null) {
    const db = getDB();
    if (!db || !user) return;
    const s = getTimeStamp();
    await db.from('activity_logs').insert([{
        user_id: user.id, user_name: user.full_name || user.first_name, user_role: user.role,
        branch_id: user.branch_id || null, action_type: actionType, content_type: contentType,
        details: details, media_url: mediaUrl, hijri_date: s.hijri,
        gregorian_date: s.gregorian, action_time: s.time, timezone: s.tz
    }]);
}

async function uploadMediaAnyFormat(user, file, folder, actionTitle) {
    const db = getDB();
    if (!db || !file) return null;
    let type = 'file';
    if (file.type.startsWith('image/')) type = 'image';
    else if (file.type.startsWith('audio/')) type = 'audio';
    else if (file.type.startsWith('video/')) type = 'video';

    const path = `${folder}/${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
    const { error } = await db.storage.from('vschool_files').upload(path, file);
    if (error) { alert('فشل رفع الملف: ' + error.message); return null; }

    const { data } = db.storage.from('vschool_files').getPublicUrl(path);
    await recordActivity(user, actionTitle, type, `رفع ملف: ${file.name}`, data.publicUrl);
    return data.publicUrl;
}

// 5. تصدير البيانات لذاكرة خارجية
async function downloadExternalBackup(tableName, format = 'csv') {
    const db = getDB();
    if (!db) return;
    const { data, error } = await db.from(tableName).select('*');
    if (error || !data || !data.length) { alert('لا توجد بيانات للتصدير.'); return; }

    const dateTag = new Date().toISOString().slice(0, 10);
    const filename = `VSchool_${tableName}_${dateTag}.${format}`;
    let content = '', mime = '';

    if (format === 'json') {
        content = JSON.stringify(data, null, 2);
        mime = 'application/json';
    } else {
        const headers = Object.keys(data[0]).join(',');
        const rows = data.map(row => Object.values(row).map(v => `"${String(typeof v === 'object' && v !== null ? JSON.stringify(v) : (v ?? '')).replace(/"/g, '""')}"`).join(','));
        content = '\uFEFF' + [headers, ...rows].join('\n');
        mime = 'text/csv;charset=utf-8;';
    }

    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
}
