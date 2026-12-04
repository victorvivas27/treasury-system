import type { AnnualFinancialReport, ContributionReport } from "@/core/A-domain/entities/treasury/AnnualFinancialReport";
import { formatReportMoney as money, movementMetadata, possiblePreviousBalance, reportDate, reportMonths } from "./annualFinancialReportLabels";

const contributionLines = (detail?: ContributionReport) => detail ? [
  `Pagos registrados: ${detail.paidCount}. Total de montos registrados: ${money(detail.recordedTotal)}.${detail.withoutAmount ? ` Pagos sin monto: ${detail.withoutAmount}.` : ""}`,
  ...(detail.payments.length ? detail.payments.map(item => `${item.guardian || item.familyCode || "Sin nombre registrado"} · ${item.student || "Estudiante no registrado"} · ${reportDate(item.date)} · ${item.amount == null ? "Monto no registrado" : money(item.amount)}`) : ["No hay pagos registrados hasta el corte."]),
  "Pagos registrados por familia: el nombre corresponde al apoderado principal y no identifica necesariamente a quien pagó. Solo se incluyen familias actualmente activas; los montos no acreditan una entrega a terceros."
] : ["Detalle no disponible."];

const communityLines = (report: AnnualFinancialReport) => report.community ? [
  `Estudiantes activos: ${report.community.students}. Niños: ${report.community.boys}. Niñas: ${report.community.girls}. Otro género o no especificado: ${report.community.other}.`,
  `Apoderados registrados: ${report.community.guardians}. Familias registradas: ${report.community.families}.`,
  "Datos actuales, no una matrícula histórica del año seleccionado."
] : ["Datos de la comunidad no disponibles."];

export function buildAnnualPlainText(report: AnnualFinancialReport) {
  const rows = [
    `NUESTRO AÑO EN NÚMEROS ${report.year}`,
    `${report.course ? `Curso ${report.course}` : "Curso no disponible"} · Del 01/01/${report.year} al ${reportDate(report.cutoff)} · Emitido el ${reportDate(report.generatedOn)}`,
    "", "NUESTRA COMUNIDAD", ...communityLines(report),
    "", "RESUMEN DEL PERÍODO", `Recibido: ${money(report.income)}`, `Gastado: ${money(report.expense)}`,
    `Diferencia del período: ${money(report.net)}`, "Saldo inicial y final: no verificados.",
    "", "CUOTA DEL CURSO", ...(report.fees.configured ? [
      `Cuotas registradas: ${money(report.fees.expected)}. Recibido durante el período: ${money(report.fees.received)} (${report.fees.paymentCount} pagos). Pendiente: ${money(report.fees.pending)}.`,
      "El pendiente considera pagos anteriores al año; los ingresos generales incluyen pagos de otros planes recibidos en el período."
    ] : ["No hay configuración de cuotas para este año."]),
    "", "EVENTOS", ...(report.eventIncomes.length ? report.eventIncomes.map(item => `${reportDate(item.date)} · ${item.name}: ingreso vinculado ${money(item.income)}`) : ["No hay eventos registrados hasta el corte."]),
    "", "RECAUDACIONES", ...(report.activities.length ? report.activities.map(item => `${item.name}: ingreso contabilizado ${money(item.income)}; gasto ${money(item.expense)}; diferencia ${money(item.net)}; cobros sin consolidar ${money(item.unposted)}.`) : ["No hay recaudaciones registradas."]),
    "Los cobros sin consolidar no están incluidos en el ingreso general.",
    "", "PASEO DEL CURSO", ...(report.courseTripExpenses.length ? report.courseTripExpenses.map(item => `${reportDate(item.date)} · ${item.description}: ${money(item.amount)}`) : ["No se identificaron gastos por las descripciones buscadas."]),
    `Total identificado: ${money(report.courseTripTotal)}. Pueden existir gastos registrados con otras descripciones.`,
    "", "INGRESOS Y GASTOS POR MES", ...report.months.map(item => `${reportMonths[item.month - 1]}: recibido ${money(item.income)}; gastado ${money(item.expense)}.`),
    "", "DETALLE DE MOVIMIENTOS", ...(report.movements.length ? report.movements.map(item => `${reportDate(item.date)} · ${item.description || "Sin descripción"} · ${item.income ? `Recibido ${money(item.income)}` : `Gastado ${money(item.expense)}`}${movementMetadata(item) ? ` · ${movementMetadata(item)}` : ""}${item.income > 0 && possiblePreviousBalance(item.description, report.year) ? " · Posible saldo anterior: verificar comprobante; ya incluido en ingresos." : ""}`) : ["No hay movimientos registrados."]),
    "", "CEPA", ...contributionLines(report.cepaDetail),
    "", "CUOTA SOLIDARIA", ...contributionLines(report.solidarity),
    "", "Los registros reflejan su estado actual. Una anulación posterior puede cambiar un informe histórico."
  ];
  return rows.join("\n");
}

export async function exportAnnualText(report: AnnualFinancialReport) {
  const url = URL.createObjectURL(new Blob([buildAnnualPlainText(report)], { type: "text/plain;charset=utf-8" }));
  try {
    const link = document.createElement("a");
    link.href = url; link.download = `resumen-curso-${report.year}-${report.cutoff}.txt`; link.click();
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

const lines = (r: AnnualFinancialReport) => [
  `Período: 01/01/${r.year} al ${r.cutoff.split("-").reverse().join("/")}`,
  `Dinero con el que comenzamos: no disponible`,
  `Dinero recibido: ${money(r.income)}`,
  `Dinero gastado: ${money(r.expense)}`,
  `Diferencia del período: ${money(r.net)}`,
  `Dinero que quedó: no disponible`,
];
const note = "No hay saldo inicial verificado. La diferencia del período no es un saldo disponible. Los registros reflejan su estado actual.";

async function reportIllustration(path: string): Promise<string | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch { return null; }
}

export async function buildAnnualPdf(report: AnnualFinancialReport) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  const [hero, ...backgrounds] = await Promise.all(["images/home/home_01.png", "icono-tesoreria.png", "icono_gestion_curso.png", "images/home/home_movil_01.png"].map(reportIllustration));
  pdf.setFillColor(23, 51, 61); pdf.rect(0, 0, 210, 145, "F");
  if (hero) pdf.addImage(hero, "PNG", 0, 0, 210, 140);
  pdf.saveGraphicsState(); pdf.setGState(pdf.GState({ opacity: 0.86 }));
  pdf.setFillColor(23, 51, 61); pdf.rect(0, 0, 125, 145, "F"); pdf.restoreGraphicsState();
  pdf.setTextColor(255, 255, 255); pdf.setFont("helvetica", "bold"); pdf.setFontSize(11);
  pdf.text("NUESTRA COMUNIDAD", 16, 24);
  pdf.setFontSize(28); pdf.text(["Nuestro año", "en números"], 16, 48, { lineHeightFactor: 1.2 });
  pdf.setFontSize(38); pdf.text(String(report.year), 16, 88);
  pdf.setFontSize(12); pdf.setFont("helvetica", "normal");
  pdf.text(report.course ? `Curso ${report.course}` : "Curso no disponible", 16, 106);
  pdf.text(`Del 01/01/${report.year} al ${report.cutoff.split("-").reverse().join("/")}`, 16, 117);
  pdf.setTextColor(23, 51, 61); pdf.setFont("helvetica", "bold"); pdf.setFontSize(20);
  pdf.text("Lo que hicimos juntos", 20, 178);
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(12);
  pdf.text(pdf.splitTextToSize("Una mirada sencilla al dinero recibido y gastado durante el año escolar.", 170), 20, 190);
  let pageIndex = 0;
  const addReportPage = () => {
    pdf.addPage();
    const backgroundIndex = pageIndex++ % backgrounds.length;
    const illustration = backgrounds[backgroundIndex];
    if (illustration) {
      pdf.saveGraphicsState();
      pdf.setGState(pdf.GState({ opacity: 0.07 }));
      const ratio = backgroundIndex === 2 ? 1199 / 1311 : 1;
      pdf.addImage(illustration, "PNG", 105 - 85 * ratio, 70, 170 * ratio, 170, undefined, "FAST");
      pdf.restoreGraphicsState();
    }
  };
  addReportPage(); pdf.setTextColor(23, 51, 61);
  pdf.setFontSize(10); pdf.setFont("helvetica", "bold"); pdf.text("01  /  NUESTRO AÑO EN CIFRAS", 20, 25);
  pdf.setFontSize(24); pdf.text("El dinero, en perspectiva.", 20, 40);
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(11); pdf.text(lines(report)[0], 20, 50);
  pdf.setDrawColor(204, 216, 213); pdf.line(20, 58, 190, 58);
  pdf.setFontSize(12); pdf.text("Un vistazo a los movimientos registrados durante el período.", 20, 70);
  const metrics = [["DINERO RECIBIDO", money(report.income)], ["DINERO GASTADO", money(report.expense)], ["DIFERENCIA", money(report.net)]];
  metrics.forEach((metric, index) => {
    const x = 20 + index * 57;
    pdf.setFontSize(9); pdf.setFont("helvetica", "bold"); pdf.text(metric[0], x, 103);
    pdf.setFontSize(15); pdf.text(metric[1], x, 114);
    pdf.setDrawColor(204, 216, 213); if (index < 2) pdf.line(x + 51, 95, x + 51, 120);
  });
  pdf.setFillColor(238, 246, 235); pdf.rect(20, 132, 170, 32, "F");
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.text("Saldo inicial y saldo final: no disponibles", 25, 143);
  pdf.setFont("helvetica", "normal"); pdf.text(pdf.splitTextToSize(note, 160), 25, 151);
  pdf.setFontSize(10); pdf.text("Este avance no incluye conciliación ni anexos completos.", 20, 177);
  let y = 190;
  const ensureSpace = (height: number) => {
    if (y + height > 270) { addReportPage(); y = 25; }
  };
  ensureSpace(55);
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(19); pdf.text("¿Cómo se movió el dinero?", 20, y); y += 10;
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(11); pdf.text("Ingresos y gastos registrados por mes, en pesos.", 20, y); y += 12;
  for (const month of report.months) {
    ensureSpace(17);
    pdf.setFont("helvetica", "bold"); pdf.text(reportMonths[month.month - 1], 20, y);
    pdf.setFont("helvetica", "normal"); pdf.text(`Recibido ${money(month.income)}   ·   Gastado ${money(month.expense)}`, 190, y, { align: "right" });
    y += 10;
  }
  if (report.activities.length) {
    ensureSpace(35);
    pdf.setFontSize(15); pdf.text("Recaudaciones", 20, y); y += 10; pdf.setFontSize(12);
    for (const activity of report.activities) {
      const detail = pdf.splitTextToSize(`${activity.name}: recibido ${money(activity.income)}, gastado ${money(activity.expense)}, diferencia ${money(activity.net)}. Cobros sin consolidar: ${money(activity.unposted)}.`, 170);
      if (y + detail.length * 7 > 275) { addReportPage(); y = 20; }
      pdf.text(detail, 20, y); y += detail.length * 7 + 4;
    }
    if (y > 265) { addReportPage(); y = 20; }
    const activityNote = pdf.splitTextToSize("Los cobros sin consolidar no están incluidos en los ingresos de Tesorería.", 170);
    pdf.text(activityNote, 20, y); y += activityNote.length * 7 + 8;
  } else {
    ensureSpace(30);
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(15); pdf.text("Recaudaciones", 20, y); y += 9;
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(11); pdf.text("No hay recaudaciones registradas.", 20, y); y += 12;
  }
  const detailsPage = (title: string, paragraphs: string[]) => {
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(12);
    const firstLines = paragraphs.length ? pdf.splitTextToSize(paragraphs[0], 170).length : 0;
    ensureSpace(15 + firstLines * 7 + 4);
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(19); pdf.text(title, 20, y); y += 11;
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(12);
    for (const paragraph of paragraphs) {
      const wrapped = pdf.splitTextToSize(paragraph, 170);
      ensureSpace(wrapped.length * 7 + 4);
      pdf.text(wrapped, 20, y); y += wrapped.length * 7 + 3;
    }
    y += 5;
  };
  detailsPage("Nuestra comunidad", communityLines(report));
  detailsPage("La cuota del curso", report.fees.configured ? [
    `Total de cuotas registradas: ${money(report.fees.expected)}`,
    `Dinero recibido: ${money(report.fees.received)} (${report.fees.paymentCount} pagos)`,
    `Diferencia por cobrar: ${money(report.fees.pending)}`,
    "Las cuotas pendientes no son dinero disponible. El pendiente incluye pagos anteriores al año; los ingresos generales incluyen pagos de otros planes recibidos en el período."
  ] : ["No hay configuración de cuotas para este año. Los ingresos generales pueden incluir pagos de planes de otros años."]);
  detailsPage("Ingresos por actividades", [
    "Ingresos transferidos a Tesorería y vinculados a cada evento. Un monto cero indica que no hay ingreso vinculado hasta el corte.",
    ...(report.eventIncomes.length ? report.eventIncomes.map(event => `${reportDate(event.date)} · ${event.name}: ${money(event.income)}`) : ["No hay eventos registrados hasta el corte."])
  ]);
  detailsPage("Gastos del paseo del curso", [
    "Gastos identificados por Paseo de fin de año, Paseo curso o Paseo del curso. Pueden existir otros con nombres diferentes.",
    ...(report.courseTripExpenses.length ? report.courseTripExpenses.map(item => `${item.date.split("-").reverse().join("/")} · ${item.description}: ${money(item.amount)}`) : ["No se encontraron gastos con esas descripciones."]),
    `Total identificado: ${money(report.courseTripTotal)}`
  ]);
  const possibleBalances = report.movements.filter(item => item.income > 0 && possiblePreviousBalance(item.description, report.year));
  if (possibleBalances.length) detailsPage("Posible saldo del año anterior", ["Estos ingresos ya están incluidos en el total recibido. Verifica sus comprobantes antes de considerarlos saldo inicial.", ...possibleBalances.map(item => `${reportDate(item.date)} · ${item.description}: ${money(item.income)}`)]);
  detailsPage("Detalle de movimientos", report.movements.length ? report.movements.map(item => `${reportDate(item.date)} · ${item.description || "Sin descripción"} · ${item.income ? `Recibido ${money(item.income)}` : `Gastado ${money(item.expense)}`}${movementMetadata(item) ? ` · ${movementMetadata(item)}` : ""}`) : ["No hay movimientos registrados."]);
  detailsPage("Aporte CEPA", contributionLines(report.cepaDetail));
  detailsPage("Cuota solidaria", contributionLines(report.solidarity));
  return pdf;
}

export async function exportAnnualPdf(report: AnnualFinancialReport) {
  const pdf = await buildAnnualPdf(report);
  pdf.save(`informe-financiero-${report.year}-${report.cutoff}.pdf`);
}

export async function buildAnnualPptx(report: AnnualFinancialReport) {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS(); pptx.layout = "LAYOUT_WIDE";
  const [hero, ...backgrounds] = await Promise.all(["images/home/home_01.png", "icono-tesoreria.png", "icono_gestion_curso.png", "images/home/home_movil_01.png"].map(reportIllustration));
  let slideIndex = 0;
  const addReportSlide = () => {
    const slide = pptx.addSlide();
    const backgroundIndex = slideIndex++ % backgrounds.length;
    const illustration = backgrounds[backgroundIndex];
    const width = backgroundIndex === 2 ? 6 * 1199 / 1311 : 6;
    if (illustration) slide.addImage({ data: illustration, x: (13.333 - width) / 2, y: 0.6, w: width, h: 6, transparency: 93 });
    return slide;
  };
  const cover = pptx.addSlide();
  cover.background = { color: "17333D" };
  if (hero) cover.addImage({ data: hero, x: 0, y: -0.7, w: 13.333, h: 8.89 });
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 8, h: 7.5, fill: { color: "17333D", transparency: 14 }, line: { color: "17333D", transparency: 100 } });
  cover.addText("NUESTRA COMUNIDAD", { x: 0.8, y: 0.65, w: 7, h: 0.4, fontSize: 15, bold: true, color: "FFFFFF", charSpacing: 2 });
  cover.addText("Nuestro año en números", { x: 0.8, y: 1.65, w: 6.5, h: 1.6, fontSize: 42, bold: true, color: "FFFFFF" });
  cover.addText(String(report.year), { x: 0.8, y: 3.65, w: 4, h: 1, fontSize: 52, bold: true, color: "FFFFFF" });
  cover.addText(`${report.course ? `Curso ${report.course}` : "Curso no disponible"}\nDel 01/01/${report.year} al ${report.cutoff.split("-").reverse().join("/")}`, { x: 0.8, y: 5.1, w: 7, h: 1, fontSize: 20, color: "FFFFFF" });
  const summary = addReportSlide();
  summary.addText("Nuestro año en cifras", { x: 0.7, y: 0.4, w: 12, h: 0.7, fontSize: 32, bold: true });
  summary.addText(`Período: 01/01/${report.year} al ${report.cutoff.split("-").reverse().join("/")}`, { x: 0.8, y: 1.2, w: 11.5, h: 0.5, fontSize: 20, color: "536B70" });
  [{ label: "DINERO RECIBIDO", value: money(report.income) }, { label: "DINERO GASTADO", value: money(report.expense) }, { label: "DIFERENCIA", value: money(report.net) }].forEach((metric, index) => {
    const x = 0.8 + index * 4.1;
    summary.addText(metric.label, { x, y: 2.2, w: 3.8, h: 0.5, fontSize: 16, bold: true, color: "536B70" });
    summary.addText(metric.value, { x, y: 2.9, w: 3.8, h: 0.7, fontSize: 30, bold: true, color: "17333D" });
  });
  summary.addText("Dinero con el que comenzamos: no disponible\nDinero que quedó: no disponible", { x: 0.8, y: 4.3, w: 11.5, h: 1, fontSize: 20, color: "17333D" });
  summary.addNotes(note);
  summary.addText(note, { x: 0.8, y: 6, w: 11.5, h: 0.9, fontSize: 16 });
  const listSlides = (title: string, paragraphs: string[]) => {
    const rows = paragraphs.length ? paragraphs : ["Sin datos registrados."];
    for (let index = 0; index < rows.length; index += 5) {
      const slide = addReportSlide();
      slide.addText(title, { x: 0.7, y: 0.4, w: 12, h: 0.7, fontSize: 32, bold: true });
      slide.addText(rows.slice(index, index + 5).join("\n\n"), { x: 0.8, y: 1.5, w: 11.7, h: 5, fontSize: 20, color: "17333D" });
    }
  };
  listSlides("Nuestra comunidad", communityLines(report));
  listSlides("Movimientos por mes", report.months.map(month => `${reportMonths[month.month - 1]}: recibido ${money(month.income)} ? gastado ${money(month.expense)}`));
  report.activities.forEach(activity => {
    const slide = addReportSlide();
    slide.addText("Recaudación", { x: 0.7, y: 0.4, w: 12, h: 0.6, fontSize: 32, bold: true });
    slide.addText(activity.name, { x: 0.8, y: 1.2, w: 11.6, h: 0.8, fontSize: 26, bold: true, breakLine: false });
    slide.addText(`Ingreso contabilizado: ${money(activity.income)}\nGasto: ${money(activity.expense)}\nDiferencia: ${money(activity.net)}\nCobros sin consolidar: ${money(activity.unposted)}`,
      { x: 0.8, y: 2.2, w: 11.6, h: 3.3, fontSize: 24 });
    slide.addNotes("Los cobros sin consolidar no están incluidos en los ingresos de Tesorería.");
    slide.addText("Cobros sin consolidar: fuera del total de ingresos de Tesorería.", { x: 0.8, y: 6, w: 11.5, h: 0.6, fontSize: 18 });
  });
  if (!report.activities.length) listSlides("Recaudaciones", ["No hay recaudaciones registradas."]);
  const detailSlides = (title: string, paragraphs: string[]) => {
    for (let index = 0; index < paragraphs.length; index += 4) {
      const slide = addReportSlide();
      slide.addText(title, { x: 0.7, y: 0.4, w: 12, h: 0.7, fontSize: 32, bold: true });
      slide.addText(paragraphs.slice(index, index + 4).join("\n\n"), { x: 0.8, y: 1.5, w: 11.7, h: 5, fontSize: 21, color: "17333D" });
    }
  };
  detailSlides("La cuota del curso", report.fees.configured ? [
    `Total de cuotas registradas: ${money(report.fees.expected)}`,
    `Recibido: ${money(report.fees.received)} · ${report.fees.paymentCount} pagos`,
    `Diferencia por cobrar: ${money(report.fees.pending)}`,
    "Las cuotas pendientes no son dinero disponible. El pendiente considera pagos anteriores al año."
  ] : ["No hay configuración de cuotas para este año; los ingresos pueden incluir pagos de otros planes."]);
  detailSlides("Ingresos por actividades", [
    ...(report.eventIncomes.length ? report.eventIncomes.map(event => `${reportDate(event.date)} · ${event.name}: ${money(event.income)}`) : ["No hay eventos registrados hasta el corte."]),
    "Se muestran transferencias vinculadas al ingreso de Tesorería."
  ]);
  detailSlides("Gastos del paseo del curso", [
    `Total identificado: ${money(report.courseTripTotal)}`,
    ...(report.courseTripExpenses.length ? report.courseTripExpenses.map(item => `${reportDate(item.date)} · ${item.description}: ${money(item.amount)}`) : ["No se encontraron gastos con esas descripciones."]),
    "Se buscan Paseo de fin de año, Paseo curso o Paseo del curso; pueden existir otros gastos."
  ]);
  const possibleBalances = report.movements.filter(item => item.income > 0 && possiblePreviousBalance(item.description, report.year));
  if (possibleBalances.length) detailSlides("Posible saldo del año anterior", ["Ya incluido en el total recibido; verificar comprobantes.", ...possibleBalances.map(item => `${reportDate(item.date)} · ${item.description}: ${money(item.income)}`)]);
  detailSlides("Detalle de movimientos", report.movements.length ? report.movements.map(item => `${reportDate(item.date)} · ${item.description || "Sin descripción"} · ${item.income ? `Recibido ${money(item.income)}` : `Gastado ${money(item.expense)}`}${movementMetadata(item) ? ` · ${movementMetadata(item)}` : ""}`) : ["No hay movimientos registrados."]);
  detailSlides("Aporte CEPA", contributionLines(report.cepaDetail));
  detailSlides("Cuota solidaria", contributionLines(report.solidarity));
  return pptx;
}

export async function exportAnnualPptx(report: AnnualFinancialReport) {
  const pptx = await buildAnnualPptx(report);
  await pptx.writeFile({ fileName: `informe-financiero-${report.year}-${report.cutoff}.pptx` });
}
