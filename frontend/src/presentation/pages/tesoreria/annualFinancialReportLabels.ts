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
export function explainCategories(items: { name: string; amount: number }[], kind: "ingreso" | "gasto") {
  if (!items.length) return `No se registraron categorías de ${kind} en este período.`;
  const maximum = Math.max(...items.map(item => item.amount));
  if (maximum <= 0) return `No hay montos positivos de ${kind} para comparar.`;
  const leaders = items.filter(item => item.amount === maximum);
  if (leaders.length > 1) return `Hay un empate entre ${leaders.length} categorías con ${formatReportMoney(maximum)} cada una.`;
  return `${categoryLabel(leaders[0].name)} registró el mayor ${kind}: ${formatReportMoney(maximum)}.`;
}
