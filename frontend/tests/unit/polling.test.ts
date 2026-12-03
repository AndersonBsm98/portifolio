import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POLL_INTERVAL_MS, usePolling } from "@/features/narration/usePolling";

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

const tick = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  setVisibility("visible");
});
afterEach(() => {
  vi.useRealTimers();
});

describe("usePolling (data-model §5)", () => {
  it("intervalo padrão de 3000 ms", () => {
    expect(POLL_INTERVAL_MS).toBe(3000);
  });

  it("consulta a cada intervalo só enquanto ativo", async () => {
    const fn = vi.fn(async () => {});
    const { rerender } = renderHook(({ active }) => usePolling(fn, active, 3000), { initialProps: { active: true } });
    expect(fn).not.toHaveBeenCalled();
    await tick(3000);
    expect(fn).toHaveBeenCalledTimes(1);
    await tick(3000);
    expect(fn).toHaveBeenCalledTimes(2);
    rerender({ active: false });
    await tick(9000);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("inativo não consulta", async () => {
    const fn = vi.fn(async () => {});
    renderHook(() => usePolling(fn, false, 3000));
    await tick(10_000);
    expect(fn).not.toHaveBeenCalled();
  });

  it("pausa com a aba oculta e retoma (consultando na hora) ao voltar", async () => {
    const fn = vi.fn(async () => {});
    renderHook(() => usePolling(fn, true, 3000));
    await tick(3000);
    expect(fn).toHaveBeenCalledTimes(1);
    await act(async () => setVisibility("hidden"));
    await tick(12_000);
    expect(fn).toHaveBeenCalledTimes(1);
    await act(async () => setVisibility("visible"));
    expect(fn).toHaveBeenCalledTimes(2);
    await tick(3000);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("para ao desmontar", async () => {
    const fn = vi.fn(async () => {});
    const { unmount } = renderHook(() => usePolling(fn, true, 3000));
    await tick(3000);
    unmount();
    await tick(9000);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("não sobrepõe requisições: a próxima só é agendada quando a anterior termina", async () => {
    let resolve!: () => void;
    const fn = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    renderHook(() => usePolling(fn, true, 3000));
    await tick(3000);
    expect(fn).toHaveBeenCalledTimes(1);
    await tick(10_000); // a primeira ainda não respondeu
    expect(fn).toHaveBeenCalledTimes(1);
    await act(async () => resolve());
    await tick(3000);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("uma consulta que falha não interrompe o polling", async () => {
    const fn = vi.fn(async () => {
      throw new Error("rede");
    });
    renderHook(() => usePolling(fn, true, 3000));
    await tick(3000);
    await tick(3000);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
