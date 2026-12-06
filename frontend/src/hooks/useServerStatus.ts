"use client";

import { useSyncExternalStore } from "react";

import {
  getServerStatus,
  subscribeServerStatus,
  type ServerStatus,
} from "@/lib/serverWake";

// The server render can't know; it assumes "ok" so no banner flashes before hydration.
const serverSnapshot = (): ServerStatus => "ok";

export function useServerStatus(): ServerStatus {
  return useSyncExternalStore(
    subscribeServerStatus,
    getServerStatus,
    serverSnapshot,
  );
}
