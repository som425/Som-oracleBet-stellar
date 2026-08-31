"use client";

import { DarkModeToggle } from "./DarkModeToggle";
import { NetworkBadge } from "./NetworkBadge";
import { MinecraftCharacter } from "./MinecraftCharacter";
import type { LoadingState } from "@/types/contract";

interface LoginScreenProps {
  wallet: {
    state: LoadingState;
    address: string | null;
    error: string | null;
    connect: () => Promise<void>;
  };
}

const FEATURES = [
  {
    title: "Create Markets",
    description: "Launch your own prediction markets in seconds.",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
      </svg>
    ),
    color: "bg-blue-500/10 text-blue-500",
  },
  {
    title: "Bet Any Outcome",
    description: "Put XLM on real-world events with multi-outcome markets.",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    ),
    color: "bg-violet-500/10 text-violet-500",
  },
  {
    title: "Secure & Transparent",
    description: "Fully on-chain, permissionless, resolved by oracles.",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
    color: "bg-emerald-500/10 text-emerald-500",
  },
];

export function LoginScreen({ wallet }: LoginScreenProps) {
  const loading = wallet.state === "loading";

  return (
    <div className="min-h-screen bg-[#d8d2be] dark:bg-[#14110b] mc-grid-light">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b-4 border-dashed border-stone-500/40 dark:border-stone-700/50 bg-[#e8e3d3]/95 dark:bg-[#14110b]/95 backdrop-blur-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 mc-panel mc-grass flex items-center justify-center">
              <svg className="w-5 h-5 text-white drop-shadow-[1px_1px_0_rgba(0,0,0,0.5)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 17l5-6 4 4 6-8 3 4" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 3v6h-6" />
              </svg>
            </span>
            <span className="font-pixel text-sm sm:text-base text-stone-800 dark:text-lime-100 drop-shadow-[2px_2px_0_rgba(0,0,0,0.2)]">
              Oracle<span className="text-emerald-700 dark:text-emerald-400">Bet</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <NetworkBadge />
            <DarkModeToggle />
          </div>
        </div>
      </header>

      {/* Hero / Login card */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20 flex flex-col items-center text-center view-enter">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 mc-btn mc-gold text-xs font-pixel mb-6">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
          </span>
          Prediction Markets on Stellar Soroban
        </div>

        <h1 className="font-pixel text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-800 dark:text-lime-100 leading-tight drop-shadow-[3px_3px_0_rgba(0,0,0,0.2)]">
          Bet on the outcome of{" "}
          <span className="text-emerald-700 dark:text-emerald-400">
            anything
          </span>
        </h1>

        <p className="mt-4 text-base sm:text-lg text-stone-600 dark:text-stone-300 max-w-xl leading-relaxed">
          Create markets, place bets, and claim winnings with XLM — fully
          on-chain, permissionless, and trustless.
        </p>

        {/* Connect wallet card */}
        <div className="mt-10 w-full max-w-md p-6 sm:p-8 border-4 border-dashed border-stone-500/50 bg-white dark:bg-zinc-900 shadow-2xl shadow-emerald-900/10">
          <div className="w-14 h-14 mx-auto mb-4 mc-panel mc-wood flex items-center justify-center">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>

          <h2 className="text-xl font-bold text-stone-800 dark:text-white">
            Connect your wallet
          </h2>
          <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
            Use Freighter to sign in to OracleBet.
          </p>

          <button
            onClick={wallet.connect}
            disabled={loading}
            className="mt-6 w-full py-3.5 mc-btn mc-green text-white font-pixel text-sm disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Connecting...
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                Connect Wallet
              </>
            )}
          </button>

          {wallet.error && (
            <p className="mt-3 text-sm text-red-500">{wallet.error}</p>
          )}

          <p className="mt-4 text-xs text-zinc-400 dark:text-zinc-500">
            No wallet? Install the{" "}
            <a
              href="https://www.freighter.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 dark:text-blue-400 underline underline-offset-2"
            >
              Freighter
            </a>{" "}
            extension to get started on Testnet.
          </p>
        </div>

        {/* Animated character walking below the login card */}
        <div className="mt-10 w-full overflow-hidden h-40 relative hidden sm:block">
          <MinecraftCharacter />
        </div>

        {/* Feature grid */}
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="p-5 border-[3px] border-dashed border-stone-500/40 bg-white dark:bg-zinc-900 text-left hover:border-emerald-500 dark:hover:border-emerald-500/60 transition-colors"
            >
              <div className={`w-10 h-10 flex items-center justify-center mb-3 ${feature.color}`}>
                {feature.icon}
              </div>
              <h3 className="font-semibold text-stone-800 dark:text-white">
                {feature.title}
              </h3>
              <p className="mt-1 text-sm text-stone-500 dark:text-stone-400 leading-relaxed">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t-4 border-dashed border-stone-500/40 dark:border-stone-700/40 bg-[#c7c0a8] dark:bg-[#16120b] py-6 mt-8">
        <p className="text-center text-xs text-stone-600 dark:text-stone-300">
          OracleBet — prediction markets on Stellar Soroban · Testnet
        </p>
      </footer>
    </div>
  );
}
