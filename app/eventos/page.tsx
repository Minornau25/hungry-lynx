import Link from "next/link";
import events from "../event-data";
import InactiveForm from "../inactive-form";
import SiteNavigation from "../site-navigation";
import { getWebsiteList } from "../lib/website-content";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Eventos | Hungry Lynx",
  description: "Descubre los próximos eventos y el historial de Hungry Lynx.",
};

function getToday() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

function formatEventDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function isWebsiteEvent(value: unknown): value is { id: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  return ["id", "title", "date", "location", "description"].every(
    (key) => typeof entry[key] === "string",
  );
}

export default async function EventsPage() {
  const websiteEvents = await getWebsiteList("events", events, isWebsiteEvent);
  const today = getToday();
  const upcomingEvents = websiteEvents
    .filter((event) => new Date(`${event.date}T00:00:00`) >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const pastEvents = websiteEvents
    .filter((event) => new Date(`${event.date}T00:00:00`) < today)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <SiteNavigation />
      <main>
        <section className="community-hero content-width" aria-labelledby="events-title">
          <p className="eyebrow">AGENDA HUNGRY LYNX</p>
          <h1 id="events-title">Eventos</h1>
          <p>
            Entérate de lo que viene y recuerda los eventos que hemos compartido.
          </p>
        </section>

        <section className="community-section section-wrap" aria-labelledby="upcoming-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">PRÓXIMAMENTE</p>
              <h2 id="upcoming-title">Próximos eventos</h2>
            </div>
          </div>
          {upcomingEvents.length > 0 ? (
            <div className="community-card-grid">
              {upcomingEvents.map((event) => (
                <article className="community-card" key={event.id}>
                  <p className="eyebrow">{formatEventDate(event.date)}</p>
                  <h3>{event.title}</h3>
                  <p>{event.description}</p>
                  <p className="community-card-detail">{event.location}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="community-empty">Todavía no hay próximos eventos anunciados.</p>
          )}
        </section>

        <section className="community-section section-wrap" aria-labelledby="past-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">NUESTRO HISTORIAL</p>
              <h2 id="past-title">Eventos anteriores</h2>
            </div>
          </div>
          {pastEvents.length > 0 ? (
            <div className="community-card-grid">
              {pastEvents.map((event) => (
                <article className="community-card" key={event.id}>
                  <p className="eyebrow">{formatEventDate(event.date)}</p>
                  <h3>{event.title}</h3>
                  <p>{event.description}</p>
                  <p className="community-card-detail">{event.location}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="community-empty">Aún no hay eventos anteriores para mostrar.</p>
          )}
        </section>

        <section
          className="contact-section section-wrap"
          aria-labelledby="event-proposal-title"
        >
          <div>
            <p className="eyebrow">¿TIENES UNA IDEA?</p>
            <h2 id="event-proposal-title">Propón un evento.</h2>
            <p>
              Cuéntanos tu propuesta y la tendremos en cuenta cuando el
              formulario esté disponible.
            </p>
          </div>
          <InactiveForm type="event" />
        </section>

        <div className="community-back section-wrap">
          <Link className="products-back-link" href="/">
            <span aria-hidden="true">←</span> Volver a la página principal
          </Link>
        </div>
      </main>
      <footer className="site-footer">
        <Link className="wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <Link className="footer-legal-link" href="/documentos-legales">
          Documentos legales
        </Link>
        <span>Disfruta con nosotros.</span>
        <span>v0.0.1</span>
      </footer>
    </>
  );
}
