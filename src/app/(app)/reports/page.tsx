"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { CardSkeleton } from "@/components/ui/Badges";

type ReportKey =
  | "projectProgress"
  | "sprintPerformance"
  | "teamWorkload"
  | "developerActivity"
  | "jiraTaskReport"
  | "mrReport"
  | "bugReport"
  | "blockerReport"
  | "projectDelivery";

const REPORT_LABELS: Record<ReportKey, string> = {
  projectProgress: "Project Progress Report",
  sprintPerformance: "Sprint Performance Report",
  teamWorkload: "Team Workload Report",
  developerActivity: "Developer Activity Report",
  jiraTaskReport: "Jira Task Report",
  mrReport: "GitLab Merge Request Report",
  bugReport: "Bug Report",
  blockerReport: "Blocker Report",
  projectDelivery: "Project Delivery Report",
};

export default function ReportsPage() {
  const { notify } = useDevSync();
  const [reportKey, setReportKey] = useState<ReportKey>("projectProgress");
  const [reports, setReports] = useState<
    Record<ReportKey, Array<Record<string, unknown>>> | null
  >(null);
  const [canExport, setCanExport] = useState(false);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const loadReports = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/reports?startDate=${startDate}&endDate=${endDate}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const d = await res.json();
        setReports(d.reports);
        setCanExport(Boolean(d.canExport));
      }
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const rows = reports?.[reportKey] ?? [];
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  function exportCsv() {
    if (rows.length === 0) return;
    const escape = (val: unknown) => {
      const s = val === null || val === undefined ? "" : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const header = columns.map(escape).join(",");
    const body = rows.map((r) => columns.map((c) => escape(r[c])).join(",")).join("\n");
    const blob = new Blob([`${header}\n${body}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `devsync-${reportKey}-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${REPORT_LABELS[reportKey]} (CSV)`, "success");
  }

  function exportPdf() {
    if (rows.length === 0) return;
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(`DevSync — ${REPORT_LABELS[reportKey]}`, 14, 16);
    doc.setFontSize(9);
    doc.text(`Date Range: ${startDate} to ${endDate}`, 14, 22);

    autoTable(doc, {
      startY: 28,
      head: [columns],
      body: rows.map((r) =>
        columns.map((c) => (r[c] === null || r[c] === undefined ? "—" : String(r[c])))
      ),
      styles: { fontSize: 8 },
    });

    doc.save(`devsync-${reportKey}-${endDate}.pdf`);
    notify(`Exported ${REPORT_LABELS[reportKey]} (PDF)`, "success");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports &amp; Analytics</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Role-governed operational &amp; executive reporting with CSV and PDF export
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2"
          />
          {canExport && (
            <>
              <button
                onClick={exportCsv}
                disabled={rows.length === 0}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] text-xs font-semibold flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                Export CSV
              </button>
              <button
                onClick={exportPdf}
                disabled={rows.length === 0}
                className="px-3.5 py-2 rounded-xl btn-primary text-xs font-semibold flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" />
                Export PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* 9 Report Type Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(REPORT_LABELS) as ReportKey[]).map((key) => (
          <button
            key={key}
            onClick={() => setReportKey(key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              reportKey === key
                ? "btn-primary border-indigo-500"
                : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]"
            }`}
          >
            {REPORT_LABELS[key]}
          </button>
        ))}
      </div>

      {loading ? (
        <CardSkeleton rows={7} />
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-x-auto">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <h2 className="text-sm font-semibold">{REPORT_LABELS[reportKey]}</h2>
            <span className="text-xs text-[var(--text-muted)] flex items-center gap-1">
              <Download className="w-3.5 h-3.5" />
              {rows.length} rows
            </span>
          </div>
          {rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              No records found for this report and date range.
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase text-[var(--text-muted)]">
                  {columns.map((c) => (
                    <th key={c} className="p-3.5 whitespace-nowrap">
                      {c.replace(/([A-Z])/g, " $1")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[var(--bg-hover)]">
                    {columns.map((c) => (
                      <td key={c} className="p-3.5 whitespace-nowrap">
                        {row[c] === null || row[c] === undefined
                          ? "—"
                          : String(row[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
