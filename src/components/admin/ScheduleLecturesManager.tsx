import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { departments, years } from "@/lib/site-data";

type LectureRow = {
  id: string;
  dept_slug: string;
  year_index: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  subject_name: string;
  lecture_type: "theoretical" | "practical";
  instructor_name: string;
  room: string;
  location: string;
  created_at: string;
  updated_at: string;
};

type LectureDraft = Omit<LectureRow, "id" | "created_at" | "updated_at">;

const days = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const emptyDraft = (): LectureDraft => ({
  dept_slug: "educational-technology",
  year_index: 0,
  day_of_week: 0,
  start_time: "09:00",
  end_time: "10:00",
  subject_name: "",
  lecture_type: "theoretical",
  instructor_name: "",
  room: "",
  location: "",
});

function asTime(value: string) {
  return value.slice(0, 5);
}

export function ScheduleLecturesManager() {
  const [rows, setRows] = useState<LectureRow[]>([]);
  const [draft, setDraft] = useState<LectureDraft>(emptyDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    const { data, error } = await supabase
      .from("schedule_lectures")
      .select("id,dept_slug,year_index,day_of_week,start_time,end_time,subject_name,lecture_type,instructor_name,room,location,created_at,updated_at")
      .order("dept_slug")
      .order("year_index")
      .order("day_of_week")
      .order("start_time");
    if (error) throw error;
    setRows((data ?? []) as LectureRow[]);
  }, []);

  useEffect(() => {
    refresh().catch((error) => {
      console.error("Timetable admin load failed", error);
      setMessage("تعذر تحميل المحاضرات. تحقق من صلاحية الإدارة.");
    });
  }, [refresh]);

  function setField<K extends keyof LectureDraft>(key: K, value: LectureDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function edit(row: LectureRow) {
    setEditingId(row.id);
    setDraft({
      dept_slug: row.dept_slug,
      year_index: row.year_index,
      day_of_week: row.day_of_week,
      start_time: asTime(row.start_time),
      end_time: asTime(row.end_time),
      subject_name: row.subject_name,
      lecture_type: row.lecture_type,
      instructor_name: row.instructor_name,
      room: row.room,
      location: row.location,
    });
    setMessage("");
  }

  function clearForm() {
    setEditingId(null);
    setDraft(emptyDraft());
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.subject_name.trim()) {
      setMessage("اكتب اسم المادة أولًا.");
      return;
    }
    if (draft.end_time <= draft.start_time) {
      setMessage("وقت نهاية المحاضرة يجب أن يكون بعد وقت بدايتها.");
      return;
    }

    setBusy(true);
    setMessage("");
    const payload = {
      ...draft,
      subject_name: draft.subject_name.trim(),
      instructor_name: draft.instructor_name.trim(),
      room: draft.room.trim(),
      location: draft.location.trim(),
    };
    try {
      const result = editingId
        ? await supabase.from("schedule_lectures").update(payload).eq("id", editingId)
        : await supabase.from("schedule_lectures").insert(payload);
      if (result.error) throw result.error;
      await refresh();
      clearForm();
      setMessage(editingId ? "تم تعديل المحاضرة وحفظها." : "تمت إضافة المحاضرة إلى الجدول.");
    } catch (error) {
      console.error("Timetable save failed", error);
      setMessage("تعذر حفظ المحاضرة. تحقق من البيانات وصلاحية الإدارة.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: LectureRow) {
    if (!window.confirm(`هل تريد حذف محاضرة «${row.subject_name}»؟`)) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("schedule_lectures").delete().eq("id", row.id);
      if (error) throw error;
      await refresh();
      if (editingId === row.id) clearForm();
      setMessage("تم حذف المحاضرة.");
    } catch (error) {
      console.error("Timetable delete failed", error);
      setMessage("تعذر حذف المحاضرة. تحقق من صلاحية الإدارة.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-soft" dir="rtl">
      <div>
        <h2 className="text-xl font-bold text-foreground">إدارة الجدول الدراسي التفاعلي</h2>
        <p className="mt-1 text-sm text-muted-foreground">أضف المحاضرات أو عدّلها أو احذفها. تظهر التغييرات للطلاب من قاعدة البيانات مباشرة.</p>
      </div>
      <form onSubmit={save} className="grid gap-3 rounded-xl border border-border bg-background p-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-sm font-semibold text-foreground">
          القسم
          <select value={draft.dept_slug} onChange={(event) => setField("dept_slug", event.target.value)} className="h-11 w-full rounded-lg border border-input bg-card px-3">
            {departments.filter((dept) => dept.slug !== "educational-psychological-sciences").map((dept) => <option key={dept.slug} value={dept.slug}>{dept.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground">
          الفرقة الدراسية
          <select value={draft.year_index} onChange={(event) => setField("year_index", Number(event.target.value))} className="h-11 w-full rounded-lg border border-input bg-card px-3">
            {years.map((year, index) => <option key={year} value={index}>{year}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground">
          اليوم
          <select value={draft.day_of_week} onChange={(event) => setField("day_of_week", Number(event.target.value))} className="h-11 w-full rounded-lg border border-input bg-card px-3">
            {days.map((day, index) => <option key={day} value={index}>{day}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground">
          نوع المحاضرة
          <select value={draft.lecture_type} onChange={(event) => setField("lecture_type", event.target.value as LectureDraft["lecture_type"])} className="h-11 w-full rounded-lg border border-input bg-card px-3">
            <option value="theoretical">نظري</option>
            <option value="practical">عملي</option>
          </select>
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground">
          من الساعة
          <input type="time" value={draft.start_time} onChange={(event) => setField("start_time", event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-card px-3" />
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground">
          إلى الساعة
          <input type="time" value={draft.end_time} onChange={(event) => setField("end_time", event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-card px-3" />
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground md:col-span-2">
          اسم المادة
          <input value={draft.subject_name} onChange={(event) => setField("subject_name", event.target.value)} maxLength={200} required className="h-11 w-full rounded-lg border border-input bg-card px-3" />
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground">
          اسم الدكتور
          <input value={draft.instructor_name} onChange={(event) => setField("instructor_name", event.target.value)} maxLength={180} className="h-11 w-full rounded-lg border border-input bg-card px-3" />
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground">
          القاعة
          <input value={draft.room} onChange={(event) => setField("room", event.target.value)} maxLength={120} className="h-11 w-full rounded-lg border border-input bg-card px-3" />
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground md:col-span-2">
          المكان
          <input value={draft.location} onChange={(event) => setField("location", event.target.value)} maxLength={180} className="h-11 w-full rounded-lg border border-input bg-card px-3" />
        </label>
        <div className="flex flex-wrap gap-2 md:col-span-2 xl:col-span-4">
          <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
            <Plus className="size-4" />
            {busy ? "جارٍ الحفظ..." : editingId ? "حفظ تعديل المحاضرة" : "إضافة محاضرة"}
          </button>
          {editingId && <button type="button" onClick={clearForm} className="inline-flex items-center gap-2 rounded-xl border border-border px-5 py-3 font-semibold text-foreground"><X className="size-4" />إلغاء التعديل</button>}
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="font-bold text-foreground">المحاضرات المسجلة ({rows.length})</h3>
        {rows.length === 0 ? (
          <p className="rounded-xl bg-muted p-5 text-sm text-muted-foreground">لم تُضف محاضرات إلى قاعدة البيانات بعد.</p>
        ) : rows.map((row) => (
          <article key={row.id} className="grid gap-3 rounded-xl border border-border p-4 md:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-bold text-foreground">{row.subject_name}</h4>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${row.lecture_type === "practical" ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`}>{row.lecture_type === "practical" ? "عملي" : "نظري"}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {departments.find((dept) => dept.slug === row.dept_slug)?.name ?? row.dept_slug}
                {" · "}{years[row.year_index] ?? row.year_index}
                {" · "}{days[row.day_of_week]}
                {" · "}{asTime(row.start_time)}–{asTime(row.end_time)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{row.instructor_name} · {row.room} · {row.location}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => edit(row)} aria-label="تعديل المحاضرة" className="grid size-10 place-items-center rounded-lg border border-border text-foreground hover:bg-muted disabled:opacity-50"><Pencil className="size-4" /></button>
              <button type="button" disabled={busy} onClick={() => remove(row)} aria-label="حذف المحاضرة" className="grid size-10 place-items-center rounded-lg border border-destructive/40 text-destructive hover:bg-destructive/10 disabled:opacity-50"><Trash2 className="size-4" /></button>
            </div>
          </article>
        ))}
      </div>
      {message && <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}
    </section>
  );
}
