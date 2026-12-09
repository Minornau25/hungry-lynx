import Link from "next/link";
import { redirect } from "next/navigation";
import AdminWorkspace from "../admin-workspace";
import { getCurrentProfile } from "../lib/profile";

export const dynamic = "force-dynamic";

export default async function AdministrationPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/iniciar-sesion");
  if (!profile.canManageAllLocations || !profile.portal_access_enabled) {
    redirect("/acceso-denegado");
  }

  const portalPath = profile.role === "employee" ? "/empleados" : "/colaboradores";

  return (
    <main className="portal-shell">
      <header className="portal-topbar has-admin-nav">
        <div className="portal-brand">
          <Link className="wordmark" href="/" aria-label="Hungry Lynx, inicio">
            HUNGRY <span>LYNX</span>
          </Link>
          <span className="portal-brand-label">ADMINISTRACIÓN</span>
        </div>
        <Link className="portal-admin-shortcut" href={portalPath}>Volver al portal</Link>
        <div className="portal-user">
          <span className="portal-user-name">{profile.display_name ?? profile.username}</span>
          <span className="portal-user-role">GESTIÓN WEB</span>
        </div>
        <form action="/api/auth/signout" method="post">
          <button className="portal-signout" type="submit">Cerrar sesión</button>
        </form>
      </header>
      <div className="portal-content">
        <AdminWorkspace />
      </div>
    </main>
  );
}
