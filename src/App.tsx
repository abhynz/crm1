import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
} from "react";
import * as api from "./api";
import { formatCallbackWhen, formatDateShort } from "./datetime";
import { LeadDetailPanel } from "./components/LeadDetailPanel";
import { LeadFilters } from "./components/LeadFilters";
import { LeadProfileModal } from "./components/LeadProfileModal";
import { useAuth } from "./auth";
import { LoginPage } from "./components/LoginPage";
import { ThemeSwitcher } from "./components/ThemeSwitcher";
import { TodayActions } from "./components/TodayActions";
import { UsersPanel } from "./components/UsersPanel";
import type { Lead, LeadListFilters, LeadProfileData } from "./types";
import {
  canDeleteLead,
  DEFAULT_FILTERS,
  isCallbackOverdue,
  phoneTelUri,
  statusBadgeClass,
  statusLabel,
} from "./types";

export default function App() {
  const {
    loading: authLoading,
    authenticated,
    logout,
    username,
    isAdmin,
  } = useAuth();
  const [usersOpen, setUsersOpen] = useState(false);
  const [filters, setFilters] = useState<LeadListFilters>(DEFAULT_FILTERS);
  const [filtersDebounced, setFiltersDebounced] =
    useState<LeadListFilters>(DEFAULT_FILTERS);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLead, setProfileLead] = useState<Lead | null>(null);
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(
    null
  );

  useEffect(() => {
    const t = setTimeout(() => setFiltersDebounced(filters), 300);
    return () => clearTimeout(t);
  }, [filters]);

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.fetchLeads(filtersDebounced);
      setLeads(data);
      bumpRefresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to load leads.",
        true
      );
    } finally {
      setLoading(false);
    }
  }, [filtersDebounced]);

  useEffect(() => {
    load();
  }, [load]);

  function showToast(message: string, error = false) {
    setToast({ message, error });
    setTimeout(() => setToast(null), 4000);
  }

  const stats = useMemo(() => {
    let overdue = 0;
    for (const l of leads) {
      if (isCallbackOverdue(l)) overdue += 1;
    }
    return { total: leads.length, overdue };
  }, [leads]);

  function openAdd() {
    setProfileLead(null);
    setProfileOpen(true);
  }

  function openProfile(lead: Lead) {
    setProfileLead(lead);
    setProfileOpen(true);
  }

  function openDetail(id: string) {
    setDetailLeadId(id);
  }

  async function handleProfileSave(data: LeadProfileData) {
    if (profileLead) {
      const updated = await api.updateLeadProfile(profileLead.id, data);
      showToast("Contact updated.");
      setLeads((prev) =>
        prev.map((l) => (l.id === updated.id ? { ...l, ...updated } : l))
      );
      bumpRefresh();
    } else {
      const created = await api.createLead(data);
      showToast("Lead created.");
      setLeads((prev) => [created, ...prev]);
      setDetailLeadId(created.id);
      bumpRefresh();
    }
  }

  async function handleQuickFollowUp(e: MouseEvent, lead: Lead) {
    e.stopPropagation();
    try {
      await api.logFollowUp(lead.id);
      showToast(`Follow-up logged for ${lead.name}.`);
      await load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to log follow-up.",
        true
      );
    }
  }

  async function handleDelete(e: MouseEvent, lead: Lead) {
    e.stopPropagation();
    if (
      !window.confirm(
        `Delete lead "${lead.name}"? This cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await api.deleteLead(lead.id);
      if (detailLeadId === lead.id) setDetailLeadId(null);
      showToast("Lead deleted.");
      await load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete.",
        true
      );
    }
  }

  const hasFilterActive =
    filtersDebounced.status ||
    filtersDebounced.callbackDue ||
    filtersDebounced.callbackFrom ||
    filtersDebounced.callbackTo ||
    filtersDebounced.createdFrom ||
    filtersDebounced.createdTo ||
    filtersDebounced.approachedFrom ||
    filtersDebounced.approachedTo ||
    filtersDebounced.search;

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
    <div className="app">
      <header className="header">
        <div>
          <h1>CH CRM</h1>
          <p>Clinic outreach pipeline — track calls, WhatsApp, demos, and closures.</p>
        </div>
        <div className="toolbar">
          <ThemeSwitcher />
          <div className="search-wrap">
            <span className="search-icon" aria-hidden>
              ⌕
            </span>
            <input
              type="search"
              placeholder="Search name, email, clinic…"
              value={filters.search}
              onChange={(e) =>
                setFilters({ ...filters, search: e.target.value })
              }
              aria-label="Search leads"
            />
          </div>
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            + Add lead
          </button>
          {isAdmin && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setUsersOpen(true)}
            >
              Users
            </button>
          )}
          <span className="user-chip" title="Signed in">
            {username}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => logout()}
          >
            Sign out
          </button>
        </div>
      </header>

      <TodayActions
        refreshKey={refreshKey}
        onOpenLead={openDetail}
      />

      <div className="stats">
        <div className="stat">
          <div className="stat-value">{stats.total}</div>
          <div className="stat-label">In view</div>
        </div>
        <div className="stat stat-warn">
          <div className="stat-value">{stats.overdue}</div>
          <div className="stat-label">Overdue callback</div>
        </div>
      </div>

      <LeadFilters filters={filters} onChange={setFilters} />

      <div className="leads-toolbar">
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          + Add lead
        </button>
      </div>

      <div className="card">
        {loading ? (
          <p className="loading">Loading leads…</p>
        ) : leads.length === 0 ? (
          <div className="empty">
            <strong>No leads found</strong>
            {hasFilterActive
              ? "Try changing filters or search."
              : "Add your first lead to get started."}
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Clinic</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>Callback</th>
                  <th>Follow-ups</th>
                  <th>Added by</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => {
                  const tel = phoneTelUri(lead.phone);
                  const overdue = isCallbackOverdue(lead);
                  return (
                    <tr
                      key={lead.id}
                      className={`row-clickable${overdue ? " row-overdue" : ""}`}
                      onClick={() => openDetail(lead.id)}
                    >
                      <td className="cell-name">{lead.name}</td>
                      <td className="cell-muted">{lead.company || "—"}</td>
                      <td className="cell-muted" onClick={(e) => e.stopPropagation()}>
                        {tel ? (
                          <a className="phone-link" href={tel}>
                            {lead.phone}
                          </a>
                        ) : (
                          lead.phone || "—"
                        )}
                      </td>
                      <td>
                        <span className={`badge ${statusBadgeClass(lead.status)}`}>
                          {statusLabel(lead.status)}
                        </span>
                      </td>
                      <td
                        className={`cell-muted${overdue ? " cell-overdue" : ""}`}
                        title={
                          lead.lastFollowUpAt
                            ? `Last follow-up: ${formatDateShort(lead.lastFollowUpAt)}`
                            : undefined
                        }
                      >
                        {formatCallbackWhen(lead.callbackAt)}
                      </td>
                      <td className="cell-followups">
                        <span className="followup-count">{lead.followUpCount}</span>
                      </td>
                      <td className="cell-muted">{lead.createdBy || "—"}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="actions">
                          {tel && (
                            <a className="btn btn-primary btn-icon call-btn" href={tel}>
                              Call
                            </a>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            title="Log follow-up"
                            onClick={(e) => handleQuickFollowUp(e, lead)}
                          >
                            + F/U
                          </button>
                          {canDeleteLead(lead, { username, isAdmin }) && (
                            <button
                              type="button"
                              className="btn btn-danger"
                              onClick={(e) => handleDelete(e, lead)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="table-hint">Click a row to open history and log outreach.</p>

      <LeadDetailPanel
        leadId={detailLeadId}
        onClose={() => setDetailLeadId(null)}
        onUpdated={() => {
          load();
        }}
        onEditProfile={(lead) => {
          openProfile(lead);
        }}
      />

      <LeadProfileModal
        open={profileOpen}
        lead={profileLead}
        onClose={() => setProfileOpen(false)}
        onSave={handleProfileSave}
      />

      <UsersPanel open={usersOpen} onClose={() => setUsersOpen(false)} />

      {toast && (
        <div className={`toast${toast.error ? " error" : ""}`} role="status">
          {toast.message}
        </div>
      )}
    </div>
  );
}