/**
 * @file authRoutes.js
 * @concept OAuth / 3rd-party login
 * @concept Role-based authorization checks
 */

const express = require("express");
const router = express.Router();
const { requireAuth, requireRole } = require("../middleware/auth");
const {
  getAuthProviders,
  startGoogleOAuth,
  handleGoogleCallback,
  startGitHubOAuth,
  handleGitHubCallback,
  verifyGoogleIdToken,
  getCurrentUser,
  listUsers,
  updateUserRole,
} = require("../controllers/authController");

router.get("/providers", getAuthProviders);
router.get("/google", startGoogleOAuth);
router.get("/google/callback", handleGoogleCallback);
router.get("/github", startGitHubOAuth);
router.get("/github/callback", handleGitHubCallback);
router.post("/oauth/google-token", verifyGoogleIdToken);

router.get("/me", requireAuth, getCurrentUser);
router.get("/users", requireAuth, requireRole("admin"), listUsers);
router.patch("/users/:id/role", requireAuth, requireRole("admin"), updateUserRole);

module.exports = router;
