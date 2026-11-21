import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mail, MapPin, Phone, Printer } from "lucide-react";
import { emailLink, mapsLink, phoneLink } from "@/lib/contact-links";
import { college, departments } from "@/lib/site-data";
import { Logo } from "./Logo";
import { navItems } from "./Header";
import { getPublicSiteData } from "@/lib/site.functions";
import { supabase } from "@/integrations/supabase/client";

const linkClass = "rounded-sm transition hover:text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export function Footer() {
  const [contact, setContact] = useState({
    title: "تواصل هنا",
    address: college.address,
    phone: college.phone,
    fax: college.fax,
    email: college.email,
  });

  useEffect(() => {
    let live = true;
    const loadContact = () => getPublicSiteData()
      .then((data) => {
        if (!live) return;
        setContact({
          title: data.content["contact.title"]?.value || "تواصل هنا",
          address: data.content["contact.address"]?.value || college.address,
          phone: data.content["contact.phone"]?.value || college.phone,
          fax: data.content["contact.fax"]?.value || college.fax,
          email: data.content["contact.email"]?.value || college.email,
        });
      })
      .catch((error) => console.error("Footer contact settings load failed", error));

    void loadContact();
    const channel = supabase
      .channel("footer-contact-information")
      .on("postgres_changes", { event: "*", schema: "public", table: "site_content" }, (payload) => {
        const source = payload.eventType === "DELETE" ? payload.old : payload.new;
        const row = source as { key?: string };
        if (row.key?.startsWith("contact.")) void loadContact();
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
            {/* Address → Google Maps, phone → the phone's dialer, email → the email app; the fax is text only. */}
            <li className="flex gap-2"><MapPin className="size-4 shrink-0 text-gold" /> <a href={mapsLink(contact.address)} target="_blank" rel="noopener noreferrer" aria-label={`فتح موقع الكلية على خرائط Google: ${contact.address}`} className={linkClass}>{contact.address}</a></li>
            <li className="flex gap-2"><Phone className="size-4 text-gold" /> <a href={phoneLink(contact.phone)} dir="ltr" aria-label={`اتصال بالرقم ${contact.phone}`} className={linkClass}>{contact.phone}</a></li>
            <li className="flex gap-2"><Printer className="size-4 text-gold" /> <span dir="ltr">{contact.fax}</span></li>
            <li className="flex gap-2"><Mail className="size-4 text-gold" /> <a href={emailLink(contact.email)} className={linkClass}>{contact.email}</a></li>
          </ul>
        </div>
      </div>
      <div className="relative border-t border-ink-foreground/10 py-5 text-center text-xs text-ink-foreground/60">
        © {new Date().getFullYear()} كلية التربية النوعية – جامعة الإسكندرية. جميع الحقوق محفوظة.
      </div>
    </footer>
  );
}
