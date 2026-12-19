"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { SetStateAction } from "react";
import { demoWorkspace } from "@/shared/data/demo-data";
import type { WorkspaceData } from "@/shared/types/workspace";

const STORAGE_KEY = "boroho-bms-workspace-v1";
type Listener = () => void;

let snapshot: WorkspaceData = demoWorkspace;
let storageLoaded = false;
const listeners = new Set<Listener>();

function notify() {
  for (const listener of listeners) listener();
}

function loadStorage(value?: string | null) {
  if (storageLoaded && value === undefined) return;
  try {
    const saved = value === undefined ? window.localStorage.getItem(STORAGE_KEY) : value;
    snapshot = saved
      ? { ...demoWorkspace, ...(JSON.parse(saved) as Partial<WorkspaceData>) }
      : demoWorkspace;
  } catch {
    snapshot = demoWorkspace;
  }
  storageLoaded = true;
}

function getClientSnapshot() {
  if (typeof window !== "undefined") loadStorage();
  return snapshot;
}

function getServerSnapshot() {
  return demoWorkspace;
}

function getHydratedSnapshot() {
  if (typeof window !== "undefined") loadStorage();
  return typeof window !== "undefined";
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  loadStorage(event.key === null ? null : event.newValue);
  notify();
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function setWorkspaceData(update: SetStateAction<WorkspaceData>) {
  const current = getClientSnapshot();
  snapshot = typeof update === "function" ? update(current) : update;
  storageLoaded = true;
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Keep the current in-memory session usable when browser storage is unavailable.
  }
  notify();
}

export function useWorkspaceData() {
  const data = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
  const hydrated = useSyncExternalStore(subscribe, getHydratedSnapshot, () => false);
  const inventoryTotals = useMemo(
    () =>
      data.stock.reduce(
        (total, item) => ({
          available: total.available + item.available,
          booked: total.booked + item.booked,
          onHand: total.onHand + item.available + item.booked,
        }),
        { available: 0, booked: 0, onHand: 0 },
      ),
    [data.stock],
  );

  return { data, setData: setWorkspaceData, hydrated, inventoryTotals };
}
