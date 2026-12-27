const test = require("node:test");
const assert = require("node:assert/strict");
const { buildNotesContext, askLLM } = require("../services/aiService");
const { analyzeNote } = require("../services/analysisService");
const { getRelevantNotes } = require("../services/retrievalService");

test("buildNotesContext formats note metadata and content cleanly", () => {
  const ctx = buildNotesContext([
    {
      title: "Graph Theory",
      sourceType: "text",
      processingStatus: "processed",
      tags: ["cs", "graphs"],
      content: "DAGs have no directed cycles.",
    },
  ]);
  assert.match(ctx, /Title: Graph Theory/);
  assert.match(ctx, /Tags: cs, graphs/);
  assert.match(ctx, /DAGs have no directed cycles\./);
  assert.equal(buildNotesContext([]), "");
});

test("askLLM falls back to local synthesis when no API key is configured", async () => {
  const prevKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "";
  try {
    const answer = await askLLM(
      'You are a personal knowledge assistant.\n\nContext:\nTitle: React Hooks\nContent: useState stores local state.\n\nQuestion:\nWhat does useState do?'
    );
    assert.equal(typeof answer, "string");
    assert.ok(answer.length > 20);
  } finally {
    process.env.OPENROUTER_API_KEY = prevKey;
  }
});

test("analyzeNote returns structured JSON analysis with DAG nodes and one current node", async () => {
  const prevKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "";
  try {
    const analysis = await analyzeNote({
      title: "Database Indexing",
      tags: ["sql", "db"],
      content: "B-Tree indexes accelerate WHERE and ORDER BY queries.",
    });
    assert.equal(typeof analysis.score, "number");
    assert.ok(["beginner", "intermediate", "advanced", "expert"].includes(analysis.level));
    assert.ok(Array.isArray(analysis.nodes) && analysis.nodes.length >= 3);
    assert.equal(analysis.nodes.filter((n) => n.isCurrent).length, 1);
  } finally {
    process.env.OPENROUTER_API_KEY = prevKey;
  }
});

test("getRelevantNotes safely returns empty array on blank query or disconnected DB", async () => {
  assert.deepEqual(await getRelevantNotes(""), []);
  assert.deepEqual(await getRelevantNotes("   "), []);
  assert.deepEqual(await getRelevantNotes("react hooks"), []);
});
