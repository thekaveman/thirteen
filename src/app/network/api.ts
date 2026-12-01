import type { CreateResponse, GameResponse, PatchResponse, PollResponse } from "./types.js";

/**
 * Thin REST client for the Thirteen multiplayer server.
 * Wraps fetch calls with typed responses and ETag-aware polling.
 */
export class ApiClient {
  #baseUrl: string;

  /**
   * @param baseUrl The server base URL (e.g., "https://clthekaveman.dev").
   */
  constructor(baseUrl: string) {
    this.#baseUrl = baseUrl;
  }

  /**
   * Create a new game.
   * @param options Player configuration for the new game.
   * @returns The created game response with ID and initial state.
   */
  async createGame(options: {
    playerCount: number;
    playerTypes: string[];
    aiPersonas?: (string | null)[];
  }): Promise<CreateResponse> {
    const body: Record<string, unknown> = {
      playerCount: options.playerCount,
      playerTypes: options.playerTypes,
    };
    if (options.aiPersonas) {
      body.aiPersonas = options.aiPersonas;
    }

    const response = await fetch(`${this.#baseUrl}/api/games`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = (await response.json()) as { error: string };
      throw new Error(`createGame failed (${response.status}): ${err.error ?? "Unknown error"}`);
    }

    return (await response.json()) as CreateResponse;
  }

  /**
   * Get a game by ID. Respects ETag caching.
   * @param gameId The 5-character game ID.
   * @param options Optional ETag for conditional requests.
   * @returns PollResponse with data and change indicator.
   */
  async getGame(gameId: string, options?: { etag?: string }): Promise<PollResponse> {
    const headers: Record<string, string> = {};
    if (options?.etag) {
      headers["If-None-Match"] = options.etag;
    }

    const response = await fetch(`${this.#baseUrl}/api/games/${gameId}`, {
      method: "GET",
      headers,
    });

    if (response.status === 304) {
      return { data: null, changed: false };
    }

    if (!response.ok) {
      const err = (await response.json()) as { error: string };
      throw new Error(`getGame failed (${response.status}): ${err.error ?? "Unknown error"}`);
    }

    const etag = response.headers.get("ETag");
    const data = (await response.json()) as GameResponse;

    return { data, changed: true, etag: etag ?? undefined };
  }

  /**
   * Update a game's state.
   * @param gameId The 5-character game ID.
   * @param state The full game state to save.
   * @returns The patched game response.
   */
  async patchGame(gameId: string, state: Record<string, unknown>): Promise<PatchResponse> {
    const response = await fetch(`${this.#baseUrl}/api/games/${gameId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state }),
    });

    if (!response.ok) {
      const err = (await response.json()) as { error: string };
      throw new Error(`patchGame failed (${response.status}): ${err.error ?? "Unknown error"}`);
    }

    return (await response.json()) as PatchResponse;
  }
}
