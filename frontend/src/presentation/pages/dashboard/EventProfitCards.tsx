import { ActionButton } from '@/shared/ui/button/ActionButton';
import { Link } from "react-router-dom";
import { useState } from "react";
import type { CSSProperties } from "react";
import { Pagination } from "@/shared/ui/pagination/Pagination";

import { FiCalendar } from "react-icons/fi";
import { MdFamilyRestroom } from "react-icons/md";

import { getDashboardResources, useDashboardResource } from "./dashboardCache";
const money = new Intl.NumberFormat("es-CL", {
  style: "currency", currency: "CLP", maximumFractionDigits: 0,
});
const date = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric" });

const eventIcon = (name: string, eventDate: string) => {
  const normalizedName = name.toLocaleLowerCase("es-CL");
  if (normalizedName.includes("patria") || (normalizedName.includes("familia") && eventDate.slice(5, 7) === "09")) {
    return <img src={`${import.meta.env.BASE_URL}chile-flag.svg`} alt="" width="24" height="16" />;
  }
  if (normalizedName.includes("familia")) return <MdFamilyRestroom aria-hidden="true" />;
  return <FiCalendar aria-hidden="true" />;
};

export const EventProfitCards = ({ year }: { year: number }) => {
  const resource = getDashboardResources(year).profits;
  const { data, error } = useDashboardResource(resource);
  const profits = data ?? [];
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(profits.length / 4));
  const currentPage = Math.min(page, pages);
  const loading = !data && !error;
  return <section className="dashboard-event-profits" aria-label="Ganancias de eventos cerrados">
    {loading ? null : error ?
      <p role="alert">No fue posible cargar las ganancias. <ActionButton type="button"
        onClick={() => resource.load(true)}>Reintentar</ActionButton></p> : profits.length === 0 ?
      <p>No hay eventos con distribución confirmada en {year}.</p> : profits.slice((currentPage - 1) * 4, currentPage * 4).map((event, index) =>
        <article key={event.id} className="dashboard-event-profit"
          style={{ "--event-index": index } as CSSProperties} aria-label={event.name}>
          <span className="dashboard-event-profit__icon">{eventIcon(event.name, event.eventDate)}</span>
          <div className="dashboard-event-profit__content">
            <span className="dashboard-event-profit__eyebrow">Evento cerrado</span>
            <h2><Link className="dashboard-card-link"
              to={`/tesoreria/stands?year=${year}&eventId=${event.id}&tab=summary`}
              aria-label={`Ver resumen de ${event.name}`}>{event.name}</Link></h2>
            <span className="dashboard-event-profit__date">{date.format(new Date(`${event.eventDate}T12:00:00`))}</span>
            <strong>{money.format(event.netProfit)}</strong>
          </div>
        </article>)}
    {pages > 1 && <Pagination currentPage={currentPage} totalPages={pages}
      hasPrevious={currentPage > 1} hasNext={currentPage < pages}
      onPrevious={() => setPage(currentPage - 1)} onNext={() => setPage(currentPage + 1)}
      ariaLabel="Paginación de ganancias de eventos" />}
  </section>;
};
