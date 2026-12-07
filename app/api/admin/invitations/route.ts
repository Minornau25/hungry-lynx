import { randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import { readJson, type PortalRole } from "@/app/lib/auth";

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
  if (!hasValidAdminSecret(request)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const body = await readJson(request);
  const discordUserId =
    typeof body?.discordUserId === "string" ? body.discordUserId.trim() : "";
  const role = body?.role;
  const expiresInDays = body?.expiresInDays ?? 7;

  if (
    !/^\d{17,20}$/.test(discordUserId) ||
    (role !== "employee" && role !== "collaborator") ||
    typeof expiresInDays !== "number" ||
    !Number.isInteger(expiresInDays) ||
    expiresInDays < 1 ||
    expiresInDays > 30
  ) {
    return NextResponse.json(
      { error: "Indica un Discord ID válido, un rol y una duración de 1 a 30 días." },
      { status: 400 },
    );
  }

  const code = randomBytes(24).toString("base64url");
  const codeHash = createHash("sha256").update(code).digest("hex");
  const expiresAt = new Date(Date.now() + expiresInDays * 86400_000).toISOString();
  const { error } = await createSupabaseAdmin()
    .from("employee_invitations")
    .insert({
      code_hash: codeHash,
      discord_user_id: discordUserId,
      role: role as PortalRole,
      expires_at: expiresAt,
    });

  if (error) {
    console.error("[invitations] Could not create invitation:", error.message);
    return NextResponse.json({ error: "No se pudo crear la invitación." }, { status: 500 });
  }

  return NextResponse.json({ code, role, expiresAt }, { status: 201 });
}
