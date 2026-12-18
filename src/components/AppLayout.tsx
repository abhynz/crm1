import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth";
import { useLeadWorkspace } from "../LeadWorkspace";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { UsersPanel } from "./UsersPanel";
import { useState } from "react";

export function AppLayout() {
  const { logout, username, isAdmin } = useAuth();
  const { openAdd } = useLeadWorkspace();
  const [usersOpen, setUsersOpen] = useState(false);

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>ClinHat CRM</h1>
          <p>Clinic outreach pipeline — track calls, WhatsApp, demos, and closures.</p>
        </div>
        <div className="toolbar">
          <ThemeSwitcher />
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

      <nav className="app-nav" aria-label="Main">
        <NavLink to="/" end className={({ isActive }) => `app-nav-link${isActive ? " active" : ""}`}>
          Today
        </NavLink>
        <NavLink to="/leads" className={({ isActive }) => `app-nav-link${isActive ? " active" : ""}`}>
          All leads
        </NavLink>
      </nav>

      <Outlet />

      <UsersPanel open={usersOpen} onClose={() => setUsersOpen(false)} />
    </div>
  );
}