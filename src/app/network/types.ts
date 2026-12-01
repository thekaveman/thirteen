/**
 * Shared types for the server API responses.
 */

/**
 * Response from GET /api/games/:id.
 */
export interface GameResponse {
  id: string;
  state: Record<string, unknown>;
  updatedAt: string;
}

/**
 * Response from POST /api/games.
 */
export interface CreateResponse {
  id: string;
  state: Record<string, unknown>;
  shareCode: string;
}

/**
 * Response from PATCH /api/games/:id.
 */
export interface PatchResponse {
  id: string;
  state: Record<string, unknown>;
  updatedAt: string;
}

/**
 * Response from polling via GET — indicates whether the state changed.
 */
export interface PollResponse {
  data: GameResponse | null;
  changed: boolean;
  /** The ETag from the response, for use in the next If-None-Match header. */
  etag?: string;
}

/**
 * A move queued for later sync when the connection is restored.
 */
export interface QueuedMove {
  timestamp: number;
  gameId: string;
  state: Record<string, unknown>;
}
