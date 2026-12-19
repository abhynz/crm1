import { useState } from "react";
import { yesterdayString, todayString } from "../dateFilters";
import type { LeadListFilters, LeadSource, LeadStatus } from "../types";
import {
  LEAD_SOURCES,
  LEAD_SOURCE_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
} from "../types";

interface Props {
  filters: LeadListFilters;
  onChange: (next: LeadListFilters) => void;
}

type QuickPreset = {
  id: string;
  label: string;
  patch: (filters: LeadListFilters) => LeadListFilters;
  isActive: (filters: LeadListFilters) => boolean;
};

const QUICK_PRESETS: QuickPreset[] = [
  {
    id: "added_yesterday",
    label: "Added yesterday",
    patch: (f) => {
      const day = yesterdayString();
      return {
        ...f,
        createdFrom: day,
        createdTo: day,
        approachedFrom: "",
        approachedTo: "",
        callbackDue: "",
      };
    },
    isActive: (f) =>
      f.createdFrom === yesterdayString() &&
      f.createdTo === yesterdayString() &&
      !f.approachedFrom &&
      !f.approachedTo,
  },
  {
    id: "approached_yesterday",
    label: "Approached yesterday",
    patch: (f) => {
      const day = yesterdayString();
      return {
        ...f,
        approachedFrom: day,
        approachedTo: day,
        createdFrom: "",
        createdTo: "",
        callbackDue: "",
      };
    },
    isActive: (f) =>
      f.approachedFrom === yesterdayString() &&
      f.approachedTo === yesterdayString() &&
      !f.createdFrom &&
      !f.createdTo,
  },
  {
    id: "added_today",
    label: "Added today",
    patch: (f) => {
      const day = todayString();
      return {
        ...f,
        createdFrom: day,
        createdTo: day,
        approachedFrom: "",
        approachedTo: "",
        callbackDue: "",
      };
    },
    isActive: (f) =>
      f.createdFrom === todayString() &&
      f.createdTo === todayString() &&
      !f.approachedFrom &&
      !f.approachedTo,
  },
  {
    id: "approached_today",
    label: "Approached today",
    patch: (f) => {
      const day = todayString();
      return {
        ...f,
        approachedFrom: day,
        approachedTo: day,
        createdFrom: "",
        createdTo: "",
        callbackDue: "",
      };
    },
    isActive: (f) =>
      f.approachedFrom === todayString() &&
      f.approachedTo === todayString() &&
      !f.createdFrom &&
      !f.createdTo,
  },
  {
    id: "overdue",
    label: "Overdue callbacks",
    patch: (f) => ({
      ...f,
      callbackDue: "overdue",
      status: "",
      callbackFrom: "",
      callbackTo: "",
      createdFrom: "",
      createdTo: "",
      approachedFrom: "",
      approachedTo: "",
      sortByCallback: true,
    }),
    isActive: (f) =>
      f.callbackDue === "overdue" &&
      !f.status &&
      !f.createdFrom &&
      !f.approachedFrom,
  },
  {
    id: "today",
    label: "Call back today",
    patch: (f) => ({
      ...f,
      callbackDue: "today",
      status: "",
      callbackFrom: "",
      callbackTo: "",
      createdFrom: "",
      createdTo: "",
      approachedFrom: "",
      approachedTo: "",
      sortByCallback: true,
    }),
    isActive: (f) => f.callbackDue === "today" && !f.createdFrom && !f.approachedFrom,
  },
  {
    id: "callback_status",
    label: "Callback requested",
    patch: (f) => ({
      ...f,
      status: "callback_requested",
      callbackDue: "",
      sortByCallback: true,
    }),
    isActive: (f) => f.status === "callback_requested",
  },
  {
    id: "no_response",
    label: "No response",
    patch: (f) => ({
      ...f,
      status: "no_response",
      callbackDue: "",
      sortByCallback: false,
    }),
    isActive: (f) => f.status === "no_response",
  },
];

function countActiveFilters(filters: LeadListFilters): number {
  let n = 0;
  if (filters.status) n += 1;
  if (filters.source) n += 1;
  if (filters.callbackDue) n += 1;
  if (filters.callbackFrom) n += 1;
  if (filters.callbackTo) n += 1;
  if (filters.createdFrom) n += 1;
  if (filters.createdTo) n += 1;
  if (filters.approachedFrom) n += 1;
  if (filters.approachedTo) n += 1;
  if (filters.sortByCallback) n += 1;
  return n;
}

export function LeadFilters({ filters, onChange }: Props) {
  const [open, setOpen] = useState(false);

  function patch(p: Partial<LeadListFilters>) {
    onChange({ ...filters, ...p });
  }

  function clearFilters() {
    onChange({
      ...filters,
      status: "",
      source: "",
      callbackDue: "",
      callbackFrom: "",
      callbackTo: "",
      createdFrom: "",
      createdTo: "",
      approachedFrom: "",
      approachedTo: "",
      sortByCallback: false,
    });
  }

  const hasActive =
    filters.status ||
    filters.source ||
    filters.callbackDue ||
    filters.callbackFrom ||
    filters.callbackTo ||
    filters.createdFrom ||
    filters.createdTo ||
    filters.approachedFrom ||
    filters.approachedTo;

  const activeCount = countActiveFilters(filters);

  return (
    <div className="filters-panel">
      <button
        type="button"
        className="filters-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="filters-toggle-label">
          Filters
          {activeCount > 0 && (
            <span className="filters-active-badge">{activeCount} active</span>
          )}
        </span>
        <span className="filters-toggle-chevron" aria-hidden>
          {open ? "▾" : "▸"}
        </span>
      </button>

      {open && (
        <div className="filters-body">
          <div className="filters-row filters-row-dates">
            <span className="filter-group-label">Added</span>
            <label className="filter-field">
              <span>From</span>
              <input
                type="date"
                value={filters.createdFrom}
                onChange={(e) => patch({ createdFrom: e.target.value })}
              />
            </label>
            <label className="filter-field">
              <span>To</span>
              <input
                type="date"
                value={filters.createdTo}
                onChange={(e) => patch({ createdTo: e.target.value })}
              />
            </label>
            <span className="filter-group-label">Approached</span>
            <label className="filter-field">
              <span>From</span>
              <input
                type="date"
                value={filters.approachedFrom}
                onChange={(e) => patch({ approachedFrom: e.target.value })}
              />
            </label>
            <label className="filter-field">
              <span>To</span>
              <input
                type="date"
                value={filters.approachedTo}
                onChange={(e) => patch({ approachedTo: e.target.value })}
              />
            </label>
          </div>
          <div className="filters-row">
            <label className="filter-field">
              <span>Status</span>
              <select
                value={filters.status}
                onChange={(e) =>
                  patch({
                    status: e.target.value as LeadStatus | "",
                    sortByCallback:
                      e.target.value === "callback_requested"
                        ? true
                        : filters.sortByCallback,
                  })
                }
              >
                <option value="">All statuses</option>
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              <span>Source</span>
              <select
                value={filters.source}
                onChange={(e) =>
                  patch({ source: e.target.value as LeadSource | "" })
                }
              >
                <option value="">All sources</option>
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {LEAD_SOURCE_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              <span>Callback window</span>
              <select
                value={filters.callbackDue}
                onChange={(e) =>
                  patch({
                    callbackDue: e.target.value as LeadListFilters["callbackDue"],
                    sortByCallback:
                      Boolean(e.target.value) || filters.sortByCallback,
                  })
                }
              >
                <option value="">Any</option>
                <option value="overdue">Overdue</option>
                <option value="today">Today</option>
                <option value="upcoming">Next 7 days</option>
                <option value="has_callback">Has scheduled time</option>
              </select>
            </label>
            <label className="filter-field">
              <span>Callback from</span>
              <input
                type="date"
                value={filters.callbackFrom}
                onChange={(e) =>
                  patch({ callbackFrom: e.target.value, callbackDue: "" })
                }
              />
            </label>
            <label className="filter-field">
              <span>Callback to</span>
              <input
                type="date"
                value={filters.callbackTo}
                onChange={(e) =>
                  patch({ callbackTo: e.target.value, callbackDue: "" })
                }
              />
            </label>
            <label className="filter-check">
              <input
                type="checkbox"
                checked={filters.sortByCallback}
                onChange={(e) => patch({ sortByCallback: e.target.checked })}
              />
              Sort by callback time
            </label>
            {hasActive && (
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={clearFilters}
              >
                Clear filters
              </button>
            )}
          </div>
          <p className="filters-help">
            <strong>Added</strong> = lead created on that date.{" "}
            <strong>Approached</strong> = outreach logged (call, status change,
            note, callback) on that date.
          </p>
          <div className="quick-filters">
            <span className="filter-group-label">Source</span>
            {LEAD_SOURCES.map((value) => (
              <button
                key={value}
                type="button"
                className={`chip${filters.source === value ? " chip-active" : ""}`}
                onClick={() =>
                  patch({
                    source: filters.source === value ? "" : value,
                  })
                }
              >
                {LEAD_SOURCE_LABELS[value]}
              </button>
            ))}
          </div>
          <div className="quick-filters">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`chip${preset.isActive(filters) ? " chip-active" : ""}`}
                onClick={() => onChange(preset.patch(filters))}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}