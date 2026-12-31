import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Called by the dashboard after an event changes, so the pages update at once
export async function POST() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !(await isAdmin(supabase, data.user.id)))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  revalidatePath("/events");
  revalidatePath("/events/[slug]", "page");
  revalidatePath("/sitemap.xml");
  return NextResponse.json({ ok: true });
}
