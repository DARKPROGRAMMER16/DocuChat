import { HeaderActions } from "@/components/landing/HeaderActions";
import { createClient } from "@/lib/supabase/server";

// Reads the session cookie, so it renders inside <Suspense> (cacheComponents).
export async function CurrentHeaderActions() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return <HeaderActions loggedIn={user !== null} />;
}
