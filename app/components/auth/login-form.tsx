"use client";

import { useActionState, useEffect, useRef } from "react";
import { login } from "@/app/lib/auth/actions";
import { AuthField } from "./auth-field";

export function LoginForm({ destination = "/", initialError = "" }: { destination?: string; initialError?: string }) {
  const [state, action, pending] = useActionState(login, { email: "", error: initialError, attempt: 0 });
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    // Activity puede retener layouts privados ocultos al volver al login.
    if (document.querySelector("[data-private-session]")) window.location.replace(window.location.href);
  }, []);

  useEffect(() => {
    if (state.error && state.attempt) errorRef.current?.focus();
  }, [state.error, state.attempt]);

  return (
    <form action={action} aria-busy={pending}>
      <input type="hidden" name="next" value={destination} />
      <div className="mb-[18px]">
        <AuthField
          id="login-email"
          label="EMAIL"
          type="email"
          name="email"
          autoComplete="email"
          defaultValue={state.email}
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "login-error" : undefined}
          readOnly={pending}
          required
        />
      </div>
      <div className="mb-2.5">
        <AuthField
          id="login-password"
          key={state.attempt}
          name="password"
          autoComplete="current-password"
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "login-error" : undefined}
          readOnly={pending}
          label="CONTRASEÑA"
          type="password"
          placeholder="••••••••"
          required
        />
      </div>
      <div className="mb-5 text-right">
        <button type="button" disabled className="cursor-default text-[13.5px] font-bold text-[#C5503A]">
          ¿Olvidaste tu contraseña?
        </button>
      </div>
      {state.error && <p ref={errorRef} id="login-error" role="alert" tabIndex={-1} className="mb-4 text-sm font-semibold text-[#C5413A]">{state.error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="w-full cursor-pointer rounded-[15px] bg-[linear-gradient(180deg,#F4977E,#EE8164)] p-[15px] text-[16px] font-extrabold text-white shadow-[0_10px_22px_-8px_rgba(238,129,100,0.7)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60"
      >
        <span role={pending ? "status" : undefined}>{pending ? "Iniciando sesión…" : "Iniciar sesión"}</span>
      </button>
    </form>
  );
}
