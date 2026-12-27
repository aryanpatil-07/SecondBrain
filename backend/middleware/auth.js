/**
 * @file auth.js
 * @concept Middleware
 * @concept OAuth / 3rd-party login
 * @concept Role-based authorization checks
 * @concept Environment variables & secrets management
 */

const crypto = require("crypto");

const DEV_FALLBACK_SECRET = "secondbrain-dev-jwt-secret-change-in-prod";

const getJwtSecret = () => {
  return process.env.JWT_SECRET && process.env.JWT_SECRET.trim()
    ? process.env.JWT_SECRET.trim()
    : DEV_FALLBACK_SECRET;
};

const base64UrlEncode = (input) =>
  Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

const base64UrlDecode = (str) => {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
};

const signToken = (user, expiresInSeconds = 7 * 24 * 60 * 60) => {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: String(user._id || user.id),
      email: user.email,
      name: user.name,
      role: user.role || "learner",
      provider: user.provider || "local",
      iat: now,
      exp: now + expiresInSeconds,
    })
  );
  const signature = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${header}.${payload}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  return `${header}.${payload}.${signature}`;
};

const verifyToken = (token) => {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${header}.${payload}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(base64UrlDecode(payload));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role || "learner",
      provider: decoded.provider || "local",
    };
  } catch {
    return null;
  }
};

const extractBearerToken = (req) => {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader || typeof authHeader !== "string") return null;
  if (!authHeader.startsWith("Bearer ")) return null;
  return authHeader.slice(7).trim() || null;
};

/**
 * Optional authentication middleware:
 * Attaches req.user when a valid Bearer JWT is supplied without blocking public workspace visitors.
 */
const authenticateOptional = (req, _res, next) => {
  const token = extractBearerToken(req);
  if (token) {
    const user = verifyToken(token);
    if (user) req.user = user;
  }
  next();
};

/**
 * Strict authentication middleware (HTTP 401 Unauthorized)
 */
const requireAuth = (req, res, next) => {
  const token = extractBearerToken(req);
  const user = verifyToken(token);
  if (!user) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  req.user = user;
  next();
};

/**
 * Role-Based Access Control (RBAC) middleware (HTTP 403 Forbidden)
 */
const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required." });
  }
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      error: `Forbidden: requires role [${allowedRoles.join(", ")}]`,
    });
  }
  next();
};

module.exports = {
  signToken,
  verifyToken,
  extractBearerToken,
  authenticateOptional,
  requireAuth,
  requireRole,
};
