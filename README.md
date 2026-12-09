# Hungry Lynx

Web pública y portal privado de empleados y colaboradores, creado con Next.js.

## Desarrollo local

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). Configura las variables de
entorno descritas abajo antes de usar las funciones del portal.

## Autenticación y datos

Supabase Auth almacena y verifica las contraseñas; la aplicación nunca las
guarda en sus propias tablas. Los nombres de usuario se convierten en
identificadores internos de Auth (no son direcciones de correo reales). Las
cuentas solo se crean con invitaciones de un uso, vinculadas por el
administrador a un Discord ID y a un rol. Las tablas tienen RLS activado; la
clave `service_role` solo se utiliza en rutas de servidor.

1. Crea un proyecto en Supabase y ejecuta, en orden, las migraciones
   [`20261207210000_employee_portal.sql`](./supabase/migrations/20261207210000_employee_portal.sql)
   y
   [`20261208060000_discord_createuser.sql`](./supabase/migrations/20261208060000_discord_createuser.sql)
   desde el SQL Editor. La segunda migración añade el username asignado por
   `/createuser` a las invitaciones y restringe su uso al nombre reservado.
2. En **Authentication → URL Configuration**, configura el dominio web como
   Site URL. Mantén activo el proveedor de email/contraseña, pero desactiva el
   registro público de Supabase: las cuentas las crea exclusivamente el
   endpoint de invitaciones. No es necesario habilitar confirmación por correo
   para estas cuentas: el servidor las crea confirmadas con un correo interno.
   Configura también una política de contraseña mínima de 12 caracteres y
   protección contra contraseñas filtradas si tu plan la ofrece.
3. En Discord Developer Portal, configura la aplicación y el bot. Copia el
   Application ID y Public Key desde **General Information**; invita el bot
   al servidor con los scopes `bot` y `applications.commands`, permiso para
   enviar mensajes al canal privado de auditoría y capacidad para iniciar DMs.
   Activa Developer Mode en Discord y copia el ID del servidor y el de cada
   rol que podrá ejecutar `/createuser`. El usuario invitado debe permitir
   DMs del servidor.
4. En Vercel, configura las variables. Las claves de Discord que terminan en
   `_PUBLIC_KEY`, los IDs de aplicación/servidor y los IDs de roles no son
   tokens secretos, pero el token del bot, la clave `service_role`/secret y
   el secreto administrativo sí lo son. Usa proyectos y credenciales
   distintos para producción y pruebas; no conectes previews a los datos
   reales.

| Variable | Dónde obtenerla / uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave pública `anon` del proyecto |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave `service_role`; exclusivamente servidor |
| `DISCORD_BOT_TOKEN` | Token del bot de Discord; exclusivamente servidor |
| `DISCORD_AUDIT_CHANNEL_ID` | ID del canal privado de auditoría |
| `DISCORD_APPLICATION_ID` | Application ID de Discord; también se usa para validar interacciones |
| `DISCORD_APPLICATION_PUBLIC_KEY` | Public Key de Discord para verificar la firma de interacciones |
| `DISCORD_GUILD_ID` | ID del servidor donde se registra el comando (necesario para registrarlo desde local) |
| `DISCORD_CREATEUSER_ROLE_IDS` | IDs de roles autorizados, separados por comas |
| `INVITATION_ADMIN_SECRET` | Secreto aleatorio de al menos 32 caracteres para emitir invitaciones |
| `NEXT_PUBLIC_SITE_URL` | URL pública completa, por ejemplo `https://www.tudominio.com` |

5. Redepliega en Vercel tras añadir variables. Para desarrollo local, crea
   `.env.local` en esta carpeta usando [`.env.example`](./.env.example) como
   referencia y reinicia `npm run dev`. Genera `INVITATION_ADMIN_SECRET` en tu
   equipo con `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`
   y guárdalo en Vercel y en un gestor de secretos; no lo envíes por Discord.
6. Despliega la aplicación para que esté activa la ruta
   `https://TU-DOMINIO/api/discord/interactions`. En Developer Portal → **General
   Information**, pon esa URL como **Interactions Endpoint URL**. Discord
   enviará un ping de validación.
7. Para registrar el comando en el servidor, crea `.env.local` en esta carpeta
   con `DISCORD_BOT_TOKEN`, `DISCORD_APPLICATION_ID` y `DISCORD_GUILD_ID`, y
   ejecuta:

   ```bash
   npm run discord:register
   ```

   El script registra `/createuser` y `/deleteuser` sin eliminar otros comandos
   de la aplicación.
   `DISCORD_GUILD_ID` y el token solo se necesitan en el entorno local para
   registrar/actualizar el comando; no se publican en Git.
8. En Vercel, configura los IDs de roles que pueden usar el comando en
   `DISCORD_CREATEUSER_ROLE_IDS`, separados por comas si son varios. El
   endpoint comprueba los IDs de roles exactos incluidos en la interacción,
   no el nombre visible del rol.

El comando `/createuser` pide tres datos: miembro de Discord, portal
(`employee` o `collaborator`) y username. Solo los miembros con alguno de los
roles configurados pueden ejecutarlo. La invitación caduca en siete días y el
bot envía por DM un embed con el logo, enlace y pasos de registro. La persona
abre `/registro`, introduce exactamente el username asignado y el código de
invitación (válido para un único registro), y elige su propia contraseña. El
comando limita cada administrador a cinco invitaciones por hora.

El comando `/deleteuser` pide el miembro de Discord cuya cuenta del portal se
eliminará. Usa los mismos roles autorizados que `/createuser`, borra la cuenta
de Supabase Auth y su perfil, y revoca las invitaciones pendientes asociadas.
No expulsa al miembro del servidor ni modifica sus roles de Discord. También
limita cada administrador a cinco eliminaciones por hora. Los fallos de
`/createuser` y `/deleteuser` incluyen el motivo en el canal privado de
auditoría.

La antigua ruta
administrativa HTTP `/api/admin/invitations` sigue disponible como alternativa
manual protegida por `INVITATION_ADMIN_SECRET`.

Los registros, inicios de sesión, solicitudes/restablecimientos de contraseña
y fallos de entrega se guardan en la tabla privada `auth_audit_events` y se
envían al canal de auditoría. No se registran contraseñas, códigos de
invitación sin usar ni enlaces de recuperación. Las solicitudes de recuperación
responden igual exista o no el usuario; si el DM está bloqueado, revisa los
logs del servidor y el canal privado de auditoría.

Activa MFA en las cuentas administrativas de Supabase, Vercel y Discord,
limita quién puede leer el canal de auditoría, y rota los secretos si algún
administrador deja el equipo o sospechas que se han expuesto.

## Vercel y GitHub

Importa en Vercel el repositorio que contiene esta aplicación Next.js, añade
las variables indicadas y despliega. Comprueba que **Root Directory** apunte a
la carpeta `hungry-lynx` si el repositorio de GitHub conserva esta estructura
de monorepo. Los cambios enviados a la rama configurada en Vercel iniciarán
despliegues automáticos.

El portal de empleados está en `/empleados` y el de colaboradores en
`/colaboradores`; middleware valida la sesión y el rol en cada ruta. El
contenido de ambos portales es inicialmente un espacio privado vacío para
incorporar las herramientas del equipo.
