"use client";

import { useState } from "react";
import type { FormEvent } from "react";

export default function ContactForm() {
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      <label htmlFor="contact-name">TU NOMBRE</label>
      <input
        id="contact-name"
        name="name"
        type="text"
        autoComplete="name"
        placeholder="¿Cómo te llamas?"
        required
      />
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
      <button className="auth-submit" type="submit">
        ENVIAR CONSULTA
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
