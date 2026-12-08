"use client";

import { AccessUnavailable } from "@/app/components/auth/access-unavailable";

export default function ProtectedError({ reset }: { reset: () => void }) {
  return <AccessUnavailable retry={reset} />;
}
