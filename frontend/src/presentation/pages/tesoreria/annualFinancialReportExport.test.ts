import { beforeEach, expect, it, vi } from "vitest";
import type { AnnualFinancialReport } from "@/core/A-domain/entities/treasury/AnnualFinancialReport";

const capture = vi.hoisted(() => ({ pdf: [] as string[], slides: [] as string[], charts: 0, triangles: 0 }));
vi.mock("jspdf", () => ({ jsPDF: class {
  setFontSize() { return this; }
  setFillColor() { return this; }
  setTextColor() { return this; }
  setDrawColor() { return this; }
  setFont() { return this; }
  rect() { return this; }
  triangle() { capture.triangles++; return this; }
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
  ChartType = { bar: "bar", pie: "pie" };
  ShapeType = { rect: "rect" };
  addSlide() { return { addText: (text: string) => capture.slides.push(text), addNotes: () => undefined, addChart: () => { capture.charts++; }, addShape: () => undefined }; }
  async writeFile() { return ""; }
} }));
import { buildAnnualPlainText, exportAnnualPdf, exportAnnualPptx } from "./annualFinancialReportExport";

const snapshot: AnnualFinancialReport = {
  year: 2024, course: "4A", cutoff: "2024-03-31", generatedOn: "2024-04-01", income: 15000, expense: 100000,
  net: -85000, movementCount: 2, months: [{ month: 3, income: 15000, expense: 100000 }],
  incomeCategories: [{ name: "SALE", amount: 15000, count: 1 }],
  expenseCategories: [{ name: "FOOD", amount: 100000, count: 1 }],
  activities: [{ name: "Actividad", income: 15000, expense: 100000, net: -85000, unposted: 0 }], movements: [
    { date: "2024-01-02", type: "Ingreso", category: "OTHER", description: "Transferencia Juan Pablo saldo 2023", income: 15000, expense: 0 },
    { date: "2024-03-04", type: "Egreso", category: "FOOD", description: "Paseo de fin de año", income: 0, expense: 100000 },
  ],
  fees: { configured: true, expected: 15000, received: 15000, pending: 0, paymentCount: 1 },
  eventIncomes: [], courseTripExpenses: [], courseTripTotal: 0, cepa: { currentFamilies: 2, paid: 1, notRecordedAsPaid: 1 },
  community: { students: 25, boys: 12, girls: 13, other: 0, guardians: 30, families: 24 },
  cepaDetail: { paidCount: 1, recordedTotal: 5000, withoutAmount: 0, payments: [{ familyCode: "F1", guardian: "Apoderado A", student: "Estudiante A", date: "2024-02-02", amount: 5000 }] },
  solidarity: { paidCount: 1, recordedTotal: 0, withoutAmount: 1, payments: [{ familyCode: "F2", guardian: "Apoderado B", student: "Estudiante B", date: "2024-02-03", amount: null }] },
};

beforeEach(() => { capture.pdf.length = 0; capture.slides.length = 0; capture.charts = 0; capture.triangles = 0; });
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
  for (const value of ["Transferencia Juan Pablo saldo 2023", "Paseo de fin de año", "04/03/2024", "Estudiantes activos: 25", "Apoderados registrados: 30", "Apoderado A", "Apoderado B", "Monto no registrado"]) {
    expect(pdf).toContain(value);
    expect(slides).toContain(value);
  }
  expect(capture.charts).toBe(0);
  expect(capture.triangles).toBe(0);
  const text = buildAnnualPlainText(snapshot);
  expect(text).toContain("Apoderados registrados: 30");
  expect(text).toContain("Transferencia Juan Pablo saldo 2023");
  expect(text).toContain("Posible saldo anterior");
  expect(text).toContain("Saldo inicial y final: no verificados");
  expect(text).not.toMatch(/categoría/i);
});
