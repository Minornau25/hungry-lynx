"use client";

import Link from "next/link";
import { useState } from "react";
import AuthForm from "../../auth-form";

export default function UpdatePasswordPage() {
  const [completed, setCompleted] = useState(false);

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="new-password-title">
        <Link className="wordmark auth-wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <p className="eyebrow">RECUPERAR ACCESO</p>
        <h1 id="new-password-title">
          {completed ? "Contraseña modificada." : "Elige una contraseña nueva."}
        </h1>
        {!completed && (
          <p className="auth-intro">
            El enlace de Discord es de un solo uso. Tu contraseña debe tener al
            menos 12 caracteres.
          </p>
        )}
        <AuthForm mode="reset" onSuccess={() => setCompleted(true)} />
      </section>
    </main>
  );
}
