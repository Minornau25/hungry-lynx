import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/app/lib/profile";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import { isGuideList } from "@/app/guide-content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET() {
  try {
    const profile = await getCurrentProfile();
    if (!profile) return errorResponse("Inicia sesión para acceder al portal.", 401);
    if (!profile.portal_access_enabled || profile.role !== "employee") {
      return errorResponse("Este contenido solo está disponible para empleados autorizados.", 403);
    }

    const { data, error } = await createSupabaseAdmin()
      .from("website_content")
      .select("value")
      .eq("key", "guides")
      .maybeSingle();
    if (error) throw new Error(`Could not read employee guides: ${error.message}`);

    const items: unknown = data?.value ?? [];
    if (!isGuideList(items)) {
      console.error("[employee-guides] Stored guide content is invalid.");
      return errorResponse("El contenido de guías guardado no tiene un formato válido.", 503);
    }
    return NextResponse.json(
      { items: items.filter((guide) => guide.published) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error(
      "[employee-guides] Read failed:",
      error instanceof Error ? error.message : "Unknown employee guide error",
    );
    return errorResponse("No se pudieron cargar las guías.", 503);
  }
}
