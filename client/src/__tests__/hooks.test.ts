import { describe, it, expect, mock } from "bun:test";
import { renderHook, waitFor } from "@testing-library/react";

// Mock the contract package (imported as `import { rpc } from "contract"`)
const mockGetLatestLedger = mock(() => Promise.resolve({ sequence: 100 }));
const mockGetEvents = mock(() => Promise.resolve({ events: [] }));

mock.module("contract", () => ({
  rpc: {
    Server: mock(() => ({
      getLatestLedger: mockGetLatestLedger,
      getEvents: mockGetEvents,
    })),
  },
}));

// Mock wallet module with captureable mock references
interface MockWalletState {
  isConnected: boolean;
  address: string | null;
  error: string | null;
}

const mockCheckFreighterConnection = mock<() => Promise<MockWalletState>>(() =>
  Promise.resolve({ isConnected: false, address: null, error: "Not connected" })
);
const mockSignAndSendTransaction = mock(() => Promise.resolve("mock-hash"));
const mockFormatAddress = mock((addr: string) => `${addr.slice(0, 6)}...${addr.slice(-4)}`);

mock.module("@/lib/wallet", () => ({
  checkFreighterConnection: mockCheckFreighterConnection,
  signAndSendTransaction: mockSignAndSendTransaction,
  formatAddress: mockFormatAddress,
}));

// Mock contract module
const mockFetchMarkets = mock(() => Promise.resolve([]));
const mockFetchMarket = mock(() => Promise.resolve(null));
const mockFetchUserBet = mock(() => Promise.resolve(null));
const mockFetchConfig = mock(() => Promise.resolve({}));

mock.module("@/lib/contract", () => ({
  getContractClient: mock(() => ({
    get_markets: mock(() => Promise.resolve({ result: [] })),
    get_market: mock(() => Promise.resolve({ result: {} })),
    get_config: mock(() => Promise.resolve({ result: {} })),
  })),
  fetchMarkets: mockFetchMarkets,
  fetchMarket: mockFetchMarket,
  fetchUserBet: mockFetchUserBet,
  fetchConfig: mockFetchConfig,
  fetchIsClaimed: mock(async () => false),
  fetchOutcomePool: mock(async () => 0),
  readWinningPool: mock(async () => 0),
}));

// Mock the Toast component
mock.module("@/components/Toast", () => ({
  ToastProvider: ({ children }: { children: React.ReactNode }) => children,
  useToast: () => ({ addToast: mock(() => {}), toasts: [], removeToast: mock(() => {}) }),
}));

// Import hooks after mocking.
// NOTE: use a query-suffixed specifier so this file gets the REAL module even when
// another test file (components.test.tsx) has registered mock.module("@/hooks/contract")
// in the same `bun test` process — Bun's mock registrations leak into files that don't
// re-register the same path, but a different specifier creates a fresh real instance.
const { useWallet, useMarkets, useMarket } = await import("@/hooks/contract?real");

describe("useWallet hook", () => {
  it("initializes with idle or loading state", () => {
    mockCheckFreighterConnection.mockResolvedValue({
      isConnected: false,
      address: null,
      error: "Not connected",
    });

    const { result } = renderHook(() => useWallet());
    expect(["idle", "loading"]).toContain(result.current.state);
  });

  it("connects successfully", async () => {
    mockCheckFreighterConnection.mockResolvedValue({
      isConnected: true,
      address: "GBX...TEST",
      error: null,
    });

    const { result } = renderHook(() => useWallet());

    await waitFor(() => {
      expect(result.current.state).toBe("success");
    });

    expect(result.current.address).toBe("GBX...TEST");
  });

  it("handles connection error", async () => {
    mockCheckFreighterConnection.mockResolvedValue({
      isConnected: false,
      address: null,
      error: "Freighter not installed",
    });

    const { result } = renderHook(() => useWallet());

    await waitFor(() => {
      expect(result.current.state).toBe("error");
    });

    expect(result.current.error).toBe("Freighter not installed");
  });
});

describe("useMarkets hook", () => {
  it("initializes with loading state", () => {
    const { result } = renderHook(() => useMarkets());
    expect(result.current.loading).toBe(true);
  });

  it("fetches markets and stops loading", async () => {
    const { result } = renderHook(() => useMarkets());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(Array.isArray(result.current.markets)).toBe(true);
  });
});

describe("useMarket hook", () => {
  it("skips fetch when marketId is null", () => {
    const { result } = renderHook(() => useMarket(null));
    // Should remain in loading state since no fetch occurs
    expect(result.current.loading).toBe(true);
  });
});
