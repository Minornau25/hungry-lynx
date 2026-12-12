"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeToPortalRefresh } from "./lib/portal-realtime";

type FridgeReport = {
  locationName: string | null;
  weekStart: string;
  weekEnd: string;
  weekOptions: { weekStart: string; weekEnd: string }[];
  rows: {
    name: string;
    totalConsumptionCount: number;
    freeDailyCount: number;
    chargeableCount: number;
    amountOwed: number;
    paidAt: string | null;
  }[];
};

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const currencyFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "USD",
});

function formatDate(date: string) {
  return dateFormatter.format(new Date(`${date}T00:00:00.000Z`));
}

export function AdminFridgeReport() {
  const [report, setReport] = useState<FridgeReport | null>(null);
  const [selectedWeek, setSelectedWeek] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const loadReport = useCallback(async (weekStart?: string) => {
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setError("");

    try {
      const query = weekStart ? `&weekStart=${encodeURIComponent(weekStart)}` : "";
      const response = await fetch(`/api/admin/portal?resource=fridge-report${query}`, {
        cache: "no-store",
      });
      const result = await response.json() as FridgeReport & { error?: string };
      if (!response.ok || !Array.isArray(result.rows) || !Array.isArray(result.weekOptions)) {
        throw new Error(result.error ?? "No se pudo cargar el informe de nevera.");
      }
      if (currentRequestId === requestId.current) {
        setReport(result);
        setSelectedWeek(result.weekStart);
      }
    } catch (requestError) {
      if (currentRequestId === requestId.current) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "No se pudo conectar con la administración.",
        );
      }
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport();
    return () => {
      requestId.current += 1;
    };
  }, [loadReport]);

  useEffect(() => subscribeToPortalRefresh((resource) => {
    if (resource === "fridge") void loadReport(selectedWeek || undefined);
  }), [loadReport, selectedWeek]);

  return (
    <section className="employee-workspace admin-workspace" aria-labelledby="fridge-report-title">
      <header className="admin-heading">
        <div>
          <p className="eyebrow">INFORME ADMINISTRATIVO</p>
          <h2 id="fridge-report-title">Consumos de nevera</h2>
          <p>Un consumo diario gratuito por empleado; cada consumo adicional cuesta $230.</p>
        </div>
        {report && (
          <label>
            Semana
            <select
              value={selectedWeek || report.weekStart}
              onChange={(event) => {
                const weekStart = event.target.value;
                setSelectedWeek(weekStart);
                void loadReport(weekStart);
              }}
            >
              {report.weekOptions.map((option) => (
                <option key={option.weekStart} value={option.weekStart}>
                  {formatDate(option.weekStart)} – {formatDate(option.weekEnd)}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      {report?.locationName && (
        <p className="portal-scope-badge">Local: {report.locationName}</p>
      )}
      {error && <p className="admin-error" role="alert">{error}</p>}
      {loading && <p className="employee-loading">Cargando informe…</p>}
      {!loading && report && (
        <div className="portal-table-scroll">
          <table className="portal-team-table">
            <thead>
              <tr>
                <th scope="col">Empleado</th>
                <th scope="col">Consumos</th>
                <th scope="col">Gratuitos</th>
                <th scope="col">Facturables</th>
                <th scope="col">Debe</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, index) => (
                <tr key={`${row.name}-${index}`}>
                  <td>{row.name}</td>
                  <td>{row.totalConsumptionCount}</td>
                  <td>{row.freeDailyCount}</td>
                  <td>{row.chargeableCount}</td>
                  <td>{currencyFormatter.format(row.amountOwed)}</td>
                  <td>{row.paidAt ? "Pagado" : row.amountOwed ? "Pendiente" : "Sin deuda"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.rows.length === 0 && (
            <p className="portal-empty-state">No hay empleados asignados a este local.</p>
          )}
        </div>
      )}
    </section>
  );
}

export default AdminFridgeReport;
