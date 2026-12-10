import { notFound } from "next/navigation";
import PortalHome from "../../portal-home";
import type { EmployeePortalSection } from "../../employee-workspace";

export const dynamic = "force-dynamic";

const routeSections = new Map<string, EmployeePortalSection>([
  ["documentos", "documents"],
  ["calculadora", "calculator"],
  ["convenios", "benefits"],
  ["nevera", "fridge"],
  ["rascas", "rascas"],
  ["fichajes", "timeclock"],
  ["sams-sapd", "sams-sapd"],
  ["administracion", "administration"],
]);

export default async function EmployeeSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ local?: string }>;
}) {
  const [{ section: path }, query] = await Promise.all([params, searchParams]);
  const section = routeSections.get(path);
  if (!section) notFound();

  return (
    <PortalHome
      role="employee"
      section={section}
      selectedLocationId={query.local}
    />
  );
}
