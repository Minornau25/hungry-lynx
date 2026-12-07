import { createHmac } from "node:crypto";
import { createSupabaseAdmin } from "./supabase-admin";

function getRequestAddress(request: Request) {
  return (
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function consumeRateLimit(
  request: Request,
  action: string,
  identity: string,
  limit: number,
  windowSeconds: number,
) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const keyHash = createHmac("sha256", serviceKey)
    .update(`${action}:${getRequestAddress(request)}:${identity}`)
    .digest("hex");
  const { data, error } = await createSupabaseAdmin().rpc("consume_auth_rate_limit", {
    p_key_hash: keyHash,
    p_action: action,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });

  if (error) throw new Error(`Supabase rate limiter failed: ${error.message}`);
  return data === true;
}
