import { beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import { ApiClient } from "../../src/app/network/api.js";
import type { CreateResponse, GameResponse, PatchResponse, PollResponse } from "../../src/app/network/types.js";

describe("ApiClient", () => {
  let fetchStub: sinon.SinonStub;
  let api: ApiClient;

  beforeEach(() => {
    fetchStub = sinon.stub();
    (globalThis as any).fetch = fetchStub;
    api = new ApiClient("https://api.example.com");
  });

  afterEach(() => {
    sinon.restore();
  });

  describe("createGame", () => {
    it("should send a POST request with player configuration", async () => {
      const mockResponse: CreateResponse = {
        id: "ABCDE",
        state: { numPlayers: 3 },
        shareCode: "ABCDE",
      };

      fetchStub.withArgs("https://api.example.com/api/games").resolves(
        Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => "application/json" } as Headers,
          json: async () => mockResponse,
        } as Response)
      );

      const result = await api.createGame({
        playerCount: 3,
        playerTypes: ["human", "ai", "ai"],
      });

      expect(result).to.deep.equal(mockResponse);
      expect(fetchStub.calledOnce).to.be.true;
      const [url, options] = fetchStub.firstCall.args;
      expect(url).to.equal("https://api.example.com/api/games");
      expect((options as { method: string }).method).to.equal("POST");
      expect((options as { headers: Record<string, string> }).headers).to.deep.equal({
        "Content-Type": "application/json",
      });
    });

    it("should include aiPersonas when provided", async () => {
      const mockResponse: CreateResponse = {
        id: "ABCDE",
        state: {},
        shareCode: "ABCDE",
      };

      fetchStub.resolves(
        Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => "application/json" } as Headers,
          json: async () => mockResponse,
        } as Response)
      );

      await api.createGame({
        playerCount: 2,
        playerTypes: ["human", "ai"],
        aiPersonas: ["lowest_value"],
      });

      const [_url, options] = fetchStub.firstCall.args;
      const body = JSON.parse((options as { body: string }).body);
      expect(body.aiPersonas).to.deep.equal(["lowest_value"]);
    });

    it("should throw on non-200 response", async () => {
      fetchStub.resolves(
        Promise.resolve({
          ok: false,
          status: 400,
          headers: { get: () => "application/json" } as Headers,
          json: async () => ({ error: "Invalid player count" }),
        } as Response)
      );

      let caught: Error | undefined;
      try {
        await api.createGame({ playerCount: 1, playerTypes: ["human"] });
      } catch (e) {
        caught = e as Error;
      }
      expect(caught).to.be.an("error");
      expect(caught!.message).to.equal("createGame failed (400): Invalid player count");
    });
  });

  describe("getGame", () => {
    it("should return game data and changed=true on 200", async () => {
      const mockResponse: GameResponse = {
        id: "ABCDE",
        state: { numPlayers: 3, gameStarted: true },
        updatedAt: "2026-01-01T00:00:00.000Z",
      };

      fetchStub.resolves(
        Promise.resolve({
          ok: true,
          status: 200,
          headers: {
            get: (key: string) => (key === "ETag" ? '"abc123"' : "application/json"),
          } as Headers,
          json: async () => mockResponse,
        } as Response)
      );

      const result: PollResponse = await api.getGame("ABCDE");

      expect(result).to.have.property("changed", true);
      expect(result.data).to.deep.equal(mockResponse);
      expect(result).to.have.property("etag", '"abc123"');
    });

    it("should return changed=false on 304 Not Modified", async () => {
      fetchStub.resolves(
        Promise.resolve({
          ok: false,
          status: 304,
          headers: { get: () => null } as Headers,
          json: async () => null,
        } as Response)
      );

      const result: PollResponse = await api.getGame("ABCDE");

      expect(result).to.have.property("changed", false);
      expect(result.data).to.be.null;
    });

    it("should send If-None-Match header when etag is provided", async () => {
      fetchStub.resolves(
        Promise.resolve({
          ok: false,
          status: 304,
          headers: { get: () => null } as Headers,
          json: async () => null,
        } as Response)
      );

      await api.getGame("ABCDE", { etag: '"abc123"' });

      const [_url, options] = fetchStub.firstCall.args;
      expect((options as { headers: Record<string, string> }).headers).to.have.property("If-None-Match", '"abc123"');
    });

    it("should throw on non-200/304 response", async () => {
      fetchStub.resolves(
        Promise.resolve({
          ok: false,
          status: 404,
          headers: { get: () => "application/json" } as Headers,
          json: async () => ({ error: "Game not found" }),
        } as Response)
      );

      let caught: Error | undefined;
      try {
        await api.getGame("XXXXX");
      } catch (e) {
        caught = e as Error;
      }
      expect(caught).to.be.an("error");
      expect(caught!.message).to.equal("getGame failed (404): Game not found");
    });
  });

  describe("patchGame", () => {
    it("should send a PATCH request with the state", async () => {
      const mockResponse: PatchResponse = {
        id: "ABCDE",
        state: { numPlayers: 3, gameStarted: true },
        updatedAt: "2026-01-01T00:00:00.000Z",
      };

      fetchStub.resolves(
        Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => "application/json" } as Headers,
          json: async () => mockResponse,
        } as Response)
      );

      const result = await api.patchGame("ABCDE", { numPlayers: 3, gameStarted: true });

      expect(result).to.deep.equal(mockResponse);
      const [url, options] = fetchStub.firstCall.args;
      expect(url).to.equal("https://api.example.com/api/games/ABCDE");
      expect((options as { method: string }).method).to.equal("PATCH");
      const body = JSON.parse((options as { body: string }).body);
      expect(body.state).to.deep.equal({ numPlayers: 3, gameStarted: true });
    });

    it("should throw on non-200 response", async () => {
      fetchStub.resolves(
        Promise.resolve({
          ok: false,
          status: 404,
          headers: { get: () => "application/json" } as Headers,
          json: async () => ({ error: "Game not found" }),
        } as Response)
      );

      let caught: Error | undefined;
      try {
        await api.patchGame("XXXXX", { numPlayers: 3 });
      } catch (e) {
        caught = e as Error;
      }
      expect(caught).to.be.an("error");
      expect(caught!.message).to.equal("patchGame failed (404): Game not found");
    });
  });
});
