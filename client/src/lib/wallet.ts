import * as Freighter from "@stellar/freighter-api";
import { NETWORK_PASSPHRASE } from "./config";

export interface WalletState {
  isConnected: boolean;
  address: string | null;
  error: string | null;
}

/**
 * Ensures the current site is authorized with Freighter and returns the user's
 * public key. On a first visit (or a new hostname), this shows Freighter's
 * authorization prompt so the site can actually sign transactions. Throws a
 * readable error if Freighter is unavailable or the user declines.
 */
export async function ensureFreighterConnected(): Promise<string> {
  // `isConnected()` reflects a *stale* `window.freighter` static and can report
  // connected even when Freighter can't actually return an account, so the
  // authoritative check is reading the account directly via `getAddress()`.
  const read = await Freighter.getAddress();

  if (read.address) {
    return read.address;
  }

  const msg = read.error?.message || "";

  // Not authorized yet (requestPublicKey fails with a not-connected/not-allowed
  // error) OR Freighter returned no account at all (stale static / transient
  // drop). Either way, re-establish the connection via Freighter's consent
  // prompt, which both authorizes the host and returns the account.
  if (read.error && !/not currently connected|not allowed|declined/i.test(msg)) {
    // A real error that isn't about authorization — don't prompt, report it.
    throw new Error(msg);
  }

  const access = await Freighter.requestAccess();
  if (access.error || !access.address) {
    throw new Error(
      access.error?.message ||
        "Freighter connection was declined or is unavailable. Make sure Freighter is installed, unlocked, and has a funded account selected."
    );
  }
  return access.address;
}

export async function checkFreighterConnection(): Promise<WalletState> {
  try {
    const address = await ensureFreighterConnected();
    return { isConnected: true, address, error: null };
  } catch (error) {
    return {
      isConnected: false,
      address: null,
      error: error instanceof Error ? error.message : "Failed to connect wallet",
    };
  }
}

export async function signAndSendTransaction(xdr: string): Promise<string> {
  try {
    // Freighter only signs for sites it considers connected. Establish /
    // refresh the connection before attempting to sign so we don't hit
    // "<host> is not currently connected to Freighter".
    await ensureFreighterConnected();

    let signedTx = await Freighter.signTransaction(xdr, {
      networkPassphrase: NETWORK_PASSPHRASE,
    });

    // signTransaction returns an error payload rather than throwing for some
    // failures. The connection can drop between our check and the sign call,
    // so re-prompt once and retry before giving up.
    if (!signedTx.signedTxXdr || signedTx.error) {
      const msg = signedTx.error?.message || "Failed to sign transaction";
      if (/not currently connected|not allowed|declined/i.test(msg)) {
        const access = await Freighter.requestAccess();
        if (access.error || !access.address) {
          throw new Error("Freighter connection was declined");
        }
        signedTx = await Freighter.signTransaction(xdr, {
          networkPassphrase: NETWORK_PASSPHRASE,
        });
      }
      if (!signedTx.signedTxXdr || signedTx.error) {
        throw new Error(signedTx.error?.message || "Failed to sign transaction");
      }
    }

    const { rpc: stellarRpc, Transaction } = await import("@stellar/stellar-sdk");

    const server = new stellarRpc.Server(
      process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org"
    );

    const transaction = new Transaction(
      signedTx.signedTxXdr,
      NETWORK_PASSPHRASE
    );

    // Send the transaction
    const result = await server.sendTransaction(transaction);

    // sendTransaction returns ERROR if the network rejected the tx outright.
    // Surface the real rejection reason (fee/resource, seq number, insufficient
    // balance, auth, etc.) instead of a generic message so it can be diagnosed.
    if (result.status === "ERROR") {
      let detail = "";
      try {
        const errResult = result.errorResult as
          | { result: () => { switch: () => { name: string } } }
          | undefined;
        const reason = errResult?.result()?.switch().name;
        if (reason) detail = ` (${reason})`;
      } catch {
        // fall through to generic message if we can't decode the result
      }
      const rawError = (result as { error?: string }).error;
      throw new Error(
        `Transaction failed to submit${detail}` +
          (rawError ? `: ${rawError}` : "")
      );
    }

    // Poll for confirmation (max 30 seconds)
    const maxAttempts = 15;
    const pollInterval = 2000;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let txStatus: Awaited<ReturnType<typeof server.getTransaction>>;
      try {
        txStatus = await server.getTransaction(result.hash);
      } catch {
        // RPC hiccup — transaction might still be processing, keep polling
        if (attempt === maxAttempts - 1) {
          throw new Error("Transaction confirmation timed out");
        }
        await new Promise((resolve) => setTimeout(resolve, pollInterval));
        continue;
      }

      if (txStatus.status === "SUCCESS") {
        return result.hash;
      }
      if (txStatus.status === "FAILED") {
        throw new Error("Transaction failed on-chain");
      }
      // NOT_FOUND — still processing, wait and retry
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }

    // Never report success without on-chain confirmation
    throw new Error("Transaction confirmation timed out");
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : "Transaction failed"
    );
  }
}

export function formatAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
