"use client";

import { useEffect } from "react";

import { pingServer } from "@/lib/serverWake";

// Wakes the free Render backend (TRD §16.2) while a visitor reads the landing page or logs in,
// so the app is usually ready by the time they reach it. Silent: no banner on these pages.
export function ServerWarmUp() {
  useEffect(() => {
    void pingServer();
  }, []);
  return null;
}
