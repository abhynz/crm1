import { FormEvent, useEffect, useState } from "react";
import type { Lead } from "../types";
import {
  EMPTY_PROFILE,
  LEAD_SOURCES,
  LEAD_SOURCE_LABELS,
  normalizeLeadSource,
  type LeadProfileData,
} from "../types";

interface Props {
  open: boolean;
  lead: Lead | null;
  onClose: () => void;
  onSave: (data: LeadProfileData) => Promise<void>;
}

export function LeadProfileModal({ open, lead, onClose, onSave }: Props) {
  const [form, setForm] = useState<LeadProfileData>(EMPTY_PROFILE);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (lead) {
      setForm({
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        company: lead.company,
        source: normalizeLeadSource(lead.source),
        notes: lead.notes,
      });
    } else {
      setForm(EMPTY_PROFILE);
    }
    setError(null);
  }, [open, lead]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="modal modal-narrow" onClick={(e) => e.stopPropagation()}>
        <h2>{lead ? "Edit contact" : "Add lead"}</h2>
        <p className="modal-hint">
          Name and clinic details change rarely. Use the lead view for status,
          callbacks, and notes.
        </p>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <label>
              Name *
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                autoFocus
                maxLength={200}
              />
            </label>
            <label>
              Phone
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
            <label>
              Clinic / company
              <input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
              />
            </label>
            <label>
              Source
              <select
                value={normalizeLeadSource(form.source)}
                onChange={(e) =>
                  setForm({ ...form, source: e.target.value })
                }
              >
                {LEAD_SOURCES.map((value) => (
                  <option key={value} value={value}>
                    {LEAD_SOURCE_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="span-full">
              Notes
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={3}
                placeholder="Context for the team (shown in the leads table)"
              />
            </label>
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving…" : lead ? "Save contact" : "Create lead"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}