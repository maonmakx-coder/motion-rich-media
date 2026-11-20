import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  CircleDashed,
  Database,
  Download,
  FileVideo,
  LayoutDashboard,
  Link2,
  Pencil,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import { deleteSignVideo, relinkSignVideo } from "@/lib/admin.functions";
import { ICON_TUTORIAL_TARGETS, iconTutorialKey } from "@/lib/icon-tutorials";
import {
  coverage,
  formatDateTime,
  iconStatuses,
  orphanRecords,
  recordsToCsv,
  saveErrorMessage,
  searchLibrary,
  type LibrarySort,
  type TutorialRecord,
} from "@/lib/content-library";
import { loadTutorialRecords } from "@/lib/content-library-client";
import { mediaUrl } from "@/lib/media";
import { TutorialVideoForm } from "./TutorialVideoForm";

type TabId = "dashboard" | "add" | "library" | "links" | "database";
type LinkFilter = "all" | "linked" | "missing";

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "dashboard", label: "لوحة التحكم", icon: LayoutDashboard },
  { id: "add", label: "إضافة فيديو", icon: Upload },
  { id: "library", label: "مكتبة الفيديوهات", icon: FileVideo },
  { id: "links", label: "الربط بالأيقونات", icon: Link2 },
  { id: "database", label: "قاعدة البيانات", icon: Database },
];

const GROUPS = [...new Set(ICON_TUTORIAL_TARGETS.map((target) => target.group))];

function Thumbnail({ record, className }: { record: TutorialRecord; className: string }) {
  return record.thumbnailPath ? (
    <img src={mediaUrl("site-media", record.thumbnailPath)} alt="" loading="lazy" className={`${className} object-cover`} />
  ) : (
    <span className={`${className} grid place-items-center bg-primary/10 text-primary`}>
      <Video className="size-7" aria-hidden="true" />
    </span>
  );
}

/** Moves a video to another icon that has no video yet (files are not touched). */
function MoveControl({ record, freeTargets, busy, onMove, onClose }: {
  record: TutorialRecord;
  freeTargets: { id: string; label: string; group: string }[];
  busy: boolean;
  onMove: (record: TutorialRecord, targetId: string) => void;
  onClose: () => void;
}) {
  const [targetId, setTargetId] = useState("");
  if (freeTargets.length === 0) {
    return <p className="w-full rounded-lg bg-muted p-2 text-xs text-muted-foreground">كل أيقونات الموقع لها فيديو. احذف فيديو أيقونة أولًا لنقل هذا الفيديو إليها.</p>;
  }
  return (
    <div className="flex w-full flex-wrap items-center gap-2 rounded-lg bg-muted p-2">
      <select value={targetId} onChange={(event) => setTargetId(event.target.value)} aria-label={`الأيقونة الجديدة لفيديو ${record.title}`} className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm text-foreground">
        <option value="">اختر أيقونة بدون فيديو...</option>
        {GROUPS.map((group) => {
          const items = freeTargets.filter((target) => target.group === group);
          return items.length ? (
            <optgroup key={group} label={group}>
              {items.map((target) => <option key={target.id} value={target.id}>{target.label}</option>)}
            </optgroup>
          ) : null;
        })}
      </select>
      <button type="button" disabled={!targetId || busy} onClick={() => onMove(record, targetId)} className="h-9 rounded-lg bg-primary px-3 text-sm font-bold text-primary-foreground disabled:opacity-50">نقل الفيديو</button>
      <button type="button" onClick={onClose} aria-label="إغلاق النقل" className="grid size-9 place-items-center rounded-lg border border-border text-foreground hover:bg-background"><X className="size-4" /></button>
    </div>
  );
}

export function ContentManagementSection({ onChanged }: { onChanged?: () => Promise<void> | void }) {
  const [tab, setTab] = useState<TabId>("dashboard");
  const [records, setRecords] = useState<TutorialRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [formTarget, setFormTarget] = useState({ id: ICON_TUTORIAL_TARGETS[0]?.id ?? "", version: 0 });
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [movingKey, setMovingKey] = useState<string | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [sort, setSort] = useState<LibrarySort>("updated");
  const [linkFilter, setLinkFilter] = useState<LinkFilter>("all");
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({ dashboard: null, add: null, library: null, links: null, database: null });

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRecords(await loadTutorialRecords());
      setLoadError("");
      setLoadedAt(new Date().toISOString());
    } catch (error) {
      console.error("Icon tutorial records could not be loaded", error);
      setLoadError("تعذر تحميل بيانات الفيديوهات من قاعدة البيانات. تحقق من الاتصال ثم اضغط «تحديث البيانات».");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const stats = useMemo(() => coverage(records), [records]);
  const statuses = useMemo(() => iconStatuses(records), [records]);
  const orphans = useMemo(() => orphanRecords(records), [records]);
  const freeTargets = useMemo(() => statuses.filter((status) => !status.record).map((status) => status.target), [statuses]);
  const library = useMemo(() => searchLibrary([...records], query, groupFilter || null, sort), [records, query, groupFilter, sort]);
  const latest = useMemo(() => searchLibrary([...records], "", null, "updated").slice(0, 4), [records]);

  async function afterChange(text: string) {
    await refresh();
    setNotice({ tone: "success", text });
    try {
      await onChanged?.();
    } catch (error) {
      console.error("Admin video list refresh failed", error);
    }
  }

  function openTab(next: TabId) {
    // Opening "add video" without choosing an icon starts on the first icon that has no video yet.
    if (next === "add" && formTarget.version === 0 && freeTargets[0]) setFormTarget({ id: freeTargets[0].id, version: 1 });
    setTab(next);
    setNotice(null);
  }

  function openForm(targetId: string) {
    setFormTarget((current) => ({ id: targetId, version: current.version + 1 }));
    setTab("add");
    setNotice(null);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = TABS.findIndex((item) => item.id === tab);
    // Right-to-left: the left arrow moves to the next tab.
    const nextIndex =
      event.key === "ArrowLeft" ? (index + 1) % TABS.length
        : event.key === "ArrowRight" ? (index - 1 + TABS.length) % TABS.length
          : event.key === "Home" ? 0
            : event.key === "End" ? TABS.length - 1
              : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = TABS[nextIndex]!.id;
    openTab(next);
    tabRefs.current[next]?.focus();
  }

  async function removeRecord(record: TutorialRecord) {
    const name = record.target?.label ?? record.title;
    if (!window.confirm(`حذف فيديو شرح «${name}»؟ سيُحذف ملف الفيديو وصورة الغلاف نهائيًا، وتبقى الأيقونة بدون فيديو حتى ترفع غيره.`)) return;
    setBusyKey(record.key);
    setNotice(null);
    try {
      await deleteSignVideo({ data: { key: record.key } });
      if (playingKey === record.key) setPlayingKey(null);
      await afterChange(`تم حذف فيديو «${name}» من المكتبة.`);
    } catch (error) {
      console.error("Icon tutorial delete failed", error);
      setNotice({ tone: "error", text: saveErrorMessage(error, "تعذر حذف الفيديو. حاول مرة أخرى.") });
    } finally {
      setBusyKey(null);
    }
  }

  async function moveRecord(record: TutorialRecord, targetId: string) {
    const target = ICON_TUTORIAL_TARGETS.find((item) => item.id === targetId);
    if (!target) return;
    setBusyKey(record.key);
    setNotice(null);
    try {
      await relinkSignVideo({ data: { fromKey: record.key, toKey: iconTutorialKey(targetId) } });
      setMovingKey(null);
      await afterChange(`تم نقل فيديو «${record.title}» إلى أيقونة «${target.label}».`);
    } catch (error) {
      console.error("Icon tutorial relink failed", error);
      setNotice({ tone: "error", text: saveErrorMessage(error, "تعذر نقل الفيديو. حاول مرة أخرى.") });
    } finally {
      setBusyKey(null);
    }
  }

  function exportCsv() {
    const blob = new Blob([recordsToCsv(records)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `icon-tutorial-videos-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  const linkCounts = { all: statuses.length, linked: stats.linked, missing: stats.missing };
  const visibleStatuses = statuses.filter((status) => linkFilter === "all" || (linkFilter === "linked" ? status.record : !status.record));

  return (
    <section aria-labelledby="content-management-title" className="space-y-5 rounded-2xl border-2 border-primary/25 bg-card p-5 shadow-soft sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Video className="size-4" /> فيديوهات الشرح المترجمة بلغة الإشارة</p>
          <h2 id="content-management-title" className="mt-1 text-2xl font-bold text-foreground">قسم إدارة المحتوى</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">أضف واحفظ ونظّم فيديوهات لغة الإشارة التي تشرح طريقة استخدام كل أيقونة في الموقع. لكل أيقونة فيديو تعليمي خاص بها يظهر للطالب عند الضغط على زر المساعدة بجوارها.</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-2 text-xs font-bold text-primary"><ShieldCheck className="size-4" /> للمسؤول فقط</span>
      </header>

      <div role="tablist" aria-label="أقسام إدارة المحتوى" onKeyDown={onTabKeyDown} className="flex gap-1 overflow-x-auto rounded-xl bg-muted p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            ref={(element) => {
              tabRefs.current[id] = element;
            }}
            type="button"
            role="tab"
            id={`content-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`content-panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => openTab(id)}
            className={tab === id ? "inline-flex shrink-0 items-center gap-2 rounded-lg bg-card px-4 py-2.5 text-sm font-bold text-primary shadow-sm" : "inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-card/60 hover:text-foreground"}
          >
            <Icon className="size-4" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive" : "rounded-xl bg-success/10 p-3 text-sm font-semibold text-success"}>
          {notice.text}
        </p>
      )}
      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <span>{loadError}</span>
          <button type="button" onClick={() => void refresh()} className="rounded-lg border border-destructive/40 px-3 py-1.5 font-semibold">إعادة المحاولة</button>
        </div>
      )}

      <div role="tabpanel" id={`content-panel-${tab}`} aria-labelledby={`content-tab-${tab}`} tabIndex={0} className="focus-visible:outline-none">
        {tab === "dashboard" && (
          <div className="space-y-5">
            <h3 className="text-lg font-bold text-foreground">لوحة تحكم إدارة المحتوى</h3>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">أيقونات الموقع</p><p className="mt-1 text-2xl font-bold text-foreground">{stats.total}</p></div>
              <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">لها فيديو شرح</p><p className="mt-1 text-2xl font-bold text-success">{stats.linked}</p></div>
              <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">تنتظر فيديو</p><p className="mt-1 text-2xl font-bold text-foreground">{stats.missing}</p></div>
              <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">نسبة الاكتمال</p><p className="mt-1 text-2xl font-bold text-primary">{stats.percent}%</p></div>
            </div>
            <div role="progressbar" aria-label="نسبة الأيقونات التي لها فيديو" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stats.percent} className="h-3 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-success transition-all" style={{ width: `${stats.percent}%` }} />
            </div>

            {orphans.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold/5 p-3 text-sm text-foreground">
                <span className="flex items-center gap-2"><AlertTriangle className="size-4 text-gold" /> {orphans.length} فيديو مرتبط بأيقونة لم تعد موجودة في الموقع. انقله إلى أيقونة أخرى أو احذفه.</span>
                <button type="button" onClick={() => openTab("library")} className="rounded-lg border border-border px-3 py-1.5 font-semibold hover:bg-muted">عرض في المكتبة</button>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
                <h4 className="font-bold text-foreground">التغطية حسب أقسام الموقع</h4>
                <ul className="space-y-3">
                  {stats.groups.map((group) => (
                    <li key={group.group} className="space-y-1">
                      <div className="flex items-center justify-between text-sm"><span className="font-semibold text-foreground">{group.group}</span><span className="text-muted-foreground">{group.linked} من {group.total}</span></div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${group.total ? (group.linked / group.total) * 100 : 0}%` }} /></div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-foreground">أيقونات تنتظر فيديو</h4>
                  {stats.missing > 0 && <button type="button" onClick={() => { setLinkFilter("missing"); openTab("links"); }} className="text-xs font-semibold text-primary hover:underline">عرض الكل ({stats.missing})</button>}
                </div>
                {freeTargets.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm font-semibold text-success"><CheckCircle2 className="size-4" /> كل أيقونات الموقع لها فيديو شرح.</p>
                ) : (
                  <ul className="space-y-2">
                    {freeTargets.slice(0, 5).map((target) => (
                      <li key={target.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 p-2 text-sm">
                        <span className="min-w-0"><span className="block truncate font-semibold text-foreground">{target.label}</span><span className="block truncate text-xs text-muted-foreground">{target.area}</span></span>
                        <button type="button" onClick={() => openForm(target.id)} aria-label={`رفع فيديو لأيقونة ${target.label}`} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-primary-foreground"><Upload className="size-3.5" /> رفع فيديو</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-foreground">آخر الفيديوهات المحفوظة</h4>
                <button type="button" onClick={() => openTab("add")} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-bold text-primary-foreground"><Upload className="size-4" /> إضافة فيديو</button>
              </div>
              {loading && records.length === 0 ? (
                <p className="text-sm text-muted-foreground">جارٍ تحميل الفيديوهات...</p>
              ) : latest.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">لم يُرفع أي فيديو بعد. ابدأ من «إضافة فيديو».</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {latest.map((record) => (
                    <li key={record.key} className="overflow-hidden rounded-xl border border-border bg-background">
                      <Thumbnail record={record} className="aspect-video w-full" />
                      <div className="p-3">
                        <p className="truncate text-sm font-bold text-foreground">{record.title}</p>
                        <p className="truncate text-xs text-muted-foreground">{record.target?.label ?? "أيقونة غير موجودة"}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(record.updatedAt)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {tab === "add" && (
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-bold text-foreground">إضافة فيديو بلغة الإشارة</h3>
              <p className="mt-1 text-sm text-muted-foreground">حدد الأيقونة، ثم ارفع فيديو الشرح. إذا كانت الأيقونة لها فيديو بالفعل فسيتم تعديله بدل إضافة نسخة ثانية.</p>
            </div>
            <TutorialVideoForm
              key={`${formTarget.id}:${formTarget.version}`}
              initialTargetId={formTarget.id}
              records={records}
              onSaved={async () => {
                await refresh();
                try {
                  await onChanged?.();
                } catch (error) {
                  console.error("Admin video list refresh failed", error);
                }
              }}
            />
          </div>
        )}

        {tab === "library" && (
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-bold text-foreground">مكتبة الفيديوهات</h3>
              <p className="mt-1 text-sm text-muted-foreground">كل فيديوهات الشرح المحفوظة ({records.length})، مع البحث والتصنيف حسب قسم الموقع.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_190px_170px]">
              <label className="relative">
                <span className="sr-only">البحث في المكتبة</span>
                <Search className="absolute right-3 top-3 size-4 text-muted-foreground" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث بعنوان الفيديو أو اسم الأيقونة..." className="h-10 w-full rounded-lg border border-input bg-background pr-9 pl-3 text-sm text-foreground" />
              </label>
              <select value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)} aria-label="تصفية حسب القسم" className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground">
                <option value="">كل الأقسام</option>
                {GROUPS.map((group) => <option key={group} value={group}>{group}</option>)}
              </select>
              <select value={sort} onChange={(event) => setSort(event.target.value as LibrarySort)} aria-label="ترتيب الفيديوهات" className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground">
                <option value="updated">آخر تعديل</option>
                <option value="created">الأحدث إضافة</option>
                <option value="name">حسب الاسم</option>
              </select>
            </div>

            {loading && records.length === 0 ? (
              <p className="text-sm text-muted-foreground">جارٍ تحميل الفيديوهات...</p>
            ) : library.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{records.length === 0 ? "المكتبة فارغة. ارفع أول فيديو من «إضافة فيديو»." : "لا توجد فيديوهات مطابقة للبحث."}</p>
            ) : (
              <ul className="grid gap-4 md:grid-cols-2" aria-label="الفيديوهات المحفوظة">
                {library.map((record) => (
                  <li key={record.key} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-background">
                    {playingKey === record.key ? (
                      <video src={mediaUrl("sign-videos", record.videoPath)} controls autoPlay playsInline className="aspect-video w-full bg-black object-contain" poster={record.thumbnailPath ? mediaUrl("site-media", record.thumbnailPath) : undefined} />
                    ) : (
                      <button type="button" onClick={() => setPlayingKey(record.key)} aria-label={`تشغيل: ${record.title}`} className="group relative block">
                        <Thumbnail record={record} className="aspect-video w-full" />
                        <span className="absolute inset-0 grid place-items-center bg-black/20 opacity-90 transition group-hover:bg-black/30"><PlayCircle className="size-12 text-white drop-shadow" /></span>
                      </button>
                    )}
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <h4 className="font-bold text-foreground">{record.title}</h4>
                      {record.target ? (
                        <p className="text-xs text-muted-foreground"><span className="font-semibold text-primary">{record.target.label}</span> · {record.target.area}</p>
                      ) : (
                        <p className="flex items-center gap-1 text-xs font-semibold text-gold"><AlertTriangle className="size-3.5" /> أيقونة لم تعد موجودة في الموقع</p>
                      )}
                      {record.description && <p className="line-clamp-2 text-sm text-muted-foreground">{record.description}</p>}
                      <p className="text-xs text-muted-foreground"><bdi>{record.fileName}</bdi> · آخر تعديل {formatDateTime(record.updatedAt)}</p>
                      <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                        {record.target && (
                          <button type="button" disabled={busyKey !== null} onClick={() => openForm(record.targetId)} aria-label={`تعديل فيديو ${record.title}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"><Pencil className="size-3.5" /> تعديل</button>
                        )}
                        <button type="button" disabled={busyKey !== null} onClick={() => setMovingKey(movingKey === record.key ? null : record.key)} aria-label={`نقل فيديو ${record.title} إلى أيقونة أخرى`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"><ArrowLeftRight className="size-3.5" /> نقل</button>
                        <button type="button" disabled={busyKey !== null} onClick={() => void removeRecord(record)} aria-label={`حذف فيديو ${record.title}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="size-3.5" /> {busyKey === record.key ? "جارٍ..." : "حذف"}</button>
                        {movingKey === record.key && <MoveControl record={record} freeTargets={freeTargets} busy={busyKey !== null} onMove={(item, id) => void moveRecord(item, id)} onClose={() => setMovingKey(null)} />}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === "links" && (
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-bold text-foreground">الربط بالأيقونات</h3>
              <p className="mt-1 text-sm text-muted-foreground">كل أيقونة في الموقع وحالة الفيديو المرتبط بها. ارفع فيديو للأيقونات الناقصة، أو انقل فيديو إلى أيقونة أخرى إذا رُبط بالخطأ.</p>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="تصفية الأيقونات">
              {([["all", "كل الأيقونات"], ["linked", "لها فيديو"], ["missing", "تحتاج فيديو"]] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={linkFilter === id} onClick={() => setLinkFilter(id)} className={linkFilter === id ? "rounded-lg bg-primary px-3 py-2 text-sm font-bold text-primary-foreground" : "rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-muted"}>
                  {label} ({linkCounts[id]})
                </button>
              ))}
            </div>
            {GROUPS.map((group) => {
              const rows = visibleStatuses.filter((status) => status.target.group === group);
              if (rows.length === 0) return null;
              return (
                <section key={group} aria-label={group} className="space-y-2">
                  <h4 className="text-sm font-bold text-muted-foreground">{group}</h4>
                  <ul className="space-y-2">
                    {rows.map(({ target, record }) => (
                      <li key={target.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background p-3">
                        {record ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="لها فيديو" /> : <CircleDashed className="size-5 shrink-0 text-muted-foreground" aria-label="بدون فيديو" />}
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-foreground">{target.label}</p>
                          <p className="text-xs text-muted-foreground">{target.area}</p>
                          {record && <p className="mt-0.5 text-xs text-success">الفيديو: {record.title}</p>}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {record ? (
                            <>
                              <button type="button" disabled={busyKey !== null} onClick={() => openForm(target.id)} aria-label={`تغيير فيديو ${target.label}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"><Pencil className="size-3.5" /> تغيير الفيديو</button>
                              <button type="button" disabled={busyKey !== null} onClick={() => setMovingKey(movingKey === record.key ? null : record.key)} aria-label={`نقل فيديو ${target.label} إلى أيقونة أخرى`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"><ArrowLeftRight className="size-3.5" /> نقل</button>
                              <button type="button" disabled={busyKey !== null} onClick={() => void removeRecord(record)} aria-label={`حذف فيديو ${target.label}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="size-3.5" /> حذف</button>
                            </>
                          ) : (
                            <button type="button" onClick={() => openForm(target.id)} aria-label={`رفع فيديو لأيقونة ${target.label}`} className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-primary-foreground"><Upload className="size-3.5" /> رفع فيديو</button>
                          )}
                        </div>
                        {record && movingKey === record.key && <MoveControl record={record} freeTargets={freeTargets} busy={busyKey !== null} onMove={(item, id) => void moveRecord(item, id)} onClose={() => setMovingKey(null)} />}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}

        {tab === "database" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-foreground">قاعدة البيانات</h3>
                <p className="mt-1 text-sm text-muted-foreground">بيانات الفيديوهات المحفوظة فعليًا في قاعدة بيانات الموقع{loadedAt ? ` · آخر تحديث للعرض ${formatDateTime(loadedAt)}` : ""}.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50"><RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /> تحديث البيانات</button>
                <button type="button" onClick={exportCsv} disabled={records.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"><Download className="size-4" /> تصدير Excel / CSV</button>
              </div>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-muted p-3"><dt className="text-xs text-muted-foreground">جدول البيانات</dt><dd className="mt-1 font-mono font-semibold text-foreground" dir="ltr">sign_videos</dd></div>
              <div className="rounded-xl bg-muted p-3"><dt className="text-xs text-muted-foreground">ملفات الفيديو (تخزين خاص)</dt><dd className="mt-1 font-mono font-semibold text-foreground" dir="ltr">sign-videos/icon-tutorials</dd></div>
              <div className="rounded-xl bg-muted p-3"><dt className="text-xs text-muted-foreground">صور الغلاف</dt><dd className="mt-1 font-mono font-semibold text-foreground" dir="ltr">site-media</dd></div>
              <div className="rounded-xl bg-muted p-3"><dt className="text-xs text-muted-foreground">السجلات المحفوظة</dt><dd className="mt-1 font-semibold text-foreground">{records.length} فيديو</dd></div>
            </dl>
            <p className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs leading-5 text-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" /> الإضافة والتعديل والحذف مسموحة لحساب مسؤول إدارة المحتوى فقط، ويتحقق الخادم وقواعد أمان قاعدة البيانات من ذلك في كل عملية. الطلاب والزوار يمكنهم المشاهدة فقط.</p>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[820px] text-right text-sm">
                <caption className="sr-only">بيانات فيديوهات شرح الأيقونات</caption>
                <thead className="bg-muted text-foreground">
                  <tr><th className="p-3">الأيقونة</th><th className="p-3">عنوان الفيديو</th><th className="p-3">اسم الملف</th><th className="p-3">المعرّف</th><th className="p-3">تاريخ الإضافة</th><th className="p-3">آخر تحديث</th></tr>
                </thead>
                <tbody>
                  {records.length === 0 ? (
                    <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">{loading ? "جارٍ التحميل..." : "لا توجد سجلات بعد."}</td></tr>
                  ) : (
                    records.map((record) => (
                      <tr key={record.key} className="border-t border-border text-foreground">
                        <td className="p-3 font-semibold">{record.target?.label ?? <span className="text-gold">غير موجودة في الموقع</span>}</td>
                        <td className="max-w-[220px] p-3">{record.title}</td>
                        <td className="max-w-[180px] truncate p-3"><bdi>{record.fileName}</bdi></td>
                        <td className="p-3 font-mono text-xs" dir="ltr">{record.key}</td>
                        <td className="whitespace-nowrap p-3">{formatDateTime(record.createdAt)}</td>
                        <td className="whitespace-nowrap p-3">{formatDateTime(record.updatedAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
