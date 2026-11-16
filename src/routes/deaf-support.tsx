import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BellRing, CheckCircle2, ClipboardList, Ear, Mail, Mic, MicOff, Play, ScrollText, Send, ShieldCheck, Video } from "lucide-react";
import heroImg from "@/assets/deaf-support.jpg";
import techImg from "@/assets/dept-tech.jpg";
import artImg from "@/assets/dept-art.jpg";
import newImg from "@/assets/new-students.jpg";
import eduImg from "@/assets/dept-edu.jpg";
import libraryImg from "@/assets/library.jpg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PageHero, SectionTitle } from "@/components/site/PageHero";
import { Reveal, Stagger, StaggerItem } from "@/components/site/Reveal";
import { college, signTerms } from "@/lib/site-data";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";

export const Route = createFileRoute("/deaf-support")({
  head: () => ({
    meta: [
      { title: "دعم الطلاب الصم وضعاف السمع | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "الأقسام التي تستقبل الطلاب الصم وضعاف السمع، القبول والدمج، فيديوهات لغة الإشارة المصرية، التنبيهات المرئية والتواصل الكتابي." },
      { property: "og:title", content: "دعم الطلاب الصم وضعاف السمع" },
      { property: "og:description", content: "لغة الإشارة المصرية، تنبيهات مرئية، وتواصل كتابي مع إدارة الكلية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DeafPage,
});

function DeafPage() {
  return (
    <>
      <PageHero image={heroImg} eyebrow="أولوية الكلية" title="الطلاب الصم وضعاف السمع وطلاب الدمج" subtitle="محتوى مرئي واضح، لغة الإشارة المصرية، تنبيهات مرئية، وتواصل كتابي مباشر مع الإدارة." />
      <WelcomingDepts />
      <AdmissionRights />
      <SignVideos />
      <Glossary />
      <Tools />
      <WrittenContact />
    </>
  );
}

function WelcomingDepts() {
  const depts = [
    { slug: "educational-technology", name: "تكنولوجيا التعليم", img: techImg, d: "إنتاج الصور والفيديو والوسائط المتعددة — مجال بصري يناسب الطلاب الصم وضعاف السمع." },
    { slug: "art-education", name: "التربية الفنية", img: artImg, d: "الرسم والنحت والخزف والأشغال الفنية — تعبير بصري وإبداع بلا حدود." },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-20">
      <SectionTitle eyebrow="الأقسام" title="أقسام تستقبل الطلاب الصم وضعاف السمع" />
      <div className="mt-10 grid gap-8 md:grid-cols-2">
        {depts.map((d, i) => (
          <Reveal key={d.slug} from={i ? "left" : "right"}>
            <Link to="/departments/$slug" params={{ slug: d.slug }} className="group relative block h-96 overflow-hidden rounded-[2rem] shadow-lift">
              <img src={d.img} alt={d.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.5s] group-hover:scale-110" />
              <div className="absolute inset-0 bg-card-overlay" />
              <div className="absolute bottom-0 p-8 text-primary-foreground">
                <span className="inline-flex items-center gap-1 rounded-full bg-gold px-3 py-1 text-xs font-bold text-gold-foreground"><Ear className="size-3.5" /> متاح للصم وضعاف السمع</span>
                <h3 className="mt-3 text-3xl font-bold">{d.name}</h3>
                <p className="mt-2 text-primary-foreground/85">{d.d}</p>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function AdmissionRights() {
  const blocks = [
    { icon: ClipboardList, t: "شروط القبول وإجراءات التقديم", items: ["التقديم عبر مكتب التنسيق وفق قواعد العام الجامعي.", "تقديم المستندات الطبية المعتمدة لإثبات الإعاقة السمعية.", "التوجه لشؤون الطلاب لاستكمال ملف الدمج."] },
    { icon: ShieldCheck, t: "الحقوق والتسهيلات التعليمية", items: ["إتاحة المحتوى مكتوباً ومرئياً.", "التنبيهات والإعلانات المرئية.", "التواصل الكتابي مع الإدارة وأعضاء هيئة التدريس."] },
    { icon: ScrollText, t: "إجراءات الدمج", items: ["تسجيل الطالب ضمن طلاب الدمج بشؤون الطلاب.", "التنسيق مع القسم العلمي المختص.", "متابعة الطالب خلال الفرق الدراسية."] },
  ];
  return (
    <section className="relative overflow-hidden bg-ink py-20 text-ink-foreground">
      <div className="pattern-arabesque absolute inset-0 opacity-30" />
      <div className="relative mx-auto max-w-7xl px-4">
        <h2 className="text-4xl font-bold">القبول والحقوق <span className="text-gradient-gold">والدمج</span></h2>
        <p className="mt-4 max-w-3xl rounded-2xl border border-alert/60 bg-alert/15 p-4 text-sm">
          ملاحظة: البنود التالية إطار عام في انتظار الاعتماد الرسمي من إدارة الكلية، وتُحدَّث وفق القرارات الرسمية. للتأكيد تواصل مع شؤون الطلاب.
        </p>
        <Stagger className="mt-10 grid gap-6 md:grid-cols-3">
          {blocks.map((b) => (
            <StaggerItem key={b.t}>
              <motion.div whileHover={{ y: -8 }} className="h-full rounded-3xl border border-ink-foreground/10 bg-ink-foreground/5 p-7 backdrop-blur">
                <b.icon className="size-10 text-gold" />
                <h3 className="mt-4 text-xl font-bold">{b.t}</h3>
                <ul className="mt-4 space-y-3 text-sm text-ink-foreground/80">
                  {b.items.map((i) => <li key={i} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gold" />{i}</li>)}
                </ul>
              </motion.div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

function SignVideos() {
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [active, setActive] = useState<SignVideoRow | null>(null);
  const vids = [
    { t: "التعريف بالكلية", img: newImg, key: "deaf-support:sign-card:0" },
    { t: "خطوات التسجيل", img: eduImg, key: "deaf-support:sign-card:1" },
    { t: "كيف أقرأ الجدول؟", img: libraryImg, key: "deaf-support:sign-card:2" },
    { t: "إعلانات الامتحانات", img: techImg, key: "deaf-support:sign-card:3" },
  ];
  useEffect(() => {
    let cancelled = false;
    getPublicSiteData().then((data) => { if (!cancelled) setVideos(data.videos); })
      .catch((error) => console.error("تعذر تحميل فيديوهات لغة الإشارة", error));
    return () => { cancelled = true; };
  }, []);
  return (
    <>
      <section className="mx-auto max-w-7xl px-4 py-20">
        <SectionTitle eyebrow="لغة الإشارة المصرية" title="فيديوهات تعليمية وإعلانات مترجمة" subtitle="تُعرض الفيديوهات المعتمدة فقط، ويمكن إضافة فيديو مستقل لكل موضوع من لوحة الإدارة." />
        <Stagger className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {vids.map((v) => {
            const video = videos[v.key];
            return (
              <StaggerItem key={v.key}>
                <article className="group relative block aspect-[3/4] w-full overflow-hidden rounded-3xl text-right shadow-soft">
                  <img src={v.img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-card-overlay" />
                  {video?.video_path ? (
                    <button type="button" onClick={() => setActive(video)} aria-label={`تشغيل فيديو ${v.t} بلغة الإشارة`} className="absolute inset-0 z-10 grid place-items-center">
                      <span className="grid size-16 place-items-center rounded-full bg-gold/90 text-gold-foreground"><Play className="size-7 fill-current" /></span>
                    </button>
                  ) : (
                    <span className="absolute right-3 top-3 rounded-full bg-background/90 px-3 py-1 text-xs font-semibold text-primary">فيديو لغة الإشارة غير متوفر حاليًا</span>
                  )}
                  <h3 className="absolute bottom-0 z-20 p-5 text-lg font-bold text-primary-foreground">{v.t}</h3>
                </article>
              </StaggerItem>
            );
          })}
        </Stagger>
      </section>
      {active?.video_path && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 sm:p-6" onClick={() => setActive(null)}>
          <section role="dialog" aria-modal="true" aria-label={`فيديو ${active.label}`} className="w-full max-w-3xl rounded-2xl bg-background p-4 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-bold text-foreground">{active.label}</h2>
              <button type="button" onClick={() => setActive(null)} aria-label="إغلاق" className="rounded-lg px-3 py-2 hover:bg-muted">✕</button>
            </div>
            <video src={mediaUrl("sign-videos", active.video_path)} controls autoPlay playsInline preload="metadata" className="max-h-[70vh] w-full rounded-xl bg-black" />
            <a href={mediaUrl("sign-videos", active.video_path, { download: active.file_name || "sign-language.mp4" })} className="mt-3 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">تنزيل الفيديو</a>
          </section>
        </div>
      )}
    </>
  );
}

function Glossary() {
  const [flipped, setFlipped] = useState<string | null>(null);
  return (
    <section className="bg-secondary py-20">
      <div className="mx-auto max-w-7xl px-4">
        <SectionTitle eyebrow="قاموس" title="مكتبة المصطلحات الجامعية" subtitle="اضغط على البطاقة لترى معنى المصطلح. ستُضاف إشارة كل مصطلح بالفيديو." />
        <Stagger className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4" gap={0.06}>
          {signTerms.map((t) => {
            const on = flipped === t.term;
            return (
              <StaggerItem key={t.term}>
                <button onClick={() => setFlipped(on ? null : t.term)} className="relative h-40 w-full [perspective:1000px]" aria-pressed={on}>
                  <motion.div animate={{ rotateY: on ? 180 : 0 }} transition={{ duration: 0.6 }} className="relative h-full w-full [transform-style:preserve-3d]">
                    <div className="absolute inset-0 grid place-items-center rounded-2xl bg-card p-4 text-xl font-bold text-primary shadow-soft [backface-visibility:hidden]">{t.term}</div>
                    <div className="absolute inset-0 grid place-items-center rounded-2xl bg-gradient-sea p-4 text-center text-sm text-primary-foreground shadow-lift [backface-visibility:hidden] [transform:rotateY(180deg)]">{t.hint}</div>
                  </motion.div>
                </button>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}

type SR = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onend: () => void };

function Tools() {
  const [flash, setFlash] = useState(false);
  const [listening, setListening] = useState(false);
  const [text, setText] = useState("");
  const [supported, setSupported] = useState(true);
  const rec = useRef<SR | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) {
      setSupported(false);
      return;
    }
    const r = new C();
    r.lang = "ar-EG";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let out = "";
      for (let i = 0; i < e.results.length; i++) out += (e.results[i]?.[0]?.transcript ?? "") + " ";
      setText(out);
    };
    r.onend = () => setListening(false);
    rec.current = r;
  }, []);

  const triggerAlert = () => {
    setFlash(true);
    toast.warning("تنبيه مرئي: هذا مثال لتنبيه يظهر بدلاً من الصوت");
    setTimeout(() => setFlash(false), 2400);
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-20">
      <AnimatePresence>
        {flash && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: [0, 0.6, 0, 0.6, 0] }} exit={{ opacity: 0 }} transition={{ duration: 2.2 }} className="pointer-events-none fixed inset-0 z-[70] border-[14px] border-alert bg-alert/30" />
        )}
      </AnimatePresence>
      <SectionTitle eyebrow="أدوات" title="أدوات تساعدك كل يوم" />
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <Reveal from="right">
          <div className="h-full rounded-3xl border border-border bg-card p-8 shadow-soft">
            <BellRing className="size-12 text-alert" />
            <h3 className="mt-4 text-2xl font-bold text-primary">التنبيهات المرئية</h3>
            <p className="mt-2 text-muted-foreground">كل الإعلانات العاجلة تظهر بوميض لوني وشريط متحرك أعلى الصفحة بدلاً من الأصوات.</p>
            <Button variant="gold" size="lg" className="mt-6 rounded-full" onClick={triggerAlert}>جرّب التنبيه المرئي</Button>
          </div>
        </Reveal>
        <Reveal from="left">
          <div className="h-full rounded-3xl bg-gradient-sea p-8 text-primary-foreground shadow-lift">
            <Mic className="size-12 text-gold" />
            <h3 className="mt-4 text-2xl font-bold">تحويل الكلام إلى نص</h3>
            <p className="mt-2 text-primary-foreground/80">اطلب من المتحدث أن يتكلم قرب الجهاز، وسيظهر كلامه مكتوباً أمامك مباشرة.</p>
            {supported ? (
              <Button
                variant={listening ? "glass" : "gold"}
                size="lg"
                className="mt-6 rounded-full"
                onClick={() => {
                  if (!rec.current) return;
                  if (listening) rec.current.stop();
                  else {
                    setText("");
                    rec.current.start();
                    setListening(true);
                  }
                }}
              >
                {listening ? <><MicOff /> إيقاف</> : <><Mic /> ابدأ الاستماع</>}
              </Button>
            ) : (
              <p className="mt-6 rounded-xl bg-primary-foreground/10 p-3 text-sm">هذه الميزة تعمل على متصفح Chrome أو Edge.</p>
            )}
            <div className="mt-5 min-h-28 rounded-2xl bg-primary-foreground/10 p-4 text-lg leading-relaxed" aria-live="polite">
              {text || <span className="text-primary-foreground/50">سيظهر النص هنا...</span>}
              {listening && <span className="mr-1 inline-block h-5 w-1 animate-pulse bg-gold align-middle" />}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function WrittenContact() {
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [msg, setMsg] = useState("");
  const href = `mailto:${college.email}?subject=${encodeURIComponent(`[طالب أصم/ضعيف سمع] ${subject}`)}&body=${encodeURIComponent(`الاسم: ${name}\n\n${msg}`)}`;
  return (
    <section className="px-4 pb-24">
      <Reveal from="zoom" className="mx-auto max-w-3xl rounded-[2rem] border border-border bg-card p-8 shadow-lift md:p-12">
        <Mail className="size-12 text-terracotta" />
        <h2 className="mt-4 text-3xl font-bold text-primary">تواصل كتابياً مع إدارة الكلية</h2>
        <p className="mt-2 text-muted-foreground">اكتب رسالتك وسيتم فتح بريدك الإلكتروني لإرسالها مباشرة إلى {college.email}.</p>
        <form
          className="mt-8 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !msg.trim()) {
              toast.error("من فضلك اكتب اسمك ورسالتك");
              return;
            }
            window.location.href = href;
          }}
        >
          <Input placeholder="الاسم" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className="h-12 rounded-xl" />
          <Input placeholder="الموضوع" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} className="h-12 rounded-xl" />
          <Textarea placeholder="اكتب رسالتك هنا..." value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={2000} rows={6} className="rounded-xl" />
          <Button type="submit" variant="gold" size="xl" className="w-full"><Send /> إرسال الرسالة</Button>
        </form>
      </Reveal>
    </section>
  );
}
