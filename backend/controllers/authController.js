/**
 * @file authController.js
 * @concept OAuth / 3rd-party login (Google & GitHub OAuth 2.0)
 * @concept Role-based authorization checks (RBAC)
 * @concept 3rd-party API integration
 * @concept HTTP status codes used correctly (200, 400, 401, 403, 503)
 */

const axios = require("axios");
const mongoose = require("mongoose");
const User = require("../models/User");
const { signToken } = require("../middleware/auth");

const isDbConnected = () => mongoose.connection.readyState === 1;
const memoryUsers = new Map();

const getFrontendUrl = () =>
  (process.env.FRONTEND_URL || process.env.OPENROUTER_SITE_URL || "http://localhost:5173").replace(/\/+$/, "");

const getBackendUrl = (req) => {
  if (process.env.BACKEND_URL) return process.env.BACKEND_URL.replace(/\/+$/, "");
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.get("host") || `localhost:${process.env.PORT || 3000}`;
  return `${proto}://${host}`;
};

const upsertOAuthUser = async ({ email, name, avatarUrl = "", provider, providerId = "" }) => {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error("OAuth provider did not return a verified email address");
  }

  const adminEmails = String(process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const assignedRole = adminEmails.includes(normalizedEmail) ? "admin" : "learner";

  if (isDbConnected()) {
    let user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      user = await User.create({
        email: normalizedEmail,
        name: name || normalizedEmail.split("@")[0],
        avatarUrl,
        provider,
        providerId: String(providerId || ""),
        role: assignedRole,
        lastLoginAt: new Date(),
      });
    } else {
      user.name = name || user.name;
      user.avatarUrl = avatarUrl || user.avatarUrl;
      user.provider = provider || user.provider;
      user.providerId = providerId ? String(providerId) : user.providerId;
      user.lastLoginAt = new Date();
      if (adminEmails.includes(normalizedEmail)) user.role = "admin";
      await user.save();
    }
    return user;
  }

  const existing = memoryUsers.get(normalizedEmail);
  const user = {
    _id: existing?._id || `user-${Date.now()}`,
    email: normalizedEmail,
    name: name || existing?.name || normalizedEmail.split("@")[0],
    avatarUrl: avatarUrl || existing?.avatarUrl || "",
    provider,
    providerId: String(providerId || ""),
    role: existing?.role || assignedRole,
    lastLoginAt: new Date(),
  };
  memoryUsers.set(normalizedEmail, user);
  return user;
};

exports.getAuthProviders = (_req, res) => {
  res.json({
    providers: {
      google: {
        configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
        authUrl: "/api/auth/google",
      },
      github: {
        configured: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
        authUrl: "/api/auth/github",
      },
    },
  });
};

exports.startGoogleOAuth = (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({
      error: "Google OAuth is not configured on this server (missing GOOGLE_CLIENT_ID).",
    });
  }
  const redirectUri =
    process.env.GOOGLE_CALLBACK_URL || `${getBackendUrl(req)}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
};

exports.handleGoogleCallback = async (req, res) => {
  try {
    const { code, error } = req.query;
    const frontendUrl = getFrontendUrl();
    if (error || !code) {
      return res.redirect(`${frontendUrl}/?auth_error=${encodeURIComponent(error || "missing_code")}`);
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return res.status(503).json({ error: "Google OAuth credentials are not configured." });
    }

    const redirectUri =
      process.env.GOOGLE_CALLBACK_URL || `${getBackendUrl(req)}/api/auth/google/callback`;

    const tokenRes = await axios.post(
      "https://oauth2.googleapis.com/token",
      new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }).toString(),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout: 8000 }
    );

    const profileRes = await axios.get("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenRes.data.access_token}` },
      timeout: 8000,
    });

    const user = await upsertOAuthUser({
      email: profileRes.data.email,
      name: profileRes.data.name,
      avatarUrl: profileRes.data.picture,
      provider: "google",
      providerId: profileRes.data.sub,
    });

    const jwt = signToken(user);
    return res.redirect(`${frontendUrl}/?token=${encodeURIComponent(jwt)}`);
  } catch (err) {
    console.error("Google OAuth callback error:", err.message);
    return res.redirect(`${getFrontendUrl()}/?auth_error=${encodeURIComponent("google_oauth_failed")}`);
  }
};

exports.startGitHubOAuth = (req, res) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({
      error: "GitHub OAuth is not configured on this server (missing GITHUB_CLIENT_ID).",
    });
  }
  const redirectUri =
    process.env.GITHUB_CALLBACK_URL || `${getBackendUrl(req)}/api/auth/github/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: "read:user user:email",
  });
  return res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
};

exports.handleGitHubCallback = async (req, res) => {
  try {
    const { code, error } = req.query;
    const frontendUrl = getFrontendUrl();
    if (error || !code) {
      return res.redirect(`${frontendUrl}/?auth_error=${encodeURIComponent(error || "missing_code")}`);
    }

    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return res.status(503).json({ error: "GitHub OAuth credentials are not configured." });
    }

    const tokenRes = await axios.post(
      "https://github.com/login/oauth/access_token",
      { client_id: clientId, client_secret: clientSecret, code: String(code) },
      { headers: { Accept: "application/json" }, timeout: 8000 }
    );

    const accessToken = tokenRes.data?.access_token;
    if (!accessToken) {
      return res.redirect(`${frontendUrl}/?auth_error=github_token_missing`);
    }

    const [profileRes, emailsRes] = await Promise.all([
      axios.get("https://api.github.com/user", {
        headers: { Authorization: `Bearer ${accessToken}` },
        timeout: 8000,
      }),
      axios.get("https://api.github.com/user/emails", {
        headers: { Authorization: `Bearer ${accessToken}` },
        timeout: 8000,
      }).catch(() => ({ data: [] })),
    ]);

    const primaryEmail =
      profileRes.data.email ||
      (Array.isArray(emailsRes.data) ? (emailsRes.data.find((e) => e.primary) || emailsRes.data[0])?.email : "");

    const user = await upsertOAuthUser({
      email: primaryEmail || `${profileRes.data.login}@users.noreply.github.com`,
      name: profileRes.data.name || profileRes.data.login,
      avatarUrl: profileRes.data.avatar_url,
      provider: "github",
      providerId: profileRes.data.id,
    });

    const jwt = signToken(user);
    return res.redirect(`${frontendUrl}/?token=${encodeURIComponent(jwt)}`);
  } catch (err) {
    console.error("GitHub OAuth callback error:", err.message);
    return res.redirect(`${getFrontendUrl()}/?auth_error=${encodeURIComponent("github_oauth_failed")}`);
  }
};

exports.verifyGoogleIdToken = async (req, res) => {
  try {
    const { idToken } = req.body || {};
    if (!idToken || typeof idToken !== "string") {
      return res.status(400).json({ error: "idToken is required" });
    }

    const infoRes = await axios.get("https://oauth2.googleapis.com/tokeninfo", {
      params: { id_token: idToken },
      timeout: 8000,
    });

    const expectedAud = process.env.GOOGLE_CLIENT_ID;
    if (expectedAud && infoRes.data.aud !== expectedAud) {
      return res.status(401).json({ error: "Google token audience mismatch" });
    }

    const user = await upsertOAuthUser({
      email: infoRes.data.email,
      name: infoRes.data.name,
      avatarUrl: infoRes.data.picture,
      provider: "google",
      providerId: infoRes.data.sub,
    });

    const token = signToken(user);
    return res.json({
      token,
      user: {
        id: String(user._id),
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        role: user.role,
        provider: user.provider,
      },
    });
  } catch (err) {
    console.error("Google token verification error:", err.message);
    return res.status(401).json({ error: "Invalid Google OAuth token" });
  }
};

exports.getCurrentUser = async (req, res) => {
  if (isDbConnected() && mongoose.Types.ObjectId.isValid(req.user.id)) {
    const user = await User.findById(req.user.id).select("-__v");
    if (user) return res.json({ user });
  }
  return res.json({ user: req.user });
};

exports.listUsers = async (_req, res) => {
  if (isDbConnected()) {
    const users = await User.find().sort({ createdAt: -1 }).select("-__v");
    return res.json({ users });
  }
  return res.json({ users: Array.from(memoryUsers.values()) });
};

exports.updateUserRole = async (req, res) => {
  const { role } = req.body || {};
  if (!["learner", "mentor", "admin"].includes(role)) {
    return res.status(400).json({ error: "role must be learner, mentor, or admin" });
  }

  if (isDbConnected() && mongoose.Types.ObjectId.isValid(req.params.id)) {
    const updated = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).select("-__v");
    if (!updated) return res.status(404).json({ error: "User not found" });
    return res.json({ user: updated });
  }

  for (const [email, user] of memoryUsers.entries()) {
    if (String(user._id) === req.params.id) {
      user.role = role;
      memoryUsers.set(email, user);
      return res.json({ user });
    }
  }
  return res.status(404).json({ error: "User not found" });
};
