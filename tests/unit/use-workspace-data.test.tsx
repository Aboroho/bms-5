import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWorkspaceData } from "@/components/hooks/use-workspace-data";
import { emptyWorkspaceData } from "@/shared/types/workspace";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("API-backed workspace loading", () => {
  it("loads authenticated workspace data scoped to the selected store", async () => {
    const workspace = {
      ...emptyWorkspaceData(),
      activeStoreId: "store-1",
      stores: [{ id: "store-1", code: "MAIN", name: "Main store", type: "STORE" as const }],
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: workspace }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useWorkspaceData("store-1"));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetchMock).toHaveBeenCalledWith("/api/workspace?storeId=store-1", { cache: "no-store" });
    expect(result.current.error).toBeNull();
    expect(result.current.data).toEqual(workspace);
  });

  it("reports API failures without reverting to local demo records", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: { message: "Access denied." } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useWorkspaceData(null));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBe("Access denied.");
    expect(result.current.data.orders).toEqual([]);
    expect(result.current.data.stores).toEqual([]);
  });

  it("refreshes from the API instead of mutating browser-owned business state", async () => {
    const workspace = { ...emptyWorkspaceData(), activeStoreId: "store-2" };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: workspace }) });
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useWorkspaceData(null));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => result.current.refresh());

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.data.activeStoreId).toBe("store-2");
  });

  it("hides previous-store records immediately while a new store request is loading", async () => {
    const firstStore = {
      ...emptyWorkspaceData(),
      activeStoreId: "store-1",
      stores: [{ id: "store-1", code: "ONE", name: "Store one", type: "STORE" as const }],
    };
    const secondStore = {
      ...emptyWorkspaceData(),
      activeStoreId: "store-2",
      stores: [{ id: "store-2", code: "TWO", name: "Store two", type: "STORE" as const }],
    };
    let resolveSecondRequest: ((response: { ok: boolean; json: () => Promise<{ data: typeof secondStore }> }) => void) | undefined;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/workspace?storeId=store-1") {
        return Promise.resolve({ ok: true, json: async () => ({ data: firstStore }) });
      }
      return new Promise((resolve) => { resolveSecondRequest = resolve; });
    });
    vi.stubGlobal("fetch", fetchMock);
    const { result, rerender } = renderHook(({ storeId }) => useWorkspaceData(storeId), { initialProps: { storeId: "store-1" as string | null } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data.stores[0]?.id).toBe("store-1");

    rerender({ storeId: "store-2" });

    expect(result.current.loading).toBe(true);
    expect(result.current.data.stores).toEqual([]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await act(async () => {
      resolveSecondRequest?.({ ok: true, json: async () => ({ data: secondStore }) });
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data.stores[0]?.id).toBe("store-2");
  });
});
