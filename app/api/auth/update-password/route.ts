import { NextResponse } from "next/server";
import { isValidPassword, readJson } from "@/app/lib/auth";
import { recordDiscordAudit } from "@/app/lib/discord";
import { createSupabaseServer } from "@/app/lib/supabase-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!isValidPassword(body?.password)) {
    return NextResponse.json(
      { error: "La contraseña debe tener entre 12 y 128 caracteres." },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServer();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return NextResponse.json({ error: "El enlace ha caducado o no es válido." }, { status: 401 });
  }

  const { error } = await supabase.auth.updateUser({ password: body.password });
  if (error) {
    if (error.code === "same_password") {
      return NextResponse.json(
        { error: "La nueva contraseña debe ser diferente a la anterior." },
        { status: 400 },
      );
    }

    console.error("[password-recovery] Could not update password:", error.message);
    return NextResponse.json(
      { error: "No se pudo actualizar la contraseña. Inténtalo de nuevo." },
      { status: 400 },
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("username, discord_user_id")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("[password-recovery] Could not read profile after reset:", profileError.message);
  }

  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) {
    console.error("[password-recovery] Could not revoke existing sessions:", signOutError.message);
  }
  await recordDiscordAudit(
    `🔒 Contraseña restablecida · usuario: ${profile?.username ?? "desconocido"} · Discord ID: ${profile?.discord_user_id ?? "desconocido"}`,
  );

  return NextResponse.json({ ok: true });
}
