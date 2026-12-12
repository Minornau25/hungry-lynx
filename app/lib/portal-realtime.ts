"use client";

import { createBrowserClient } from "@supabase/ssr";
import {
  isPortalRefreshResource,
  type PortalRefreshResource,
} from "@/app/lib/portal-refresh-types";

export function subscribeToPortalRefresh(
  onRefresh: (resource: PortalRefreshResource) => void,
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    console.error("[portal-realtime] Supabase browser environment is missing.");
    return () => {};
  }

  const supabase = createBrowserClient(url, anonKey);
  const channel = supabase
    .channel("employee-portal", { config: { private: true } })
    .on("broadcast", { event: "portal-change" }, ({ payload }) => {
      if (typeof payload === "object" && payload !== null &&
        "resource" in payload && isPortalRefreshResource(payload.resource)) {
        onRefresh(payload.resource);
      }
    })
    .subscribe((status, error) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.error("[portal-realtime] Could not subscribe to portal updates:", error);
      }
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
