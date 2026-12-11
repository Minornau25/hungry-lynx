import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/app/lib/supabase-server";

function redirectAfterPost(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, request.url), 303);
}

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
    return redirectAfterPost(request, "/recuperar-contrasena?error=enlace");
  }

  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "recovery",
  });

  if (error) {
    return redirectAfterPost(request, "/recuperar-contrasena?error=enlace");
  }

  return redirectAfterPost(request, "/restablecer-contrasena/nueva");
}
