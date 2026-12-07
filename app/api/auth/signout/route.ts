import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/app/lib/supabase-server";

export async function POST(request: Request) {
  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(`Could not end the session: ${error.message}`);
  return NextResponse.redirect(new URL("/iniciar-sesion", request.url), { status: 303 });
}
