import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TreasuryUseCases } from "@/core/B-application/use-cases/treasury/TreasuryUseCases";
import { TreasuryRepositoryImpl } from "@/core/C-infra/repositories/treasury/TreasuryRepositoryImpl";
import { AnnualFinancialReportView } from "./AnnualFinancialReportView";

afterEach(() => vi.restoreAllMocks());

it("muestra cifras del servidor y aclara que el saldo no está disponible", async () => {
  vi.spyOn(TreasuryRepositoryImpl.prototype, "getManagedCourseSettings").mockResolvedValue({ course: "4A", schoolYear: 2024, history: [] });
  vi.spyOn(TreasuryUseCases.prototype, "annualFinancialReport").mockResolvedValue({
    year: 2024, cutoff: "2024-01-31", generatedOn: "2024-02-01", income: 15000,
    expense: 100000, net: -85000, movementCount: 2,
    months: [{ month: 1, income: 15000, expense: 100000 }],
    incomeCategories: [{ name: "SALE", amount: 15000, count: 1 }],
    expenseCategories: [{ name: "FOOD", amount: 100000, count: 1 }], activities: [], movements: [],
    fees: { configured: true, expected: 15000, received: 15000, pending: 0, paymentCount: 1 },
    eventIncomes: [], courseTripExpenses: [], courseTripTotal: 0, cepa: { currentFamilies: 2, paid: 1, notRecordedAsPaid: 1 },
  });
  render(<AnnualFinancialReportView />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Generar informe" })).toBeEnabled());
  expect(screen.getByRole("spinbutton", { name: "Año" })).toHaveValue(2024);
  expect(screen.getByText("Curso 4A")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Generar informe" }));
  await waitFor(() => expect(screen.getByText(/no disponibles/i)).toBeInTheDocument());
  expect(screen.getAllByText(/15\.000/).length).toBeGreaterThan(0);
  expect(screen.getByText(/no es un saldo disponible/i)).toBeInTheDocument();
  expect(screen.getByText("Ventas")).toBeInTheDocument();
  expect(screen.getByText("Alimentación")).toBeInTheDocument();
  expect(screen.getAllByText(/100,0% del total/)).toHaveLength(2);
});
