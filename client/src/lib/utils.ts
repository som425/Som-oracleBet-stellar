import { nativeToScVal, xdr } from "@stellar/stellar-sdk";

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

/** Stroops per XLM (7 decimals). */
export const STROOPS_PER_XLM = 10_000_000;

/** Safely normalize an unknown amount (stroops) to a finite number. */
export function toStroops(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "bigint" ? Number(v) : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Format an XLM amount from stroops for display. Never returns NaN/undefined.
 * `--` is shown when nothing meaningful is available (e.g. unresolved market).
 */
export function formatXlm(amount: unknown, digits = 2): string {
  const stroops = toStroops(amount);
  const xlm = stroops / STROOPS_PER_XLM;
  return xlm.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/**
 * Compute the payout (in stroops) for a winner using the SAME integer formula the
 * contract uses: pool = total_bet - floor(total_bet * fee_bps / 10000);
 * payout = floor(pool * bet.amount / winning_pool). Falls back to 0 safely.
 */
export function computePayout(
  totalBet: unknown,
  winningPool: unknown,
  betAmount: unknown,
  feeBps = 0
): number {
  const total = toStroops(totalBet);
  const pool = toStroops(winningPool);
  const amount = toStroops(betAmount);
  const fee = Math.floor((total * (Number.isFinite(feeBps) ? feeBps : 0)) / 10_000);
  const prize = total - fee;
  if (pool <= 0 || amount <= 0) return 0;
  return Math.floor((prize * amount) / pool);
}

export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 5)}…${address.slice(-5)}`;
}

export function toScValString(v: string): xdr.ScVal {
  return nativeToScVal(v, { type: "string" });
}

export function toScValSymbol(v: string): xdr.ScVal {
  return nativeToScVal(v, { type: "symbol" });
}

export function toScValU32(v: number): xdr.ScVal {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) {
    throw new Error(`toScValU32: expected a non-negative integer, got ${String(v)}`);
  }
  return xdr.ScVal.scvU32(v);
}

export function toScValU64(v: bigint): xdr.ScVal {
  return nativeToScVal(v, { type: "u64" });
}

export function toScValI64(v: bigint): xdr.ScVal {
  return nativeToScVal(v, { type: "i64" });
}

export function toScValI128(v: bigint): xdr.ScVal {
  return nativeToScVal(v, { type: "i128" });
}

export function toScValAddress(v: string): xdr.ScVal {
  return nativeToScVal(v, { type: "address" });
}

export function toScValBool(v: boolean): xdr.ScVal {
  return nativeToScVal(v, { type: "bool" });
}