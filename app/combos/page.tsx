import Link from "next/link";
import SiteNavigation from "../site-navigation";

const combos = [
  {
    name: "Combo Callejero",
    description: "Hamburguesa Lynx, Papas Fuego y una Limonada Neón.",
    price: "$18.00",
    icon: "🍔",
  },
  {
    name: "Combo Noche Rosa",
    description: "Alitas Groove, Papas Fuego y un Batido Pink Lynx.",
    price: "$19.50",
    icon: "🍗",
  },
];

export const metadata = {
  title: "Combos | Hungry Lynx",
  description: "Descubre los combos de ejemplo de Hungry Lynx.",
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
              <article className="menu-card" key={combo.name}>
                <div className="menu-product-art" aria-hidden="true">
                  {combo.icon}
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
            Combos, descripciones y precios ficticios de ejemplo; sustituir por
            la información real antes de publicar.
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
        <span>Disfruta con nosotros.</span>
        <span>v0.0.1</span>
      </footer>
    </>
  );
}
