import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WakingBanner } from "@/components/layout/WakingBanner";
import { API_MESSAGES } from "@/lib/messages";
import {
  HEALTH_GIVE_UP_MS,
  resetServerStatusForTests,
  trackRequest,
  WAKING_AFTER_MS,
} from "@/lib/serverWake";

const fetchMock = vi.fn<typeof fetch>();

function renderBanner(queryClient = new QueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <WakingBanner />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  resetServerStatusForTests();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("WakingBanner", () => {
  it("shows nothing while the server answers", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    renderBanner();
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("says the server is waking while /health fails", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 502 }));
    renderBanner();
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(screen.getByRole("status")).toHaveTextContent(API_MESSAGES.waking);
  });

  it("says the server can't be reached after 90 s", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    renderBanner();
    await act(() => vi.advanceTimersByTimeAsync(HEALTH_GIVE_UP_MS));

    expect(screen.getByRole("status")).toHaveTextContent(API_MESSAGES.network);
  });

  it("appears when an API call has been pending for over 4 s", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    renderBanner();
    await act(() => vi.advanceTimersByTimeAsync(0));

    void trackRequest(new Promise(() => {}));
    await act(() => vi.advanceTimersByTimeAsync(WAKING_AFTER_MS));

    expect(screen.getByRole("status")).toHaveTextContent(API_MESSAGES.waking);
  });

  it("refetches data that failed while the server was asleep, once it answers", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const loadList = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("asleep"))
      .mockResolvedValue("list");
    function List() {
      const { data, isError } = useQuery({
        queryKey: ["documents"],
        queryFn: loadList,
      });
      return <p>{isError ? "failed" : (data ?? "loading")}</p>;
    }
    fetchMock
      .mockResolvedValueOnce(new Response("", { status: 502 }))
      .mockResolvedValue(new Response("{}", { status: 200 }));

    render(
      <QueryClientProvider client={queryClient}>
        <WakingBanner />
        <List />
      </QueryClientProvider>,
    );
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText("failed")).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(5_000));
    // TanStack Query notifies observers on a 0 ms timer.
    await act(() => vi.advanceTimersByTimeAsync(10));

    expect(screen.getByText("list")).toBeInTheDocument();
  });
});
