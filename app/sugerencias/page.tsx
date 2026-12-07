import Link from "next/link";
import InactiveForm from "../inactive-form";
import SiteNavigation from "../site-navigation";

export const metadata = {
  title: "Sugerencias | Hungry Lynx",
  description: "Comparte tus ideas para ayudar a mejorar Hungry Lynx.",
};

export default function SuggestionsPage() {
  return (
    <>
      <SiteNavigation />
      <main>
        <section className="community-hero content-width" aria-labelledby="suggestions-title">
          <p className="eyebrow">TU OPINIÓN CUENTA</p>
          <h1 id="suggestions-title">Sugerencias</h1>
          <p>
            Tus ideas nos ayudan a mejorar. Comparte con nosotros qué te
            gustaría ver en Hungry Lynx.
          </p>
        </section>

        <section
          className="contact-section section-wrap"
          aria-labelledby="suggestion-form-title"
        >
          <div>
            <p className="eyebrow">AYÚDANOS A MEJORAR</p>
            <h2 id="suggestion-form-title">Queremos escucharte.</h2>
            <p>
              Deja tu sugerencia en el formulario. La opción de envío estará
              disponible próximamente.
            </p>
          </div>
          <InactiveForm type="suggestion" />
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
