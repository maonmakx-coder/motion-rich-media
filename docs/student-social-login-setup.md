# إعداد تسجيل دخول الطلاب باستخدام Google وMicrosoft

## رابط الرجوع الخاص بـ Supabase

استخدم رابط callback التالي كما هو في كل من Google Cloud Console وMicrosoft Entra ID:

`https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/callback`

رسالة الخطأ `Unsupported provider: provider is not enabled` تعني أن خيار المزوّد نفسه غير مفعّل في إعدادات Supabase Auth. كود الموقع يستخدم اسمي المزودين الصحيحين: `google` و`azure` (Microsoft)، لكن التطبيق لا يستطيع تجاوز حالة التعطيل من جهة الموقع.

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

## التحقق من إعدادات OAuth

- في Supabase افتح Authentication → Sign In / Providers، وافتح Google ثم Azure.
- تأكد أن Enable provider مفعّل وأن Client ID وClient Secret محفوظان لكل مزوّد.
- رابط callback لدى Supabase هو عنوان الخادم الذي تضيفه إلى Google وMicrosoft كـ Redirect URI، أما رابط `/student` فهو عنوان العودة إلى الموقع ويضاف إلى Supabase URL Configuration.
- لا يمكن تفعيل مزوّد خارجي دون Client ID وClient Secret صادرين من تطبيق OAuth نفسه. لا تستخدم كلمة مرور الطالب ولا تضع هذه الأسرار في كود الواجهة.
- في Microsoft، اختر أنواع الحسابات التي تسمح للطلاب بتسجيل الدخول، وتأكد من طلب نطاق `email`.

## بعد الإعداد

- اختبر الدخول بحساب Google تجريبي.
- اختبر الدخول بحساب Microsoft تجريبي.
- اختبر إنشاء حساب جديد بالبريد وكلمة المرور، ثم الدخول والخروج.
- تأكد من عودة كل تدفق إلى `/student` ومن إنشاء سجل `profiles` تلقائيًا عبر trigger الخاص بالمشروع.
- لا تضع Client Secret أو أي رمز OAuth في المستودع أو في واجهة المتصفح.
