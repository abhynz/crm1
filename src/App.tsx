import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import { LoginPage } from "./components/LoginPage";
import { AppLayout } from "./components/AppLayout";
import { LeadWorkspaceProvider } from "./LeadWorkspace";
import { DashboardPage } from "./pages/DashboardPage";
import { AllLeadsPage } from "./pages/AllLeadsPage";
import * as api from "./api";
import type { Lead, LeadProfileData } from "./types";

async function saveLeadProfile(
  profileLead: Lead | null,
  data: LeadProfileData
): Promise<Lead> {
  if (profileLead) {
    return api.updateLeadProfile(profileLead.id, data);
  }
  return api.createLead(data);
}

function AuthenticatedRoutes() {
  return (
    <LeadWorkspaceProvider onSaveLead={saveLeadProfile}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="leads" element={<AllLeadsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </LeadWorkspaceProvider>
  );
}

export default function App() {
  const { loading: authLoading, authenticated } = useAuth();

  if (authLoading) {
    return (
      <div className="app app-centered">
        <p className="loading">Loading…</p>
      </div>
    );
  }

  if (!authenticated) {
    return <LoginPage />;
  }

  return (
    <BrowserRouter>
      <AuthenticatedRoutes />
    </BrowserRouter>
  );
}