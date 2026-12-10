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
  const contact = typeof body.contact === "string" ? body.contact.trim() : "";
  const suggestion = typeof body.suggestion === "string" ? body.suggestion.trim() : "";

  if (name.length > 80 || contact.length > 150 || suggestion.length < 10 || suggestion.length > 1000) {
    return NextResponse.json(
      { error: "La sugerencia debe tener entre 10 y 1000 caracteres." },
      { status: 400 },
    );
  }

  try {
    if (!(await consumeRateLimit(request, "suggestion", "public", 3, 3600))) {
      return NextResponse.json(
        { error: "Has enviado varias sugerencias. Inténtalo de nuevo más tarde." },
        { status: 429 },
      );
    }

    await sendCommunityProposalEmbed({
      title: "Nueva sugerencia",
      color: 0x22d3ee,
      fields: [
        { name: "Sugerencia", value: suggestion },
        { name: "Propuesto por", value: name || "No indicado", inline: true },
        { name: "Contacto", value: contact || "No indicado", inline: true },
      ],
      footer: { text: "Hungry Lynx · Sugerencias" },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      "[suggestions] Could not submit suggestion:",
      error instanceof Error ? error.message : "Unknown suggestion error",
    );
    return NextResponse.json(
      { error: "No se pudo enviar la sugerencia ahora. Inténtalo de nuevo más tarde." },
      { status: 503 },
    );
  }

  return NextResponse.json({ ok: true });
}
