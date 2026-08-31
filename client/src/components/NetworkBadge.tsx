"use client";

export function NetworkBadge() {
  const network = process.env.NEXT_PUBLIC_NETWORK || "testnet";
  const isTestnet = network === "testnet";

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-pixel text-white ${
        isTestnet ? "mc-gold" : "mc-green"
      }`}
      style={{
        color: "#fff",
        boxShadow:
          "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c",
      }}
    >
      <span
        className={`w-1.5 h-1.5 animate-pulse ${
          isTestnet ? "bg-amber-900/50" : "bg-emerald-900/50"
        }`}
      />
      {isTestnet ? "Testnet" : "Mainnet"}
    </span>
  );
}
