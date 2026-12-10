"use client";

import { useState } from "react";
import type { FormEvent } from "react";

type ContactFormProps = {
  mode?: "general" | "agreement";
};

export default function ContactForm({ mode = "general" }: ContactFormProps) {
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "general") {
      setSubmitted(true);
      return;
    }

    setMessage("");
    setIsSubmitting(true);
    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const response = await fetch("/api/agreement-proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          localName: formData.get("localName"),
          phone: formData.get("phone"),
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
            : "No se pudo enviar la solicitud. Inténtalo de nuevo.",
        );
        return;
      }

      form.reset();
      setSubmitted(true);
      setMessage("Solicitud enviada. Nos pondremos en contacto contigo.");
    } catch {
      setMessage("No se pudo conectar con el servidor. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      <label htmlFor="contact-name">TU NOMBRE</label>
      <input
        id="contact-name"
        name="name"
        type="text"
        autoComplete="name"
        minLength={2}
        maxLength={80}
        placeholder="¿Cómo te llamas?"
        required
      />
      {mode === "agreement" ? (
        <>
          <label htmlFor="contact-info">NOMBRE DEL LOCAL</label>
          <input
            id="contact-info"
            name="localName"
            type="text"
            minLength={2}
            maxLength={100}
            placeholder="¿Cuál es el nombre de tu local?"
            required
          />
          <label htmlFor="contact-phone">NÚMERO DE TELÉFONO</label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            minLength={5}
            maxLength={50}
            placeholder="¿Cuál es tu número de teléfono?"
            required
          />
          <label htmlFor="contact-details">¿QUÉ COLABORACIÓN TIENES EN MENTE?</label>
          <textarea
            id="contact-details"
            name="details"
            rows={5}
            minLength={10}
            maxLength={1000}
            placeholder="Cuéntanos qué tipo de convenio propones."
            required
          />
        </>
      ) : (
        <>
          <label htmlFor="contact-info">CORREO O TELÉFONO</label>
          <input
            id="contact-info"
            name="contact"
            type="text"
            autoComplete="email"
            placeholder="¿Cómo podemos responderte?"
            required
          />
          <label htmlFor="contact-reason">¿EN QUÉ TE AYUDAMOS?</label>
          <select id="contact-reason" name="reason" defaultValue="pedido">
            <option value="pedido">Quiero hacer un pedido</option>
            <option value="productos">Consultar productos</option>
            <option value="combos">Consultar combos</option>
            <option value="convenio">Proponer un convenio</option>
            <option value="otro">Otra consulta</option>
          </select>
        </>
      )}
      <button
        className="auth-submit"
        type="submit"
        disabled={mode === "agreement" && (isSubmitting || submitted)}
      >
        {mode === "agreement"
          ? isSubmitting
            ? "ENVIANDO…"
            : "ENVIAR SOLICITUD"
          : "ENVIAR CONSULTA"}
      </button>
      {mode === "agreement" && message && (
        <p className="contact-form-status" role={submitted ? "status" : "alert"}>
          {message}
        </p>
      )}
      {mode === "general" && submitted && (
        <p className="contact-form-status" role="status">
          Este formulario todavía no envía mensajes. Falta conectar el canal de
          contacto de Hungry Lynx.
        </p>
      )}
    </form>
  );
}
