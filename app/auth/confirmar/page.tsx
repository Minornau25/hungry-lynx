import Link from "next/link";

export default async function ConfirmRecoveryLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string }>;
}) {
  const { token_hash: tokenHash } = await searchParams;

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="confirm-recovery-title">
        <Link className="wordmark auth-wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <p className="eyebrow">RECUPERAR ACCESO</p>
        <h1 id="confirm-recovery-title">Confirma tu enlace.</h1>
        <p className="auth-intro">
          {tokenHash
            ? "Pulsa el botón para verificar el enlace y elegir una contraseña nueva."
            : "No se encontró un enlace de recuperación válido. Solicita uno nuevo para continuar."}
        </p>
        {tokenHash ? (
          <form className="auth-form" action="/auth/confirm" method="post">
            <input type="hidden" name="token_hash" value={tokenHash} />
            <button className="auth-submit" type="submit">
              CONTINUAR
            </button>
          </form>
        ) : (
          <Link className="auth-back" href="/recuperar-contrasena">
            Solicitar otro enlace
          </Link>
        )}
      </section>
    </main>
  );
}
