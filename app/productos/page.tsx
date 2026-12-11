import Image from "next/image";
import Link from "next/link";
import products from "../product-data";
import SiteNavigation from "../site-navigation";
import { getWebsiteList } from "../lib/website-content";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Productos | Hungry Lynx",
  description:
    "Explora los productos de ejemplo de Hungry Lynx: comida, bebidas, coleccionables y más.",
};

function isWebsiteProduct(value: unknown): value is { id: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  return ["id", "category", "name", "description", "price", "icon"].every(
    (key) => typeof entry[key] === "string",
  );
}

export default async function ProductsPage() {
  const websiteProducts = await getWebsiteList("products", products, isWebsiteProduct);
  return (
    <>
      <SiteNavigation />

      <main>
        <section
          className="menu-section section-wrap"
          aria-labelledby="products-title"
        >
          <div className="section-heading">
            <div>
              <p className="eyebrow">CATÁLOGO HUNGRY LYNX</p>
              <h1 id="products-title">Nuestros productos</h1>
            </div>
            <p className="section-intro">
              Comida, bebidas, coleccionables y otros artículos para disfrutar
              y llevar contigo.
            </p>
          </div>

          <div className="menu-grid">
            {websiteProducts.map((product) => (
              <article className="menu-card" key={product.id}>
                <div className="menu-product-art">
                  {product.image ? (
                    <Image
                      src={product.image}
                      alt=""
                      fill
                      sizes="(max-width: 760px) 100vw, 33vw"
                      unoptimized
                    />
                  ) : (
                    <span aria-hidden="true">{product.icon}</span>
                  )}
                </div>
                <div className="menu-product-info">
                  <div className="menu-product-badges">
                    <span className="menu-product-category">
                      {product.category}
                    </span>
                    {product.rarity && (
                      <span
                        className={`menu-product-rarity rarity-${product.rarity.color}`}
                      >
                        {product.rarity.label}
                      </span>
                    )}
                  </div>
                  <div className="menu-product-heading">
                    <h2>{product.name}</h2>
                    <span className="menu-product-price">{product.price}</span>
                  </div>
                  <p>{product.description}</p>
                </div>
              </article>
            ))}
          </div>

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
