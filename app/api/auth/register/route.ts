import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  accountEmail,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  readJson,
} from "@/app/lib/auth";
import { recordDiscordAudit } from "@/app/lib/discord";
import { consumeRateLimit } from "@/app/lib/rate-limit";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson(request);
  const inviteCode = typeof body?.inviteCode === "string" ? body.inviteCode.trim() : "";
  const username = normalizeUsername(body?.username);
  const password = body?.password;

  if (
    !/^[A-Za-z0-9_-]{32}$/.test(inviteCode) ||
    !isValidUsername(username) ||
    !isValidPassword(password)
  ) {
    return NextResponse.json(
      { error: "Revisa el código, el nombre de usuario y la contraseña (mínimo 12 caracteres)." },
      { status: 400 },
    );
  }

  if (!(await consumeRateLimit(request, "register", "all", 5, 3600))) {
    return NextResponse.json(
      { error: "Se han realizado demasiados registros desde esta conexión. Inténtalo más tarde." },
      { status: 429 },
    );
  }

  const supabase = createSupabaseAdmin();
  const codeHash = createHash("sha256").update(inviteCode).digest("hex");
  const { data: invitationAvailable, error: invitationError } = await supabase.rpc(
    "is_invitation_available",
    { p_code_hash: codeHash },
  );

  if (invitationError) {
    console.error("[registration] Could not validate invitation:", invitationError.message);
    return NextResponse.json({ error: "No se pudo validar la invitación." }, { status: 503 });
  }
  if (invitationAvailable !== true) {
    await recordDiscordAudit(`❌ Registro rechazado · usuario: ${username}`);
    return NextResponse.json(
      { error: "El código no es válido, ha caducado o ya se ha utilizado." },
      { status: 400 },
    );
  }

  const email = accountEmail(username);
  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username },
  });

  if (createError || !created.user) {
    if (createError && createError.status !== undefined && createError.status >= 500) {
      console.error("[registration] Supabase Auth user creation failed:", createError.message);
      return NextResponse.json({ error: "El servicio de cuentas no está disponible." }, { status: 503 });
    }
    await recordDiscordAudit(`❌ Registro rechazado · usuario: ${username}`);
    return NextResponse.json(
      { error: "No se pudo crear la cuenta. Comprueba el código o elige otro usuario." },
      { status: 400 },
    );
  }

  const { data: registration, error: registrationError } = await supabase.rpc(
    "register_with_invitation",
    {
      p_code_hash: codeHash,
      p_user_id: created.user.id,
      p_username: username,
    },
  );

  if (registrationError || !Array.isArray(registration) || registration.length !== 1) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(created.user.id);
    if (cleanupError) {
      console.error("[registration] Could not delete an unlinked auth user:", cleanupError.message);
    }

    await recordDiscordAudit(`❌ Registro no completado · usuario: ${username}`);
    return NextResponse.json(
      { error: "El código no es válido, ha caducado, ya se ha utilizado o está reservado a otro username." },
      { status: 400 },
    );
  }

  const profile = registration[0] as { role: string; discord_user_id: string };
  await recordDiscordAudit(
    `📝 Registro completado · usuario: ${username} · rol: ${profile.role} · Discord ID: ${profile.discord_user_id}`,
  );

  return NextResponse.json({ ok: true }, { status: 201 });
}
