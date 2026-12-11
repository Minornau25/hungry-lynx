import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/app/lib/supabase-server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  if (!tokenHash || type !== "recovery") {
    return NextResponse.redirect(new URL("/recuperar-contrasena?error=enlace", request.url));
  }

  const confirmationUrl = new URL("/auth/confirmar", request.url);
  confirmationUrl.searchParams.set("token_hash", tokenHash);
  return NextResponse.redirect(confirmationUrl);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const tokenHash = formData.get("token_hash");

  if (typeof tokenHash !== "string" || !tokenHash) {
    return NextResponse.redirect(new URL("/recuperar-contrasena?error=enlace", request.url));
  }

  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "recovery",
  });

  if (error) {
    return NextResponse.redirect(new URL("/recuperar-contrasena?error=enlace", request.url));
  }

  return NextResponse.redirect(new URL("/restablecer-contrasena/nueva", request.url));
}
