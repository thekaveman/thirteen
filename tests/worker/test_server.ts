import { beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { Miniflare } from "miniflare";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// --- Test setup: single shared Miniflare instance for the suite ---

let mf: Miniflare;
let db: Awaited<ReturnType<Miniflare["getD1Database"]>>;
let tmpDir: string;

// Lazy worker import to avoid top-level await (Mocha can't handle that)
let _worker: typeof import("../../src/worker/index.js");
async function loadWorker() {
  if (!_worker) {
    const workerPath = `${__dirname}/../../src/worker/index.js`;
    _worker = await import(workerPath);
  }
  return _worker;
}

// Schema is already flattened (single-line) by generate-schema.js.
// Using the generated module avoids readFileSync + inline flattenSql.
let _schema: typeof import("../../src/worker/schema.js");
async function loadSchema() {
  if (!_schema) {
    _schema = await import("../../src/worker/schema.js");
  }
  return _schema;
}

// One-time setup before all tests
before(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), "thirteen-test-"));
  const dbPath = join(tmpDir, "thirteen.db");

  mf = new Miniflare({
    script: `export default { fetch() { return new Response('ok'); } }`,
    modules: true,
    d1Databases: { DB: "thirteen" },
    d1Persist: dbPath,
  });

  db = await mf.getD1Database("DB");

  const schema = await loadSchema();
  await db.exec(schema.default);
});

// One-time teardown after all tests
after(async () => {
  await mf.dispose();
  rmSync(tmpDir, { recursive: true, force: true });
});

// --- Helper to create a test game ---

async function createTestGame(playerCount: number, playerTypes: string[]): Promise<string> {
  const w = await loadWorker();
  const response = await w.handleCreateGame(
    db,
    new Request("http://localhost/api/games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerCount, playerTypes }),
    })
  );
  const data = (await response.json()) as { id: string };
  return data.id;
}

// --- Tests ---

describe("Server Integration Tests", () => {
  describe("POST /api/games", () => {
    it("should create a game and return the game ID", async () => {
      const w = await loadWorker();
      const response = await w.handleCreateGame(
        db,
        new Request("http://localhost/api/games", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            playerCount: 3,
            playerTypes: ["human", "ai", "ai"],
            aiPersonas: [null, "lowest_value"],
          }),
        })
      );

      expect(response.status).to.equal(200);
      const data = (await response.json()) as {
        id: string;
        state: Record<string, unknown>;
        shareCode: string;
      };
      expect(data.id).to.be.a("string");
      expect(data.id).to.have.lengthOf(5);
      expect(data.shareCode).to.equal(data.id);
      expect(data.state.numPlayers).to.equal(3);
      expect(data.state.playerTypes).to.deep.equal(["human", "ai", "ai"]);
    });

    it("should reject missing playerCount", async () => {
      const w = await loadWorker();
      const response = await w.handleCreateGame(
        db,
        new Request("http://localhost/api/games", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerTypes: ["human", "ai"] }),
        })
      );
      expect(response.status).to.equal(400);
    });

    it("should reject playerCount < 2", async () => {
      const w = await loadWorker();
      const response = await w.handleCreateGame(
        db,
        new Request("http://localhost/api/games", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerCount: 1, playerTypes: ["human"] }),
        })
      );
      expect(response.status).to.equal(400);
    });

    it("should reject playerCount > 4", async () => {
      const w = await loadWorker();
      const response = await w.handleCreateGame(
        db,
        new Request("http://localhost/api/games", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerCount: 5, playerTypes: ["human", "ai", "ai", "ai", "ai"] }),
        })
      );
      expect(response.status).to.equal(400);
    });

    it("should reject mismatched playerTypes length", async () => {
      const w = await loadWorker();
      const response = await w.handleCreateGame(
        db,
        new Request("http://localhost/api/games", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerCount: 3, playerTypes: ["human", "ai"] }),
        })
      );
      expect(response.status).to.equal(400);
    });

    it("should reject excess aiPersonas", async () => {
      const w = await loadWorker();
      const response = await w.handleCreateGame(
        db,
        new Request("http://localhost/api/games", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerCount: 3, playerTypes: ["human", "ai", "ai"], aiPersonas: ["a", "b", "c"] }),
        })
      );
      expect(response.status).to.equal(400);
    });
  });

  describe("GET /api/games/:id", () => {
    let testGameId: string;

    beforeEach(async () => {
      testGameId = await createTestGame(3, ["human", "ai", "ai"]);
    });

    it("should return a game by ID", async () => {
      const w = await loadWorker();
      const response = await w.handleGetGame(db, testGameId, new Request("http://localhost/api/games/" + testGameId));
      expect(response.status).to.equal(200);
      const data = (await response.json()) as {
        id: string;
        state: Record<string, unknown>;
        updatedAt: string;
      };
      expect(data.id).to.equal(testGameId);
      expect(data.state.numPlayers).to.equal(3);
      expect(data.updatedAt).to.be.a("string");
    });

    it("should return 404 for non-existent game", async () => {
      const w = await loadWorker();
      const response = await w.handleGetGame(db, "XXXXX", new Request("http://localhost/api/games/XXXXX"));
      expect(response.status).to.equal(404);
    });

    it("should return 400 for invalid game ID format", async () => {
      const w = await loadWorker();
      const response = await w.handleGetGame(db, "abc", new Request("http://localhost/api/games/abc"));
      expect(response.status).to.equal(400);
    });

    it("should return an ETag header on 200 response", async () => {
      const w = await loadWorker();
      const response = await w.handleGetGame(db, testGameId, new Request("http://localhost/api/games/" + testGameId));
      expect(response.status).to.equal(200);
      const etag = response.headers.get("ETag");
      expect(etag).to.be.a("string");
      expect(etag).to.match(/^W\/"([^"]+)"$/);
    });

    it("should return 304 when If-None-Match matches the ETag", async () => {
      const w = await loadWorker();
      // First request to get the ETag
      const firstResponse = await w.handleGetGame(db, testGameId, new Request("http://localhost/api/games/" + testGameId));
      const etag = firstResponse.headers.get("ETag");
      expect(etag).to.be.a("string");

      // Second request with If-None-Match
      const secondResponse = await w.handleGetGame(
        db,
        testGameId,
        new Request("http://localhost/api/games/" + testGameId, {
          headers: { "If-None-Match": etag! },
        })
      );
      expect(secondResponse.status).to.equal(304);
    });

    it("should return 200 when If-None-Match does not match", async () => {
      const w = await loadWorker();
      const response = await w.handleGetGame(
        db,
        testGameId,
        new Request("http://localhost/api/games/" + testGameId, {
          headers: { "If-None-Match": '"non-matching-tag"' },
        })
      );
      expect(response.status).to.equal(200);
    });

    it("should handle empty If-None-Match header", async () => {
      const w = await loadWorker();
      const response = await w.handleGetGame(
        db,
        testGameId,
        new Request("http://localhost/api/games/" + testGameId, {
          headers: { "If-None-Match": "" },
        })
      );
      expect(response.status).to.equal(200);
    });
  });

  describe("PATCH /api/games/:id", () => {
    let testGameId: string;

    beforeEach(async () => {
      testGameId = await createTestGame(3, ["human", "ai", "ai"]);
    });

    it("should update a game's state", async () => {
      const w = await loadWorker();
      const response = await w.handlePatchGame(
        db,
        testGameId,
        new Request("http://localhost/api/games", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            state: {
              numPlayers: 3,
              playerTypes: ["human", "ai", "ai"],
              currentPlayer: 0,
              currentTurn: 1,
              roundNumber: 2,
              gameOver: false,
              gameStarted: true,
            },
          }),
        })
      );
      expect(response.status).to.equal(200);
      const data = (await response.json()) as {
        id: string;
        state: Record<string, unknown>;
        updatedAt: string;
      };
      expect(data.id).to.equal(testGameId);
      expect(data.state.currentPlayer).to.equal(0);
      expect(data.state.roundNumber).to.equal(2);
    });

    it("should mark a game as resigned", async () => {
      const w = await loadWorker();
      const response = await w.handlePatchGame(
        db,
        testGameId,
        new Request("http://localhost/api/games", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            state: {
              numPlayers: 3,
              playerTypes: ["human", "ai", "ai"],
              resigned: true,
              resignedPlayer: 2,
            },
          }),
        })
      );
      expect(response.status).to.equal(200);
      const data = (await response.json()) as {
        id: string;
        state: Record<string, unknown>;
      };
      expect(data.state.resigned).to.equal(true);
      expect(data.state.resignedPlayer).to.equal(2);
    });

    it("should return 404 for non-existent game", async () => {
      const w = await loadWorker();
      const response = await w.handlePatchGame(
        db,
        "XXXXX",
        new Request("http://localhost/api/games", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state: {} }),
        })
      );
      expect(response.status).to.equal(404);
    });

    it("should return 400 for missing state", async () => {
      const w = await loadWorker();
      const response = await w.handlePatchGame(
        db,
        testGameId,
        new Request("http://localhost/api/games", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ foo: "bar" }),
        })
      );
      expect(response.status).to.equal(400);
    });
  });

  describe("Route handling", () => {
    it("should return 404 for unknown routes", async () => {
      const w = await loadWorker();
      const response = await w.routeRequest(db, new Request("http://localhost/unknown"));
      expect(response.status).to.equal(404);
    });

    it("should return 404 for DELETE method (no delete endpoint)", async () => {
      const w = await loadWorker();
      const response = await w.routeRequest(
        db,
        new Request("http://localhost/api/games/ABCDE", {
          method: "DELETE",
        })
      );
      expect(response.status).to.equal(404);
    });
  });

  describe("Utility functions", () => {
    it("generateGameId should return 5-char alphanumeric strings", async () => {
      const w = await loadWorker();
      for (let i = 0; i < 100; i++) {
        const id = w.generateGameId();
        expect(id).to.have.lengthOf(5);
        expect(id).to.match(/^[A-Z0-9]{5}$/);
      }
    });

    it("isValidGameId should normalize and validate", async () => {
      const w = await loadWorker();
      expect(w.isValidGameId("ABCDE")).to.equal(true);
      expect(w.isValidGameId("abcde")).to.equal(true); // normalized to ABCDE
      expect(w.isValidGameId("12345")).to.equal(true);
      expect(w.isValidGameId("A1B2C")).to.equal(true);
      expect(w.isValidGameId("abcd")).to.equal(false); // too short
      expect(w.isValidGameId("ABCDEF")).to.equal(false); // too long
      expect(w.isValidGameId("ABC!E")).to.equal(false); // special char
      expect(w.isValidGameId("")).to.equal(false);
    });
  });

  describe("End-to-end game lifecycle", () => {
    it("should create, read, update, and verify a game", async () => {
      const w = await loadWorker();

      // Create
      const createResponse = await w.handleCreateGame(
        db,
        new Request("http://localhost/api/games", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            playerCount: 4,
            playerTypes: ["human", "ai", "ai", "ai"],
            aiPersonas: ["lowest_value", "random", "aggressive"],
          }),
        })
      );
      expect(createResponse.status).to.equal(200);
      const created = (await createResponse.json()) as { id: string; state: Record<string, unknown> };

      // Read
      const getResponse = await w.handleGetGame(db, created.id, new Request("http://localhost/api/games/" + created.id));
      expect(getResponse.status).to.equal(200);
      const game = (await getResponse.json()) as { id: string; state: Record<string, unknown> };
      expect(game.id).to.equal(created.id);
      expect(game.state.numPlayers).to.equal(4);

      // Update (mark as started)
      const updatedState = { ...game.state, gameStarted: true, roundNumber: 1 } as Record<string, unknown>;
      const patchResponse = await w.handlePatchGame(
        db,
        created.id,
        new Request("http://localhost/api/games", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state: updatedState }),
        })
      );
      expect(patchResponse.status).to.equal(200);
      const patched = (await patchResponse.json()) as { state: Record<string, unknown> };
      expect(patched.state.gameStarted).to.equal(true);
    });
  });
});
