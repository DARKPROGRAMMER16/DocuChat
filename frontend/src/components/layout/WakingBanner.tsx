"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { useServerStatus } from "@/hooks/useServerStatus";
import { API_MESSAGES } from "@/lib/messages";
import { checkServerOnLoad } from "@/lib/serverWake";

// FRD §3.5 server waking banner; FRD §7 "Network / server asleep" texts.
export function WakingBanner() {
  const status = useServerStatus();
  const queryClient = useQueryClient();
  const wasDown = useRef(false);

  useEffect(() => {
    void checkServerOnLoad();
  }, []);

  // Queries that gave up while the server was asleep would otherwise keep their error and
  // Retry button after it wakes; refetch the ones on screen.
  useEffect(() => {
    if (status !== "ok") {
      wasDown.current = true;
      return;
    }
    if (!wasDown.current) return;
    wasDown.current = false;
    void queryClient.refetchQueries({
      type: "active",
      predicate: (query) => query.state.status === "error",
    });
  }, [status, queryClient]);

  return (
    <div role="status" aria-live="polite">
      {status !== "ok" && (
        <p className="bg-amber-100 px-4 py-1.5 text-center text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          {status === "waking" ? API_MESSAGES.waking : API_MESSAGES.network}
        </p>
      )}
    </div>
  );
}
