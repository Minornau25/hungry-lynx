"use client";

import Image from "next/image";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import combos from "./combo-data";
import partners from "./partner-data";
import products from "./product-data";
import samsLogo from "../images/logos-convenios/sams.png";
import sapdLogo from "../images/logos-convenios/sapd.png";

type Announcement = {
  id: string;
  title: string;
  body: string;
  created_at: string;
};

type PortalData = {
  today: string;
  weekStart: string;
  weekEnd: string;
  employeeName: string;
  canManageAllLocations: boolean;
  announcements: Announcement[];
  buyers: { id: string; buyer_name: string; tickets: number }[];
  punches: { id: string; clock_in: string; clock_out: string | null }[];
  ranking: { employeeId: string; name: string; seconds: number }[];
  workingEmployees: { employeeId: string; name: string; clockIn: string }[];
  samsSapdPurchases: {
    id: string;
    department: "sams" | "sapd";
    badgeNumber: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    createdAt: string;
  }[];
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

type PortalResponse = PortalData | { error: string };

const documents = [
  "Normativa interna",
  "Normativa de la Cámara de Comercio",
  "Guía de empleados",
  "Guía de cocina y productos",
];

const priceableItems = [
  ...products.map((item) => ({ id: item.id, name: item.name, price: item.price })),
  ...combos.map((item) => ({ id: item.id, name: item.name, price: item.price })),
];

const servicePurchaseProducts = products.filter(
  (item) => item.category === "Comida" || item.category === "Bebida",
);

function isPortalData(value: PortalResponse): value is PortalData {
  return "today" in value;
}

function getPrice(price: string) {
  return Number(price.replace(/[^\d.]/g, "")) || 0;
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
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [rascaSearch, setRascaSearch] = useState("");
  const [clockFrom, setClockFrom] = useState("");
  const [clockTo, setClockTo] = useState("");
  const [fridgeWeek, setFridgeWeek] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [selectedItem, setSelectedItem] = useState(priceableItems[0]?.id ?? "");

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

  useEffect(() => {
    void loadData();
  }, [loadData]);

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
    fields: Record<string, string | boolean>,
    successMessage: string,
    refresh = true,
  ) => {
    setBusy(action);
    setNotice("");
    try {
      const response = await fetch("/api/portal/employee", {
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

  const filteredCart = priceableItems.filter((item) => (cart[item.id] ?? 0) > 0);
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
    if (sent) form.reset();
  }

  async function handleDateFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await loadData(clockFrom, clockTo);
  }

  function addToCart() {
    if (!selectedItem) return;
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
                    <span>{formatDateTime(announcement.created_at)}</span>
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
              <div className="employee-entry-list">
                <h4>Sugerencias recibidas</h4>
                {data.suggestions.length ? data.suggestions.map((suggestion) => (
                  <article className="employee-entry" key={suggestion.id}>
                    <span>{formatDateTime(suggestion.created_at)}</span>
                    <p>{suggestion.body}</p>
                  </article>
                )) : <p className="employee-empty">Todavía no hay sugerencias.</p>}
              </div>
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
                    <strong>{employee.name}</strong>
                    <span>Desde {formatDateTime(employee.clockIn)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="employee-empty">Ahora mismo no hay trabajadores fichando.</p>
            )}
          </section>}

          {section === "documents" && <section className="employee-module-card employee-module-card-wide" id="employee-documents">
            <div className="employee-module-title">
              <div>
                <p className="eyebrow">BIBLIOTECA INTERNA</p>
                <h3>Normativa y guías</h3>
                <p>El contenido se añadirá cuando compartas los documentos y textos definitivos.</p>
              </div>
            </div>
            <div className="employee-document-grid">
              {documents.map((document) => (
                <article className="employee-document-card" key={document}>
                  <span aria-hidden="true">▤</span>
                  <h4>{document}</h4>
                  <p>Pendiente de recibir y publicar el material oficial.</p>
                  <span className="employee-document-status">Contenido pendiente</span>
                </article>
              ))}
            </div>
          </section>}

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
                  {priceableItems.map((item) => (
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
              {partners.filter((partner) => partner.active).map((partner) => (
                <article className="employee-partner-card" key={partner.id}>
                  <Image src={partner.image} alt="" width={52} height={52} />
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
                <p>Registra la placa y los productos de comida o bebida que se lleva cada persona.</p>
              </div>
            </div>
            <div className="employee-service-grid">
              {[
                { id: "sams", name: "SAMS", logo: samsLogo },
                { id: "sapd", name: "SAPD", logo: sapdLogo },
              ].map((department) => {
                const purchases = data.samsSapdPurchases.filter(
                  (purchase) => purchase.department === department.id,
                );
                const total = purchases.reduce(
                  (sum, purchase) => sum + purchase.unitPrice * purchase.quantity,
                  0,
                );

                return (
                  <article className="employee-service-panel" key={department.id}>
                    <div className="employee-service-heading">
                      <Image src={department.logo} alt="" width={54} height={54} />
                      <h4>{department.name}</h4>
                    </div>
                    <form
                      className="employee-form employee-service-form"
                      onSubmit={(event) => void handleSubmit(
                        event,
                        "service-purchase",
                        `Compra de ${department.name} registrada.`,
                      )}
                    >
                      <input name="department" type="hidden" value={department.id} />
                      <label htmlFor={`${department.id}-badge`}>Número de placa</label>
                      <input
                        id={`${department.id}-badge`}
                        name="badgeNumber"
                        autoComplete="off"
                        maxLength={30}
                        required
                      />
                      <label htmlFor={`${department.id}-product`}>Producto</label>
                      <select
                        id={`${department.id}-product`}
                        name="productId"
                        defaultValue={servicePurchaseProducts[0]?.id ?? ""}
                        required
                      >
                        {servicePurchaseProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} · {product.price}
                          </option>
                        ))}
                      </select>
                      <label htmlFor={`${department.id}-quantity`}>Cantidad</label>
                      <input
                        id={`${department.id}-quantity`}
                        name="quantity"
                        type="number"
                        min={1}
                        max={100}
                        defaultValue={1}
                        required
                      />
                      <button
                        className="employee-button"
                        disabled={busy === "service-purchase"}
                        type="submit"
                      >
                        {busy === "service-purchase" ? "Guardando…" : "Añadir compra"}
                      </button>
                    </form>
                    <div className="employee-service-total">
                      <span>Total de la semana</span>
                      <strong>{formatMoney(total)}</strong>
                    </div>
                    <div className="employee-table-scroll">
                      <table className="employee-table">
                        <thead>
                          <tr><th>Placa</th><th>Producto</th><th>Ud.</th><th>Importe</th></tr>
                        </thead>
                        <tbody>
                          {purchases.map((purchase) => (
                            <tr key={purchase.id}>
                              <td>{purchase.badgeNumber}</td>
                              <td>{purchase.productName}</td>
                              <td>{purchase.quantity}</td>
                              <td>{formatMoney(purchase.unitPrice * purchase.quantity)}</td>
                            </tr>
                          ))}
                          {!purchases.length && (
                            <tr><td colSpan={4}>Todavía no hay compras esta semana.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>}

          {section === "fridge" && <section className="employee-module-card" id="employee-fridge">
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
              <label htmlFor="rasca-buyer-name">Nombre del comprador</label>
              <input id="rasca-buyer-name" name="buyerName" minLength={2} maxLength={100} required />
              <label htmlFor="rasca-tickets">Cantidad vendida</label>
              <select id="rasca-tickets" name="tickets" defaultValue="1">
                {Array.from({ length: 10 }, (_, index) => index + 1).map((quantity) => (
                  <option key={quantity} value={quantity}>
                    {quantity} {quantity === 1 ? "rasca" : "rascas"}
                  </option>
                ))}
              </select>
              <button className="employee-button" disabled={busy === "rasca"} type="submit">
                {busy === "rasca" ? "Guardando…" : "Registrar venta"}
              </button>
            </form>
            <label className="employee-search-label" htmlFor="rasca-search">Buscar por nombre</label>
            <input id="rasca-search" value={rascaSearch} onChange={(event) => setRascaSearch(event.target.value)} placeholder="Escribe para filtrar…" />
            <div className="employee-table-scroll">
              <table className="employee-table">
                <thead><tr><th>Comprador</th><th>Rascas</th></tr></thead>
                <tbody>
                  {filteredBuyers.map((buyer) => (
                    <tr key={buyer.id}><td>{buyer.buyer_name}</td><td>{buyer.tickets} / 10</td></tr>
                  ))}
                  {!filteredBuyers.length && (
                    <tr><td colSpan={2}>{data.buyers.length ? "No hay coincidencias." : "Todavía no hay compradores registrados hoy."}</td></tr>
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
                <p>Los fichajes se guardan en la hora local de Madrid. Usa el botón superior del portal para entrar o salir de servicio.</p>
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
