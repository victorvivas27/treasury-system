import { beforeEach, expect, it, vi } from "vitest";
import type { AnnualFinancialReport } from "@/core/A-domain/entities/treasury/AnnualFinancialReport";

const capture = vi.hoisted(() => ({ pdf: [] as string[], slides: [] as string[] }));
vi.mock("jspdf", () => ({ jsPDF: class {
  setFontSize() { return this; }
  setFillColor() { return this; }
  setTextColor() { return this; }
  setDrawColor() { return this; }
  setFont() { return this; }
  rect() { return this; }
  line() { return this; }
  saveGraphicsState() { return this; }
  restoreGraphicsState() { return this; }
  GState() { return {}; }
  setGState() { return this; }
  text(value: string | string[]) { capture.pdf.push(...(Array.isArray(value) ? value : [value])); return this; }
  splitTextToSize(value: string) { return [value]; }
  addPage() { return this; }
  save() { return this; }
} }));
vi.mock("pptxgenjs", () => ({ default: class {
  layout = "";
  ChartType = { bar: "bar" };
  ShapeType = { rect: "rect" };
  addSlide() { return { addText: (text: string) => capture.slides.push(text), addNotes: () => undefined, addChart: () => undefined, addShape: () => undefined }; }
  async writeFile() { return ""; }
} }));
import { exportAnnualPdf, exportAnnualPptx } from "./annualFinancialReportExport";

const snapshot: AnnualFinancialReport = {
  year: 2024, course: "4A", cutoff: "2024-03-31", generatedOn: "2024-04-01", income: 15000, expense: 100000,
  net: -85000, movementCount: 2, months: [{ month: 3, income: 15000, expense: 100000 }],
  incomeCategories: [{ name: "SALE", amount: 15000, count: 1 }],
  expenseCategories: [{ name: "FOOD", amount: 100000, count: 1 }],
  activities: [{ name: "Actividad", income: 15000, expense: 100000, net: -85000, unposted: 0 }], movements: [],
  fees: { configured: true, expected: 15000, received: 15000, pending: 0, paymentCount: 1 },
  eventIncomes: [], courseTripExpenses: [], courseTripTotal: 0, cepa: { currentFamilies: 2, paid: 1, notRecordedAsPaid: 1 },
};

beforeEach(() => { capture.pdf.length = 0; capture.slides.length = 0; });
it("usa las cifras y el corte de una misma instantánea en ambos formatos", async () => {
  await exportAnnualPdf(snapshot);
  await exportAnnualPptx(snapshot);
  const pdf = capture.pdf.join(" ");
  const slides = capture.slides.join(" ");
  for (const value of ["15.000", "100.000", "85.000", "31/03/2024"]) {
    expect(pdf).toContain(value);
    expect(slides).toContain(value);
  }
  expect(pdf).toContain("no disponible");
  expect(slides).toContain("no disponible");
  expect(pdf).toContain("Actividad");
  expect(slides).toContain("Actividad");
  expect(pdf).toContain("Curso 4A");
  expect(slides).toContain("Curso 4A");
});
