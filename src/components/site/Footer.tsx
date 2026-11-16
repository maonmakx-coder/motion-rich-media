import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Mail, MapPin, Phone, Printer } from "lucide-react";
import { college, departments } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "./Logo";
import { navItems } from "./Header";

type ContactInfo = {
  address: string;
  phone: string;
  fax: string;
  email: string;
  title: string;
};

export function Footer() {
  const [contact, setContact] = useState<ContactInfo>({
    address: college.address,
    phone: college.phone,
    fax: college.fax,
    email: college.email,
    title: "تواصل معنا",
  });

  useEffect(() => {
    let live = true;
    supabase
      .from("site_content")
      .select("key,value")
      .in("key", ["contact_address", "contact_phone", "contact_fax", "contact_email", "contact_title"])
      .then(({ data, error }) => {
        if (!live || error) return;
        const values = new Map((data ?? []).map((row) => [row.key, row.value]));
        setContact({
          address: values.get("contact_address") ?? college.address,
          phone: values.get("contact_phone") ?? college.phone,
          fax: values.get("contact_fax") ?? college.fax,
          email: values.get("contact_email") ?? college.email,
          title: values.get("contact_title") ?? "تواصل معنا",
        });
      });
    const channel = supabase
      .channel("footer-contact-information")
      .on("postgres_changes", { event: "*", schema: "public", table: "site_content" }, (payload) => {
        const key = String(payload.new && "key" in payload.new ? payload.new.key : "");
        if (key.startsWith("contact_")) {
          supabase
            .from("site_content")
            .select("key,value")
            .in("key", ["contact_address", "contact_phone", "contact_fax", "contact_email", "contact_title"])
            .then(({ data, error }) => {
              if (!live || error) return;
              const values = new Map((data ?? []).map((row) => [row.key, row.value]));
              setContact({
                address: values.get("contact_address") ?? college.address,
                phone: values.get("contact_phone") ?? college.phone,
                fax: values.get("contact_fax") ?? college.fax,
                email: values.get("contact_email") ?? college.email,
                title: values.get("contact_title") ?? "تواصل معنا",
              });
            });
        }
      })
      .subscribe();

    return () => {
      live = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  return (
    <footer className="relative overflow-hidden bg-ink text-ink-foreground">
      <div className="pattern-arabesque absolute inset-0 opacity-40" />
      <div className="absolute -top-32 left-1/4 size-96 rounded-full bg-gold/10 blur-3xl animate-float-slow" />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 md:grid-cols-4">
        <div className="md:col-span-1">
          <Logo light />
          <p className="mt-4 text-sm text-ink-foreground/70">
            بوابة إلكترونية شاملة لخدمة الطلاب وأعضاء هيئة التدريس، مع دعم خاص للطلاب الصم وضعاف السمع وطلاب الدمج.
          </p>
        </div>
        <div>
          <h3 className="mb-4 text-lg text-gold">روابط سريعة</h3>
          <ul className="space-y-2 text-sm">
            {navItems.map((n) => (
              <li key={n.to}>
                <Link to={n.to} className="text-ink-foreground/75 transition hover:pr-2 hover:text-gold">
                  {n.label}
                </Link>
              </li>
            ))}
            <li><Link to="/admin" className="text-ink-foreground/75 transition hover:pr-2 hover:text-gold">دخول الإدارة</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-4 text-lg text-gold">الأقسام العلمية</h3>
          <ul className="space-y-2 text-sm">
            {departments.map((d) => (
              <li key={d.slug}>
                <Link to="/departments/$slug" params={{ slug: d.slug }} className="text-ink-foreground/75 transition hover:pr-2 hover:text-gold">
                  {d.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 text-lg text-gold">{contact.title}</h3>
          <ul className="space-y-3 text-sm text-ink-foreground/80">
            <li className="flex gap-2"><MapPin className="size-4 shrink-0 text-gold" /> {contact.address}</li>
            <li className="flex gap-2"><Phone className="size-4 shrink-0 text-gold" /> <span dir="ltr">{contact.phone}</span></li>
            <li className="flex gap-2"><Printer className="size-4 shrink-0 text-gold" /> <span dir="ltr">{contact.fax}</span></li>
            <li className="flex gap-2"><Mail className="size-4 shrink-0 text-gold" /> <a href={`mailto:${contact.email}`} className="hover:text-gold">{contact.email}</a></li>
          </ul>
        </div>
      </div>
      <div className="relative border-t border-ink-foreground/10 py-5 text-center text-xs text-ink-foreground/60">
        © {new Date().getFullYear()} كلية التربية النوعية – جامعة الإسكندرية. جميع الحقوق محفوظة.
      </div>
    </footer>
  );
}
