import Link from "next/link";
import { redirect } from "next/navigation";
import type { PortalRole } from "./lib/auth";
import { getCurrentProfile } from "./lib/profile";

export default async function PortalHome({ role }: { role: PortalRole }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/iniciar-sesion");
  if (profile.role !== role) redirect("/acceso-denegado");

  const portalName = role === "employee" ? "empleados" : "colaboradores";

  return (
    <main className="portal-shell">
      <section className="portal-card">
        <Link className="wordmark auth-wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <p className="eyebrow">PORTAL PRIVADO</p>
        <h1>Portal de {portalName}</h1>
        <p className="auth-intro">
          Hola, {profile.username}. Has iniciado sesión como {portalName}.
        </p>
        <p className="portal-placeholder">
          Tu espacio privado está listo. Aquí se añadirán las herramientas y
          contenidos de tu equipo.
        </p>
        <form action="/api/auth/signout" method="post">
          <button className="auth-submit" type="submit">CERRAR SESIÓN</button>
        </form>
        <Link className="auth-back" href="/">← Volver a Hungry Lynx</Link>
      </section>
    </main>
  );
}
