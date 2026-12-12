import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_URL, SUPABASE_KEY } from "./supabase-config";

export {
  isSupabaseMode,
  isDemoMode,
  isSetupIncomplete,
} from "./supabase-config";

export function supabaseBrowser() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
}
