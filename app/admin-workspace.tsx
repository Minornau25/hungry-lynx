"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

const resources = [
  { id: "employees", label: "Empleados" },
  { id: "punches", label: "Fichajes" },
  { id: "announcements", label: "Anuncios" },
  { id: "suggestions", label: "Sugerencias" },
  { id: "fridge", label: "Consumos de nevera" },
  { id: "settlements", label: "Liquidaciones de nevera" },
  { id: "rascas", label: "Rascas" },
  { id: "invitations", label: "Invitaciones" },
  { id: "website", label: "Contenido web" },
  { id: "settings", label: "Configuración" },
  { id: "audit", label: "Registro de auditoría" },
];

type AdminRecord = Record<string, unknown>;

function getRecordLabel(record: AdminRecord) {
  const label = record.display_name ?? record.title ?? record.buyer_name ??
    record.username ?? record.discord_user_id ?? record.employee_id ?? record.key ?? record.id;
  return typeof label === "string" ? label : "Registro";
}

export default function AdminWorkspace() {
  const [resource, setResource] = useState("employees");
  const [records, setRecords] = useState<AdminRecord[]>([]);
  const [selected, setSelected] = useState(0);
  const [editor, setEditor] = useState("");
  const [newKey, setNewKey] = useState("");
  const [invitationCode, setInvitationCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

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

  async function addWebsiteList() {
    const key = newKey.trim();
    if (!/^[a-z][a-z0-9_-]{1,60}$/.test(key)) {
      setError("La clave debe empezar por una letra y contener solo letras, números, guiones o guiones bajos.");
      return;
    }
    const saved = await sendAction({ action: "save-website-content", key, value: [] });
    if (saved) setNewKey("");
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
    const record = records[selected];
    if (!record) return;
    if (!window.confirm("¿Quieres borrar o cancelar este registro? Esta acción no se puede deshacer.")) return;
    if (resource === "invitations") {
      if (typeof record.admin_id !== "string") return;
      await sendAction({ action: "delete-invitation", invitationId: record.admin_id });
      return;
    }
    if (!["punches", "announcements", "suggestions", "fridge", "settlements", "rascas"].includes(resource)) {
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
    const record = records[selected];
    if (!record || typeof record.employee_id !== "string") return;
    await sendAction({ action: "clock-out", employeeId: record.employee_id });
  }

  const selectedRecord = records[selected];
  const isOpenPunch = resource === "punches" && selectedRecord?.clock_out === null;
  const isUsedInvitation = resource === "invitations" && selectedRecord?.used_at !== null;

  return (
    <section className="employee-workspace admin-workspace" aria-labelledby="admin-title">
      <div className="admin-heading">
        <div>
          <p className="eyebrow">ACCESO DE GESTIÓN WEB</p>
          <h2 id="admin-title">Administración del portal</h2>
          <p>Gestiona contenido, registros, servicio y accesos. Las acciones quedan auditadas.</p>
        </div>
        <label>
          Área
          <select value={resource} onChange={(event) => setResource(event.target.value)}>
            {resources.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>

      {message && <p className="employee-notice" role="status">{message}</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}

      {resource === "website" && (
        <div className="admin-new-content">
          <label htmlFor="website-content-key">Añadir colección de contenido</label>
          <input
            id="website-content-key"
            value={newKey}
            onChange={(event) => setNewKey(event.target.value)}
            placeholder="por ejemplo: products"
          />
          <button className="employee-button" disabled={busy} onClick={() => void addWebsiteList()} type="button">
            Crear colección vacía
          </button>
        </div>
      )}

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

      <div className="admin-record-layout">
        <div className="admin-record-list" aria-label="Registros">
          {loading && <p className="employee-empty">Cargando…</p>}
          {!loading && !records.length && <p className="employee-empty">No hay registros en esta área.</p>}
          {records.map((record, index) => (
            <button
              className={`admin-record-option${index === selected ? " is-active" : ""}`}
              key={String(record.id ?? record.admin_id ?? record.key ?? record.discord_user_id ?? index)}
              onClick={() => chooseRecord(index)}
              type="button"
            >
              <strong>{getRecordLabel(record)}</strong>
              <span>{String(record.id ?? record.admin_id ?? record.key ?? record.employee_id ?? record.discord_user_id ?? "")}</span>
            </button>
          ))}
        </div>

        <div className="admin-record-editor">
          {selectedRecord && resource !== "audit" ? (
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
                {((resource === "invitations" && selectedRecord.used_at === null) || ["punches", "announcements", "suggestions", "fridge", "settlements", "rascas"].includes(resource)) && (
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
    </section>
  );
}
