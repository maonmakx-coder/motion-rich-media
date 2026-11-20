import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const ADMIN_EMAIL = "admin@edusp-portal.app";

/** True only for the signed-in site administrator (checked against user_roles). */
export async function isSiteAdmin() {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (user?.email?.toLowerCase() !== ADMIN_EMAIL) return false;
  const { data: role } = await supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
  return Boolean(role);
}

/**
 * Whether the person using the site is the administrator. Only decides what is shown (for
 * example the «المسؤول» link); every admin action is checked again on the server and by RLS.
 */
export function useIsSiteAdmin() {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let live = true;
    const check = () => {
      isSiteAdmin()
        .then((value) => live && setAdmin(value))
        .catch(() => live && setAdmin(false));
    };
    check();
    const { data } = supabase.auth.onAuthStateChange(() => check());
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return admin;
}
