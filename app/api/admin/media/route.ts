import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import {
  finishWebsiteAdminAudit,
  getWebsiteAdministrator,
  startWebsiteAdminAudit,
} from "@/app/lib/website-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bucket = "website-media";
const maxFileSize = 5 * 1024 * 1024;
const allowedTypes = new Map([
  ["image/jpeg", { extension: "jpg", signature: [0xff, 0xd8, 0xff] }],
  ["image/png", { extension: "png", signature: [0x89, 0x50, 0x4e, 0x47] }],
  ["image/webp", { extension: "webp", signature: [0x52, 0x49, 0x46, 0x46] }],
  ["image/gif", { extension: "gif", signature: [0x47, 0x49, 0x46, 0x38] }],
]);

export async function POST(request: Request) {
  try {
    const auth = await getWebsiteAdministrator();
    if (auth.response) return auth.response;

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Selecciona un archivo de imagen." }, { status: 400 });
    }

    const fileType = allowedTypes.get(file.type);
    if (!fileType || file.size < 1 || file.size > maxFileSize) {
      return NextResponse.json(
        { error: "El archivo debe ser JPG, PNG, WebP o GIF y pesar como máximo 5 MB." },
        { status: 400 },
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const signatureMatches = fileType.signature.every((byte, index) => bytes[index] === byte);
    const webpSignatureMatches = file.type !== "image/webp" ||
      (bytes.subarray(8, 12).toString("ascii") === "WEBP");
    if (!signatureMatches || !webpSignatureMatches) {
      return NextResponse.json({ error: "El contenido del archivo no coincide con su formato." }, { status: 400 });
    }

    const objectPath = `${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${fileType.extension}`;
    const auditId = await startWebsiteAdminAudit(
      auth.profile.id,
      "upload-website-media",
      objectPath,
      { content_type: file.type, size: file.size },
    );

    const admin = createSupabaseAdmin();
    const { error } = await admin.storage.from(bucket).upload(objectPath, bytes, {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) {
      await finishWebsiteAdminAudit(auditId, "failed");
      console.error("[website-admin] Media upload failed:", error.message);
      return NextResponse.json({ error: "No se pudo subir la imagen." }, { status: 503 });
    }

    const { data } = admin.storage.from(bucket).getPublicUrl(objectPath);
    await finishWebsiteAdminAudit(auditId, "completed");
    return NextResponse.json({ url: data.publicUrl }, { status: 201 });
  } catch (error) {
    console.error(
      "[website-admin] Media upload failed:",
      error instanceof Error ? error.message : "Unknown media upload error",
    );
    return NextResponse.json({ error: "No se pudo subir la imagen." }, { status: 503 });
  }
}
