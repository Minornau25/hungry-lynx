import type { Metadata } from "next";
// import "./globals.css";

export const metadata: Metadata = {
  title: "Hungry Lynx | Productos, combos y mucho sabor",
  description: "Explora los productos y combos de Hungry Lynx",
  icons: {
    icon: './images/Logo.png', 
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
