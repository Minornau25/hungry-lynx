"use client";

import { useState } from "react";
import type { FormEvent } from "react";

export default function SuggestionForm() {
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
      const response = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          contact: formData.get("contact"),
          suggestion: formData.get("suggestion"),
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
            : "No se pudo enviar la sugerencia. Inténtalo de nuevo.",
        );
        return;
      }

      form.reset();
      setIsComplete(true);
      setMessage("Sugerencia enviada. ¡Gracias por ayudarnos a mejorar!");
    } catch {
      setMessage("No se pudo conectar con el servidor. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="proposal-form" onSubmit={handleSubmit}>
      <label htmlFor="suggestion-name">TU NOMBRE (OPCIONAL)</label>
      <input id="suggestion-name" name="name" type="text" maxLength={80} />
      <label htmlFor="suggestion-contact">CORREO O TELÉFONO (OPCIONAL)</label>
      <input id="suggestion-contact" name="contact" type="text" maxLength={150} />
      <label htmlFor="suggestion-details">TU SUGERENCIA</label>
      <textarea
        id="suggestion-details"
        name="suggestion"
        rows={5}
        minLength={10}
        maxLength={1000}
        required
      />
      <button className="auth-submit" type="submit" disabled={isSubmitting || isComplete}>
        {isSubmitting ? "ENVIANDO…" : "ENVIAR SUGERENCIA"}
      </button>
      {message && (
        <p className="contact-form-status" role={isComplete ? "status" : "alert"}>
          {message}
        </p>
      )}
    </form>
  );
}
