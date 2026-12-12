"use client";

import Image from "next/image";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import combos from "./combo-data";
import partners from "./partner-data";
import products from "./product-data";
import { EmployeeGuides } from "./guides-admin";
import { subscribeToPortalRefresh } from "./lib/portal-realtime";
import samsLogo from "../images/logos-convenios/sams.png";
import sapdLogo from "../images/logos-convenios/sapd.png";
import type { PortalRefreshResource } from "./lib/portal-refresh-types";

type Announcement = {
  id: string;
  title: string;
  body: string;
  created_at: string;
};

type PortalCatalogItem = { id: string; name: string; price: string };
type PortalPartner = {
  id: string;
  name: string;
  validFrom: string;
  initials: string;
  active: boolean;
  image?: string;
  benefit?: string;
};

type PortalData = {
  today: string;
  weekStart: string;
  weekEnd: string;
  employeeName: string;
  canManageAllLocations: boolean;
  announcements: Announcement[];
  pendingAnnouncements: Announcement[];
  buyers: { id: string; buyer_name: string; tickets: number }[];
  punches: { id: string; clock_in: string; clock_out: string | null }[];
  ranking: { employeeId: string; name: string; seconds: number }[];
  workingEmployees: { employeeId: string; name: string; clockIn: string }[];
  samsSapdPurchases: {
    id: string;
    department: "sams" | "sapd";
    badgeNumber: string;
    productId: string;
    productName: string;
    quantity: number;
    lineTotal: number;
    purchaseDate: string;
    createdAt: string;
  }[];
  catalogItems?: PortalCatalogItem[];
  servicePurchaseItems?: PortalCatalogItem[];
  partners?: PortalPartner[];
  fridge: {
    weekStart: string;
    weekEnd: string;
    mine: { id: string; consumedOn: string; consumedAt: string }[];
    mineDue: number;
    minePaidAt: string | null;
    summary: {
      employeeId: string;
      name: string;
      count: number;
      due: number;
      paidAt: string | null;
    }[];
  };
  suggestions: { id: string; body: string; created_at: string }[];
};

export type EmployeePortalSection =
  | "home"
  | "documents"
  | "calculator"
  | "benefits"
  | "fridge"
  | "rascas"
  | "timeclock"
  | "sams-sapd"
  | "administration";

const sectionsForRefresh: Record<PortalRefreshResource, EmployeePortalSection[]> = {
  announcements: ["home"],
  catalog: ["calculator", "sams-sapd"],
  fridge: ["fridge"],
  guides: [],
  partners: ["benefits"],
  rascas: ["rascas"],
  "service-purchases": ["sams-sapd"],
  settings: ["timeclock"],
  suggestions: ["home"],
  timeclock: ["home", "timeclock"],
};

type PortalResponse = PortalData | { error: string };

const priceableItems = [
  ...products.map((item) => ({ id: item.id, name: item.name, price: item.price })),
  ...combos.map((item) => ({ id: item.id, name: item.name, price: item.price })),
];

const servicePurchaseProducts = products.filter(
  (item) => item.category === "Comida" || item.category === "Bebida",
);

const servicePurchaseItems = [
  ...servicePurchaseProducts.map(({ id, name, price }) => ({ id, name, price })),
  ...combos.map(({ id, name, price }) => ({ id, name, price })),
];
const defaultPortalPartners: PortalPartner[] = partners.map(({ image, ...partner }) => ({
  ...partner,
  image: image.src,
}));
const emergencyPackIds = new Set(["combo-5x5", "combo-10x10"]);
const serviceDepartments = [
  { id: "sams", name: "SAMS", logo: samsLogo },
  { id: "sapd", name: "SAPD", logo: sapdLogo },
] as const;
type ServiceDepartment = (typeof serviceDepartments)[number]["id"];

function isPortalData(value: PortalResponse): value is PortalData {
  return "today" in value;
}

function getPrice(price: string) {
  return Number(price.replace(/[^\d.]/g, "")) || 0;
}

function normalizeBadge(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleUpperCase("es");
}

function formatMoney(value: number) {
  return `$${value.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    dateStyle: "medium",
  }).format(new Date(`${value.slice(0, 10)}T12:00:00+01:00`));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatHours(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  return `${hours} h ${String(minutes).padStart(2, "0")} min`;
}

export default function EmployeeWorkspace({
  section,
}: {
  section: EmployeePortalSection;
}) {
  const [data, setData] = useState<PortalData | null>(null);
  const availablePriceableItems = data?.catalogItems ?? priceableItems;
  const availableServicePurchaseItems = data?.servicePurchaseItems ?? servicePurchaseItems;
  const availablePartners = data?.partners ?? defaultPortalPartners;
  const servicePurchaseItemById = useMemo(
    () => new Map(availableServicePurchaseItems.map((item) => [item.id, item])),
    [availableServicePurchaseItems],
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [announcementReadError, setAnnouncementReadError] = useState("");
  const [acknowledgingAnnouncementId, setAcknowledgingAnnouncementId] = useState<string | null>(null);
  const [rascaSearch, setRascaSearch] = useState("");
  const [clockFrom, setClockFrom] = useState("");
  const [clockTo, setClockTo] = useState("");
  const [fridgeWeek, setFridgeWeek] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [selectedItem, setSelectedItem] = useState(priceableItems[0]?.id ?? "");
  const [rascaQuantity, setRascaQuantity] = useState("1");
  const [serviceBadges, setServiceBadges] = useState<Record<ServiceDepartment, string>>({
    sams: "",
    sapd: "",
  });
  const [serviceCarts, setServiceCarts] = useState<
    Record<ServiceDepartment, Record<string, number>>
  >({ sams: {}, sapd: {} });
  const [selectedServiceItems, setSelectedServiceItems] = useState<
    Record<ServiceDepartment, string>
  >({
    sams: servicePurchaseItems[0]?.id ?? "",
    sapd: servicePurchaseItems[0]?.id ?? "",
  });
  const announcementReadButtonRef = useRef<HTMLButtonElement>(null);
  const mandatoryAnnouncementDialogRef = useRef<HTMLElement>(null);

  const loadData = useCallback(async (from?: string, to?: string, week?: string) => {
    const params = new URLSearchParams();
    params.set("section", section);
    if (from && to) {
      params.set("from", from);
      params.set("to", to);
    }
    if (week) params.set("fridgeWeek", week);
    const query = params.size ? `?${params.toString()}` : "";
    setLoading(true);
    try {
      const response = await fetch(`/api/portal/employee${query}`, {
        cache: "no-store",
      });
      const result: PortalResponse = await response.json();
      if (!response.ok || !isPortalData(result)) {
        setNotice("error" in result ? result.error : "No se pudo cargar el portal.");
        return;
      }
      setData(result);
      setClockFrom(from ?? result.weekStart);
      setClockTo(to ?? result.today);
      setFridgeWeek(result.fridge.weekStart);
    } catch (error) {
      console.error("[employee-workspace] Could not load the portal:", error);
      setNotice("No se pudo conectar con el portal. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }, [section]);

  const refreshCurrentData = useCallback(async () => {
    const params = new URLSearchParams({ section });
    if (section === "timeclock" && clockFrom && clockTo) {
      params.set("from", clockFrom);
      params.set("to", clockTo);
    }
    if (section === "fridge" && fridgeWeek) params.set("fridgeWeek", fridgeWeek);

    try {
      const response = await fetch(`/api/portal/employee?${params.toString()}`, {
        cache: "no-store",
      });
      const result: PortalResponse = await response.json();
      if (!response.ok || !isPortalData(result)) {
        throw new Error("error" in result ? result.error : "No se pudieron actualizar los datos.");
      }
      setData(result);
    } catch (error) {
      console.error("[employee-workspace] Could not refresh the active section:", error);
      setNotice(
        error instanceof Error
          ? error.message
          : "No se pudieron actualizar los datos del portal.",
      );
    }
  }, [clockFrom, clockTo, fridgeWeek, section]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (section === "documents") return;
    return subscribeToPortalRefresh((resource) => {
      if (sectionsForRefresh[resource].includes(section)) {
        void refreshCurrentData();
      }
    });
  }, [refreshCurrentData, section]);

  useEffect(() => {
    setSelectedItem((current) =>
      availablePriceableItems.some((item) => item.id === current)
        ? current
        : availablePriceableItems[0]?.id ?? "",
    );
    setCart((current) => {
      const nextEntries = Object.entries(current).filter(([id]) =>
        availablePriceableItems.some((item) => item.id === id),
      );
      return nextEntries.length === Object.keys(current).length
        ? current
        : Object.fromEntries(nextEntries);
    });
  }, [availablePriceableItems]);

  useEffect(() => {
    const firstItemId = availableServicePurchaseItems[0]?.id ?? "";
    setSelectedServiceItems((current) => {
      const next = { ...current };
      for (const department of serviceDepartments) {
        if (!servicePurchaseItemById.has(next[department.id])) {
          next[department.id] = firstItemId;
        }
      }
      return next;
    });
    setServiceCarts((current) => {
      let changed = false;
      const next = { ...current };
      for (const department of serviceDepartments) {
        const validItems = Object.entries(current[department.id]).filter(([id]) =>
          servicePurchaseItemById.has(id),
        );
        if (validItems.length !== Object.keys(current[department.id]).length) {
          next[department.id] = Object.fromEntries(validItems);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [availableServicePurchaseItems, servicePurchaseItemById]);

  const activeMandatoryAnnouncement = data?.pendingAnnouncements[0] ?? null;
  const activeMandatoryAnnouncementId = activeMandatoryAnnouncement?.id;

  useEffect(() => {
    if (!activeMandatoryAnnouncementId) return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = window.requestAnimationFrame(() => {
      announcementReadButtonRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [activeMandatoryAnnouncementId]);

  useEffect(() => {
    if (acknowledgingAnnouncementId) {
      mandatoryAnnouncementDialogRef.current?.focus();
    } else if (activeMandatoryAnnouncementId) {
      announcementReadButtonRef.current?.focus();
    }
  }, [acknowledgingAnnouncementId, activeMandatoryAnnouncementId]);

  useEffect(() => {
    if (section !== "home") return;

    const refreshAfterClockChange = () => {
      void loadData();
    };
    window.addEventListener("employee-clock-changed", refreshAfterClockChange);
    const timer = window.setInterval(() => {
      void loadData();
    }, 60_000);
    return () => {
      window.removeEventListener("employee-clock-changed", refreshAfterClockChange);
      window.clearInterval(timer);
    };
  }, [loadData, section]);

  const submitAction = useCallback(async (
    action: string,
    fields: Record<
      string,
      string | boolean | { productId: string; quantity: number }[]
    >,
    successMessage: string,
    refresh = true,
    endpoint = "/api/portal/employee",
  ) => {
    setBusy(action);
    setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...fields }),
      });
      const result = await response.json() as { error?: string; warning?: string };
      if (!response.ok) {
        setNotice(result.error ?? "No se pudo completar la operación.");
        return false;
      }
      setNotice(result.warning ?? successMessage);
      if (refresh) await loadData(clockFrom, clockTo, fridgeWeek || undefined);
      return true;
    } catch (error) {
      console.error(`[employee-workspace] Action ${action} failed:`, error);
      setNotice("No se pudo conectar con el portal. Inténtalo de nuevo.");
      return false;
    } finally {
      setBusy(null);
    }
  }, [clockFrom, clockTo, fridgeWeek, loadData]);

  async function deleteAnnouncement(announcement: Announcement) {
    if (!window.confirm(`¿Quieres eliminar el anuncio «${announcement.title}»? Esta acción no se puede deshacer.`)) {
      return;
    }

    await submitAction(
      "delete-record",
      { resource: "announcements", id: announcement.id },
      "Anuncio eliminado.",
      true,
      "/api/admin/portal",
    );
  }

  async function stopEmployeeClock(employee: PortalData["workingEmployees"][number]) {
    if (!window.confirm(`¿Quieres cerrar el fichaje de ${employee.name}?`)) return;

    await submitAction(
      "clock-out",
      { employeeId: employee.employeeId },
      `Fichaje de ${employee.name} cerrado.`,
      true,
      "/api/admin/portal",
    );
  }

  async function acknowledgeAnnouncement(announcementId: string) {
    setAcknowledgingAnnouncementId(announcementId);
    setAnnouncementReadError("");
    try {
      const response = await fetch("/api/portal/employee", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "read-announcement", announcementId }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setAnnouncementReadError(result.error ?? "No se pudo guardar la confirmación de lectura.");
        return;
      }

      setData((current) => current
        ? {
          ...current,
          pendingAnnouncements: current.pendingAnnouncements.filter(
            (announcement) => announcement.id !== announcementId,
          ),
        }
        : current);
    } catch (error) {
      console.error("[employee-workspace] Could not acknowledge announcement:", error);
      setAnnouncementReadError("No se pudo conectar con el portal. Inténtalo de nuevo.");
    } finally {
      setAcknowledgingAnnouncementId(null);
    }
  }

  const filteredBuyers = useMemo(() => {
    const query = rascaSearch.trim().toLocaleLowerCase("es");
    return [...(data?.buyers ?? [])]
      .filter((buyer) => buyer.buyer_name.toLocaleLowerCase("es").includes(query))
      .sort((left, right) => left.buyer_name.localeCompare(right.buyer_name, "es"));
  }, [data?.buyers, rascaSearch]);

  const dailyFridgeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const consumption of data?.fridge.mine ?? []) {
      counts.set(consumption.consumedOn, (counts.get(consumption.consumedOn) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort(([left], [right]) => right.localeCompare(left));
  }, [data?.fridge.mine]);

  const filteredCart = availablePriceableItems.filter((item) => (cart[item.id] ?? 0) > 0);
  const cartTotal = filteredCart.reduce(
    (total, item) => total + getPrice(item.price) * (cart[item.id] ?? 0),
    0,
  );

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
    action: string,
    successMessage: string,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const fields = Object.fromEntries(
      Array.from(formData.entries()).map(([key, value]) => [key, String(value)]),
    );
    const sent = await submitAction(action, fields, successMessage);
    if (sent) {
      form.reset();
      if (action === "rasca") setRascaQuantity("1");
    }
  }

  function addServiceCartItem(department: ServiceDepartment) {
    const productId = selectedServiceItems[department];
    if (!servicePurchaseItemById.has(productId)) return;
    if (emergencyPackIds.has(productId)) {
      const packInCart = Object.entries(serviceCarts[department]).some(
        ([id, quantity]) => emergencyPackIds.has(id) && quantity > 0,
      );
      if (packInCart || hasDailyEmergencyPackPurchase(department)) {
        setNotice("Esta placa solo puede comprar un pack 5x5 o 10x10 por día en este servicio.");
        return;
      }
    }
    setServiceCarts((current) => ({
      ...current,
      [department]: {
        ...current[department],
        [productId]: Math.min(100, (current[department][productId] ?? 0) + 1),
      },
    }));
  }

  function adjustServiceCartItem(
    department: ServiceDepartment,
    productId: string,
    change: number,
  ) {
    setServiceCarts((current) => {
      if (
        change > 0 &&
        emergencyPackIds.has(productId) &&
        (current[department][productId] >= 1 ||
          Object.entries(current[department]).some(
            ([id, quantity]) => id !== productId && emergencyPackIds.has(id) && quantity > 0,
          ))
      ) {
        return current;
      }
      const quantity = Math.min(
        100,
        Math.max(0, (current[department][productId] ?? 0) + change),
      );
      const departmentCart = { ...current[department] };
      if (quantity === 0) {
        delete departmentCart[productId];
      } else {
        departmentCart[productId] = quantity;
      }
      return { ...current, [department]: departmentCart };
    });
  }

  async function confirmServicePurchase(department: ServiceDepartment) {
    const badgeNumber = serviceBadges[department].trim();
    const items = Object.entries(serviceCarts[department])
      .filter(([productId]) => servicePurchaseItemById.has(productId))
      .map(([productId, quantity]) => ({ productId, quantity }));
    const emergencyPacks = items.filter((item) => emergencyPackIds.has(item.productId));
    if (!badgeNumber) {
      setNotice("Introduce el número de placa antes de confirmar la compra.");
      return;
    }
    if (!items.length) {
      setNotice("Añade al menos un producto o combo al carrito.");
      return;
    }
    if (emergencyPacks.length > 1 || emergencyPacks.some((item) => item.quantity !== 1)) {
      setNotice("Solo se permite un pack 5x5 o 10x10 por placa, servicio y día.");
      return;
    }
    if (emergencyPacks.length && hasDailyEmergencyPackPurchase(department)) {
      setNotice("Esta placa ya ha comprado un pack 5x5 o 10x10 hoy en este servicio.");
      return;
    }

    const departmentName = serviceDepartments.find(
      (item) => item.id === department,
    )?.name ?? department;
    const sent = await submitAction(
      "service-purchase",
      { department, badgeNumber, items },
      `Compra de ${departmentName} confirmada.`,
    );
    if (sent) {
      setServiceCarts((current) => ({ ...current, [department]: {} }));
    }
  }

  function hasDailyEmergencyPackPurchase(department: ServiceDepartment) {
    const badge = normalizeBadge(serviceBadges[department]);
    return Boolean(badge && data?.samsSapdPurchases.some((purchase) =>
      purchase.department === department &&
      normalizeBadge(purchase.badgeNumber) === badge &&
      purchase.purchaseDate === data.today &&
      emergencyPackIds.has(purchase.productId),
    ));
  }

  async function deleteAdminRecord(
    resource: "rascas" | "servicePurchases",
    id: string,
    description: string,
  ) {
    if (!window.confirm(`¿Quieres eliminar ${description}? Esta acción no se puede deshacer.`)) {
      return;
    }

    await submitAction(
      "delete-record",
      { resource, id },
      "Registro eliminado.",
      true,
      "/api/admin/portal",
    );
  }

  async function handleDateFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await loadData(clockFrom, clockTo);
  }

  function addToCart() {
    if (!availablePriceableItems.some((item) => item.id === selectedItem)) return;
    setCart((current) => ({ ...current, [selectedItem]: (current[selectedItem] ?? 0) + 1 }));
  }

  function updateCart(itemId: string, change: number) {
    setCart((current) => {
      const quantity = Math.max(0, (current[itemId] ?? 0) + change);
      if (quantity === 0) {
        const next = { ...current };
        delete next[itemId];
        return next;
      }
      return { ...current, [itemId]: quantity };
    });
  }

  return (
    <section className="employee-workspace" aria-label="Espacio de trabajo del empleado">
      {activeMandatoryAnnouncement && (
        <div className="mandatory-announcement-backdrop">
          <section
            className="mandatory-announcement-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mandatory-announcement-title"
            aria-describedby="mandatory-announcement-body"
            ref={mandatoryAnnouncementDialogRef}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === "Escape" || event.key === "Tab") {
                event.preventDefault();
                if (acknowledgingAnnouncementId === activeMandatoryAnnouncement.id) {
                  mandatoryAnnouncementDialogRef.current?.focus();
                } else {
                  announcementReadButtonRef.current?.focus();
                }
              }
            }}
          >
            <p className="eyebrow">COMUNICACIÓN INTERNA · LECTURA OBLIGATORIA</p>
            <h2 id="mandatory-announcement-title">{activeMandatoryAnnouncement.title}</h2>
            <time dateTime={activeMandatoryAnnouncement.created_at}>
              {formatDateTime(activeMandatoryAnnouncement.created_at)}
            </time>
            <p className="mandatory-announcement-body" id="mandatory-announcement-body">
              {activeMandatoryAnnouncement.body}
            </p>
            {announcementReadError && (
              <p className="mandatory-announcement-error" role="alert">
                {announcementReadError}
              </p>
            )}
            <button
              className="employee-button mandatory-announcement-confirm"
              disabled={acknowledgingAnnouncementId === activeMandatoryAnnouncement.id}
              onClick={() => void acknowledgeAnnouncement(activeMandatoryAnnouncement.id)}
              ref={announcementReadButtonRef}
              type="button"
            >
              {acknowledgingAnnouncementId === activeMandatoryAnnouncement.id
                ? "Guardando confirmación…"
                : "Marcar como leído y continuar"}
            </button>
          </section>
        </div>
      )}
      {notice && <p className="employee-notice" role="status">{notice}</p>}

      {loading && !data ? (
        <p className="employee-loading" role="status">Cargando el espacio de trabajo…</p>
      ) : data ? (
        <div className="employee-module-grid">
          {section === "home" && <section className="employee-module-card employee-module-card-wide" id="employee-announcements">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">COMUNICACIÓN INTERNA</p>
                <h3>Tablón de anuncios</h3>
              </div>
            </div>
            {data.canManageAllLocations && (
              <form className="employee-form" onSubmit={(event) => void handleSubmit(event, "announcement", "Anuncio publicado.")}>
                <label htmlFor="announcement-title">Nuevo anuncio</label>
                <input id="announcement-title" name="title" maxLength={120} placeholder="Título" required />
                <textarea name="body" maxLength={5000} rows={3} placeholder="Escribe el anuncio para el equipo…" required />
                <button className="employee-button" disabled={busy === "announcement"} type="submit">
                  {busy === "announcement" ? "Publicando…" : "Publicar anuncio"}
                </button>
              </form>
            )}
            {data.announcements.length ? (
              <div className="employee-entry-list">
                {data.announcements.map((announcement) => (
                  <article className="employee-entry" key={announcement.id}>
                    <div className="employee-entry-heading">
                      <span>{formatDateTime(announcement.created_at)}</span>
                      {data.canManageAllLocations && (
                        <button
                          aria-label={`Eliminar anuncio: ${announcement.title}`}
                          className="employee-icon-button"
                          disabled={busy === "delete-record"}
                          onClick={() => void deleteAnnouncement(announcement)}
                          title="Eliminar anuncio"
                          type="button"
                        >
                          <svg aria-hidden="true" viewBox="0 0 24 24">
                            <path d="M4 7h16M10 11v6m4-6v6M5.5 7l1 14h11l1-14M9 7V4h6v3" />
                          </svg>
                        </button>
                      )}
                    </div>
                    <h4>{announcement.title}</h4>
                    <p>{announcement.body}</p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="employee-empty">Aún no hay anuncios publicados.</p>
            )}
            {!data.canManageAllLocations && (
              <small className="employee-hint">La publicación está reservada a la directiva.</small>
            )}
          </section>}

          {section === "home" && <section className="employee-module-card employee-module-card-wide" id="employee-ranking">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">SEMANA ACTUAL · LUNES A DOMINGO</p>
                <h3>Ranking de horas</h3>
                <p>Horas fichadas esta semana por el equipo.</p>
              </div>
              <span className="employee-week-label">{formatDate(data.weekStart)} – {formatDate(data.weekEnd)}</span>
            </div>
            {data.ranking.length > 0 ? (
              <>
                <div className="employee-podium">
                  {data.ranking.slice(0, 3).map((person, index) => (
                    <article className={`employee-podium-card place-${index + 1}`} key={person.employeeId}>
                      <span className="employee-podium-place">{index + 1}</span>
                      <strong>{person.name}</strong>
                      <span>{formatHours(person.seconds)}</span>
                    </article>
                  ))}
                </div>
                {data.ranking.length > 3 && (
                  <ol className="employee-ranking-list" start={4}>
                    {data.ranking.slice(3).map((person) => (
                      <li key={person.employeeId}>
                        <span>{person.name}</span><strong>{formatHours(person.seconds)}</strong>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            ) : (
              <p className="employee-empty">Todavía no hay fichajes esta semana.</p>
            )}
          </section>}

          {section === "home" && <section className="employee-module-card" id="employee-suggestions">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">BUZÓN ANÓNIMO</p>
                <h3>Sugerencias del personal</h3>
              </div>
            </div>
            <p className="employee-hint">
              Se guarda sin asociar tu usuario y se envía al canal del equipo
              sin datos identificativos. Solo la directiva puede leerlas en el
              portal.
            </p>
            <form className="employee-form" onSubmit={(event) => void handleSubmit(event, "suggestion", "Sugerencia enviada de forma anónima.")}>
              <label htmlFor="employee-suggestion">¿Qué podemos mejorar?</label>
              <textarea id="employee-suggestion" name="body" minLength={10} maxLength={3000} rows={4} required />
              <button className="employee-button" disabled={busy === "suggestion"} type="submit">
                {busy === "suggestion" ? "Enviando…" : "Enviar sugerencia anónima"}
              </button>
            </form>
            {data.canManageAllLocations && (
              <details className="employee-suggestion-disclosure">
                <summary>
                  <span>Sugerencias recibidas</span>
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </summary>
                {data.suggestions.length ? (
                  <div className="employee-entry-list">
                    {data.suggestions.map((suggestion) => (
                      <article className="employee-entry" key={suggestion.id}>
                        <span>{formatDateTime(suggestion.created_at)}</span>
                        <p>{suggestion.body}</p>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="employee-empty">Todavía no hay sugerencias.</p>
                )}
              </details>
            )}
          </section>}

          {section === "home" && <section className="employee-module-card">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">AHORA MISMO</p>
                <h3>Trabajando actualmente</h3>
              </div>
              <span className="employee-week-label">{data.workingEmployees.length} en servicio</span>
            </div>
            {data.workingEmployees.length ? (
              <ul className="employee-working-list">
                {data.workingEmployees.map((employee) => (
                  <li key={employee.employeeId}>
                    <div className="employee-working-person">
                      <strong>{employee.name}</strong>
                      <span>Desde {formatDateTime(employee.clockIn)}</span>
                    </div>
                    {data.canManageAllLocations && (
                      <button
                        aria-label={`Parar fichaje de ${employee.name}`}
                        className="employee-icon-button"
                        disabled={busy === "clock-out"}
                        onClick={() => void stopEmployeeClock(employee)}
                        title="Parar fichaje"
                        type="button"
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24">
                          <rect x="7" y="7" width="10" height="10" rx="1" />
                        </svg>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="employee-empty">Ahora mismo no hay trabajadores fichando.</p>
            )}
          </section>}

          {section === "documents" && <EmployeeGuides />}

          {section === "calculator" && <section className="employee-module-card employee-module-card-wide" id="employee-calculator">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">PRECIOS DEL CATÁLOGO WEB</p>
                <h3>Calculadora de precios</h3>
              </div>
            </div>
            <div className="employee-calculator-controls">
              <label htmlFor="priceable-item">Producto o combo</label>
              <div>
                <select id="priceable-item" value={selectedItem} onChange={(event) => setSelectedItem(event.target.value)}>
                  {availablePriceableItems.map((item) => (
                    <option key={item.id} value={item.id}>{item.name} · {item.price}</option>
                  ))}
                </select>
                <button className="employee-button" type="button" onClick={addToCart}>Añadir</button>
              </div>
            </div>
            {filteredCart.length ? (
              <div className="employee-calculator-lines">
                {filteredCart.map((item) => (
                  <div className="employee-calculator-line" key={item.id}>
                    <span>{item.name}<small>{item.price} c/u</small></span>
                    <div className="employee-quantity">
                      <button type="button" aria-label={`Quitar uno de ${item.name}`} onClick={() => updateCart(item.id, -1)}>−</button>
                      <strong>{cart[item.id]}</strong>
                      <button type="button" aria-label={`Añadir uno de ${item.name}`} onClick={() => updateCart(item.id, 1)}>+</button>
                    </div>
                    <strong>{formatMoney(getPrice(item.price) * cart[item.id])}</strong>
                  </div>
                ))}
                <div className="employee-calculator-total"><span>Total</span><strong>{formatMoney(cartTotal)}</strong></div>
                <button className="employee-text-button" type="button" onClick={() => setCart({})}>Vaciar calculadora</button>
              </div>
            ) : (
              <p className="employee-empty">Añade productos o combos para calcular el total.</p>
            )}
            <small className="employee-hint">Los combos se calculan con su precio publicado; el consumo interno de nevera se lleva por separado.</small>
          </section>}

          {section === "benefits" && <section className="employee-module-card employee-module-card-wide" id="employee-benefits">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">ACUERDOS VIGENTES</p>
                <h3>Beneficios para empleados</h3>
                <p>Los convenios disponibles están listados; faltan por confirmar sus condiciones y beneficios.</p>
              </div>
            </div>
            <div className="employee-partner-grid">
              {availablePartners.filter((partner) => partner.active).map((partner) => (
                <article className="employee-partner-card" key={partner.id}>
                  {partner.image ? (
                    <Image src={partner.image} alt="" width={52} height={52} unoptimized />
                  ) : (
                    <span aria-hidden="true">{partner.initials}</span>
                  )}
                  <div>
                    <h4>{partner.name}</h4>
                    <span>Convenio desde {partner.validFrom}</span>
                    <p>{partner.benefit?.trim() || "Beneficio pendiente de confirmar."}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>}

          {section === "sams-sapd" && <section className="employee-module-card employee-module-card-wide" id="employee-sams-sapd">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">REGISTRO SEMANAL · {formatDate(data.weekStart)} – {formatDate(data.weekEnd)}</p>
                <h3>Compras SAMS &amp; SAPD</h3>
                <p>Añade productos y combos al carrito y confirma la compra con el número de placa.</p>
              </div>
            </div>
            <div className="employee-service-grid">
              {serviceDepartments.map((department) => {
                const purchases = data.samsSapdPurchases.filter(
                  (purchase) => purchase.department === department.id,
                );
                const total = purchases.reduce((sum, purchase) => sum + purchase.lineTotal, 0);
                const cartLines = Object.entries(serviceCarts[department.id]).flatMap(
                  ([productId, quantity]) => {
                    const item = servicePurchaseItemById.get(productId);
                    return item && quantity > 0 ? [{ ...item, quantity }] : [];
                  },
                );
                const cartTotal = cartLines.reduce(
                  (sum, item) => sum + getPrice(item.price) * item.quantity,
                  0,
                );

                return (
                  <article className="employee-service-panel" key={department.id}>
                    <div className="employee-service-heading">
                      <Image src={department.logo} alt="" width={54} height={54} />
                      <h4>{department.name}</h4>
                    </div>
                    <p className="employee-hint">
                      Por convenio, cada placa puede comprar un pack 5x5 o 10x10 al día en este servicio.
                      El gasto se acumula por semana.
                    </p>
                    <div className="employee-form employee-service-form">
                      <label htmlFor={`${department.id}-badge`}>Número de placa</label>
                      <input
                        id={`${department.id}-badge`}
                        value={serviceBadges[department.id]}
                        onChange={(event) => setServiceBadges((current) => ({
                          ...current,
                          [department.id]: event.target.value,
                        }))}
                        autoComplete="off"
                        maxLength={30}
                      />
                      <label htmlFor={`${department.id}-product`}>Producto o combo</label>
                      <select
                        id={`${department.id}-product`}
                        value={selectedServiceItems[department.id]}
                        onChange={(event) => setSelectedServiceItems((current) => ({
                          ...current,
                          [department.id]: event.target.value,
                        }))}
                      >
                        {availableServicePurchaseItems.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} · {product.price}
                          </option>
                        ))}
                      </select>
                      {hasDailyEmergencyPackPurchase(department.id) && (
                        <small className="employee-hint">
                          Esta placa ya compró su pack de emergencia de hoy.
                        </small>
                      )}
                      <button
                        className="employee-button employee-button-secondary"
                        disabled={
                          busy === "service-purchase" ||
                          !availableServicePurchaseItems.length ||
                          (emergencyPackIds.has(selectedServiceItems[department.id]) &&
                            (hasDailyEmergencyPackPurchase(department.id) ||
                              Object.entries(serviceCarts[department.id]).some(
                                ([id, quantity]) => emergencyPackIds.has(id) && quantity > 0,
                              ))) ||
                          (serviceCarts[department.id][selectedServiceItems[department.id]] ?? 0) >= 100
                        }
                        onClick={() => addServiceCartItem(department.id)}
                        type="button"
                      >
                        Añadir al carrito
                      </button>
                    </div>
                    <div className="employee-service-cart">
                      <h5>Carrito</h5>
                      {cartLines.length ? (
                        <>
                          {cartLines.map((item) => (
                            <div className="employee-calculator-line" key={item.id}>
                              <span>{item.name}<small>{item.price} c/u</small></span>
                              <div className="employee-quantity">
                                <button
                                  aria-label={`Quitar uno de ${item.name}`}
                                  onClick={() => adjustServiceCartItem(department.id, item.id, -1)}
                                  type="button"
                                >
                                  −
                                </button>
                                <strong>{item.quantity}</strong>
                                <button
                                  aria-label={`Añadir uno de ${item.name}`}
                                  disabled={item.quantity >= 100 ||
                                    (emergencyPackIds.has(item.id) && item.quantity >= 1)}
                                  onClick={() => adjustServiceCartItem(department.id, item.id, 1)}
                                  type="button"
                                >
                                  +
                                </button>
                              </div>
                              <strong>{formatMoney(getPrice(item.price) * item.quantity)}</strong>
                            </div>
                          ))}
                          <div className="employee-calculator-total">
                            <span>Total de la compra</span>
                            <strong>{formatMoney(cartTotal)}</strong>
                          </div>
                        </>
                      ) : (
                        <p className="employee-empty">Añade productos o combos al carrito.</p>
                      )}
                      <button
                        className="employee-button"
                        disabled={busy === "service-purchase" || !cartLines.length}
                        onClick={() => void confirmServicePurchase(department.id)}
                        type="button"
                      >
                        {busy === "service-purchase" ? "Confirmando…" : "Confirmar compra"}
                      </button>
                    </div>
                    <div className="employee-service-total">
                      <span>Total de la semana</span>
                      <strong>{formatMoney(total)}</strong>
                    </div>
                    <div className="employee-table-scroll">
                      <table className="employee-table">
                        <thead>
                          <tr>
                            <th>Fecha</th><th>Placa</th><th>Producto</th><th>Ud.</th><th>Importe</th>
                            {data.canManageAllLocations && <th>Acciones</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {purchases.map((purchase) => (
                            <tr key={purchase.id}>
                              <td>{formatDate(purchase.purchaseDate)}</td>
                              <td>{purchase.badgeNumber}</td>
                              <td>{purchase.productName}</td>
                              <td>{purchase.quantity}</td>
                              <td>{formatMoney(purchase.lineTotal)}</td>
                              {data.canManageAllLocations && (
                                <td>
                                  <button
                                    aria-label={`Eliminar compra de ${purchase.productName} con placa ${purchase.badgeNumber}`}
                                    className="employee-icon-button"
                                    disabled={busy === "delete-record"}
                                    onClick={() => void deleteAdminRecord(
                                      "servicePurchases",
                                      purchase.id,
                                      `la compra de ${purchase.productName}`,
                                    )}
                                    title="Eliminar compra"
                                    type="button"
                                  >
                                    <svg aria-hidden="true" viewBox="0 0 24 24">
                                      <path d="M4 7h16M10 11v6m4-6v6M5.5 7l1 14h11l1-14M9 7V4h6v3" />
                                    </svg>
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                          {!purchases.length && (
                            <tr>
                              <td colSpan={data.canManageAllLocations ? 6 : 5}>
                                Todavía no hay compras esta semana.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>}

          {section === "fridge" && <section className="employee-module-card employee-module-card-wide" id="employee-fridge">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">CUENTA SEMANAL · {formatDate(data.fridge.weekStart)} – {formatDate(data.fridge.weekEnd)}</p>
                <h3>Consumo de la nevera</h3>
                <p>Un 3x3 gratis por día; cada 3x3 adicional cuesta $230.</p>
              </div>
              <div className="employee-fridge-controls">
                <label htmlFor="fridge-week">Semana</label>
                <select
                  id="fridge-week"
                  value={fridgeWeek || data.fridge.weekStart}
                  onChange={(event) => {
                    setFridgeWeek(event.target.value);
                    void loadData(
                      clockFrom || data.weekStart,
                      clockTo || data.today,
                      event.target.value,
                    );
                  }}
                >
                  {Array.from({ length: 5 }, (_, index) => {
                    const monday = new Date(`${data.weekStart}T00:00:00Z`);
                    monday.setUTCDate(monday.getUTCDate() - index * 7);
                    const date = monday.toISOString().slice(0, 10);
                    return <option key={date} value={date}>{formatDate(date)}{index === 0 ? " · actual" : ""}</option>;
                  })}
                </select>
                {data.fridge.weekStart === data.weekStart && (
                  <button
                    className="employee-button"
                    disabled={busy === "fridge"}
                    type="button"
                    onClick={() => void submitAction("fridge", {}, "Consumo anotado.")}
                  >
                    {busy === "fridge" ? "Anotando…" : "Anotar un 3x3"}
                  </button>
                )}
              </div>
            </div>
            <div className="employee-fridge-total">
              <span>
                {data.fridge.minePaidAt
                  ? `Cuenta pagada · ${formatDateTime(data.fridge.minePaidAt)}`
                  : "Tu cuenta pendiente"}
              </span>
              <strong>{formatMoney(data.fridge.mineDue)}</strong>
            </div>
            {dailyFridgeCounts.length ? (
              <ul className="employee-fridge-days">
                {dailyFridgeCounts.map(([day, count]) => (
                  <li key={day}>
                    <span>{formatDate(day)}</span>
                    <span>{count} 3x3</span>
                    <strong>{count > 1 ? formatMoney((count - 1) * 230) : "Gratis"}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="employee-empty">Todavía no has anotado consumos esta semana.</p>
            )}
            {data.canManageAllLocations && (
              <div className="employee-entry-list">
                <h4>Cierre de cuentas del equipo</h4>
                {data.fridge.summary.length ? data.fridge.summary.map((employee) => (
                  <div className="employee-settlement-row" key={employee.employeeId}>
                    <span>{employee.name}<small>{employee.count} consumos</small></span>
                    <strong>{formatMoney(employee.due)}</strong>
                    <span className={employee.paidAt ? "employee-paid" : "employee-unpaid"}>
                      {employee.paidAt ? "Pagado" : "Pendiente"}
                    </span>
                    <button
                      className="employee-text-button"
                      disabled={busy === "settle-fridge"}
                      type="button"
                      onClick={() => void submitAction(
                        "settle-fridge",
                        {
                          employeeId: employee.employeeId,
                          weekStart: data.fridge.weekStart,
                          paid: !employee.paidAt,
                        },
                        employee.paidAt ? "Pago marcado como pendiente." : "Cuenta marcada como pagada.",
                      )}
                    >
                      {employee.paidAt ? "Deshacer" : "Marcar pagado"}
                    </button>
                  </div>
                )) : <p className="employee-empty">No hay consumos que cerrar esta semana.</p>}
              </div>
            )}
          </section>}

          {section === "rascas" && <section className="employee-module-card employee-module-card-wide" id="employee-rascas">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">REGISTRO DE HOY · {formatDate(data.today)}</p>
                <h3>Compradores de rascas</h3>
                <p>Máximo acumulado de 10 rascas por persona al día.</p>
              </div>
            </div>
            <form className="employee-form employee-rasca-form" onSubmit={(event) => void handleSubmit(event, "rasca", "Compra registrada.")}>
              <div className="employee-rasca-fields">
                <div>
                  <label htmlFor="rasca-buyer-name">Nombre del comprador</label>
                  <input id="rasca-buyer-name" name="buyerName" minLength={2} maxLength={100} required />
                </div>
                <div>
                  <label htmlFor="rasca-tickets">Cantidad vendida</label>
                  <div className="employee-quantity employee-rasca-quantity">
                    <button
                      aria-label="Restar una rasca"
                      disabled={(Number(rascaQuantity) || 1) <= 1}
                      onClick={() => setRascaQuantity((current) =>
                        String(Math.max(1, (Number(current) || 1) - 1)))}
                      type="button"
                    >
                      −
                    </button>
                    <input
                      id="rasca-tickets"
                      name="tickets"
                      type="number"
                      min={1}
                      max={10}
                      step={1}
                      value={rascaQuantity}
                      onChange={(event) => setRascaQuantity(event.target.value)}
                      required
                    />
                    <button
                      aria-label="Añadir una rasca"
                      disabled={Number(rascaQuantity) >= 10}
                      onClick={() => setRascaQuantity((current) =>
                        String(Math.min(10, (Number(current) || 1) + 1)))}
                      type="button"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
              <button className="employee-button" disabled={busy === "rasca"} type="submit">
                {busy === "rasca" ? "Guardando…" : "Registrar venta"}
              </button>
            </form>
            <label className="employee-search-label" htmlFor="rasca-search">Buscar por nombre</label>
            <input id="rasca-search" value={rascaSearch} onChange={(event) => setRascaSearch(event.target.value)} placeholder="Escribe para filtrar…" />
            <div className="employee-table-scroll">
              <table className="employee-table">
                <thead>
                  <tr>
                    <th>Comprador</th><th>Rascas</th>
                    {data.canManageAllLocations && <th>Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredBuyers.map((buyer) => (
                    <tr key={buyer.id}>
                      <td>{buyer.buyer_name}</td>
                      <td>{buyer.tickets} / 10</td>
                      {data.canManageAllLocations && (
                        <td>
                          <button
                            aria-label={`Eliminar registro de rascas de ${buyer.buyer_name}`}
                            className="employee-icon-button"
                            disabled={busy === "delete-record"}
                            onClick={() => void deleteAdminRecord(
                              "rascas",
                              buyer.id,
                              `el registro de rascas de ${buyer.buyer_name}`,
                            )}
                            title="Eliminar registro de rascas"
                            type="button"
                          >
                            <svg aria-hidden="true" viewBox="0 0 24 24">
                              <path d="M4 7h16M10 11v6m4-6v6M5.5 7l1 14h11l1-14M9 7V4h6v3" />
                            </svg>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {!filteredBuyers.length && (
                    <tr>
                      <td colSpan={data.canManageAllLocations ? 3 : 2}>
                        {data.buyers.length ? "No hay coincidencias." : "Todavía no hay compradores registrados hoy."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>}

          {section === "timeclock" && <section className="employee-module-card employee-module-card-wide" id="employee-timeclock">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">CONTROL HORARIO</p>
                <h3>Fichar y consultar horas</h3>
                <p>Los fichajes se guardan en la hora local de Madrid. Usa el control junto al saludo para entrar o salir de servicio.</p>
              </div>
            </div>
            <form className="employee-date-filter" onSubmit={(event) => void handleDateFilter(event)}>
              <label>Desde<input type="date" value={clockFrom} onChange={(event) => setClockFrom(event.target.value)} required /></label>
              <label>Hasta<input type="date" value={clockTo} onChange={(event) => setClockTo(event.target.value)} required /></label>
              <button className="employee-button employee-button-secondary" disabled={loading} type="submit">Filtrar fichajes</button>
            </form>
            <div className="employee-table-scroll">
              <table className="employee-table">
                <thead><tr><th>Entrada</th><th>Salida</th><th>Duración</th></tr></thead>
                <tbody>
                  {data.punches.map((punch) => {
                    const duration = punch.clock_out
                      ? Math.max(0, (new Date(punch.clock_out).getTime() - new Date(punch.clock_in).getTime()) / 1000)
                      : null;
                    return (
                      <tr key={punch.id}>
                        <td>{formatDateTime(punch.clock_in)}</td>
                        <td>{punch.clock_out ? formatDateTime(punch.clock_out) : "En curso"}</td>
                        <td>{duration === null ? "—" : formatHours(duration)}</td>
                      </tr>
                    );
                  })}
                  {!data.punches.length && <tr><td colSpan={3}>No hay fichajes en este intervalo.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>}
        </div>
      ) : null}
    </section>
  );
}
