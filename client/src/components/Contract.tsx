"use client";

import { useState } from "react";
import {
  CONTRACT_ADDRESS,
  contractStatus,
  sayHello,
} from "@/hooks/contract";
import { cn } from "@/lib/utils";

export default function Contract() {
  const [name, setName] = useState("");
  const [result, setResult] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const configured = contractStatus() === "configured";

  async function handleGreet() {
    if (!name.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult(await sayHello(name.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Contract call failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex w-full max-w-xl flex-col items-center gap-6 px-6 py-16">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          hello-world contract
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400">
          Call the <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-sm dark:bg-zinc-800">hello</code>{" "}
          function on Soroban (testnet).
        </p>
        <code className="mt-1 max-w-full truncate rounded border border-zinc-200 px-2 py-1 font-mono text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          {CONTRACT_ADDRESS || "contract not deployed yet"}
        </code>
      </div>

      {!configured && (
        <div className="w-full rounded-lg border border-amber-300 bg-amber-50 p-4 text-left text-sm leading-6 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <span className="font-semibold">Contract is not configured.</span>{" "}
          Deploy it, then set <code className="font-mono">CONTRACT_ADDRESS</code> in{" "}
          <code className="font-mono">src/hooks/contract.ts</code>:
          <pre className="mt-2 overflow-x-auto rounded bg-amber-100 p-2 font-mono text-xs text-amber-900 dark:bg-amber-900 dark:text-amber-100">
{`stellar contract build
stellar keys generate dev --network testnet --fund
stellar contract deploy \\
  --wasm target/wasm32v1-none/release/contract.wasm \\
  --source-account dev --network testnet`}
          </pre>
          The greet form below works immediately once the address is set.
        </div>
      )}

      <div className="flex w-full flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
        <label htmlFor="name" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Name
        </label>
        <input
          id="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleGreet()}
          placeholder="World"
          className="h-11 w-full rounded-lg border border-zinc-300 bg-transparent px-3 text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-500 dark:border-zinc-700 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-zinc-400"
        />
        <button
          onClick={handleGreet}
          disabled={loading || !name.trim() || !configured}
          className={cn(
            "h-11 w-full rounded-full bg-zinc-900 px-5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-300"
          )}
        >
          {loading ? "Calling…" : "Say hello"}
        </button>
        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-left text-sm text-red-600 dark:bg-red-950 dark:text-red-400">
            {error}
          </p>
        )}
        {result && (
          <div className="rounded-lg bg-zinc-50 p-3 text-left dark:bg-zinc-900">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">Result</p>
            <p className="mt-1 font-mono text-sm text-zinc-900 dark:text-zinc-50">
              {JSON.stringify(result)}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}