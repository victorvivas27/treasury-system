import { expect, it } from "vitest";
import { cepaPercent, explainCategories, groupMovementDescriptions, possiblePreviousBalance } from "./annualFinancialReportLabels";

it("explica ausencia de datos, empate y categoría mayor sin inventar causas", () => {
  expect(explainCategories([], "gasto")).toContain("No se registraron");
  expect(explainCategories([{ name: "FOOD", amount: 100 }, { name: "EVENTS", amount: 100 }], "gasto")).toContain("empate");
  expect(explainCategories([{ name: "FOOD", amount: 100 }, { name: "EVENTS", amount: 50 }], "gasto")).toContain("Alimentación registró el mayor gasto: $ 100");
});

it("agrupa descripciones iguales y separa ingresos de gastos", () => {
  const groups = groupMovementDescriptions([
    { type: "Ingreso", description: " Fiesta  familiar ", income: 200, expense: 0 },
    { type: "Ingreso", description: "fiesta familiar", income: 100, expense: 0 },
    { type: "Egreso", description: "Fiesta familiar", income: 0, expense: 50 },
  ]);
  expect(groups).toEqual([{ name: "Fiesta familiar", type: "Ingreso", amount: 300, count: 2 }, { name: "Fiesta familiar", type: "Egreso", amount: 50, count: 1 }]);
});

it("identifica solo posibles saldos anteriores y calcula participación sin dividir por cero", () => {
  expect(possiblePreviousBalance("Transferencia Juan Pablo saldo 2025", 2026)).toBe(true);
  expect(possiblePreviousBalance("saldo de fiesta", 2026)).toBe(false);
  expect(cepaPercent(20, 24)).toBeCloseTo(83.333);
  expect(cepaPercent(0, 0)).toBe(0);
});
