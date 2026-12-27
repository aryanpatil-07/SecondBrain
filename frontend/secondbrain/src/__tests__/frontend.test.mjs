import test from "node:test";
import assert from "node:assert/strict";
import { parseTagsInput, validateNoteForm } from "../utils/noteUtils.js";
import { getNotes, getOAuthUrl, getAuthToken, setAuthToken, clearAuthToken } from "../services/api.js";

test("parseTagsInput splits comma-separated tags and trims whitespace", () => {
  assert.deepEqual(parseTagsInput(" react, node , , mongodb "), ["react", "node", "mongodb"]);
  assert.deepEqual(parseTagsInput(""), []);
});

test("validateNoteForm enforces controlled input rules for title and content/image", () => {
  assert.equal(validateNoteForm({ title: "  ", content: "Hello" }).valid, false);
  assert.equal(validateNoteForm({ title: "Title", content: "   " }).valid, false);
  assert.equal(validateNoteForm({ title: "Title", content: "", imageFile: { name: "a.png" } }).valid, true);
  assert.equal(validateNoteForm({ title: "Title", content: "Body" }).valid, true);
});

test("getNotes constructs filtered and sorted API URLs and handles error responses", async () => {
  const originalFetch = global.fetch;
  let capturedUrl = "";

  global.fetch = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      json: async () => [{ _id: "1", title: "Note" }],
    };
  };

  try {
    const res = await getNotes({ q: "rag", tag: "ai", sort: "score" });
    assert.equal(res.length, 1);
    assert.match(capturedUrl, /\/notes\?q=rag&tag=ai&sort=score$/);

    global.fetch = async () => ({
      ok: false,
      json: async () => ({ error: "Server error" }),
    });
    await assert.rejects(() => getNotes(), /Server error/);
  } finally {
    global.fetch = originalFetch;
  }
});

test("getOAuthUrl builds provider redirect URLs and token helpers degrade safely without DOM", () => {
  assert.match(getOAuthUrl("google"), /\/api\/auth\/google$/);
  assert.match(getOAuthUrl("github"), /\/api\/auth\/github$/);
  setAuthToken("abc");
  assert.equal(getAuthToken(), "");
  clearAuthToken();
});
