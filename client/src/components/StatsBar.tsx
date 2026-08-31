"use client";

import { useMemo } from "react";
import type { Market } from "@/types/contract";

interface StatsBarProps {
  markets: Market[];
}

function formatXlm(amount: number): string {
  const xlm = amount / 10_000_000;
  if (xlm >= 1_000_000) return `${(xlm / 1_000_000).toFixed(1)}M`;
  if (xlm >= 1_000) return `${(xlm / 1_000).toFixed(1)}K`;
  return xlm.toFixed(2);
}

export function StatsBar({ markets }: StatsBarProps) {
  const stats = useMemo(() => {
    const open = markets.filter((m) => m.status === "Open").length;
    const resolved = markets.filter((m) => m.status === "Resolved").length;
    const closed = markets.filter((m) => m.status === "Closed").length;
    const totalVolume = markets.reduce((acc, m) => acc + m.total_bet, 0);
    const avgPool =
      markets.length > 0 ? totalVolume / markets.length : 0;

    return { open, resolved, closed, totalVolume, avgPool };
  }, [markets]);

  const cards = [
    {
      label: "Total Markets",
      value: markets.length.toString(),
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
        </svg>
      ),
      color: "from-blue-500 to-blue-600",
      bgColor: "bg-blue-50 dark:bg-blue-950/30",
      textColor: "text-blue-600 dark:text-blue-400",
    },
    {
      label: "Active",
      value: stats.open.toString(),
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
      color: "from-emerald-500 to-emerald-600",
      bgColor: "bg-emerald-50 dark:bg-emerald-950/30",
      textColor: "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "Total Volume",
      value: `${formatXlm(stats.totalVolume)} XLM`,
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      color: "from-violet-500 to-violet-600",
      bgColor: "bg-violet-50 dark:bg-violet-950/30",
      textColor: "text-violet-600 dark:text-violet-400",
    },
    {
      label: "Resolved",
      value: stats.resolved.toString(),
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      color: "from-amber-500 to-amber-600",
      bgColor: "bg-amber-50 dark:bg-amber-950/30",
      textColor: "text-amber-600 dark:text-amber-400",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
      {cards.map((card) => (
        <div
          key={card.label}
          className="relative overflow-hidden border-[3px] border-dashed border-stone-500/40 bg-white dark:bg-zinc-800 p-4 transition-all hover:shadow-md hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-pixel text-stone-500 dark:text-stone-400 uppercase tracking-wider">
                {card.label}
              </p>
              <p className={`text-2xl font-bold mt-1 ${card.textColor}`}>
                {card.value}
              </p>
            </div>
            <div className={`p-2.5 ${card.bgColor} ${card.textColor}`}>
              {card.icon}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
