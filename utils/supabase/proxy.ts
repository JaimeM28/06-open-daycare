import "server-only";

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./config";

export async function updateSession(request: NextRequest) {
  const { url, publishableKey } = getSupabaseConfig();
  const pendingCookies = new Map<string, { value: string; options: CookieOptions }>();
  const pendingHeaders = new Headers();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          pendingCookies.set(name, { value, options });
        });
        Object.entries(headers).forEach(([name, value]) => {
          pendingHeaders.set(name, value);
        });

        response = NextResponse.next({ request });
        pendingCookies.forEach(({ value, options }, name) => {
          response.cookies.set(name, value, options);
        });
        pendingHeaders.forEach((value, name) => {
          response.headers.set(name, value);
        });
      },
    },
  });

  await supabase.auth.getClaims();
  return response;
}
