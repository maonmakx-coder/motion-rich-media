import { useMemo } from "react";

export type AuthAccount = { id: string; email: string; full_name: string; created_at: string; last_sign_in_at: string | null };

type Props = {
  accounts: AuthAccount[];
  /** Names saved in the students' profiles, used when an account has no name of its own. */
  profileNames?: Record<string, string>;
  loading?: boolean;
};

function formatDate(iso: string | null) {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString("ar-EG", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/**
 * «حسابات المستخدمين المسجلة في Auth»: every account in one table, one row per account (newest
 * first), with name, email, registration date and last sign-in. Read-only: nothing here changes
 * an account or the sign-in system.
 */
export function AuthAccountsTable({ accounts, profileNames = {}, loading = false }: Props) {
  const rows = useMemo(() => {
    const unique = new Map<string, AuthAccount>();
    for (const account of accounts) if (!unique.has(account.id)) unique.set(account.id, account);
    return [...unique.values()].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [accounts]);

  return (
    <div className="mt-3 overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[640px] text-right text-sm" aria-label="حسابات المستخدمين المسجلة">
        <thead className="bg-muted text-foreground">
          <tr>
            <th scope="col" className="w-10 p-3 text-center">#</th>
            <th scope="col" className="p-3">الاسم</th>
            <th scope="col" className="p-3">البريد الإلكتروني</th>
            <th scope="col" className="p-3">تاريخ التسجيل</th>
            <th scope="col" className="p-3">آخر تسجيل دخول</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="p-6 text-center text-muted-foreground">{loading ? "جارٍ تحميل الحسابات..." : "لا توجد حسابات مسجلة."}</td>
            </tr>
          ) : (
            rows.map((account, index) => (
              <tr key={account.id} className="border-t border-border text-foreground odd:bg-background even:bg-muted/30">
                <td className="whitespace-nowrap p-3 text-center text-muted-foreground tabular-nums">{index + 1}</td>
                <td className="whitespace-nowrap p-3 font-semibold">{account.full_name || profileNames[account.id] || "—"}</td>
                <td className="whitespace-nowrap p-3" dir="ltr">{account.email || "—"}</td>
                <td className="whitespace-nowrap p-3">{formatDate(account.created_at) ?? "—"}</td>
                <td className="whitespace-nowrap p-3">{formatDate(account.last_sign_in_at) ?? "لم يسجل الدخول بعد"}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
