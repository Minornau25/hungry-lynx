"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

export default function PasswordRecoveryPage() {
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="recovery-title">
        <Link className="wordmark auth-wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <p className="eyebrow">RECUPERAR ACCESO</p>
        <h1 id="recovery-title">¿Olvidaste tu contraseña?</h1>
        <p className="auth-intro">
          Escribe el correo de tu cuenta. Te enviaremos las instrucciones para
          crear una nueva contraseña cuando la recuperación esté disponible.
        </p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="email">CORREO ELECTRÓNICO</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="tu@correo.com"
            required
          />
          <button className="auth-submit" type="submit">
            RECUPERAR CONTRASEÑA
          </button>
        </form>
        {submitted && (
          <p className="auth-message" role="status">
            La recuperación de contraseña estará disponible cuando conectemos
            el sistema de cuentas.
          </p>
        )}
        <Link className="auth-back" href="/iniciar-sesion">
          ← Volver a iniciar sesión
        </Link>
      </section>
    </main>
  );
}
