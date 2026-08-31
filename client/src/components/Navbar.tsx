"use client";

import { DarkModeToggle } from "./DarkModeToggle";
import { NetworkBadge } from "./NetworkBadge";
import { WalletButton } from "./WalletButton";
import type { LoadingState } from "@/types/contract";

interface NavbarProps {
  /** Shared wallet state from the page (single source of truth). */
  wallet: {
    state: LoadingState;
    address: string | null;
    error: string | null;
    connect: () => Promise<void>;
    disconnect: () => void;
  };
  onNewMarket: () => void;
}

export default function Navbar({ wallet, onNewMarket }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b-4 border-dashed border-stone-500/40 dark:border-stone-700/50 bg-[#e8e3d3]/95 dark:bg-[#14110b]/95 backdrop-blur-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 mc-panel mc-grass flex items-center justify-center shrink-0">
            <svg
              className="w-5 h-5 text-white drop-shadow-[1px_1px_0_rgba(0,0,0,0.5)]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 17l5-6 4 4 6-8 3 4" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 3v6h-6" />
            </svg>
          </span>
          <span className="font-pixel text-sm sm:text-base text-stone-800 dark:text-lime-100 drop-shadow-[2px_2px_0_rgba(0,0,0,0.2)] truncate">
            Oracle<span className="text-emerald-700 dark:text-emerald-400">Bet</span>
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={onNewMarket}
            className="mc-btn mc-gold font-pixel text-[10px] sm:text-xs px-3 sm:px-4 py-2 hidden sm:inline-flex"
          >
            + New Market
          </button>
          <NetworkBadge />
          <WalletButton wallet={wallet} />
          <DarkModeToggle />
        </div>
      </div>
    </header>
  );
}