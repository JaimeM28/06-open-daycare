import "server-only";

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readIdentity, readProfileAccess } from "@/app/lib/auth/access-context";
import { getLoginDestination, getSafeDestination } from "@/app/lib/auth/redirects";
import { getSupabaseConfig } from "./config";
import { supabaseFetch } from "./fetch";

export async function updateSession(request: NextRequest) {
  const isPostApi = request.nextUrl.pathname === "/api/posts" || request.nextUrl.pathname.startsWith("/api/posts/");
  if (request.nextUrl.pathname === "/activar-cuenta") {
    const response = NextResponse.next({ request });
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  const pendingCookies = new Map<string, { value: string; options: CookieOptions }>();
  const pendingHeaders = new Headers();
  const finish = (response: NextResponse) => {
    pendingCookies.forEach(({ value, options }, name) => response.cookies.set(name, value, options));
    pendingHeaders.forEach((value, name) => response.headers.set(name, value));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  const unavailable = () => isPostApi ? finish(new NextResponse(
    JSON.stringify({ error: "No pudimos verificar tu acceso. Reintentá en unos momentos.", uncertain: true }),
    { status: 503, headers: { "Content-Type": "application/json" } },
  )) : finish(new NextResponse(
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acceso no disponible</title><body><main><p role="alert">No pudimos verificar tu acceso. Reintentá en unos momentos.</p><button onclick="location.reload()">Reintentar</button></main></body></html>',
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
  ));

  try {
    const { url, publishableKey } = getSupabaseConfig();
    const client = createServerClient(url, publishableKey, {
      global: { fetch: supabaseFetch },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            pendingCookies.set(name, { value, options });
          });
          Object.entries(headers).forEach(([name, value]) => pendingHeaders.set(name, value));
        },
      },
    });

    const identity = await readIdentity(client);
    if (identity.status === "unavailable") return unavailable();
    const pathname = request.nextUrl.pathname;

    if (pathname === "/login") {
      if (identity.status === "verified") {
        const access = await readProfileAccess(client, identity.userId);
        if (access.status === "unavailable") return unavailable();
        if (access.status === "allowed") {
          return finish(NextResponse.redirect(new URL(getSafeDestination(request.nextUrl.searchParams.get("next")), request.url)));
        }
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) return unavailable();
        return finish(NextResponse.redirect(new URL("/login?error=access-denied", request.url)));
      }
    } else if (identity.status === "anonymous") {
      if (isPostApi) return finish(new NextResponse(JSON.stringify({ error: "Tu sesión terminó. Volvé a iniciar sesión.", uncertain: false }),
        { status: 401, headers: { "Content-Type": "application/json" } }));
      return finish(NextResponse.redirect(new URL(getLoginDestination(`${pathname}${request.nextUrl.search}`), request.url)));
    }

    return finish(NextResponse.next({ request }));
  } catch {
    return unavailable();
  }
}
