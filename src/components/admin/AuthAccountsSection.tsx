import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Users } from "lucide-react";
import { listAuthAccounts } from "@/lib/auth-accounts.functions";
import type { AuthAccount } from "@/lib/auth-accounts";
import { AuthAccountsTable } from "@/components/admin/AuthAccountsTable";

/**
 * Admin only: «حسابات المستخدمين المسجلة في Auth» as its own section — its own loading (a secure
 * admin-only server function reading Supabase Auth), its own table, independent of the site's
 * content, news and files and of the other admin sections.
 */
export function AuthAccountsSection() {
  const [accounts, setAccounts] = useState<AuthAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setAccounts(await listAuthAccounts());
    } catch (loadError) {
      console.error("Auth accounts could not be loaded", loadError);
      setError("تعذر تحميل حسابات المستخدمين. تحقق من الاتصال وصلاحية المسؤول ثم اضغط «تحديث».");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-labelledby="auth-accounts-title" className="space-y-4 rounded-2xl border-2 border-primary/25 bg-card p-5 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Users className="size-4" /> للمسؤول فقط</p>
          <h2 id="auth-accounts-title" className="mt-1 flex items-center gap-2 text-2xl font-bold text-foreground">
            حسابات المستخدمين المسجلة في Auth
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-sm text-primary" data-testid="auth-accounts-count">{accounts.length}</span>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">تُجلب الحسابات من نظام تسجيل الدخول عبر واجهة الإدارة الآمنة على الخادم، ولا يتم عرض كلمات المرور أو تجزئاتها أو أي مفاتيح سرية.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50">
          <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /> تحديث
        </button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm font-semibold text-destructive">{error}</p>}
      <AuthAccountsTable accounts={accounts} loading={loading} />
    </section>
  );
}
