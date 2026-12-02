import { BadgeCheck, Building2, FileStack, GraduationCap, Layers, UserPlus } from "lucide-react";
import { targetVideoKey } from "@/lib/sign-pages";

/** «رحلتك في ست خطوات» on the new-student guide page. */
export const GUIDE_PATH = "/guide";

export const GUIDE_STEPS = [
  { icon: Building2, t: "التنسيق", d: "سجّل رغباتك عبر موقع التنسيق الإلكتروني واختر كلية التربية النوعية – جامعة الإسكندرية." },
  { icon: BadgeCheck, t: "اختبارات القدرات", d: "إذا رغبت في قسم التربية الفنية، يجب اجتياز اختبار القدرات (فنون) في موعده." },
  { icon: FileStack, t: "تجهيز الأوراق", d: "جهّز المستندات المطلوبة وفق إعلان شؤون الطلاب الرسمي لهذا العام." },
  { icon: UserPlus, t: "التسجيل بالكلية", d: "توجّه لإدارة شؤون الطلاب لتسليم الملف واستلام الكارنيه." },
  { icon: Layers, t: "الالتحاق بالقسم", d: "يتم توزيعك على القسم وفق رغبتك ونتيجة القدرات والقواعد المعتمدة." },
  { icon: GraduationCap, t: "بداية الدراسة", d: "تابع الجداول الدراسية وابدأ رحلتك في الفرقة الأولى." },
];

/** Where a step's own video is saved: the step title on the guide page (one video per step). */
export const guideStepVideoKey = (title: string) => targetVideoKey(GUIDE_PATH, title);

/** «الخطوة ١: التنسيق» */
export const guideStepLabel = (index: number, title: string) => `الخطوة ${(index + 1).toLocaleString("ar-EG")}: ${title}`;
