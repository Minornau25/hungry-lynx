import { createSupabaseAdmin } from "./supabase-admin";
import { unstable_cache } from "next/cache";

type WebsiteEntry = { id: string };

const loadWebsiteValue = unstable_cache(
  async (key: string) => {
    const { data, error } = await createSupabaseAdmin()
      .from("website_content")
      .select("value")
      .eq("key", key)
      .maybeSingle();

    if (error) throw new Error(`Could not read website content "${key}": ${error.message}`);
    return data?.value ?? null;
  },
  ["website-content"],
  { revalidate: 300, tags: ["website-content"] },
);

export async function getWebsiteList<T extends WebsiteEntry>(
  key: string,
  fallback: T[],
  isValidEntry: (value: unknown) => value is WebsiteEntry,
) {
  const value = await loadWebsiteValue(key);
  if (value === null) return fallback;
  if (!Array.isArray(value) || !value.every(isValidEntry)) {
    throw new Error(`Website content "${key}" has an invalid format.`);
  }

  return value.map((entry) => {
    const original = fallback.find((item) => item.id === entry.id);
    const editableEntry = Object.fromEntries(
      Object.entries(entry).filter(([field]) => field !== "image"),
    );
    if (!original) return editableEntry as T;
    return { ...original, ...editableEntry } as T;
  });
}
