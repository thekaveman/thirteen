import { beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import { MockLocalStorage } from "../mocks.js";
import { ApiClient } from "../../src/app/network/api.js";
import { SyncManager, QUEUE_STORAGE_KEY } from "../../src/app/network/sync.js";
import type { QueuedMove } from "../../src/app/network/types.js";

// Helper to manually manipulate localStorage for queue inspection
function getQueueData(): QueuedMove[] {
  const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as QueuedMove[];
}

function makeApiClient(): { api: ApiClient; patchStub: sinon.SinonStub; getStub: sinon.SinonStub } {
  const patchStub = sinon.stub().resolves({
    id: "ABCDE",
    state: { numPlayers: 3 },
    updatedAt: "2026-01-01T00:00:00.000Z",
  });
  const getStub = sinon.stub().resolves({
    data: { id: "ABCDE", state: { numPlayers: 3 }, updatedAt: "2026-01-01T00:00:00.000Z" },
    changed: true,
    etag: '"abc123"',
  });
  const api = new ApiClient("https://api.example.com");
  // Replace fetch methods
  (api as any).patchGame = patchStub;
  (api as any).getGame = getStub;
  return { api, patchStub, getStub };
}

describe("SyncManager", () => {
  let mockStorage: MockLocalStorage;
  let api: ApiClient;
  let patchStub: sinon.SinonStub;
  let getStub: sinon.SinonStub;

  beforeEach(() => {
    mockStorage = new MockLocalStorage();
    (global as any).localStorage = mockStorage;
    const client = makeApiClient();
    api = client.api;
    patchStub = client.patchStub;
    getStub = client.getStub;
  });

  describe("construction", () => {
    it("should load an empty queue when localStorage is empty", () => {
      const sync = new SyncManager("ABCDE", api);
      expect(sync.queueLength).to.equal(0);
      expect(sync.hasPending()).to.be.false;
    });

    it("should load an empty queue when no queue key exists", () => {
      mockStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify([]));
      const sync = new SyncManager("ABCDE", api);
      expect(sync.queueLength).to.equal(0);
    });
  });

  describe("queueMove", () => {
    it("should add a move to the queue", () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ numPlayers: 3, gameStarted: true });

      expect(sync.queueLength).to.equal(1);
      expect(sync.hasPending()).to.be.true;
    });

    it("should persist the queue to localStorage", () => {
      const sync = new SyncManager("ABCDE", api);
      const state = { roundNumber: 2 };
      sync.queueMove(state);

      const queue = getQueueData();
      expect(queue).to.have.lengthOf(1);
      expect(queue[0]).to.have.property("gameId", "ABCDE");
      expect(queue[0]).to.have.property("state").that.deep.equals(state);
      expect(queue[0]).to.have.property("timestamp").that.is.a("number");
    });

    it("should queue multiple moves", () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });
      sync.queueMove({ roundNumber: 2 });
      sync.queueMove({ roundNumber: 3 });

      expect(sync.queueLength).to.equal(3);
    });

    it("should not mix queues from different games", () => {
      const sync1 = new SyncManager("ABCDE", api);
      const sync2 = new SyncManager("XXXXX", api);

      sync1.queueMove({ gameId: "ABCDE" });
      sync2.queueMove({ gameId: "XXXXX" });

      expect(sync1.queueLength).to.equal(1);
      expect(sync2.queueLength).to.equal(1);

      const queue = getQueueData();
      expect(queue).to.have.lengthOf(2);
    });
  });

  describe("nextMove", () => {
    it("should return undefined when queue is empty", () => {
      const sync = new SyncManager("ABCDE", api);
      expect(sync.nextMove()).to.be.undefined;
    });

    it("should return and remove the first queued move", () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });
      sync.queueMove({ roundNumber: 2 });

      const move1 = sync.nextMove();
      expect(move1).to.have.property("state").that.deep.equals({ roundNumber: 1 });
      expect(sync.queueLength).to.equal(1);

      const move2 = sync.nextMove();
      expect(move2).to.have.property("state").that.deep.equals({ roundNumber: 2 });
      expect(sync.queueLength).to.equal(0);
    });

    it("should maintain FIFO order", () => {
      const sync = new SyncManager("ABCDE", api);
      for (let i = 1; i <= 5; i++) {
        sync.queueMove({ turn: i });
      }

      for (let i = 1; i <= 5; i++) {
        const move = sync.nextMove();
        expect(move!.state.turn).to.equal(i);
      }
      expect(sync.queueLength).to.equal(0);
    });
  });

  describe("hasPending", () => {
    it("should return true when there are queued moves", () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({});
      expect(sync.hasPending()).to.be.true;
    });

    it("should return false after all moves are dequeued", () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({});
      sync.nextMove();
      expect(sync.hasPending()).to.be.false;
    });
  });

  describe("clear", () => {
    it("should remove all queued moves for this game", () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });
      sync.queueMove({ roundNumber: 2 });
      sync.clear();

      expect(sync.queueLength).to.equal(0);
      expect(sync.hasPending()).to.be.false;

      // Verify localStorage is cleaned up
      const queue = getQueueData();
      expect(queue).to.have.lengthOf(0);
    });

    it("should not affect other games' queues", () => {
      const sync1 = new SyncManager("ABCDE", api);
      const sync2 = new SyncManager("XXXXX", api);

      sync1.queueMove({ gameId: "ABCDE" });
      sync2.queueMove({ gameId: "XXXXX" });

      sync1.clear();

      expect(sync1.queueLength).to.equal(0);
      expect(sync2.queueLength).to.equal(1);
    });
  });

  describe("flush", () => {
    it("should return 0 when queue is empty", async () => {
      const sync = new SyncManager("ABCDE", api);
      const count = await sync.flush();
      expect(count).to.equal(0);
      expect(patchStub.called).to.be.false;
    });

    it("should flush all queued moves in FIFO order", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });
      sync.queueMove({ roundNumber: 2 });
      sync.queueMove({ roundNumber: 3 });

      const count = await sync.flush();
      expect(count).to.equal(3);
      expect(patchStub.callCount).to.equal(3);

      // Verify FIFO order
      const firstCallArgs = patchStub.firstCall.args;
      expect(firstCallArgs[1]).to.deep.equal({ roundNumber: 1 });

      const lastCallArgs = patchStub.lastCall.args;
      expect(lastCallArgs[1]).to.deep.equal({ roundNumber: 3 });
    });

    it("should stop on first failure and requeue the failed move", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });
      sync.queueMove({ roundNumber: 2 });
      sync.queueMove({ roundNumber: 3 });

      // Make all patch calls fail
      patchStub.throws(new Error("Network error"));

      const count = await sync.flush();
      expect(count).to.equal(0);
      expect(sync.queueLength).to.equal(3); // all back in queue

      // Verify the first move is back at front
      const moved = sync.nextMove();
      expect(moved!.state).to.deep.equal({ roundNumber: 1 });
    });

    it("should retry a failed move with exponential backoff before giving up", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });

      // Fail first 3 attempts, succeed on 4th (after 3 retries)
      patchStub.onCall(0).rejects(new Error("Network error"));
      patchStub.onCall(1).rejects(new Error("Network error"));
      patchStub.onCall(2).rejects(new Error("Network error"));
      patchStub.onCall(3).resolves({
        id: "ABCDE",
        state: { roundNumber: 1 },
        updatedAt: "2026-01-01T00:00:00.000Z",
      });

      const count = await sync.flush();
      expect(count).to.equal(1);
      expect(sync.queueLength).to.equal(0);
      expect(patchStub.callCount).to.equal(4); // 3 failed + 1 success
    });

    it("should stop retrying a move and requeue it after exhausting all retries", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });
      sync.queueMove({ roundNumber: 2 });

      // Fail the first move on every attempt
      patchStub.throws(new Error("Network error"));

      const count = await sync.flush();
      expect(count).to.equal(0);
      expect(sync.queueLength).to.equal(2); // first move requeued + second never attempted
      // First attempt + 3 retries = 4 calls
      expect(patchStub.callCount).to.equal(4);
      // First move is back at the front of the queue
      const moved = sync.nextMove();
      expect(moved!.state).to.deep.equal({ roundNumber: 1 });
    });

    it("should succeed on retry and continue with remaining moves", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });
      sync.queueMove({ roundNumber: 2 });
      sync.queueMove({ roundNumber: 3 });

      // Fail first attempt of first move, succeed on retry
      patchStub.onFirstCall().rejects(new Error("Network error"));
      // Second move succeeds immediately
      // Third move succeeds immediately

      const count = await sync.flush();
      expect(count).to.equal(3); // all succeed (first after 1 retry)
      expect(sync.queueLength).to.equal(0);
    });

    it("should not retry moves that succeed on first attempt", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });

      const count = await sync.flush();
      expect(count).to.equal(1);
      expect(patchStub.callCount).to.equal(1); // only 1 attempt
    });

    it("should respect maxRetries parameter", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });

      patchStub.throws(new Error("Network error"));

      const count = await sync.flush(1); // max 1 retry (2 total attempts)
      expect(count).to.equal(0);
      expect(patchStub.callCount).to.equal(2); // initial + 1 retry
      expect(sync.queueLength).to.equal(1);
    });

    it("should clear queue from localStorage on successful flush", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });
      await sync.flush();

      const queue = getQueueData();
      expect(queue).to.have.lengthOf(0);
    });

    it("should handle single move flush", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ turn: 42 });

      const count = await sync.flush();
      expect(count).to.equal(1);
      expect(sync.queueLength).to.equal(0);
    });

    it("should call patchGame with correct gameId", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ turn: 1 });
      await sync.flush();

      expect(patchStub.calledWith("ABCDE", { turn: 1 })).to.be.true;
    });
  });

  describe("pollAndSync", () => {
    it("should return null when server returns 304 (no change)", async () => {
      getStub.resolves({ data: null, changed: false });
      const sync = new SyncManager("ABCDE", api);

      const result = await sync.pollAndSync();
      expect(result).to.be.null;
    });

    it("should return game state when server returns 200 with changes", async () => {
      const expectedState = { numPlayers: 3, gameStarted: true };
      getStub.resolves({
        data: { id: "ABCDE", state: expectedState, updatedAt: "2026-01-01T00:00:00.000Z" },
        changed: true,
        etag: '"def456"',
      });
      const sync = new SyncManager("ABCDE", api);

      const result = await sync.pollAndSync();
      expect(result).to.deep.equal(expectedState);
    });

    it("should store the new ETag from server response", async () => {
      getStub.resolves({
        data: { id: "ABCDE", state: {}, updatedAt: "2026-01-01T00:00:00.000Z" },
        changed: true,
        etag: '"new-etag-xyz"',
      });
      const sync = new SyncManager("ABCDE", api);

      await sync.pollAndSync();
      expect(sync.storedEtag).to.equal('"new-etag-xyz"');
    });

    it("should call getGame with the correct gameId", async () => {
      getStub.resolves({ data: null, changed: false });
      const sync = new SyncManager("ABCDE", api);

      await sync.pollAndSync();
      expect(getStub.calledWith("ABCDE")).to.be.true;
    });

    it("should return undefined storedEtag when no ETag has been stored", () => {
      const sync = new SyncManager("ABCDE", api);
      expect(sync.storedEtag).to.be.undefined;
    });
  });

  describe("storedEtag", () => {
    it("should read an ETag previously stored by pollAndSync", () => {
      const sync = new SyncManager("ABCDE", api);
      mockStorage.setItem(sync.etagKey, '"stored-tag-123"');
      // Reconstruct to trigger load
      const sync2 = new SyncManager("ABCDE", api);
      expect(sync2.storedEtag).to.equal('"stored-tag-123"');
    });

    it("should handle different ETags per game", () => {
      const sync1 = new SyncManager("ABCDE", api);
      const sync2 = new SyncManager("XXXXX", api);
      mockStorage.setItem(sync1.etagKey, '"etag-abc"');
      mockStorage.setItem(sync2.etagKey, '"etag-xxx"');
      // Reconstruct to trigger load
      const s1 = new SyncManager("ABCDE", api);
      const s2 = new SyncManager("XXXXX", api);
      expect(s1.storedEtag).to.equal('"etag-abc"');
      expect(s2.storedEtag).to.equal('"etag-xxx"');
    });
  });

  describe("online/offline transitions", () => {
    it("should flush queued moves when the online event fires", async () => {
      const sync = new SyncManager("ABCDE", api);
      sync.queueMove({ roundNumber: 1 });
      sync.queueMove({ roundNumber: 2 });

      // Stub flush to avoid real network calls during event tests
      const flushStub = sinon
        .stub(sync, "flush")
        .callsFake(async () => 2);

      // Fire the online event
      const event = new window.Event("online");
      window.dispatchEvent(event);

      // Give the async handler time to resolve
      await new Promise((resolve) => setImmediate(resolve));

      expect(flushStub.calledOnce).to.be.true;
      flushStub.restore();
    });

    it("should not call flush when the queue is empty", async () => {
      const sync = new SyncManager("ABCDE", api);

      const flushStub = sinon
        .stub(sync, "flush")
        .callsFake(async () => 0);

      // Fire the online event
      const event = new window.Event("online");
      window.dispatchEvent(event);

      // Give the async handler time to resolve
      await new Promise((resolve) => setImmediate(resolve));

      expect(flushStub.called).to.be.false;
      flushStub.restore();
    });

    it("should only flush when there are pending moves", async () => {
      const sync = new SyncManager("ABCDE", api);

      const flushStub = sinon
        .stub(sync, "flush")
        .callsFake(async () => 0);

      // Fire online while empty
      window.dispatchEvent(new window.Event("online"));
      await new Promise((resolve) => setImmediate(resolve));
      expect(flushStub.called).to.be.false;

      // Queue moves, fire again
      sync.queueMove({ roundNumber: 1 });
      flushStub.resetHistory();
      flushStub.callsFake(async () => 1);
      window.dispatchEvent(new window.Event("online"));
      await new Promise((resolve) => setImmediate(resolve));

      expect(flushStub.calledOnce).to.be.true;
      flushStub.restore();
    });
  });
});
