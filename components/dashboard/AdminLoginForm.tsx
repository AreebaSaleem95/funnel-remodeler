"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Sign-in failed.");
        setLoading(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Network error while signing in.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F6] px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-[#E5E4DF] bg-white p-8 shadow-sm">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#EEF3F1] text-[#2F4F46]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#1C2321]">
          Admin Dashboard Sign In
        </h1>
        <p className="mt-1.5 text-sm text-[#4B5563]">
          Authorized contractor access only. Sign in with your tenant administrator credentials.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-sm font-medium text-[#1C2321]">
              Email
            </label>
            <input
              id="admin-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="admin@oaklinekitchenbath.example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[#D4D4CE] px-3.5 py-2.5 text-base text-[#1C2321] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20 sm:text-sm"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-sm font-medium text-[#1C2321]">
              Password
            </label>
            <input
              id="admin-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[#D4D4CE] px-3.5 py-2.5 text-base text-[#1C2321] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20 sm:text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-[#2F4F46] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#233C35] disabled:opacity-60"
          >
            {loading ? "Signing In..." : "Sign In"}
          </button>
        </form>

        <div className="mt-6 border-t border-[#E5E4DF] pt-4 text-center">
          <Link href="/" className="text-xs font-medium text-[#2F4F46] hover:underline">
            &larr; Return to Public Landing Page
          </Link>
        </div>
      </div>
    </div>
  );
}
