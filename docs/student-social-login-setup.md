# إعداد تسجيل دخول الطلاب باستخدام Google وMicrosoft

هذا المستند يوضح رابطين مختلفين يجب عدم الخلط بينهما:

1. **OAuth Callback:** يستقبل رد مزود الهوية داخل Supabase.
2. **Student Redirect URL:** يعيد الطالب بعد إتمام الدخول إلى صفحة حسابه في الموقع.

## 1. إعداد Supabase URL Configuration

في Authentication → URL Configuration:

**Site URL**
`https://motion-rich-media.lovable.app`

**Redirect URLs**
أضف:
`https://motion-rich-media.lovable.app/student`

ولمعاينات Lovable المعتمدة فقط، أضف:
- `https://*.lovableproject.com/**`
- `https://*.lovable.app/**`

الكود يعيد الطالب إلى `window.location.origin + "/student"`، لذلك يجب أن يكون نطاق الاستخدام مضافًا إلى قائمة Redirect URLs.

## 2. Google Cloud Console

إعدادات Google الحالية لا تتغير ضمن إصلاح Microsoft هذا.

**Authorized redirect URI** في Google يجب أن يبقى:
`https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/callback`

## 3. Microsoft Entra ID

في App registrations → تطبيق الموقع → Authentication → Platform: Web، ضع عنوان الرجوع التالي كما هو:

`https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/callback`

هذا هو **Redirect URI داخل Microsoft Entra**. لا تضع هذا العنوان في خانة Azure Tenant URL داخل Supabase.

في التطبيق، يجب أن يسمح نوع الحسابات بالحسابات التي تريدها الكلية (حسابات مؤسسية، أو شخصية ومؤسسية معًا). لا تغيّر Client ID أو Client Secret الحاليين ما داما صحيحين.

## 4. Supabase Auth → Azure (Microsoft)

تأكد من:
- Azure Enabled.
- Client ID = Application (client) ID من Microsoft Entra.
- Client Secret = قيمة Secret Value من Microsoft Entra، وليس Secret ID.
- **Azure Tenant URL:** إذا كان تطبيق Entra يسمح بالحسابات المؤسسية والشخصية معًا، اترك الحقل فارغًا ليستخدم Supabase النطاق الافتراضي `common`، أو استخدم `https://login.microsoftonline.com/common`.

**مهم جدًا:** لا تضع رابط Supabase Callback في خانة Azure Tenant URL. عند وضع `/callback` كجزء من عنوان المستأجر، يحاول Supabase فتح مسار خاطئ مثل `/callback/oauth2/v2.0/authorize` ويعيد 404 بدل صفحة Microsoft. هذا هو نمط الخطأ الظاهر في سجلات المشروع.

إذا كان تطبيق Microsoft مخصصًا لمستأجر مؤسسة واحدة فقط، استخدم عنوان المستأجر الحقيقي:
`https://login.microsoftonline.com/<tenant-id>`

## 5. سلوك الكود

- Google يظل على مزود `google` وبنطاقاته الحالية واختيار الحساب الحالي.
- Microsoft يستخدم مزود Supabase `azure` ويطلب النطاق `email` الذي يتطلبه Supabase Azure حتى يعيد البريد الإلكتروني.
- مزودا OAuth يعودان إلى `/student`.
- تسجيل الدخول بالبريد الإلكتروني وكلمة المرور وإنشاء الحساب لا يتغيران.

نجاح فحوصات الكود لا يثبت بمفرده نجاح OAuth الخارجي؛ بعد ضبط Azure Tenant URL، اختبر الدخول بحساب Microsoft فعلي وتأكد من العودة إلى `https://motion-rich-media.lovable.app/student`.
