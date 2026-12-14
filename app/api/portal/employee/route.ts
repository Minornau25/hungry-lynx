import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/app/lib/supabase-admin";
import { getCurrentProfile } from "@/app/lib/profile";
import {
  addCalendarDays,
  getMadridDate,
  getMadridDateStart,
  getMadridWeekStart,
  isCalendarDate,
} from "@/app/lib/employee-portal";
import { readJson } from "@/app/lib/auth";
import { sendCommunityProposalEmbed } from "@/app/lib/discord";
import { consumeRateLimit } from "@/app/lib/rate-limit";
import { publishPortalRefresh } from "@/app/lib/portal-broadcast";
import products from "@/app/product-data";
import combos from "@/app/combo-data";
import partners from "@/app/partner-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

type ServicePurchaseItem = { id: string; name: string; price: string };
type ServiceCatalog = {
  priceableItems: ServicePurchaseItem[];
  servicePurchaseItems: ServicePurchaseItem[];
};
type PortalPartner = {
  id: string;
  name: string;
  validFrom: string;
  initials: string;
  active: boolean;
  image?: string;
  benefit?: string;
};

const defaultPartners: PortalPartner[] = partners.map(({ image, ...partner }) => ({
  ...partner,
  image: image.src,
}));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidPrice(value: unknown): value is string {
  return typeof value === "string" && /^\$?\s*\d+(?:\.\d{1,2})?$/.test(value.trim()) &&
    Number.isFinite(Number(value.replace(/[^\d.]/g, "")));
}

async function loadServicePurchaseCatalog(admin: ReturnType<typeof createSupabaseAdmin>): Promise<ServiceCatalog> {
  const { data, error } = await admin
    .from("website_content")
    .select("key, value")
    .in("key", ["products", "combos"]);
  if (error) throw new Error(`Could not read the public service catalog: ${error.message}`);

  const savedContent = new Map((data ?? []).map((entry) => [entry.key, entry.value]));
  const currentProducts = savedContent.get("products") ?? products;
  const currentCombos = savedContent.get("combos") ?? combos;
  if (!Array.isArray(currentProducts) || !Array.isArray(currentCombos)) {
    throw new Error("The saved service catalog has an invalid list format.");
  }

  const priceableItems: ServicePurchaseItem[] = [];
  const servicePurchaseItems: ServicePurchaseItem[] = [];
  for (const entry of currentProducts as unknown[]) {
    if (!isRecord(entry) ||
      typeof entry.id !== "string" ||
      typeof entry.category !== "string" ||
      typeof entry.name !== "string" ||
      !isValidPrice(entry.price)) {
      throw new Error("A saved product has an invalid purchase format.");
    }
    const item = { id: entry.id, name: entry.name, price: entry.price };
    priceableItems.push(item);
    if (entry.category === "Comida" || entry.category === "Bebida") {
      servicePurchaseItems.push(item);
    }
  }
  for (const entry of currentCombos as unknown[]) {
    if (!isRecord(entry) || typeof entry.id !== "string" ||
      typeof entry.name !== "string" || !isValidPrice(entry.price)) {
      throw new Error("A saved combo has an invalid purchase format.");
    }
    const item = { id: entry.id, name: entry.name, price: entry.price };
    priceableItems.push(item);
    servicePurchaseItems.push(item);
  }

  const seenIds = new Set<string>();
  for (const item of priceableItems) {
    if (!item.id.trim() || seenIds.has(item.id)) {
      throw new Error("The saved service catalog contains duplicate or empty IDs.");
    }
    seenIds.add(item.id);
  }
  return { priceableItems, servicePurchaseItems };
}

function isPortalPartnerList(value: unknown): value is PortalPartner[] {
  return Array.isArray(value) && value.every((entry) =>
    isRecord(entry) &&
    typeof entry.id === "string" &&
    typeof entry.name === "string" &&
    typeof entry.validFrom === "string" &&
    typeof entry.initials === "string" &&
    typeof entry.active === "boolean" &&
    (entry.image === undefined || typeof entry.image === "string") &&
    (entry.benefit === undefined || typeof entry.benefit === "string"),
  );
}

async function loadCurrentPartners(admin: ReturnType<typeof createSupabaseAdmin>) {
  const { data, error } = await admin
    .from("website_content")
    .select("value")
    .eq("key", "partners")
    .maybeSingle();
  if (error) throw new Error(`Could not read the public partner list: ${error.message}`);
  if (data?.value === null || data?.value === undefined) return defaultPartners;
  if (!isPortalPartnerList(data.value)) {
    throw new Error("The saved partner list has an invalid format.");
  }
  return data.value;
}

async function loadWeeklyPunchEntries(
  admin: ReturnType<typeof createSupabaseAdmin>,
  locationId: string | null,
  weekStart: string,
  weekEnd: string,
) {
  if (!locationId) throw new Error("Cannot load weekly punches without an assigned location.");
  const weekStartAt = getMadridDateStart(weekStart);
  const weekEndAt = getMadridDateStart(weekEnd);
  const pageSize = 1000;
  const entries: {
    employee_id: string;
    clock_in: string;
    clock_out: string | null;
  }[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await admin
      .from("employee_time_entries")
      .select("id, employee_id, clock_in, clock_out")
      .eq("location_id", locationId)
      .lt("clock_in", weekEndAt)
      // Include in-week starts and earlier punches that have since been closed.
      .or(`clock_in.gte.${weekStartAt},and(clock_in.lt.${weekStartAt},clock_out.gte.${weekStartAt})`)
      .order("clock_in", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Could not read weekly employee punches: ${error.message}`);

    const page = data ?? [];
    entries.push(...page);
    if (page.length < pageSize) break;
    offset += page.length;
  }

  return { data: entries, error: null };
}

async function getEmployeeProfile() {
  const profile = await getCurrentProfile();
  if (!profile) return { response: errorResponse("Inicia sesión para acceder al portal.", 401) };
  if (!profile.portal_access_enabled) {
    return { response: errorResponse("El acceso al portal está desactivado.", 403) };
  }
  if (profile.role !== "employee" || !profile.location_id) {
    return { response: errorResponse("Este módulo solo está disponible para empleados con local asignado.", 403) };
  }
  return { profile };
}

export async function GET(request: Request) {
  try {
    const auth = await getEmployeeProfile();
    if (auth.response) return auth.response;

    const { profile } = auth;
    const admin = createSupabaseAdmin();
    const today = getMadridDate();
    const weekStart = getMadridWeekStart(today);
    const weekEnd = addCalendarDays(weekStart, 7);
    const url = new URL(request.url);
    const section = url.searchParams.get("section") ?? "home";
    if (!["home", "documents", "calculator", "benefits", "fridge", "rascas", "timeclock", "sams-sapd"].includes(section)) {
      return errorResponse("La sección del portal no es válida.");
    }
    const from = url.searchParams.get("from") ?? weekStart;
    const to = url.searchParams.get("to") ?? today;
    const fridgeWeekStart = url.searchParams.get("fridgeWeek") ?? weekStart;

    if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) {
      return errorResponse("El intervalo de fechas no es válido.");
    }
    const currentServiceCatalog = section === "sams-sapd" || section === "calculator"
      ? await loadServicePurchaseCatalog(admin)
      : null;
    const currentPartners = section === "benefits"
      ? await loadCurrentPartners(admin)
      : null;
    if (
      !isCalendarDate(fridgeWeekStart) ||
      getMadridWeekStart(fridgeWeekStart) !== fridgeWeekStart ||
      fridgeWeekStart > weekStart ||
      fridgeWeekStart < addCalendarDays(weekStart, -28)
    ) {
      return errorResponse("La semana de consumo seleccionada no es válida.");
    }

    const filterStart = getMadridDateStart(from);
    const filterEnd = getMadridDateStart(addCalendarDays(to, 1));
    const fridgeWeekEnd = addCalendarDays(fridgeWeekStart, 7);
    const loadHome = section === "home";
    const loadFridge = section === "fridge";
    const loadRascas = section === "rascas";
    const loadTimeclock = section === "timeclock";
    const loadServicePurchases = section === "sams-sapd";
    const loadEmployees = loadHome || loadFridge;
    const skippedQuery = Promise.resolve({ data: null, error: null });
    const [
      announcementsResult,
      mandatoryAnnouncementsResult,
      buyersResult,
      ownPunchesResult,
      rankingResult,
      employeesResult,
      workingPunchesResult,
      fridgeResult,
      settlementsResult,
      suggestionsResult,
      servicePurchasesResult,
    ] = await Promise.all([
      loadHome
        ? admin
          .from("employee_announcements")
          .select("id, title, body, created_at")
          .eq("location_id", profile.location_id)
          .order("created_at", { ascending: false })
          .limit(30)
        : skippedQuery,
      admin
        .from("employee_announcements")
        .select("id, title, body, created_at")
        .eq("location_id", profile.location_id)
        .eq("requires_acknowledgement", true)
        .order("created_at", { ascending: true })
        .limit(1000),
      loadRascas
        ? admin
          .from("rasca_daily_buyers")
          .select("id, buyer_name, tickets")
          .eq("location_id", profile.location_id)
          .eq("buyer_date", today)
          .order("buyer_name_key")
        : skippedQuery,
      loadTimeclock
        ? admin
          .from("employee_time_entries")
          .select("id, clock_in, clock_out")
          .eq("employee_id", profile.id)
          .gte("clock_in", filterStart)
          .lt("clock_in", filterEnd)
          .order("clock_in", { ascending: false })
          .limit(1000)
        : skippedQuery,
      loadHome
        ? loadWeeklyPunchEntries(admin, profile.location_id, weekStart, weekEnd)
        : skippedQuery,
      loadEmployees
        ? admin
          .from("profiles")
          .select("id, username, display_name")
          .eq("role", "employee")
          .eq("location_id", profile.location_id)
          .order("display_name", { ascending: true })
        : skippedQuery,
      loadHome
        ? admin
          .from("employee_time_entries")
          .select("employee_id, clock_in")
          .eq("location_id", profile.location_id)
          .is("clock_out", null)
          .order("clock_in", { ascending: true })
        : skippedQuery,
      loadFridge
        ? admin
          .from("employee_fridge_consumptions")
          .select("id, employee_id, consumed_on, consumed_at")
          .eq("location_id", profile.location_id)
          .gte("consumed_on", fridgeWeekStart)
          .lt("consumed_on", fridgeWeekEnd)
          .order("consumed_at", { ascending: false })
        : skippedQuery,
      loadFridge
        ? admin
          .from("employee_fridge_settlements")
          .select("employee_id, paid_at")
          .eq("location_id", profile.location_id)
          .eq("week_start", fridgeWeekStart)
        : skippedQuery,
      loadHome && profile.canManageAllLocations
        ? admin
          .from("employee_suggestions")
          .select("id, body, created_at")
          .eq("location_id", profile.location_id)
          .order("created_at", { ascending: false })
          .limit(100)
        : Promise.resolve({ data: [], error: null }),
      loadServicePurchases
        ? admin
          .from("employee_service_purchases")
          .select("id, department, badge_number, product_id, product_name, quantity, line_total, purchase_date, created_at")
          .eq("location_id", profile.location_id)
          .eq("week_start", weekStart)
          .order("created_at", { ascending: false })
          .limit(1000)
        : skippedQuery,
    ]);

    const mandatoryAnnouncementIds = (mandatoryAnnouncementsResult.data ?? [])
      .map((announcement) => announcement.id);
    const announcementReadsResult = mandatoryAnnouncementIds.length
      ? await admin
        .from("employee_announcement_reads")
        .select("announcement_id")
        .eq("employee_id", profile.id)
        .in("announcement_id", mandatoryAnnouncementIds)
      : { data: [], error: null };

    const results = [
      announcementsResult,
      mandatoryAnnouncementsResult,
      announcementReadsResult,
      buyersResult,
      ownPunchesResult,
      rankingResult,
      employeesResult,
      workingPunchesResult,
      fridgeResult,
      settlementsResult,
      suggestionsResult,
      servicePurchasesResult,
    ];
    const failedResult = results.find((result) => result.error);
    if (failedResult?.error) {
      if (
        loadServicePurchases &&
        servicePurchasesResult.error?.message.includes("purchase_date")
      ) {
        return errorResponse(
          "El registro diario de compras no está preparado. Aplica la migración 20261219000000_sams_sapd_daily_pack_limit.sql.",
          503,
        );
      }
      console.error("[employee-portal] Could not load portal data:", failedResult.error.message);
      return errorResponse("No se pudieron cargar los datos del portal.", 503);
    }

    const employees = employeesResult.data ?? [];
    const readAnnouncementIds = new Set(
      (announcementReadsResult.data ?? []).map((receipt) => receipt.announcement_id),
    );
    const pendingAnnouncements = (mandatoryAnnouncementsResult.data ?? [])
      .filter((announcement) => !readAnnouncementIds.has(announcement.id));
    const employeeById = new Map(
      employees.map((employee) => [
        employee.id,
        employee.display_name?.trim() || employee.username,
      ]),
    );
    const weekStartTimestamp = new Date(getMadridDateStart(weekStart)).getTime();
    const weekEndTimestamp = new Date(getMadridDateStart(weekEnd)).getTime();
    const nowTimestamp = Date.now();
    const rankingSeconds = new Map<string, number>();
    for (const entry of rankingResult.data ?? []) {
      const clockIn = new Date(entry.clock_in).getTime();
      const clockOut = entry.clock_out ? new Date(entry.clock_out).getTime() : nowTimestamp;
      if (!Number.isFinite(clockIn) || !Number.isFinite(clockOut)) continue;
      const seconds = Math.max(
        0,
        (Math.min(clockOut, weekEndTimestamp) - Math.max(clockIn, weekStartTimestamp)) / 1000,
      );
      rankingSeconds.set(entry.employee_id, (rankingSeconds.get(entry.employee_id) ?? 0) + seconds);
    }
    const ranking = employees
      .map((employee) => ({
        employeeId: employee.id,
        name: employee.display_name?.trim() || employee.username,
        seconds: rankingSeconds.get(employee.id) ?? 0,
      }))
      .sort((left, right) => right.seconds - left.seconds || left.name.localeCompare(right.name, "es"));
    const workingEmployees = (workingPunchesResult.data ?? []).map((punch) => ({
      employeeId: punch.employee_id,
      name: employeeById.get(punch.employee_id) ?? "Empleado",
      clockIn: punch.clock_in,
    }));

    const fridgeRows = fridgeResult.data ?? [];
    const dailyCounts = new Map<string, number>();
    for (const row of fridgeRows) {
      const key = `${row.employee_id}:${row.consumed_on}`;
      dailyCounts.set(key, (dailyCounts.get(key) ?? 0) + 1);
    }
    const fridgeTotals = new Map<string, { count: number; due: number }>();
    for (const row of fridgeRows) {
      const current = fridgeTotals.get(row.employee_id) ?? { count: 0, due: 0 };
      current.count += 1;
      fridgeTotals.set(row.employee_id, current);
    }
    for (const [key, count] of dailyCounts) {
      const employeeId = key.slice(0, key.lastIndexOf(":"));
      const current = fridgeTotals.get(employeeId);
      if (current) current.due += Math.max(0, count - 1) * 230;
    }

    const settlementByEmployee = new Map(
      (settlementsResult.data ?? []).map((settlement) => [
        settlement.employee_id,
        settlement.paid_at,
      ]),
    );
    const fridgeSummary = Array.from(fridgeTotals.entries())
      .map(([employeeId, total]) => ({
        employeeId,
        name: employeeById.get(employeeId) ?? "Empleado",
        count: total.count,
        due: Math.round(total.due * 100) / 100,
        paidAt: settlementByEmployee.get(employeeId) ?? null,
      }))
      .sort((left, right) => left.name.localeCompare(right.name, "es"));
    const ownFridgeRows = fridgeRows
      .filter((row) => row.employee_id === profile.id)
      .map((row) => ({
        id: row.id,
        consumedOn: row.consumed_on,
        consumedAt: row.consumed_at,
      }));

    return NextResponse.json({
      today,
      weekStart,
      weekEnd: addCalendarDays(weekEnd, -1),
      employeeName: profile.display_name?.trim() || profile.username,
      canManageAllLocations: profile.canManageAllLocations,
      announcements: announcementsResult.data ?? [],
      pendingAnnouncements,
      buyers: buyersResult.data ?? [],
      punches: ownPunchesResult.data ?? [],
      ranking,
      workingEmployees,
      fridge: {
        weekStart: fridgeWeekStart,
        weekEnd: addCalendarDays(fridgeWeekEnd, -1),
        mine: ownFridgeRows,
        mineDue: fridgeSummary.find((row) => row.employeeId === profile.id)?.due ?? 0,
        minePaidAt: settlementByEmployee.get(profile.id) ?? null,
        summary: profile.canManageAllLocations ? fridgeSummary : [],
      },
      suggestions: suggestionsResult.data ?? [],
      samsSapdPurchases: (servicePurchasesResult.data ?? []).map((purchase) => ({
        id: purchase.id,
        department: purchase.department,
        badgeNumber: purchase.badge_number,
        productId: purchase.product_id,
        productName: purchase.product_name,
        quantity: purchase.quantity,
        lineTotal: Number(purchase.line_total),
        purchaseDate: purchase.purchase_date,
        createdAt: purchase.created_at,
      })),
      ...(currentServiceCatalog ? { catalogItems: currentServiceCatalog.priceableItems } : {}),
      ...(section === "sams-sapd" && currentServiceCatalog
        ? { servicePurchaseItems: currentServiceCatalog.servicePurchaseItems }
        : {}),
      ...(currentPartners ? { partners: currentPartners } : {}),
    });
  } catch (error) {
    console.error(
      "[employee-portal] Request failed:",
      error instanceof Error ? error.message : "Unknown employee portal error",
    );
    return errorResponse("No se pudo completar la solicitud del portal.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getEmployeeProfile();
    if (auth.response) return auth.response;

    const { profile } = auth;
    const body = await readJson(request);
    if (!body || typeof body.action !== "string") {
      return errorResponse("La solicitud no tiene una acción válida.");
    }

    const admin = createSupabaseAdmin();
    if (body.action === "read-announcement") {
      const announcementId = typeof body.announcementId === "string"
        ? body.announcementId
        : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(announcementId)) {
        return errorResponse("El anuncio seleccionado no es válido.");
      }

      const { data: announcement, error: announcementError } = await admin
        .from("employee_announcements")
        .select("id")
        .eq("id", announcementId)
        .eq("location_id", profile.location_id)
        .eq("requires_acknowledgement", true)
        .maybeSingle();
      if (announcementError) {
        console.error("[employee-portal] Could not verify announcement:", announcementError.message);
        return errorResponse("No se pudo comprobar el anuncio.", 503);
      }
      if (!announcement) return errorResponse("El anuncio no está disponible para tu local.", 404);

      const { error } = await admin
        .from("employee_announcement_reads")
        .upsert(
          { announcement_id: announcement.id, employee_id: profile.id },
          { onConflict: "announcement_id,employee_id", ignoreDuplicates: true },
        );
      if (error) {
        console.error("[employee-portal] Could not acknowledge announcement:", error.message);
        return errorResponse("No se pudo guardar la confirmación de lectura.", 503);
      }
      return NextResponse.json({ ok: true });
    }

    if (body.action === "clock-in") {
      const { data: settings, error: settingsError } = await admin
        .from("employee_portal_settings")
        .select("clock_in_enabled")
        .eq("key", "main")
        .maybeSingle();
      if (settingsError) {
        console.error("[employee-portal] Could not read service settings:", settingsError.message);
        return errorResponse("No se pudo comprobar el estado del servicio.", 503);
      }
      if (settings && !settings.clock_in_enabled) {
        return errorResponse("La directiva ha pausado temporalmente las entradas de servicio.", 403);
      }
      const { data: openEntry, error } = await admin
        .from("employee_time_entries")
        .insert({
          employee_id: profile.id,
          location_id: profile.location_id,
        })
        .select("id, clock_in")
        .single();
      if (error) {
        if (error.code === "23505") {
          const { data: existingOpenPunch, error: existingPunchError } = await admin
            .from("employee_time_entries")
            .select("clock_in")
            .eq("employee_id", profile.id)
            .is("clock_out", null)
            .maybeSingle();
          if (existingPunchError) {
            console.error("[employee-portal] Could not read existing open punch:", existingPunchError.message);
            return errorResponse("Ya existe un fichaje abierto, pero no se pudo consultar.", 503);
          }
          return NextResponse.json(
            {
              error: "Ya tienes un fichaje abierto.",
              openPunch: existingOpenPunch,
            },
            { status: 409 },
          );
        }
        console.error("[employee-portal] Clock-in failed:", error.message);
        return errorResponse("No se pudo iniciar el fichaje.", 503);
      }
      await publishPortalRefresh("timeclock");
      return NextResponse.json({ ok: true, openPunch: openEntry });
    }

    if (body.action === "clock-out") {
      const { data: openEntry, error: readError } = await admin
        .from("employee_time_entries")
        .select("id")
        .eq("employee_id", profile.id)
        .is("clock_out", null)
        .maybeSingle();
      if (readError) {
        console.error("[employee-portal] Open punch lookup failed:", readError.message);
        return errorResponse("No se pudo consultar el fichaje abierto.", 503);
      }
      if (!openEntry) return errorResponse("No tienes ningún fichaje abierto.", 409);

      const { data: closedEntry, error } = await admin
        .from("employee_time_entries")
        .update({ clock_out: new Date().toISOString() })
        .eq("id", openEntry.id)
        .eq("employee_id", profile.id)
        .is("clock_out", null)
        .select("id, clock_out")
        .maybeSingle();
      if (error) {
        console.error("[employee-portal] Clock-out failed:", error.message);
        return errorResponse("No se pudo cerrar el fichaje.", 503);
      }
      if (!closedEntry) return errorResponse("El fichaje ya se había cerrado.", 409);
      await publishPortalRefresh("timeclock");
      return NextResponse.json({ ok: true, clockOut: closedEntry.clock_out });
    }

    if (body.action === "fridge") {
      const { data, error } = await admin.rpc("record_employee_fridge_consumption", {
        p_employee_id: profile.id,
        p_location_id: profile.location_id,
      });
      if (error) {
        console.error("[employee-portal] Fridge consumption failed:", error.message);
        return errorResponse("No se pudo anotar el consumo.", 503);
      }
      await publishPortalRefresh("fridge");
      return NextResponse.json({ ok: true, dayCount: data });
    }

    if (body.action === "rasca") {
      const buyerName = typeof body.buyerName === "string"
        ? body.buyerName.normalize("NFC").trim().replace(/\s+/g, " ")
        : "";
      const tickets = typeof body.tickets === "string" || typeof body.tickets === "number"
        ? Number(body.tickets)
        : NaN;
      if (buyerName.length < 2 || buyerName.length > 100) {
        return errorResponse("El nombre debe tener entre 2 y 100 caracteres.");
      }
      if (!Number.isInteger(tickets) || tickets < 1 || tickets > 10) {
        return errorResponse("La cantidad de rascas debe ser un número del 1 al 10.");
      }
      const { data, error } = await admin.rpc("record_rasca_buyer", {
        p_employee_id: profile.id,
        p_location_id: profile.location_id,
        p_buyer_name: buyerName,
        p_tickets: tickets,
      });
      if (error) {
        const status = error.message.includes("Daily maximum of 10 tickets reached") ? 409 : 503;
        if (status === 503) {
          console.error("[employee-portal] Rasca buyer recording failed:", error.code, error.message);
        }
        const quantityFunctionUnavailable = error.code === "PGRST202" ||
          (error.code === "42883" && error.message.includes("record_rasca_buyer"));
        const ambiguousBuyerDate = error.code === "42702" &&
          error.message.includes("buyer_date");
        return errorResponse(
          status === 409
            ? "Esa venta superaría el máximo de 10 rascas para esta persona hoy."
            : quantityFunctionUnavailable
              ? "Supabase no tiene disponible la función actualizada de rascas. Aplica la migración 20261213000000_rasca_quantity.sql y vuelve a intentarlo."
              : ambiguousBuyerDate
                ? "La función de rascas de Supabase necesita una corrección. Aplica la migración 20261215000000_rasca_and_sams_sapd_rollup.sql y vuelve a intentarlo."
                : "No se pudo registrar la compra.",
          status,
        );
      }
      await publishPortalRefresh("rascas");
      return NextResponse.json({ ok: true, buyer: Array.isArray(data) ? data[0] : data });
    }

    if (body.action === "service-purchase") {
      const department = body.department;
      const badgeNumber = typeof body.badgeNumber === "string"
        ? body.badgeNumber.normalize("NFC").trim().replace(/\s+/g, " ")
        : "";
      const submittedItems = body.items;
      let currentServicePurchaseItems: ServicePurchaseItem[];
      try {
        currentServicePurchaseItems = (await loadServicePurchaseCatalog(admin)).servicePurchaseItems;
      } catch (catalogError) {
        console.error(
          "[employee-portal] Could not load the current service catalog:",
          catalogError instanceof Error ? catalogError.message : "Unknown catalog error",
        );
        return errorResponse("No se pudo validar el catálogo actual.", 503);
      }

      if (department !== "sams" && department !== "sapd") {
        return errorResponse("El servicio seleccionado no es válido.");
      }
      if (!badgeNumber || badgeNumber.length > 30) {
        return errorResponse("Introduce un número de placa de hasta 30 caracteres.");
      }
      if (
        !Array.isArray(submittedItems) ||
        submittedItems.length < 1 ||
        submittedItems.length > currentServicePurchaseItems.length
      ) {
        return errorResponse("Añade al menos un producto o combo antes de confirmar la compra.");
      }
      const locationId = profile.location_id;
      if (!locationId) {
        return errorResponse("Tu cuenta no tiene un local asignado.", 403);
      }
      const validatedItems: {
        productId: string;
        productName: string;
        quantity: number;
        unitPrice: number;
      }[] = [];
      const seenProducts = new Set<string>();

      for (const submittedItem of submittedItems as unknown[]) {
        if (
          typeof submittedItem !== "object" ||
          submittedItem === null ||
          Array.isArray(submittedItem)
        ) {
          return errorResponse("La lista de productos no es válida.");
        }

        const item = submittedItem as Record<string, unknown>;
        const productId = typeof item.productId === "string" ? item.productId : "";
        const quantity = typeof item.quantity === "number" ? item.quantity : NaN;
        const product = currentServicePurchaseItems.find((candidate) => candidate.id === productId);
        if (!product || seenProducts.has(productId)) {
          return errorResponse("La compra contiene un producto no válido o repetido.");
        }
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
          return errorResponse("Cada cantidad debe ser un número entre 1 y 100.");
        }

        const unitPrice = Number(product.price.replace(/[^\d.]/g, ""));
        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
          console.error(`[employee-portal] Invalid catalog price for ${product.id}.`);
          return errorResponse("No se pudo validar el precio de un producto.", 503);
        }

        seenProducts.add(productId);
        validatedItems.push({
          productId: product.id,
          productName: product.name,
          quantity,
          unitPrice,
        });
      }

      const emergencyPacks = validatedItems.filter((item) =>
        item.productId === "combo-5x5" || item.productId === "combo-10x10",
      );
      if (emergencyPacks.length > 1 || emergencyPacks.some((item) => item.quantity !== 1)) {
        return errorResponse("Solo se permite un pack 5x5 o 10x10 por placa, servicio y día.");
      }

      const { data, error } = await admin.rpc("record_employee_service_purchase_batch", {
        p_employee_id: profile.id,
        p_location_id: locationId,
        p_department: department,
        p_badge_number: badgeNumber.toLocaleUpperCase("es"),
        p_items: validatedItems,
      });
      if (error) {
        if (error.message.includes("Emergency pack daily limit reached")) {
          return errorResponse("Esta placa ya ha comprado un pack 5x5 o 10x10 hoy en este servicio.", 409);
        }
        if (
          error.message.includes("Only one emergency pack") ||
          error.message.includes("An emergency pack must have quantity one")
        ) {
          return errorResponse("Solo se permite un pack 5x5 o 10x10 por placa, servicio y día.");
        }
        console.error("[employee-portal] Service purchase recording failed:", error.code, error.message);
        if (error.code === "PGRST202" || error.code === "42883") {
          return errorResponse(
            "Supabase no tiene disponible la función de registro de compras. Aplica las migraciones 20261215000000_rasca_and_sams_sapd_rollup.sql y 20261219000000_sams_sapd_daily_pack_limit.sql.",
            503,
          );
        }
        return errorResponse("No se pudo registrar la compra.", 503);
      }
      await publishPortalRefresh("service-purchases");
      return NextResponse.json({ ok: true, lineCount: data });
    }

    if (body.action === "suggestion") {
      const suggestion = typeof body.body === "string" ? body.body.trim() : "";
      if (suggestion.length < 10 || suggestion.length > 3000) {
        return errorResponse("La sugerencia debe tener entre 10 y 3000 caracteres.");
      }
      if (!(await consumeRateLimit(request, "employee-suggestion", profile.id, 3, 3600))) {
        return errorResponse("Has enviado varias sugerencias. Inténtalo de nuevo más tarde.", 429);
      }
      const { error } = await admin.from("employee_suggestions").insert({
        location_id: profile.location_id,
        body: suggestion,
      });
      if (error) {
        console.error("[employee-portal] Anonymous suggestion failed:", error.message);
        return errorResponse("No se pudo enviar la sugerencia.", 503);
      }
      await publishPortalRefresh("suggestions");

      try {
        await sendCommunityProposalEmbed({
          title: "Sugerencia anónima del personal",
          description: suggestion,
          color: 0x22d3ee,
          footer: { text: "Hungry Lynx · Buzón del personal" },
          timestamp: new Date().toISOString(),
        });
      } catch (notificationError) {
        console.error(
          "[employee-portal] Suggestion saved but Discord notification failed:",
          notificationError instanceof Error ? notificationError.message : "Unknown Discord error",
        );
        return NextResponse.json({
          ok: true,
          warning: "La sugerencia se guardó en el portal, pero no se pudo enviar al canal de Discord.",
        });
      }

      return NextResponse.json({ ok: true });
    }

    if (body.action === "announcement") {
      if (!profile.canManageAllLocations) {
        return errorResponse("Solo la directiva puede publicar anuncios.", 403);
      }
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const announcementBody = typeof body.body === "string" ? body.body.trim() : "";
      if (title.length < 2 || title.length > 120 || announcementBody.length < 2 || announcementBody.length > 5000) {
        return errorResponse("Revisa el título y el contenido del anuncio.");
      }
      const { error } = await admin.from("employee_announcements").insert({
        location_id: profile.location_id,
        created_by: profile.id,
        title,
        body: announcementBody,
        requires_acknowledgement: true,
      });
      if (error) {
        console.error("[employee-portal] Announcement creation failed:", error.message);
        return errorResponse("No se pudo publicar el anuncio.", 503);
      }
      await publishPortalRefresh("announcements");
      return NextResponse.json({ ok: true });
    }

    if (body.action === "settle-fridge") {
      if (!profile.canManageAllLocations) {
        return errorResponse("Solo la directiva puede cerrar cuentas.", 403);
      }
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
      const weekStart = typeof body.weekStart === "string" ? body.weekStart : "";
      const paid = body.paid === true;
      const currentWeekStart = getMadridWeekStart();
      if (
        !/^[0-9a-f-]{36}$/i.test(employeeId) ||
        !isCalendarDate(weekStart) ||
        getMadridWeekStart(weekStart) !== weekStart ||
        weekStart > currentWeekStart ||
        weekStart < addCalendarDays(currentWeekStart, -28)
      ) {
        return errorResponse("El empleado o la semana no son válidos.");
      }
      const { data: employee, error: employeeError } = await admin
        .from("profiles")
        .select("id")
        .eq("id", employeeId)
        .eq("role", "employee")
        .eq("location_id", profile.location_id)
        .maybeSingle();
      if (employeeError) {
        console.error("[employee-portal] Settlement employee lookup failed:", employeeError.message);
        return errorResponse("No se pudo comprobar el empleado.", 503);
      }
      if (!employee) return errorResponse("El empleado no pertenece a este local.", 404);

      const query = paid
        ? admin.from("employee_fridge_settlements").upsert(
          {
            location_id: profile.location_id,
            employee_id: employeeId,
            week_start: weekStart,
            paid_by: profile.id,
            paid_at: new Date().toISOString(),
          },
          { onConflict: "location_id,employee_id,week_start" },
        )
        : admin
          .from("employee_fridge_settlements")
          .delete()
          .eq("location_id", profile.location_id)
          .eq("employee_id", employeeId)
          .eq("week_start", weekStart);
      const { error } = await query;
      if (error) {
        console.error("[employee-portal] Fridge settlement update failed:", error.message);
        return errorResponse("No se pudo actualizar el estado de pago.", 503);
      }
      await publishPortalRefresh("fridge");
      return NextResponse.json({ ok: true });
    }

    return errorResponse("La acción solicitada no existe.");
  } catch (error) {
    console.error(
      "[employee-portal] Mutation failed:",
      error instanceof Error ? error.message : "Unknown employee portal error",
    );
    return errorResponse("No se pudo completar la operación.", 500);
  }
}
