"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  fetchAdminContent,
  replaceAdminContent,
  uploadAdminImage,
  type AdminContentItem,
} from "@/app/lib/admin-content-client";
import styles from "@/app/admin-content.module.css";

type CatalogKind = "products" | "combos";
type CatalogItem = AdminContentItem & {
  category?: string;
  name: string;
  description: string;
  price: string;
  icon: string;
  image?: string;
};

const categories = ["Comida", "Bebida", "Coleccionables", "Otros"];

function isCatalogItem(value: AdminContentItem): value is CatalogItem {
  return typeof value.name === "string" &&
    typeof value.description === "string" &&
    typeof value.price === "string" &&
    typeof value.icon === "string";
}

function emptyCatalogItem(kind: CatalogKind): CatalogItem {
  return kind === "products"
    ? {
        id: `producto-${crypto.randomUUID()}`,
        category: "Comida",
        name: "",
        description: "",
        price: "",
        icon: "🥪",
        image: "",
        rarity: null,
      }
    : {
        id: `combo-${crypto.randomUUID()}`,
        name: "",
        description: "",
        price: "",
        icon: "🍔",
        image: "",
      };
}

function CatalogCard({
  item,
  kind,
  onEdit,
  onDelete,
}: {
  item: CatalogItem;
  kind: CatalogKind;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <article className={`menu-card ${styles.card}`}>
      <div className="menu-product-art">
        {item.image ? (
          <Image src={item.image} alt="" fill sizes="(max-width: 760px) 100vw, 33vw" unoptimized />
        ) : (
          <span aria-hidden="true">{item.icon}</span>
        )}
      </div>
      <div className="menu-product-info">
        <span className="menu-product-category">{kind === "products" ? item.category : "Combo"}</span>
        <div className="menu-product-heading">
          <h3>{item.name}</h3>
          <span className="menu-product-price">{item.price}</span>
        </div>
        <p>{item.description}</p>
        <div className="admin-actions">
          <button className="employee-button employee-button-secondary" onClick={onEdit} type="button">
            Editar
          </button>
          <button className="admin-delete-button" onClick={onDelete} type="button">
            Eliminar
          </button>
        </div>
      </div>
    </article>
  );
}

export function CatalogAdmin() {
  const [kind, setKind] = useState<CatalogKind>("products");
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadItems = useCallback(async (key: CatalogKind) => {
    setLoading(true);
    setError("");
    try {
      const loaded = await fetchAdminContent(key);
      if (!loaded.every(isCatalogItem)) throw new Error("El catálogo guardado tiene un formato no válido.");
      setItems(loaded);
    } catch (loadError) {
      setItems([]);
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el catálogo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems(kind);
  }, [kind, loadItems]);

  const categoryOptions = useMemo(
    () => [...new Set([...categories, ...items.map((item) => item.category).filter(
      (category): category is string => Boolean(category),
    )])],
    [items],
  );

  function updateEditing(field: keyof CatalogItem, value: string) {
    setEditing((current) => current ? { ...current, [field]: value } : current);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() || !editing.description.trim() ||
      !/^\$?\s*\d+(?:\.\d{1,2})?$/.test(editing.price.trim())) {
      setError("Indica un nombre, una descripción y un precio válido (por ejemplo, $60.00).");
      return;
    }
    if (kind === "products" && !editing.category?.trim()) {
      setError("Selecciona la categoría del producto.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    const savedItem = {
      ...editing,
      name: editing.name.trim(),
      description: editing.description.trim(),
      price: editing.price.trim(),
    };
    const nextItems = items.some((item) => item.id === savedItem.id)
      ? items.map((item) => item.id === savedItem.id ? savedItem : item)
      : [...items, savedItem];
    try {
      await replaceAdminContent(kind, nextItems);
      setItems(nextItems);
      setEditing(null);
      setMessage("Cambios guardados.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudieron guardar los cambios.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteItem(item: CatalogItem) {
    if (!window.confirm(`¿Eliminar «${item.name}» del catálogo?`)) return;
    setBusy(true);
    setError("");
    setMessage("");
    const nextItems = items.filter((entry) => entry.id !== item.id);
    try {
      await replaceAdminContent(kind, nextItems);
      setItems(nextItems);
      if (editing?.id === item.id) setEditing(null);
      setMessage("Elemento eliminado.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "No se pudo eliminar el elemento.");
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
      setMessage("Imagen subida. Guarda el elemento para publicar el cambio.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "No se pudo subir la imagen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`employee-workspace admin-workspace ${styles.section}`} aria-labelledby="catalog-admin-title">
      <div className={styles.heading}>
        <div>
          <p className="eyebrow">CONTENIDO DE LA WEB</p>
          <h2 id="catalog-admin-title">Catálogo</h2>
          <p>Administra los productos y combos que aparecen en la web pública.</p>
        </div>
        <div className={styles.tabs} role="group" aria-label="Tipo de catálogo">
          <button
            aria-pressed={kind === "products"}
            className={kind === "products" ? styles.active : ""}
            onClick={() => { setEditing(null); setKind("products"); }}
            type="button"
          >
            Productos
          </button>
          <button
            aria-pressed={kind === "combos"}
            className={kind === "combos" ? styles.active : ""}
            onClick={() => { setEditing(null); setKind("combos"); }}
            type="button"
          >
            Combos
          </button>
        </div>
      </div>

      {message && <p className="employee-notice" role="status">{message}</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}

      {!editing && (
        <button
          className={`employee-button ${styles.add}`}
          disabled={loading || busy}
          onClick={() => { setError(""); setEditing(emptyCatalogItem(kind)); }}
          type="button"
        >
          <span aria-hidden="true">＋</span> Añadir {kind === "products" ? "producto" : "combo"}
        </button>
      )}

      {editing && (
        <form className={styles.form} onSubmit={(event) => void submit(event)}>
          <h3>{items.some((item) => item.id === editing.id) ? "Editar elemento" : "Nuevo elemento"}</h3>
          <div className={styles.fields}>
            {kind === "products" && (
              <label>
                Categoría
                <select
                  required
                  value={editing.category ?? ""}
                  onChange={(event) => updateEditing("category", event.target.value)}
                >
                  {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </label>
            )}
            <label>
              Nombre
              <input
                autoComplete="off"
                maxLength={100}
                required
                value={editing.name}
                onChange={(event) => updateEditing("name", event.target.value)}
              />
            </label>
            <label>
              Precio
              <input
                inputMode="decimal"
                maxLength={24}
                placeholder="$60.00"
                required
                value={editing.price}
                onChange={(event) => updateEditing("price", event.target.value)}
              />
            </label>
            <label className={styles.description}>
              Descripción
              <textarea
                maxLength={500}
                required
                rows={3}
                value={editing.description}
                onChange={(event) => updateEditing("description", event.target.value)}
              />
            </label>
            <label className={styles.image}>
              Imagen
              <input
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(event) => void uploadImage(event.currentTarget.files?.[0])}
                type="file"
              />
              {editing.image && (
                <>
                  <span className={styles.preview}>
                    <Image src={editing.image} alt="Vista previa de la imagen" fill sizes="120px" unoptimized />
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
              {busy ? "Guardando…" : "Guardar elemento"}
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

      <div className={`menu-grid ${styles.grid}`} aria-live="polite">
        {loading && <p className="employee-loading">Cargando catálogo…</p>}
        {!loading && items.map((item) => (
          <CatalogCard
            key={item.id}
            item={item}
            kind={kind}
            onEdit={() => { setError(""); setMessage(""); setEditing({ ...item }); }}
            onDelete={() => void deleteItem(item)}
          />
        ))}
        {!loading && !items.length && <p className="employee-empty">No hay elementos en este catálogo.</p>}
      </div>
    </section>
  );
}
