import Image from "next/image";
import Link from "next/link";
import ContactForm from "../contact-form";
import partners from "../partner-data";
import SiteNavigation from "../site-navigation";
import { getWebsiteList } from "../lib/website-content";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Convenios | Hungry Lynx",
  description:
    "Conoce los convenios vigentes de Hungry Lynx y las posibilidades de colaboración.",
};

const benefits = [
  {
    number: "01",
    title: "10% de descuento",
    description: "Comida y bebida con un descuento exclusivo del 10%.",
  },
  {
    number: "02",
    title: "Entrega gratuita",
    description: "Delivery gratuito para facilitar pedidos a los locales asociados.",
  },
  {
    number: "03",
    title: "Colaboración en eventos",
    description: "Posibilidad de organizar actividades y promociones conjuntas.",
  },
  {
    number: "04",
    title: "Pedidos grandes",
    description: "Pedidos especiales y condiciones adaptadas para el local.",
  },
];

function isWebsitePartner(value: unknown): value is { id: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  return ["id", "name", "validFrom", "initials"].every(
    (key) => typeof entry[key] === "string",
  ) && typeof entry.active === "boolean";
}

export default async function AgreementsPage() {
  const websitePartners = await getWebsiteList("partners", partners, isWebsitePartner);
  return (
    <>
      <SiteNavigation />

      <main>
        <section
          className="agreements-hero content-width"
          aria-labelledby="agreements-title"
        >
          <p className="eyebrow">
            <span className="eyebrow-mark" aria-hidden="true">✦</span>
            CONVENIOS HUNGRY LYNX
          </p>
          <h1 id="agreements-title">
            Colaboramos para
            <br />
            <span>llegar más lejos.</span>
          </h1>
          <p>
            Nuestros convenios permiten que comercios y locales disfruten de
            beneficios especiales y trabajen con nosotros de forma conjunta.
          </p>
        </section>

        <section
          className="agreements-partners section-wrap"
          aria-labelledby="partners-title"
        >
          <div className="section-heading">
            <div>
              <p className="eyebrow">NUESTROS CONVENIOS</p>
              <h2 id="partners-title">Locales asociados</h2>
            </div>
          </div>

          <div className="agreements-grid">
            {websitePartners.map((partner) => (
              <article className="agreement-card" key={partner.id}>
                <div className="agreement-logo" aria-label={`Logo de ${partner.name}`}>
                  {partner.image ? (
                    <Image
                      src={partner.image}
                      alt={`Logo de ${partner.name}`}
                      fill
                      sizes="92px"
                      unoptimized
                    />
                  ) : (
                    <span aria-hidden="true">{partner.initials}</span>
                  )}
                </div>
                <div className="agreement-info">
                  <p
                    className={`agreement-status ${partner.active ? "agreement-status-active" : "agreement-status-inactive"}`}
                  >
                    {partner.active ? "Convenio activo" : "Convenio no activo"}
                  </p>
                  <h3>{partner.name}</h3>
                  <p>
                    <span>Vigente desde:</span> {partner.validFrom}
                  </p>
                  {partner.benefit && <p>{partner.benefit}</p>}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section
          className="agreements-benefits section-wrap"
          aria-labelledby="benefits-title"
        >
          <div className="section-heading">
            <div>
              <p className="eyebrow">QUÉ OFRECEMOS</p>
              <h2 id="benefits-title">Beneficios para tu local</h2>
            </div>
          </div>

          <div className="agreement-benefit-grid">
            {benefits.map((benefit) => (
              <article className="agreement-benefit-card" key={benefit.number}>
                <span>{benefit.number}</span>
                <h3>{benefit.title}</h3>
                <p>{benefit.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="agreements-contact contact-section section-wrap"
          id="convenio"
          aria-labelledby="contact-agreement-title"
        >
          <div>
            <p className="eyebrow">¿TIENES UN LOCAL?</p>
            <h2 id="contact-agreement-title">Hagamos un convenio.</h2>
            <p>
              Cuéntanos dónde está tu local y qué tipo de colaboración tienes
              en mente. Estudiaremos una propuesta adaptada a ambas partes.
            </p>
          </div>
          <ContactForm mode="agreement" />
        </section>

        <div className="agreements-back section-wrap">
          <Link className="products-back-link" href="/#menu">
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
