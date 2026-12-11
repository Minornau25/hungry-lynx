"use client";

import { useEffect, useState } from "react";

type OpenPunch = { clock_in: string } | null;

type EmployeeClockControlProps = {
  initialOpenPunch: OpenPunch;
  initialNow: number;
  lastClockOut: string | null;
};

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatDuration(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const days = Math.floor(safeSeconds / 86400);
  const hours = Math.floor((safeSeconds % 86400) / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;
  const dayPart = days ? `${days} d ` : "";
  return `${dayPart}${String(hours).padStart(2, "0")} h ${String(minutes).padStart(2, "0")} min ${String(remainingSeconds).padStart(2, "0")} s`;
}

export default function EmployeeClockControl({
  initialOpenPunch,
  initialNow,
  lastClockOut,
}: EmployeeClockControlProps) {
  const [openPunch, setOpenPunch] = useState(initialOpenPunch);
  const [clockOut, setClockOut] = useState(lastClockOut);
  const [now, setNow] = useState(initialNow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function toggleService() {
    const action = openPunch ? "clock-out" : "clock-in";
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/portal/employee", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result = await response.json() as {
        error?: string;
        openPunch?: OpenPunch;
        clockOut?: string;
      };

      if (!response.ok) {
        if (result.openPunch) {
          setOpenPunch(result.openPunch);
          setNow(Date.now());
        }
        setError(result.error ?? "No se pudo actualizar tu estado de servicio.");
        return;
      }

      if (action === "clock-in") {
        if (!result.openPunch) {
          setError("El fichaje se ha registrado, pero no se pudo actualizar el estado.");
          return;
        }
        setOpenPunch(result.openPunch);
      } else {
        if (!result.clockOut) {
          setError("La salida se ha registrado, pero no se pudo actualizar el estado.");
          return;
        }
        setOpenPunch(null);
        setClockOut(result.clockOut);
      }
      setNow(Date.now());
      window.dispatchEvent(new Event("employee-clock-changed"));
    } catch (requestError) {
      console.error("[employee-clock-control] Could not update service status:", requestError);
      setError("No se pudo conectar con el portal. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="employee-clock-control">
      <button
        className={`employee-clock-button${openPunch ? " is-on-duty" : " is-off-duty"}`}
        disabled={busy}
        onClick={() => void toggleService()}
        type="button"
      >
        {busy
          ? "Actualizando…"
          : openPunch
            ? "Salir de servicio"
            : "Entrar de servicio"}
      </button>
      <div className="employee-clock-status" aria-live="polite">
        {openPunch ? (
          <>
            <strong>Tiempo trabajando: {formatDuration((now - new Date(openPunch.clock_in).getTime()) / 1000)}</strong>
            <span>Fichando desde {formatDateTime(openPunch.clock_in)}</span>
          </>
        ) : (
          <>
            <strong>Fuera de servicio</strong>
            <span>
              {clockOut
                ? `Última salida: ${formatDateTime(clockOut)}`
                : "Todavía no tienes salidas de servicio registradas."}
            </span>
          </>
        )}
      </div>
      {error && <p className="employee-clock-error" role="alert">{error}</p>}
    </div>
  );
}
