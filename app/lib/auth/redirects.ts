export function getSafeDestination(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || /[\\\s\u0000-\u001f%]/.test(value)) {
    return "/";
  }

  try {
    const url = new URL(value, "https://internal.invalid");
    const allowed = url.pathname === "/" || url.pathname === "/ninos" || url.pathname === "/salas" || /^\/nino\/[a-zA-Z0-9_-]+$/.test(url.pathname);
    if (url.origin !== "https://internal.invalid" || !allowed) return "/";
    return `${url.pathname}${url.search}`;
  } catch {
    return "/";
  }
}

export function getLoginDestination(destination: string = "/") {
  return `/login?${new URLSearchParams({ next: getSafeDestination(destination) })}`;
}
