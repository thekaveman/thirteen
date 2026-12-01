import { ApiClient } from "./api.js";
import type { QueuedMove } from "./types.js";

export const QUEUE_STORAGE_KEY = "13_sync";

const DEFAULT_MAX_RETRIES = 3;
const INITIAL_RETRY_DELAY_MS = 100;

/**
 * Manages the offline move queue and server sync for async multiplayer.
 *
 * When online, moves are flushed to the server immediately.
 * When offline, moves are queued in localStorage and flushed on reconnect.
 *
 * The queue is a simple FIFO list persisted to localStorage.
 */
export class SyncManager {
  #gameId: string;
  #etagKey: string;
  #apiClient: ApiClient;
  #queue: QueuedMove[];
  #onlineHandler: (() => void) | null;

  /**
   * @param gameId The game ID this manager is syncing for.
   * @param apiClient The API client used to flush queued moves.
   */
  constructor(gameId: string, apiClient: ApiClient) {
    this.#gameId = gameId;
    this.#etagKey = `13_etag_${this.#gameId}`;
    this.#apiClient = apiClient;
    this.#queue = this.#loadThisQueue();
    this.#onlineHandler = this.#createOnlineHandler();
    this.#bindOnlineListener();
  }

  /**
   * Create the online event handler that flushes queued moves.
   */
  #createOnlineHandler(): () => void {
    return async () => {
      if (this.#queue.length > 0) {
        await this.flush();
      }
    };
  }

  /**
   * Bind the online event listener, if the browser API is available.
   */
  #bindOnlineListener(): void {
    if (typeof window === "undefined") return;
    window.addEventListener("online", this.#onlineHandler!);
  }

  /**
   * Load the queue from localStorage, filtered to this game's entries.
   */
  #loadThisQueue(): QueuedMove[] {
    return this.#loadAllQueues().filter((entry) => entry.gameId === this.#gameId);
  }

  /**
   * Load all queued moves for other games (excludes this game).
   */
  #loadOtherQueues(): QueuedMove[] {
    return this.#loadAllQueues().filter((q) => q.gameId !== this.#gameId);
  }

  /**
   * Save the queue to localStorage, preserving other games' entries.
   */
  #saveQueue(): void {
    const updated = [...this.#loadOtherQueues(), ...this.#queue];
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(updated));
  }

  /**
   * Load all queued moves from localStorage (all games).
   */
  #loadAllQueues(): QueuedMove[] {
    try {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as QueuedMove[];
    } catch {
      return [];
    }
  }

  /**
   * Queue a move for later sync.
   * @param state The game state to sync.
   */
  queueMove(state: Record<string, unknown>): void {
    this.#queue.push({
      timestamp: Date.now(),
      gameId: this.#gameId,
      state,
    });
    this.#saveQueue();
  }

  /**
   * Get the current queue length.
   */
  get queueLength(): number {
    return this.#queue.length;
  }

  /**
   * Clear the queue (called after successful flush).
   */
  #clearQueue(): void {
    this.#queue = [];
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(this.#loadOtherQueues()));
  }

  /**
   * Check if there are queued moves waiting to be synced.
   */
  hasPending(): boolean {
    return this.#queue.length > 0;
  }

  /**
   * Process the queue — return the first pending move (if any).
   * Used by the sync loop to drain the queue.
   */
  nextMove(): QueuedMove | undefined {
    if (this.#queue.length === 0) return undefined;
    return this.#queue.shift();
  }

  /**
   * Remove all queued moves for this game.
   */
  clear(): void {
    this.#clearQueue();
  }

  /**
   * Flush all queued moves to the server.
   * Processes moves in FIFO order. On failure, retries the move with
   * exponential backoff (100ms, 200ms, 400ms) up to `maxRetries` times.
   * If a move exhausts all retries, it is placed back in the queue and
   * subsequent moves are not attempted.
   *
   * @param maxRetries Maximum retry attempts per move (default 3).
   * @returns The number of moves successfully flushed.
   */
  async flush(maxRetries: number = DEFAULT_MAX_RETRIES): Promise<number> {
    let flushed = 0;

    while (this.#queue.length > 0) {
      const move = this.#queue.shift();
      if (!move) break;

      let success = false;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          await this.#apiClient.patchGame(this.#gameId, move.state);
          success = true;
          break;
        } catch {
          if (attempt < maxRetries) {
            const delay = INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt);
            await new Promise((resolve) => setTimeout(resolve, delay));
          }
        }
      }

      if (success) {
        flushed++;
      } else {
        // All retries exhausted — put back at front
        this.#queue.unshift(move);
        break;
      }
    }

    // Persist remaining queue state
    if (flushed > 0 || this.#queue.length > 0) {
      localStorage.setItem(
        QUEUE_STORAGE_KEY,
        JSON.stringify([...this.#loadOtherQueues(), ...this.#queue])
      );
    }

    return flushed;
  }

  /**
   * Poll the server for game state changes and return the latest state.
   * Uses the stored ETag for conditional requests.
   * @returns The latest game state, or null if no changes.
   */
  async pollAndSync(): Promise<Record<string, unknown> | null> {
    const result = await this.#apiClient.getGame(this.#gameId);

    if (!result.changed || !result.data) {
      return null;
    }

    // Update the stored ETag for the next request
    if (result.etag) {
      localStorage.setItem(this.#etagKey, result.etag);
    }

    return result.data.state;
  }

  /**
   * Get the stored ETag for this game, if any.
   */
  get storedEtag(): string | undefined {
    return localStorage.getItem(this.#etagKey) ?? undefined;
  }

  /**
   * The localStorage key used for this game's ETag.
   */
  get etagKey(): string {
    return this.#etagKey;
  }
}
