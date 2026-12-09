import PortalHome from "../portal-home";

export const dynamic = "force-dynamic";

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ local?: string }>;
}) {
  const params = await searchParams;
  return <PortalHome role="employee" selectedLocationId={params.local} />;
}
