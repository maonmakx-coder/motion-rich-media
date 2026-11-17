# إعداد تسجيل دخول الطلاب باستخدام Google وMicrosoft

## رابط الرجوع الخاص بـ Supabase

استخدم رابط callback التالي كما هو في كل من Google Cloud Console وMicrosoft Entra ID:

`https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/callback`

بعد تفعيل المزودين، أضف عنوان الموقع المنشور مع المسار `/student` إلى قائمة Redirect URLs في:

Supabase Dashboard → Authentication → URL Configuration

ويجب أن يكون عنوان الموقع الأساسي مضبوطًا في Site URL. لا تضف أسرار OAuth إلى ملفات المشروع أو متغيرات الواجهة العامة.

## Google

1. أنشئ OAuth Client من نوع Web application في Google Cloud Console.
2. أضف رابط Supabase Callback أعلاه ضمن Authorized redirect URIs.
3. انسخ Client ID وClient Secret إلى:
   Supabase Dashboard → Authentication → Sign In / Providers → Google.
4. فعّل Google واحفظ الإعدادات.

زر التطبيق يستخدم مزود Supabase الرسمي `google` ويطلب نطاقات `openid email profile`. تتم المصادقة على موقع Google؛ لا يدخل الطالب كلمة مرور Gmail داخل بوابة الكلية.

## Microsoft

1. افتح Microsoft Entra ID → App registrations → New registration.
2. اختر أنواع الحسابات المناسبة لطلاب الكلية (حسابات شخصية و/أو مؤسسية حسب سياسة الكلية).
3. أضف رابط Supabase Callback أعلاه كـ Web Redirect URI.
4. من Certificates & secrets أنشئ Client Secret جديدًا. انسخ **قيمة السر** نفسها، وليس Secret ID.
5. أدخل Client ID وقيمة Client Secret في:
   Supabase Dashboard → Authentication → Sign In / Providers → Azure (Microsoft).
6. فعّل Azure واحفظ الإعدادات. يمكن تحديد Tenant URL وفق نوع الحسابات المسموح بها.

زر التطبيق يستخدم مزود Supabase `azure` ويطلب نطاق `email` حتى يستطيع Supabase Auth ربط الحساب بهوية بريدية.

## بعد الإعداد

- اختبر الدخول بحساب Google تجريبي.
- اختبر الدخول بحساب Microsoft تجريبي.
- اختبر إنشاء حساب جديد بالبريد وكلمة المرور، ثم الدخول والخروج.
- تأكد من عودة كل تدفق إلى `/student` ومن إنشاء سجل `profiles` تلقائيًا عبر trigger الخاص بالمشروع.
- لا تضع Client Secret أو أي رمز OAuth في المستودع أو في واجهة المتصفح.

## سلوك صفحة الطالب (`/student`)

- تقرأ الصفحة المزودات المفعّلة فعليًا من `https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/settings` (بالمفتاح العام فقط).
  - لا يظهر زر Google إلا إذا كان `external.google = true`، ولا يظهر زر Microsoft إلا إذا كان `external.azure = true`.
  - عند الضغط يُعاد التحقق قبل التحويل، فلا تظهر رسالة Supabase الخام `Unsupported provider: provider is not enabled`.
- بمجرد تفعيل المزود في Supabase يظهر الزر تلقائيًا دون أي تعديل في الكود.
- يعود كل من Google وMicrosoft ورابط تأكيد البريد إلى `<عنوان الموقع>/student`، فيجب إضافة هذا الرابط لكل نطاق مستخدم إلى Redirect URLs، مثل:
  - `https://<النطاق المنشور>/student`
  - `https://*.lovable.app/**` لمعاينات Lovable إن لزم
  - `http://localhost:8080/**` للتطوير المحلي
- ربط الطالب ببياناته: الملف في `public.profiles` مرتبط بمعرّف المستخدم.
  - يربط Supabase دخول Google أو Microsoft بنفس البريد المؤكد بالمستخدم نفسه (Automatic identity linking)، فيظهر للطالب القسم والفرقة المحفوظان.
  - القسم والفرقة المدخلان عند التسجيل يُحفظان في بيانات المستخدم ويُنقلان إلى الملف عند أول دخول بعد تأكيد البريد، دون استبدال أي بيانات موجودة.
