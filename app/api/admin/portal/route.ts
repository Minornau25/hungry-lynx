import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import { getCurrentProfile } from "@/app/lib/profile";
import { readJson } from "@/app/lib/auth";
import { publishPortalRefresh } from "@/app/lib/portal-broadcast";
import type { PortalRefreshResource } from "@/app/lib/portal-refresh-types";
import {
  addCalendarDays,
  getMadridDate,
  getMadridWeekStart,
  isCalendarDate,
} from "@/app/lib/employee-portal";
import products from "@/app/product-data";
import combos from "@/app/combo-data";
import partners from "@/app/partner-data";
import events from "@/app/event-data";
import announcements from "@/app/announcement-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const recordResources = {
  employees: {
    table: "profiles",
    fields: ["display_name", "username", "location_id", "portal_access_enabled"],
    select: "id, username, display_name, role, location_id, portal_access_enabled, created_at",
    order: "created_at",
  },
  punches: {
    table: "employee_time_entries",
    fields: ["employee_id", "location_id", "clock_in", "clock_out"],
    select: "id, employee_id, location_id, clock_in, clock_out, created_at",
    order: "created_at",
  },
  announcements: {
    table: "employee_announcements",
    fields: ["location_id", "title", "body"],
    select: "id, location_id, title, body, created_by, created_at",
    order: "created_at",
  },
  suggestions: {
    table: "employee_suggestions",
    fields: ["location_id", "body"],
    select: "id, location_id, body, created_at",
    order: "created_at",
  },
  fridge: {
    table: "employee_fridge_consumptions",
    fields: ["employee_id", "location_id", "consumed_on", "consumed_at"],
    select: "id, employee_id, location_id, consumed_on, consumed_at",
    order: "consumed_at",
  },
  servicePurchases: {
    table: "employee_service_purchases",
    fields: [],
    select: "id, location_id, department, badge_number, product_id, product_name, quantity, line_total, purchase_date, week_start, created_at",
    order: "created_at",
  },
  settlements: {
    table: "employee_fridge_settlements",
    fields: ["paid_at", "paid_by"],
    select: "location_id, employee_id, week_start, paid_at, paid_by",
    order: "paid_at",
  },
  rascas: {
    table: "rasca_daily_buyers",
    fields: ["location_id", "buyer_date", "buyer_name", "tickets"],
    select: "id, location_id, buyer_date, buyer_name, tickets, updated_at",
    order: "updated_at",
  },
  invitations: {
    table: "employee_invitations",
    fields: ["expires_at"],
    select: "admin_id, discord_user_id, role, location_id, created_at, expires_at, used_at, used_by",
    order: "created_at",
  },
} as const;

type RecordResource = keyof typeof recordResources;

const refreshResourceByRecord: Partial<Record<RecordResource, PortalRefreshResource>> = {
  announcements: "announcements",
  fridge: "fridge",
  punches: "timeclock",
  rascas: "rascas",
  servicePurchases: "service-purchases",
  suggestions: "suggestions",
  settlements: "fridge",
};

const defaultWebsiteContent = [
  {
    key: "products",
    value: products.map(({ id, category, name, description, price, icon, rarity }) => ({
      id, category, name, description, price, icon, rarity,
    })),
  },
  {
    key: "combos",
    value: combos.map(({ id, name, description, price, icon }) => ({
      id, name, description, price, icon,
    })),
  },
  {
    key: "partners",
    value: partners.map(({ id, name, validFrom, initials, active }) => ({
      id, name, validFrom, initials, active,
    })),
  },
  { key: "events", value: events },
  { key: "announcements", value: announcements },
];

function responseError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

async function getAdministrator() {
  const profile = await getCurrentProfile();
  if (!profile) return { response: responseError("Inicia sesión para continuar.", 401) };
  if (!profile.canManageAllLocations) {
    return { response: responseError("No tienes permisos para administrar el portal.", 403) };
  }
  if (!profile.portal_access_enabled) {
    return { response: responseError("El acceso al portal está desactivado.", 403) };
  }
  return { profile };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
}

function validRecordId(resource: RecordResource, value: unknown): value is string {
  if (resource !== "settlements") return validId(value);
  return typeof value === "string" &&
    /^[0-9a-f-]{36}:[0-9a-f-]{36}:\d{4}-\d{2}-\d{2}$/i.test(value);
}

function validResource(value: string): value is RecordResource {
  return Object.prototype.hasOwnProperty.call(recordResources, value);
}

function validWebsiteList(key: string, value: unknown): value is Record<string, unknown>[] {
  if (!Array.isArray(value)) return false;
  const seenIds = new Set<string>();
  const requiredFields: Record<string, string[]> = {
    products: ["category", "name", "description", "price", "icon"],
    combos: ["name", "description", "price", "icon"],
    partners: ["name", "validFrom", "initials"],
    events: ["title", "date", "location", "description"],
    announcements: ["title", "publishedAt", "description"],
  };
  const fields = requiredFields[key];
  if (!fields) return value.every(isRecord);

  return value.every((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id.trim() || seenIds.has(entry.id)) {
      return false;
    }
    if (!fields.every((field) => typeof entry[field] === "string")) return false;
    if (key === "partners" && typeof entry.active !== "boolean") return false;
    if (key === "products" && entry.rarity !== null &&
      (!isRecord(entry.rarity) ||
        typeof entry.rarity.label !== "string" ||
        typeof entry.rarity.color !== "string")) return false;
    seenIds.add(entry.id);
    return true;
  });
}

async function startAudit(
  actorId: string,
  action: string,
  resource: string,
  recordId: string | null,
  changes: Record<string, unknown>,
) {
  const admin = createSupabaseAdmin();
  const { data, error } = await admin
    .from("portal_admin_audit_log")
    .insert({
      actor_id: actorId,
      action,
      resource,
      record_id: recordId,
      changes,
      status: "pending",
    })
    .select("id")
    .single();
  if (error) {
    console.error("[portal-admin] Could not start audit record:", error.message);
    throw new Error("No se pudo registrar la auditoría de la operación.");
  }
  return data.id as string;
}

async function finishAudit(auditId: string, status: "completed" | "failed") {
  const { error } = await createSupabaseAdmin()
    .from("portal_admin_audit_log")
    .update({ status })
    .eq("id", auditId);
  if (error) {
    console.error("[portal-admin] Could not finish audit record:", error.message);
    throw new Error("No se pudo completar el registro de auditoría.");
  }
}

export async function GET(request: Request) {
  try {
    const auth = await getAdministrator();
    if (auth.response) return auth.response;

    const url = new URL(request.url);
    const resource = url.searchParams.get("resource") ?? "employees";
    const admin = createSupabaseAdmin();
    if (resource === "fridge-report") {
      const locationId = auth.profile.location_id;
      if (!locationId) {
        return responseError("El perfil de administrador no tiene un local asignado.", 400);
      }

      const today = getMadridDate();
      const currentWeekStart = getMadridWeekStart(today);
      const requestedWeekStart = url.searchParams.get("weekStart");
      const weekStart = requestedWeekStart ?? currentWeekStart;
      if (
        !isCalendarDate(weekStart) ||
        getMadridWeekStart(weekStart) !== weekStart ||
        weekStart > currentWeekStart
      ) {
        return responseError("La semana seleccionada no es válida.");
      }

      const weekOptions = new Set([currentWeekStart]);
      const pageSize = 1000;
      let offset = 0;
      while (true) {
        const { data, error } = await admin
          .from("employee_fridge_consumptions")
          .select("consumed_on")
          .eq("location_id", locationId)
          .order("consumed_on", { ascending: true })
          .order("id", { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (error) throw new Error(`Could not read fridge report weeks: ${error.message}`);

        const page = data ?? [];
        for (const entry of page) {
          if (isCalendarDate(entry.consumed_on) && entry.consumed_on <= today) {
            const recordedWeek = getMadridWeekStart(entry.consumed_on);
            if (recordedWeek <= currentWeekStart) weekOptions.add(recordedWeek);
          }
        }
        if (page.length < pageSize) break;
        offset += page.length;
      }

      const [employees, fridgeRows, settlements] = await Promise.all([
        (async () => {
          const records: { id: string; display_name: string | null; username: string }[] = [];
          let employeeOffset = 0;
          while (true) {
            const { data, error } = await admin
              .from("profiles")
              .select("id, display_name, username")
              .eq("role", "employee")
              .eq("location_id", locationId)
              .order("display_name", { ascending: true })
              .order("id", { ascending: true })
              .range(employeeOffset, employeeOffset + pageSize - 1);
            if (error) {
              throw new Error(`Could not read fridge report employees: ${error.message}`);
            }

            const page = data ?? [];
            records.push(...page);
            if (page.length < pageSize) break;
            employeeOffset += page.length;
          }
          return records;
        })(),
        (async () => {
          const records: { employee_id: string; consumed_on: string }[] = [];
          let rowOffset = 0;
          while (true) {
            const { data, error } = await admin
              .from("employee_fridge_consumptions")
              .select("employee_id, consumed_on")
              .eq("location_id", locationId)
              .gte("consumed_on", weekStart)
              .lt("consumed_on", addCalendarDays(weekStart, 7))
              .order("consumed_on", { ascending: true })
              .order("id", { ascending: true })
              .range(rowOffset, rowOffset + pageSize - 1);
            if (error) throw new Error(`Could not read fridge report rows: ${error.message}`);

            const page = data ?? [];
            records.push(...page);
            if (page.length < pageSize) break;
            rowOffset += page.length;
          }
          return records;
        })(),
        (async () => {
          const { data, error } = await admin
            .from("employee_fridge_settlements")
            .select("employee_id, paid_at")
            .eq("location_id", locationId)
            .eq("week_start", weekStart);
          if (error) throw new Error(`Could not read fridge report settlements: ${error.message}`);
          return data ?? [];
        })(),
      ]);
      const paidAtByEmployee = new Map(
        settlements.map((settlement) => [settlement.employee_id, settlement.paid_at]),
      );

      const countsByEmployee = new Map<string, {
        totalConsumptionCount: number;
        freeDailyCount: number;
        dailyCounts: Map<string, number>;
      }>();
      for (const employee of employees) {
        countsByEmployee.set(employee.id, {
          totalConsumptionCount: 0,
          freeDailyCount: 0,
          dailyCounts: new Map(),
        });
      }
      for (const consumption of fridgeRows) {
        const counts = countsByEmployee.get(consumption.employee_id);
        if (!counts) continue;
        counts.totalConsumptionCount += 1;
        const dailyCount = counts.dailyCounts.get(consumption.consumed_on) ?? 0;
        if (dailyCount === 0) counts.freeDailyCount += 1;
        counts.dailyCounts.set(consumption.consumed_on, dailyCount + 1);
      }

      const rows = employees
        .map((employee) => {
          const counts = countsByEmployee.get(employee.id)!;
          const chargeableCount = counts.totalConsumptionCount - counts.freeDailyCount;
          const paidAt = paidAtByEmployee.get(employee.id) ?? null;
          return {
            name: employee.display_name?.trim() || employee.username,
            totalConsumptionCount: counts.totalConsumptionCount,
            freeDailyCount: counts.freeDailyCount,
            chargeableCount,
            amountOwed: paidAt ? 0 : chargeableCount * 230,
            paidAt,
          };
        })
        .sort((left, right) => left.name.localeCompare(right.name, "es"));

      return NextResponse.json({
        locationName: auth.profile.location_name,
        weekStart,
        weekEnd: addCalendarDays(weekStart, 6),
        weekOptions: [...weekOptions]
          .sort((left, right) => right.localeCompare(left))
          .map((option) => ({
            weekStart: option,
            weekEnd: addCalendarDays(option, 6),
          })),
        rows,
      });
    }
    if (resource === "settings") {
      const { data, error } = await admin
        .from("employee_portal_settings")
        .select("key, clock_in_enabled, updated_at, updated_by")
        .eq("key", "main")
        .maybeSingle();
      if (error) throw new Error(`Could not read portal settings: ${error.message}`);
      return NextResponse.json({ records: data ? [data] : [] });
    }
    if (resource === "website") {
      const { data, error } = await admin
        .from("website_content")
        .select("key, value, updated_at, updated_by")
        .order("key")
        .limit(100);
      if (error) throw new Error(`Could not read website content: ${error.message}`);
      const savedContent = new Map((data ?? []).map((entry) => [entry.key, entry]));
      const defaults = defaultWebsiteContent
        .filter((entry) => !savedContent.has(entry.key))
        .map((entry) => ({ ...entry, updated_at: null, updated_by: null }));
      return NextResponse.json({ records: [...(data ?? []), ...defaults] });
    }
    if (resource === "audit") {
      const { data, error } = await admin
        .from("portal_admin_audit_log")
        .select("id, actor_id, action, resource, record_id, changes, status, created_at")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw new Error(`Could not read audit log: ${error.message}`);
      return NextResponse.json({ records: data ?? [] });
    }
    if (!validResource(resource)) return responseError("El recurso no es válido.");

    if (resource === "punches") {
      const { data, error } = await admin
        .from("employee_time_entries")
        .select("id, employee_id, location_id, clock_in, clock_out, created_at")
        .order("clock_out", { ascending: true, nullsFirst: true })
        .order("clock_in", { ascending: false })
        .limit(500);
      if (error) throw new Error(`Could not read punches: ${error.message}`);
      const entries = data ?? [];
      const employeeIds = [...new Set(entries.map((entry) => entry.employee_id))];
      const { data: employees, error: employeesError } = employeeIds.length
        ? await admin
          .from("profiles")
          .select("id, display_name, username")
          .in("id", employeeIds)
        : { data: [], error: null };
      if (employeesError) {
        throw new Error(`Could not read punch employees: ${employeesError.message}`);
      }
      const employeesById = new Map(
        (employees ?? []).map((employee) => [
          employee.id,
          { name: employee.display_name || employee.username, username: employee.username },
        ]),
      );
      const records = entries.map((entry) => ({
        ...entry,
        employee_name: employeesById.get(entry.employee_id)?.name ?? "Empleado",
        employee_username: employeesById.get(entry.employee_id)?.username ?? "",
      })).sort((a, b) => {
        if ((a.clock_out === null) !== (b.clock_out === null)) {
          return a.clock_out === null ? -1 : 1;
        }
        return new Date(b.clock_in).getTime() - new Date(a.clock_in).getTime();
      });
      return NextResponse.json({ records });
    }

    const config = recordResources[resource];
    const { data, error } = await admin
      .from(config.table)
      .select(config.select)
      .order(config.order, { ascending: false })
      .limit(500);
    if (error) throw new Error(`Could not read ${resource}: ${error.message}`);
    return NextResponse.json({ records: data ?? [] });
  } catch (error) {
    console.error(
      "[portal-admin] Read failed:",
      error instanceof Error ? error.message : "Unknown admin error",
    );
    return responseError("No se pudieron cargar los datos de administración.", 503);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAdministrator();
    if (auth.response) return auth.response;

    const body = await readJson(request);
    if (!body || typeof body.action !== "string") {
      return responseError("La acción de administración no es válida.");
    }
    const admin = createSupabaseAdmin();

    if (body.action === "clock-out") {
      if (!validId(body.employeeId)) return responseError("El empleado no es válido.");
      const auditId = await startAudit(auth.profile.id, body.action, "employee_time_entries", body.employeeId, {});
      const { data: entry, error } = await admin
        .from("employee_time_entries")
        .update({ clock_out: new Date().toISOString() })
        .eq("employee_id", body.employeeId)
        .is("clock_out", null)
        .select("id")
        .maybeSingle();
      if (error) {
        await finishAudit(auditId, "failed");
        console.error("[portal-admin] Forced clock-out failed:", error.message);
        return responseError("No se pudo cerrar el fichaje.", 503);
      }
      if (!entry) {
        await finishAudit(auditId, "failed");
        return responseError("El empleado no tiene un fichaje abierto.", 404);
      }
      await finishAudit(auditId, "completed");
      await publishPortalRefresh("timeclock");
      return NextResponse.json({ ok: true });
    }

    if (body.action === "set-service") {
      if (typeof body.enabled !== "boolean") return responseError("El estado del servicio no es válido.");
      const auditId = await startAudit(auth.profile.id, body.action, "employee_portal_settings", "main", {
        clock_in_enabled: body.enabled,
      });
      const { error } = await admin
        .from("employee_portal_settings")
        .upsert({
          key: "main",
          clock_in_enabled: body.enabled,
          updated_at: new Date().toISOString(),
          updated_by: auth.profile.id,
        }, { onConflict: "key" });
      if (error) {
        await finishAudit(auditId, "failed");
        console.error("[portal-admin] Service setting update failed:", error.message);
        return responseError("No se pudo actualizar la configuración del servicio.", 503);
      }
      await finishAudit(auditId, "completed");
      await publishPortalRefresh("settings");
      return NextResponse.json({ ok: true });
    }

    if (body.action === "save-website-content") {
      const key = typeof body.key === "string" ? body.key.trim() : "";
      if (!/^[a-z][a-z0-9_-]{1,60}$/.test(key) || !validWebsiteList(key, body.value)) {
        return responseError("La clave o el contenido web no son válidos.");
      }
      const auditId = await startAudit(auth.profile.id, body.action, "website_content", key, {
        item_count: body.value.length,
      });
      const { error } = await admin
        .from("website_content")
        .upsert({
          key,
          value: body.value,
          updated_at: new Date().toISOString(),
          updated_by: auth.profile.id,
        }, { onConflict: "key" });
      if (error) {
        await finishAudit(auditId, "failed");
        console.error("[portal-admin] Website content update failed:", error.message);
        return responseError("No se pudo guardar el contenido web.", 503);
      }
      revalidateTag("website-content");
      await finishAudit(auditId, "completed");
      if (key === "products" || key === "combos") {
        await publishPortalRefresh("catalog");
      } else if (key === "partners") {
        await publishPortalRefresh("partners");
      } else if (key === "guides") {
        await publishPortalRefresh("guides");
      }
      return NextResponse.json({ ok: true });
    }

    if (body.action === "delete-invitation") {
      const invitationId = typeof body.invitationId === "string" ? body.invitationId : "";
      if (!validId(invitationId)) return responseError("La invitación no es válida.");
      const auditId = await startAudit(auth.profile.id, body.action, "employee_invitations", invitationId, {});
      const { data, error } = await admin
        .from("employee_invitations")
        .delete()
        .eq("admin_id", invitationId)
        .is("used_at", null)
        .select("admin_id")
        .maybeSingle();
      if (error) {
        await finishAudit(auditId, "failed");
        console.error("[portal-admin] Invitation deletion failed:", error.message);
        return responseError("No se pudo cancelar la invitación.", 503);
      }
      if (!data) {
        await finishAudit(auditId, "failed");
        return responseError("No se encontró una invitación pendiente.", 404);
      }
      await finishAudit(auditId, "completed");
      return NextResponse.json({ ok: true });
    }

    if (body.action !== "save-record" && body.action !== "delete-record") {
      return responseError("La acción de administración no está disponible.");
    }

    const resource = typeof body.resource === "string" ? body.resource : "";
    if (!validResource(resource)) return responseError("El recurso no es válido.");
    const config = recordResources[resource];
    const recordId = typeof body.id === "string" ? body.id : "";
    if (!validRecordId(resource, recordId)) return responseError("El registro no es válido.");
    const idColumn = resource === "invitations" ? "admin_id" : "id";
    const auditId = await startAudit(
      auth.profile.id,
      body.action,
      resource,
      recordId,
      body.action === "save-record" && isRecord(body.values)
        ? { fields: Object.keys(body.values) }
        : {},
    );

    let result;
    if (body.action === "delete-record") {
      if (resource === "employees" || resource === "invitations") {
        await finishAudit(auditId, "failed");
        return responseError("Las cuentas se desactivan y las invitaciones se cancelan desde sus controles específicos.", 400);
      }
      let deletion = admin.from(config.table).delete();
      if (resource === "settlements") {
        const [locationId, employeeId, weekStart] = recordId.split(":");
        deletion = deletion
          .eq("location_id", locationId)
          .eq("employee_id", employeeId)
          .eq("week_start", weekStart);
      } else {
        deletion = deletion.eq(idColumn, recordId);
      }
      result = await deletion.select(resource === "settlements" ? "employee_id" : idColumn).maybeSingle();
    } else {
      if (!isRecord(body.values)) {
        await finishAudit(auditId, "failed");
        return responseError("Los campos del registro no son válidos.");
      }
      const allowedFields = new Set<string>(config.fields);
      const values = Object.fromEntries(
        Object.entries(body.values).filter(([key]) => allowedFields.has(key)),
      );
      if (!Object.keys(values).length) {
        await finishAudit(auditId, "failed");
        return responseError("El registro no incluye campos editables.");
      }
      let update = admin.from(config.table).update(values);
      if (resource === "settlements") {
        const [locationId, employeeId, weekStart] = recordId.split(":");
        update = update
          .eq("location_id", locationId)
          .eq("employee_id", employeeId)
          .eq("week_start", weekStart);
      } else {
        update = update.eq(idColumn, recordId);
      }
      result = await update.select(resource === "settlements" ? "employee_id" : idColumn).maybeSingle();
    }

    if (result.error) {
      await finishAudit(auditId, "failed");
      console.error(`[portal-admin] ${body.action} failed:`, result.error.message);
      return responseError("No se pudo modificar el registro.", 503);
    }
    if (!result.data) {
      await finishAudit(auditId, "failed");
      return responseError("No se encontró el registro.", 404);
    }
    await finishAudit(auditId, "completed");
    const refreshResource = refreshResourceByRecord[resource];
    if (refreshResource) await publishPortalRefresh(refreshResource);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(
      "[portal-admin] Mutation failed:",
      error instanceof Error ? error.message : "Unknown admin error",
    );
    return responseError("No se pudo completar la operación administrativa.", 503);
  }
}
