import { FormEvent, useEffect, useState } from "react";
import * as api from "../api";
import { datetimeLocalToIso, formatCallbackWhen, isoToDatetimeLocal } from "../datetime";
import type { Lead, LeadDetail, LeadTouchData } from "../types";
import { useAuth } from "../auth";
import {
  canDeleteLead,
  STATUS_LABELS,
  STATUS_ORDER,
  phoneTelUri,
  statusBadgeClass,
  statusLabel,
  type LeadStatus,
} from "../types";
import { ActivityTimeline } from "./ActivityTimeline";
import { FollowUpCounter } from "./FollowUpCounter";

interface Props {
  leadId: string | null;
  onClose: () => void;
  onUpdated: () => void;
  onDeleted?: (id: string) => void;
  onEditProfile: (lead: Lead) => void;
}

export function LeadDetailPanel({
  leadId,
  onClose,
  onUpdated,
  onDeleted,
  onEditProfile,
}: Props) {
  const { username, isAdmin } = useAuth();
  const [detail, setDetail] = useState<LeadDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<LeadStatus>("new");
  const [callbackLocal, setCallbackLocal] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [countFollowUp, setCountFollowUp] = useState(true);

  useEffect(() => {
    if (!leadId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .fetchLeadDetail(leadId)
      .then((data) => {
        if (cancelled) return;
        setDetail(data);
        setStatus(data.status);
        setCallbackLocal(isoToDatetimeLocal(data.callbackAt));
        setNote("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load lead.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  if (!leadId) return null;

  async function handleTouch(payload: LeadTouchData) {
    if (!leadId) return;
    setSaving(true);
    setError(null);
    try {
      const data = await api.touchLead(leadId, payload);
      setDetail(data);
      setStatus(data.status);
      setCallbackLocal(isoToDatetimeLocal(data.callbackAt));
      setNote("");
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const callbackAt = datetimeLocalToIso(callbackLocal);
    const payload: LeadTouchData = {
      status,
      callbackAt,
      note: note.trim() || undefined,
      countAsFollowUp: countFollowUp,
    };
    const unchanged =
      !payload.note &&
      status === detail?.status &&
      (callbackAt ?? null) === (detail?.callbackAt ?? null) &&
      !payload.countAsFollowUp;
    if (unchanged) {
      setError("Change status, callback time, add a note, or log a follow-up.");
      return;
    }
    await handleTouch(payload);
  }

  async function handleQuickFollowUp() {
    await handleTouch({ countAsFollowUp: true, note: note.trim() || undefined });
  }

  async function handleDeleteLead() {
    if (!leadId || !detail) return;
    if (
      !window.confirm(`Delete lead "${detail.name}"? This cannot be undone.`)
    ) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.deleteLead(leadId);
      onDeleted?.(leadId);
      onClose();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete lead.");
    } finally {
      setSaving(false);
    }
  }

  async function handleFollowUpAdjust(delta: 1 | -1) {
    if (!leadId) return;
    setSaving(true);
    setError(null);
    try {
      const data = await api.adjustFollowUpCount(leadId, delta);
      setDetail(data);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update count.");
    } finally {
      setSaving(false);
    }
  }

  const lead = detail;
  const tel = lead ? phoneTelUri(lead.phone) : null;

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-header">
          <DrawerTitle
            loading={loading}
            lead={lead}
            tel={tel}
            onEditProfile={() => lead && onEditProfile(lead)}
          />
          <button
            type="button"
            className="drawer-close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </header>

        {loading && !lead ? (
          <p className="loading">Loading…</p>
        ) : error && !lead ? (
          <p className="form-error">{error}</p>
        ) : lead ? (
          <div className="drawer-body">
            <section className="drawer-section">
              <h3>Log outreach</h3>
              <p className="section-hint">
                Update pipeline after each call — no need to open contact edit.
              </p>
              <form className="touch-form" onSubmit={handleSubmit}>
                <div className="touch-grid">
                  <label>
                    Status
                    <select
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as LeadStatus)
                      }
                    >
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Callback date & time
                    <input
                      type="datetime-local"
                      value={callbackLocal}
                      onChange={(e) => setCallbackLocal(e.target.value)}
                    />
                  </label>
                </div>
                <label>
                  Note from this interaction
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="What happened on the call?"
                    rows={3}
                  />
                </label>
                <label className="filter-check">
                  <input
                    type="checkbox"
                    checked={countFollowUp}
                    onChange={(e) => setCountFollowUp(e.target.checked)}
                  />
                  Count as follow-up attempt
                </label>
                {error && <p className="form-error">{error}</p>}
                <div className="touch-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={saving}
                    onClick={handleQuickFollowUp}
                  >
                    Log follow-up only
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={saving}
                  >
                    {saving ? "Saving…" : "Save & log"}
                  </button>
                </div>
              </form>
            </section>

            <section className="drawer-section">
              <div className="section-head">
                <h3>History</h3>
                <div className="section-head-right">
                  <FollowUpCounter
                    count={lead.followUpCount}
                    disabled={saving}
                    onAdjust={handleFollowUpAdjust}
                  />
                  {lead.callbackAt && (
                    <span className="section-meta">
                      Next: {formatCallbackWhen(lead.callbackAt)}
                    </span>
                  )}
                </div>
              </div>
              <ActivityTimeline items={lead.history} />
            </section>

            {canDeleteLead(lead, { username, isAdmin }) && (
              <section className="drawer-section drawer-danger-zone">
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={saving}
                  onClick={() => void handleDeleteLead()}
                >
                  Delete lead
                </button>
              </section>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DrawerTitle({
  loading,
  lead,
  tel,
  onEditProfile,
}: {
  loading: boolean;
  lead: Lead | null;
  tel: string | null;
  onEditProfile: () => void;
}) {
  if (loading && !lead) {
    return <h2>Loading…</h2>;
  }
  if (!lead) return <h2>Lead</h2>;
  return (
    <div className="drawer-title-block">
      <h2>{lead.name}</h2>
      <p className="drawer-sub">
        {lead.company || "—"}
        {lead.phone && (
          <>
            {" "}
            ·{" "}
            {tel ? (
              <a className="phone-link" href={tel}>
                {lead.phone}
              </a>
            ) : (
              lead.phone
            )}
          </>
        )}
      </p>
      <div className="drawer-badges">
        <span className={`badge ${statusBadgeClass(lead.status)}`}>
          {statusLabel(lead.status)}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onEditProfile}
        >
          Edit contact
        </button>
        {tel && (
          <a className="btn btn-primary btn-icon call-btn" href={tel}>
            Call now
          </a>
        )}
      </div>
    </div>
  );
}