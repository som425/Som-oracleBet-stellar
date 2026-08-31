import { nativeToScVal, xdr } from "@stellar/stellar-sdk";

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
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
  return nativeToScVal(v, { type: "u32" });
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