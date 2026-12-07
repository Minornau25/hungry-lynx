import Image from "next/image";
import Link from "next/link";
import logo from "../../images/Logo.png";
import SiteNavigation from "../site-navigation";

export const metadata = {
  title: "Sobre nosotros | Hungry Lynx",
  description:
    "Conoce Hungry Lynx: una tienda de conveniencia 24/7 en Little Soul, Los Santos.",
};

export default function AboutPage() {
  return (
    <>
      <SiteNavigation />

      <main className="about-page">
        <section className="about-hero content-width" aria-labelledby="about-title">
          <p className="eyebrow">
            <span className="eyebrow-mark" aria-hidden="true">✦</span>
            CONÓCENOS
          </p>
          <h1 id="about-title">
            Siempre hay algo
            <br />
            <span>esperándote.</span>
          </h1>
          <p>
            Somos Hungry Lynx, una tienda de conveniencia abierta las 24 horas
            en Little Soul, Los Santos. Un lugar para encontrar lo que buscas,
            a cualquier hora del día o de la noche.
          </p>
        </section>

        <section className="about-story section-wrap" aria-labelledby="story-title">
          <div className="about-story-logo">
            <Image
              src={logo}
              alt="Logo de Hungry Lynx"
              fill
              sizes="(max-width: 520px) 96px, (max-width: 760px) 110px, 180px"
            />
          </div>
          <div>
            <p className="eyebrow">NUESTRA HISTORIA</p>
            <h2 id="story-title">Una tienda con identidad propia</h2>
            <p>
              Hungry Lynx nace para ofrecer una experiencia distinta: una
              tienda de conveniencia con una identidad moderna, urbana y
              juvenil, reconocible por su lince y su lema «24/7 · OPEN ALL
              NIGHT». Nuestra propuesta reúne comida, bebidas y otros
              productos para acompañarte cuando más los necesitas. Queremos
              crecer de forma sostenible y convertirnos en un punto de
              referencia en Little Soul.
            </p>
          </div>
        </section>

        <section className="about-values section-wrap" aria-labelledby="values-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">LO QUE NOS MUEVE</p>
              <h2 id="values-title">Nuestra forma de hacerlo</h2>
            </div>
          </div>
          <div className="about-value-grid">
            <article className="about-value-card">
              <span>01</span>
              <h3>Siempre disponibles</h3>
              <p>
                Estamos abiertos las 24 horas para que encuentres una opción
                conveniente de día y de noche.
              </p>
            </article>
            <article className="about-value-card">
              <span>02</span>
              <h3>Una atención cercana</h3>
              <p>
                Apostamos por un equipo preparado y amable, y por hacer que
                cada visita sea una buena experiencia.
              </p>
            </article>
            <article className="about-value-card">
              <span>03</span>
              <h3>Una comunidad activa</h3>
              <p>
                Queremos conectar con nuestros clientes mediante novedades,
                promociones, eventos y colaboraciones.
              </p>
            </article>
          </div>
        </section>

        <section className="about-cta section-wrap">
          <div>
            <p className="eyebrow">24/7 · OPEN ALL NIGHT</p>
            <h2>Hungry Lynx te espera en Little Soul.</h2>
          </div>
          <Link className="button button-primary" href="/productos">
            Explorar productos <span aria-hidden="true">↗</span>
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
