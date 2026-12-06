import { redirect } from "next/navigation";

import { UserMenu } from "@/components/layout/UserMenu";
import { LOGIN_PATH } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";

// Reads the session cookie, so it renders inside Suspense (cacheComponents). proxy.ts already
// redirects guests; the redirect here keeps the shell safe if the proxy matcher ever changes.
export async function CurrentUserMenu() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(LOGIN_PATH);
  }
  return <UserMenu email={user.email ?? ""} />;
}
