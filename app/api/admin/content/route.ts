import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import {
  finishWebsiteAdminAudit,
  getWebsiteAdministrator,
  isAllowedWebsiteImage,
  startWebsiteAdminAudit,
} from "@/app/lib/website-admin";
import { isGuideList } from "@/app/guide-content";
import { publishPortalRefresh } from "@/app/lib/portal-broadcast";
import products from "@/app/product-data";
import combos from "@/app/combo-data";
import partners from "@/app/partner-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const contentKeys = ["products", "combos", "partners", "guides"] as const;
type ContentKey = typeof contentKeys[number];
type ContentRecord = Record<string, unknown>;

const defaultContent: Record<ContentKey, ContentRecord[]> = {
  products: products.map(({ id, category, name, description, price, icon, image, rarity }) => ({
    id, category, name, description, price, icon, image: image.src, rarity,
  })),
  combos: combos.map(({ id, name, description, price, icon, image }) => ({
    id, name, description, price, icon, image: image.src,
  })),
  partners: partners.map(({ id, name, validFrom, initials, active, image, benefit }) => ({
    id, name, validFrom, initials, active, image: image.src, ...(benefit ? { benefit } : {}),
  })),
  guides: [],
};

function isRecord(value: unknown): value is ContentRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isContentKey(value: unknown): value is ContentKey {
  return typeof value === "string" && contentKeys.includes(value as ContentKey);
}

function hasTextField(item: ContentRecord, field: string, maxLength: number) {
  return typeof item[field] === "string" &&
    item[field].trim().length > 0 &&
    item[field].length <= maxLength;
}

function isValidPrice(value: unknown) {
  return typeof value === "string" &&
    /^\$?\s*\d+(?:\.\d{1,2})?$/.test(value.trim()) &&
    Number.isFinite(Number(value.replace(/[^\d.]/g, "")));
}

function validContentList(key: ContentKey, value: unknown): value is ContentRecord[] {
  if (key === "guides") return isGuideList(value);
  if (!Array.isArray(value) || value.length > 500) return false;
  const seenIds = new Set<string>();

  return value.every((item) => {
    if (!isRecord(item) || typeof item.id !== "string" ||
      !/^[a-z0-9][a-z0-9_-]{0,80}$/i.test(item.id) || seenIds.has(item.id)) return false;
    seenIds.add(item.id);

    if (key === "products") {
      return hasTextField(item, "category", 60) &&
        hasTextField(item, "name", 100) &&
        hasTextField(item, "description", 500) &&
        isValidPrice(item.price) &&
        hasTextField(item, "icon", 16) &&
        (item.rarity === undefined || item.rarity === null ||
          (isRecord(item.rarity) && typeof item.rarity.label === "string" &&
            typeof item.rarity.color === "string"));
    }

    if (key === "combos") {
      return hasTextField(item, "name", 100) &&
        hasTextField(item, "description", 500) &&
        isValidPrice(item.price) &&
        hasTextField(item, "icon", 16);
    }

    return hasTextField(item, "name", 100) &&
      hasTextField(item, "validFrom", 40) &&
      hasTextField(item, "initials", 12) &&
      typeof item.active === "boolean" &&
      (item.benefit === undefined ||
        (typeof item.benefit === "string" && item.benefit.length <= 500));
  }) && value.every((item) => !isRecord(item) || !("image" in item) ||
    isAllowedWebsiteImage(item.image));
}

function responseError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: Request) {
  try {
    const auth = await getWebsiteAdministrator();
    if (auth.response) return auth.response;

    const key = new URL(request.url).searchParams.get("key");
    if (!isContentKey(key)) return responseError("La colección de contenido no es válida.");

    const { data, error } = await createSupabaseAdmin()
      .from("website_content")
      .select("value")
      .eq("key", key)
      .maybeSingle();
    if (error) throw new Error(`Could not read website content: ${error.message}`);

    const items = data?.value ?? defaultContent[key];
    if (!validContentList(key, items)) {
      console.error(`[website-admin] Stored "${key}" content is invalid.`);
      return responseError("El contenido guardado tiene un formato no válido.", 503);
    }
    return NextResponse.json({ items });
  } catch (error) {
    console.error(
      "[website-admin] Content read failed:",
      error instanceof Error ? error.message : "Unknown content read error",
    );
    return responseError("No se pudo cargar el contenido web.", 503);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getWebsiteAdministrator();
    if (auth.response) return auth.response;

    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || !isContentKey(body.key) ||
      !validContentList(body.key, body.items)) {
      return responseError("La clave o el contenido web no son válidos.");
    }

    const key = body.key;
    const items = body.items;
    const auditId = await startWebsiteAdminAudit(
      auth.profile.id,
      "replace-website-content",
      key,
      { item_count: items.length },
    );
    const { error } = await createSupabaseAdmin()
      .from("website_content")
      .upsert({
        key,
        value: items,
        updated_at: new Date().toISOString(),
        updated_by: auth.profile.id,
      }, { onConflict: "key" });
    if (error) {
      await finishWebsiteAdminAudit(auditId, "failed");
      console.error("[website-admin] Content update failed:", error.message);
      return responseError("No se pudo guardar el contenido web.", 503);
    }

    revalidateTag("website-content");
    await finishWebsiteAdminAudit(auditId, "completed");
    if (key === "products" || key === "combos") {
      await publishPortalRefresh("catalog");
    } else if (key === "partners") {
      await publishPortalRefresh("partners");
    } else if (key === "guides") {
      await publishPortalRefresh("guides");
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(
      "[website-admin] Content update failed:",
      error instanceof Error ? error.message : "Unknown content update error",
    );
    return responseError("No se pudo guardar el contenido web.", 503);
  }
}
