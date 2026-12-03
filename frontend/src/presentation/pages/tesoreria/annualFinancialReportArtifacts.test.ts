import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { expect, it, vi } from "vitest";
import { buildAnnualPdf, buildAnnualPptx } from "./annualFinancialReportExport";
import type { AnnualFinancialReport } from "@/core/A-domain/entities/treasury/AnnualFinancialReport";

it("genera archivos PDF y PPTX reales con cifras ficticias identificadas", async () => {
  const pdfPath = join(tmpdir(), "treasury-informe-fixture.pdf");
  const pptxPath = join(tmpdir(), "treasury-informe-fixture.pptx");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const png = readFileSync(join(process.cwd(), "public", url.replace(/^\/+/, "")));
    return { ok: true, blob: async () => new Blob([png], { type: "image/png" }) };
  }));
  const snapshot: AnnualFinancialReport = {
    year: 2026, course: "Curso de prueba", cutoff: "2026-03-31", generatedOn: "2026-04-01", income: 15000, expense: 100000,
    net: -85000, movementCount: 3, months: [{ month: 3, income: 15000, expense: 100000 }],
    incomeCategories: [{ name: "EVENT", amount: 15000, count: 2 }],
    expenseCategories: [{ name: "TRANSPORT", amount: 100000, count: 1 }],
    activities: [{ name: "Actividad ficticia", income: 15000, expense: 100000, net: -85000, unposted: 0 }], movements: [],
    fees: { configured: true, expected: 30000, received: 0, pending: 30000, paymentCount: 0 },
    eventIncomes: [{ name: "Fiesta familiar 1 (ejemplo)", date: "2026-02-01", income: 5000 },
      { name: "Fiesta familiar 2 (ejemplo)", date: "2026-03-01", income: 10000 }],
    courseTripExpenses: [{ date: "2026-03-15", description: "Paseo del curso - ejemplo", amount: 100000 }],
    courseTripTotal: 100000, cepa: { currentFamilies: 2, paid: 1, notRecordedAsPaid: 1 },
  };
  const pdf = await buildAnnualPdf(snapshot);
  const pptx = await buildAnnualPptx(snapshot);
  const pdfBytes = Buffer.from(pdf.output("arraybuffer"));
  const pptxBytes = await pptx.write({ outputType: "nodebuffer" }) as Buffer;
  writeFileSync(pdfPath, pdfBytes);
  writeFileSync(pptxPath, pptxBytes);
  expect(pdfBytes.subarray(0, 4).toString()).toBe("%PDF");
  expect(pptxBytes.subarray(0, 2).toString()).toBe("PK");
  vi.unstubAllGlobals();
});
