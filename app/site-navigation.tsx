"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const navigationLinks = [
  { label: "Productos", href: "/productos" },
  { label: "Combos", href: "/combos" },
  { label: "Anuncios", href: "/anuncios" },
  { label: "Eventos", href: "/eventos" },
  { label: "Sugerencias", href: "/sugerencias" },
  { label: "Convenios", href: "/convenios" },
  { label: "Sobre nosotros", href: "/sobre-nosotros" },
];

export default function SiteNavigation() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isOpen]);

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="wordmark" href="/" aria-label="Hungry Lynx, inicio">
          HUNGRY <span>LYNX</span>
        </Link>
        <div className={`site-navigation${isOpen ? " is-open" : ""}`}>
          <Link className="button button-primary header-login" href="/iniciar-sesion">
            Iniciar sesión
          </Link>
          <button
            className="menu-toggle"
            type="button"
            aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={isOpen}
            aria-controls="site-navigation-menu"
            onClick={() => setIsOpen((open) => !open)}
          >
            <span className="menu-toggle-lines" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
          <nav
            className="main-nav"
            id="site-navigation-menu"
            aria-label="Navegación principal"
            aria-hidden={!isOpen}
            inert={!isOpen}
          >
            <p className="navigation-label">EXPLORA HUNGRY LYNX</p>
            {navigationLinks.map((link) => (
              <Link
                href={link.href}
                key={link.href}
                onClick={() => setIsOpen(false)}
              >
                {link.label}
                <span aria-hidden="true">↗</span>
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}
