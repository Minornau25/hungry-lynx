"use client";

import { useState } from "react";
import type { FormEvent } from "react";

type ContactFormProps = {
  mode?: "general" | "agreement";
};

export default function ContactForm({ mode = "general" }: ContactFormProps) {
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      {mode === "agreement" && (
        <p className="contact-form-inactive" role="status">
          El formulario está temporalmente inactivo. Todavía no es posible
          enviar solicitudes de convenio.
        </p>
      )}
      <label htmlFor="contact-name">TU NOMBRE</label>
      <input
        id="contact-name"
        name="name"
        type="text"
        autoComplete="name"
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
            placeholder="¿Cuál es el nombre de tu local?"
            required
          />
          <label htmlFor="contact-phone">NÚMERO DE TELÉFONO</label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="¿Cuál es tu número de teléfono?"
            required
          />
          <label htmlFor="contact-reason">¿EN QUÉ TE AYUDAMOS?</label>
          <input
            id="contact-reason"
            name="reason"
            type="text"
            value="Crear convenio"
            disabled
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
      <button className="auth-submit" type="submit" disabled={mode === "agreement"}>
        {mode === "agreement" ? "ENVÍO TEMPORALMENTE INACTIVO" : "ENVIAR CONSULTA"}
      </button>
      {submitted && (
        <p className="contact-form-status" role="status">
          Este formulario todavía no envía mensajes. Falta conectar el canal de
          contacto de Hungry Lynx.
        </p>
      )}
    </form>
  );
}
