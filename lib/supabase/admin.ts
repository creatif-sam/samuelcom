import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Being signed in is not enough for the dashboard, because everybody can make
 * an account on the sign-up page. The role is in public.profiles, where people
 * can only read their own row. No row, or no answer, means no.
 */
export async function isAdmin(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  return data?.role === "admin";
}
