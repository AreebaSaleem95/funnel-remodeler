"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[App Error Boundary]", error.digest || error.name);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F6] px-4 py-12 text-center">
      <div className="w-full max-w-md rounded-xl border border-[#E5E4DF] bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2F4F46]">
          Temporary Service Notice
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#1C2321]">
          We couldn&apos;t load this page right now.
        </h1>
        <p className="mt-2 text-sm text-[#4B5563]">
          A temporary server error occurred. Please try again in a moment.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-xs text-[#6B7280]">Reference: {error.digest}</p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-md bg-[#2F4F46] px-4 py-2 text-sm font-semibold text-white hover:bg-[#233C35]"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="rounded-md border border-[#D4D4CE] bg-white px-4 py-2 text-sm font-semibold text-[#1C2321] hover:bg-[#FAF9F6]"
          >
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
