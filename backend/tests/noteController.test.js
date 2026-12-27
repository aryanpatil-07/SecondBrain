const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createNote,
  getAllNotes,
  getNoteStats,
  deleteNote,
} = require("../controllers/noteController");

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

test("createNote validates required title and content (400) and creates note (201)", async () => {
  const badRes = makeRes();
  await createNote({ body: { title: "   ", content: "" } }, badRes);
  assert.equal(badRes.statusCode, 400);

  const goodRes = makeRes();
  await createNote(
    {
      body: {
        title: "Unit Tested Note",
        content: "Testing filtering, ordering, and grouping.",
        tags: "testing, backend",
      },
      user: { id: "65f000000000000000000001", role: "learner" },
    },
    goodRes
  );
  assert.equal(goodRes.statusCode, 201);
  assert.equal(goodRes.body.title, "Unit Tested Note");
  assert.deepEqual(goodRes.body.tags, ["testing", "backend"]);
});

test("getAllNotes filters by tag/query and sorts by title and score", async () => {
  const tagRes = makeRes();
  await getAllNotes({ query: { tag: "testing" } }, tagRes);
  assert.equal(tagRes.statusCode, 200);
  assert.ok(tagRes.body.some((n) => n.title === "Unit Tested Note"));

  const sortRes = makeRes();
  await getAllNotes({ query: { sort: "title" } }, sortRes);
  assert.equal(sortRes.statusCode, 200);
  const titles = sortRes.body.map((n) => n.title);
  const sortedTitles = [...titles].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(titles, sortedTitles);
});

test("getNoteStats groups notes by tag and processingStatus", async () => {
  const res = makeRes();
  await getNoteStats({ query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.ok(Array.isArray(res.body.byTag));
  assert.ok(Array.isArray(res.body.byStatus));
  assert.ok(res.body.byTag.some((g) => g._id === "testing" && g.count >= 1));
});

test("deleteNote enforces RBAC ownership and deletes cleanly for owner", async () => {
  const createdRes = makeRes();
  await createNote(
    {
      body: { title: "Owned Note", content: "Protected by RBAC", tags: ["rbac"] },
      user: { id: "65f000000000000000000001", role: "learner" },
    },
    createdRes
  );
  const noteId = createdRes.body._id;

  const forbiddenRes = makeRes();
  await deleteNote(
    {
      params: { id: noteId },
      user: { id: "65f000000000000000000099", role: "learner" },
    },
    forbiddenRes
  );
  assert.equal(forbiddenRes.statusCode, 403);

  const ownerRes = makeRes();
  await deleteNote(
    {
      params: { id: noteId },
      user: { id: "65f000000000000000000001", role: "learner" },
    },
    ownerRes
  );
  assert.equal(ownerRes.statusCode, 200);

  const missingRes = makeRes();
  await deleteNote({ params: { id: "nonexistent-id" } }, missingRes);
  assert.equal(missingRes.statusCode, 404);
});
