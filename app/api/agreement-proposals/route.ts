import { NextResponse } from "next/server";
import { readJson } from "@/app/lib/auth";
import { sendCommunityProposalEmbed } from "@/app/lib/discord";
import { consumeRateLimit } from "@/app/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) {
    return NextResponse.json({ error: "La solicitud no tiene un formato válido." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const localName = typeof body.localName === "string" ? body.localName.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const details = typeof body.details === "string" ? body.details.trim() : "";

  if (
    name.length < 2 ||
    name.length > 80 ||
    localName.length < 2 ||
    localName.length > 100 ||
    phone.length < 5 ||
    phone.length > 50 ||
    details.length < 10 ||
    details.length > 1000
  ) {
    return NextResponse.json(
      { error: "Revisa los campos y describe la colaboración en 10-1000 caracteres." },
      { status: 400 },
    );
  }

  try {
    if (!(await consumeRateLimit(request, "agreement-proposal", "public", 3, 3600))) {
      return NextResponse.json(
        { error: "Has enviado varias solicitudes. Inténtalo de nuevo más tarde." },
        { status: 429 },
      );
    }

    await sendCommunityProposalEmbed({
      title: "Nueva propuesta de convenio",
      color: 0xff0b78,
      fields: [
        { name: "Nombre", value: name, inline: true },
        { name: "Local", value: localName, inline: true },
        { name: "Teléfono", value: phone, inline: true },
        { name: "Propuesta de colaboración", value: details },
      ],
      footer: { text: "Hungry Lynx · Convenios" },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      "[agreement-proposals] Could not submit proposal:",
      error instanceof Error ? error.message : "Unknown agreement proposal error",
    );
    return NextResponse.json(
      { error: "No se pudo enviar la solicitud ahora. Inténtalo de nuevo más tarde." },
      { status: 503 },
    );
  }

  return NextResponse.json({ ok: true });
}
