export interface AnnualFinancialReport {
  course?: string;
  year: number;
  cutoff: string;
  generatedOn: string;
  income: number;
  expense: number;
  net: number;
  movementCount: number;
  months: { month: number; income: number; expense: number }[];
  incomeCategories: { name: string; amount: number; count: number }[];
  expenseCategories: { name: string; amount: number; count: number }[];
  activities: { name: string; income: number; expense: number; net: number; unposted: number }[];
  fees: { configured: boolean; expected: number; received: number; pending: number; paymentCount: number };
  eventIncomes: { name: string; date: string; income: number }[];
  courseTripExpenses: { date: string; description: string; amount: number }[];
  courseTripTotal: number;
  cepa: { currentFamilies: number; paid: number; notRecordedAsPaid: number };
  community?: { students: number; boys: number; girls: number; other: number; guardians: number; families: number };
  cepaDetail?: ContributionReport;
  solidarity?: ContributionReport;
  movements: { date: string; type: string; category: string; description?: string | null; income: number; expense: number; paymentMethod?: string | null; counterpart?: string | null; receiptNumber?: string | null; notes?: string | null }[];
}

export interface ContributionReport {
  paidCount: number;
  recordedTotal: number;
  withoutAmount: number;
  payments: { familyCode: string; guardian: string | null; student: string | null; date: string; amount: number | null }[];
}
