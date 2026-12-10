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
  { id: "ooc", label: "OOC" },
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
              <strong>Nombre comercial:</strong> Hungry Lynx.
            </p>
            <p>
              <strong>Titular y responsable:</strong> Logan Carter.
            </p>
            <p>
              <strong>Actividad:</strong> tienda de conveniencia abierta las
              24 horas.
            </p>
            <p>
              <strong>Domicilio:</strong> Little Soul, Los Santos.
            </p>
            <p>
              <strong>Asesoría jurídica:</strong> Bufete de Abogados
              Fernández.
            </p>
            <p>
              Este sitio ofrece información sobre Hungry Lynx, sus productos,
              combos, eventos y novedades.
            </p>
          </article>

          <article className="community-card legal-document" id="privacidad">
            <p className="eyebrow">02 · PRIVACIDAD</p>
            <h2>Política de privacidad</h2>
            <p>
              El responsable del tratamiento es Logan Carter, titular de
              Hungry Lynx. Los formularios de eventos, sugerencias y convenios
              envían el contenido de la propuesta y los datos facilitados al
              canal de Discord del equipo para su valoración. En las propuestas
              de convenios se envían el nombre, el teléfono y el local; en los
              eventos, la fecha y los datos de contacto opcionales. Discord
              procesa esos datos de acuerdo con sus propias políticas.
            </p>
            <p>
              El portal del equipo cuenta con acceso mediante cuentas. El sitio
              no utiliza herramientas propias de analítica o publicidad. Si se
              habilitan otras funciones que recopilen datos, esta política se
              actualizará para describir qué datos se utilizan, con qué
              finalidad y cómo solicitar su acceso, rectificación o eliminación.
            </p>
            <p>
              Los enlaces a servicios externos, como Discord, llevan a
              plataformas con sus propias políticas de privacidad, que no
              controla Hungry Lynx.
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
              El sitio y sus contenidos ofrecen información sobre Hungry Lynx.
              El catálogo, los combos, los eventos y las promociones pueden
              cambiar y están sujetos a disponibilidad. Actualmente, no se
              completan compras ni se envían solicitudes desde los formularios
              del sitio.
            </p>
            <p>
              Utiliza el sitio de forma respetuosa y no intentes interferir en
              su funcionamiento. Los enlaces a terceros se ofrecen como
              referencia; Hungry Lynx no controla sus contenidos ni servicios.
            </p>
            <p>
              Hungry Lynx puede actualizar la información de esta página
              cuando cambien sus servicios o las funciones del sitio.
            </p>
          </article>

          <article className="community-card legal-document legal-ooc" id="ooc">
            <p className="eyebrow">OOC · FUERA DE PERSONAJE</p>
            <h2>Aclaración OOC</h2>
            <p>
              Fuera de personaje: Hungry Lynx, Logan Carter, Little Soul, Los
              Santos y el Bufete de Abogados Fernández pertenecen a un universo
              ficticio de roleplay. La actividad, las personas y los lugares
              descritos en esta página son parte de esa ambientación. Estos
              documentos se han redactado para el contexto del roleplay y no
              constituyen asesoramiento jurídico ni documentos legales válidos
              para una empresa real.
            </p>
          </article>

          <p className="legal-contact">
            Para consultas relacionadas con Hungry Lynx, visita la{" "}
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
