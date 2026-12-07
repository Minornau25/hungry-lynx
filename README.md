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

1. Crea un proyecto en Supabase y ejecuta
   [`supabase/migrations/20261207210000_employee_portal.sql`](./supabase/migrations/20261207210000_employee_portal.sql)
   desde el SQL Editor.
2. En **Authentication → URL Configuration**, configura el dominio web como
   Site URL. Mantén activo el proveedor de email/contraseña, pero desactiva el
   registro público de Supabase: las cuentas las crea exclusivamente el
   endpoint de invitaciones. No es necesario habilitar confirmación por correo
   para estas cuentas: el servidor las crea confirmadas con un correo interno.
   Configura también una política de contraseña mínima de 12 caracteres y
   protección contra contraseñas filtradas si tu plan la ofrece.
3. En Discord, crea un bot, invítalo al servidor con permiso para enviar
   mensajes en el canal privado de auditoría y obtener/enviar mensajes
   privados. Activa el acceso a DMs para el servidor y pide a los usuarios que
   permitan mensajes privados del bot. Discord puede impedir un DM por la
   configuración de privacidad del destinatario.
4. En Vercel, configura estas variables para todos los entornos que vayas a
   usar. No compartas ni publiques la clave de servicio, el token del bot ni
   el secreto de invitaciones. Usa proyectos/credenciales distintos para
   producción y pruebas; no conectes las previews a datos reales.

| Variable | Dónde obtenerla / uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave pública `anon` del proyecto |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave `service_role`; exclusivamente servidor |
| `DISCORD_BOT_TOKEN` | Token del bot de Discord; exclusivamente servidor |
| `DISCORD_AUDIT_CHANNEL_ID` | ID del canal privado de auditoría |
| `INVITATION_ADMIN_SECRET` | Secreto aleatorio de al menos 32 caracteres para emitir invitaciones |
| `NEXT_PUBLIC_SITE_URL` | URL pública completa, por ejemplo `https://www.tudominio.com` |

5. Redepliega en Vercel tras añadir variables. Para desarrollo local, crea
   `.env.local` en esta carpeta usando [`.env.example`](./.env.example) como
   referencia y reinicia `npm run dev`. Genera `INVITATION_ADMIN_SECRET` en tu
   equipo con `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`
   y guárdalo en Vercel y en un gestor de secretos; no lo envíes por Discord.
6. Copia el **Discord ID del usuario** (modo desarrollador de Discord → copiar
   ID). El administrador emite una invitación llamando desde un equipo seguro
   a `POST https://TU-DOMINIO/api/admin/invitations` con
   `Authorization: Bearer INVITATION_ADMIN_SECRET` y JSON como:

   ```json
   {
     "discordUserId": "123456789012345678",
     "role": "employee",
     "expiresInDays": 7
   }
   ```

   Ejemplo desde PowerShell (reemplaza dominio, secreto e ID):

   ```powershell
   curl.exe -X POST "https://TU-DOMINIO/api/admin/invitations" `
     -H "Authorization: Bearer TU_SECRETO" `
     -H "Content-Type: application/json" `
     -d '{"discordUserId":"123456789012345678","role":"employee","expiresInDays":7}'
   ```

   `role` admite `employee` o `collaborator`. La respuesta contiene el código
   de un solo uso; compártelo en privado con la persona indicada. No guardes ni
   publiques la respuesta. Esta ruta no es una página administrativa: el
   secreto debe usarse solo desde un equipo confiable o un gestor de secretos.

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
