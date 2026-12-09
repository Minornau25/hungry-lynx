import { createSupabaseAdmin } from "./supabase-admin";
import { createSupabaseServer } from "./supabase-server";
import type { PortalRole } from "./auth";

const webManagementRoleId = "1579715984887910431";

export type PortalLocation = {
  id: string;
  name: string;
};

export type UserProfile = {
  id: string;
  username: string;
  display_name: string | null;
  role: PortalRole;
  discord_user_id: string;
  location_id: string | null;
  portal_access_enabled: boolean;
  location_name: string | null;
  canManageAllLocations: boolean;
  accessibleLocations: PortalLocation[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function hasGlobalManagementRole(discordUserId: string) {
  const botToken = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID;
  const configuredRoleIds = (process.env.DISCORD_GLOBAL_MANAGER_ROLE_IDS ?? "")
    .split(",")
    .map((roleId) => roleId.trim())
    .filter(Boolean);
  const managerRoleIds = new Set([webManagementRoleId, ...configuredRoleIds]);

  if (!botToken || !guildId) {
    console.error("[portal-access] Global management roles are not configured.");
    return false;
  }

  try {
    const response = await fetch(
      `https://discord.com/api/v10/guilds/${guildId}/members/${discordUserId}`,
      {
        headers: { Authorization: `Bot ${botToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      },
    );

    if (response.status === 404) return false;
    if (!response.ok) {
      console.error("[portal-access] Could not verify Discord roles:", response.status);
      return false;
    }

    const member: unknown = await response.json();
    if (!isRecord(member) || !Array.isArray(member.roles)) {
      console.error("[portal-access] Discord returned an invalid guild member.");
      return false;
    }

    return member.roles.some(
      (roleId) => typeof roleId === "string" && managerRoleIds.has(roleId),
    );
  } catch (error) {
    console.error(
      "[portal-access] Discord role lookup failed:",
      error instanceof Error ? error.message : "Unknown Discord error",
    );
    return false;
  }
}

export function canAccessLocation(
  profile: Pick<UserProfile, "location_id" | "canManageAllLocations">,
  locationId: string,
) {
  return profile.canManageAllLocations || profile.location_id === locationId;
}

export async function getCurrentProfile(): Promise<UserProfile | null> {
  const supabase = await createSupabaseServer();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError) throw new Error(`Could not read the current session: ${userError.message}`);
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, role, discord_user_id, location_id, portal_access_enabled")
    .eq("id", user.id)
    .single();

  if (error) throw new Error(`Could not read the user profile: ${error.message}`);
  if (data.role !== "employee" && data.role !== "collaborator") {
    throw new Error("The user profile has an invalid portal role");
  }

  const canManageAllLocations = await hasGlobalManagementRole(data.discord_user_id);
  const admin = createSupabaseAdmin();
  let accessibleLocations: PortalLocation[] = [];

  if (canManageAllLocations) {
    const { data: locations, error: locationsError } = await admin
      .from("locations")
      .select("id, name")
      .eq("is_corporate", false)
      .order("name");

    if (locationsError) {
      throw new Error(`Could not read portal locations: ${locationsError.message}`);
    }
    accessibleLocations = locations ?? [];
  }

  let assignedLocation: PortalLocation | null = null;
  if (data.location_id) {
    const { data: location, error: locationError } = await admin
      .from("locations")
      .select("id, name")
      .eq("id", data.location_id)
      .maybeSingle();

    if (locationError) {
      throw new Error(`Could not read the assigned location: ${locationError.message}`);
    }
    assignedLocation = location;
    if (!canManageAllLocations && location) accessibleLocations = [location];
  }

  return {
    id: data.id,
    username: data.username,
    display_name: data.display_name,
    role: data.role,
    discord_user_id: data.discord_user_id,
    location_id: data.location_id,
    portal_access_enabled: data.portal_access_enabled,
    location_name: assignedLocation?.name ?? null,
    canManageAllLocations,
    accessibleLocations,
  };
}
