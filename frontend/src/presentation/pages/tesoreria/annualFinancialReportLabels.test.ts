import { expect, it } from "vitest";
import { explainCategories } from "./annualFinancialReportLabels";

it("explica ausencia de datos, empate y categoría mayor sin inventar causas", () => {
  expect(explainCategories([], "gasto")).toContain("No se registraron");
  expect(explainCategories([{ name: "FOOD", amount: 100 }, { name: "EVENTS", amount: 100 }], "gasto")).toContain("empate");
  expect(explainCategories([{ name: "FOOD", amount: 100 }, { name: "EVENTS", amount: 50 }], "gasto")).toContain("Alimentación registró el mayor gasto: $ 100");
});
