// Links for the footer's contact details: they open the visitor's own apps (maps, phone, email).

/** Google Maps search for the saved address (opens the Maps app on phones). */
export function mapsLink(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
}

/** tel: link with the number's digits (and a leading +), ready to call. */
export function phoneLink(phone: string) {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${digits}`;
}

/** mailto: link to write to the address. */
export function emailLink(email: string) {
  return `mailto:${email.trim()}`;
}
