import { usePageEntry } from '@/shared/ui/loading/PageTransition';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { FiActivity, FiCamera, FiCheckCircle, FiClock, FiDollarSign, FiLogIn, FiLogOut, FiPieChart, FiTrash2, FiUsers } from "react-icons/fi";
import { IoBulbOutline } from "react-icons/io5";
import { MdBoy, MdGirl, MdSchool, MdTransgender } from "react-icons/md";
import { FcExpand } from "react-icons/fc";
import {
  Cell, Pie, PieChart, ResponsiveContainer,
} from "recharts";

import { TreasuryRepositoryImpl } from "@/core/C-infra/repositories/treasury/TreasuryRepositoryImpl";
import { isAdminRole } from "@/core/A-domain/entities/user/User";
import { FeedbackState } from "@/shared/ui/feedback/FeedbackState";
import { Button } from "@/shared/ui/button/Button";
import { ModalAlert } from "@/shared/ui/modalalert/ModalAler";
import { ModalConfirm } from "@/shared/ui/modalconfirm/ModalConfirm";
import { Pagination } from "@/shared/ui/pagination/Pagination";
import { useOptionalAuth } from "@/presentation/context/AuthContext";

import { birthdayResource, boardMessageResource, dashboardYear, getDashboardResources, useDashboardResource } from "./dashboardCache";
import "./DashboardPage.css";
import { loginPerformance } from "@/shared/performance/loginPerformance";
import { OPEN_IMPROVEMENT_CENTER_EVENT } from "@/presentation/context/improvement/ImprovementCenterEvents";
import { CashflowTimeline } from "./CashflowTimeline";
import { EventProfitCards } from "./EventProfitCards";
import { NextBirthday } from "./NextBirthday";
import { BoardMessage } from "./BoardMessage";
import { buildDashboardCaptureFileName, captureElementAsPng } from "./captureElement";

const repository = new TreasuryRepositoryImpl();
const years = Array.from({ length: 10 }, (_, index) => 2026 + index);
const money = new Intl.NumberFormat("es-CL", {
  style: "currency", currency: "CLP", maximumFractionDigits: 0,
});
const ACTIVITY_PAGE_SIZE = 5;
const AUDIT_PAGE_SIZE = 5;
export const DashboardPage = () => {
  const dashboardRef = useRef<HTMLElement | null>(null);
  const auth = useOptionalAuth();
  const user = auth?.user;
  const isAdmin = isAdminRole(user?.rol);
  const [year, setYear] = useState(dashboardYear.get);
  const [yearOpen, setYearOpen] = useState(false);
  const resources = getDashboardResources(year);
  const summary = useDashboardResource(resources.summary);
  const profits = useDashboardResource(resources.profits);
  const birthdays = useDashboardResource(birthdayResource);
  const boardMessage = useDashboardResource(boardMessageResource);
  const data = summary.data?.overview;
  const contributions = summary.data?.contributions;
  const loading = summary.loading;
  const error = summary.error ? "No fue posible actualizar el dashboard." : "";
  const preparing = !summary.error && (!data || (!profits.data && !profits.error)
    || (!birthdays.data && !birthdays.error) || (!boardMessage.data && !boardMessage.error));
  usePageEntry(preparing);
  const [selectedAudits, setSelectedAudits] = useState<Set<number>>(new Set());
  const [cleanup, setCleanup] = useState<"selected" | "all" | null>(null);
  const [cleanupMessage, setCleanupMessage] = useState("");
  const [cleanupError, setCleanupError] = useState("");
  const [captureError, setCaptureError] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [activityPage, setActivityPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);
  const [view, setView] = useState("general");
  const incomes = useDashboardResource(resources.incomes, view === "incomes");
  const incomeDetails = useMemo(() => [
    ...(incomes.data ?? []).filter(item => item.status === "ACTIVE").map(item => ({
      key: `income-${item.id}`, date: item.incomeDate, description: item.description, amount: item.amount,
    })),
    ...(data?.recentMovements ?? []).filter(item => item.type === "CUOTA" && item.status === "ACTIVE")
      .map(item => ({ key: `fee-${item.id}`, date: item.date, description: item.description, amount: item.amount })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key)), [incomes.data, data]);
  const incomeColumns = Math.min(3, Math.max(1, Math.ceil(incomeDetails.length / 5)));
  const load = useCallback(() => resources.summary.load(true), [resources]);
  useEffect(() => {
    if (!data) return;
    loginPerformance.mark("dashboard-api");
    setSelectedAudits(new Set());
    setActivityPage(1);
    setAuditPage(1);
  }, [data]);
  useEffect(() => {
    if (!loading && data) requestAnimationFrame(() => loginPerformance.finish());
  }, [loading, data]);

  const genderCounts = data?.courseComposition ?? { masculino: 0, femenino: 0, otros: 0 };
  const expenseDetails = useMemo(() => {
    if (!data) return [];
    const dates = new Map(data.recentMovements.filter(item => item.type === "EGRESO")
      .map(item => [item.id, item.date]));
    return data.expensesByDescription.map(item => ({ ...item, date: dates.get(item.id) }))
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.id - a.id);
  }, [data]);
  const expenseColumns = Math.min(3, Math.max(1, Math.ceil(expenseDetails.length / 5)));
  const annualQuotaSummary = useMemo(() => {
    const quotas = data?.quotas;
    if (!quotas) return null;
    const totalAmount = quotas.collectedAmount + quotas.pendingAmount;
    return {
      totalAmount,
      percentage: totalAmount === 0 ? 0
        : Math.round((quotas.collectedAmount * 100) / totalAmount),
      totalObligations: quotas.paidObligations + quotas.pendingObligations,
      modalities: [
        { name: "Cuota única", value: quotas.annualFamilies, color: "var(--color-accent)" },
        { name: "Dos cuotas", value: quotas.twoInstallmentFamilies, color: "var(--palette-violet)" },
      ],
    };
  }, [data]);
  const activityPages = Math.max(1,
    Math.ceil((data?.recentMovements.length ?? 0) / ACTIVITY_PAGE_SIZE));
  const visibleMovements = useMemo(() => data?.recentMovements.slice(
    (activityPage - 1) * ACTIVITY_PAGE_SIZE, activityPage * ACTIVITY_PAGE_SIZE) ?? [],
    [data, activityPage]);
  const auditPages = Math.max(1,
    Math.ceil((data?.auditTrail.length ?? 0) / AUDIT_PAGE_SIZE));
  const visibleAudits = useMemo(() => data?.auditTrail.slice(
    (auditPage - 1) * AUDIT_PAGE_SIZE, auditPage * AUDIT_PAGE_SIZE) ?? [],
    [data, auditPage]);

  const clearAudits = async () => {
    if (!cleanup) return;
    try {
      await repository.clearAudits(year, [...selectedAudits], cleanup === "all");
      setCleanupMessage(cleanup === "all"
        ? `Se limpiaron todas las trazas de ${year}.`
        : `Se limpiaron ${selectedAudits.size} trazas seleccionadas.`);
      setCleanup(null);
      await load();
    } catch {
      setCleanup(null);
      setCleanupError("No fue posible limpiar las trazas.");
    }
  };

  const toggleAudit = (id: number) => setSelectedAudits(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const captureDashboard = useCallback(async () => {
    if (capturing || !dashboardRef.current) return;
    setCapturing(true);
    setCaptureError("");
    try {
      await captureElementAsPng(dashboardRef.current, buildDashboardCaptureFileName(new Date(), view));
    } catch (captureError) {
      console.error("No fue posible generar la captura del dashboard.", captureError);
      setCaptureError("No fue posible generar la captura del dashboard.");
    } finally {
      setCapturing(false);
    }
  }, [capturing, view]);

  return <><main ref={dashboardRef} className="business-dashboard" data-view={view} aria-busy={preparing}>
    <header className="business-dashboard__header">
      <div><h1 className="dashboard-greeting">{user?.nombre
        ? <><span className="dashboard-greeting__intro">Hola,</span>{" "}<span className="dashboard-greeting__name">{user.nombre.trim().split(/\s+/)[0]}</span></>
        : "Dashboard"}</h1>
      </div>
      <div className="dashboard-header-actions">
      <span data-dashboard-capture-exclude="true">
      <Button label={capturing ? "Capturando..." : "Capturar sección"}
        className="dashboard-capture-button" icon={<FiCamera aria-hidden="true" />}
        loading={capturing} disabled={loading || !data}
        variant="secondary" size="small" ariaLabel="Capturar sección actual del dashboard"
        onClick={() => captureDashboard()} />
      </span>
      <button type="button" className="dashboard-suggestion-button"
        data-dashboard-capture-exclude="true"
        onClick={() => window.dispatchEvent(new Event(OPEN_IMPROVEMENT_CENTER_EVENT))}>
        <IoBulbOutline aria-hidden="true" /> Sugerencias
      </button>
      <div className="dashboard-year-select">
        <span>Año escolar</span>
        <button type="button" aria-label="Año escolar" aria-haspopup="listbox"
          aria-expanded={yearOpen} onClick={() => setYearOpen(current => !current)}>
          {year}<FcExpand className={yearOpen ? "is-open" : ""} aria-hidden="true" />
        </button>
        {yearOpen && <div className="dashboard-year-select__menu" role="listbox"
          aria-label="Año escolar">
          {years.map(item => <button key={item} type="button" role="option"
            aria-selected={item === year} onClick={() => {
              dashboardYear.set(item);
              setYear(item);
              setYearOpen(false);
            }}>{item}</button>)}
        </div>}
      </div></div>
    </header>

    {error && !loading && <FeedbackState message={error} actionText="Reintentar" onRefresh={() => void load()} />}

    {data && <>
      <nav className="dashboard-views" aria-label="Vistas del dashboard">
        {[
          ["general", "General"], ["collection", "Recaudación"],
          ["movements", "Movimientos"], ["incomes", "Ingresos"], ["expenses", "Egresos"],
          ["course", "Eventos y curso"],
          ...(isAdmin ? [["audit", "Auditoría"]] : []),
        ].map(([id, label]) => <button key={id} type="button"
          aria-current={view === id ? "page" : undefined}
          onClick={() => setView(id)}>{label}</button>)}
      </nav>
      <section className="dashboard-kpis" aria-label="Indicadores principales">
        <section className="dashboard-summary-group dashboard-summary-group--money" aria-labelledby="dashboard-money-title">
          <header className="dashboard-summary-group__heading">
            <h2 id="dashboard-money-title">Dinero del curso</h2>
          </header>
          <Kpi label="Saldo disponible" value={data.finances.availableBalance} formatValue={money.format} animationKey={view}
            featured negative={data.finances.availableBalance < 0}
            positive={data.finances.availableBalance >= 0}
            description="Ingresos totales menos egresos" />
          <Kpi label="Ingresos totales" value={data.finances.totalIncome} formatValue={money.format} animationKey={view}
            positive direction="in" to={`/tesoreria/ingresos?year=${year}`} />
          <Kpi label="Egresos activos" value={data.finances.totalExpenses} formatValue={money.format} animationKey={view}
            negative direction="out" to={`/tesoreria/gastos?year=${year}`} />
        </section>
        <section className="dashboard-summary-group dashboard-summary-group--fees" aria-labelledby="dashboard-fees-title">
          <header className="dashboard-summary-group__heading">
            <h2 id="dashboard-fees-title">Cuotas del curso</h2>
          </header>
          <Kpi label="Cuotas pagadas" value={data.quotas.paidObligations} icon="paid" animationKey={view} />
          <Kpi label="Cuotas pendientes" value={data.quotas.pendingObligations} icon="pending" animationKey={view} />
        </section>
        <section className="dashboard-summary-group dashboard-summary-group--course" aria-labelledby="dashboard-course-title">
          <header className="dashboard-summary-group__heading">
            <h2 id="dashboard-course-title">Nuestro curso</h2>
          </header>
        <Kpi label="Familias activas" value={data.quotas.totalFamilies}
          icon="families" description={`Registradas para ${year}`} animationKey={view} />
        <div className="dashboard-course-cards">
        <article className="dashboard-gender-card" aria-label="Composición del curso">
          <header>
            <i className="dashboard-gender-card__icon"><MdSchool aria-hidden="true" /></i>
            <div><span>Alumnos activos</span>
              <small>Alumnos activos</small></div>
          </header>
          <div className="dashboard-gender-card__total">
            <strong>{genderCounts.masculino + genderCounts.femenino + genderCounts.otros}</strong>
            <small>en total</small>
          </div>
          <div className="dashboard-gender-card__items">
            <span className="is-boy"><MdBoy aria-hidden="true" />
              <b>{genderCounts.masculino}</b><small>Niños</small></span>
            <span className="is-girl"><MdGirl aria-hidden="true" />
              <b>{genderCounts.femenino}</b><small>Niñas</small></span>
            {genderCounts.otros > 0 && <span className="is-other">
              <MdTransgender aria-hidden="true" />
              <b>{genderCounts.otros}</b><small>Otros</small>
            </span>}
          </div>
        </article>
        <NextBirthday />
        </div>
        </section>
      </section>

      <section className="dashboard-charts">
        <CashflowTimeline data={data} year={year} loading={loading} onRefresh={() => void load()} />
        {view === "general" && <section className="dashboard-collection-strip" aria-label="Resumen de recaudación">
          <div><span>Cuota anual recaudada</span><strong>{money.format(data.quotas.collectedAmount)}</strong></div>
          <div><span>Pendiente de recaudar</span><strong>{money.format(data.quotas.pendingAmount)}</strong></div>
          <div><span>Avance de recaudación</span><strong>{annualQuotaSummary?.percentage ?? 0}%</strong></div>
          <button type="button" onClick={() => setView("collection")}>Ver recaudación →</button>
        </section>}

        <div className="dashboard-chart-column dashboard-chart-column--finance">
        <article className="dashboard-panel dashboard-panel--annual">
          <header><div className="dashboard-section-heading">
            <i className="dashboard-panel-icon"><FiPieChart aria-hidden="true" /></i><div><h2>Cuota anual del curso</h2>
            <p>Dinero recaudado para el curso</p>
            </div>
            </div></header>
          <div id="dashboard-annual-quota" className="dashboard-section-content"
            ><div>
          {!annualQuotaSummary || annualQuotaSummary.totalObligations === 0
            ? <p className="dashboard-empty">No hay obligaciones registradas.</p>
            : <div className="annual-quota-overview">
              <h3 className="annual-quota-overview__title">Familias por modalidad</h3>
              <div className="annual-quota-modalities">
                <div className="annual-quota-donut">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={annualQuotaSummary.modalities} dataKey="value"
                      nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={3}>
                      {annualQuotaSummary.modalities.map(item =>
                        <Cell key={item.name} fill={item.color} />)}
                    </Pie></PieChart>
                  </ResponsiveContainer>
                  <div><strong>{data.quotas.totalFamilies}</strong><span>familias</span></div>
                </div>
                <ul aria-label="Familias por modalidad">{annualQuotaSummary.modalities.map(item => <li
                  key={item.name} aria-label={`${item.name}: ${item.value} familias`}>
                  <i style={{ background: item.color }} /><span>{item.name}</span>
                  <strong>{item.value}<small> familias</small></strong>
                </li>)}</ul>
              </div>
              <div className="annual-quota-progress">
                <div><span>Avance del monto recaudado</span>
                  <strong>{money.format(data.quotas.collectedAmount)} de {money.format(
                    annualQuotaSummary.totalAmount)}</strong></div>
                <div className="annual-quota-progress__track" role="progressbar"
                  aria-label="Avance de recaudación" aria-valuenow={annualQuotaSummary.percentage}
                  aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${annualQuotaSummary.percentage}%` }} />
                </div>
                <div className="annual-quota-progress__detail">
                  <strong>{annualQuotaSummary.percentage}% recaudado</strong>
                  <span>Pendiente: {money.format(data.quotas.pendingAmount)}</span>
                </div>
              </div>
            </div>}
          </div></div>
        </article>

        {view === "incomes" && <article className="dashboard-panel dashboard-panel--incomes">
          <header><div className="dashboard-section-heading">
            <i className="dashboard-panel-icon"><FiLogIn aria-hidden="true" /></i><div><h2>Ingresos por fecha</h2></div>
          </div></header>
          <div className="dashboard-section-content"><div>
            {incomes.loading || (!incomes.data && !incomes.error) ? <p className="dashboard-empty">Cargando ingresos...</p>
              : incomes.error ? <FeedbackState message="No fue posible cargar los ingresos." actionText="Reintentar" onRefresh={() => void resources.incomes.load(true)} />
              : incomeDetails.length === 0 ? <p className="dashboard-empty">No hay ingresos activos.</p>
              : <ul className="dashboard-expense-ledger dashboard-income-ledger" aria-label="Ingresos por fecha"
                style={{ "--expense-columns": incomeColumns, "--expense-rows": Math.ceil(incomeDetails.length / incomeColumns) } as CSSProperties}>
                {incomeDetails.map(item => <li key={item.key}>
                  <time dateTime={item.date}>{new Date(`${item.date}T00:00:00`).toLocaleDateString("es-CL")}</time>
                  <strong>{item.description}</strong><b>{money.format(item.amount)}</b>
                </li>)}
              </ul>}
            <div className="dashboard-expense-actions"><Link to={`/tesoreria/ingresos?year=${year}`}>Más detalles</Link></div>
          </div></div>
        </article>}

        <article className="dashboard-panel dashboard-panel--distribution">
          <header><div className="dashboard-section-heading">
            <i className="dashboard-panel-icon"><FiLogOut aria-hidden="true" /></i><div><h2>Egresos por fecha</h2>
            </div>
            </div></header>
          <div id="dashboard-expense-details" className="dashboard-section-content"
            ><div>
          {expenseDetails.length === 0 ? <p className="dashboard-empty">No hay egresos activos.</p>
            : <ul className="dashboard-expense-ledger" aria-label="Egresos por fecha"
              style={{ "--expense-columns": expenseColumns,
                "--expense-rows": Math.ceil(expenseDetails.length / expenseColumns) } as CSSProperties}>
              {expenseDetails.map((item, index) => <li key={item.id}
                style={{ "--expense-index": index } as CSSProperties}>
                <time dateTime={item.date}>{item.date
                  ? new Date(`${item.date}T00:00:00`).toLocaleDateString("es-CL") : "Sin fecha disponible"}</time>
                <strong>{item.description}</strong>
                <b>{money.format(item.amount)}</b>
              </li>)}
            </ul>}
          <div className="dashboard-expense-actions">
            <Link to={`/tesoreria/gastos?year=${year}`}>Más detalles</Link>
          </div>
          </div></div>
        </article>

        <article className="dashboard-panel dashboard-panel--event-profits">
          <header><div className="dashboard-section-heading">
            <i className="dashboard-panel-icon"><FiDollarSign aria-hidden="true" /></i>
            <div><h2>Ganancias de eventos</h2></div>
            </div></header>
          <div id="dashboard-event-profits" className="dashboard-section-content"
            ><div>
            <EventProfitCards key={year} year={year} />
          </div></div>
        </article>
        </div>
        <div className="dashboard-chart-column dashboard-chart-column--activity">
        <article className="dashboard-panel dashboard-panel--wide dashboard-contributions">
          <header><div className="dashboard-section-heading">
            <i className="dashboard-panel-icon"><FiUsers aria-hidden="true" /></i><div>
            <h2>Seguimiento de aportes</h2>
            <p>Porcentaje de familias al día con cada aporte</p></div>
            </div></header>
          <div id="dashboard-course-contributions" className="dashboard-section-content"
            ><div>
          {contributions && contributions.totalFamilies > 0
            ? <div className="contribution-donuts">
              <ContributionDonut title="Cuota CEPA"
                paid={contributions.cepaPaid} pending={contributions.cepaPending} />
              <ContributionDonut title="Fondo de Apoyo por Fallecimiento"
                paid={contributions.solidarityPaid}
                pending={contributions.solidarityPending} />
            </div>
            : <p className="dashboard-empty">No hay familias para calcular los aportes.</p>}
          </div></div>
        </article>

        <section className="dashboard-panel dashboard-activity">
        <header><div className="dashboard-section-heading">
          <i className="dashboard-panel-icon"><FiActivity aria-hidden="true" /></i><div><h2>Actividad reciente</h2></div>

        </div></header>
        <div id="dashboard-recent-activity"
          className="dashboard-section-content"
          >
          <div>
        {data.recentMovements.length === 0 ? <p className="dashboard-empty">
          No hay movimientos registrados para {year}.</p> : <div>
          <ul className="dashboard-movement-list" aria-label="Actividad reciente">{visibleMovements.map((item, index) => <li
            key={`${item.type}-${item.id}`} style={{ "--movement-index": index } as CSSProperties}>
              <i className={`dashboard-movement-icon ${item.type === "EGRESO" ? "is-negative" : "is-positive"}`}>
                {item.type === "EGRESO" ? <FiLogOut aria-hidden="true" /> : <FiLogIn aria-hidden="true" />}
              </i>
              <div className="dashboard-movement-copy"><strong>{item.description}</strong><small>
                {item.type === "INGRESO" ? "Ingreso" :
                  item.type === "CUOTA" ? "Cuota" : "Egreso"}</small>
                {item.status !== "ACTIVE" && <small className="is-negative">Anulado</small>}</div>
              <div className="dashboard-movement-amount"><strong className={item.type !== "EGRESO" ? "is-positive" : "is-negative"}>
                {item.type !== "EGRESO" ? "+" : "-"}{money.format(item.amount)}</strong>
                <small>{new Date(`${item.date}T00:00:00`).toLocaleDateString("es-CL")}</small></div>
              <Link to={item.type === "CUOTA" ? "/tesoreria/cuotas"
                : item.type === "INGRESO" ? "/tesoreria/ingresos"
                : "/tesoreria/gastos"}>Abrir</Link>
            </li>)}</ul>
          {activityPages > 1 && <Pagination currentPage={activityPage}
            totalPages={activityPages} hasPrevious={activityPage > 1}
            hasNext={activityPage < activityPages}
            onPrevious={() => setActivityPage(page => page - 1)}
            onNext={() => setActivityPage(page => page + 1)}
            ariaLabel="Paginación de actividad reciente" />}
        </div>}</div></div>
        </section>
        </div>
        <BoardMessage isAdmin={isAdmin} />
      </section>

      {isAdmin && <section className="dashboard-panel dashboard-audit">
        <header><div className="dashboard-section-heading">
          <div><span>Historial del sistema</span><h2>Trazas de Tesorería</h2>
            <p>Registro de creaciones, modificaciones, anulaciones y pagos.</p></div>

        </div>
          { data.auditTrail.length > 0 && <div className="audit-actions">
            <button disabled={selectedAudits.size === 0}
              onClick={() => setCleanup("selected")}><FiTrash2 /> Limpiar seleccionadas</button>
            <button className="is-danger" onClick={() => setCleanup("all")}>
              <FiTrash2 /> Limpiar todo {year}</button>
          </div>}
        </header>
        <div id="dashboard-audit-trail"
          className="dashboard-section-content"
          >
          <div>
        {data.auditTrail.length === 0 ? <p className="dashboard-empty">
          No hay trazas registradas para {year}.</p> : <div className="dashboard-table-wrap">
          <table><thead><tr>
            <th className="audit-checkbox">
              <input type="checkbox" aria-label="Seleccionar todas las trazas visibles"
                checked={visibleAudits.length > 0
                  && visibleAudits.every(item => selectedAudits.has(item.id))}
                onChange={event => setSelectedAudits(current => {
                  const next = new Set(current);
                  visibleAudits.forEach(item => {
                    if (event.target.checked) next.add(item.id); else next.delete(item.id);
                  });
                  return next;
                })} />
            </th>
            <th>Acción</th><th>Tipo</th><th>Detalle</th><th>Usuario</th><th>Fecha</th>
          </tr></thead><tbody>{visibleAudits.map(item => <tr key={item.id}>
            <td className="audit-checkbox audit-card__select"><input type="checkbox"
              aria-label={`Seleccionar traza ${item.id}`} checked={selectedAudits.has(item.id)}
              onChange={() => toggleAudit(item.id)} /></td>
            <td className="audit-card__action">{item.action.replaceAll("_", " ")}</td>
            <td className="audit-card__type" data-label="Tipo">{item.entityType}</td>
            <td className="audit-card__detail" data-label="Detalle">
              {item.details || `Registro ${item.entityId}`}</td>
            <td className="audit-card__user" data-label="Usuario">{item.performedBy}</td>
            <td className="audit-card__date" data-label="Fecha">
              {new Date(item.createdAt).toLocaleString("es-CL")}</td>
          </tr>)}
          </tbody></table>
          {auditPages > 1 && <Pagination currentPage={auditPage} totalPages={auditPages}
            hasPrevious={auditPage > 1} hasNext={auditPage < auditPages}
            onPrevious={() => setAuditPage(page => page - 1)}
            onNext={() => setAuditPage(page => page + 1)}
            ariaLabel="Paginación de trazas de Tesorería" />}
        </div>}</div></div>
      </section>}
    </>}
    {isAdmin && <ModalConfirm isOpen={cleanup !== null} title="Limpiar trazas"
      message={cleanup === "all"
        ? `Se eliminará definitivamente todo el historial de Tesorería de ${year}.`
        : `Se eliminarán definitivamente ${selectedAudits.size} trazas seleccionadas.`}
      confirmLabel="Sí, limpiar" onConfirm={() => clearAudits()}
      onCancel={() => setCleanup(null)} />}
    <ModalAlert isOpen={Boolean(cleanupMessage)} type="success"
      message={cleanupMessage} onClose={() => setCleanupMessage("")} />
    <ModalAlert isOpen={Boolean(cleanupError)} type="error"
      message={cleanupError} onClose={() => setCleanupError("")} />
    <ModalAlert isOpen={Boolean(captureError)} type="error"
      message={captureError} onClose={() => setCaptureError("")} />
  </main></>;
};

const Kpi = ({ label, value, formatValue = String, animationKey, positive = false, negative = false, direction, featured,
  description, icon, to }: {
  label: string; value: number; formatValue?: (value: number) => string;
  animationKey: string;
  positive?: boolean; negative?: boolean;
  direction?: "in" | "out"; featured?: boolean; description?: string;
  icon?: "paid" | "pending" | "families";
  to?: string;
}) => {
  const displayedValue = useCountUp(value, animationKey);
  return <article className={`dashboard-kpi ${featured ? "dashboard-kpi--featured" : ""} ${
  direction ? `dashboard-kpi--${direction}` : ""} ${icon ? `dashboard-kpi--${icon}` : ""}`}>
  <div className="dashboard-kpi__header">
    <span className="dashboard-kpi__label">{to
      ? <Link className="dashboard-card-link" to={to}>{label}</Link> : label}</span>
    {featured && <i><FiDollarSign aria-hidden="true" /></i>}
    {direction === "in" && <i><FiLogIn aria-hidden="true" /></i>}
    {direction === "out" && <i><FiLogOut aria-hidden="true" /></i>}
    {icon === "paid" && <i><FiCheckCircle aria-hidden="true" /></i>}
    {icon === "pending" && <i><FiClock aria-hidden="true" /></i>}
    {icon === "families" && <i><FiUsers aria-hidden="true" /></i>}
  </div>
  <div className="dashboard-kpi__value">
    <strong className={positive ? "is-positive"
      : negative ? "is-negative" : ""} aria-label={formatValue(value)}>
      {formatValue(displayedValue)}</strong>
  </div>
  {description && <small>{description}</small>}
</article>;
};

const useCountUp = (target: number, animationKey: string) => {
  const [value, setValue] = useState(0);
  useEffect(() => {
    setValue(0);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    let frame = 0;
    let startTime = 0;
    const duration = 1100;
    const animate = (time: number) => {
      if (!startTime) startTime = time;
      const progress = Math.min((time - startTime) / duration, 1);
      const eased = 1 - (1 - progress) ** 4;
      setValue(Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [target, animationKey]);
  return value;
};

const ContributionDonut = ({ title, paid, pending }: {
  title: string; paid: number; pending: number;
}) => {
  const total = paid + pending;
  const percentage = total === 0 ? 0 : Math.round((paid * 100) / total);
  const chartData = [
    { name: "Pagado", value: paid, color: "var(--color-success)" },
    { name: "Pendiente", value: pending, color: "var(--color-warning)" },
  ];
  return <article className="contribution-donut">
    <h3>{title}</h3>
    <div className="contribution-donut__chart">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <Pie data={chartData} dataKey="value" nameKey="name" innerRadius="70%"
          outerRadius="88%" paddingAngle={2}>
          {chartData.map(item => <Cell key={item.name} fill={item.color} />)}
        </Pie>
        </PieChart>
      </ResponsiveContainer>
      <strong>{percentage}%<small>familias al día</small></strong>
    </div>
    <div className="contribution-donut__details"
      aria-label={`${paid} familias pagadas y ${pending} pendientes`}>
      <div className="contribution-donut__metric contribution-donut__metric--paid">
        <i aria-hidden="true" />
        <span><small>Familias al día</small><strong>{paid}</strong></span>
      </div>
      <div className="contribution-donut__metric contribution-donut__metric--pending">
        <i aria-hidden="true" />
        <span><small>Familias pendientes</small><strong>{pending}</strong></span>
      </div>
    </div>
  </article>;
};
