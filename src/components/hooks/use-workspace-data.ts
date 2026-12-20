"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { emptyWorkspaceData, type WorkspaceData } from "@/shared/types/workspace";

interface WorkspaceResponse {
  data?: WorkspaceData;
  error?: { message?: string };
}

export function useWorkspaceData(storeId: string | null) {
  const [data, setData] = useState<WorkspaceData>(() => emptyWorkspaceData());
  const [loadedStoreId, setLoadedStoreId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestVersion = useRef(0);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const requestId = ++requestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const query = storeId ? `?storeId=${encodeURIComponent(storeId)}` : "";
      const response = await fetch(`/api/workspace${query}`, { cache: "no-store" });
      const payload = (await response.json()) as WorkspaceResponse;
      if (!response.ok || !payload.data) {
        throw new Error(payload.error?.message ?? "Workspace data could not be loaded.");
      }
      if (requestId !== requestVersion.current) return;
      setData(payload.data);
      setLoadedStoreId(storeId);
    } catch (requestError) {
      if (requestId !== requestVersion.current) return;
      setData(emptyWorkspaceData());
      setLoadedStoreId(storeId);
      setError(requestError instanceof Error ? requestError.message : "Workspace data could not be loaded.");
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    const startupTimer = window.setTimeout(() => { void refresh(); }, 0);
    return () => {
      window.clearTimeout(startupTimer);
      requestVersion.current += 1;
    };
  }, [refresh]);

  // Do not render the previous store's records during a store switch while the
  // next authenticated request is in flight.
  const visibleData = useMemo(
    () => loadedStoreId === storeId ? data : emptyWorkspaceData(),
    [data, loadedStoreId, storeId],
  );
  const isLoading = loading || loadedStoreId !== storeId;
  const inventoryTotals = useMemo(
    () => visibleData.stock.reduce((total, item) => ({
      available: total.available + item.available,
      booked: total.booked + item.booked,
      onHand: total.onHand + item.available + item.booked,
    }), { available: 0, booked: 0, onHand: 0 }),
    [visibleData.stock],
  );

  return { data: visibleData, loading: isLoading, error, refresh, inventoryTotals };
}
