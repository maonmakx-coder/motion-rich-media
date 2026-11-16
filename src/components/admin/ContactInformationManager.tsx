import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { college } from "@/lib/site-data";

type ContactDraft = {
  address: string;
  phone: string;
  fax: string;
  email: string;
  title: string;
};

const contactKeys = {
  address: "contact_address",
  phone: "contact_phone",
  fax: "contact_fax",
  email: "contact_email",
  title: "contact_title",
} as const;

export function ContactInformationManager() {
  const [draft, setDraft] = useState<ContactDraft>({
    address: college.address,
    phone: college.phone,
    fax: college.fax,
    email: college.email,
    title: "تواصل معنا",
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let live = true;
    supabase
      .from("site_content")
      .select("key,value")
      .in("key", Object.values(contactKeys))
      .then(({ data, error }) => {
        if (!live || error) return;
        const values = new Map((data ?? []).map((row) => [row.key, row.value]));
        setDraft({
          address: values.get(contactKeys.address) ?? college.address,
          phone: values.get(contactKeys.phone) ?? college.phone,
          fax: values.get(contactKeys.fax) ?? college.fax,
          email: values.get(contactKeys.email) ?? college.email,
          title: values.get(contactKeys.title) ?? "تواصل معنا",
        });
      });
    return () => {
      live = false;
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const rows = [
      { key: contactKeys.address, kind: "text", value: draft.address.trim() },
      { key: contactKeys.phone, kind: "text", value: draft.phone.trim() },
      { key: contactKeys.fax, kind: "text", value: draft.fax.trim() },
      { key: contactKeys.email, kind: "text", value: draft.email.trim() },
      { key: contactKeys.title, kind: "text", value: draft.title.trim() },
    ];
    try {
      const { error } = await supabase.from("site_content").upsert(rows, { onConflict: "key" });
      if (error) throw error;
      setMessage("تم حفظ بيانات التواصل. ستظهر البيانات الجديدة في تذييل الموقع بعد تحديث الصفحة.");
    } catch (error) {
      console.error("Contact information save failed", error);
      setMessage("تعذر حفظ بيانات التواصل. تحقق من اتصال قاعدة البيانات وصلاحية الإدارة.");
    } finally {
      setBusy(false);
    }
  }

  function update<K extends keyof ContactDraft>(key: K, value: ContactDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft" dir="rtl">
      <div>
        <h2 className="text-xl font-bold text-foreground">إدارة بيانات التواصل</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          غيّر بيانات الاتصال مرة واحدة وستظهر للزوار في قسم التواصل أسفل الموقع.
        </p>
      </div>
      <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">
          عنوان قسم التواصل
          <input value={draft.title} onChange={(event) => update("title", event.target.value)} maxLength={120} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">
          عنوان الكلية
          <textarea value={draft.address} onChange={(event) => update("address", event.target.value)} maxLength={300} required rows={2} className="w-full rounded-lg border border-input bg-background p-3" />
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          رقم الهاتف
          <input value={draft.phone} onChange={(event) => update("phone", event.target.value)} maxLength={50} required className="h-11 w-full rounded-lg border border-input bg-background px-3" dir="ltr" />
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          رقم الفاكس
          <input value={draft.fax} onChange={(event) => update("fax", event.target.value)} maxLength={50} className="h-11 w-full rounded-lg border border-input bg-background px-3" dir="ltr" />
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">
          البريد الإلكتروني
          <input type="email" value={draft.email} onChange={(event) => update("email", event.target.value)} maxLength={180} required className="h-11 w-full rounded-lg border border-input bg-background px-3" dir="ltr" />
        </label>
        <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50 md:col-span-2">
          {busy ? "جارٍ الحفظ..." : "حفظ بيانات التواصل"}
        </button>
      </form>
      {message && <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}
    </section>
  );
}
