import Link from "next/link";
import AuthForm from "../auth-form";

export default function RegisterPage() {
  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="register-title">
        <Link className="wordmark auth-wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <p className="eyebrow">ALTA CON INVITACIÓN</p>
        <h1 id="register-title">Crear cuenta.</h1>
        <p className="auth-intro">
          El código asigna automáticamente tu portal y lo vincula al Discord
          indicado por el administrador.
        </p>
        <AuthForm mode="register" />
        <Link className="auth-back" href="/iniciar-sesion">
          ← Volver a iniciar sesión
        </Link>
      </section>
    </main>
  );
}
