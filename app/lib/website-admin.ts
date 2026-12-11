import { NextResponse } from "next/server";
import type { UserProfile } from "@/app/lib/profile";
import { getCurrentProfile } from "@/app/lib/profile";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";

export async function getWebsiteAdministrator(): Promise<
  { profile: UserProfile; response?: never } | { profile?: never; response: NextResponse }
> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { response: NextResponse.json({ error: "Inicia sesión para continuar." }, { status: 401 }) };
  }
  if (!profile.canManageAllLocations || !profile.portal_access_enabled) {
    return {
      response: NextResponse.json(
        { error: "No tienes permisos para administrar el contenido web." },
        { status: 403 },
      ),
    };
  }
  return { profile };
}

export async function startWebsiteAdminAudit(
  actorId: string,
  action: string,
  recordId: string,
  changes: Record<string, unknown>,
) {
  const { data, error } = await createSupabaseAdmin()
    .from("portal_admin_audit_log")
    .insert({
      actor_id: actorId,
      action,
      resource: "website_content",
      record_id: recordId,
      changes,
      status: "pending",
    })
    .select("id")
    .single();
  if (error) {
    console.error("[website-admin] Could not start audit record:", error.message);
    throw new Error("No se pudo registrar la auditoría de la operación.");
  }
  return data.id as string;
}

export async function finishWebsiteAdminAudit(auditId: string, status: "completed" | "failed") {
  const { error } = await createSupabaseAdmin()
    .from("portal_admin_audit_log")
    .update({ status })
    .eq("id", auditId);
  if (error) {
    console.error("[website-admin] Could not finish audit record:", error.message);
    throw new Error("No se pudo completar el registro de auditoría.");
  }
}

export function isAllowedWebsiteImage(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return false;
  if (value === "") return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return false;
  try {
    const imageUrl = new URL(value);
    const projectUrl = new URL(supabaseUrl);
    const secureProjectOrigin = imageUrl.protocol === "https:" ||
      (imageUrl.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(imageUrl.hostname));
    return secureProjectOrigin &&
      imageUrl.origin === projectUrl.origin &&
      imageUrl.pathname.includes("/storage/v1/object/public/website-media/");
  } catch {
    return false;
  }
}
