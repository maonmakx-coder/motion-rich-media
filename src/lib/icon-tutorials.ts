export type IconTutorialTarget = {
  id: string;
  label: string;
  group: string;
  area: string;
};

export const ICON_TUTORIAL_PAGE = "icon-tutorials";
export const ICON_TUTORIAL_KEY_PREFIX = "icon-tutorial:";

export const ICON_TUTORIAL_TARGETS: IconTutorialTarget[] = [
  { id: "accessibility.font-increase", label: "تكبير حجم الخط", group: "إمكانية الوصول", area: "شريط أدوات أعلى الموقع" },
  { id: "accessibility.font-decrease", label: "تصغير حجم الخط", group: "إمكانية الوصول", area: "شريط أدوات أعلى الموقع" },
  { id: "accessibility.high-contrast", label: "التباين العالي", group: "إمكانية الوصول", area: "شريط أدوات أعلى الموقع" },
  { id: "accessibility.theme", label: "الوضع الفاتح والداكن", group: "إمكانية الوصول", area: "شريط أدوات أعلى الموقع" },
  { id: "accessibility.reduce-motion", label: "إيقاف الحركة", group: "إمكانية الوصول", area: "شريط أدوات أعلى الموقع" },
  { id: "header.search", label: "البحث في الموقع", group: "التنقل في الموقع", area: "رأس الموقع" },
  { id: "header.mobile-menu", label: "القائمة الرئيسية على الهاتف", group: "التنقل في الموقع", area: "رأس الموقع" },
  { id: "library.search", label: "البحث داخل المكتبة", group: "المكتبة والجداول", area: "المكتبة التعليمية" },
  { id: "library.department-filter", label: "تصفية المكتبة حسب القسم", group: "المكتبة والجداول", area: "المكتبة التعليمية" },
  { id: "library.year-filter", label: "تصفية المكتبة حسب الفرقة الدراسية", group: "المكتبة والجداول", area: "المكتبة التعليمية" },
  { id: "library.preview", label: "عرض الملف داخل الموقع", group: "المكتبة والجداول", area: "بطاقات ملفات المكتبة" },
  { id: "library.download", label: "تنزيل الملف", group: "المكتبة والجداول", area: "بطاقات ملفات المكتبة" },
  { id: "schedule.filters", label: "فلاتر الجدول الدراسي", group: "المكتبة والجداول", area: "الجدول الدراسي" },
  { id: "schedule.reset", label: "إظهار كل الجداول", group: "المكتبة والجداول", area: "الجدول الدراسي" },
  { id: "student.google-login", label: "تسجيل الدخول باستخدام Google", group: "حساب الطالب", area: "بوابة الطالب" },
  { id: "student.microsoft-login", label: "تسجيل الدخول باستخدام Microsoft", group: "حساب الطالب", area: "بوابة الطالب" },
  { id: "student.email-login", label: "تسجيل الدخول بالبريد الإلكتروني", group: "حساب الطالب", area: "بوابة الطالب" },
  { id: "student.register", label: "إنشاء حساب طالب جديد", group: "حساب الطالب", area: "بوابة الطالب" },
  { id: "student.submit-message", label: "إرسال شكوى أو مقترح", group: "حساب الطالب", area: "حساب الطالب" },
  { id: "deaf-support.watch-video", label: "مشاهدة فيديو لغة الإشارة", group: "دعم الطلاب", area: "صفحة الصم وضعاف السمع" },
  { id: "news.open-story", label: "فتح تفاصيل الخبر", group: "الأخبار والمعرض", area: "صفحة الأخبار" },
  { id: "gallery.open-photo", label: "فتح صورة من المعرض", group: "الأخبار والمعرض", area: "معرض الصور" },
];

export function iconTutorialKey(targetId: string) {
  return `${ICON_TUTORIAL_KEY_PREFIX}${targetId}`;
}

export function getIconTutorialTarget(targetId: string) {
  return ICON_TUTORIAL_TARGETS.find((target) => target.id === targetId) ?? null;
}
