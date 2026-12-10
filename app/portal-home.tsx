import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "./lib/supabase-admin";
import type { PortalRole } from "./lib/auth";
import { canAccessLocation, getCurrentProfile } from "./lib/profile";
import EmployeeWorkspace, { type EmployeePortalSection } from "./employee-workspace";
import EmployeeClockControl from "./employee-clock-control";
import AdminWorkspace from "./admin-workspace";

type PortalHomeProps = {
  role: PortalRole;
  selectedLocationId?: string;
  section?: EmployeePortalSection;
};

const employeeNavigation: {
  label: string;
  path: string;
  section: EmployeePortalSection;
}[] = [
  { label: "Inicio", path: "", section: "home" },
  { label: "Guías", path: "documentos", section: "documents" },
  { label: "Calculadora", path: "calculadora", section: "calculator" },
  { label: "Convenios", path: "convenios", section: "benefits" },
  { label: "Nevera", path: "nevera", section: "fridge" },
  { label: "Rascas", path: "rascas", section: "rascas" },
  { label: "SAMS & SAPD", path: "sams-sapd", section: "sams-sapd" },
  { label: "Administración", path: "/administracion", section: "administration" },
];

export default async function PortalHome({
  role,
  selectedLocationId,
  section = "home",
}: PortalHomeProps) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/iniciar-sesion");
  if (profile.role !== role) redirect("/acceso-denegado");
  if (!profile.portal_access_enabled) redirect("/acceso-denegado");
  if (section === "administration" && !profile.canManageAllLocations) {
    redirect("/acceso-denegado");
  }

  const selectedLocation = profile.accessibleLocations.find(
    (location) =>
      selectedLocationId &&
      canAccessLocation(profile, location.id) &&
      location.id === selectedLocationId,
  );
  const showAllLocations = profile.canManageAllLocations && !selectedLocation;
  const activeLocation = showAllLocations ? null : selectedLocation ?? profile.accessibleLocations[0];
  const admin = createSupabaseAdmin();
  const collaboratorCounts = new Map<string, number>();
  let localCollaborators: { id: string; username: string }[] = [];

  if (role !== "employee" && showAllLocations) {
    const { data: collaborators, error } = await admin
      .from("profiles")
      .select("location_id")
      .eq("role", "collaborator");

    if (error) {
      throw new Error(`Could not read collaborator counts: ${error.message}`);
    }

    for (const collaborator of collaborators ?? []) {
      if (collaborator.location_id) {
        collaboratorCounts.set(
          collaborator.location_id,
          (collaboratorCounts.get(collaborator.location_id) ?? 0) + 1,
        );
      }
    }
  } else if (role !== "employee" && activeLocation) {
    const { count, error } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "collaborator")
      .eq("location_id", activeLocation.id);

    if (error) {
      throw new Error(`Could not read local collaborator count: ${error.message}`);
    }
    collaboratorCounts.set(activeLocation.id, count ?? 0);

    if (profile.canManageAllLocations) {
      const { data: collaborators, error: collaboratorsError } = await admin
        .from("profiles")
        .select("id, username")
        .eq("role", "collaborator")
        .eq("location_id", activeLocation.id)
        .order("created_at", { ascending: false });

      if (collaboratorsError) {
        throw new Error(`Could not read local collaborators: ${collaboratorsError.message}`);
      }
      localCollaborators = collaborators ?? [];
    }
  }

  const collaboratorsTotal = Array.from(collaboratorCounts.values()).reduce(
    (total, count) => total + count,
    0,
  );
  const portalLabel = role === "employee" ? "EMPLEADOS" : "COLABORADORES";
  const locationLabel = showAllLocations
    ? "Todos los locales"
    : activeLocation?.name ?? "Local pendiente de asignación";
  const scopeDescription = profile.canManageAllLocations
    ? "Tienes acceso de directiva para supervisar los locales de colaboradores."
    : `Tu cuenta y la actividad de tu equipo están vinculadas a ${locationLabel}.`;
  let initialOpenPunch: { clock_in: string } | null = null;
  let lastClockOut: string | null = null;

  if (role === "employee" && profile.location_id) {
    const [openPunchResult, lastClockOutResult] = await Promise.all([
      admin
        .from("employee_time_entries")
        .select("clock_in")
        .eq("employee_id", profile.id)
        .eq("location_id", profile.location_id)
        .is("clock_out", null)
        .maybeSingle(),
      admin
        .from("employee_time_entries")
        .select("clock_out")
        .eq("employee_id", profile.id)
        .eq("location_id", profile.location_id)
        .not("clock_out", "is", null)
        .order("clock_out", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (openPunchResult.error) {
      throw new Error(`Could not read the open employee time entry: ${openPunchResult.error.message}`);
    }
    if (lastClockOutResult.error) {
      throw new Error(`Could not read the last employee clock-out: ${lastClockOutResult.error.message}`);
    }
    initialOpenPunch = openPunchResult.data;
    lastClockOut = lastClockOutResult.data?.clock_out ?? null;
  }

  return (
    <main className="portal-shell">
      <header className={`portal-topbar${role === "employee" ? " has-employee-nav" : profile.canManageAllLocations ? " has-admin-nav" : ""}`}>
        <div className="portal-brand">
          <Link className="wordmark" href="/" aria-label="Hungry Lynx, inicio">
            HUNGRY <span>LYNX</span>
          </Link>
          <span className="portal-brand-label">PORTAL PRIVADO</span>
        </div>
        {role === "employee" && (
          <nav className="portal-page-nav" aria-label="Navegación del portal">
            {employeeNavigation
              .filter((item) => item.section !== "administration" || profile.canManageAllLocations)
              .map((item) => {
                const pathname = item.path.startsWith("/")
                  ? item.path
                  : item.path
                    ? `/empleados/${item.path}`
                    : "/empleados";
                const href = selectedLocationId
                  ? `${pathname}?local=${encodeURIComponent(selectedLocationId)}`
                  : pathname;
                return (
                  <Link
                    aria-current={section === item.section ? "page" : undefined}
                    href={href}
                    key={item.section}
                  >
                    {item.label}
                  </Link>
                );
              })}
          </nav>
        )}
        {role !== "employee" && profile.canManageAllLocations && (
          <Link className="portal-admin-shortcut" href="/administracion">Administración</Link>
        )}
        <div className="portal-user">
          <span className="portal-user-name">{profile.display_name ?? profile.username}</span>
          <span className="portal-user-role">
            {profile.canManageAllLocations ? "DIRECTIVA" : role === "employee" ? "EMPLEADO" : "COLABORADOR"}
          </span>
        </div>
        <form action="/api/auth/signout" method="post">
          <button className="portal-signout" type="submit">Cerrar sesión</button>
        </form>
      </header>

      <div className="portal-content">
        <section className={`portal-hero${role === "employee" ? " portal-hero-employee" : ""}`}>
          <div className="portal-hero-content">
            <p className="eyebrow">PORTAL DE {portalLabel}</p>
            {role === "employee" ? (
              <h1>Hola, {profile.display_name ?? profile.username}.</h1>
            ) : (
              <h1>
                {showAllLocations
                  ? `Hola, ${profile.display_name ?? profile.username}.`
                  : `Bienvenido a ${locationLabel}.`}
              </h1>
            )}
            {role === "employee" && profile.location_id ? (
              <div className="portal-employee-service-row">
                <EmployeeClockControl
                  initialOpenPunch={initialOpenPunch}
                  initialNow={Date.now()}
                  lastClockOut={lastClockOut}
                />
                <Link className="portal-clock-consult-link" href="/empleados/fichajes">
                  Consultar fichajes
                </Link>
              </div>
            ) : (
              <p>{scopeDescription}</p>
            )}
            {role === "employee" && !profile.location_id && (
              <Link className="portal-clock-consult-link" href="/empleados/fichajes">
                Consultar fichajes
              </Link>
            )}
          </div>
          {role !== "employee" && (
            <div className="portal-location-badge">
              <span>VISTA ACTUAL</span>
              <strong>{locationLabel}</strong>
            </div>
          )}
        </section>

        {role === "employee" && section === "administration"
          ? <AdminWorkspace />
          : role === "employee" && <EmployeeWorkspace section={section} />}

        {role !== "employee" && <>
        <section className="portal-stat-grid" aria-label="Resumen del portal">
          <article className="portal-stat-card">
            <span>Colaboradores</span>
            <strong>{collaboratorsTotal}</strong>
            <small>
              {showAllLocations ? "En todos los locales" : "Asociados a este local"}
            </small>
          </article>
          <article className="portal-stat-card">
            <span>Local asignado</span>
            <strong className="portal-stat-name">{profile.location_name ?? "Pendiente"}</strong>
            <small>Acceso de colaborador</small>
          </article>
          <article className="portal-stat-card">
            <span>Alcance</span>
            <strong className="portal-stat-name">
              {profile.canManageAllLocations ? "Todos los locales" : "Local propio"}
            </strong>
            <small>
              {profile.canManageAllLocations ? "Acceso de directiva" : "Datos separados por local"}
            </small>
          </article>
        </section>

        {profile.canManageAllLocations ? (
          <section className="portal-panel">
            <div className="portal-panel-heading">
              <div>
                <p className="eyebrow">VISTA DE DIRECTIVA</p>
                <h2>Locales de colaboradores</h2>
                <p>Consulta el resumen de cada local sin cambiar la asignación de tu cuenta.</p>
              </div>
              {selectedLocation && (
                <Link className="portal-all-locations" href="/empleados">
                  Ver todos los locales
                </Link>
              )}
            </div>
            <div className="portal-location-grid">
              {profile.accessibleLocations.map((location) => (
                <Link
                  className={`portal-location-card${location.id === selectedLocation?.id ? " is-active" : ""}`}
                  href={`/empleados?local=${encodeURIComponent(location.id)}`}
                  key={location.id}
                >
                  <span className="portal-location-card-label">LOCAL</span>
                  <strong>{location.name}</strong>
                  <span className="portal-location-card-count">
                    {collaboratorCounts.get(location.id) ?? 0} colaboradores
                  </span>
                  <span className="portal-location-card-link">Abrir resumen <span aria-hidden="true">→</span></span>
                </Link>
              ))}
            </div>
            {selectedLocation && (
              <div className="portal-team-list">
                <div className="portal-team-heading">
                  <div>
                    <p className="eyebrow">EQUIPO DEL LOCAL</p>
                    <h3>Colaboradores de {selectedLocation.name}</h3>
                  </div>
                  <span>{collaboratorCounts.get(selectedLocation.id) ?? 0} cuentas</span>
                </div>
                {localCollaborators.length > 0 ? (
                  <div className="portal-table-scroll">
                    <table className="portal-team-table">
                      <thead>
                        <tr>
                          <th>Usuario</th>
                          <th>Acceso</th>
                        </tr>
                      </thead>
                      <tbody>
                        {localCollaborators.map((collaborator) => (
                          <tr key={collaborator.id}>
                            <td>{collaborator.username}</td>
                            <td><span className="portal-member-status">Activo</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="portal-empty-state">Todavía no hay cuentas de colaboradores en este local.</p>
                )}
              </div>
            )}
          </section>
        ) : (
          <section className="portal-panel">
            <div className="portal-panel-heading">
              <div>
                <p className="eyebrow">TU ESPACIO</p>
                <h2>{activeLocation?.name ?? "Local pendiente de asignación"}</h2>
                <p>
                  {activeLocation
                    ? "La información y las operaciones del portal se mantienen asociadas a este local."
                    : "Pide a la directiva una invitación con un local asignado para acceder al espacio de trabajo."}
                </p>
              </div>
              <span className="portal-scope-badge">
                {profile.location_id ? "ACCESO ACTIVO" : "SIN LOCAL"}
              </span>
            </div>
            {activeLocation && (
              <div className="portal-local-summary">
                <div>
                  <span>CUENTAS DE COLABORADOR</span>
                  <strong>{collaboratorCounts.get(activeLocation.id) ?? 0}</strong>
                </div>
                <p>
                  Tu acceso está limitado a este local. Los datos de otros locales permanecen separados.
                </p>
              </div>
            )}
          </section>
        )}
        </>}

        <footer className="portal-footer">
          <span>Hungry Lynx · Espacio de trabajo privado</span>
          <Link href="/">Volver a la web principal <span aria-hidden="true">↗</span></Link>
        </footer>
      </div>
    </main>
  );
}
