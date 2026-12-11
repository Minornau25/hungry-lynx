import Image from "next/image";
import Link from "next/link";
import announcements from "./announcement-data";
import events from "./event-data";
import logo from "../images/Logo.png";
import ubicacion from "../images/ubicacion.png";
import SiteNavigation from "./site-navigation";
import { createSupabaseAdmin } from "./lib/supabase-admin";
import { getWebsiteList } from "./lib/website-content";

export const dynamic = "force-dynamic";

const menuCategories = [
  {
    number: "01",
    title: "Nuestros productos",
    description:
      "Comida, bebidas, coleccionables y otros artículos de Hungry Lynx.",
    href: "/productos",
    link: "Ver productos",
  },
  {
    number: "02",
    title: "Combos",
    description:
      "Una selección de productos juntos para disfrutar de tu combinación favorita.",
    href: "/combos",
    link: "Ver combos",
  },
];

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function isWebsiteAnnouncement(value: unknown): value is { id: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  return ["id", "title", "publishedAt", "description"].every(
    (key) => typeof entry[key] === "string",
  );
}

function isWebsiteEvent(value: unknown): value is { id: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  return ["id", "title", "date", "location", "description"].every(
    (key) => typeof entry[key] === "string",
  );
}

export default async function Home() {
  const admin = createSupabaseAdmin();
  const [websiteAnnouncements, websiteEvents, workingEmployeesResult] = await Promise.all([
    getWebsiteList("announcements", announcements, isWebsiteAnnouncement),
    getWebsiteList("events", events, isWebsiteEvent),
    admin
      .from("employee_time_entries")
      .select("employee_id", { count: "exact", head: true })
      .is("clock_out", null),
  ]);
  if (workingEmployeesResult.error) {
    throw new Error(`Could not read the number of employees on duty: ${workingEmployeesResult.error.message}`);
  }
  const workingEmployeesCount = workingEmployeesResult.count ?? 0;
  const latestAnnouncement = [...websiteAnnouncements].sort(
    (a, b) => b.publishedAt.localeCompare(a.publishedAt),
  )[0];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const nextEvent = websiteEvents
    .filter((event) => new Date(`${event.date}T00:00:00`) >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  return (
    <>
      <SiteNavigation />

      <main>
        <section className="hero content-width" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="eyebrow-mark" aria-hidden="true">✦</span>
              HUNGRY LYNX
            </p>
            <h1 id="hero-title">
              ¿Tienes Hambre?
              <br />
              <span>Nosotros te ayudamos.</span>
            </h1>
            <p className="hero-description">
              Explora nuestros productos y combos, encuentra tu favorito y
              prepárate para disfrutar.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#menu">
                Explorar el menú <span aria-hidden="true">↗</span>
              </a>
              {/* <a className="text-link" href="#contacto">
                Hacer un pedido <span aria-hidden="true">→</span>
              </a> */}
            </div>
            <aside
              className="working-status"
              aria-label={`Personas trabajando ahora: ${workingEmployeesCount}`}
            >
              <span className="working-status-indicator" aria-hidden="true" />
              <div>
                <span className="working-status-label">AHORA MISMO EN SERVICIO</span>
                <p>
                  <strong>{workingEmployeesCount}</strong>{" "}
                  {workingEmployeesCount === 1 ? "persona trabajando" : "personas trabajando"}
                </p>
              </div>
            </aside>
          </div>

          <div className="hero-visual">
            <div className="visual-glow" aria-hidden="true" />
            <Image
              className="hero-image"
              src={logo}
              alt="Logo de Hungry Lynx"
              fill
              priority
              sizes="(max-width: 760px) 100vw, 45vw"
            />
            <span className="visual-corner visual-corner-top" aria-hidden="true" />
            <span className="visual-corner visual-corner-bottom" aria-hidden="true" />
            <span className="visual-caption">SABOR · PRODUCTOS · COMBOS</span>
          </div>
        </section>

        <section className="menu-section section-wrap" id="menu" aria-labelledby="menu-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">DESCUBRE HUNGRY LYNX</p>
              <h2 id="menu-title">¿Qué te apetece?</h2>
            </div>
            <p className="section-intro">
              Encuentra algo rico para ti o elige uno de nuestros combos.
            </p>
          </div>
          <div className="menu-category-grid">
            {menuCategories.map((category) => (
              <article className="menu-category-card" key={category.number}>
                <span className="menu-number">{category.number}</span>
                <div>
                  <h3>{category.title}</h3>
                  <p>{category.description}</p>
                </div>
                <Link className="menu-card-link" href={category.href}>
                  {category.link} <span aria-hidden="true">↗</span>
                </Link>
              </article>
            ))}
          </div>
          <p className="menu-note">
            Explora el catálogo para ver los productos y combos disponibles.
          </p>
        </section>

        <section className="community-highlights section-wrap" aria-label="Novedades y eventos">
          <article className="highlight-card">
            <div className="highlight-heading">
              <div>
                <p className="eyebrow">LO ÚLTIMO</p>
                <h2>Último anuncio</h2>
              </div>
              <Link className="menu-card-link" href="/anuncios">
                Todos los anuncios <span aria-hidden="true">↗</span>
              </Link>
            </div>
            {latestAnnouncement ? (
              <>
                <p className="highlight-date">{latestAnnouncement.publishedAt}</p>
                <h3>{latestAnnouncement.title}</h3>
                <p>{latestAnnouncement.description}</p>
              </>
            ) : (
              <p className="community-empty">
                Todavía no hay anuncios publicados. Pronto compartiremos
                nuestras novedades.
              </p>
            )}
          </article>

          <article className="highlight-card">
            <div className="highlight-heading">
              <div>
                <p className="eyebrow">APÚNTALO</p>
                <h2>Próximo evento</h2>
              </div>
              <Link className="menu-card-link" href="/eventos">
                Ver eventos <span aria-hidden="true">↗</span>
              </Link>
            </div>
            {nextEvent ? (
              <>
                <p className="highlight-date">{formatDate(nextEvent.date)}</p>
                <h3>{nextEvent.title}</h3>
                <p>{nextEvent.description}</p>
                <p className="community-card-detail">{nextEvent.location}</p>
              </>
            ) : (
              <p className="community-empty">
                Todavía no hay próximos eventos anunciados.
              </p>
            )}
          </article>
        </section>

        <section className="discord-section section-wrap" aria-labelledby="discord-title">
          <div>
            <p className="eyebrow">ÚNETE A LA COMUNIDAD</p>
            <h2 id="discord-title">Estamos en Discord.</h2>
            <p>Conecta con Hungry Lynx y mantente al día con la comunidad.</p>
          </div>
          <a
            className="discord-link"
            href="https://discord.gg/yM5CzMbBmt"
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7.5 6.5 8.3 5l2.2.5a8.6 8.6 0 0 1 3 0l2.2-.5.8 1.5a7.7 7.7 0 0 1 2.2 2.7l.5 5.3-3.3 1-.8-1.2a8 8 0 0 1-5.8 0l-.8 1.2-3.3-1 .5-5.3a7.7 7.7 0 0 1 2.2-2.7Z" />
              <circle cx="9.5" cy="10.5" r="1" />
              <circle cx="14.5" cy="10.5" r="1" />
            </svg>
            Entrar a Discord <span aria-hidden="true">↗</span>
          </a>
        </section>

        <section className="visit-section section-wrap" id="ubicacion" aria-labelledby="location-title">
          <div className="visit-copy">
            <p className="eyebrow">VEN A VISITARNOS</p>
            <h2 id="location-title">
              Estamos cerca
              <br />
              <span>de ti!.</span>
            </h2>
            <p>
              Nos encontramos en el barrio de Groove, cerca del Maze Bank
              Arena. Consulta el mapa para encontrar nuestra ubicación exacta
              y poder visitarnos.
            </p>
          </div>
          <div className="location-image">
            <Image
              src={ubicacion}
              alt="Mapa ilustrado de la ubicación de Hungry Lynx"
              fill
              sizes="(max-width: 760px) 100vw, 40vw"
            />
          </div>
        </section>

        {/* <section className="contact-section section-wrap" id="contacto" aria-labelledby="contact-title">
          <div>
            <p className="eyebrow">¿LISTO PARA PEDIR?</p>
            <h2 id="contact-title">Hablemos de comida.</h2>
            <p>
              Cuéntanos qué necesitas y te ayudaremos con tu pedido. Añadiremos
              el canal de envío cuando conectemos el sistema de contacto.
            </p>
          </div>
          <ContactForm />
        </section> */}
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
