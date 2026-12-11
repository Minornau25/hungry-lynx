import { NextResponse } from "next/server";
import { accountEmail, isValidUsername, normalizeUsername, readJson } from "@/app/lib/auth";
import { recordDiscordAudit, sendDiscordDM } from "@/app/lib/discord";
import { consumeRateLimit } from "@/app/lib/rate-limit";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson(request);
  const username = normalizeUsername(body?.username);

  if (!isValidUsername(username)) {
    return NextResponse.json({ ok: true });
  }

  if (!(await consumeRateLimit(request, "recover", username, 3, 3600))) {
    return NextResponse.json(
      { error: "No se ha enviado otro mensaje: has alcanzado el límite de 3 solicitudes de recuperación por hora. Inténtalo de nuevo cuando se libere el límite." },
      { status: 429 },
    );
  }

  const admin = createSupabaseAdmin();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("discord_user_id")
    .eq("username", username)
    .maybeSingle();

  if (profileError) {
    console.error("[password-recovery] Could not look up account:", profileError.message);
    await recordDiscordAudit("⚠️ Servicio de recuperación no disponible");
    return NextResponse.json({ ok: true });
  }

  if (!profile) {
    await recordDiscordAudit(`🔑 Solicitud de recuperación sin cuenta asociada · usuario: ${username}`);
    return NextResponse.json({ ok: true });
  }

  const { data: linkData, error } = await admin.auth.admin.generateLink({
    type: "recovery",
    email: accountEmail(username),
  });

  const tokenHash = linkData?.properties?.hashed_token;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (error || !tokenHash || !siteUrl) {
    console.error("[password-recovery] Could not generate a reset link:", error?.message ?? "Missing link configuration");
    await recordDiscordAudit(`❌ No se pudo generar recuperación · usuario: ${username}`);
    return NextResponse.json({ ok: true });
  }

  const resetUrl = new URL("/auth/confirm", siteUrl);
  resetUrl.searchParams.set("token_hash", tokenHash);
  resetUrl.searchParams.set("type", "recovery");

  try {
    await sendDiscordDM(
      profile.discord_user_id,
      `Hola. Recibimos una solicitud para cambiar la contraseña de tu cuenta Hungry Lynx. Abre este enlace y pulsa «Continuar» para elegir una contraseña nueva: ${resetUrl.toString()}\n\nEl enlace es de un solo uso. Si no solicitaste el cambio, ignora este mensaje y no compartas el enlace.`,
    );
    await recordDiscordAudit(
      `🔑 Recuperación enviada por DM · Discord ID: ${profile.discord_user_id}`,
    );
  } catch (deliveryError) {
    console.error(
      "[password-recovery] Discord DM delivery failed:",
      deliveryError instanceof Error ? deliveryError.message : "Unknown Discord error",
    );
    await recordDiscordAudit(`❌ Fallo al enviar recuperación por DM · Discord ID: ${profile.discord_user_id}`);
  }

  return NextResponse.json({ ok: true });
}
