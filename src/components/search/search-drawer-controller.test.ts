import { afterEach, describe, expect, test, vi } from "vitest";
import {
  __testInternals,
  closeSearchDrawer,
  openSearchDrawer,
  setSearchDrawerOpen,
} from "./search-drawer-controller";

// Module-level state persists across tests, so each test must end with
// the store back at `closed` for the next one.
afterEach(() => {
  closeSearchDrawer();
});

describe("search drawer controller", () => {
  test("starts closed", () => {
    expect(__testInternals.getOpen()).toBe(false);
  });

  test("openSearchDrawer flips state to true", () => {
    openSearchDrawer();
    expect(__testInternals.getOpen()).toBe(true);
  });

  test("closeSearchDrawer flips state back to false", () => {
    openSearchDrawer();
    closeSearchDrawer();
    expect(__testInternals.getOpen()).toBe(false);
  });

  test("setSearchDrawerOpen accepts both true and false", () => {
    setSearchDrawerOpen(true);
    expect(__testInternals.getOpen()).toBe(true);
    setSearchDrawerOpen(false);
    expect(__testInternals.getOpen()).toBe(false);
  });

  test("subscribers fire on open/close transitions", () => {
    const listener = vi.fn();
    const unsub = __testInternals.subscribe(listener);
    openSearchDrawer();
    closeSearchDrawer();
    expect(listener).toHaveBeenCalledTimes(2);
    unsub();
  });

  test("opening when already open is a no-op (no emit)", () => {
    openSearchDrawer();
    const listener = vi.fn();
    const unsub = __testInternals.subscribe(listener);
    openSearchDrawer();
    openSearchDrawer();
    expect(listener).not.toHaveBeenCalled();
    unsub();
  });

  test("closing when already closed is a no-op (no emit)", () => {
    const listener = vi.fn();
    const unsub = __testInternals.subscribe(listener);
    closeSearchDrawer();
    expect(listener).not.toHaveBeenCalled();
    unsub();
  });

  test("setSearchDrawerOpen with the same value is a no-op", () => {
    const listener = vi.fn();
    const unsub = __testInternals.subscribe(listener);
    setSearchDrawerOpen(false);
    expect(listener).not.toHaveBeenCalled();
    setSearchDrawerOpen(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();
  });

  test("unsubscribed listeners stop receiving notifications", () => {
    const listener = vi.fn();
    const unsub = __testInternals.subscribe(listener);
    unsub();
    openSearchDrawer();
    expect(listener).not.toHaveBeenCalled();
  });
});
