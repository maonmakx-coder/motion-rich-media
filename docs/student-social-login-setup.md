# إعداد تسجيل دخول الطلاب باستخدام Google وMicrosoft

هذا المستند يوضح رابطين مختلفين يجب عدم الخلط بينهما:

1. **Google OAuth Callback:** يستقبل رد Google داخل Supabase.
2. **Student Redirect URL:** يعيد الطالب من Supabase إلى صفحة حساب الطالب في الموقع.

## 1. Google Cloud Console

أنشئ OAuth Client من نوع **Web application** في Google Cloud Console.

**Authorized JavaScript origins** (من دون مسار):
`https://motion-rich-media.lovable.app`

أضف أي نطاق إنتاج إضافي تستخدمه الكلية كـ Origin مستقل. وللتطوير المحلي فقط يمكن إضافة:
`http://localhost:3000`

**Authorized redirect URIs** (انسخ الرابط التالي كما هو، ولا تستبدله بمسار `/student`):

`https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/callback`

تأكد من أن Google OAuth Consent Screen يحتوي على نطاقات الملف الشخصي الأساسية التي يحتاجها تسجيل الدخول: `openid` و`email` و`profile`.

## 2. Supabase Dashboard — تفعيل Google

افتح المشروع `qlmtzfazxtrayeukireu` ثم:

**Authentication → Sign In / Providers → Google**

- فعّل Google.
- أدخل **Client ID** و**Client Secret** الصادرين من Google Cloud Console.
- احفظ الإعدادات.

لا تضع Client Secret في GitHub أو في ملفات الواجهة أو في أي متغير يبدأ بـ `VITE_`. يجب أن يبقى داخل إعدادات مزود المصادقة في Supabase.

## 3. Supabase Dashboard — عناوين الرجوع للموقع

افتح:

**Authentication → URL Configuration**

اضبط:

**Site URL**
`https://motion-rich-media.lovable.app`

**Redirect URLs**
أضف عنوان العودة الدقيق:

`https://motion-rich-media.lovable.app/student`

إن كنت تستخدم معاينات Lovable، أضف فقط عناوين المعاينة التي تعتمدها، مثل:
- `https://*.lovable.app/**`
- `https://*.lovableproject.com/**`

وللتطوير المحلي:
- `http://localhost:3000/student`

الكود يرسل عنوان العودة بحسب النطاق الذي فتح منه الطالب:
`window.location.origin + "/student"`
ولذلك يجب أن يكون هذا العنوان مسموحًا في Supabase URL Configuration لكل بيئة مستخدمة.

## 4. Microsoft

لا يتغير مسار Microsoft ضمن هذا الإصلاح: يستخدم زر Microsoft مزود Supabase باسم `azure` عندما يكون مفعّلًا، ويظل بديل Lovable Cloud الحالي متاحًا له على الموقع المنشور إذا لم يكن Azure مفعّلًا في Supabase. هذا البديل خاص بـ Microsoft فقط. في الحالتين يظل عنوان الرجوع إلى `/student` كما هو. يستخدم Supabase نفس Callback:

`https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/callback`

احتفظ بإعدادات Microsoft Entra ID وClient ID وClient Secret الحالية كما هي.

## 5. سلوك بوابة الطالب والاختبار

- Google يستخدم مزود Supabase الرسمي `google`، ويعود إلى `/student`.
- Microsoft يظل يستخدم `azure` ويعود إلى `/student`.
- تسجيل الدخول بالبريد الإلكتروني وكلمة المرور وإنشاء الحساب لا يتغيران.
- بعد عودة OAuth، تتحقق صفحة الطالب من الجلسة وبريد الحساب وملف الطالب قبل عرض بياناته.

بعد حفظ الإعدادات، اختبر من متصفح كمبيوتر ومن هاتف:
1. افتح `https://motion-rich-media.lovable.app/student`.
2. اضغط تسجيل الدخول باستخدام Google واختر حساب اختبار مصرحًا له.
3. وافق على شاشة Google، ثم تحقق من العودة إلى `/student` وظهور منطقة حساب الطالب.
4. كرر الاختبار باستخدام Microsoft.
5. سجّل الخروج ثم اختبر البريد الإلكتروني وكلمة المرور.

نجاح فحوصات الكود وحده لا يثبت نجاح OAuth الخارجي؛ يجب أن تكون بيانات Google صحيحة والمزود مفعّلًا في Supabase، ثم إكمال تجربة Google فعلية.
