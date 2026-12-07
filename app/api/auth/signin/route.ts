import { NextResponse } from "next/server";
import {
  accountEmail,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  portalPath,
  readJson,
} from "@/app/lib/auth";
import { recordDiscordAudit } from "@/app/lib/discord";
import { consumeRateLimit } from "@/app/lib/rate-limit";
import { createSupabaseServer } from "@/app/lib/supabase-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson(request);
  const username = normalizeUsername(body?.username);
  const password = body?.password;

  if (!isValidUsername(username) || !isValidPassword(password)) {
    return NextResponse.json({ error: "Usuario o contraseña incorrectos." }, { status: 400 });
  }

  if (!(await consumeRateLimit(request, "signin", username, 8, 900))) {
    return NextResponse.json(
      { error: "Demasiados intentos. Espera 15 minutos y vuelve a intentarlo." },
      { status: 429 },
    );
  }

  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: accountEmail(username),
    password,
  });

  if (error || !data.user) {
    if (error && error.status !== undefined && error.status >= 500) {
      console.error("[signin] Supabase Auth request failed:", error.message);
      await recordDiscordAudit(`⚠️ Servicio de inicio de sesión no disponible · usuario: ${username}`);
      return NextResponse.json({ error: "El servicio de acceso no está disponible." }, { status: 503 });
    }
    await recordDiscordAudit(`🔐 Inicio de sesión fallido · usuario: ${username}`);
    return NextResponse.json({ error: "Usuario o contraseña incorrectos." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, discord_user_id")
    .eq("id", data.user.id)
    .single();

  if (
    profileError ||
    (profile.role !== "employee" && profile.role !== "collaborator")
  ) {
    await supabase.auth.signOut();
    await recordDiscordAudit(`🔐 Acceso denegado por perfil inválido · usuario: ${username}`);
    return NextResponse.json({ error: "No se pudo validar el acceso a tu portal." }, { status: 403 });
  }

  await recordDiscordAudit(
    `✅ Inicio de sesión · usuario: ${username} · rol: ${profile.role} · Discord ID: ${profile.discord_user_id}`,
  );
  return NextResponse.json({ redirectTo: portalPath(profile.role) });
}
