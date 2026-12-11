"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

type AuthFormMode = "signin" | "register" | "recover" | "reset";

const endpoint: Record<AuthFormMode, string> = {
  signin: "/api/auth/signin",
  register: "/api/auth/register",
  recover: "/api/auth/recover",
  reset: "/api/auth/update-password",
};

export default function AuthForm({
  mode,
  onSuccess,
}: {
  mode: AuthFormMode;
  onSuccess?: () => void;
}) {
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const password = formData.get("password");
    const confirmation = formData.get("passwordConfirmation");

    if (
      (mode === "register" || mode === "reset") &&
      password !== confirmation
    ) {
      setMessage("Las contraseñas no coinciden.");
      return;
    }

    const body =
      mode === "signin"
        ? { username: formData.get("username"), password }
        : mode === "register"
          ? {
              inviteCode: formData.get("inviteCode"),
              username: formData.get("username"),
              password,
            }
          : mode === "recover"
            ? { username: formData.get("username") }
            : { password };

    setIsSubmitting(true);
    try {
      const response = await fetch(endpoint[mode], {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result: unknown = await response.json().catch(() => null);
      const responseData =
        typeof result === "object" && result !== null
          ? (result as { error?: unknown; redirectTo?: unknown })
          : {};

      if (!response.ok) {
        setMessage(
          typeof responseData.error === "string"
            ? responseData.error
            : "No se pudo completar la solicitud. Inténtalo de nuevo.",
        );
        return;
      }

      if (mode === "signin" && typeof responseData.redirectTo === "string") {
        window.location.assign(responseData.redirectTo);
        return;
      }

      if (mode === "register") {
        try {
          const signInResponse = await fetch(endpoint.signin, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              username: formData.get("username"),
              password,
            }),
          });
          const signInResult: unknown = await signInResponse.json().catch(() => null);
          const signInData =
            typeof signInResult === "object" && signInResult !== null
              ? (signInResult as { redirectTo?: unknown })
              : {};

          if (signInResponse.ok && typeof signInData.redirectTo === "string") {
            window.location.assign(signInData.redirectTo);
            return;
          }
        } catch {
          setCompleted(true);
          setMessage("La cuenta se creó, pero no se pudo iniciar sesión automáticamente. Inicia sesión para continuar.");
          return;
        }

        setCompleted(true);
        setMessage("La cuenta se creó, pero no se pudo iniciar sesión automáticamente. Inicia sesión para continuar.");
        return;
      }

      setCompleted(true);
      setMessage(
        mode === "recover"
          ? "Si el nombre de usuario está asociado a una cuenta, recibirás un mensaje privado de Hungry Lynx en Discord con los pasos para restablecer la contraseña. Por seguridad, no confirmaremos si existe una cuenta."
          : "Ya puedes iniciar sesión con tu nueva contraseña.",
      );
      if (mode === "reset") onSuccess?.();
    } catch {
      setMessage("No se pudo conectar con el servidor. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (completed) {
    return (
      <>
        <p className="auth-message" role="status">{message}</p>
        {mode !== "register" && mode !== "recover" && (
          <Link className="auth-back" href="/iniciar-sesion">
            ← Ir a iniciar sesión
          </Link>
        )}
      </>
    );
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      {mode === "register" && (
        <>
          <label htmlFor="inviteCode">CÓDIGO DE INVITACIÓN</label>
          <input
            id="inviteCode"
            name="inviteCode"
            type="text"
            autoComplete="off"
            minLength={32}
            maxLength={32}
            required
          />
        </>
      )}

      {mode !== "reset" && (
        <>
          <label htmlFor="username">NOMBRE DE USUARIO</label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete={mode === "signin" ? "username" : "off"}
            minLength={3}
            maxLength={24}
            pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,23}"
            required
          />
        </>
      )}

      {(mode === "signin" || mode === "register" || mode === "reset") && (
        <>
          <label htmlFor="password">
            {mode === "signin" ? "CONTRASEÑA" : "NUEVA CONTRASEÑA"}
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            minLength={mode === "signin" ? 1 : 12}
            maxLength={128}
            required
          />
        </>
      )}

      {(mode === "register" || mode === "reset") && (
        <>
          <label htmlFor="passwordConfirmation">REPITE LA CONTRASEÑA</label>
          <input
            id="passwordConfirmation"
            name="passwordConfirmation"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
          />
          <p className="auth-hint">Usa al menos 12 caracteres.</p>
        </>
      )}

      {mode === "signin" && (
        <div className="auth-links">
          <Link href="/recuperar-contrasena">¿Olvidaste tu contraseña?</Link>
        </div>
      )}

      <button className="auth-submit" type="submit" disabled={isSubmitting}>
        {isSubmitting
          ? "PROCESANDO…"
          : mode === "signin"
            ? "INICIAR SESIÓN"
            : mode === "register"
              ? "CREAR CUENTA"
              : mode === "recover"
                ? "ENVIAR INSTRUCCIONES"
                : "ACTUALIZAR CONTRASEÑA"}
      </button>
      {message && <p className="auth-message" role="alert">{message}</p>}
    </form>
  );
}
