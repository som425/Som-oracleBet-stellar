"use client";

import { useState } from "react";
import { useTransaction, createMarketTx } from "@/hooks/contract";
import { useToast } from "./Toast";

interface CreateMarketProps {
  userAddress: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function CreateMarket({ userAddress, onSuccess, onCancel }: CreateMarketProps) {
  const { txState, execute, reset } = useTransaction();
  const { addToast } = useToast();

  const [question, setQuestion] = useState("");
  const [description, setDescription] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [outcomes, setOutcomes] = useState(["Yes", "No"]);

  const addOutcome = () => {
    if (outcomes.length < 10) {
      setOutcomes([...outcomes, ""]);
    }
  };

  const removeOutcome = (index: number) => {
    if (outcomes.length > 2) {
      setOutcomes(outcomes.filter((_, i) => i !== index));
    }
  };

  const updateOutcome = (index: number, value: string) => {
    const newOutcomes = [...outcomes];
    newOutcomes[index] = value;
    setOutcomes(newOutcomes);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question || !description || !closesAt || outcomes.some((o) => !o)) return;

    try {
      const closesAtTs = Math.floor(new Date(closesAt).getTime() / 1000);
      const xdr = await createMarketTx(
        userAddress,
        question,
        description,
        closesAtTs,
        outcomes
      );
      await execute(xdr);
      addToast("success", "Market created successfully!");
      reset();
      onSuccess?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create market";
      addToast("error", msg);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6 view-enter">
      <div className="bg-white dark:bg-zinc-800 border-[3px] border-dashed border-stone-500/40 overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b-2 border-dashed border-stone-300 dark:border-zinc-700 bg-emerald-50 dark:bg-emerald-950/20">
          <div className="flex items-center gap-3">
            <div className="p-2.5 mc-panel mc-grass text-white">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
            </div>
            <div>
              <h2 className="font-pixel text-base text-stone-800 dark:text-white">
                Create Market
              </h2>
              <p className="text-sm text-stone-500 dark:text-stone-400">
                Set up a new prediction market
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Question */}
          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-1.5 font-pixel">
              Question *
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Will BTC reach $100k by end of 2026?"
              required
              className="w-full px-4 py-3 border-2 border-stone-500/50 bg-white dark:bg-zinc-700/50 text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 transition-all"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-1.5 font-pixel">
              Description *
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the market criteria and resolution source..."
              required
              rows={3}
              className="w-full px-4 py-3 border-2 border-stone-500/50 bg-white dark:bg-zinc-700/50 text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 transition-all resize-none"
            />
          </div>

          {/* Closing time */}
          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-1.5 font-pixel">
              Closing Time *
            </label>
            <input
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              required
              className="w-full px-4 py-3 border-2 border-stone-500/50 bg-white dark:bg-zinc-700/50 text-stone-900 dark:text-white focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 transition-all"
            />
          </div>

          {/* Outcomes */}
          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-2 font-pixel">
              Outcomes *{" "}
              <span className="font-normal text-stone-500">
                (min 2, max 10)
              </span>
            </label>
            <div className="space-y-2">
              {outcomes.map((outcome, i) => (
                <div key={i} className="flex gap-2">
                  <div className="flex-1 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400 dark:text-stone-500">
                      {i + 1}
                    </span>
                    <input
                      type="text"
                      value={outcome}
                      onChange={(e) => updateOutcome(i, e.target.value)}
                      placeholder={`Outcome ${i + 1}`}
                      required
                      className="w-full pl-8 pr-4 py-2.5 border-2 border-stone-500/50 bg-white dark:bg-zinc-700/50 text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 transition-all text-sm"
                    />
                  </div>
                  {outcomes.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeOutcome(i)}
                      className="px-3 text-stone-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              ))}
            </div>
            {outcomes.length < 10 && (
              <button
                type="button"
                onClick={addOutcome}
                className="mt-2 inline-flex items-center gap-1 text-sm font-pixel text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Add outcome
              </button>
            )}
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 px-4 py-3 mc-btn mc-stone font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={txState.status === "loading"}
              className="flex-1 px-4 py-3 mc-btn mc-green font-semibold disabled:opacity-50"
            >
              {txState.status === "loading" ? (
                <span className="inline-flex items-center gap-2">
                  <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Creating...
                </span>
              ) : (
                "Create Market"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
