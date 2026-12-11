import Link from "next/link";
import AuthForm from "../auth-form";

export default async function PasswordRecoveryPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="recovery-title">
        <Link className="wordmark auth-wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <p className="eyebrow">RECUPERAR ACCESO</p>
        <h1 id="recovery-title">¿Olvidaste tu contraseña?</h1>
        <p className="auth-intro">
          Recupera el acceso de forma segura mediante un mensaje privado en Discord.
        </p>
        {error === "enlace" && (
          <p className="auth-message" role="alert">
            El enlace no es válido o ha caducado. Solicita uno nuevo para continuar.
          </p>
        )}
        <AuthForm mode="recover" />
        <Link className="auth-back" href="/iniciar-sesion">
          ← Volver a iniciar sesión
        </Link>
      </section>
    </main>
  );
}
