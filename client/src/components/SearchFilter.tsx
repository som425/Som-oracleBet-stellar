"use client";

import { useState, useRef, useEffect } from "react";
import type { MarketFilters, MarketStatus, SortOption } from "@/types/contract";

interface SearchFilterProps {
  filters: MarketFilters;
  onFiltersChange: (filters: MarketFilters) => void;
}

const STATUS_OPTIONS: (MarketStatus | "All")[] = ["All", "Open", "Closed", "Resolved"];

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "volume", label: "Highest Volume" },
  { value: "closes_soon", label: "Closing Soon" },
];

export function SearchFilter({ filters, onFiltersChange }: SearchFilterProps) {
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const updateFilter = (partial: Partial<MarketFilters>) => {
    onFiltersChange({ ...filters, ...partial });
  };

  const activeCount =
    (filters.search ? 1 : 0) +
    (filters.status !== "All" ? 1 : 0) +
    (filters.sort !== "newest" ? 1 : 0);

  return (
    <div className="flex flex-col sm:flex-row gap-3 mb-6">
      {/* Search input */}
      <div className="relative flex-1">
        <svg
          className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <input
          type="text"
          value={filters.search}
          onChange={(e) => updateFilter({ search: e.target.value })}
          placeholder="Search markets..."
          className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all placeholder:text-zinc-400"
        />
        {filters.search && (
          <button
            onClick={() => updateFilter({ search: "" })}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Status filter pills */}
      <div className="flex gap-1 p-1 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-800">
        {STATUS_OPTIONS.map((status) => (
          <button
            key={status}
            onClick={() => updateFilter({ status })}
            className={`px-3 py-1.5 text-xs font-medium font-pixel transition-all ${
              filters.status === status
                ? "mc-btn mc-green text-white"
                : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {/* Sort dropdown */}
      <div className="relative" ref={sortRef}>
        <button
          onClick={() => setSortOpen(!sortOpen)}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-all ${
            filters.sort !== "newest"
              ? "mc-btn mc-gold"
              : "mc-btn mc-stone"
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
          </svg>
          {SORT_OPTIONS.find((s) => s.value === filters.sort)?.label}
          <svg className={`w-3 h-3 transition-transform ${sortOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {sortOpen && (
          <div className="absolute right-0 mt-1 w-48 border-2 border-solid border-stone-500/40 bg-white dark:bg-zinc-800 shadow-lg z-50 py-1">
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.value}
                onClick={() => {
                  updateFilter({ sort: option.value });
                  setSortOpen(false);
                }}
                className={`w-full px-4 py-2 text-left text-sm transition-colors ${
                  filters.sort === option.value
                    ? "mc-btn mc-green text-white"
                    : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700/50"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Active filter count + clear */}
      {activeCount > 0 && (
        <button
          onClick={() =>
            onFiltersChange({ search: "", status: "All", sort: "newest" })
          }
          className="mc-btn mc-dirt flex items-center gap-1 px-3 py-2 text-xs font-medium"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
          Clear ({activeCount})
        </button>
      )}
    </div>
  );
}
