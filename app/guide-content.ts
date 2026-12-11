export type GuideBlock =
  | { id: string; type: "heading"; text: string; level: 2 | 3 }
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "list"; items: string[] }
  | { id: string; type: "image"; url: string; alt: string }
  | { id: string; type: "link"; text: string; url: string };

export type Guide = {
  id: string;
  title: string;
  published: boolean;
  blocks: GuideBlock[];
};

const guideIdPattern = /^[a-z0-9][a-z0-9_-]{0,80}$/i;
const maxTextLength = 10_000;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isSafeGuideUrl(value: unknown, allowMailto = true): value is string {
  if (typeof value !== "string" || !value.trim() || value.length > 2048 ||
    /[\u0000-\u001f\u007f\\]/.test(value)) {
    return false;
  }

  if (value.startsWith("/") && !value.startsWith("//")) return true;

  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return true;
    return allowMailto && url.protocol === "mailto:" && Boolean(url.pathname);
  } catch {
    return false;
  }
}

export function isGuideBlock(value: unknown): value is GuideBlock {
  if (!isRecord(value) || typeof value.id !== "string" ||
    !guideIdPattern.test(value.id) || typeof value.type !== "string") {
    return false;
  }

  if (value.type === "heading") {
    return typeof value.text === "string" && value.text.trim().length > 0 &&
      value.text.length <= maxTextLength && (value.level === 2 || value.level === 3);
  }
  if (value.type === "paragraph") {
    return typeof value.text === "string" && value.text.length <= maxTextLength;
  }
  if (value.type === "list") {
    return Array.isArray(value.items) && value.items.length <= 200 &&
      value.items.every((item) => typeof item === "string" && item.length <= 1_000);
  }
  if (value.type === "image") {
    return isSafeGuideUrl(value.url, false) &&
      typeof value.alt === "string" && value.alt.length <= 1_000;
  }
  if (value.type === "link") {
    return typeof value.text === "string" && value.text.length <= 1_000 &&
      isSafeGuideUrl(value.url);
  }

  return false;
}

export function isGuide(value: unknown): value is Guide {
  if (!isRecord(value) || typeof value.id !== "string" ||
    !guideIdPattern.test(value.id) ||
    typeof value.title !== "string" || !value.title.trim() ||
    value.title.length > 200 || typeof value.published !== "boolean" ||
    !Array.isArray(value.blocks) || value.blocks.length > 200) {
    return false;
  }

  const blockIds = new Set<string>();
  return value.blocks.every((block) => {
    if (!isGuideBlock(block) || blockIds.has(block.id)) return false;
    blockIds.add(block.id);
    return true;
  });
}

export function isGuideList(value: unknown): value is Guide[] {
  if (!Array.isArray(value) || value.length > 100) return false;
  const ids = new Set<string>();
  return value.every((guide) => {
    if (!isGuide(guide) || ids.has(guide.id)) return false;
    ids.add(guide.id);
    return true;
  });
}

function block(id: string, type: GuideBlock["type"], text: string): GuideBlock {
  if (type === "heading") return { id, type, text, level: 2 };
  if (type === "paragraph") return { id, type, text };
  if (type === "list") return { id, type, items: text.split("\n") };
  if (type === "image") return { id, type, url: "", alt: text };
  return { id, type, text, url: "" };
}

export const initialGuides: Guide[] = [
  {
    id: "internal-policy",
    title: "Normativa interna",
    published: false,
    blocks: [
      block("internal-heading-1", "heading", "Convivencia y trabajo en equipo"),
      block("internal-paragraph-1", "paragraph", "Borrador inicial: adapta estas pautas a los procedimientos aprobados de Hungry Lynx antes de publicar la guía."),
      block("internal-list-1", "list", "Trata con respeto a compañeros y clientes.\nSigue las indicaciones de la persona responsable del turno.\nMantén ordenadas las zonas de trabajo y comunica cualquier incidencia."),
      block("internal-heading-2", "heading", "Asistencia y comunicación"),
      block("internal-paragraph-2", "paragraph", "Comunica retrasos, ausencias o cambios de disponibilidad por el canal establecido por el equipo. Para dudas sobre permisos o condiciones laborales, consulta a la persona responsable."),
    ],
  },
  {
    id: "chamber-rules",
    title: "Normativa de la Cámara de Comercio",
    published: false,
    blocks: [
      block("chamber-heading-1", "heading", "Información oficial vigente"),
      block("chamber-paragraph-1", "paragraph", "Este espacio está reservado para las normas oficiales aplicables al establecimiento. Añade aquí la fuente y la versión vigente que haya verificado la dirección; este texto inicial no sustituye al reglamento oficial."),
      block("chamber-list-1", "list", "Confirma la fecha y el ámbito de aplicación del documento oficial.\nIncluye un enlace o imagen del material de referencia autorizado.\nConsulta a la persona responsable si una norma no está clara."),
    ],
  },
  {
    id: "employee-guide",
    title: "Guía de empleados",
    published: false,
    blocks: [
      block("employee-heading-1", "heading", "Antes y durante el turno"),
      block("employee-paragraph-1", "paragraph", "Borrador inicial: completa esta guía con los canales, horarios y procedimientos propios del equipo antes de publicarla."),
      block("employee-list-1", "list", "Revisa las indicaciones del turno y pregunta si necesitas aclaraciones.\nRegistra tu entrada y salida mediante el sistema indicado.\nMantén tus credenciales y los datos de clientes en privado."),
      block("employee-heading-2", "heading", "Ayuda y avisos"),
      block("employee-paragraph-2", "paragraph", "Comunica incidencias de seguridad, equipamiento o servicio a la persona responsable. Para consultas de nómina, permisos o asuntos personales, utiliza el canal interno correspondiente."),
    ],
  },
  {
    id: "kitchen-products",
    title: "Guía de cocina y productos",
    published: false,
    blocks: [
      block("kitchen-heading-1", "heading", "Higiene y preparación"),
      block("kitchen-paragraph-1", "paragraph", "Aplica los procedimientos de higiene y seguridad alimentaria aprobados para el local. Ante una duda sobre conservación, preparación o alérgenos, detén la tarea y consulta a la persona responsable."),
      block("kitchen-list-1", "list", "Lávate las manos y mantén limpias las superficies y utensilios.\nEvita la contaminación cruzada y sigue la información de alérgenos autorizada.\nComprueba las etiquetas y fichas de producto antes de preparar un pedido."),
      block("kitchen-heading-2", "heading", "Información de productos"),
      block("kitchen-paragraph-2", "paragraph", "Usa únicamente recetas, porciones y especificaciones vigentes facilitadas por la dirección. No sustituyas ingredientes ni comuniques información sobre alérgenos que no hayas confirmado."),
    ],
  },
];
