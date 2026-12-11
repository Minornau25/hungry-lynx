import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";

type WebsiteEntry = { id: string };

const loadWebsiteValue = unstable_cache(
  async (key: string) => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      console.error("[website-content] Supabase public environment is missing; using bundled content.");
      return null;
    }

    try {
      const supabase = createClient(url, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await supabase
        .from("website_content")
        .select("value")
        .eq("key", key)
        .maybeSingle();

      if (error) {
        console.error(
          `[website-content] Could not read "${key}" from Supabase; using bundled content:`,
          error.message,
        );
        return null;
      }
      return data?.value ?? null;
    } catch (error) {
      console.error(
        `[website-content] Supabase request failed for "${key}"; using bundled content:`,
        error instanceof Error ? error.message : "Unknown content read error",
      );
      return null;
    }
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
      Object.entries(entry).filter(
        ([field, image]) => field !== "image" || typeof image === "string",
      ),
    );
    if (!original) return editableEntry as T;
    return { ...original, ...editableEntry } as T;
  });
}
