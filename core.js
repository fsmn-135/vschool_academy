// =========================================================================
// المحرك السحابي المركزي لمنصة V-School (core.js)
// مجاني 100% — سريع وخفيف — يدعم الصلاحيات والأرشفة الشاملة
// =========================================================================

// 1. مفاتيح الربط السحابي (استبدلها ببيانات مشروعك الجديد في Supabase)
const SUPABASE_URL = 'https://dvxronjpjnhynipqxtih.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_5H3cfu2Mq1ZPQ87HybAcWA_bVDW3ove';
let dbClient = null;

function getDB() {
    if (!dbClient && window.supabase && SUPABASE_URL !== 'YOUR_NEW_SUPABASE_URL') {
        dbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return dbClient;
}

// =========================================================================
// 2. محرك التقويم الهجري والميلادي والوقت الفعلي حسب المنطقة الزمنية
// =========================================================================
function getTimeStamp() {
    const now = new Date();
    return {
        hijri: new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        }).format(now),
        gregorian: new Intl.DateTimeFormat('ar-SA', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        }).format(now),
        time: now.toLocaleTimeString('ar-EG', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        }),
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

// =========================================================================
// 3. محرك الصلاحيات الصارم وحالة الاتصال المباشر (Online / Offline)
// =========================================================================
function canDo(user, permissionKey) {
    if (!user) return false;
    // مدير المنصة العام يمتلك كافة الصلاحيات تلقائياً
    if (user.role === 'admin') return true;
    // باقي المستخدمين يعملون فقط وفق الصلاحيات الممنوحة لهم من المدير
    return Boolean(user.permissions && user.permissions[permissionKey] === true);
}

async function setOnlineStatus(userId, state) {
    const db = getDB();
    if (!db || !userId) return;
    await db.from('users').update({
        is_online: state,
        last_seen: new Date().toISOString()
    }).eq('id', userId);
}

// تحديث حالة الاتصال تلقائياً عند إغلاق المتصفح أو الخروج
window.addEventListener('beforeunload', () => {
    const savedSession = localStorage.getItem('vs_active_user');
    if (savedSession) {
        const u = JSON.parse(savedSession);
        setOnlineStatus(u.id, false);
    }
});

// =========================================================================
// 4. الأرشيف الشامل وسجل الرقابة (كتابي / صور / صوت / فيديو / ملفات)
// =========================================================================
async function recordActivity(user, actionType, contentType = 'text', details = '', mediaUrl = null) {
    const db = getDB();
    if (!db || !user) return;
    const s = getTimeStamp();

    await db.from('activity_logs').insert([{
        user_id: user.id,
        user_name: user.full_name || user.first_name,
        user_role: user.role,
        branch_id: user.branch_id || null,
        action_type: actionType,
        content_type: contentType,
        details: details,
        media_url: mediaUrl,
        hijri_date: s.hijri,
        gregorian_date: s.gregorian,
        action_time: s.time,
        timezone: s.tz
    }]);
}

// دالة رفع أي ملف بأي صيغة (صورة، صوت، فيديو، مستند، ملف مضغوط) وأرشفته تلقائياً
async function uploadMediaAnyFormat(user, file, folder, actionTitle) {
    const db = getDB();
    if (!db || !file) return null;

    // تصنيف نوع الوسائط تلقائياً لحفظه في سجل الرقابة
    let type = 'file';
    if (file.type.startsWith('image/')) type = 'image';
    else if (file.type.startsWith('audio/')) type = 'audio';
    else if (file.type.startsWith('video/')) type = 'video';

    const cleanFileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
    const path = `${folder}/${cleanFileName}`;

    const { error } = await db.storage.from('vschool_files').upload(path, file);
    if (error) {
        alert('تعذر رفع الملف إلى السحابة: ' + error.message);
        return null;
    }

    const { data } = db.storage.from('vschool_files').getPublicUrl(path);
    
    // تسجيل العملية والرابط في سجل الرقابة الشامل
    await recordActivity(user, actionTitle, type, `ملف مرفوع: ${file.name}`, data.publicUrl);
    return data.publicUrl;
}

// =========================================================================
// 5. تصدير البيانات والملفات لذاكرة خارجية (Excel CSV / JSON)
// =========================================================================
async function downloadExternalBackup(tableName, format = 'csv') {
    const db = getDB();
    if (!db) {
        alert('يرجى التأكد من ربط مفاتيح Supabase أولاً.');
        return;
    }

    const { data, error } = await db.from(tableName).select('*');
    if (error || !data || !data.length) {
        alert('لا توجد بيانات مسجلة في هذا القسم للتصدير حالياً.');
        return;
    }

    const dateTag = new Date().toISOString().slice(0, 10);
    const filename = `VSchool_${tableName}_${dateTag}.${format}`;
    let content = '';
    let mime = '';

    if (format === 'json') {
        content = JSON.stringify(data, null, 2);
        mime = 'application/json';
    } else {
        const headers = Object.keys(data[0]).join(',');
        const rows = data.map(row =>
            Object.values(row).map(v => {
                const val = (typeof v === 'object' && v !== null) ? JSON.stringify(v) : (v ?? '');
                return `"${String(val).replace(/"/g, '""')}"`;
            }).join(',')
        );
        // إضافة رمز \uFEFF لدعم الحروف العربية بشكل سليم عند الفتح في برنامج Excel
        content = '\uFEFF' + [headers, ...rows].join('\n');
        mime = 'text/csv;charset=utf-8;';
    }

    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
}

