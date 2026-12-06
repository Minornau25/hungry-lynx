import Link from "next/link";

export const metadata = {
  title: "Sobre nosotros | Hungry Lynx",
  description:
    "Conoce la historia, la idea y los valores de Hungry Lynx. Contenido provisional para completar.",
};

export default function AboutPage() {
  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <Link className="wordmark" href="/" aria-label="Hungry Lynx, inicio">
            HUNGRY <span>LYNX</span>
          </Link>
          <nav className="main-nav" aria-label="Navegación principal">
            <Link href="/">Inicio</Link>
            <Link href="/#menu">Menú</Link>
            <Link href="/#ubicacion">Ubicación</Link>
          </nav>
        </div>
      </header>

      <main className="about-page">
        <section className="about-hero content-width" aria-labelledby="about-title">
          <p className="eyebrow">
            <span className="eyebrow-mark" aria-hidden="true">✦</span>
            CONÓCENOS
          </p>
          <h1 id="about-title">
            Detrás de cada antojo,
            <br />
            <span>hay una historia.</span>
          </h1>
          <p>
            Este espacio cuenta quiénes somos, qué nos inspira y por qué nos
            encanta compartir buenos momentos alrededor de la comida.
          </p>
          <span className="about-draft-note">
            Texto de ejemplo: sustituir por la presentación real del negocio.
          </span>
        </section>

        <section className="about-story section-wrap" aria-labelledby="story-title">
          <div className="about-story-marker" aria-hidden="true">HL</div>
          <div>
            <p className="eyebrow">NUESTRA HISTORIA</p>
            <h2 id="story-title">Una idea con mucho sabor</h2>
            <p>
              Hungry Lynx empezó con una idea sencilla: preparar comida que
              apetezca, compartirla con orgullo y hacer que cada visita se
              sienta especial. Lo que comenzó como un pequeño proyecto fue
              creciendo gracias a las ganas de probar, mejorar y crear algo
              propio.
            </p>
            <p className="about-draft-note">
              Historia ficticia para completar con el origen y los hitos reales
              de Hungry Lynx.
            </p>
          </div>
        </section>

        <section className="about-values section-wrap" aria-labelledby="values-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">LO QUE NOS MUEVE</p>
              <h2 id="values-title">Nuestra forma de hacerlo</h2>
            </div>
            <p className="section-intro">
              Tres ideas de ejemplo que podrás adaptar a la personalidad de tu
              negocio.
            </p>
          </div>
          <div className="about-value-grid">
            <article className="about-value-card">
              <span>01</span>
              <h3>Sabor que se recuerda</h3>
              <p>
                Combinaciones preparadas para convertir un antojo cualquiera en
                un momento para repetir.
              </p>
            </article>
            <article className="about-value-card">
              <span>02</span>
              <h3>Hecho con dedicación</h3>
              <p>
                Cuidamos cada detalle, desde la elección de los ingredientes
                hasta la forma de servir.
              </p>
            </article>
            <article className="about-value-card">
              <span>03</span>
              <h3>Para compartir</h3>
              <p>
                Creemos que la buena comida sabe aún mejor cuando se disfruta
                en buena compañía.
              </p>
            </article>
          </div>
        </section>

        <section className="about-cta section-wrap">
          <div>
            <p className="eyebrow">¿TE APETECE CONOCERNOS?</p>
            <h2>Descubre lo que estamos preparando.</h2>
          </div>
          <Link className="button button-primary" href="/#menu">
            Volver al inicio <span aria-hidden="true">↗</span>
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
