import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import type { PortalRefreshResource } from "@/app/lib/portal-refresh-types";

export async function publishPortalRefresh(resource: PortalRefreshResource) {
  try {
    const channel = createSupabaseAdmin().channel("employee-portal", {
      config: { private: true },
    });
    const status = await channel.send({
      type: "broadcast",
      event: "portal-change",
      payload: { resource },
    });
    if (status !== "ok") {
      throw new Error(`Realtime broadcast returned ${status}.`);
    }
  } catch (error) {
    console.error(
      `[portal-realtime] Could not publish "${resource}" refresh:`,
      error instanceof Error ? error.message : "Unknown realtime error",
    );
  }
}
