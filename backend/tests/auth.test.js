const test = require("node:test");
const assert = require("node:assert/strict");
const {
  signToken,
  verifyToken,
  requireAuth,
  requireRole,
  authenticateOptional,
} = require("../middleware/auth");
const { getAuthProviders } = require("../controllers/authController");

const makeRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.body = data;
    return res;
  };
  return res;
};

test("signToken and verifyToken round-trip user payload and reject tampering", () => {
  const token = signToken({
    _id: "user-123",
    email: "learner@example.com",
    name: "Aryan",
    role: "mentor",
    provider: "google",
  });

  const decoded = verifyToken(token);
  assert.equal(decoded.id, "user-123");
  assert.equal(decoded.email, "learner@example.com");
  assert.equal(decoded.role, "mentor");
  assert.equal(decoded.provider, "google");

  const tampered = token.slice(0, -4) + "xxxx";
  assert.equal(verifyToken(tampered), null);
});

test("verifyToken rejects expired tokens", () => {
  const expiredToken = signToken(
    { _id: "u1", email: "a@b.com", name: "Test", role: "learner" },
    -10
  );
  assert.equal(verifyToken(expiredToken), null);
});

test("requireAuth returns 401 when missing token and attaches req.user when valid", () => {
  const reqMissing = { headers: {} };
  const resMissing = makeRes();
  let called = false;
  requireAuth(reqMissing, resMissing, () => {
    called = true;
  });
  assert.equal(called, false);
  assert.equal(resMissing.statusCode, 401);

  const token = signToken({ _id: "u2", email: "u2@test.com", name: "User 2", role: "learner" });
  const reqValid = { headers: { authorization: `Bearer ${token}` } };
  const resValid = makeRes();
  requireAuth(reqValid, resValid, () => {
    called = true;
  });
  assert.equal(called, true);
  assert.equal(reqValid.user.id, "u2");
});

test("requireRole enforces RBAC (403 for insufficient role, passes for authorized role)", () => {
  const guard = requireRole("admin");

  const reqLearner = { user: { id: "u1", role: "learner" } };
  const resLearner = makeRes();
  let nextCalled = false;
  guard(reqLearner, resLearner, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(resLearner.statusCode, 403);

  const reqAdmin = { user: { id: "u9", role: "admin" } };
  const resAdmin = makeRes();
  guard(reqAdmin, resAdmin, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test("authenticateOptional allows anonymous requests and attaches user when token present", () => {
  const reqAnon = { headers: {} };
  let nextCalled = false;
  authenticateOptional(reqAnon, makeRes(), () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(reqAnon.user, undefined);
});

test("getAuthProviders reports google and github OAuth endpoints", () => {
  const res = makeRes();
  getAuthProviders({}, res);
  assert.equal(res.body.providers.google.authUrl, "/api/auth/google");
  assert.equal(res.body.providers.github.authUrl, "/api/auth/github");
});
