import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Called by the dashboard after photos change, so /gallery and My Story update at once
export async function POST() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !(await isAdmin(supabase, data.user.id)))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  revalidatePath("/gallery");
  revalidatePath("/my-story");
  return NextResponse.json({ ok: true });
}
