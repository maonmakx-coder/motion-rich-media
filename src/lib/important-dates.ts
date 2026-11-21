// «مواعيد مهمة» on the home page: each date, its details and where it leads in the site.
export type ImportantDateLink = { label: string; to: "/schedules" | "/news" | "/guide" | "/student" | "/gallery" | "/departments/$slug"; params?: { slug: string } };

export type ImportantDate = {
  id: string;
  /** The gold badge (the date, or «قريباً» until it is announced). */
  badge: string;
  title: string;
  kind: string;
  summary: string;
  details: string[];
  /** Words of the related published news item's title (its full details are shown from the news). */
  newsKeyword: string;
  links: ImportantDateLink[];
};

export const IMPORTANT_DATES: ImportantDate[] = [
  {
    id: "midterms",
    badge: "قريباً",
    title: "امتحانات منتصف الفصل الأول",
    kind: "امتحانات",
    summary: "امتحانات منتصف الفصل الدراسي الأول لجميع الأقسام والفرق الدراسية.",
    details: ["تُنشر مواعيد كل قسم وفرقة في الأخبار والتنبيهات فور اعتمادها.", "راجع الجدول الدراسي لمعرفة موادك وقاعاتك."],
    newsKeyword: "امتحانات",
    links: [
      { label: "الجدول الدراسي", to: "/schedules" },
      { label: "الأخبار والإعلانات", to: "/news" },
    ],
  },
  {
    id: "registration",
    badge: "قريباً",
    title: "نهاية تسجيل الطلاب الجدد",
    kind: "تسجيل",
    summary: "آخر موعد لاستكمال تسجيل الطلاب الجدد في الكلية.",
    details: ["خطوات التقديم والأوراق المطلوبة موضحة في دليل الطالب الجديد.", "بعد التسجيل أنشئ حساب الطالب لمتابعة جدولك ورسائلك."],
    newsKeyword: "التسجيل",
    links: [
      { label: "دليل الطالب الجديد", to: "/guide" },
      { label: "حساب الطالب", to: "/student" },
    ],
  },
  {
    id: "art-exhibition",
    badge: "قريباً",
    title: "معرض الفنون السنوي",
    kind: "فعاليات",
    summary: "المعرض السنوي لأعمال طلاب قسم التربية الفنية وفعالياته.",
    details: ["تُعرض فيه أعمال الطلاب، ويُعلن عن مواعيد الفعاليات في الأخبار والتنبيهات.", "صور المعارض السابقة متاحة في معرض الصور."],
    newsKeyword: "معرض الفنون",
    links: [
      { label: "معرض الصور", to: "/gallery" },
      { label: "قسم التربية الفنية", to: "/departments/$slug", params: { slug: "art-education" } },
    ],
  },
];
