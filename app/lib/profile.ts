import { createSupabaseServer } from "./supabase-server";
import type { PortalRole } from "./auth";

export type UserProfile = {
  id: string;
  username: string;
  role: PortalRole;
  discord_user_id: string;
};

export async function getCurrentProfile(): Promise<UserProfile | null> {
  const supabase = await createSupabaseServer();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError) throw new Error(`Could not read the current session: ${userError.message}`);
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, role, discord_user_id")
    .eq("id", user.id)
    .single();

  if (error) throw new Error(`Could not read the user profile: ${error.message}`);
  if (data.role !== "employee" && data.role !== "collaborator") {
    throw new Error("The user profile has an invalid portal role");
  }

  return data as UserProfile;
}
