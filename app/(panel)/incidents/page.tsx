import { IncidentList } from "@/components/incident-list";
import { Card, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/current-user";
import { listIncidents } from "@/lib/status";

export const metadata = { title: "Olaylar" };

export default async function IncidentsPage() {
  await requireAdmin();
  return (
    <>
      <PageHead title="Olaylar">Projelerin çalışmadığı ve yedeğin alınamadığı zamanlar.</PageHead>
      <Card title="Son 50 olay"><IncidentList incidents={await listIncidents()} /></Card>
    </>
  );
}
