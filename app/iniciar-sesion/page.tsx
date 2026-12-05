"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

export default function SignInPage() {
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="signin-title">
        <Link className="wordmark auth-wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <p className="eyebrow">ACCESO DE CLIENTES</p>
        <h1 id="signin-title">Qué bueno verte.</h1>
        <p className="auth-intro">
          Inicia sesión para continuar con Hungry Lynx.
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
          <label htmlFor="password">CONTRASEÑA</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Escribe tu contraseña"
            required
          />
          <div className="auth-links">
            <Link href="/recuperar-contrasena">¿Olvidaste tu contraseña?</Link>
          </div>
          <button className="auth-submit" type="submit">
            INICIAR SESIÓN
          </button>
        </form>
        {submitted && (
          <p className="auth-message" role="status">
            El acceso estará disponible cuando conectemos el sistema de cuentas.
          </p>
        )}
        <Link className="auth-back" href="/">
          ← Volver a Hungry Lynx
        </Link>
      </section>
    </main>
  );
}
