import { createHash, randomBytes, verify } from "node:crypto";
import { NextResponse } from "next/server";
import logo from "@/images/Logo.png";
import {
  isValidUsername,
  normalizeUsername,
  type PortalRole,
} from "@/app/lib/auth";
import {
  CORPORATE_LOCATION_NAME,
  isValidLocationName,
  normalizeLocationName,
} from "@/app/lib/locations";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import { recordDiscordAudit, sendDiscordDM } from "@/app/lib/discord";
import { consumeRateLimit } from "@/app/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

type JsonRecord = Record<string, unknown>;

class DiscordCommandError extends Error {
  constructor(
    message: string,
    readonly auditReason: string = message,
  ) {
    super(message);
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function isPortalRole(value: string): value is PortalRole {
  return value === "employee" || value === "collaborator";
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

function autocompleteResponse(choices: { name: string; value: string }[]) {
  return NextResponse.json({ type: 8, data: { choices } });
}

function getMemberRoleIds(interaction: JsonRecord) {
  const member = isRecord(interaction.member) ? interaction.member : null;
  return Array.isArray(member?.roles)
    ? member.roles.filter((role): role is string => typeof role === "string")
    : [];
}

function hasCommandAccess(interaction: JsonRecord) {
  const allowedRoleIds = (process.env.DISCORD_CREATEUSER_ROLE_IDS ?? "")
    .split(",")
    .map((roleId) => roleId.trim())
    .filter(Boolean);

  return (
    allowedRoleIds.length > 0 &&
    getMemberRoleIds(interaction).some((roleId) => allowedRoleIds.includes(roleId))
  );
}

async function locationAutocomplete(
  interaction: JsonRecord,
  data: JsonRecord,
) {
  const options = Array.isArray(data.options)
    ? data.options
    : [];
  const focused = options.find((option) => isRecord(option) && option.focused === true);
  if (!isRecord(focused) || focused.name !== "local") {
    return autocompleteResponse([]);
  }

  const query = normalizeLocationName(focused.value);
  const selectedRole = getString(getOption(options, "portal"));
  if (selectedRole === "employee") {
    return autocompleteResponse([
      { name: `${CORPORATE_LOCATION_NAME} · empleados`, value: CORPORATE_LOCATION_NAME },
    ]);
  }

  const { data: locations, error } = await createSupabaseAdmin()
    .from("locations")
    .select("name")
    .eq("is_corporate", false)
    .order("name")
    .limit(100);

  if (error) {
    console.error("[discord-createuser] Location autocomplete failed:", error.message);
    return autocompleteResponse([]);
  }

  const matchingLocations = (locations ?? []).filter((location) =>
    location.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  const choices = matchingLocations
    .slice(0, 24)
    .map((location) => ({ name: location.name, value: location.name }));
  const locationAlreadyExists = (locations ?? []).some(
    (location) =>
      location.name.toLocaleLowerCase() === query.toLocaleLowerCase(),
  );

  if (isValidLocationName(query) && !locationAlreadyExists) {
    choices.push({ name: `＋ Crear local: ${query}`, value: query });
  }

  return autocompleteResponse(choices.slice(0, 25));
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
  displayName: string;
  role: PortalRole;
  locationName: string;
}) {
  const code = randomBytes(24).toString("base64url");
  const codeHash = createHash("sha256").update(code).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
  const admin = createSupabaseAdmin();

  const { data: invitationCreated, error } = await admin.rpc(
    "create_employee_invitation_with_name",
    {
      p_code_hash: codeHash,
      p_discord_user_id: input.discordUserId,
      p_role: input.role,
      p_username: input.username,
      p_expires_at: expiresAt,
      p_location_name: input.locationName,
      p_display_name: input.displayName,
    },
  );

  if (error) {
    console.error("[discord-createuser] Invitation insert failed:", error.message);
    throw new DiscordCommandError("No se pudo crear la invitación.", error.message);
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
      {
        embeds: [
          {
            title: "Invitación al portal Hungry Lynx",
            description:
              `Ya puedes crear tu cuenta de **${portalLabel}** en **${input.locationName}**.\n\n` +
              `1. Abre [la página de registro](${registrationUrl}).\n` +
              `2. Escribe el nombre de usuario y el código de invitación de este mensaje.\n` +
              "3. Crea una contraseña de al menos 12 caracteres.\n\n" +
              "La invitación caduca en 7 días y solo se puede utilizar una vez.",
            url: registrationUrl,
            color: 0x8b5cf6,
            thumbnail: { url: new URL(logo.src, siteUrl).toString() },
            fields: [
              { name: "Portal", value: portalLabel, inline: true },
              { name: "Local", value: input.locationName, inline: true },
              { name: "Nombre completo", value: input.displayName, inline: true },
              { name: "Nombre de usuario", value: `\`${input.username}\``, inline: true },
              { name: "Código de invitación", value: `\`${code}\`` },
            ],
            footer: { text: "No compartas este código. El equipo de Hungry Lynx nunca te pedirá tu contraseña." },
            timestamp: new Date().toISOString(),
          },
        ],
      },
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
    throw new DiscordCommandError(
      "No se pudo enviar el DM. Comprueba que esa persona permite mensajes privados del bot.",
      error instanceof Error ? error.message : "Error desconocido al enviar el DM.",
    );
  }
}

async function deletePortalUser(discordUserId: string) {
  const admin = createSupabaseAdmin();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, username, role")
    .eq("discord_user_id", discordUserId)
    .maybeSingle();

  if (profileError) {
    console.error("[discord-deleteuser] Account lookup failed:", profileError.message);
    throw new DiscordCommandError("No se pudo consultar la cuenta del portal.", profileError.message);
  }

  const { count: revokedInvitations, error: invitationError } = await admin
    .from("employee_invitations")
    .delete({ count: "exact" })
    .eq("discord_user_id", discordUserId)
    .is("used_at", null);

  if (invitationError) {
    console.error("[discord-deleteuser] Invitation revocation failed:", invitationError.message);
    throw new DiscordCommandError(
      "No se pudieron revocar las invitaciones pendientes.",
      invitationError.message,
    );
  }

  if (!profile) {
    return { profile: null, revokedInvitations: revokedInvitations ?? 0 };
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(profile.id);
  if (deleteError) {
    console.error("[discord-deleteuser] Auth user deletion failed:", deleteError.message);
    throw new DiscordCommandError("No se pudo eliminar la cuenta del portal.", deleteError.message);
  }

  return { profile, revokedInvitations: revokedInvitations ?? 0 };
}

function getAuditErrorReason(error: unknown) {
  const message = error instanceof DiscordCommandError
    ? error.auditReason
    : error instanceof Error
      ? error.message
      : "Error inesperado.";
  return message.replace(/[\r\n]+/g, " ").slice(0, 300);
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
  if (
    (interaction.type !== 2 && interaction.type !== 4) ||
    !isRecord(interaction.data)
  ) {
    return ephemeralResponse("Interacción no compatible.");
  }

  const applicationId = process.env.DISCORD_APPLICATION_ID;
  const expectedApplicationId = getString(interaction.application_id);
  if (!applicationId || expectedApplicationId !== applicationId) {
    return NextResponse.json({ error: "Discord application mismatch." }, { status: 401 });
  }

  if (interaction.type === 4) {
    if (interaction.data.name !== "createuser" || !hasCommandAccess(interaction)) {
      return autocompleteResponse([]);
    }
    return locationAutocomplete(interaction, interaction.data);
  }

  const commandName = interaction.data.name;
  if (commandName !== "createuser" && commandName !== "deleteuser") {
    return ephemeralResponse("Comando no reconocido.");
  }

  const member = isRecord(interaction.member) ? interaction.member : null;
  const memberUser = member && isRecord(member.user) ? member.user : null;
  const requesterId = getString(memberUser?.id);
  const guildId = getString(interaction.guild_id);

  if (!guildId || !requesterId || !process.env.DISCORD_CREATEUSER_ROLE_IDS) {
    console.error("[discord-createuser] Guild or allowed role configuration is missing.");
    return ephemeralResponse("El comando no está configurado en este servidor.");
  }
  if (!hasCommandAccess(interaction)) {
    return ephemeralResponse("No tienes el rol de Discord necesario para usar este comando.");
  }

  const options = Array.isArray(interaction.data.options) ? interaction.data.options : [];
  const discordUserId = getString(getOption(options, "member"));
  const selectedRole = getString(getOption(options, "portal"));
  const portalRole = isPortalRole(selectedRole) ? selectedRole : null;
  const username = normalizeUsername(getOption(options, "username"));
  const displayName = getString(getOption(options, "nombre"))
    .trim()
    .replace(/\s+/g, " ");
  const requestedLocation = normalizeLocationName(getOption(options, "local"));
  const locationName = portalRole === "employee"
    ? CORPORATE_LOCATION_NAME
    : requestedLocation;

  if (!/^\d{17,20}$/.test(discordUserId)) {
    return ephemeralResponse("Selecciona un miembro de Discord válido.");
  }
  if (commandName === "createuser" &&
      (portalRole === null || !isValidUsername(username))) {
    return ephemeralResponse("Revisa el portal y el username. El username debe tener 3–24 caracteres y usar letras, números, punto, guion o guion bajo.");
  }
  if (
    commandName === "createuser" &&
    (displayName.length < 2 || displayName.length > 80 || /[\u0000-\u001f\u007f]/.test(displayName))
  ) {
    return ephemeralResponse("Indica el nombre completo del usuario (2–80 caracteres).");
  }
  if (
    commandName === "createuser" &&
    portalRole === "collaborator" &&
    !isValidLocationName(locationName)
  ) {
    return ephemeralResponse("Selecciona o escribe el local del colaborador (2–60 caracteres).");
  }
  if (discordUserId === requesterId) {
    return ephemeralResponse("No puedes usar este comando sobre tu propia cuenta.");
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
    const rateLimitAllowed = await consumeRateLimit(
      request,
      `discord-${commandName}`,
      requesterId,
      5,
      3600,
    );
    if (!rateLimitAllowed) {
      responseMessage = commandName === "createuser"
        ? "Has creado demasiadas invitaciones. Espera una hora e inténtalo de nuevo."
        : "Has eliminado demasiadas cuentas. Espera una hora e inténtalo de nuevo.";
    } else if (commandName === "createuser") {
      if (portalRole === null) {
        throw new Error("El portal seleccionado no es válido.");
      }
      await createInvitationAndSendDM({
        discordUserId,
        username,
        displayName,
        role: portalRole,
        locationName,
      });
      await recordDiscordAudit(
        `📝 Invitación creada desde Discord · username: ${username} · rol: ${portalRole} · local: ${locationName} · usuario invitado: ${discordUserId} · solicitante: ${requesterId}`,
      );
      responseMessage = `Invitación creada para <@${discordUserId}> con el username \`${username}\` en el local **${locationName}**. Le he enviado el código por DM.`;
    } else {
      const result = await deletePortalUser(discordUserId);
      if (result.profile) {
        await recordDiscordAudit(
          `🗑️ Cuenta eliminada desde Discord · username: ${result.profile.username} · rol: ${result.profile.role} · usuario: ${discordUserId} · solicitante: ${requesterId}`,
        );
        responseMessage = `Se eliminó la cuenta \`${result.profile.username}\` del portal para <@${discordUserId}>. No se modificó su cuenta ni sus roles de Discord.`;
      } else {
        await recordDiscordAudit(
          `🗑️ Sin cuenta activa · invitaciones pendientes revocadas: ${result.revokedInvitations} · usuario: ${discordUserId} · solicitante: ${requesterId}`,
        );
        responseMessage = result.revokedInvitations > 0
          ? `No había una cuenta activa para <@${discordUserId}>; se revocaron ${result.revokedInvitations} invitaciones pendientes.`
          : `No se encontró una cuenta activa ni invitaciones pendientes para <@${discordUserId}>.`;
      }
    }
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : `Error inesperado al ejecutar /${commandName}.`;
    await recordDiscordAudit(
      `❌ Falló /${commandName} · ${commandName === "createuser" ? `username: ${username} · rol: ${selectedRole} · local: ${locationName} · ` : ""}usuario: ${discordUserId} · solicitante: ${requesterId} · motivo: ${getAuditErrorReason(error)}`,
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
