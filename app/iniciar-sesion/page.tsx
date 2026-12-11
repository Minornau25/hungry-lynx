import Link from "next/link";
import AuthForm from "../auth-form";

export default function SignInPage() {
  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="signin-title">
        <Link className="wordmark auth-wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <p className="eyebrow">ACCESO DE EMPLEADOS</p>
        <h1 id="signin-title">Qué bueno verte.</h1>
        <p className="auth-intro">
          Accede al portal de empleados o colaboradores con tu usuario.
        </p>
        <AuthForm mode="signin" />
        <p className="auth-register-link">
          ¿Tienes un código de invitación? <Link href="/registro">Crear cuenta</Link>
        </p>
        <Link className="auth-back" href="/">
          ← Volver a Hungry Lynx
        </Link>
      </section>
    </main>
  );
}
