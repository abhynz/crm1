import { FormEvent, useCallback, useEffect, useState } from "react";
import * as api from "../api";
import type { CrmUser } from "../types";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function UsersPanel({ open, onClose }: Props) {
  const [users, setUsers] = useState<CrmUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"user" | "admin">("user");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setUsers(await api.fetchUsers());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void load();
    }
  }, [open, load]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createUser({ username, password, role });
      setUsername("");
      setPassword("");
      setRole("user");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create user.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="overlay" role="presentation" onClick={onClose}>
      <div
        className="modal card users-panel"
        role="dialog"
        aria-labelledby="users-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2 id="users-title">Team users</h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            Close
          </button>
        </header>
        <p className="section-hint">
          All users share the same lead list. Only admin (<strong>abhi</strong>) can delete any
          lead; others can delete only their own.
        </p>
        {loading ? (
          <p className="loading">Loading users…</p>
        ) : (
          <ul className="users-list">
            {users.map((u) => (
              <li key={u.username}>
                <span className="users-name">{u.username}</span>
                <span className={`badge ${u.role === "admin" ? "badge-interested" : "badge-new"}`}>
                  {u.role}
                </span>
              </li>
            ))}
          </ul>
        )}
        <form className="users-form" onSubmit={handleSubmit}>
          <h3>Add user</h3>
          <div className="form-grid">
            <label>
              Username
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="off"
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </label>
            <label>
              Role
              <select value={role} onChange={(e) => setRole(e.target.value as "user" | "admin")}>
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
            </label>
          </div>
          {error && <p className="form-error">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Create user"}
          </button>
        </form>
      </div>
    </div>
  );
}