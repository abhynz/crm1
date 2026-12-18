import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { LeadDetailPanel } from "./components/LeadDetailPanel";
import { LeadProfileModal } from "./components/LeadProfileModal";
import type { Lead, LeadProfileData } from "./types";

interface Toast {
  message: string;
  error?: boolean;
}

interface LeadWorkspaceState {
  openDetail: (id: string) => void;
  openAdd: () => void;
  openProfile: (lead: Lead) => void;
  showToast: (message: string, error?: boolean) => void;
  registerOnLeadsMutated: (fn: () => void) => () => void;
  saveLeadProfile: (
    profileLead: Lead | null,
    data: LeadProfileData
  ) => Promise<Lead | void>;
}

const LeadWorkspaceContext = createContext<LeadWorkspaceState | null>(null);

export function useLeadWorkspace(): LeadWorkspaceState {
  const ctx = useContext(LeadWorkspaceContext);
  if (!ctx) {
    throw new Error("useLeadWorkspace must be used within LeadWorkspaceProvider");
  }
  return ctx;
}

interface ProviderProps {
  children: ReactNode;
  onSaveLead: (
    profileLead: Lead | null,
    data: LeadProfileData
  ) => Promise<Lead | void>;
}

export function LeadWorkspaceProvider({ children, onSaveLead }: ProviderProps) {
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLead, setProfileLead] = useState<Lead | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [mutateListeners] = useState(() => new Set<() => void>());

  const showToast = useCallback((message: string, error = false) => {
    setToast({ message, error });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const notifyMutated = useCallback(() => {
    mutateListeners.forEach((fn) => fn());
  }, [mutateListeners]);

  const registerOnLeadsMutated = useCallback(
    (fn: () => void) => {
      mutateListeners.add(fn);
      return () => mutateListeners.delete(fn);
    },
    [mutateListeners]
  );

  const openDetail = useCallback((id: string) => setDetailLeadId(id), []);
  const openAdd = useCallback(() => {
    setProfileLead(null);
    setProfileOpen(true);
  }, []);
  const openProfile = useCallback((lead: Lead) => {
    setProfileLead(lead);
    setProfileOpen(true);
  }, []);

  const saveLeadProfile = useCallback(
    async (lead: Lead | null, data: LeadProfileData) => {
      const result = await onSaveLead(lead, data);
      notifyMutated();
      return result;
    },
    [onSaveLead, notifyMutated]
  );

  async function handleProfileSave(data: LeadProfileData) {
    await onSaveLead(profileLead, data);
    showToast(profileLead ? "Contact updated." : "Lead created.");
    notifyMutated();
  }

  const value = useMemo(
    () => ({
      openDetail,
      openAdd,
      openProfile,
      showToast,
      registerOnLeadsMutated,
      saveLeadProfile,
    }),
    [
      openDetail,
      openAdd,
      openProfile,
      showToast,
      registerOnLeadsMutated,
      saveLeadProfile,
    ]
  );

  return (
    <LeadWorkspaceContext.Provider value={value}>
      {children}
      <LeadDetailPanel
        leadId={detailLeadId}
        onClose={() => setDetailLeadId(null)}
        onUpdated={notifyMutated}
        onEditProfile={openProfile}
      />
      <LeadProfileModal
        open={profileOpen}
        lead={profileLead}
        onClose={() => setProfileOpen(false)}
        onSave={handleProfileSave}
      />
      {toast && (
        <div className={`toast${toast.error ? " error" : ""}`} role="status">
          {toast.message}
        </div>
      )}
    </LeadWorkspaceContext.Provider>
  );
}