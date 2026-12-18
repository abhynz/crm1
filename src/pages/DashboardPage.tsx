import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLeadWorkspace } from "../LeadWorkspace";
import { TodayActions } from "../components/TodayActions";

export function DashboardPage() {
  const { openDetail, registerOnLeadsMutated } = useLeadWorkspace();
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(
    () =>
      registerOnLeadsMutated((event) => {
        if (event.kind === "reload") {
          setRefreshKey((k) => k + 1);
        }
      }),
    [registerOnLeadsMutated]
  );

  return (
    <>
      <TodayActions refreshKey={refreshKey} onOpenLead={openDetail} />
      <p className="section-hint dashboard-leads-link">
        Need the full list?{" "}
        <Link to="/leads" className="text-link">
          Open all leads →
        </Link>
      </p>
    </>
  );
}