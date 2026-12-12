import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// Called by the dashboard after photos change, so /gallery and My Story update at once
export async function POST() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  revalidatePath("/gallery");
  revalidatePath("/my-story");
  return NextResponse.json({ ok: true });
}
