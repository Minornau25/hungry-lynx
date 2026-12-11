export type AdminContentItem = Record<string, unknown> & { id: string };

export async function fetchAdminContent(key: string) {
  const response = await fetch(`/api/admin/content?key=${encodeURIComponent(key)}`, {
    cache: "no-store",
  });
  const result = await response.json() as { items?: AdminContentItem[]; error?: string };
  if (!response.ok || !Array.isArray(result.items)) {
    throw new Error(result.error ?? "No se pudo cargar el contenido.");
  }
  return result.items;
}

export async function replaceAdminContent(key: string, items: AdminContentItem[]) {
  const response = await fetch("/api/admin/content", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, items }),
  });
  const result = await response.json() as { error?: string };
  if (!response.ok) throw new Error(result.error ?? "No se pudieron guardar los cambios.");
}

export async function uploadAdminImage(file: File) {
  const data = new FormData();
  data.set("file", file);
  const response = await fetch("/api/admin/media", { method: "POST", body: data });
  const result = await response.json() as { url?: string; error?: string };
  if (!response.ok || !result.url) {
    throw new Error(result.error ?? "No se pudo subir la imagen.");
  }
  return result.url;
}
