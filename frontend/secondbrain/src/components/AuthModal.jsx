/**
 * @file AuthModal.jsx
 * @concept OAuth / 3rd-party login
 * @concept Role-based authorization checks
 * @concept Loading & error UI states
 */

import { useEffect, useState } from "react";
import { getAuthProviders, getOAuthUrl } from "../services/api";

const AuthModal = ({ user, authError, onSignOut, onClose }) => {
  const [providers, setProviders] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(authError || "");

  useEffect(() => {
    let active = true;
    const loadProviders = async () => {
      try {
        setLoading(true);
        const res = await getAuthProviders();
        if (active) setProviders(res?.providers || {});
      } catch (err) {
        if (active) setError(err.message || "Unable to load sign-in providers.");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProviders();
    return () => {
      active = false;
    };
  }, []);

  const handleOAuthLogin = (provider) => {
    if (providers && providers[provider] && !providers[provider].configured) {
      setError(`${provider === "google" ? "Google" : "GitHub"} OAuth client credentials are not configured on the backend yet.`);
      return;
    }
    window.location.href = getOAuthUrl(provider);
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div className="modal-card auth-modal" role="dialog" aria-modal="true" aria-label="Account sign in">
        <div className="modal-header">
          <div>
            <h2>{user ? "Account & Role" : "Sign in to Second Brain"}</h2>
            <p>
              {user
                ? "Authenticated via OAuth 2.0 with role-based permissions."
                : "Optional 3rd-party OAuth sign-in for personal note ownership."}
            </p>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        {error && (
          <div className="state-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {user ? (
          <div className="auth-profile-card">
            <div className="auth-profile-row">
              {user.avatarUrl ? (
                <img className="auth-avatar" src={user.avatarUrl} alt={user.name} />
              ) : (
                <div className="auth-avatar auth-avatar-fallback">
                  {(user.name || user.email || "U").charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <div className="auth-user-name">{user.name}</div>
                <div className="auth-user-email">{user.email}</div>
              </div>
              <span className={`role-badge role-${user.role || "learner"}`}>
                {user.role || "learner"}
              </span>
            </div>
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={onClose}>
                Close
              </button>
              <button type="button" className="danger-button" onClick={onSignOut}>
                Sign out
              </button>
            </div>
          </div>
        ) : loading ? (
          <div className="state-card state-loading">
            <div className="state-spinner" />
            <span>Checking OAuth providers…</span>
          </div>
        ) : (
          <div className="auth-providers">
            <button
              type="button"
              className="oauth-button"
              onClick={() => handleOAuthLogin("google")}
            >
              Continue with Google
            </button>
            <button
              type="button"
              className="oauth-button"
              onClick={() => handleOAuthLogin("github")}
            >
              Continue with GitHub
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AuthModal;
