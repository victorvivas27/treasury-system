import { useEffect, useState } from "react";
import type { AnnualFinancialReport } from "@/core/A-domain/entities/treasury/AnnualFinancialReport";
import { TreasuryUseCases } from "@/core/B-application/use-cases/treasury/TreasuryUseCases";
import { TreasuryRepositoryImpl } from "@/core/C-infra/repositories/treasury/TreasuryRepositoryImpl";
import "./AnnualFinancialReportView.css";
import { exportAnnualPdf, exportAnnualPptx } from "./annualFinancialReportExport";
import { categoryLabel, explainCategories, formatReportMoney as money, reportMonths as months } from "./annualFinancialReportLabels";
import { FiArrowDownLeft, FiArrowUpRight, FiBarChart2, FiFileText, FiTrendingUp } from "react-icons/fi";

const repository = new TreasuryRepositoryImpl();
const service = new TreasuryUseCases(repository);

function CategoryBreakdown({ title, items, total, kind }: { title: string; items: AnnualFinancialReport["incomeCategories"]; total: number; kind: "ingreso" | "gasto" }) {
  return <section className={`annual-report__breakdown annual-report__watermark annual-report__watermark--${kind}`}><h3>{title}</h3>
    {items.length === 0 ? <p>No hay movimientos registrados para este período.</p> : <>
      <p>{explainCategories(items, kind)} Los importes corresponden a los movimientos registrados hasta la fecha de corte.</p>
      <ul>{items.map(item => <li key={item.name}>
        <div className="annual-report__category"><span>{categoryLabel(item.name)}</span><strong>{money(item.amount)}</strong></div>
        {total > 0 && <div className="annual-report__track" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, item.amount / total * 100))}%` }} /></div>}
        <small>{item.count} {item.count === 1 ? "movimiento" : "movimientos"}{total > 0 ? ` · ${(item.amount / total * 100).toFixed(1).replace(".", ",")}% del total` : ""}</small>
      </li>)}</ul>
    </>}
  </section>;
}

export function AnnualFinancialReportView() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [cutoff, setCutoff] = useState("");
  const [report, setReport] = useState<AnnualFinancialReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [coursePeriods, setCoursePeriods] = useState<{ course: string; schoolYear: number }[]>([]);
  const [courseLoading, setCourseLoading] = useState(true);
  const [courseError, setCourseError] = useState(false);
  useEffect(() => {
    let active = true;
    repository.getManagedCourseSettings().then(settings => {
      if (!active) return;
      setCoursePeriods([{ course: settings.course, schoolYear: settings.schoolYear }, ...(settings.history ?? [])]);
      setYear(settings.schoolYear);
    }).catch(() => { if (active) setCourseError(true); })
      .finally(() => { if (active) setCourseLoading(false); });
    return () => { active = false; };
  }, []);
  const selectedCourse = coursePeriods.find(period => period.schoolYear === year)?.course;
  async function generate() {
    setLoading(true); setError(""); setReport(null);
    try { setReport({ ...await service.annualFinancialReport(year, cutoff), course: selectedCourse }); }
    catch { setError("No fue posible generar el informe. Revisa el año y la fecha de corte e inténtalo nuevamente."); }
    finally { setLoading(false); }
  }
  async function exportFile(action: (snapshot: AnnualFinancialReport) => Promise<void>) {
    if (!report) return;
    setExporting(true); setError("");
    try { await action(report); }
    catch { setError("No fue posible exportar el archivo. Inténtalo nuevamente."); }
    finally { setExporting(false); }
  }
  return <section className="treasury-panel annual-report">
    <header className="annual-report__header"><div><p className="annual-report__eyebrow"><FiBarChart2 aria-hidden="true" /> Rendición de cuentas</p>
      <h2>Nuestro año en números <span>{year}</span></h2>
      <p>{courseLoading ? "Cargando curso…" : selectedCourse ? `Curso ${selectedCourse}` : "Curso no disponible"}</p>
      <p>Del 1 de enero al {cutoff ? cutoff.split("-").reverse().join("/") : report?.cutoff.split("-").reverse().join("/") ?? "corte del informe"}</p></div><img className="annual-report__banner-image" src={`${import.meta.env.BASE_URL}images/home/home_01.png`} alt="" aria-hidden="true" /><FiFileText className="annual-report__header-icon" aria-hidden="true" /></header>
    <div className="annual-report__filters">
      <label>Año <input type="number" min="2000" max={new Date().getFullYear()} disabled={loading || courseLoading} value={year} onChange={e => { setYear(Number(e.target.value)); setCutoff(""); setReport(null); }} /></label>
      <label>Fecha de corte (opcional) <input type="date" disabled={loading} min={`${year}-01-01`} max={`${year}-12-31`} value={cutoff} onChange={e => { setCutoff(e.target.value); setReport(null); }} /></label>
      <button type="button" disabled={loading || courseLoading} onClick={() => void generate()}>{loading ? "Generando…" : "Generar informe"}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {courseError && <p role="status">No fue posible obtener el curso configurado. Puedes seleccionar el año manualmente.</p>}
    {report && <div className="annual-report__content" aria-live="polite">
      <div className="annual-report__overview"><div><p className="annual-report__eyebrow">01 / Nuestro año en cifras</p><h3>El dinero, en perspectiva.</h3>
      <p>Del 1 de enero al {report.cutoff.split("-").reverse().join("/")} · Emitido el {report.generatedOn.split("-").reverse().join("/")}</p></div><span className="annual-report__year">{report.year}</span></div>
      <p className="annual-report__story">Durante este período recibimos <strong>{money(report.income)}</strong> y gastamos <strong>{money(report.expense)}</strong>. La diferencia entre lo recibido y lo gastado fue <strong>{money(report.net)}</strong>.</p>
      <div className="annual-report__figures"><div><span><FiArrowDownLeft aria-hidden="true" /> Dinero recibido</span><strong>{money(report.income)}</strong><small>Ingresos registrados</small></div><div><span><FiArrowUpRight aria-hidden="true" /> Dinero gastado</span><strong>{money(report.expense)}</strong><small>Egresos registrados</small></div><div><span><FiTrendingUp aria-hidden="true" /> Diferencia del período</span><strong>{money(report.net)}</strong><small>Ingresos menos egresos</small></div></div>
      <p className="annual-report__notice"><strong>Dinero con el que comenzamos y dinero que quedó: no disponibles.</strong> No existe un saldo de apertura verificado en este informe; la diferencia del período no es un saldo disponible.</p>
      <section className="annual-report__breakdown annual-report__watermark annual-report__watermark--ingreso"><h3>¿Cómo terminó la cuota del curso?</h3>
        {report.fees.configured ? <><p>De las cuotas registradas para el año, se recibieron {money(report.fees.received)} durante este período. Las cuotas pendientes no son dinero disponible.</p>
          <div className="annual-report__figures"><div><span>Total de cuotas registradas</span><strong>{money(report.fees.expected)}</strong></div><div><span>Recibido</span><strong>{money(report.fees.received)}</strong><small>{report.fees.paymentCount} pagos</small></div><div><span>Diferencia por cobrar</span><strong>{money(report.fees.pending)}</strong></div></div>
          <small>El pendiente considera pagos del plan anteriores al corte, incluso si se hicieron antes de este año. Los ingresos generales también incluyen pagos de planes de otros años recibidos durante el período.</small></> : <p>No hay configuración de cuotas para este año. Los ingresos generales pueden incluir pagos de planes de otros años recibidos durante el período.</p>}
      </section>
      <section className="annual-report__breakdown annual-report__watermark annual-report__watermark--activities"><h3>¿Cuánto ingresó por las actividades?</h3><p>Se muestran los eventos registrados y el ingreso que llegó a Tesorería mediante su transferencia vinculada. Si aún no hay transferencia, figura $ 0.</p>
        {report.eventIncomes.length ? <div className="treasury-table-wrap"><table><thead><tr><th>Actividad</th><th>Fecha</th><th>Ingreso al curso</th></tr></thead><tbody>{report.eventIncomes.map((event, index) => <tr key={`${event.name}-${index}`}><td>{event.name}</td><td>{event.date.split("-").reverse().join("/")}</td><td>{money(event.income)}</td></tr>)}</tbody></table></div> : <p>No hay eventos registrados hasta la fecha de corte.</p>}
      </section>
      <section className="annual-report__breakdown annual-report__watermark annual-report__watermark--gasto"><h3>¿Cuánto se gastó en el paseo del curso?</h3>
        <p>Gastos cuya descripción contiene «Paseo curso» o «Paseo del curso». Pueden existir gastos del paseo con otra descripción que no aparezcan aquí.</p>
        {report.courseTripExpenses.length ? <div className="treasury-table-wrap"><table><thead><tr><th>Fecha</th><th>Descripción</th><th>Gasto</th></tr></thead><tbody>{report.courseTripExpenses.map((item, index) => <tr key={`${item.date}-${index}`}><td>{item.date.split("-").reverse().join("/")}</td><td>{item.description}</td><td>{money(item.amount)}</td></tr>)}</tbody><tfoot><tr><th colSpan={2}>Total identificado</th><th>{money(report.courseTripTotal)}</th></tr></tfoot></table></div> : <p>No se encontraron gastos con esas descripciones.</p>}
      </section>
      <CategoryBreakdown title="¿De dónde vino el dinero?" items={report.incomeCategories} total={report.income} kind="ingreso" />
      <CategoryBreakdown title="¿En qué se gastó el dinero?" items={report.expenseCategories} total={report.expense} kind="gasto" />
      <section className="annual-report__watermark annual-report__watermark--activities"><h3>¿Qué recaudaciones se registraron?</h3>
      <p>Se muestran solo movimientos vinculados a una recaudación. Otros movimientos están incluidos en los totales generales.</p>
      {report.activities.length === 0 ? <p>No hay recaudaciones registradas para este año.</p> : <div className="treasury-table-wrap"><table><thead><tr><th>Recaudación</th><th>Ingreso contabilizado</th><th>Gasto</th><th>Diferencia</th><th>Cobros sin consolidar</th></tr></thead><tbody>{report.activities.map((activity, index) => <tr key={`${activity.name}-${index}`}><td>{activity.name}</td><td>{money(activity.income)}</td><td>{money(activity.expense)}</td><td>{money(activity.net)}</td><td>{money(activity.unposted)}</td></tr>)}</tbody></table><p>Los cobros sin consolidar no están incluidos en los ingresos de Tesorería mostrados arriba.</p></div>}
      </section><section className="annual-report__watermark annual-report__watermark--monthly"><h3>¿Cómo se movió el dinero durante el año?</h3>
      <p>La tabla muestra los movimientos registrados hasta la fecha de corte. Los meses sin movimientos aparecen con cero.</p>
      {report.months.some(m => m.income > 0 || m.expense > 0) && <div className="annual-report__monthly" aria-label="Comparación mensual de ingresos y gastos">
        <div className="annual-report__legend"><span>● Recibido</span><span>● Gastado</span></div>
        {report.months.map(m => { const maximum = Math.max(...report.months.flatMap(item => [item.income, item.expense])); return <div className="annual-report__month" key={m.month}>
          <strong>{months[m.month - 1]}</strong><div className="annual-report__month-bars" aria-hidden="true"><span style={{ width: `${m.income / maximum * 100}%` }} /><span style={{ width: `${m.expense / maximum * 100}%` }} /></div>
          <small>Recibido {money(m.income)} · Gastado {money(m.expense)}</small></div>; })}
      </div>}
      <div className="treasury-table-wrap"><table><thead><tr><th>Mes</th><th>Dinero recibido</th><th>Dinero gastado</th></tr></thead><tbody>{report.months.map(m => <tr key={m.month}><td>{months[m.month - 1]}</td><td>{money(m.income)}</td><td>{money(m.expense)}</td></tr>)}</tbody></table></div>
      </section>
      <p>{report.movementCount} movimientos registrados. Las recaudaciones se consideran mediante sus movimientos de tesorería, sin volver a sumar sus registros asociados.</p>
      <p>Se muestran los registros que están activos al generar el informe; una anulación posterior al corte puede cambiar el resultado histórico. La consulta se limita a movimientos asociados al ejercicio seleccionado.</p>
      <p>Este avance no incluye aún el detalle completo de actividades, conciliación ni anexos. Los archivos exportados contienen el resumen de cifras.</p>
      <section className="annual-report__breakdown annual-report__watermark annual-report__watermark--activities"><h3>¿Cómo terminó el aporte CEPA?</h3>
        <p>CEPA corresponde a un tercero. Los estados de aporte que se muestran aquí no se suman automáticamente al dinero del curso. El sistema no necesariamente registra su monto ni una transferencia a CEPA.</p>
        <p>Entre las {report.cepa.currentFamilies} familias actualmente registradas: <strong>{report.cepa.paid} con aporte marcado como pagado</strong> y {report.cepa.notRecordedAsPaid} sin pago registrado hasta el corte.</p>
        <small>La lista de familias y los estados reflejan los registros actuales; no prueban el saldo ni la entrega de fondos a CEPA.</small>
      </section>
      <div className="annual-report__filters">
        <button type="button" disabled={exporting} onClick={() => void exportFile(exportAnnualPdf)}>Exportar resumen PDF</button>
        <button type="button" disabled={exporting} onClick={() => void exportFile(exportAnnualPptx)}>Exportar resumen PowerPoint</button>
        <button type="button" disabled={exporting} onClick={() => window.print()}>Imprimir página</button>
      </div>
    </div>}
  </section>;
}
