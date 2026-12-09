import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

async function loadLocalEnvironment() {
  try {
    const contents = await readFile(resolve(process.cwd(), ".env.local"), "utf8");
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match || process.env[match[1]]) continue;

      const value = match[2].replace(/^(['"])(.*)\1$/, "$2");
      process.env[match[1]] = value;
    }
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
    throw error;
  }
}

await loadLocalEnvironment();

const botToken = process.env.DISCORD_BOT_TOKEN;
const applicationId = process.env.DISCORD_APPLICATION_ID;
const guildId = process.env.DISCORD_GUILD_ID;

if (!botToken || !applicationId || !guildId) {
  throw new Error(
    "Set DISCORD_BOT_TOKEN, DISCORD_APPLICATION_ID and DISCORD_GUILD_ID in .env.local.",
  );
}
if (!/^\d{17,20}$/.test(applicationId) || !/^\d{17,20}$/.test(guildId)) {
  throw new Error("DISCORD_APPLICATION_ID and DISCORD_GUILD_ID must be Discord snowflake IDs.");
}

const command = {
  name: "createuser",
  description: "Crear una invitación para el portal de Hungry Lynx",
  type: 1,
  options: [
    {
      name: "member",
      description: "Miembro de Discord que recibirá la invitación",
      type: 6,
      required: true,
    },
    {
      name: "portal",
      description: "Portal al que tendrá acceso",
      type: 3,
      required: true,
      choices: [
        { name: "Empleado", value: "employee" },
        { name: "Colaborador", value: "collaborator" },
      ],
    },
    {
      name: "nombre",
      description: "Nombre completo que aparecerá en el portal",
      type: 3,
      required: true,
      min_length: 2,
      max_length: 80,
    },
    {
      name: "username",
      description: "Nombre de usuario que utilizará en la web",
      type: 3,
      required: true,
      min_length: 3,
      max_length: 24,
    },
    {
      name: "local",
      description: "Local del colaborador; se sugiere uno existente o puedes crear uno",
      type: 3,
      required: false,
      autocomplete: true,
      max_length: 60,
    },
  ],
};

const deleteUserCommand = {
  name: "deleteuser",
  description: "Eliminar la cuenta del portal de un miembro de Discord",
  type: 1,
  options: [
    {
      name: "member",
      description: "Miembro de Discord cuya cuenta del portal se eliminará",
      type: 6,
      required: true,
    },
  ],
};

const endpoint = `https://discord.com/api/v10/applications/${applicationId}/guilds/${guildId}/commands`;
const headers = {
  Authorization: `Bot ${botToken}`,
  "Content-Type": "application/json",
};
const existingResponse = await fetch(endpoint, { headers });
if (!existingResponse.ok) {
  const details = await existingResponse.text();
  throw new Error(`Could not read existing Discord commands (${existingResponse.status}): ${details}`);
}

const existingCommands = await existingResponse.json();
if (!Array.isArray(existingCommands)) {
  throw new Error("Discord returned an invalid list of application commands.");
}
const commands = existingCommands.filter(
  (existing) =>
    typeof existing === "object" &&
    existing !== null &&
    existing.name !== command.name &&
    existing.name !== deleteUserCommand.name,
);
commands.push(command, deleteUserCommand);

const response = await fetch(endpoint, {
  method: "PUT",
  headers,
  body: JSON.stringify(commands),
});
if (!response.ok) {
  const details = await response.text();
  throw new Error(`Discord rejected the command registration (${response.status}): ${details}`);
}

console.log("Los comandos /createuser y /deleteuser se han registrado en el servidor indicado.");
