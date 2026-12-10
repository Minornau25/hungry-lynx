"use client";

import { useState } from "react";
import type { FormEvent } from "react";

export default function EventProposalForm() {
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const response = await fetch("/api/event-proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          contact: formData.get("contact"),
          eventTitle: formData.get("eventTitle"),
          eventDate: formData.get("eventDate"),
          details: formData.get("details"),
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      const responseData =
        typeof result === "object" && result !== null
          ? (result as { error?: unknown })
          : {};

      if (!response.ok) {
        setMessage(
          typeof responseData.error === "string"
            ? responseData.error
            : "No se pudo enviar la propuesta. Inténtalo de nuevo.",
        );
        return;
      }

      form.reset();
      setIsComplete(true);
      setMessage("Propuesta enviada. ¡Gracias por compartir tu idea!");
    } catch {
      setMessage("No se pudo conectar con el servidor. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="event-proposal-form" onSubmit={handleSubmit}>
      <label htmlFor="event-proposal-name">TU NOMBRE (OPCIONAL)</label>
      <input id="event-proposal-name" name="name" type="text" maxLength={80} />
      <label htmlFor="event-proposal-contact">CORREO O TELÉFONO (OPCIONAL)</label>
      <input id="event-proposal-contact" name="contact" type="text" maxLength={150} />
      <label htmlFor="event-proposal-title">NOMBRE DEL EVENTO</label>
      <input
        id="event-proposal-title"
        name="eventTitle"
        type="text"
        minLength={2}
        maxLength={100}
        required
      />
      <label htmlFor="event-proposal-date">FECHA PROPUESTA (OPCIONAL)</label>
      <input id="event-proposal-date" name="eventDate" type="date" />
      <label htmlFor="event-proposal-details">DESCRIPCIÓN DE LA PROPUESTA</label>
      <textarea
        id="event-proposal-details"
        name="details"
        rows={5}
        minLength={10}
        maxLength={1000}
        required
      />
      <button className="auth-submit" type="submit" disabled={isSubmitting || isComplete}>
        {isSubmitting ? "ENVIANDO…" : "ENVIAR PROPUESTA"}
      </button>
      {message && (
        <p className="contact-form-status" role={isComplete ? "status" : "alert"}>
          {message}
        </p>
      )}
    </form>
  );
}
