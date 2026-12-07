import Link from "next/link";
import SiteNavigation from "../site-navigation";

export const metadata = {
  title: "Documentos legales | Hungry Lynx",
  description:
    "Aviso legal, política de privacidad, política de cookies y condiciones de uso de Hungry Lynx.",
};

const legalDocuments = [
  { id: "aviso-legal", label: "Aviso legal" },
  { id: "privacidad", label: "Política de privacidad" },
  { id: "cookies", label: "Política de cookies" },
  { id: "condiciones", label: "Términos y condiciones" },
];

export default function LegalDocumentsPage() {
  return (
    <>
      <SiteNavigation />

      <main>
        <header className="community-hero content-width">
          <p className="eyebrow">INFORMACIÓN DEL SITIO</p>
          <h1>Documentos legales</h1>
          <p>
            Aviso legal, privacidad, cookies y condiciones de uso de Hungry
            Lynx.
          </p>
          <aside className="legal-notice">
            Hungry Lynx, Logan Carter, Little Soul, Los Santos y el Bufete de
            Abogados Fernández son elementos ficticios de un entorno de
            roleplay. Estos textos son informativos para ese contexto y no
            constituyen asesoramiento jurídico ni documentos legales válidos
            para una entidad real.
          </aside>
        </header>

        <nav className="legal-index section-wrap" aria-label="Documentos legales">
          {legalDocuments.map((document) => (
            <a key={document.id} href={`#${document.id}`}>
              {document.label}
            </a>
          ))}
        </nav>

        <section className="community-section section-wrap legal-documents" aria-label="Documentación legal">
          <article className="community-card legal-document" id="aviso-legal">
            <p className="eyebrow">01 · AVISO LEGAL</p>
            <h2>Aviso legal</h2>
            <p>
              <strong>Proyecto:</strong> Hungry Lynx, una tienda de
              conveniencia ficticia.
            </p>
            <p>
              <strong>Responsable dentro del roleplay:</strong> Logan Carter.
            </p>
            <p>
              <strong>Ubicación ficticia:</strong> Little Soul, Los Santos.
            </p>
            <p>
              <strong>Referencia de asesoría en el roleplay:</strong> Bufete de
              Abogados Fernández. Esta mención es ficticia y no implica la
              participación ni el respaldo de un bufete real.
            </p>
            <p>
              Este sitio forma parte de una representación ficticia. No ofrece
              servicios profesionales, asesoramiento jurídico ni acredita la
              existencia de una empresa o dirección postal real.
            </p>
          </article>

          <article className="community-card legal-document" id="privacidad">
            <p className="eyebrow">02 · PRIVACIDAD</p>
            <h2>Política de privacidad</h2>
            <p>
              En esta versión, los formularios de contacto y acceso son
              demostrativos y no están conectados a un servicio que envíe o
              almacene sus respuestas. Los formularios de sugerencias y
              propuestas están desactivados. No introduzcas datos personales
              reales ni información sensible.
            </p>
            <p>
              El sitio no cuenta actualmente con un sistema de cuentas ni con
              una herramienta propia de analítica o publicidad. Si estas
              funciones se habilitan, esta política deberá actualizarse para
              explicar qué datos se usan, con qué finalidad y cómo ejercer los
              derechos correspondientes.
            </p>
            <p>
              Los enlaces a servicios externos, como Discord, llevan a
              plataformas con sus propias políticas y prácticas de datos, que
              no controla Hungry Lynx.
            </p>
          </article>

          <article className="community-card legal-document" id="cookies">
            <p className="eyebrow">03 · COOKIES</p>
            <h2>Política de cookies</h2>
            <p>
              La aplicación no configura actualmente cookies propias de
              analítica, publicidad o seguimiento. La infraestructura de
              alojamiento podría tratar datos técnicos de conexión según la
              configuración de su proveedor, que no está especificada en este
              proyecto.
            </p>
            <p>
              Si visitas un servicio externo enlazado desde este sitio, ese
              servicio puede utilizar sus propias cookies o tecnologías
              similares conforme a sus políticas.
            </p>
          </article>

          <article className="community-card legal-document" id="condiciones">
            <p className="eyebrow">04 · CONDICIONES</p>
            <h2>Términos y condiciones</h2>
            <p>
              El sitio y sus contenidos se ofrecen con fines informativos y de
              roleplay. El catálogo, los combos, los eventos y las promociones
              pueden cambiar y están sujetos a disponibilidad dentro de ese
              entorno. Actualmente no se completan compras ni se envían
              solicitudes desde los formularios del sitio.
            </p>
            <p>
              Utiliza el sitio de forma respetuosa y no intentes interferir en
              su funcionamiento. Los enlaces a terceros se ofrecen como
              referencia; Hungry Lynx no controla sus contenidos ni servicios.
            </p>
            <p>
              La información de esta página puede actualizarse cuando cambie el
              sitio o sus funciones. Estas condiciones son ficticias y no
              sustituyen las condiciones de una entidad real.
            </p>
          </article>

          <p className="legal-contact">
            Para consultas relacionadas con el proyecto de roleplay, visita la{" "}
            <a
              href="https://discord.gg/yM5CzMbBmt"
              target="_blank"
              rel="noopener noreferrer"
            >
              comunidad de Hungry Lynx en Discord
            </a>
            . No compartas allí información personal o sensible.
          </p>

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
        <span>24/7 · OPEN ALL NIGHT</span>
        <span>v0.0.1</span>
      </footer>
    </>
  );
}
