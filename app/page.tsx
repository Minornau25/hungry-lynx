import Link from "next/link";
import ContactForm from "./contact-form";

const menuCategories = [
  {
    number: "01",
    title: "Nuestros productos",
    description:
      "Una variedad de opciones para encontrar justo lo que se te antoja.",
  },
  {
    number: "02",
    title: "Combos",
    description:
      "Tus favoritos juntos, en combinaciones hechas para disfrutar.",
  },
];

export default function Home() {
  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <Link className="wordmark" href="/" aria-label="Hungry Lynx, inicio">
            HUNGRY <span>LYNX</span>
          </Link>
          <nav className="main-nav" aria-label="Navegación principal">
            <a href="#menu">Menú</a>
            <a href="#ubicacion">Ubicación</a>
            <a href="#contacto">Contacto</a>
          </nav>
          <Link className="button button-outline header-login" href="/iniciar-sesion">
            Iniciar sesión
          </Link>
        </div>
      </header>

      <main>
        <section className="hero content-width" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="eyebrow-mark" aria-hidden="true">✦</span>
              HUNGRY LYNX
            </p>
            <h1 id="hero-title">
              El antojo llama.
              <br />
              <span>Nosotros respondemos.</span>
            </h1>
            <p className="hero-description">
              Explora nuestros productos y combos, encuentra tu favorito y
              prepárate para disfrutar.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#menu">
                Explorar el menú <span aria-hidden="true">↗</span>
              </a>
              <a className="text-link" href="#contacto">
                Hacer un pedido <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>

          <div className="hero-visual" aria-label="Espacio reservado para una imagen del negocio">
            <div className="visual-glow" aria-hidden="true" />
            <span className="visual-corner visual-corner-top" aria-hidden="true" />
            <span className="visual-corner visual-corner-bottom" aria-hidden="true" />
            <div className="image-placeholder">
              <span className="placeholder-icon" aria-hidden="true">＋</span>
              <strong>Tu imagen irá aquí</strong>
              <span>Añade una foto de Hungry Lynx cuando quieras</span>
            </div>
            <span className="visual-caption">SABOR · PRODUCTOS · COMBOS</span>
          </div>
        </section>

        <section className="menu-section section-wrap" id="menu" aria-labelledby="menu-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">DESCUBRE HUNGRY LYNX</p>
              <h2 id="menu-title">¿Qué se te antoja?</h2>
            </div>
            <p className="section-intro">
              Encuentra algo rico para ti o elige uno de nuestros combos.
            </p>
          </div>
          <div className="menu-grid">
            {menuCategories.map((category) => (
              <article className="menu-card" key={category.number}>
                <span className="menu-number">{category.number}</span>
                <div>
                  <h3>{category.title}</h3>
                  <p>{category.description}</p>
                </div>
                <a className="menu-card-link" href="#contacto">
                  Consultar <span aria-hidden="true">↗</span>
                </a>
              </article>
            ))}
          </div>
          <p className="menu-note">
            Estamos preparando nuestro menú digital. Contáctanos para consultar
            los productos y combos disponibles.
          </p>
        </section>

        <section className="visit-section section-wrap" id="ubicacion" aria-labelledby="location-title">
          <div className="visit-copy">
            <p className="eyebrow">VEN A VISITARNOS</p>
            <h2 id="location-title">
              Estamos cerca
              <br />
              <span>de tu próximo antojo.</span>
            </h2>
            <p>
              Encuentra aquí la ubicación de Hungry Lynx. Pronto añadiremos la
              dirección y las indicaciones para llegar.
            </p>
          </div>
          <div className="location-placeholder">
            <span className="location-pin" aria-hidden="true">⌖</span>
            <strong>Ubicación del negocio</strong>
            <span>Añade aquí la dirección o el mapa</span>
          </div>
        </section>

        <section className="contact-section section-wrap" id="contacto" aria-labelledby="contact-title">
          <div>
            <p className="eyebrow">¿LISTO PARA PEDIR?</p>
            <h2 id="contact-title">Hablemos de comida.</h2>
            <p>
              Cuéntanos qué necesitas y te ayudaremos con tu pedido. Añadiremos
              el canal de envío cuando conectemos el sistema de contacto.
            </p>
          </div>
          <ContactForm />
        </section>
      </main>

      <footer className="site-footer">
        <Link className="wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <span>Buenos antojos empiezan aquí.</span>
        <Link className="footer-login" href="/iniciar-sesion">
          Acceso de clientes
        </Link>
      </footer>
    </>
  );
}
