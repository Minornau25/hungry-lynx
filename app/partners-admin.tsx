"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  fetchAdminContent,
  replaceAdminContent,
  uploadAdminImage,
  type AdminContentItem,
} from "@/app/lib/admin-content-client";
import styles from "@/app/admin-content.module.css";

type Partner = AdminContentItem & {
  name: string;
  validFrom: string;
  initials: string;
  active: boolean;
  benefit?: string;
  image?: string;
};

function isPartner(value: AdminContentItem): value is Partner {
  return typeof value.name === "string" &&
    typeof value.validFrom === "string" &&
    typeof value.initials === "string" &&
    typeof value.active === "boolean";
}

function newPartner(): Partner {
  return {
    id: `convenio-${crypto.randomUUID()}`,
    name: "",
    validFrom: "",
    initials: "",
    active: true,
    benefit: "",
    image: "",
  };
}

export function PartnersAdmin() {
  const [items, setItems] = useState<Partner[]>([]);
  const [editing, setEditing] = useState<Partner | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const loaded = await fetchAdminContent("partners");
      if (!loaded.every(isPartner)) throw new Error("Los convenios guardados tienen un formato no válido.");
      setItems(loaded);
    } catch (loadError) {
      setItems([]);
      setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los convenios.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  function updateEditing(field: keyof Partner, value: string | boolean) {
    setEditing((current) => current ? { ...current, [field]: value } : current);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() || !editing.validFrom.trim() || !editing.initials.trim()) {
      setError("Completa el nombre, la fecha de vigencia y las iniciales.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    const saved = {
      ...editing,
      name: editing.name.trim(),
      validFrom: editing.validFrom.trim(),
      initials: editing.initials.trim(),
      ...(editing.benefit?.trim() ? { benefit: editing.benefit.trim() } : { benefit: undefined }),
    };
    const nextItems = items.some((item) => item.id === saved.id)
      ? items.map((item) => item.id === saved.id ? saved : item)
      : [...items, saved];
    try {
      await replaceAdminContent("partners", nextItems);
      setItems(nextItems);
      setEditing(null);
      setMessage("Cambios guardados.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudieron guardar los cambios.");
    } finally {
      setBusy(false);
    }
  }

  async function deletePartner(partner: Partner) {
    if (!window.confirm(`¿Eliminar el convenio de «${partner.name}»?`)) return;
    setBusy(true);
    setError("");
    setMessage("");
    const nextItems = items.filter((item) => item.id !== partner.id);
    try {
      await replaceAdminContent("partners", nextItems);
      setItems(nextItems);
      if (editing?.id === partner.id) setEditing(null);
      setMessage("Convenio eliminado.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "No se pudo eliminar el convenio.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadImage(file: File | undefined) {
    if (!file || !editing) return;
    setBusy(true);
    setError("");
    try {
      const image = await uploadAdminImage(file);
      setEditing((current) => current ? { ...current, image } : current);
      setMessage("Imagen subida. Guarda el convenio para publicar el cambio.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "No se pudo subir la imagen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`employee-workspace admin-workspace ${styles.section}`} aria-labelledby="partners-admin-title">
      <div className={styles.heading}>
        <div>
          <p className="eyebrow">CONTENIDO DE LA WEB</p>
          <h2 id="partners-admin-title">Convenios</h2>
          <p>Gestiona los convenios y la información visible en la página pública.</p>
        </div>
      </div>

      {message && <p className="employee-notice" role="status">{message}</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}

      {!editing && (
        <button
          className={`employee-button ${styles.add}`}
          disabled={loading || busy}
          onClick={() => { setError(""); setEditing(newPartner()); }}
          type="button"
        >
          <span aria-hidden="true">＋</span> Añadir convenio
        </button>
      )}

      {editing && (
        <form className={styles.form} onSubmit={(event) => void submit(event)}>
          <h3>{items.some((item) => item.id === editing.id) ? "Editar convenio" : "Nuevo convenio"}</h3>
          <div className={styles.fields}>
            <label>
              Nombre del convenio
              <input
                autoComplete="organization"
                maxLength={100}
                required
                value={editing.name}
                onChange={(event) => updateEditing("name", event.target.value)}
              />
            </label>
            <label>
              Vigente desde
              <input
                maxLength={40}
                placeholder="28/11/2026"
                required
                value={editing.validFrom}
                onChange={(event) => updateEditing("validFrom", event.target.value)}
              />
            </label>
            <label>
              Iniciales o distintivo
              <input
                maxLength={12}
                required
                value={editing.initials}
                onChange={(event) => updateEditing("initials", event.target.value)}
              />
            </label>
            <label className={styles.description}>
              Beneficio (opcional)
              <textarea
                maxLength={500}
                rows={3}
                value={editing.benefit ?? ""}
                onChange={(event) => updateEditing("benefit", event.target.value)}
              />
            </label>
            <label className={styles.checkbox}>
              <input
                checked={editing.active}
                onChange={(event) => updateEditing("active", event.target.checked)}
                type="checkbox"
              />
              Convenio activo
            </label>
            <label className={styles.image}>
              Imagen o logotipo
              <input
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(event) => void uploadImage(event.currentTarget.files?.[0])}
                type="file"
              />
              {editing.image && (
                <>
                  <span className={styles.preview}>
                    <Image src={editing.image} alt="Vista previa del logotipo" fill sizes="120px" unoptimized />
                  </span>
                  <button
                    className={styles.clearImage}
                    onClick={() => updateEditing("image", "")}
                    type="button"
                  >
                    Quitar imagen
                  </button>
                </>
              )}
            </label>
          </div>
          <div className="admin-actions">
            <button className="employee-button" disabled={busy} type="submit">
              {busy ? "Guardando…" : "Guardar convenio"}
            </button>
            <button
              className="employee-button employee-button-secondary"
              disabled={busy}
              onClick={() => setEditing(null)}
              type="button"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className={`agreements-grid ${styles.partnersGrid}`} aria-live="polite">
        {loading && <p className="employee-loading">Cargando convenios…</p>}
        {!loading && items.map((partner) => (
          <article className={`agreement-card ${styles.partnerCard}`} key={partner.id}>
            <div className="agreement-logo">
              {partner.image ? (
                <Image src={partner.image} alt="" fill sizes="92px" unoptimized />
              ) : (
                <span aria-hidden="true">{partner.initials}</span>
              )}
            </div>
            <div className="agreement-info">
              <p className={`agreement-status ${partner.active ? "agreement-status-active" : "agreement-status-inactive"}`}>
                {partner.active ? "Convenio activo" : "Convenio no activo"}
              </p>
              <h3>{partner.name}</h3>
              <p><span>Vigente desde:</span> {partner.validFrom}</p>
              {partner.benefit && <p>{partner.benefit}</p>}
              <div className="admin-actions">
                <button
                  className="employee-button employee-button-secondary"
                  onClick={() => { setError(""); setMessage(""); setEditing({ ...partner }); }}
                  type="button"
                >
                  Editar
                </button>
                <button className="admin-delete-button" onClick={() => void deletePartner(partner)} type="button">
                  Eliminar
                </button>
              </div>
            </div>
          </article>
        ))}
        {!loading && !items.length && <p className="employee-empty">No hay convenios guardados.</p>}
      </div>
    </section>
  );
}
