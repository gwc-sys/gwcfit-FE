import type { DashboardStats, Payment } from "../types/saas";
import { formatCurrency, normalizeCurrencyCode } from "./formatters";

export type MonthlyRevenuePoint = {
  period: string;
  revenue_cents: number;
  isCurrent: boolean;
};

export type PaymentMethodShareItem = {
  key: "CASH" | "UPI" | "MANUAL_QR" | "OTHER";
  label: string;
  amount_cents: number;
  pct: number;
  color: string;
};

export type ExecutiveReportTransaction = {
  id: string;
  memberName: string;
  method: string;
  dateLabel: string;
  amountCents: number;
  currency: string;
};

export type ExecutiveReportData = {
  gymName: string;
  generatedAt: Date;
  quarterLabel: string;
  currency: string;
  activeMembers: number;
  checkinsToday: number;
  trainers: number;
  totalRevenueCents: number;
  transactionCount: number;
  avgTxCents: number;
  membersPct: number;
  trainersPct: number;
  attendanceRatePct: number;
  monthlyPoints: MonthlyRevenuePoint[];
  methodShares: PaymentMethodShareItem[];
  recentTransactions: ExecutiveReportTransaction[];
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Formats currency using ASCII-safe ISO codes (e.g. "INR 2,999.00") for jsPDF's built-in
 * Helvetica font, which does not include the Unicode Rupee glyph (₹).
 */
export function formatPdfCurrency(cents: number, currency = "INR"): string {
  const code = normalizeCurrencyCode(currency);
  const locale = code === "INR" ? "en-IN" : "en-US";
  const amount = cents / 100;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${code} ${formatted}`;
}

export function formatMethodLabel(method?: string | null): string {
  if (!method) return "Cash";
  const normalized = method.trim().toLowerCase();
  if (normalized === "manual_qr" || normalized === "manual qr") return "Manual QR";
  if (normalized === "upi") return "UPI";
  if (normalized === "cash") return "Cash";
  return method
    .trim()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getQuarterLabel(date: Date): string {
  const quarter = Math.floor(date.getMonth() / 3) + 1;
  return `Q${quarter} ${date.getFullYear()}`;
}

export function buildExecutiveReportData(params: {
  gymName?: string | null;
  dashboard?: DashboardStats | null;
  payments?: Payment[] | null;
  now?: Date;
}): ExecutiveReportData {
  const now = params.now ?? new Date();
  const gymName = (params.gymName || "PulseFit Gym").trim();
  const dashboard = params.dashboard;
  const allPayments = params.payments ?? [];
  const paidPayments = allPayments.filter((p) => p.status === "paid");

  const currency = normalizeCurrencyCode(
    paidPayments[0]?.currency || allPayments[0]?.currency || "INR"
  );

  const activeMembers = dashboard?.active_members ?? 0;
  const checkinsToday = dashboard?.checkins_today ?? 0;
  const trainers = dashboard?.trainers ?? 0;

  const paidSumCents = paidPayments.reduce((sum, p) => sum + p.amount_cents, 0);
  const totalRevenueCents = paidSumCents || dashboard?.revenue_cents_this_month || 0;
  const transactionCount = paidPayments.length;
  const avgTxCents = transactionCount > 0 ? Math.round(totalRevenueCents / transactionCount) : 0;

  // Operational Mix
  const totalUnits = activeMembers + trainers;
  const membersPct = totalUnits > 0 ? Math.round((activeMembers / totalUnits) * 100) : 0;
  const trainersPct = totalUnits > 0 ? Math.round((trainers / totalUnits) * 100) : 0;
  const attendanceRatePct = activeMembers > 0 ? Math.round((checkinsToday / activeMembers) * 100) : 0;

  // Last 6 months revenue breakdown
  const monthlyPoints: MonthlyRevenuePoint[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const slot = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const revenue_cents = paidPayments
      .filter((p) => {
        const rawDate = p.paid_at || p.created_at;
        if (!rawDate) return false;
        const parsed = new Date(rawDate);
        if (Number.isNaN(parsed.getTime())) return false;
        return parsed.getFullYear() === slot.getFullYear() && parsed.getMonth() === slot.getMonth();
      })
      .reduce((sum, p) => sum + p.amount_cents, 0);

    monthlyPoints.push({
      period: slot.toLocaleDateString("en-US", { month: "short" }),
      revenue_cents,
      isCurrent: offset === 0,
    });
  }

  // If paid payments exist outside the last 6 months or only dashboard monthly revenue exists,
  // ensure the current month reflects dashboard revenue so the chart is never falsely flat.
  const chartSum = monthlyPoints.reduce((s, pt) => s + pt.revenue_cents, 0);
  if (chartSum === 0 && totalRevenueCents > 0 && monthlyPoints.length > 0) {
    monthlyPoints[monthlyPoints.length - 1].revenue_cents = totalRevenueCents;
  }

  // Payment Method Share (CASH, UPI, MANUAL QR, plus OTHER if present)
  let cashAmount = 0;
  let upiAmount = 0;
  let qrAmount = 0;
  let otherAmount = 0;

  for (const p of paidPayments) {
    const key = (p.method || "CASH").trim().toUpperCase().replace(/\s+/g, "_");
    if (key === "CASH") {
      cashAmount += p.amount_cents;
    } else if (key === "UPI") {
      upiAmount += p.amount_cents;
    } else if (key === "MANUAL_QR" || key === "QR") {
      qrAmount += p.amount_cents;
    } else {
      otherAmount += p.amount_cents;
    }
  }

  const totalMethodSum = cashAmount + upiAmount + qrAmount + otherAmount;
  const pctOf = (val: number) =>
    totalMethodSum > 0 ? Number(((val / totalMethodSum) * 100).toFixed(1)) : 0;

  const methodShares: PaymentMethodShareItem[] = [
    { key: "CASH", label: "CASH", amount_cents: cashAmount, pct: pctOf(cashAmount), color: "#34C759" },
    { key: "UPI", label: "UPI", amount_cents: upiAmount, pct: pctOf(upiAmount), color: "#007AFF" },
    { key: "MANUAL_QR", label: "MANUAL QR", amount_cents: qrAmount, pct: pctOf(qrAmount), color: "#E91E63" },
  ];
  if (otherAmount > 0) {
    methodShares.push({
      key: "OTHER",
      label: "OTHER",
      amount_cents: otherAmount,
      pct: pctOf(otherAmount),
      color: "#6B7280",
    });
  }

  const recentTransactions: ExecutiveReportTransaction[] = paidPayments.slice(0, 8).map((tx) => {
    const rawDate = tx.paid_at || tx.created_at;
    const parsed = rawDate ? new Date(rawDate) : null;
    const dateLabel =
      parsed && !Number.isNaN(parsed.getTime())
        ? parsed.toLocaleDateString("en-GB")
        : "Recent";
    return {
      id: tx.id,
      memberName: (tx.member_name || "Member").trim(),
      method: formatMethodLabel(tx.method),
      dateLabel,
      amountCents: tx.amount_cents,
      currency: normalizeCurrencyCode(tx.currency || currency),
    };
  });

  return {
    gymName,
    generatedAt: now,
    quarterLabel: getQuarterLabel(now),
    currency,
    activeMembers,
    checkinsToday,
    trainers,
    totalRevenueCents,
    transactionCount,
    avgTxCents,
    membersPct,
    trainersPct,
    attendanceRatePct,
    monthlyPoints,
    methodShares,
    recentTransactions,
  };
}

export function buildExecutiveReportFileName(data: ExecutiveReportData): string {
  const slug = data.gymName.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "PulseFit";
  const yyyy = data.generatedAt.getFullYear();
  const mm = String(data.generatedAt.getMonth() + 1).padStart(2, "0");
  const dd = String(data.generatedAt.getDate()).padStart(2, "0");
  return `${slug}_Executive_Performance_Analytics_${yyyy}-${mm}-${dd}.pdf`;
}

/**
 * Print-ready, pure-WHITE A4 HTML template for Mobile (expo-print) and Print preview.
 */
export function executiveReportHtml(data: ExecutiveReportData): string {
  const generatedLabel = data.generatedAt.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  const maxMonthly = Math.max(...data.monthlyPoints.map((pt) => pt.revenue_cents), 1);

  const chartColumnsHtml = data.monthlyPoints
    .map((pt) => {
      const hasVal = pt.revenue_cents > 0;
      const barPct = hasVal ? Math.max(14, Math.round((pt.revenue_cents / maxMonthly) * 100)) : 6;
      const barColor = hasVal ? "#E91E63" : "#E5E7EB";
      const valLabel = hasVal ? escapeHtml(formatCurrency(pt.revenue_cents, data.currency)) : "";
      return `
        <div class="chart-col">
          <div class="chart-val">${valLabel}</div>
          <div class="chart-bar-wrap">
            <div class="chart-bar" style="height:${barPct}%;background:${barColor};"></div>
          </div>
          <div class="chart-month ${hasVal ? "chart-month-active" : ""}">${escapeHtml(pt.period)}</div>
        </div>`;
    })
    .join("");

  const transactionsHtml =
    data.recentTransactions.length > 0
      ? data.recentTransactions
          .map(
            (tx) => `
          <div class="tx-row">
            <div class="tx-left">
              <div class="tx-check">&#10003;</div>
              <div>
                <div class="tx-name">${escapeHtml(tx.memberName)}</div>
                <div class="tx-meta">${escapeHtml(tx.method)} &middot; ${escapeHtml(tx.dateLabel)}</div>
              </div>
            </div>
            <div class="tx-right">
              <div class="tx-amount">${escapeHtml(formatCurrency(tx.amountCents, tx.currency))}</div>
              <div class="tx-badge">VERIFIED</div>
            </div>
          </div>`
          )
          .join("")
      : `<div class="empty-note">No verified transactions recorded yet.</div>`;

  const methodRowsHtml = data.methodShares
    .map((m) => {
      const widthPct = m.amount_cents > 0 ? Math.max(4, Math.min(100, m.pct)) : 0;
      return `
        <div class="bar-row">
          <div class="bar-head">
            <span class="bar-label">${escapeHtml(m.label)}</span>
            <span class="bar-val" style="color:${m.color};">
              ${escapeHtml(formatCurrency(m.amount_cents, data.currency))} (${m.pct.toFixed(1)}%)
            </span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${widthPct}%;background:${m.color};"></div>
          </div>
        </div>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(data.gymName)} — Executive Performance Analytics</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body {
      background: #FFFFFF !important;
      color: #111827;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 12px;
      line-height: 1.45;
    }
    .page {
      background: #FFFFFF;
      width: 100%;
      max-width: 794px;
      margin: 0 auto;
    }
    .accent-bar {
      height: 5px;
      width: 100%;
      background: #E91E63;
      border-radius: 3px;
      margin-bottom: 16px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 14px;
      border-bottom: 1.5px solid #111827;
      margin-bottom: 16px;
    }
    .gym-pill {
      display: inline-block;
      background: #FDF2F8;
      color: #BE185D;
      border: 1px solid #FBCFE8;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.9px;
      text-transform: uppercase;
      padding: 3px 9px;
      border-radius: 6px;
      margin-bottom: 6px;
    }
    .report-title {
      font-size: 21px;
      font-weight: 800;
      color: #000000;
      letter-spacing: -0.3px;
    }
    .report-subtitle {
      font-size: 12px;
      color: #4B5563;
      margin-top: 3px;
    }
    .header-meta {
      text-align: right;
      flex-shrink: 0;
    }
    .meta-kicker {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
      color: #6B7280;
      text-transform: uppercase;
    }
    .meta-quarter {
      display: inline-block;
      margin-top: 4px;
      background: #F3F4F6;
      color: #111827;
      font-weight: 700;
      font-size: 11px;
      padding: 3px 9px;
      border-radius: 6px;
      border: 1px solid #E5E7EB;
    }
    .meta-date {
      font-size: 10.5px;
      color: #6B7280;
      margin-top: 5px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi-card {
      background: #FFFFFF;
      border: 1px solid #E5E7EB;
      border-radius: 10px;
      padding: 12px;
    }
    .kpi-label {
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.7px;
      color: #6B7280;
      text-transform: uppercase;
      margin-bottom: 8px;
    }
    .kpi-value-row {
      display: flex;
      align-items: baseline;
      gap: 6px;
      flex-wrap: wrap;
    }
    .kpi-value {
      font-size: 20px;
      font-weight: 800;
      color: #000000;
    }
    .kpi-value-green {
      color: #16A34A;
    }
    .pill-muted {
      font-size: 9.5px;
      font-weight: 700;
      background: #F3F4F6;
      color: #4B5563;
      padding: 2px 6px;
      border-radius: 5px;
    }
    .pill-pink {
      font-size: 9.5px;
      font-weight: 700;
      background: #FDF2F8;
      color: #E91E63;
      padding: 2px 6px;
      border-radius: 5px;
    }
    .kpi-foot {
      font-size: 10.5px;
      color: #6B7280;
      margin-top: 6px;
    }
    .two-col {
      display: grid;
      grid-template-columns: 1fr 1.15fr;
      gap: 12px;
      margin-bottom: 14px;
    }
    .card {
      background: #FFFFFF;
      border: 1px solid #E5E7EB;
      border-radius: 12px;
      padding: 14px;
    }
    .card-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 4px;
    }
    .kicker {
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      color: #6B7280;
    }
    .kicker-pink { color: #E91E63; }
    .kicker-green { color: #16A34A; }
    .card-title {
      font-size: 14.5px;
      font-weight: 800;
      color: #000000;
      margin-top: 2px;
    }
    .card-sub {
      font-size: 11px;
      color: #6B7280;
      margin-bottom: 12px;
    }
    .bar-row {
      margin-bottom: 11px;
    }
    .bar-row:last-child { margin-bottom: 0; }
    .bar-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
      font-size: 11px;
    }
    .bar-label {
      font-weight: 700;
      color: #1F2937;
    }
    .bar-val {
      font-weight: 800;
    }
    .bar-track {
      height: 7px;
      width: 100%;
      background: #F3F4F6;
      border-radius: 999px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      border-radius: 999px;
    }
    .chart-box {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 8px;
      height: 142px;
      padding: 10px 6px 4px 6px;
      border-bottom: 1px solid #F3F4F6;
    }
    .chart-col {
      flex: 1;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
    }
    .chart-val {
      font-size: 9.5px;
      font-weight: 800;
      color: #16A34A;
      margin-bottom: 4px;
      min-height: 13px;
      text-align: center;
    }
    .chart-bar-wrap {
      width: 100%;
      max-width: 34px;
      height: 92px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }
    .chart-bar {
      width: 100%;
      border-radius: 7px 7px 4px 4px;
    }
    .chart-month {
      font-size: 10px;
      color: #6B7280;
      font-weight: 600;
      margin-top: 6px;
    }
    .chart-month-active {
      color: #111827;
      font-weight: 800;
    }
    .chart-foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 10px;
      font-size: 11px;
      font-weight: 700;
      color: #374151;
    }
    .tx-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 10px;
      border: 1px solid #F3F4F6;
      background: #F9FAFB;
      border-radius: 8px;
      margin-bottom: 7px;
    }
    .tx-row:last-child { margin-bottom: 0; }
    .tx-left {
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .tx-check {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      background: #DCFCE7;
      color: #16A34A;
      font-weight: 800;
      font-size: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .tx-name {
      font-size: 11.5px;
      font-weight: 700;
      color: #111827;
    }
    .tx-meta {
      font-size: 10px;
      color: #6B7280;
    }
    .tx-right {
      text-align: right;
    }
    .tx-amount {
      font-size: 12px;
      font-weight: 800;
      color: #16A34A;
    }
    .tx-badge {
      font-size: 8.5px;
      font-weight: 800;
      color: #16A34A;
      letter-spacing: 0.6px;
    }
    .empty-note {
      padding: 18px 0;
      text-align: center;
      color: #6B7280;
      font-size: 11.5px;
    }
    .ledger-foot {
      margin-top: 12px;
      padding-top: 8px;
      border-top: 1px solid #F3F4F6;
      font-size: 10px;
      font-weight: 700;
      color: #6B7280;
      text-transform: uppercase;
      letter-spacing: 0.6px;
    }
    .page-footer {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid #E5E7EB;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #6B7280;
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="accent-bar"></div>

    <div class="header">
      <div>
        <div class="gym-pill">${escapeHtml(data.gymName)}</div>
        <div class="report-title">Executive Performance Analytics</div>
        <div class="report-subtitle">Real-time revenue intelligence and operational mix metrics.</div>
      </div>
      <div class="header-meta">
        <div class="meta-kicker">Executive Report</div>
        <div class="meta-quarter">${escapeHtml(data.quarterLabel)}</div>
        <div class="meta-date">Generated ${escapeHtml(generatedLabel)}</div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Active Members</div>
        <div class="kpi-value-row">
          <div class="kpi-value">${data.activeMembers}</div>
        </div>
        <div class="kpi-foot">Current active roster</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Check-Ins Today</div>
        <div class="kpi-value-row">
          <div class="kpi-value">${data.checkinsToday}</div>
          <span class="pill-muted">Stable</span>
        </div>
        <div class="kpi-foot">Attendance scans</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Gross Revenue</div>
        <div class="kpi-value-row">
          <div class="kpi-value kpi-value-green">${escapeHtml(formatCurrency(data.totalRevenueCents, data.currency))}</div>
        </div>
        <div class="kpi-foot">${data.transactionCount} paid transactions</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Staff Roster</div>
        <div class="kpi-value-row">
          <div class="kpi-value">${data.trainers}</div>
          <span class="pill-pink">Active</span>
        </div>
        <div class="kpi-foot">Trainers on duty</div>
      </div>
    </div>

    <div class="two-col">
      <div class="card">
        <div class="card-head">
          <div>
            <div class="kicker kicker-pink">System Analytics</div>
            <div class="card-title">Operational Mix</div>
          </div>
        </div>
        <div class="card-sub">Resource distribution across active gym sectors.</div>

        <div class="bar-row">
          <div class="bar-head">
            <span class="bar-label">Active Members</span>
            <span class="bar-val" style="color:#16A34A;">${data.membersPct}% (${data.activeMembers})</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${Math.min(100, data.membersPct)}%;background:#34C759;"></div>
          </div>
        </div>

        <div class="bar-row">
          <div class="bar-head">
            <span class="bar-label">Trainers</span>
            <span class="bar-val" style="color:#E91E63;">${data.trainersPct}% (${data.trainers})</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${Math.min(100, data.trainersPct)}%;background:#E91E63;"></div>
          </div>
        </div>

        <div class="bar-row">
          <div class="bar-head">
            <span class="bar-label">Daily Attendance Rate</span>
            <span class="bar-val" style="color:#E91E63;">${data.attendanceRatePct}%</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${Math.min(100, Math.max(data.attendanceRatePct > 0 ? 4 : 0, data.attendanceRatePct))}%;background:#E91E63;"></div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="kicker kicker-green">Financial Growth</div>
            <div class="card-title">Monthly Revenue Breakdown</div>
          </div>
          <span class="pill-muted">${escapeHtml(data.quarterLabel)}</span>
        </div>
        <div class="chart-box">
          ${chartColumnsHtml}
        </div>
        <div class="chart-foot">
          <span>Average Transaction: ${escapeHtml(formatCurrency(data.avgTxCents, data.currency))}</span>
          <span>Total: ${escapeHtml(formatCurrency(data.totalRevenueCents, data.currency))}</span>
        </div>
      </div>
    </div>

    <div class="two-col">
      <div class="card">
        <div class="card-head">
          <div>
            <div class="kicker">Audit Logs</div>
            <div class="card-title">Recent Transactions</div>
          </div>
        </div>
        <div class="card-sub">Verified paid payment entries.</div>
        ${transactionsHtml}
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="kicker">Gateway Mix</div>
            <div class="card-title">Payment Method Share</div>
          </div>
        </div>
        <div class="card-sub">Distribution across cash, UPI, and manual QR.</div>
        ${methodRowsHtml}
        <div class="ledger-foot">Encrypted Ledger Sync &middot; PulseFit Analytics</div>
      </div>
    </div>

    <div class="page-footer">
      <span>${escapeHtml(data.gymName)} &mdash; Executive Performance Analytics</span>
      <span>Generated via PulseFit &middot; Page 1 of 1</span>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Generates a pure-WHITE, print-ready A4 PDF Blob using jsPDF (Web & Node).
 */
export async function generateExecutiveReportPdf(data: ExecutiveReportData): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  const pageW = 210;
  const pageH = 297;
  const marginX = 14;
  const rightX = pageW - marginX; // 196
  const contentW = rightX - marginX; // 182

  // Explicit pure white A4 background
  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, pageW, pageH, "F");

  // ── Top Accent Bar ─────────────────────────────────────────────────────────
  pdf.setFillColor(233, 30, 99); // #E91E63
  pdf.roundedRect(marginX, 11, contentW, 2.2, 1, 1, "F");

  // ── Header ─────────────────────────────────────────────────────────────────
  // Gym pill
  const gymLabel = data.gymName.toUpperCase();
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  const gymPillW = Math.min(82, pdf.getTextWidth(gymLabel) + 7);
  pdf.setFillColor(253, 242, 248);
  pdf.setDrawColor(251, 207, 232);
  pdf.setLineWidth(0.25);
  pdf.roundedRect(marginX, 16.5, gymPillW, 5.5, 1.5, 1.5, "FD");
  pdf.setTextColor(190, 24, 93);
  pdf.text(gymLabel, marginX + 3.5, 20.3);

  // Title & Subtitle
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.setTextColor(0, 0, 0);
  pdf.text("Executive Performance Analytics", marginX, 29.5);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(75, 85, 99);
  pdf.text("Real-time revenue intelligence and operational mix metrics.", marginX, 34.8);

  // Right metadata block
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(107, 114, 128);
  pdf.text("EXECUTIVE REPORT", rightX, 19.5, { align: "right" });

  // Quarter pill
  const qW = pdf.getTextWidth(data.quarterLabel) + 7;
  pdf.setFillColor(243, 244, 246);
  pdf.setDrawColor(229, 231, 235);
  pdf.roundedRect(rightX - qW, 21.8, qW, 5.6, 1.5, 1.5, "FD");
  pdf.setTextColor(17, 24, 39);
  pdf.text(data.quarterLabel, rightX - qW / 2, 25.6, { align: "center" });

  const genStr = data.generatedAt.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(107, 114, 128);
  pdf.text(`Generated ${genStr}`, rightX, 33.5, { align: "right" });

  // Header divider line
  pdf.setDrawColor(17, 24, 39);
  pdf.setLineWidth(0.45);
  pdf.line(marginX, 39, rightX, 39);

  // ── 4 KPI Summary Cards ────────────────────────────────────────────────────
  let y = 43.5;
  const kpiGap = 3.5;
  const kpiW = (contentW - kpiGap * 3) / 4;
  const kpiH = 26;

  const kpis: Array<{
    label: string;
    value: string;
    valueColor: [number, number, number];
    badge?: { text: string; bg: [number, number, number]; fg: [number, number, number] };
    footer: string;
  }> = [
    {
      label: "ACTIVE MEMBERS",
      value: String(data.activeMembers),
      valueColor: [0, 0, 0],
      footer: "Current active roster",
    },
    {
      label: "CHECK-INS TODAY",
      value: String(data.checkinsToday),
      valueColor: [0, 0, 0],
      badge: { text: "Stable", bg: [243, 244, 246], fg: [75, 85, 99] },
      footer: "Attendance scans",
    },
    {
      label: "GROSS REVENUE",
      value: formatPdfCurrency(data.totalRevenueCents, data.currency),
      valueColor: [22, 163, 74],
      footer: `${data.transactionCount} paid transactions`,
    },
    {
      label: "STAFF ROSTER",
      value: String(data.trainers),
      valueColor: [0, 0, 0],
      badge: { text: "Active", bg: [253, 242, 248], fg: [233, 30, 99] },
      footer: "Trainers on duty",
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(229, 231, 235);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(x, y, kpiW, kpiH, 2.5, 2.5, "FD");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(107, 114, 128);
    pdf.text(kpi.label, x + 3.5, y + 6);

    const valFontSize = kpi.value.length > 10 ? 11.5 : 14.5;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(valFontSize);
    pdf.setTextColor(...kpi.valueColor);
    pdf.text(kpi.value, x + 3.5, y + 15.2);

    if (kpi.badge) {
      const valW = pdf.getTextWidth(kpi.value);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      const bW = pdf.getTextWidth(kpi.badge.text) + 4;
      const bX = Math.min(x + kpiW - bW - 2.5, x + 3.5 + valW + 2.5);
      pdf.setFillColor(...kpi.badge.bg);
      pdf.roundedRect(bX, y + 11.2, bW, 4.4, 1, 1, "F");
      pdf.setTextColor(...kpi.badge.fg);
      pdf.text(kpi.badge.text, bX + bW / 2, y + 14.2, { align: "center" });
    }

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(107, 114, 128);
    pdf.text(kpi.footer, x + 3.5, y + 22.3);
  });

  // ── Middle Row: Operational Mix (Left) + Monthly Revenue Breakdown (Right) ─
  y += kpiH + 5;
  const colGap = 4.5;
  const leftW = 84;
  const rightW = contentW - leftW - colGap; // 93.5
  const midH = 74;

  // Left card: Operational Mix
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(229, 231, 235);
  pdf.setLineWidth(0.3);
  pdf.roundedRect(marginX, y, leftW, midH, 3, 3, "FD");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.2);
  pdf.setTextColor(233, 30, 99);
  pdf.text("SYSTEM ANALYTICS", marginX + 4.5, y + 7);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(0, 0, 0);
  pdf.text("Operational Mix", marginX + 4.5, y + 13);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(107, 114, 128);
  pdf.text("Resource distribution across active gym sectors.", marginX + 4.5, y + 18.2);

  const mixRows: Array<{ label: string; valueLabel: string; pct: number; color: [number, number, number] }> = [
    {
      label: "Active Members",
      valueLabel: `${data.membersPct}% (${data.activeMembers})`,
      pct: data.membersPct,
      color: [52, 199, 89],
    },
    {
      label: "Trainers",
      valueLabel: `${data.trainersPct}% (${data.trainers})`,
      pct: data.trainersPct,
      color: [233, 30, 99],
    },
    {
      label: "Daily Attendance Rate",
      valueLabel: `${data.attendanceRatePct}%`,
      pct: data.attendanceRatePct,
      color: [233, 30, 99],
    },
  ];

  const barTrackW = leftW - 9;
  mixRows.forEach((row, idx) => {
    const ry = y + 27 + idx * 15.5;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(31, 41, 55);
    pdf.text(row.label, marginX + 4.5, ry);

    pdf.setTextColor(...row.color);
    pdf.text(row.valueLabel, marginX + leftW - 4.5, ry, { align: "right" });

    pdf.setFillColor(243, 244, 246);
    pdf.roundedRect(marginX + 4.5, ry + 2.3, barTrackW, 3.2, 1.5, 1.5, "F");

    if (row.pct > 0) {
      const fillW = Math.max(3, (Math.min(100, row.pct) / 100) * barTrackW);
      pdf.setFillColor(...row.color);
      pdf.roundedRect(marginX + 4.5, ry + 2.3, fillW, 3.2, 1.5, 1.5, "F");
    }
  });

  // Right card: Monthly Revenue Breakdown
  const rightCardX = marginX + leftW + colGap;
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(229, 231, 235);
  pdf.roundedRect(rightCardX, y, rightW, midH, 3, 3, "FD");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.2);
  pdf.setTextColor(22, 163, 74);
  pdf.text("FINANCIAL GROWTH", rightCardX + 4.5, y + 7);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(0, 0, 0);
  pdf.text("Monthly Revenue Breakdown", rightCardX + 4.5, y + 13);

  // Quarter pill inside chart card
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  const rqW = pdf.getTextWidth(data.quarterLabel) + 5;
  pdf.setFillColor(243, 244, 246);
  pdf.roundedRect(rightCardX + rightW - rqW - 4.5, y + 5, rqW, 5.2, 1.3, 1.3, "F");
  pdf.setTextColor(55, 65, 81);
  pdf.text(data.quarterLabel, rightCardX + rightW - rqW / 2 - 4.5, y + 8.5, { align: "center" });

  // 6-Month Bar Chart
  const chartBaseY = y + 57.5;
  const chartMaxBarH = 31;
  const maxMonthRev = Math.max(...data.monthlyPoints.map((pt) => pt.revenue_cents), 1);
  const slotW = (rightW - 10) / Math.max(data.monthlyPoints.length, 1);

  pdf.setDrawColor(243, 244, 246);
  pdf.setLineWidth(0.25);
  pdf.line(rightCardX + 4.5, chartBaseY, rightCardX + rightW - 4.5, chartBaseY);

  data.monthlyPoints.forEach((pt, idx) => {
    const cx = rightCardX + 5 + idx * slotW + slotW / 2;
    const barW = Math.min(9.5, slotW - 4);
    const hasRev = pt.revenue_cents > 0;
    const barH = hasRev ? Math.max(5, (pt.revenue_cents / maxMonthRev) * chartMaxBarH) : 2;

    if (hasRev) {
      pdf.setFillColor(233, 30, 99);
    } else {
      pdf.setFillColor(229, 231, 235);
    }
    pdf.roundedRect(cx - barW / 2, chartBaseY - barH, barW, barH, 1.8, 1.8, "F");

    if (hasRev) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(22, 163, 74);
      pdf.text(formatPdfCurrency(pt.revenue_cents, data.currency), cx, chartBaseY - barH - 2, {
        align: "center",
      });
    }

    pdf.setFont("helvetica", hasRev ? "bold" : "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(hasRev ? 17 : 107, hasRev ? 24 : 114, hasRev ? 39 : 128);
    pdf.text(pt.period, cx, chartBaseY + 4.8, { align: "center" });
  });

  // Chart Footer
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(55, 65, 81);
  pdf.text(
    `Average Transaction: ${formatPdfCurrency(data.avgTxCents, data.currency)}`,
    rightCardX + 4.5,
    y + midH - 4.5
  );

  // ── Bottom Row: Recent Transactions (Left) + Payment Method Share (Right) ──
  y += midH + 5;
  const botH = 112;

  // Left card: Recent Transactions
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(229, 231, 235);
  pdf.setLineWidth(0.3);
  pdf.roundedRect(marginX, y, leftW, botH, 3, 3, "FD");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.2);
  pdf.setTextColor(107, 114, 128);
  pdf.text("AUDIT LOGS", marginX + 4.5, y + 7);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(0, 0, 0);
  pdf.text("Recent Transactions", marginX + 4.5, y + 13);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(107, 114, 128);
  pdf.text("Verified paid payment entries.", marginX + 4.5, y + 18);

  if (data.recentTransactions.length === 0) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(107, 114, 128);
    pdf.text("No recent transactions recorded yet.", marginX + leftW / 2, y + 48, { align: "center" });
  } else {
    const visibleTx = data.recentTransactions.slice(0, 7);
    visibleTx.forEach((tx, idx) => {
      const ty = y + 22.5 + idx * 12;
      pdf.setFillColor(249, 250, 251);
      pdf.setDrawColor(243, 244, 246);
      pdf.roundedRect(marginX + 4, ty, leftW - 8, 10.4, 2, 2, "FD");

      // Green verification dot
      pdf.setFillColor(220, 252, 231);
      pdf.roundedRect(marginX + 6, ty + 2.4, 5.5, 5.5, 1.3, 1.3, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(22, 163, 74);
      pdf.text("OK", marginX + 8.75, ty + 6.1, { align: "center" });

      // Name & method/date
      const safeName = tx.memberName.length > 22 ? `${tx.memberName.slice(0, 21)}...` : tx.memberName;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.2);
      pdf.setTextColor(17, 24, 39);
      pdf.text(safeName, marginX + 13.5, ty + 4.6);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(107, 114, 128);
      pdf.text(`${tx.method} - ${tx.dateLabel}`, marginX + 13.5, ty + 8.5);

      // Right amount & verified badge
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.2);
      pdf.setTextColor(22, 163, 74);
      pdf.text(formatPdfCurrency(tx.amountCents, tx.currency), marginX + leftW - 6, ty + 4.6, {
        align: "right",
      });

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.2);
      pdf.setTextColor(22, 163, 74);
      pdf.text("VERIFIED", marginX + leftW - 6, ty + 8.4, { align: "right" });
    });
  }

  // Right card: Payment Method Share
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(229, 231, 235);
  pdf.roundedRect(rightCardX, y, rightW, botH, 3, 3, "FD");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.2);
  pdf.setTextColor(107, 114, 128);
  pdf.text("GATEWAY MIX", rightCardX + 4.5, y + 7);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(0, 0, 0);
  pdf.text("Payment Method Share", rightCardX + 4.5, y + 13);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(107, 114, 128);
  pdf.text("Distribution across cash, UPI, and manual QR.", rightCardX + 4.5, y + 18.2);

  const methodTrackW = rightW - 9;
  const colorMap: Record<PaymentMethodShareItem["key"], [number, number, number]> = {
    CASH: [52, 199, 89],
    UPI: [0, 122, 255],
    MANUAL_QR: [233, 30, 99],
    OTHER: [107, 114, 128],
  };

  data.methodShares.forEach((m, idx) => {
    const my = y + 28 + idx * 17.5;
    const rgb = colorMap[m.key];

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(31, 41, 55);
    pdf.text(m.label, rightCardX + 4.5, my);

    pdf.setTextColor(...rgb);
    pdf.text(
      `${formatPdfCurrency(m.amount_cents, data.currency)} (${m.pct.toFixed(1)}%)`,
      rightCardX + rightW - 4.5,
      my,
      { align: "right" }
    );

    pdf.setFillColor(243, 244, 246);
    pdf.roundedRect(rightCardX + 4.5, my + 2.6, methodTrackW, 3.4, 1.5, 1.5, "F");

    if (m.amount_cents > 0) {
      const fillW = Math.max(3, (Math.min(100, m.pct) / 100) * methodTrackW);
      pdf.setFillColor(...rgb);
      pdf.roundedRect(rightCardX + 4.5, my + 2.6, fillW, 3.4, 1.5, 1.5, "F");
    }
  });

  // Ledger footer inside right card
  pdf.setDrawColor(243, 244, 246);
  pdf.setLineWidth(0.25);
  pdf.line(rightCardX + 4.5, y + botH - 12, rightCardX + rightW - 4.5, y + botH - 12);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.2);
  pdf.setTextColor(107, 114, 128);
  pdf.text("ENCRYPTED LEDGER SYNC  -  PULSEFIT ANALYTICS", rightCardX + 4.5, y + botH - 6.2);

  // ── Page Footer ────────────────────────────────────────────────────────────
  const footerY = pageH - 12;
  pdf.setDrawColor(229, 231, 235);
  pdf.setLineWidth(0.3);
  pdf.line(marginX, footerY - 4.5, rightX, footerY - 4.5);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.8);
  pdf.setTextColor(107, 114, 128);
  pdf.text(`${data.gymName} - Executive Performance Analytics`, marginX, footerY);
  pdf.text("Generated via PulseFit  |  Page 1 of 1", rightX, footerY, { align: "right" });

  return pdf.output("blob");
}
