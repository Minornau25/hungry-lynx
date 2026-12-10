import { createSupabaseAdmin } from "./supabase-admin";

export type DiscordEmbed = {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  thumbnail?: { url: string };
  footer?: { text: string };
  timestamp?: string;
};

type DiscordEmbedMessage = {
  embeds: DiscordEmbed[];
  allowed_mentions?: { parse: string[] };
};

function getDiscordConfig() {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error("Missing DISCORD_BOT_TOKEN");
  return token;
}

async function postDiscordMessage(
  channelId: string,
  content: string | DiscordEmbedMessage,
  suppressEmbeds = false,
) {
  const response = await fetch(
    `https://discord.com/api/v10/channels/${channelId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bot ${getDiscordConfig()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...(typeof content === "string" ? { content } : content),
        ...(suppressEmbeds ? { flags: 4 } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!response.ok) {
    throw new Error(`Discord message delivery failed (${response.status})`);
  }
}

export async function sendCommunityProposalEmbed(embed: DiscordEmbed) {
  await postDiscordMessage("1580385143892349109", {
    embeds: [embed],
    allowed_mentions: { parse: [] },
  });
}

export async function sendDiscordAudit(content: string) {
  const channelId = process.env.DISCORD_AUDIT_CHANNEL_ID;
  if (!channelId) throw new Error("Missing DISCORD_AUDIT_CHANNEL_ID");
  await postDiscordMessage(channelId, content.slice(0, 1900));
}

export async function sendDiscordDM(
  discordUserId: string,
  content: string | { embeds: DiscordEmbed[] },
) {
  const response = await fetch("https://discord.com/api/v10/users/@me/channels", {
    method: "POST",
    headers: {
      Authorization: `Bot ${getDiscordConfig()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ recipient_id: discordUserId }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Discord DM channel creation failed (${response.status})`);
  }

  const channel: unknown = await response.json();
  if (
    typeof channel !== "object" ||
    channel === null ||
    !("id" in channel) ||
    typeof channel.id !== "string"
  ) {
    throw new Error("Discord returned an invalid DM channel");
  }

  await postDiscordMessage(channel.id, content, typeof content === "string");
}

export async function recordDiscordAudit(content: string) {
  try {
    const { error } = await createSupabaseAdmin()
      .from("auth_audit_events")
      .insert({ message: content.slice(0, 1900) });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error(
      "[auth-audit] Could not persist audit event:",
      error instanceof Error ? error.message : "Unknown database error",
    );
  }

  try {
    await sendDiscordAudit(content);
  } catch (error) {
    console.error(
      "[discord-audit] Could not deliver audit event:",
      error instanceof Error ? error.message : "Unknown Discord error",
    );
  }
}
