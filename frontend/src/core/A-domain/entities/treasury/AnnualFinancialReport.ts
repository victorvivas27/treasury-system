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
  movements: { date: string; type: string; category: string; income: number; expense: number }[];
}
