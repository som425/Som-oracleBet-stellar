"use client";

import { useCallback, useMemo, useState } from "react";
import Navbar from "@/components/Navbar";
import { CreateMarket } from "@/components/CreateMarket";
import { EventFeed } from "@/components/EventFeed";
import { LoginScreen } from "@/components/LoginScreen";
import { MarketCard } from "@/components/MarketCard";
import { MarketDetail } from "@/components/MarketDetail";
import { MyBets } from "@/components/MyBets";
import { Portfolio } from "@/components/Portfolio";
import { SearchFilter } from "@/components/SearchFilter";
import { StatsBar } from "@/components/StatsBar";
import { ToastProvider } from "@/components/Toast";
import { useMarkets, useWallet } from "@/hooks/contract";
import type { MarketFilters } from "@/types/contract";

type View =
  | { name: "dashboard" }
  | { name: "detail"; marketId: number }
  | { name: "create" };

const DEFAULT_FILTERS: MarketFilters = {
  search: "",
  status: "All",
  sort: "newest",
};

export default function Home() {
  const wallet = useWallet();
  const [view, setView] = useState<View>({ name: "dashboard" });
  const [filters, setFilters] = useState<MarketFilters>(DEFAULT_FILTERS);
  const [refreshKey, setRefreshKey] = useState(0);
  // Auto-refresh every 30s so the market lifecycle (Open → Closed → Resolved)
  // and payout/claim state update automatically without a manual reload.
  const { markets, loading, error, refetch, hasData } = useMarkets({
    refreshMs: 30000,
  });

  const goHome = useCallback(() => setView({ name: "dashboard" }), []);
  const openCreate = useCallback(() => setView({ name: "create" }), []);
  const openDetail = useCallback(
    (marketId: number) => setView({ name: "detail", marketId }),
    []
  );

  // After a market is created: land back on the dashboard and refresh both the
  // market list and the event feed immediately.
  const handleMarketCreated = useCallback(() => {
    goHome();
    setRefreshKey((k) => k + 1);
    refetch();
  }, [goHome, refetch]);

  const visibleMarkets = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const filtered = markets.filter((m) => {
      if (filters.status !== "All" && m.status !== filters.status) return false;
      if (
        q &&
        !m.question.toLowerCase().includes(q) &&
        !m.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    switch (filters.sort) {
      case "oldest":
        return [...filtered].sort((a, b) => a.created_at - b.created_at);
      case "volume":
        return [...filtered].sort((a, b) => b.total_bet - a.total_bet);
      case "closes_soon":
        return [...filtered].sort((a, b) => a.closes_at - b.closes_at);
      default:
        return [...filtered].sort((a, b) => b.created_at - a.created_at);
    }
  }, [markets, filters]);

  // Gate the app behind a wallet connection.
  if (!wallet.address || wallet.state !== "success") {
    return (
      <ToastProvider>
        <LoginScreen wallet={wallet} />
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#d8d2be] dark:bg-[#14110b] mc-grid-light">
        <Navbar wallet={wallet} onNewMarket={openCreate} />

        {view.name === "create" ? (
          <CreateMarket
            userAddress={wallet.address}
            onSuccess={handleMarketCreated}
            onCancel={goHome}
          />
        ) : view.name === "detail" ? (
          <MarketDetail
            marketId={view.marketId}
            userAddress={wallet.address}
            onBack={goHome}
          />
        ) : (
          <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 view-enter">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h1 className="font-pixel text-xl sm:text-2xl text-stone-800 dark:text-lime-100">
                  Markets
                </h1>
                <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                  Bet on the outcome of anything
                </p>
              </div>
              <button
                onClick={openCreate}
                className="mc-btn mc-green font-pixel text-xs px-4 py-2.5 shrink-0"
              >
                + New Market
              </button>
            </div>

            <StatsBar markets={markets} />
            <SearchFilter filters={filters} onFiltersChange={setFilters} />

            {error && (
              <div className="p-6 mb-6 text-center bg-white dark:bg-zinc-900 border-[3px] border-dashed border-red-400">
                <p className="text-red-600 dark:text-red-400 mb-3">{error}</p>
                <button onClick={() => refetch()} className="mc-btn mc-stone text-sm">
                  Retry
                </button>
              </div>
            )}

            {loading && !hasData ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-44 animate-pulse bg-white/70 dark:bg-zinc-800/70 border-[3px] border-dashed border-stone-500/40"
                  />
                ))}
              </div>
            ) : visibleMarkets.length === 0 ? (
              <div className="p-10 text-center bg-white dark:bg-zinc-900 border-[3px] border-dashed border-stone-500/40">
                <p className="font-medium text-stone-700 dark:text-stone-200">
                  No markets found.
                </p>
                <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
                  Be the first to create one!
                </p>
                <button
                  onClick={openCreate}
                  className="mt-4 mc-btn mc-green text-sm"
                >
                  Create Market
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleMarkets.map((market) => (
                  <MarketCard
                    key={market.id}
                    market={market}
                    onClick={() => openDetail(market.id)}
                  />
                ))}
              </div>
            )}

            <div className="mt-8">
              <Portfolio userAddress={wallet.address} markets={markets} />
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <EventFeed refreshKey={refreshKey} />
              <MyBets userAddress={wallet.address} markets={markets} />
            </div>
          </main>
        )}
      </div>
    </ToastProvider>
  );
}