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

export type LeadsSyncEvent =
  | { kind: "upsert"; lead: Lead }
  | { kind: "delete"; id: string }
  | { kind: "reload" };

interface LeadWorkspaceState {
  openDetail: (id: string) => void;
  openAdd: () => void;
  openProfile: (lead: Lead) => void;
  showToast: (message: string, error?: boolean) => void;
  registerOnLeadsMutated: (fn: (event: LeadsSyncEvent) => void) => () => void;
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
  ) => Promise<Lead>;
}

export function LeadWorkspaceProvider({ children, onSaveLead }: ProviderProps) {
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLead, setProfileLead] = useState<Lead | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [mutateListeners] = useState(
    () => new Set<(event: LeadsSyncEvent) => void>()
  );

  const showToast = useCallback((message: string, error = false) => {
    setToast({ message, error });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const emitSync = useCallback(
    (event: LeadsSyncEvent) => {
      mutateListeners.forEach((fn) => fn(event));
    },
    [mutateListeners]
  );

  const registerOnLeadsMutated = useCallback(
    (fn: (event: LeadsSyncEvent) => void) => {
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
      emitSync({ kind: "upsert", lead: result });
      return result;
    },
    [onSaveLead, emitSync]
  );

  async function handleProfileSave(data: LeadProfileData) {
    const saved = await onSaveLead(profileLead, data);
    emitSync({ kind: "upsert", lead: saved });
    showToast(profileLead ? "Contact updated." : "Lead created.");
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
        onDeleted={(id) => emitSync({ kind: "delete", id })}
        onUpdated={() => emitSync({ kind: "reload" })}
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