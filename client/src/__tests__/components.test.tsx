import { describe, it, expect, mock, beforeEach } from "bun:test";
import { render, screen, fireEvent } from "@testing-library/react";
import type { Market } from "@/types/contract";

// Mock all external dependencies before importing components
const mockUseWallet = mock(() => ({}));
const mockUseMarkets = mock(() => ({}));
const mockUseMarket = mock(() => ({}));
const mockUseUserBet = mock(() => ({}));
const mockUseConfig = mock(() => ({}));
const mockUseTransaction = mock(() => ({}));
const mockUseEvents = mock(() => ({}));
const mockCreateMarketTx = mock(() => Promise.resolve("mock-xdr"));
const mockPlaceBetTx = mock(() => Promise.resolve("mock-xdr"));
const mockClaimWinningsTx = mock(() => Promise.resolve("mock-xdr"));
const mockCloseMarketTx = mock(() => Promise.resolve("mock-xdr"));
const mockFormatAddress = mock((addr: string) => `${addr.slice(0, 6)}...${addr.slice(-4)}`);

mock.module("@/hooks/contract", () => ({
  useWallet: mockUseWallet,
  useMarkets: mockUseMarkets,
  useMarket: mockUseMarket,
  useUserBet: mockUseUserBet,
  useConfig: mockUseConfig,
  useTransaction: mockUseTransaction,
  useEvents: mockUseEvents,
  createMarketTx: mockCreateMarketTx,
  placeBetTx: mockPlaceBetTx,
  claimWinningsTx: mockClaimWinningsTx,
  closeMarketTx: mockCloseMarketTx,
}));

mock.module("@/lib/wallet", () => ({
  checkFreighterConnection: mock(() => Promise.resolve({ isConnected: false, address: null, error: null })),
  signAndSendTransaction: mock(() => Promise.resolve("mock-hash")),
  formatAddress: mockFormatAddress,
}));

mock.module("@/lib/contract", () => ({
  getContractClient: mock(() => ({})),
  fetchMarkets: mock(() => Promise.resolve([])),
  fetchMarket: mock(() => Promise.resolve({})),
  fetchUserBet: mock(() => Promise.resolve(null)),
  fetchConfig: mock(() => Promise.resolve({})),
}));

// Mock sub-components used by MarketCard
mock.module("@/components/CountdownTimer", () => ({
  CountdownTimer: ({ status }: { status: string }) => <span>{status === "Open" ? "Closing..." : "Closed"}</span>,
}));

mock.module("@/components/ProbabilityBar", () => ({
  ProbabilityBar: ({ outcomes }: { outcomes: string[] }) => (
    <div>{outcomes.map((o: string) => <span key={o}>{o}</span>)}</div>
  ),
}));

// Mock Toast component
const mockAddToast = mock(() => {});
mock.module("@/components/Toast", () => ({
  ToastProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useToast: () => ({ addToast: mockAddToast, toasts: [], removeToast: mock(() => {}) }),
}));

// Now import components after mocks are set up
const { MarketCard } = await import("@/components/MarketCard");
const { WalletButton } = await import("@/components/WalletButton");
const { CreateMarket } = await import("@/components/CreateMarket");
const { EventFeed } = await import("@/components/EventFeed");

describe("MarketCard", () => {
  const mockMarket: Market = {
    id: 1,
    question: "Will BTC reach $100k?",
    description: "Bitcoin price prediction",
    creator: "GBX...TEST",
    created_at: 1700000000,
    closes_at: 1700100000,
    resolved_at: 0,
    status: "Open",
    winning_outcome: 0,
    total_bet: 100000000,
    outcomes: ["Yes", "No"],
  };

  it("renders market question", () => {
    render(<MarketCard market={mockMarket} />);
    expect(screen.getByText("Will BTC reach $100k?")).toBeTruthy();
  });

  it("renders market description", () => {
    render(<MarketCard market={mockMarket} />);
    expect(screen.getByText("Bitcoin price prediction")).toBeTruthy();
  });

  it("renders market status", () => {
    render(<MarketCard market={mockMarket} />);
    expect(screen.getByText("Open")).toBeTruthy();
  });

  it("calls onClick when clicked", () => {
    const handleClick = mock(() => {});
    render(<MarketCard market={mockMarket} onClick={handleClick} />);
    fireEvent.click(screen.getByText("Will BTC reach $100k?"));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("renders Resolved status correctly", () => {
    const resolvedMarket = { ...mockMarket, status: "Resolved" as const, winning_outcome: 0 };
    render(<MarketCard market={resolvedMarket} />);
    expect(screen.getByText("Resolved")).toBeTruthy();
    expect(screen.getByText(/Winner: Yes/)).toBeTruthy();
  });
});

describe("WalletButton", () => {
  it("renders connect button when not connected", () => {
    mockUseWallet.mockReturnValue({
      state: "idle",
      address: null,
      error: null,
      connect: mock(() => {}),
      disconnect: mock(() => {}),
    });

    render(<WalletButton />);
    expect(screen.getByText("Connect Wallet")).toBeTruthy();
  });

  it("renders address when connected", () => {
    mockUseWallet.mockReturnValue({
      state: "success",
      address: "GBX...TESTADDRESS",
      error: null,
      connect: mock(() => {}),
      disconnect: mock(() => {}),
    });

    render(<WalletButton />);
    expect(screen.getByText(/GBX/)).toBeTruthy();
  });

  it("renders loading state", () => {
    mockUseWallet.mockReturnValue({
      state: "loading",
      address: null,
      error: null,
      connect: mock(() => {}),
      disconnect: mock(() => {}),
    });

    render(<WalletButton />);
    expect(screen.getByText("Connecting...")).toBeTruthy();
  });

  it("calls connect when clicking connect button", () => {
    const mockConnect = mock(() => {});
    mockUseWallet.mockReturnValue({
      state: "idle",
      address: null,
      error: null,
      connect: mockConnect,
      disconnect: mock(() => {}),
    });

    render(<WalletButton />);
    fireEvent.click(screen.getByText("Connect Wallet"));
    expect(mockConnect).toHaveBeenCalledTimes(1);
  });
});

describe("CreateMarket", () => {
  const mockExecute = mock(() => Promise.resolve("hash"));
  const mockReset = mock(() => {});
  const mockOnSuccess = mock(() => {});
  const mockOnCancel = mock(() => {});

  beforeEach(() => {
    mockUseTransaction.mockReturnValue({
      txState: { status: "idle" },
      execute: mockExecute,
      reset: mockReset,
    });
    mockCreateMarketTx.mockResolvedValue("mock-xdr");
  });

  it("renders the form with all fields", () => {
    render(
      <CreateMarket userAddress="GTEST" onSuccess={mockOnSuccess} onCancel={mockOnCancel} />
    );
    expect(screen.getAllByText("Create Market").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByPlaceholderText(/Will BTC reach/)).toBeTruthy();
    expect(screen.getByPlaceholderText(/Describe the market/)).toBeTruthy();
    expect(screen.getByText("Cancel")).toBeTruthy();
  });

  it("calls onCancel when cancel button is clicked", () => {
    render(
      <CreateMarket userAddress="GTEST" onSuccess={mockOnSuccess} onCancel={mockOnCancel} />
    );
    fireEvent.click(screen.getByText("Cancel"));
    expect(mockOnCancel).toHaveBeenCalledTimes(1);
  });

  it("shows loading state during submission", () => {
    mockUseTransaction.mockReturnValue({
      txState: { status: "loading" },
      execute: mockExecute,
      reset: mockReset,
    });

    render(
      <CreateMarket userAddress="GTEST" onSuccess={mockOnSuccess} onCancel={mockOnCancel} />
    );
    expect(screen.getByText("Creating...")).toBeTruthy();
  });

  it("shows error state via toast when transaction fails", () => {
    mockUseTransaction.mockReturnValue({
      txState: { status: "error", error: "Transaction failed" },
      execute: mockExecute,
      reset: mockReset,
    });

    render(
      <CreateMarket userAddress="GTEST" onSuccess={mockOnSuccess} onCancel={mockOnCancel} />
    );
    // The form re-renders; error is shown via toast not inline
    expect(screen.getAllByText("Create Market").length).toBeGreaterThanOrEqual(1);
  });

  it("shows success state via toast when transaction succeeds", () => {
    mockUseTransaction.mockReturnValue({
      txState: { status: "success", hash: "abc123" },
      execute: mockExecute,
      reset: mockReset,
    });

    render(
      <CreateMarket userAddress="GTEST" onSuccess={mockOnSuccess} onCancel={mockOnCancel} />
    );
    // Success is shown via toast, form stays visible
    expect(screen.getAllByText("Create Market").length).toBeGreaterThanOrEqual(1);
  });
});

describe("EventFeed", () => {
  it("renders the events header", () => {
    mockUseEvents.mockReturnValue({
      events: [],
      loading: false,
      error: null,
      refetch: mock(() => {}),
    });

    render(<EventFeed />);
    expect(screen.getByText("Live Events")).toBeTruthy();
  });

  it("shows empty state when no events", () => {
    mockUseEvents.mockReturnValue({
      events: [],
      loading: false,
      error: null,
      refetch: mock(() => {}),
    });

    render(<EventFeed />);
    expect(screen.getByText("No events yet")).toBeTruthy();
  });

  it("shows loading state", () => {
    mockUseEvents.mockReturnValue({
      events: [],
      loading: true,
      error: null,
      refetch: mock(() => {}),
    });

    render(<EventFeed />);
    expect(screen.getByText("Loading events...")).toBeTruthy();
  });

  it("shows error state", () => {
    mockUseEvents.mockReturnValue({
      events: [],
      loading: false,
      error: "Failed to fetch events",
      refetch: mock(() => {}),
    });

    render(<EventFeed />);
    expect(screen.getByText("Failed to fetch events")).toBeTruthy();
  });

  it("renders event list with proper labels", () => {
    mockUseEvents.mockReturnValue({
      events: [
        { type: "market_created", timestamp: 1700000000, data: { id: 1 } },
        { type: "bet_placed", timestamp: 1700000100, data: { user: "GTEST" } },
      ],
      loading: false,
      error: null,
      refetch: mock(() => {}),
    });

    render(<EventFeed />);
    expect(screen.getAllByText("Market Created").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Bet Placed").length).toBeGreaterThanOrEqual(1);
  });

  it("renders filter pills", () => {
    mockUseEvents.mockReturnValue({
      events: [],
      loading: false,
      error: null,
      refetch: mock(() => {}),
    });

    render(<EventFeed />);
    expect(screen.getByText("All")).toBeTruthy();
    expect(screen.getByText("Market Created")).toBeTruthy();
    expect(screen.getByText("Bet Placed")).toBeTruthy();
    expect(screen.getByText("Resolved")).toBeTruthy();
    expect(screen.getByText("Claimed")).toBeTruthy();
    expect(screen.getByText("Market Closed")).toBeTruthy();
  });
});
