# إعداد تسجيل الدخول باستخدام Google وMicrosoft

تم تجهيز صفحة الطالب لاستدعاء Supabase Auth عبر OAuth. لا يُدخل الطالب كلمة مرور Google أو Microsoft في موقع الكلية؛ يذهب تسجيل الدخول إلى صفحة موفّر الهوية ثم يعود إلى `/student`.

## رابط العودة إلى Supabase

استخدم رابط Callback التالي داخل إعدادات تطبيق OAuth لدى Google وMicrosoft:

```text
https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/callback
```

## Google

1. أنشئ OAuth Client من نوع Web application في Google Cloud Console.
2. أضف أصل الموقع المنشور ضمن Authorized JavaScript origins، وأضف أصل التطوير المحلي عند الحاجة.
3. أضف رابط Supabase Callback أعلاه ضمن Authorized redirect URIs.
4. في Supabase Dashboard افتح Authentication ثم Sign In / Providers ثم Google، وفعّل المزوّد وأدخل Client ID وClient Secret.
5. احفظ الإعدادات واختبر الدخول بحساب Google غير مخصص لإدارة الموقع.

## Microsoft

1. أنشئ App registration في Microsoft Entra ID.
2. أضف منصة Web واستخدم رابط Supabase Callback أعلاه كـ Redirect URI.
3. أنشئ Client Secret من Certificates & secrets.
4. في Supabase Dashboard افتح Authentication ثم Sign In / Providers ثم Azure (Microsoft)، وفعّل المزوّد وأدخل Application (client) ID وClient Secret.
5. راجع Supported account types حسب نطاق الحسابات التي تريد السماح بها، واحفظ الإعدادات.

## عناوين إعادة التوجيه المسموح بها

في Supabase Dashboard افتح Authentication ثم URL Configuration، وأضف إلى Redirect URLs:
- `https://YOUR-PRODUCTION-DOMAIN/student`
- `http://localhost:3000/student` للتطوير المحلي عند استخدام هذا المنفذ.
- عناوين Preview الفعلية التي تستخدمها بيئة النشر.

يجب أن يطابق عنوان `redirectTo` الذي يرسله التطبيق أحد العناوين المسموح بها في Supabase.

## ملاحظات أمنية

- لا تضع Client Secret أو أي مفتاح سري في ملفات الواجهة أو GitHub.
- احفظ أسرار مزوّدي OAuth داخل إعدادات Auth في Supabase Dashboard فقط.
- إنشاء حساب Supabase Auth وملف `profiles` يتمان عبر تدفق التسجيل والمحفّز الموجود في قاعدة البيانات.
- يظل دخول البريد الإلكتروني وكلمة المرور متاحًا بجانب OAuth.
