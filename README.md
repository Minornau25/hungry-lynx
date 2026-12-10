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
   y
   [`20261209000000_location_scoped_portals.sql`](./supabase/migrations/20261209000000_location_scoped_portals.sql)
   y
   [`20261210000000_employee_portal_workspace.sql`](./supabase/migrations/20261210000000_employee_portal_workspace.sql)
   y
   [`20261211000000_web_management.sql`](./supabase/migrations/20261211000000_web_management.sql)
   y
   [`20261212000000_public_website_content.sql`](./supabase/migrations/20261212000000_public_website_content.sql)
   y
   [`20261213000000_rasca_quantity.sql`](./supabase/migrations/20261213000000_rasca_quantity.sql)
   y
   [`20261214000000_sams_sapd_purchases.sql`](./supabase/migrations/20261214000000_sams_sapd_purchases.sql)
   y
   [`20261215000000_rasca_and_sams_sapd_rollup.sql`](./supabase/migrations/20261215000000_rasca_and_sams_sapd_rollup.sql)
   desde el SQL Editor, siempre en ese orden. La segunda añade el username
   asignado por `/createuser`; la tercera crea los locales, fija a los
   empleados en `Hungry Lynx` y guarda el local asignado a cada colaborador en
   su invitación y perfil. La cuarta añade el nombre completo y las tablas
   protegidas de anuncios, sugerencias, consumos, compradores de rascas y
   fichajes. La quinta añade el acceso administrable al portal y su contenido;
   la sexta permite leer ese contenido públicamente sin permisos de escritura;
   la séptima registra varias rascas por comprador en una sola venta; la octava
   guarda las compras semanales de SAMS y SAPD; la novena corrige la función
   de rascas y suma en una misma línea las compras repetidas de SAMS y SAPD.
   Las invitaciones antiguas para colaboradores, creadas antes de asignarles un
   local, deben volver a emitirse.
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
   enviar mensajes al canal privado de auditoría y al canal de propuestas,
   sugerencias y convenios `1580385143892349109`, además de capacidad para
   iniciar DMs. Restringe el acceso a ese canal a las personas que deban revisar
   los envíos; las sugerencias del personal se publican sin identidad.
   Activa Developer Mode en Discord y copia el ID del servidor y el de cada
   rol que podrá ejecutar `/createuser`. También configura los IDs de los roles
   `subjefe` y `jefe` para dar acceso de directiva a todos los locales. El
   usuario invitado debe permitir DMs del servidor.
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
| `DISCORD_GUILD_ID` | ID del servidor; se usa al registrar comandos y comprobar los roles de directiva |
| `DISCORD_CREATEUSER_ROLE_IDS` | IDs de roles autorizados para `/createuser` y `/deleteuser`, separados por comas |
| `DISCORD_GLOBAL_MANAGER_ROLE_IDS` | IDs de `subjefe` y `jefe`; acceso transversal del portal de empleados |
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
   Para el runtime de Vercel también configura `DISCORD_GUILD_ID`,
   `DISCORD_BOT_TOKEN` y `DISCORD_GLOBAL_MANAGER_ROLE_IDS`, necesarios para
   comprobar el acceso de directiva.
8. En Vercel, configura los IDs de roles que pueden usar el comando en
   `DISCORD_CREATEUSER_ROLE_IDS`, separados por comas si son varios. El
   endpoint comprueba los IDs de roles exactos incluidos en la interacción,
   no el nombre visible del rol.

El comando `/createuser` pide miembro de Discord, portal (`employee` o
`collaborator`), nombre completo y username. Para colaboradores permite elegir un local
existente mediante sugerencias o escribir uno nuevo; los empleados se asignan
automáticamente al local corporativo `Hungry Lynx`. Solo los miembros con
alguno de los roles autorizados pueden ejecutar el comando. La invitación
caduca en siete días y el bot envía por DM un embed con el local, logo, enlace
y pasos de registro. Tras crear su cuenta, la persona inicia sesión
automáticamente y llega a su portal.
Después de aplicar la migración nueva, vuelve a registrar los comandos con
`npm run discord:register` para que Discord solicite el nombre completo.

El portal de colaboradores muestra únicamente el local asociado a la cuenta.
Por ahora, todos los colaboradores tienen los mismos permisos dentro de su
local.
Los empleados permanecen en `Hungry Lynx` y no pueden cambiar de local. Si un
empleado tiene uno de los roles configurados en
`DISCORD_GLOBAL_MANAGER_ROLE_IDS`, el portal de empleados muestra el resumen
de todos los locales y permite consultar cada uno sin cambiar el local de su
cuenta. Las consultas y operaciones por local deben usar el `location_id` del
perfil; la función `user_can_access_location` sirve como base para las
políticas RLS de futuras tablas con datos de local.

El portal de empleados incluye anuncios privados (publicación solo de
directiva), sugerencias anónimas visibles a directiva, calculadora basada en
el catálogo público, convenios, registro alfabético de compradores de rascas
(máximo 10 por comprador y día), fichajes con consulta por fechas y ranking
semanal de lunes a domingo en hora de Madrid. Cada empleado puede anotar sus
consumos de nevera: un 3x3 diario es gratis y cada 3x3 adicional cuesta $230.
La directiva puede revisar los cierres semanales y marcar cuentas como pagadas.
Los documentos de normativa, la guía de empleados y la guía de cocina aparecen
pendientes hasta que se faciliten sus contenidos oficiales. Los beneficios de
los convenios se editan en `app/partner-data.ts`, en la propiedad `benefit` de
cada acuerdo; los que no tengan texto muestran que están pendientes de confirmar.

El comando `/deleteuser` pide el miembro de Discord cuya cuenta del portal se
eliminará. Usa los mismos roles autorizados que `/createuser`, borra la cuenta
de Supabase Auth y su perfil, y revoca las invitaciones pendientes asociadas.
No expulsa al miembro del servidor ni modifica sus roles de Discord. También
limita cada administrador a cinco eliminaciones por hora. Los fallos de
`/createuser` y `/deleteuser` incluyen el motivo en el canal privado de
auditoría.

La antigua ruta
administrativa HTTP `/api/admin/invitations` sigue disponible como alternativa
manual protegida por `INVITATION_ADMIN_SECRET`; para colaboradores requiere
`locationName` y ahora requiere `displayName`; los empleados se asignan
automáticamente a `Hungry Lynx`.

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
`/colaboradores`; middleware valida la sesión y el rol en cada ruta. Los
módulos de empleados están disponibles solo para cuentas con rol `employee`;
las tablas operativas mantienen RLS y se consultan desde rutas de servidor
autenticadas.
