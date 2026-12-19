import { useCallback, useEffect, useMemo, useState } from "react";
import * as api from "../api";
import { formatCallbackWhen, formatDateShort } from "../datetime";
import { LeadFilters } from "../components/LeadFilters";
import { useLeadWorkspace } from "../LeadWorkspace";
import type { LeadListFilters } from "../types";
import {
  DEFAULT_FILTERS,
  isCallbackOverdue,
  LEAD_SOURCES,
  LEAD_SOURCE_LABELS,
  normalizeLeadSource,
  statusBadgeClass,
  statusLabel,
  truncateNotes,
  type LeadSource,
} from "../types";

export function AllLeadsPage() {
  const { openDetail, openAdd, showToast, registerOnLeadsMutated } =
    useLeadWorkspace();
  const [filters, setFilters] = useState<LeadListFilters>(DEFAULT_FILTERS);
  const [filtersDebounced, setFiltersDebounced] =
    useState<LeadListFilters>(DEFAULT_FILTERS);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setFiltersDebounced(filters), 300);
    return () => clearTimeout(t);
  }, [filters]);

  const load = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) setLoading(true);
      try {
        const data = await api.fetchLeads(filtersDebounced);
        setLeads(data);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Failed to load leads.",
          true
        );
      } finally {
        if (!options?.silent) setLoading(false);
      }
    },
    [filtersDebounced, showToast]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(
    () =>
      registerOnLeadsMutated((event) => {
        if (event.kind === "upsert") {
          const saved = event.lead;
          setLeads((prev) => {
            const idx = prev.findIndex((l) => l.id === saved.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = { ...next[idx], ...saved };
              return next;
            }
            return [saved, ...prev];
          });
          return;
        }
        if (event.kind === "delete") {
          setLeads((prev) => prev.filter((l) => l.id !== event.id));
          return;
        }
        void load({ silent: true });
      }),
    [registerOnLeadsMutated, load]
  );

  const stats = useMemo(() => {
    let overdue = 0;
    for (const l of leads) {
      if (isCallbackOverdue(l)) overdue += 1;
    }
    return { total: leads.length, overdue };
  }, [leads]);

  const hasFilterActive =
    filtersDebounced.status ||
    filtersDebounced.source ||
    filtersDebounced.callbackDue ||
    filtersDebounced.callbackFrom ||
    filtersDebounced.callbackTo ||
    filtersDebounced.createdFrom ||
    filtersDebounced.createdTo ||
    filtersDebounced.approachedFrom ||
    filtersDebounced.approachedTo ||
    filtersDebounced.search;

  return (
    <>
      <div className="page-heading">
        <h2>All leads</h2>
        <p className="section-hint">Central repository — everyone sees the same list.</p>
      </div>

      <div className="search-wrap search-wrap-page">
        <span className="search-icon" aria-hidden>
          ⌕
        </span>
        <input
          type="search"
          placeholder="Search name, email, clinic…"
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          aria-label="Search leads"
        />
      </div>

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

      <div className="quick-filters source-filters" role="group" aria-label="Source">
        <span className="filter-group-label">Source</span>
        <button
          type="button"
          className={`chip${!filters.source ? " chip-active" : ""}`}
          onClick={() => setFilters({ ...filters, source: "" })}
        >
          All
        </button>
        {LEAD_SOURCES.map((value) => (
          <button
            key={value}
            type="button"
            className={`chip${filters.source === value ? " chip-active" : ""}`}
            onClick={() =>
              setFilters({
                ...filters,
                source: filters.source === value ? "" : value,
              })
            }
          >
            {LEAD_SOURCE_LABELS[value]}
          </button>
        ))}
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
                  <th>Source</th>
                  <th>Notes</th>
                  <th>Callback</th>
                  <th>Follow-ups</th>
                  <th>Added by</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => {
                  const overdue = isCallbackOverdue(lead);
                  return (
                    <tr
                      key={lead.id}
                      className={`row-clickable${overdue ? " row-overdue" : ""}`}
                      onClick={() => openDetail(lead.id)}
                    >
                      <td className="cell-name">{lead.name}</td>
                      <td className="cell-muted">{lead.company || "—"}</td>
                      <td className="cell-muted">{lead.phone || "—"}</td>
                      <td>
                        <span className={`badge ${statusBadgeClass(lead.status)}`}>
                          {statusLabel(lead.status)}
                        </span>
                      </td>
                      <td className="cell-muted">
                        {
                          LEAD_SOURCE_LABELS[
                            normalizeLeadSource(lead.source) as LeadSource
                          ]
                        }
                      </td>
                      <td
                        className="cell-muted cell-notes"
                        title={lead.notes.trim() || undefined}
                      >
                        {truncateNotes(lead.notes) || "—"}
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="table-hint">Click a row to open history and log outreach.</p>
    </>
  );
}