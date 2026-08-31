"use client";

import { useWallet } from "@/hooks/contract";
import { useToast } from "./Toast";
import { formatAddress } from "@/lib/wallet";
import type { LoadingState } from "@/types/contract";

interface WalletButtonProps {
  /** Shared wallet state from a parent (e.g. the page). Falls back to an internal hook when omitted. */
  wallet?: {
    state: LoadingState;
    address: string | null;
    error: string | null;
    connect: () => Promise<void>;
    disconnect: () => void;
  };
}

export function WalletButton({ wallet }: WalletButtonProps) {
  const internal = useWallet();
  const { state, address, error, connect, disconnect } = wallet ?? internal;
  const { addToast } = useToast();

  if (state === "loading") {
    return (
      <button
        disabled
        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-200 dark:bg-zinc-700 text-zinc-500 cursor-not-allowed text-sm font-medium"
      >
        <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
        Connecting...
      </button>
    );
  }

  if (address) {
    return (
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-sm font-medium border border-emerald-200 dark:border-emerald-800">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          {formatAddress(address)}
        </span>
        <button
          onClick={() => {
            disconnect();
            addToast("info", "Wallet disconnected");
          }}
          className="px-3 py-1.5 mc-btn mc-stone text-sm font-medium"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={async () => {
          await connect();
        }}
        className="mc-btn mc-green inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
        Connect Wallet
      </button>
      {error && (
        <span className="text-xs text-red-500 max-w-48 truncate">{error}</span>
      )}
    </div>
  );
}
