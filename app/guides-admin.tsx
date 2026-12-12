"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import styles from "./guides-admin.module.css";
import { subscribeToPortalRefresh } from "./lib/portal-realtime";
import {
  initialGuides,
  isGuideList,
  isSafeGuideUrl,
  type Guide,
  type GuideBlock,
} from "./guide-content";

type RequestResult = { error?: string; items?: unknown };

function newBlock(type: GuideBlock["type"]): GuideBlock {
  const id = `block-${crypto.randomUUID()}`;
  if (type === "heading") return { id, type, text: "", level: 2 };
  if (type === "paragraph") return { id, type, text: "" };
  if (type === "list") return { id, type, items: [""] };
  if (type === "image") return { id, type, url: "", alt: "" };
  return { id, type, text: "", url: "" };
}

function GuideContent({ guide }: { guide: Guide }) {
  return (
    <article className={styles.preview}>
      <h2>{guide.title}</h2>
      {guide.blocks.map((block) => {
        if (block.type === "heading") {
          return block.level === 2
            ? <h3 key={block.id}>{block.text}</h3>
            : <h4 key={block.id}>{block.text}</h4>;
        }
        if (block.type === "paragraph") return <p key={block.id}>{block.text}</p>;
        if (block.type === "list") {
          return (
            <ul key={block.id}>
              {block.items.filter((item) => item.trim()).map((item, index) => (
                <li key={`${block.id}-${index}`}>{item}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "image") {
          return isSafeGuideUrl(block.url, false)
            ? <figure key={block.id}>
              <Image alt={block.alt} height={800} loading="lazy" src={block.url} unoptimized width={1200} />
            </figure>
            : null;
        }
        return isSafeGuideUrl(block.url)
          ? <p key={block.id}><a href={block.url} rel="noreferrer" target="_blank">{block.text || block.url}</a></p>
          : null;
      })}
    </article>
  );
}

export function EmployeeGuides() {
  const [guides, setGuides] = useState<Guide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadGuides = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/portal/guides", { cache: "no-store" });
      const result = await response.json() as RequestResult;
      if (!response.ok) {
        setError(result.error ?? "No se pudieron cargar las guías.");
        setGuides([]);
      } else if (!isGuideList(result.items)) {
        setError("Las guías recibidas tienen un formato no válido. Contacta con administración.");
        setGuides([]);
      } else {
        setGuides(result.items.filter((guide) => guide.published));
      }
    } catch (requestError) {
      console.error("[employee-guides] Could not load guides:", requestError);
      setError("No se pudo conectar con las guías. Inténtalo de nuevo.");
      setGuides([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGuides();
  }, [loadGuides]);

  useEffect(() => subscribeToPortalRefresh((resource) => {
    if (resource === "guides") void loadGuides();
  }), [loadGuides]);

  return (
    <section className={`employee-module-card employee-module-card-wide ${styles.library}`} id="employee-documents">
      <div className="employee-module-title">
        <div>
          <p className="eyebrow">BIBLIOTECA INTERNA</p>
          <h3>Normativa y guías</h3>
          <p>Documentación vigente compartida por el equipo.</p>
        </div>
      </div>
      {loading ? <p role="status">Cargando guías…</p> : error ? (
        <div className={`${styles.message} ${styles.error}`} role="alert">
          <p>{error}</p>
          <button className="employee-button" onClick={() => void loadGuides()} type="button">Reintentar</button>
        </div>
      ) : guides.length ? (
        <div className={styles.libraryList}>
          {guides.map((guide) => (
            <article className={styles.libraryEntry} key={guide.id}>
              <GuideContent guide={guide} />
            </article>
          ))}
        </div>
      ) : (
        <p className="employee-empty">Todavía no hay guías publicadas.</p>
      )}
    </section>
  );
}

export function GuidesAdmin() {
  const [guides, setGuides] = useState<Guide[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState("");
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const selectedGuide = guides.find((guide) => guide.id === selectedId) ?? guides[0];

  const loadGuides = useCallback(async () => {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/content?key=guides", { cache: "no-store" });
      const result = await response.json() as RequestResult;
      if (!response.ok) {
        setGuides([]);
        setError(result.error ?? "No se pudieron cargar las guías.");
      } else if (!Array.isArray(result.items)) {
        setGuides([]);
        setError("La respuesta de guías tiene un formato no válido.");
      } else if (!isGuideList(result.items)) {
        setGuides([]);
        setError("El contenido de guías guardado no es válido. No se ha cargado para evitar sobrescribirlo.");
      } else {
        const items = result.items.length ? result.items : initialGuides;
        setGuides(items);
        setSelectedId(items[0]?.id ?? "");
      }
    } catch (requestError) {
      console.error("[guides-admin] Could not load guides:", requestError);
      setGuides([]);
      setError("No se pudo conectar con la administración de guías.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGuides();
  }, [loadGuides]);

  function updateGuide(id: string, update: (guide: Guide) => Guide) {
    setGuides((current) => current.map((guide) => guide.id === id ? update(guide) : guide));
    setMessage("");
  }

  function updateBlock(guide: Guide, blockId: string, update: (block: GuideBlock) => GuideBlock) {
    updateGuide(guide.id, (current) => ({
      ...current,
      blocks: current.blocks.map((block) => block.id === blockId ? update(block) : block),
    }));
  }

  function addBlock(guide: Guide, type: GuideBlock["type"]) {
    updateGuide(guide.id, (current) => ({ ...current, blocks: [...current.blocks, newBlock(type)] }));
  }

  function removeBlock(guide: Guide, blockId: string) {
    updateGuide(guide.id, (current) => ({
      ...current,
      blocks: current.blocks.filter((block) => block.id !== blockId),
    }));
  }

  function moveBlock(guide: Guide, index: number, offset: -1 | 1) {
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= guide.blocks.length) return;
    updateGuide(guide.id, (current) => {
      const blocks = [...current.blocks];
      [blocks[index], blocks[nextIndex]] = [blocks[nextIndex], blocks[index]];
      return { ...current, blocks };
    });
  }

  async function uploadImage(guide: Guide, blockId: string, file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) ||
      file.size > 5 * 1024 * 1024) {
      setError("La imagen debe ser JPG, PNG, WebP o GIF y pesar como máximo 5 MB.");
      return;
    }
    setUploadingId(blockId);
    setError("");
    const formData = new FormData();
    formData.set("file", file);
    try {
      const response = await fetch("/api/admin/media", { method: "POST", body: formData });
      const result = await response.json() as { url?: unknown; error?: string };
      if (!response.ok || !isSafeGuideUrl(result.url, false)) {
        setError(result.error ?? "No se recibió una dirección de imagen válida.");
        return;
      }
      updateBlock(guide, blockId, (block) =>
        block.type === "image" ? { ...block, url: result.url as string } : block);
      setMessage("Imagen subida. Guarda los cambios para publicarla.");
    } catch (requestError) {
      console.error("[guides-admin] Image upload failed:", requestError);
      setError("No se pudo subir la imagen.");
    } finally {
      setUploadingId("");
    }
  }

  async function saveGuides() {
    if (!isGuideList(guides)) {
      setError("Revisa los bloques: falta algún título o hay un enlace o imagen no válido.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "guides", items: guides }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "No se pudieron guardar las guías.");
        return;
      }
      setMessage("Guías guardadas correctamente.");
    } catch (requestError) {
      console.error("[guides-admin] Could not save guides:", requestError);
      setError("No se pudo conectar con la administración de guías.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.editor}>
      <div className={styles.heading}>
        <div>
          <p className="eyebrow">CONTENIDO DEL PORTAL</p>
          <h3>Editor de guías</h3>
          <p>Organiza el contenido en bloques y previsualiza los cambios antes de guardarlos.</p>
        </div>
        <button className="employee-button" disabled={saving || loading || !guides.length} onClick={() => void saveGuides()} type="button">
          {saving ? "Guardando…" : "Guardar todas las guías"}
        </button>
      </div>
      {error && <p className={`${styles.message} ${styles.error}`} role="alert">{error}</p>}
      {message && <p className={`${styles.message} ${styles.success}`} role="status">{message}</p>}
      {loading ? <p role="status">Cargando guías…</p> : (
        <div className={styles.layout}>
          <nav className={styles.selector} aria-label="Seleccionar guía">
            {guides.map((guide) => (
              <button
                aria-pressed={guide.id === selectedGuide?.id}
                className={guide.id === selectedGuide?.id ? styles.selected : ""}
                key={guide.id}
                onClick={() => { setSelectedId(guide.id); setPreview(false); }}
                type="button"
              >
                {guide.title || "Guía sin título"}
                <small className={guide.published ? styles.published : styles.draft}>
                  {guide.published ? "Publicada" : "Borrador"}
                </small>
              </button>
            ))}
          </nav>
          {!selectedGuide ? <p>No hay guías disponibles.</p> : (
            <div className={styles.main}>
              <div className={styles.controls}>
                <label className={styles.field}>
                  Título de la guía
                  <input
                    maxLength={200}
                    onChange={(event) => updateGuide(selectedGuide.id, (guide) => ({ ...guide, title: event.target.value }))}
                    value={selectedGuide.title}
                  />
                </label>
                <label className={styles.publishToggle}>
                  <input
                    checked={selectedGuide.published}
                    onChange={(event) => updateGuide(selectedGuide.id, (guide) => ({ ...guide, published: event.target.checked }))}
                    type="checkbox"
                  />
                  Publicar en el portal de empleados
                </label>
              </div>
              <div className={styles.toolbar}>
                <strong>Bloques</strong>
                <button aria-pressed={preview} className="employee-button" onClick={() => setPreview(!preview)} type="button">
                  {preview ? "Volver al editor" : "Vista previa"}
                </button>
              </div>
              {preview ? <GuideContent guide={selectedGuide} /> : (
                <>
                  <ol className={styles.blocks}>
                    {selectedGuide.blocks.map((block, index) => (
                      <li className={styles.block} key={block.id}>
                        <div className={styles.blockTopline}>
                          <label>
                            Tipo de bloque
                            <select
                              onChange={(event) => {
                                const nextType = event.target.value as GuideBlock["type"];
                                updateBlock(selectedGuide, block.id, (previous) => ({
                                  ...newBlock(nextType),
                                  id: previous.id,
                                }));
                              }}
                              value={block.type}
                            >
                              <option value="heading">Encabezado</option>
                              <option value="paragraph">Párrafo</option>
                              <option value="list">Lista</option>
                              <option value="image">Imagen</option>
                              <option value="link">Enlace</option>
                            </select>
                          </label>
                          {block.type === "heading" && (
                            <label>
                              Nivel
                              <select
                                onChange={(event) => updateBlock(selectedGuide, block.id, (item) =>
                                  item.type === "heading" ? { ...item, level: Number(event.target.value) as 2 | 3 } : item)}
                                value={block.level}
                              >
                                <option value={2}>H2</option><option value={3}>H3</option>
                              </select>
                            </label>
                          )}
                          <div className={styles.blockActions}>
                            <button aria-label={`Subir bloque ${index + 1}`} disabled={index === 0} onClick={() => moveBlock(selectedGuide, index, -1)} type="button">↑</button>
                            <button aria-label={`Bajar bloque ${index + 1}`} disabled={index === selectedGuide.blocks.length - 1} onClick={() => moveBlock(selectedGuide, index, 1)} type="button">↓</button>
                            <button aria-label={`Eliminar bloque ${index + 1}`} onClick={() => removeBlock(selectedGuide, block.id)} type="button">Eliminar</button>
                          </div>
                        </div>
                        {block.type === "heading" && (
                          <label className={styles.field}>Texto del encabezado
                            <input maxLength={10_000} onChange={(event) => updateBlock(selectedGuide, block.id, (item) =>
                              item.type === "heading" ? { ...item, text: event.target.value } : item)} value={block.text} />
                          </label>
                        )}
                        {block.type === "paragraph" && (
                          <label className={styles.field}>Texto
                            <textarea maxLength={10_000} onChange={(event) => updateBlock(selectedGuide, block.id, (item) =>
                              item.type === "paragraph" ? { ...item, text: event.target.value } : item)} rows={4} value={block.text} />
                          </label>
                        )}
                        {block.type === "list" && (
                          <label className={styles.field}>Un elemento por línea
                            <textarea maxLength={50_000} onChange={(event) => updateBlock(selectedGuide, block.id, (item) =>
                              item.type === "list" ? { ...item, items: event.target.value.split("\n") } : item)} rows={5} value={block.items.join("\n")} />
                          </label>
                        )}
                        {block.type === "image" && (
                          <>
                            <label className={styles.field}>Texto alternativo
                              <input maxLength={1_000} onChange={(event) => updateBlock(selectedGuide, block.id, (item) =>
                                item.type === "image" ? { ...item, alt: event.target.value } : item)} value={block.alt} />
                            </label>
                            <label className={styles.field}>Dirección de imagen
                              <input maxLength={2_048} onChange={(event) => updateBlock(selectedGuide, block.id, (item) =>
                                item.type === "image" ? { ...item, url: event.target.value } : item)} value={block.url} />
                            </label>
                            <label className={styles.upload}>
                              <span>{uploadingId === block.id ? "Subiendo imagen…" : "Subir imagen"}</span>
                              <input accept="image/jpeg,image/png,image/webp,image/gif" disabled={Boolean(uploadingId)} onChange={(event) => void uploadImage(selectedGuide, block.id, event.target.files?.[0])} type="file" />
                            </label>
                          </>
                        )}
                        {block.type === "link" && (
                          <>
                            <label className={styles.field}>Texto del enlace
                              <input maxLength={1_000} onChange={(event) => updateBlock(selectedGuide, block.id, (item) =>
                                item.type === "link" ? { ...item, text: event.target.value } : item)} value={block.text} />
                            </label>
                            <label className={styles.field}>Dirección web (https://, ruta local o mailto:)
                              <input maxLength={2_048} onChange={(event) => updateBlock(selectedGuide, block.id, (item) =>
                                item.type === "link" ? { ...item, url: event.target.value } : item)} value={block.url} />
                            </label>
                          </>
                        )}
                      </li>
                    ))}
                  </ol>
                  <div className={styles.addBlock}>
                    <label htmlFor="guide-block-type">Añadir bloque</label>
                    <select id="guide-block-type" defaultValue="paragraph" onChange={(event) => {
                      addBlock(selectedGuide, event.target.value as GuideBlock["type"]);
                      event.currentTarget.value = "paragraph";
                    }}>
                      <option value="paragraph">Párrafo</option>
                      <option value="heading">Encabezado</option>
                      <option value="list">Lista</option>
                      <option value="image">Imagen</option>
                      <option value="link">Enlace</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
