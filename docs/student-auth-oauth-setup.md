# إعداد تسجيل دخول الطلاب باستخدام Google وMicrosoft

تستخدم صفحة /student مصادقة Supabase Auth مع تدفق Authorization Code + PKCE. أزرار Google وMicrosoft لا تطلب كلمة مرور الحساب الخارجي داخل الموقع؛ ينتقل الطالب إلى صفحة المزوّد الرسمية ثم يعود إلى الموقع.

## عنوان callback الخاص بمشروع Supabase

استخدم عنوان callback التالي في تطبيقي Google وMicrosoft:

https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/callback

هذا هو عنوان مزوّد المصادقة في Supabase، وليس عنوان صفحة الطالب.

## إعداد Supabase

1. افتح مشروع Supabase ثم **Authentication → Sign In / Providers**.
2. فعّل مزوّد **Google** وأدخل Web Client ID وClient Secret.
3. فعّل مزوّد **Azure (Microsoft)** وأدخل Application (client) ID وClient Secret Value.
4. في إعداد **Authentication → URL Configuration → Redirect URLs** أضف:
   - عنوان الموقع الفعلي متبوعًا بـ /student، مثل https://YOUR-SITE-DOMAIN/student.
   - عنوان بيئة المعاينة الفعلي متبوعًا بـ /student إن كنت تستخدم بيئة معاينة.
   - عنوان التطوير المحلي الذي تشغّل عليه التطبيق متبوعًا بـ /student.
5. احتفظ بـ Site URL على النطاق الأساسي المنشور للموقع.

## Google Cloud

1. افتح [Google Auth Platform](https://console.cloud.google.com/auth/overview) وأنشئ أو اختر مشروعًا.
2. اضبط Branding وAudience وData Access، وأضف النطاق الفعلي للموقع إلى Authorized JavaScript origins.
3. أنشئ OAuth Client ID من النوع **Web application**.
4. أضف عنوان callback أعلاه إلى **Authorized redirect URIs**.
5. أدخل Client ID وClient Secret في إعداد Google داخل Supabase فقط.

النطاقات الأساسية التي يحتاجها Supabase هي openid وemail وprofile.

## Microsoft Entra ID

1. افتح [Microsoft Entra admin center](https://entra.microsoft.com/) ثم **App registrations → New registration**.
2. اختر أنواع الحسابات التي تسمح بها سياسة الكلية (حسابات المؤسسة فقط أو الحسابات الشخصية والمؤسسية).
3. أضف عنوان callback أعلاه كـ **Web Redirect URI**.
4. أنشئ Client Secret جديدًا، وانسخ **Secret Value** وليس Secret ID.
5. أدخل Application (client) ID وSecret Value في إعداد Azure داخل Supabase.

الكود يطلب نطاق email من Microsoft لأنه مطلوب لدى Supabase Azure Auth.

## التحقق بعد الإعداد

من صفحة /student جرّب كل طريقة بحساب اختبار تملكه:

- تسجيل الدخول بالبريد الإلكتروني وكلمة المرور، وإنشاء حساب جديد بعنوان بريد اختبار.
- تسجيل الدخول باستخدام Google.
- تسجيل الدخول باستخدام Microsoft.

بعد كل دخول تأكد من ظهور اسم الحساب في بوابة الطالب وإمكانية حفظ بيانات القسم والفرقة وفتح الشكاوى السابقة. جرّب تسجيل الخروج من الجهاز الحالي ثم تسجيل الخروج من كل الجلسات.

**لا تحفظ Client Secrets في GitHub أو ملفات الواجهة أو محادثات الدعم.** أدخلها في إعدادات مزوّد المصادقة في Supabase، ولا تطلب من الطلاب أبدًا كلمات مرور Gmail أو Microsoft داخل الموقع.
