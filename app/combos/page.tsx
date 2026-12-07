import Image from "next/image";
import Link from "next/link";
import combos from "../combo-data";
import SiteNavigation from "../site-navigation";

export const metadata = {
  title: "Combos | Hungry Lynx",
  description: "Descubre los combos de Hungry Lynx.",
};

export default function CombosPage() {
  return (
    <>
      <SiteNavigation />

      <main>
        <section
          className="menu-section section-wrap"
          aria-labelledby="combos-title"
        >
          <div className="section-heading">
            <div>
              <p className="eyebrow">COMBOS HUNGRY LYNX</p>
              <h1 id="combos-title">Combina tus favoritos</h1>
            </div>
            <p className="section-intro">
              Tus productos favoritos juntos, en combinaciones hechas para
              disfrutar.
            </p>
          </div>

          <div className="menu-grid">
            {combos.map((combo) => (
              <article className="menu-card" key={combo.id}>
                <div className="menu-product-art">
                  {combo.image ? (
                    <Image
                      src={combo.image}
                      alt=""
                      fill
                      sizes="(max-width: 760px) 100vw, 33vw"
                    />
                  ) : (
                    <span aria-hidden="true">{combo.icon}</span>
                  )}
                </div>
                <div className="menu-product-info">
                  <span className="menu-product-category">Combo</span>
                  <div className="menu-product-heading">
                    <h2>{combo.name}</h2>
                    <span className="menu-product-price">{combo.price}</span>
                  </div>
                  <p>{combo.description}</p>
                </div>
              </article>
            ))}
          </div>

          <p className="menu-note">
            <strong>Condiciones de los combos:</strong> Los combos están sujetos a
            disponibilidad; sus precios y composición pueden variar. Se
            adquieren al realizar el pedido y no se reservan. Límite de un
            Combo 6x6 o dos 3x3 por persona. No se permiten cambios ni sustituciones en
            sus componentes. Revisa tu pedido antes de salir del
            establecimiento. No se admiten cambios ni devoluciones, salvo
            cuando la normativa aplicable disponga lo contrario. Revisar estas
            condiciones antes de publicarlas.
          </p>
          <Link className="products-back-link" href="/#menu">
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
