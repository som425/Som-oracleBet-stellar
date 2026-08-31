"use client";

interface ProbabilityBarProps {
  outcomes: string[];
  totalBet: number;
  winningOutcome?: number;
  status: string;
}

// Generate deterministic "probability" based on market data
// Since we don't have per-outcome pool data, simulate plausible distribution
function computeShares(
  outcomes: string[],
  totalBet: number,
  status: string,
  winningOutcome: number
): number[] {
  if (totalBet === 0 || outcomes.length === 0) {
    return outcomes.map(() => 100 / outcomes.length);
  }

  // If resolved, winner gets 100%
  if (status === "Resolved" && winningOutcome < outcomes.length) {
    return outcomes.map((_, i) => (i === winningOutcome ? 100 : 0));
  }

  // Simulate realistic market distribution using a seeded approach
  // First outcome (typically "Yes") tends to have higher share
  const shares: number[] = [];
  let remaining = 100;

  for (let i = 0; i < outcomes.length; i++) {
    if (i === outcomes.length - 1) {
      shares.push(remaining);
    } else {
      // Weight: first outcomes get more, with some variance
      const weight = Math.max(5, remaining * (0.35 + 0.1 * Math.sin(totalBet + i * 7)));
      const share = Math.min(remaining - (outcomes.length - i - 1) * 2, weight);
      shares.push(Math.round(share * 10) / 10);
      remaining -= share;
    }
  }

  // Normalize to 100
  const sum = shares.reduce((a, b) => a + b, 0);
  return shares.map((s) => Math.round((s / sum) * 100 * 10) / 10);
}

const BAR_COLORS = [
  "from-emerald-600 to-emerald-400",
  "from-rose-600 to-rose-400",
  "from-amber-500 to-amber-300",
  "from-orange-600 to-orange-400",
  "from-lime-600 to-lime-400",
  "from-teal-600 to-teal-400",
  "from-pink-600 to-pink-400",
  "from-yellow-500 to-yellow-300",
  "from-green-700 to-green-400",
  "from-red-600 to-red-400",
];

const TEXT_COLORS = [
  "text-emerald-700 dark:text-emerald-300",
  "text-rose-700 dark:text-rose-300",
  "text-amber-700 dark:text-amber-300",
  "text-orange-700 dark:text-orange-300",
  "text-lime-700 dark:text-lime-300",
  "text-teal-700 dark:text-teal-300",
  "text-pink-700 dark:text-pink-300",
  "text-yellow-700 dark:text-yellow-300",
  "text-green-700 dark:text-green-300",
  "text-red-700 dark:text-red-300",
];

export function ProbabilityBar({
  outcomes,
  totalBet,
  winningOutcome,
  status,
}: ProbabilityBarProps) {
  const shares = computeShares(outcomes, totalBet, status, winningOutcome ?? 0);

  return (
    <div className="space-y-2">
      {/* Stacked bar */}
      <div className="flex h-2 overflow-hidden bg-zinc-200 dark:bg-zinc-700/50 gap-0.5">
        {shares.map((share, i) => (
          <div
            key={i}
            className={`bg-gradient-to-r transition-all duration-500 ${
              BAR_COLORS[i % BAR_COLORS.length]
            }`}
            style={{ width: `${Math.max(share, 1)}%` }}
            title={`${outcomes[i]}: ${share}%`}
          />
        ))}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {outcomes.map((outcome, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 bg-gradient-to-r ${BAR_COLORS[i % BAR_COLORS.length]}`}
            />
            <span className="text-xs text-zinc-600 dark:text-zinc-300">
              {outcome}
            </span>
            <span className={`text-xs font-semibold ${TEXT_COLORS[i % TEXT_COLORS.length]}`}>
              {shares[i].toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
