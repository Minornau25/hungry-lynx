import Link from "next/link";

export default function AccessDeniedPage() {
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">ACCESO RESTRINGIDO</p>
        <h1>Este portal no está asignado a tu cuenta.</h1>
        <p className="auth-intro">Inicia sesión para acceder a tu espacio correcto.</p>
        <Link className="auth-submit auth-button-link" href="/iniciar-sesion">
          IR A INICIAR SESIÓN
        </Link>
      </section>
    </main>
  );
}
