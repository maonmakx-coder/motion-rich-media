import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { GraduationCap, Lock, LogIn } from "lucide-react";
import { departments, years } from "@/lib/site-data";
import { saveStudyScope, type StudentScope } from "@/hooks/use-student-scope";

type Props = { scope: StudentScope; onSaved: () => void | Promise<void> };

/**
 * Shown instead of the timetable / library when the person is not signed in, or when the
 * student has not saved a department and year yet (chosen once, then locked).
 * Returns null once the content may be shown (a ready student or the administrator).
 */
export function StudentScopeGate({ scope, onSaved }: Props) {
  if (scope.state === "loading") {
    return <p className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground" role="status">جارٍ التحقق من حسابك...</p>;
  }
  if (scope.state === "signed-out") {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-soft" data-student-gate="signed-out">
        <LogIn className="mx-auto size-10 text-gold" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-bold text-primary">سجّل الدخول لعرض مكتبتك وجدولك</h2>
        <p className="mt-2 text-sm text-muted-foreground">يظهر لكل طالب جدول ومكتبة قسمه وفرقته الدراسية فقط بعد تسجيل الدخول.</p>
        <Link to="/student" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground transition hover:opacity-90">
          <LogIn className="size-4" aria-hidden="true" /> تسجيل الدخول
        </Link>
      </div>
    );
  }
  if (scope.state === "needs-profile") return <ChooseScopeOnce scope={scope} onSaved={onSaved} />;
  return null;
}

function ChooseScopeOnce({ scope, onSaved }: { scope: Extract<StudentScope, { state: "needs-profile" }>; onSaved: Props["onSaved"] }) {
  const [department, setDepartment] = useState(scope.department);
  const [studyYear, setStudyYear] = useState(scope.studyYear);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!department || !studyYear) {
      setError("اختر القسم والفرقة الدراسية.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await saveStudyScope(scope.userId, department, studyYear);
      await onSaved();
    } catch (saveError) {
      console.error("Study scope save failed", saveError);
      setError("تعذر حفظ القسم والفرقة. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  const select = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm disabled:bg-muted disabled:text-muted-foreground";
  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-soft" data-student-gate="needs-profile">
      <GraduationCap className="size-9 text-gold" aria-hidden="true" />
      <h2 className="mt-2 text-xl font-bold text-primary">اختر قسمك وفرقتك الدراسية</h2>
      <p className="mt-1 text-sm text-muted-foreground">يُحفظ الاختيار في حسابك ليظهر لك جدولك ومكتبتك تلقائيًا.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-semibold text-foreground">
          القسم
          <select value={department} onChange={(event) => setDepartment(event.target.value)} disabled={busy || Boolean(scope.department)} className={select}>
            <option value="">اختر القسم</option>
            {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-semibold text-foreground">
          الفرقة الدراسية
          <select value={studyYear} onChange={(event) => setStudyYear(event.target.value)} disabled={busy || Boolean(scope.studyYear)} className={select}>
            <option value="">اختر الفرقة</option>
            {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-gold/15 px-3 py-2 text-xs font-semibold text-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        تأكد من اختيارك: لا يمكن تغيير القسم أو الفرقة بعد الحفظ إلا عن طريق إدارة الكلية.
      </p>
      {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
      <button disabled={busy} className="mt-4 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الحفظ..." : "حفظ القسم والفرقة"}</button>
    </form>
  );
}
