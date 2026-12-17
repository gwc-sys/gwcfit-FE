const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..", "..", "..", "..");

function loadTsModule(relPath) {
  const fullPath = path.resolve(ROOT, relPath);
  const source = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });

  const mod = new Module(fullPath, module);
  mod.filename = fullPath;
  mod.paths = Module._nodeModulePaths(path.dirname(fullPath));

  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request.startsWith(".") && parent && parent.filename.startsWith(ROOT)) {
      const candidate = path.resolve(path.dirname(parent.filename), request);
      for (const ext of [".ts", ".tsx"]) {
        if (fs.existsSync(candidate + ext)) {
          return loadTsModule(path.relative(ROOT, candidate + ext));
        }
      }
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    mod._compile(outputText, fullPath);
  } finally {
    Module._load = originalLoad;
  }
  return mod.exports;
}

const samplePayments = [
  {
    id: "tx-1",
    member_name: "Mahesh Raskar member",
    method: "manual_qr",
    status: "paid",
    amount_cents: 99900,
    currency: "INR",
    paid_at: "2026-12-09T10:30:00Z",
    created_at: "2026-12-09T10:30:00Z",
  },
  {
    id: "tx-2",
    member_name: "Aarav Sharma",
    method: "cash",
    status: "paid",
    amount_cents: 99900,
    currency: "INR",
    paid_at: "2026-12-10T11:00:00Z",
    created_at: "2026-12-10T11:00:00Z",
  },
  {
    id: "tx-3",
    member_name: "Priya Patil",
    method: "upi",
    status: "paid",
    amount_cents: 100100,
    currency: "INR",
    paid_at: "2026-11-15T09:00:00Z",
    created_at: "2026-11-15T09:00:00Z",
  },
  {
    id: "tx-pending",
    member_name: "Pending User",
    method: "cash",
    status: "pending",
    amount_cents: 50000,
    currency: "INR",
    paid_at: null,
    created_at: "2026-12-12T09:00:00Z",
  },
];

const sampleDashboard = {
  active_members: 3,
  checkins_today: 1,
  trainers: 1,
  revenue_cents_this_month: 299900,
};

test("1. buildExecutiveReportData computes accurate KPIs, Operational Mix, 6-month revenue, and Gateway Mix", () => {
  const { buildExecutiveReportData, buildExecutiveReportFileName } = loadTsModule(
    "src/utils/executiveReportPdf.ts"
  );

  const report = buildExecutiveReportData({
    gymName: "ZD Fitness",
    dashboard: sampleDashboard,
    payments: samplePayments,
    now: new Date("2026-12-15T14:35:00Z"),
  });

  assert.equal(report.gymName, "ZD Fitness");
  assert.equal(report.quarterLabel, "Q4 2026");
  assert.equal(report.activeMembers, 3);
  assert.equal(report.checkinsToday, 1);
  assert.equal(report.trainers, 1);
  assert.equal(report.totalRevenueCents, 299900);
  assert.equal(report.transactionCount, 3);
  assert.equal(report.membersPct, 75);
  assert.equal(report.trainersPct, 25);
  assert.equal(report.attendanceRatePct, 33);
  assert.equal(report.monthlyPoints.length, 6);
  assert.equal(report.recentTransactions.length, 3);
  assert.equal(report.methodShares.find((m) => m.key === "CASH").amount_cents, 99900);
  assert.equal(report.methodShares.find((m) => m.key === "UPI").amount_cents, 100100);
  assert.equal(report.methodShares.find((m) => m.key === "MANUAL_QR").amount_cents, 99900);
  assert.equal(
    buildExecutiveReportFileName(report),
    "ZD_Fitness_Executive_Performance_Analytics_2026-12-15.pdf"
  );
});

test("2. executiveReportHtml renders a pure-white A4 report with all Executive Analytics sections and XSS escaping", () => {
  const { buildExecutiveReportData, executiveReportHtml } = loadTsModule(
    "src/utils/executiveReportPdf.ts"
  );

  const report = buildExecutiveReportData({
    gymName: "ZD Fitness <script>alert(1)</script>",
    dashboard: sampleDashboard,
    payments: samplePayments,
    now: new Date("2026-12-15T14:35:00Z"),
  });

  const html = executiveReportHtml(report);
  assert.ok(html.includes("background: #FFFFFF !important;"), "PDF HTML must force pure white background");
  assert.ok(html.includes("Executive Performance Analytics"));
  assert.ok(html.includes("Real-time revenue intelligence and operational mix metrics."));
  assert.ok(html.includes("Operational Mix"));
  assert.ok(html.includes("Monthly Revenue Breakdown"));
  assert.ok(html.includes("Recent Transactions"));
  assert.ok(html.includes("Payment Method Share"));
  assert.ok(html.includes("VERIFIED"));
  assert.ok(!html.includes("<script>alert(1)</script>"), "User strings must be HTML-escaped");
});

test("3. generateExecutiveReportPdf outputs a valid binary PDF blob on pure-white A4 canvas", async () => {
  const { buildExecutiveReportData, generateExecutiveReportPdf } = loadTsModule(
    "src/utils/executiveReportPdf.ts"
  );

  const report = buildExecutiveReportData({
    gymName: "ZD Fitness",
    dashboard: sampleDashboard,
    payments: samplePayments,
    now: new Date("2026-12-15T14:35:00Z"),
  });

  const blob = await generateExecutiveReportPdf(report);
  assert.ok(blob && typeof blob.arrayBuffer === "function", "Expected a valid Blob instance");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.ok(bytes.length > 2000, `Expected substantial PDF output, got ${bytes.length} bytes`);
  const header = Buffer.from(bytes.slice(0, 5)).toString("ascii");
  assert.equal(header, "%PDF-", "Generated file must start with %PDF- magic header");
});

test("4. Web and Mobile ReportsScreen wire real handleExportPdf without fake alerts", () => {
  const webSource = fs.readFileSync(
    path.resolve(ROOT, "src/ui/web/pages/saas/ReportsScreen.tsx"),
    "utf8"
  );
  const mobileSource = fs.readFileSync(
    path.resolve(ROOT, "src/ui/mobile/screens/saas/ReportsScreen.tsx"),
    "utf8"
  );

  assert.ok(webSource.includes("handleExportPdf"), "Web ReportsScreen must wire handleExportPdf");
  assert.ok(mobileSource.includes("handleExportPdf"), "Mobile ReportsScreen must wire handleExportPdf");
  assert.ok(
    !mobileSource.includes("Executive Performance Report has been downloaded and ready to share."),
    "Mobile ReportsScreen must not use fake Alert placeholder for Export PDF"
  );
  assert.ok(!webSource.includes("Quick Action"), "Web ReportsScreen must not render Quick Action button");
  assert.ok(!mobileSource.includes("Quick Action"), "Mobile ReportsScreen must not render Quick Action button");
});
