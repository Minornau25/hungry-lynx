"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import AdminFridgeReport from "./admin-fridge-report";
import { CatalogAdmin } from "./catalog-admin";
import { GuidesAdmin } from "./guides-admin";
import { PartnersAdmin } from "./partners-admin";

const managementResources = [
  { id: "fridge-report", label: "Registro de la nevera" },
  { id: "catalog", label: "Productos y combos" },
  { id: "partners", label: "Convenios" },
  { id: "guides", label: "Guías" },
];

const recordResources = [
  { id: "announcements", label: "Anuncios" },
  { id: "suggestions", label: "Sugerencias" },
  { id: "punches", label: "Fichajes" },
  { id: "rascas", label: "Rascas" },
  { id: "invitations", label: "Invitaciones" },
  { id: "servicePurchases", label: "Compras SAMS y SAPD" },
  { id: "settings", label: "Configuración" },
  { id: "audit", label: "Registro de auditoría" },
];

const specializedResources = new Set([
  "fridge-report",
  "catalog",
  "partners",
  "guides",
]);

type AdminRecord = Record<string, unknown>;

function getRecordLabel(record: AdminRecord) {
  const label = record.display_name ?? record.title ?? record.buyer_name ??
    record.username ?? record.discord_user_id ?? record.employee_id ?? record.key ?? record.id;
  return typeof label === "string" ? label : "Registro";
}

export default function AdminWorkspace() {
  const [resource, setResource] = useState("fridge-report");
  const [records, setRecords] = useState<AdminRecord[]>([]);
  const [selected, setSelected] = useState(0);
  const [editor, setEditor] = useState("");
  const [invitationCode, setInvitationCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [punchSearch, setPunchSearch] = useState("");
  const [punchFilter, setPunchFilter] = useState("all");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (resource !== "punches" || !records.some((record) => record.clock_out === null)) return;
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, [records, resource]);

  const loadRecords = useCallback(async (nextResource = resource) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/portal?resource=${encodeURIComponent(nextResource)}`, {
        cache: "no-store",
      });
      const result = await response.json() as { records?: AdminRecord[]; error?: string };
      if (!response.ok || !Array.isArray(result.records)) {
        setError(result.error ?? "No se pudieron cargar los datos.");
        setRecords([]);
        setEditor("");
        return;
      }
      setRecords(result.records);
      setSelected(0);
      setEditor(result.records.length ? JSON.stringify(result.records[0], null, 2) : "");
    } catch (requestError) {
      console.error("[admin-workspace] Could not load records:", requestError);
      setError("No se pudo conectar con la administración.");
    } finally {
      setLoading(false);
    }
  }, [resource]);

  useEffect(() => {
    if (specializedResources.has(resource)) {
      setRecords([]);
      setEditor("");
      setError("");
      setMessage("");
      return;
    }
    void loadRecords(resource);
  }, [loadRecords, resource]);

  function chooseRecord(index: number) {
    setSelected(index);
    setEditor(JSON.stringify(records[index], null, 2));
    setMessage("");
  }

  async function sendAction(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "No se pudo completar la operación.");
        return false;
      }
      setMessage("Cambios guardados.");
      await loadRecords(resource);
      return true;
    } catch (requestError) {
      console.error("[admin-workspace] Admin action failed:", requestError);
      setError("No se pudo conectar con la administración.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveRecord() {
    let values: AdminRecord;
    try {
      values = JSON.parse(editor) as AdminRecord;
    } catch {
      setError("El contenido debe ser JSON válido.");
      return;
    }

    if (resource === "website") {
      if (!Array.isArray(values.value) || typeof values.key !== "string") {
        setError("El contenido web debe incluir una clave y un valor JSON en forma de lista.");
        return;
      }
      await sendAction({ action: "save-website-content", key: values.key, value: values.value });
      return;
    }
    if (resource === "settings") {
      if (typeof values.clock_in_enabled !== "boolean") {
        setError("La configuración requiere clock_in_enabled en true o false.");
        return;
      }
      await sendAction({ action: "set-service", enabled: values.clock_in_enabled });
      return;
    }
    const recordId = typeof values.id === "string" ? values.id : values.admin_id;
    const settlementId = resource === "settlements"
      ? `${String(values.location_id)}:${String(values.employee_id)}:${String(values.week_start)}`
      : undefined;
    const targetId = settlementId ?? recordId;
    if (typeof targetId !== "string") {
      setError("El registro debe conservar su identificador.");
      return;
    }
    await sendAction({
      action: "save-record",
      resource,
      id: targetId,
      values,
    });
  }

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setBusy(true);
    setError("");
    setMessage("");
    setInvitationCode("");
    try {
      const response = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discordUserId: formData.get("discordUserId"),
          role: formData.get("role"),
          displayName: formData.get("displayName"),
          locationName: formData.get("locationName"),
          expiresInDays: Number(formData.get("expiresInDays")),
        }),
      });
      const result = await response.json() as { code?: string; error?: string };
      if (!response.ok || !result.code) {
        setError(result.error ?? "No se pudo crear la invitación.");
        return;
      }
      setInvitationCode(result.code);
      setMessage("Invitación creada. Copia el código ahora; no se volverá a mostrar.");
      form.reset();
      await loadRecords(resource);
    } catch (requestError) {
      console.error("[admin-workspace] Invitation creation failed:", requestError);
      setError("No se pudo conectar con la administración.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelected() {
    const record = records[resource === "punches" ? selectedPunchIndex : selected];
    if (!record) return;
    if (!window.confirm("¿Quieres borrar o cancelar este registro? Esta acción no se puede deshacer.")) return;
    if (resource === "invitations") {
      if (typeof record.admin_id !== "string") return;
      await sendAction({ action: "delete-invitation", invitationId: record.admin_id });
      return;
    }
    if (!["punches", "announcements", "suggestions", "rascas", "servicePurchases"].includes(resource)) {
      setError("Este recurso no permite borrar desde esta pantalla.");
      return;
    }
    const recordId = resource === "settlements"
      ? `${String(record.location_id)}:${String(record.employee_id)}:${String(record.week_start)}`
      : record.id;
    if (typeof recordId !== "string") {
      setError("El registro seleccionado no tiene un identificador válido.");
      return;
    }
    await sendAction({ action: "delete-record", resource, id: recordId });
  }

  async function forceClockOut() {
    const record = records[selectedPunchIndex];
    if (!record || typeof record.employee_id !== "string") return;
    await sendAction({ action: "clock-out", employeeId: record.employee_id });
  }

  const openPunchCount = records.filter((record) => record.clock_out === null).length;
  const filteredPunches = resource === "punches"
    ? records.filter((record) => {
      const isOpen = record.clock_out === null;
      const employeeName = String(record.employee_name ?? "");
      const username = String(record.employee_username ?? "");
      const matchesSearch = `${employeeName} ${username}`.toLocaleLowerCase("es").includes(punchSearch.trim().toLocaleLowerCase("es"));
      return matchesSearch && (
        punchFilter === "all" ||
        (punchFilter === "open" && isOpen) ||
        (punchFilter === "closed" && !isOpen)
      );
    })
    : [];
  const selectedPunchIndex = filteredPunches.some((record) => record === records[selected])
    ? selected
    : records.indexOf(filteredPunches[0]);
  const selectedRecord = records[resource === "punches" ? selectedPunchIndex : selected];
  const isOpenPunch = resource === "punches" && selectedRecord?.clock_out === null;
  const isUsedInvitation = resource === "invitations" && selectedRecord?.used_at !== null;

  function formatPunchDate(value: unknown) {
    if (typeof value !== "string") return "Hora no disponible";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Hora no disponible";
    return new Intl.DateTimeFormat("es-ES", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  }

  function formatElapsed(value: unknown, endValue?: unknown) {
    if (typeof value !== "string") return "—";
    const startedAt = new Date(value).getTime();
    if (Number.isNaN(startedAt)) return "—";
    const endedAt = typeof endValue === "string" ? new Date(endValue).getTime() : now;
    if (Number.isNaN(endedAt)) return "—";
    const totalMinutes = Math.max(0, Math.floor((endedAt - startedAt) / 60_000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours ? `${hours} h ${minutes} min` : `${minutes} min`;
  }

  return (
    <section className="employee-workspace admin-workspace" aria-labelledby="admin-title">
      <div className="admin-heading">
        <div>
          <p className="eyebrow">GESTIÓN DEL PORTAL</p>
          <h2 id="admin-title">Administración del portal</h2>
          <p>Administra la web y consulta los registros del equipo. Las acciones quedan auditadas.</p>
        </div>
        <label>
          Menú
          <select value={resource} onChange={(event) => setResource(event.target.value)}>
            <optgroup label="Gestión de la web">
              {managementResources.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </optgroup>
            <optgroup label="Registros y herramientas">
              {recordResources.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </optgroup>
          </select>
        </label>
      </div>

      {specializedResources.has(resource) ? (
        resource === "fridge-report" ? (
          <AdminFridgeReport />
        ) : resource === "catalog" ? (
          <CatalogAdmin />
        ) : resource === "partners" ? (
          <PartnersAdmin />
        ) : (
          <GuidesAdmin />
        )
      ) : (
        <>
          {message && <p className="employee-notice" role="status">{message}</p>}
          {error && <p className="admin-error" role="alert">{error}</p>}

          {resource === "invitations" && (
            <form className="admin-invitation-form" onSubmit={(event) => void createInvitation(event)}>
              <label>Discord ID<input name="discordUserId" inputMode="numeric" pattern="[0-9]{17,20}" required /></label>
              <label>Nombre completo<input name="displayName" minLength={2} maxLength={80} required /></label>
              <label>Tipo de cuenta
                <select name="role" defaultValue="employee">
                  <option value="employee">Empleado</option>
                  <option value="collaborator">Colaborador</option>
                </select>
              </label>
              <label>Local (colaborador)<input name="locationName" minLength={2} maxLength={60} /></label>
              <label>Caduca en días<input name="expiresInDays" type="number" min={1} max={30} defaultValue={7} required /></label>
              <button className="employee-button" disabled={busy} type="submit">Crear invitación</button>
            </form>
          )}
          {invitationCode && (
            <p className="admin-invitation-code" role="status">
              Código de invitación (copiar ahora): <code>{invitationCode}</code>
            </p>
          )}

          {resource === "punches" && (
            <div className="admin-punch-dashboard">
              <div className="admin-punch-summary" aria-live="polite">
                <div>
                  <span className="admin-punch-summary-indicator is-open" />
                  <strong>{openPunchCount}</strong>
                  <span>En curso</span>
                </div>
                <div>
                  <strong>{records.length - openPunchCount}</strong>
                  <span>Finalizados</span>
                </div>
                <div>
                  <strong>{records.length}</strong>
                  <span>Fichajes recientes</span>
                </div>
              </div>
              <div className="admin-punch-controls">
                <label>
                  Buscar trabajador
                  <input
                    type="search"
                    placeholder="Nombre o usuario"
                    value={punchSearch}
                    onChange={(event) => setPunchSearch(event.target.value)}
                  />
                </label>
                <label>
                  Mostrar
                  <select value={punchFilter} onChange={(event) => setPunchFilter(event.target.value)}>
                    <option value="all">Todos los fichajes</option>
                    <option value="open">En curso</option>
                    <option value="closed">Finalizados</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          <div className="admin-record-layout">
            <div className={`admin-record-list${resource === "punches" ? " is-punch-list" : ""}`} aria-label={resource === "punches" ? "Fichajes" : "Registros"}>
              {loading && <p className="employee-empty">Cargando…</p>}
              {!loading && !records.length && <p className="employee-empty">No hay registros en esta área.</p>}
              {!loading && resource === "punches" && !filteredPunches.length && records.length > 0 && (
                <p className="employee-empty">No hay fichajes que coincidan con la búsqueda y el filtro.</p>
              )}
              {(resource === "punches" ? filteredPunches : records).map((record) => {
                const index = records.indexOf(record);
                return (
                <button
                  className={`admin-record-option${index === (resource === "punches" ? selectedPunchIndex : selected) ? " is-active" : ""}${resource === "punches" ? " is-punch-option" : ""}`}
                  key={String(record.id ?? record.admin_id ?? record.key ?? record.discord_user_id ?? index)}
                  onClick={() => chooseRecord(index)}
                  type="button"
                >
                  {resource === "punches" ? (
                    <>
                      <span className={`admin-punch-status${record.clock_out === null ? " is-open" : ""}`}>
                        {record.clock_out === null ? "En curso" : "Finalizado"}
                      </span>
                      <strong>{String(record.employee_name ?? "Empleado")}</strong>
                      <span className="admin-punch-option-time">Entrada · {formatPunchDate(record.clock_in)}</span>
                      {record.clock_out === null
                        ? <span className="admin-punch-option-duration">Lleva {formatElapsed(record.clock_in)}</span>
                        : <span className="admin-punch-option-time">Salida · {formatPunchDate(record.clock_out)}</span>}
                    </>
                  ) : (
                    <>
                      <strong>{getRecordLabel(record)}</strong>
                      <span>{String(record.id ?? record.admin_id ?? record.key ?? record.employee_id ?? record.discord_user_id ?? "")}</span>
                    </>
                  )}
                </button>
                );
              })}
            </div>

            <div className="admin-record-editor">
              {selectedRecord && resource === "punches" ? (
                <div className="admin-punch-detail">
                  <div className="admin-punch-detail-heading">
                    <div>
                      <p className="eyebrow">DETALLE DEL FICHAJE</p>
                      <h3>{String(selectedRecord.employee_name ?? "Empleado")}</h3>
                      <p>{String(selectedRecord.employee_username ?? "")}</p>
                    </div>
                    <span className={`admin-punch-status${isOpenPunch ? " is-open" : ""}`}>
                      {isOpenPunch ? "En curso" : "Finalizado"}
                    </span>
                  </div>
                  <dl className="admin-punch-times">
                    <div><dt>Hora de entrada</dt><dd>{formatPunchDate(selectedRecord.clock_in)}</dd></div>
                    <div><dt>Hora de salida</dt><dd>{selectedRecord.clock_out ? formatPunchDate(selectedRecord.clock_out) : "Todavía fichando"}</dd></div>
                    <div><dt>Tiempo fichado</dt><dd>{formatElapsed(selectedRecord.clock_in, isOpenPunch ? undefined : selectedRecord.clock_out)}{isOpenPunch ? " (en curso)" : ""}</dd></div>
                  </dl>
                  <p className="admin-punch-location">Local: {String(selectedRecord.location_id ?? "No indicado")}</p>
                  <div className="admin-actions">
                    {isOpenPunch && (
                      <button className="employee-button employee-button-secondary" disabled={busy} onClick={() => void forceClockOut()} type="button">
                        Cerrar fichaje y parar servicio
                      </button>
                    )}
                    <button className="admin-delete-button" disabled={busy} onClick={() => void deleteSelected()} type="button">
                      Borrar registro
                    </button>
                  </div>
                </div>
              ) : selectedRecord && resource !== "audit" ? (
                <>
                  <label htmlFor="admin-record-json">Datos del registro (JSON)</label>
                  <textarea
                    id="admin-record-json"
                    rows={18}
                    spellCheck={false}
                    value={editor}
                    readOnly={isUsedInvitation}
                    onChange={(event) => setEditor(event.target.value)}
                  />
                  <div className="admin-actions">
                    <button className="employee-button" disabled={busy || isUsedInvitation || resource === "audit"} onClick={() => void saveRecord()} type="button">
                      Guardar cambios
                    </button>
                    {isOpenPunch && (
                      <button className="employee-button employee-button-secondary" disabled={busy} onClick={() => void forceClockOut()} type="button">
                        Cerrar fichaje y parar servicio
                      </button>
                    )}
                    {((resource === "invitations" && selectedRecord.used_at === null) || ["punches", "announcements", "suggestions", "rascas", "servicePurchases"].includes(resource)) && (
                      <button className="admin-delete-button" disabled={busy} onClick={() => void deleteSelected()} type="button">
                        {resource === "invitations" ? "Cancelar invitación pendiente" : "Borrar registro"}
                      </button>
                    )}
                  </div>
                </>
              ) : resource === "audit" ? (
                <p className="employee-hint">El registro de auditoría es de solo lectura.</p>
              ) : (
                <p className="employee-hint">
                  {resource === "settings"
                    ? "Cuando clock_in_enabled es false, se bloquean nuevas entradas de servicio."
                    : "Selecciona un registro para consultarlo o editarlo."}
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
