import { createHash, randomBytes, verify } from "node:crypto";
import { NextResponse } from "next/server";
import {
  isValidUsername,
  normalizeUsername,
  type PortalRole,
} from "@/app/lib/auth";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import { recordDiscordAudit, sendDiscordDM } from "@/app/lib/discord";
import { consumeRateLimit } from "@/app/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function getOption(options: unknown[], name: string) {
  const option = options.find(
    (item) => isRecord(item) && item.name === name,
  );
  return isRecord(option) ? option.value : undefined;
}

function verifyDiscordSignature(
  rawBody: string,
  signatureHex: string | null,
  timestamp: string | null,
) {
  const publicKeyHex = process.env.DISCORD_APPLICATION_PUBLIC_KEY;
  if (!publicKeyHex || !/^[a-f0-9]{64}$/i.test(publicKeyHex)) {
    throw new Error("Missing or invalid DISCORD_APPLICATION_PUBLIC_KEY");
  }
  if (
    !signatureHex ||
    !/^[a-f0-9]{128}$/i.test(signatureHex) ||
    !timestamp ||
    !/^\d+$/.test(timestamp)
  ) {
    return false;
  }

  const timestampSeconds = Number(timestamp);
  if (!Number.isSafeInteger(timestampSeconds) || Math.abs(Date.now() / 1000 - timestampSeconds) > 300) {
    return false;
  }

  const keyPrefix = Buffer.from("302a300506032b6570032100", "hex");
  const publicKey = Buffer.concat([keyPrefix, Buffer.from(publicKeyHex, "hex")]);
  return verify(
    null,
    Buffer.from(`${timestamp}${rawBody}`),
    { key: publicKey, format: "der", type: "spki" },
    Buffer.from(signatureHex, "hex"),
  );
}

function ephemeralResponse(content: string) {
  return NextResponse.json({
    type: 4,
    data: { content, flags: 64 },
  });
}

async function sendInteractionFollowup(
  applicationId: string,
  interactionToken: string,
  content: string,
) {
  const response = await fetch(
    `https://discord.com/api/v10/webhooks/${applicationId}/${interactionToken}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, flags: 64 }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!response.ok) {
    throw new Error(`Discord interaction follow-up failed (${response.status})`);
  }
}

async function createInvitationAndSendDM(input: {
  discordUserId: string;
  username: string;
  role: PortalRole;
}) {
  const code = randomBytes(24).toString("base64url");
  const codeHash = createHash("sha256").update(code).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
  const admin = createSupabaseAdmin();

  const { data: invitationCreated, error } = await admin.rpc(
    "create_employee_invitation",
    {
      p_code_hash: codeHash,
      p_discord_user_id: input.discordUserId,
      p_role: input.role,
      p_username: input.username,
      p_expires_at: expiresAt,
    },
  );

  if (error) {
    console.error("[discord-createuser] Invitation insert failed:", error.message);
    throw new Error("No se pudo crear la invitación.");
  }
  if (invitationCreated !== true) {
    throw new Error("Ese usuario de Discord o username ya tiene una cuenta o una invitación activa.");
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) {
    const { error: deleteError } = await admin
      .from("employee_invitations")
      .delete()
      .eq("code_hash", codeHash);
    if (deleteError) {
      console.error("[discord-createuser] Could not remove unconfigured invitation:", deleteError.message);
    }
    throw new Error("El sitio no está configurado para enviar invitaciones.");
  }

  const portalLabel = input.role === "employee" ? "empleados" : "colaboradores";
  const registrationUrl = new URL("/registro", siteUrl).toString();

  try {
    await sendDiscordDM(
      input.discordUserId,
      [
        "Has recibido una invitación al portal privado de Hungry Lynx.",
        `Portal: ${portalLabel}`,
        `Nombre de usuario asignado: ${input.username}`,
        `Código de un solo uso: ${code}`,
        `Regístrate aquí: ${registrationUrl}`,
        "Introduce exactamente ese nombre de usuario y crea tu contraseña en la web. El código caduca en 7 días. No compartas este mensaje.",
      ].join("\n"),
    );
  } catch (error) {
    console.error(
      "[discord-createuser] Invitation DM delivery failed:",
      error instanceof Error ? error.message : "Unknown Discord error",
    );
    const { error: deleteError } = await admin
      .from("employee_invitations")
      .delete()
      .eq("code_hash", codeHash)
      .is("used_at", null);

    if (deleteError) {
      console.error("[discord-createuser] Could not remove undelivered invitation:", deleteError.message);
    }
    throw new Error("No se pudo enviar el DM. Comprueba que esa persona permite mensajes privados del bot.");
  }
}

export async function POST(request: Request) {
  const rawBody = await request.text();

  let signatureIsValid: boolean;
  try {
    signatureIsValid = verifyDiscordSignature(
      rawBody,
      request.headers.get("x-signature-ed25519"),
      request.headers.get("x-signature-timestamp"),
    );
  } catch (error) {
    console.error(
      "[discord-interactions] Signature verification is not configured:",
      error instanceof Error ? error.message : "Unknown configuration error",
    );
    return NextResponse.json({ error: "Discord interactions are not configured." }, { status: 500 });
  }

  if (!signatureIsValid) {
    return NextResponse.json({ error: "Invalid Discord signature." }, { status: 401 });
  }

  let interaction: unknown;
  try {
    interaction = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid interaction body." }, { status: 400 });
  }

  if (!isRecord(interaction)) {
    return NextResponse.json({ error: "Invalid interaction body." }, { status: 400 });
  }
  if (interaction.type === 1) {
    return NextResponse.json({ type: 1 });
  }
  if (interaction.type !== 2 || !isRecord(interaction.data)) {
    return ephemeralResponse("Interacción no compatible.");
  }

  const applicationId = process.env.DISCORD_APPLICATION_ID;
  const expectedApplicationId = getString(interaction.application_id);
  if (!applicationId || expectedApplicationId !== applicationId) {
    return NextResponse.json({ error: "Discord application mismatch." }, { status: 401 });
  }
  if (interaction.data.name !== "createuser") {
    return ephemeralResponse("Comando no reconocido.");
  }

  const member = isRecord(interaction.member) ? interaction.member : null;
  const memberUser = member && isRecord(member.user) ? member.user : null;
  const requesterId = getString(memberUser?.id);
  const guildId = getString(interaction.guild_id);
  const roles = Array.isArray(member?.roles)
    ? member.roles.filter((role): role is string => typeof role === "string")
    : [];
  const allowedRoleIds = (process.env.DISCORD_CREATEUSER_ROLE_IDS ?? "")
    .split(",")
    .map((roleId) => roleId.trim())
    .filter(Boolean);

  if (!guildId || !requesterId || allowedRoleIds.length === 0) {
    console.error("[discord-createuser] Guild or allowed role configuration is missing.");
    return ephemeralResponse("El comando no está configurado en este servidor.");
  }
  if (!roles.some((roleId) => allowedRoleIds.includes(roleId))) {
    return ephemeralResponse("No tienes el rol de Discord necesario para usar este comando.");
  }

  const options = Array.isArray(interaction.data.options) ? interaction.data.options : [];
  const discordUserId = getString(getOption(options, "member"));
  const selectedRole = getString(getOption(options, "portal"));
  const username = normalizeUsername(getOption(options, "username"));

  if (
    !/^\d{17,20}$/.test(discordUserId) ||
    (selectedRole !== "employee" && selectedRole !== "collaborator") ||
    !isValidUsername(username)
  ) {
    return ephemeralResponse("Revisa el miembro, el portal y el username. El username debe tener 3–24 caracteres y usar letras, números, punto, guion o guion bajo.");
  }
  if (discordUserId === requesterId) {
    return ephemeralResponse("No puedes crear una invitación para tu propia cuenta.");
  }

  const interactionId = getString(interaction.id);
  const interactionToken = getString(interaction.token);
  if (!interactionId || !interactionToken) {
    return NextResponse.json({ error: "Invalid interaction token." }, { status: 400 });
  }

  try {
    const acknowledgement = await fetch(
      `https://discord.com/api/v10/interactions/${interactionId}/${interactionToken}/callback`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: 5, data: { flags: 64 } }),
        cache: "no-store",
        signal: AbortSignal.timeout(2_000),
      },
    );
    if (!acknowledgement.ok) {
      console.error("[discord-createuser] Discord did not accept the deferred response:", acknowledgement.status);
      return new Response(null, { status: 204 });
    }
  } catch (error) {
    console.error(
      "[discord-createuser] Could not acknowledge interaction:",
      error instanceof Error ? error.message : "Unknown Discord error",
    );
    return new Response(null, { status: 204 });
  }

  let responseMessage: string;
  try {
    const portalRole: PortalRole = selectedRole;
    const rateLimitAllowed = await consumeRateLimit(
      request,
      "discord-createuser",
      requesterId,
      5,
      3600,
    );
    if (!rateLimitAllowed) {
      responseMessage = "Has creado demasiadas invitaciones. Espera una hora e inténtalo de nuevo.";
    } else {
      await createInvitationAndSendDM({ discordUserId, username, role: portalRole });
      await recordDiscordAudit(
        `📝 Invitación creada desde Discord · username: ${username} · rol: ${portalRole} · usuario invitado: ${discordUserId} · solicitante: ${requesterId}`,
      );
      responseMessage = `Invitación creada para <@${discordUserId}> con el username \`${username}\`. Le he enviado el código por DM.`;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error inesperado al crear la invitación.";
    await recordDiscordAudit(
      `❌ Falló /createuser · username: ${username} · rol: ${selectedRole} · usuario invitado: ${discordUserId} · solicitante: ${requesterId}`,
    );
    responseMessage = message;
  }

  try {
    await sendInteractionFollowup(applicationId, interactionToken, responseMessage);
  } catch (error) {
    console.error(
      "[discord-createuser] Could not send command result:",
      error instanceof Error ? error.message : "Unknown follow-up error",
    );
  }

  return new Response(null, { status: 204 });
}
