import { NextResponse } from "next/server";
import { sendCommunityProposalEmbed } from "@/app/lib/discord";
import { consumeRateLimit } from "@/app/lib/rate-limit";
import { readJson } from "@/app/lib/auth";

export const runtime = "nodejs";

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) {
    return NextResponse.json({ error: "La solicitud no tiene un formato válido." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const contact = typeof body.contact === "string" ? body.contact.trim() : "";
  const eventTitle = typeof body.eventTitle === "string" ? body.eventTitle.trim() : "";
  const eventDate = typeof body.eventDate === "string" ? body.eventDate.trim() : "";
  const details = typeof body.details === "string" ? body.details.trim() : "";

  if (
    name.length > 80 ||
    contact.length > 150 ||
    eventTitle.length < 2 ||
    eventTitle.length > 100 ||
    (eventDate !== "" && !isValidDate(eventDate)) ||
    details.length < 10 ||
    details.length > 1000
  ) {
    return NextResponse.json(
      { error: "Revisa los campos: el nombre del evento debe tener 2-100 caracteres y la descripción 10-1000." },
      { status: 400 },
    );
  }

  try {
    if (!(await consumeRateLimit(request, "event-proposal", "public", 3, 3600))) {
      return NextResponse.json(
        { error: "Has enviado varias propuestas. Inténtalo de nuevo más tarde." },
        { status: 429 },
      );
    }

    await sendCommunityProposalEmbed({
      title: "Nueva propuesta de evento",
      color: 0xff0b78,
      fields: [
        { name: "Evento", value: eventTitle },
        { name: "Fecha propuesta", value: eventDate || "Sin fecha definida", inline: true },
        { name: "Propuesto por", value: name || "No indicado", inline: true },
        { name: "Contacto", value: contact || "No indicado", inline: true },
        { name: "Descripción", value: details },
      ],
      footer: { text: "Hungry Lynx · Propuestas de eventos" },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      "[event-proposals] Could not submit proposal:",
      error instanceof Error ? error.message : "Unknown event proposal error",
    );
    return NextResponse.json(
      { error: "No se pudo enviar la propuesta ahora. Inténtalo de nuevo más tarde." },
      { status: 503 },
    );
  }

  return NextResponse.json({ ok: true });
}
