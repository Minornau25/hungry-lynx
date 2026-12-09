import Link from "next/link";
import announcements from "../announcement-data";
import SiteNavigation from "../site-navigation";
import { getWebsiteList } from "../lib/website-content";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Anuncios | Hungry Lynx",
  description: "Consulta los anuncios y publicaciones de Hungry Lynx.",
};

function isWebsiteAnnouncement(value: unknown): value is { id: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  return ["id", "title", "publishedAt", "description"].every(
    (key) => typeof entry[key] === "string",
  );
}

export default async function AnnouncementsPage() {
  const websiteAnnouncements = await getWebsiteList("announcements", announcements, isWebsiteAnnouncement);
  return (
    <>
      <SiteNavigation />
      <main>
        <section className="community-hero content-width" aria-labelledby="announcements-title">
          <p className="eyebrow">NOVEDADES HUNGRY LYNX</p>
          <h1 id="announcements-title">Anuncios y publicaciones</h1>
          <p>
            Aquí encontrarás las últimas noticias, novedades y publicaciones
            de nuestro local.
          </p>
        </section>

        <section className="community-section section-wrap" aria-label="Publicaciones">
          {websiteAnnouncements.length > 0 ? (
            <div className="community-card-grid">
              {websiteAnnouncements.map((announcement) => (
                <article className="community-card" key={announcement.id}>
                  <p className="eyebrow">{announcement.publishedAt}</p>
                  <h2>{announcement.title}</h2>
                  <p>{announcement.description}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="community-empty">
              Todavía no hay anuncios publicados. Vuelve pronto para ver las
              novedades de Hungry Lynx.
            </p>
          )}
          <Link className="products-back-link" href="/">
            <span aria-hidden="true">←</span> Volver a la página principal
          </Link>
        </section>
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
