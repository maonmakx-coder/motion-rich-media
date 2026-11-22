import { useEffect } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

/**
 * The password recovery link in the email can land on any page of the site (Supabase falls back to
 * the site's main address). Wherever it lands, the student is taken to «تعيين كلمة مرور جديدة».
 */
export function PasswordRecoveryRedirect() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    if (pathname === "/reset-password") return;
    const toNewPassword = () => void navigate({ to: "/reset-password", hash: "type=recovery" });
    if (window.location.hash.includes("type=recovery")) toNewPassword();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") toNewPassword();
    });
    return () => data.subscription.unsubscribe();
  }, [navigate, pathname]);

  return null;
}
