const labels: Record<string, string> = {
  RAFFLE: "Rifas", BINGO: "Bingos", DONATION: "Donaciones", SALE: "Ventas",
  EVENT: "Eventos", SCHOOL_ACTIVITY: "Actividades escolares", VOLUNTARY_CONTRIBUTION: "Aportes voluntarios",
  GRANT: "Subvenciones", REFUND: "Devoluciones", INTEREST: "Intereses", OTHER: "Otros",
  MATERIALS: "Materiales", SERVICES: "Servicios", EVENTS: "Eventos", REPAIRS: "Reparaciones",
  TRANSPORT: "Transporte", FOOD: "Alimentación", DECORATION: "Decoración", PRIZES: "Premios",
  ADMINISTRATION: "Administración",
};
export const categoryLabel = (name: string) => labels[name] ?? name;
export const formatReportMoney = (value: number) => `$ ${new Intl.NumberFormat("es-CL").format(value)}`;
export const reportMonths = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const reportDate = (date: string) => date.split("-").reverse().join("/");
export const cepaPercent = (paid: number, total: number) => total > 0 ? paid / total * 100 : 0;
export const formatPercent = (value: number) => `${value.toFixed(1).replace(".", ",")}%`;
export function movementMetadata(item: { paymentMethod?: string | null; counterpart?: string | null; receiptNumber?: string | null; notes?: string | null }) {
  return [item.paymentMethod && `Medio: ${item.paymentMethod.replace(/_/g, " ")}`, item.counterpart && `Origen o destinatario: ${item.counterpart}`,
    item.receiptNumber && `Comprobante: ${item.receiptNumber}`, item.notes && `Observaciones: ${item.notes}`].filter(Boolean).join(" · ");
}
export function possiblePreviousBalance(description: string | null | undefined, year: number) {
  if (!description || !/\bsaldo\b/i.test(description)) return false;
  return description.includes(String(year - 1)) || /\banterior\b/i.test(description);
}
export function groupMovementDescriptions(items: { description?: string | null; type: string; income: number; expense: number }[]) {
  const groups = new Map<string, { name: string; type: string; amount: number; count: number }>();
  for (const item of items) {
    const name = item.description?.trim().replace(/\s+/g, " ") || "Sin descripción";
    const key = `${item.type}:${name.toLocaleLowerCase("es-CL")}`;
    const group = groups.get(key) ?? { name, type: item.type, amount: 0, count: 0 };
    group.amount += item.income || item.expense;
    group.count++;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount);
}
export function explainCategories(items: { name: string; amount: number }[], kind: "ingreso" | "gasto") {
  if (!items.length) return `No se registraron categorías de ${kind} en este período.`;
  const maximum = Math.max(...items.map(item => item.amount));
  if (maximum <= 0) return `No hay montos positivos de ${kind} para comparar.`;
  const leaders = items.filter(item => item.amount === maximum);
  if (leaders.length > 1) return `Hay un empate entre ${leaders.length} categorías con ${formatReportMoney(maximum)} cada una.`;
  return `${categoryLabel(leaders[0].name)} registró el mayor ${kind}: ${formatReportMoney(maximum)}.`;
}
