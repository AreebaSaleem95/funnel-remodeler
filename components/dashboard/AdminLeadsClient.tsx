"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, Search } from "lucide-react";
import { PROJECT_TYPE_LABELS } from "@/lib/validation";

interface FollowUpSummary {
  id: string;
  sequenceDay: number;
  status: string;
  scheduledAt: string;
  sentAt: string | null;
}

interface LeadRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  zipCode: string;
  projectType: string;
  budget: string;
  bookingStatus: string;
  followUpStatus: string;
  isDemo: boolean;
  createdAt: string;
  scheduledFollowUps: FollowUpSummary[];
  _count: { emailLogs: number };
}

interface DashboardMetrics {
  totalLeads: number;
  newLeads: number;
  bookedLeads: number;
  unbookedLeads: number;
  pendingFollowUps: number;
  emailsSent: number;
}

function bookingBadgeClass(status: string): string {
  if (status === "booked") return "bg-emerald-50 text-emerald-800 border-emerald-200";
  if (status === "cancelled") return "bg-red-50 text-red-800 border-red-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
}

function followUpBadgeClass(status: string): string {
  if (status === "completed") return "bg-emerald-50 text-emerald-800 border-emerald-200";
  if (status === "suppressed") return "bg-slate-100 text-slate-700 border-slate-200";
  if (status === "unsubscribed") return "bg-red-50 text-red-800 border-red-200";
  if (status === "in_progress") return "bg-blue-50 text-blue-800 border-blue-200";
  return "bg-stone-100 text-stone-700 border-stone-200";
}

export function AdminLeadsClient({ showMetrics = true }: { showMetrics?: boolean }) {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [search, setSearch] = useState("");
  const [bookingStatus, setBookingStatus] = useState("all");
  const [projectType, setProjectType] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (bookingStatus !== "all") params.set("bookingStatus", bookingStatus);
      if (projectType !== "all") params.set("projectType", projectType);
      const response = await fetch(`/api/leads?${params.toString()}`);
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error || "Failed to load leads.");
      }
      const data = (await response.json()) as {
        metrics: DashboardMetrics;
        leads: LeadRow[];
      };
      setMetrics(data.metrics);
      setLeads(data.leads);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leads.");
    } finally {
      setLoading(false);
    }
  }, [search, bookingStatus, projectType]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function quickMarkBooked(leadId: string) {
    setUpdatingId(leadId);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId,
          bookingStatus: "booked",
          notes: "Marked booked from admin leads table",
        }),
      });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error || "Booking update failed.");
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking update failed.");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {showMetrics && (
        <section aria-label="Funnel KPIs" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {[
            { label: "Total Leads", value: metrics?.totalLeads ?? "—" },
            { label: "New (24h)", value: metrics?.newLeads ?? "—" },
            { label: "Booked", value: metrics?.bookedLeads ?? "—" },
            { label: "Unbooked", value: metrics?.unbookedLeads ?? "—" },
            { label: "Follow-Ups Pending", value: metrics?.pendingFollowUps ?? "—" },
            { label: "Emails Sent", value: metrics?.emailsSent ?? "—" },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-lg border border-[#E5E4DF] bg-white p-4 shadow-xs"
            >
              <p className="text-xs font-medium text-[#6B7280]">{card.label}</p>
              <p className="mt-1.5 text-2xl font-semibold text-[#1C2321]">{card.value}</p>
            </div>
          ))}
        </section>
      )}

      {/* Filters */}
      <section className="rounded-lg border border-[#E5E4DF] bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9CA3AF]" />
            <input
              type="search"
              placeholder="Search leads by name, email, phone, or ZIP..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-md border border-[#D4D4CE] py-2 pl-9 pr-3 text-sm text-[#1C2321] focus:border-[#2F4F46] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by booking status"
              value={bookingStatus}
              onChange={(e) => setBookingStatus(e.target.value)}
              className="rounded-md border border-[#D4D4CE] bg-white px-3 py-2 text-sm text-[#1C2321]"
            >
              <option value="all">All Booking Statuses</option>
              <option value="not_booked">Not Booked</option>
              <option value="booked">Booked</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              aria-label="Filter by project type"
              value={projectType}
              onChange={(e) => setProjectType(e.target.value)}
              className="rounded-md border border-[#D4D4CE] bg-white px-3 py-2 text-sm text-[#1C2321]"
            >
              <option value="all">All Project Types</option>
              <option value="kitchen">Kitchen Remodeling</option>
              <option value="bathroom">Bathroom Remodeling</option>
              <option value="full_home">Full Home Remodeling</option>
              <option value="both">Kitchen &amp; Bath</option>
              <option value="other">Other</option>
            </select>

            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3 py-2 text-sm font-medium text-[#374151] hover:bg-[#FAF9F6]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Leads Table */}
      <section className="overflow-hidden rounded-lg border border-[#E5E4DF] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E4DF] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-4 py-3">Homeowner</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Budget</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Follow-Up</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EFEA]">
              {loading && leads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-[#6B7280]">
                    Loading quote leads...
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-[#6B7280]">
                    No leads match your current filter. Submit a quote on the landing page to test the workflow.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-[#FAF9F6]/70">
                    <td className="px-4 py-3.5 font-medium text-[#1C2321]">
                      <Link
                        href={`/admin/leads/${lead.id}`}
                        className="hover:text-[#2F4F46] hover:underline"
                      >
                        {lead.fullName}
                      </Link>
                      {lead.isDemo && (
                        <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-stone-600">
                          DEMO
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#4B5563]">
                      <div>{lead.email}</div>
                      <div>{lead.phone}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#374151]">
                      {PROJECT_TYPE_LABELS[lead.projectType as keyof typeof PROJECT_TYPE_LABELS] ||
                        lead.projectType}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-[#1C2321]">{lead.budget}</td>
                    <td className="px-4 py-3.5 text-xs text-[#6B7280]">
                      {new Date(lead.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${bookingBadgeClass(lead.bookingStatus)}`}
                      >
                        {lead.bookingStatus.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${followUpBadgeClass(lead.followUpStatus)}`}
                      >
                        {lead.followUpStatus.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex justify-end gap-2">
                        {lead.bookingStatus !== "booked" && (
                          <button
                            type="button"
                            disabled={updatingId === lead.id}
                            onClick={() => void quickMarkBooked(lead.id)}
                            className="rounded border border-[#C9D8D2] bg-[#EEF3F1] px-2.5 py-1 text-xs font-medium text-[#2F4F46] hover:bg-[#DFEBE6] disabled:opacity-60"
                          >
                            {updatingId === lead.id ? "Saving..." : "Mark Booked"}
                          </button>
                        )}
                        <Link
                          href={`/admin/leads/${lead.id}`}
                          className="rounded border border-[#D4D4CE] bg-white px-2.5 py-1 text-xs font-medium text-[#374151] hover:bg-[#FAF9F6]"
                        >
                          Details
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
