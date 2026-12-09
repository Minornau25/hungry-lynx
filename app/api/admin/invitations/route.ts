import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import { readJson } from "@/app/lib/auth";
import { getCurrentProfile } from "@/app/lib/profile";
import {
  CORPORATE_LOCATION_NAME,
  isValidLocationName,
  normalizeLocationName,
} from "@/app/lib/locations";

export const runtime = "nodejs";

function hasValidAdminSecret(request: Request) {
  const expected = process.env.INVITATION_ADMIN_SECRET;
  const received = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!expected || expected.length < 32) return false;

  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);
  return (
    expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer)
  );
}

export async function POST(request: Request) {
  let actorId: string | null = null;
  if (!hasValidAdminSecret(request)) {
    const profile = await getCurrentProfile();
    if (!profile) return NextResponse.json({ error: "Inicia sesión para continuar." }, { status: 401 });
    if (!profile.canManageAllLocations || !profile.portal_access_enabled) {
      return NextResponse.json({ error: "No tienes permisos para crear invitaciones." }, { status: 403 });
    }
    actorId = profile.id;
  }

  const body = await readJson(request);
  const discordUserId =
    typeof body?.discordUserId === "string" ? body.discordUserId.trim() : "";
  const role = body?.role;
  const displayName = typeof body?.displayName === "string"
    ? body.displayName.trim().replace(/\s+/g, " ")
    : "";
  const requestedLocation = normalizeLocationName(body?.locationName);
  const expiresInDays = body?.expiresInDays ?? 7;

  if (
    !/^\d{17,20}$/.test(discordUserId) ||
    (role !== "employee" && role !== "collaborator") ||
    displayName.length < 2 ||
    displayName.length > 80 ||
    /[\u0000-\u001f\u007f]/.test(displayName) ||
    typeof expiresInDays !== "number" ||
    !Number.isInteger(expiresInDays) ||
    expiresInDays < 1 ||
    expiresInDays > 30
  ) {
    return NextResponse.json(
      { error: "Indica un Discord ID válido, rol, nombre completo, local para colaboradores y duración de 1 a 30 días." },
      { status: 400 },
    );
  }
  const locationName = role === "employee" ? CORPORATE_LOCATION_NAME : requestedLocation;
  if (!isValidLocationName(locationName)) {
    return NextResponse.json(
      { error: "El local debe tener entre 2 y 60 caracteres." },
      { status: 400 },
    );
  }
  if (role === "collaborator" && locationName.toLowerCase() === CORPORATE_LOCATION_NAME.toLowerCase()) {
    return NextResponse.json(
      { error: "Ese nombre está reservado para las cuentas de empleado." },
      { status: 400 },
    );
  }

  const code = randomBytes(24).toString("base64url");
  const codeHash = createHash("sha256").update(code).digest("hex");
  const expiresAt = new Date(Date.now() + expiresInDays * 86400_000).toISOString();
  const admin = createSupabaseAdmin();
  const { data: location, error: locationError } = await admin
    .from("locations")
    .upsert(
      {
        name: locationName,
        name_key: locationName.toLowerCase(),
        is_corporate: role === "employee",
      },
      { onConflict: "name_key" },
    )
    .select("id")
    .single();

  if (locationError) {
    console.error("[invitations] Could not create or read location:", locationError.message);
    return NextResponse.json({ error: "No se pudo asignar el local." }, { status: 500 });
  }

  const { error } = await admin
    .from("employee_invitations")
    .insert({
      code_hash: codeHash,
      discord_user_id: discordUserId,
      role,
      display_name: displayName,
      location_id: location.id,
      expires_at: expiresAt,
    });

  if (error) {
    console.error("[invitations] Could not create invitation:", error.message);
    return NextResponse.json({ error: "No se pudo crear la invitación." }, { status: 500 });
  }

  if (actorId) {
    const { error: auditError } = await admin.from("portal_admin_audit_log").insert({
      actor_id: actorId,
      action: "create-invitation",
      resource: "employee_invitations",
      record_id: discordUserId,
      changes: { role, location_id: location.id, expires_at: expiresAt },
      status: "completed",
    });
    if (auditError) {
      console.error("[invitations] Could not audit invitation creation:", auditError.message);
      return NextResponse.json(
        { error: "La invitación se creó, pero no se pudo registrar la auditoría. Contacta con otro gestor." },
        { status: 503 },
      );
    }
  }

  return NextResponse.json({ code, role, locationName, expiresAt }, { status: 201 });
}
