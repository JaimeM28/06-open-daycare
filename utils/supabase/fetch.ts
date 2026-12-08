export const supabaseFetch: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(5000);
  return fetch(input, {
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
};
