import type { D1Database, ExportedHandler } from "@cloudflare/workers-types";
import type { GameState } from "../app/game/state.js";
import { StateManager } from "../app/game/state.js";
import schemaSql from "./schema.js";

const ALPHANUMERIC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GAME_ID_LENGTH = 5;

// Cloudflare Workers environment interface (user-defined bindings)
interface Env {}

/**
 * Generate a random 5-character alphanumeric game ID.
 */
export function generateGameId(): string {
  const bytes = new Uint8Array(GAME_ID_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHANUMERIC[b % ALPHANUMERIC.length]).join("");
}

/**
 * Get the current timestamp as an ISO 8601 string.
 */
export function now(): string {
  return new Date().toISOString();
}

/**
 * Parse the request body as JSON. Throws on invalid JSON.
 */
async function parseJson<T extends Record<string, unknown>>(request: Request): Promise<T> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw {
      status: 400,
      body: { error: "Content-Type must be application/json" },
    };
  }

  try {
    return (await request.json()) as T;
  } catch {
    throw {
      status: 400,
      body: { error: "Invalid JSON in request body" },
    };
  }
}

/**
 * Send a JSON response.
 */
function jsonResponse(data: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Send an error response.
 */
function errorResponse(message: string, status: number): Response {
  return jsonResponse({ error: message }, status);
}

/**
 * Generate an ETag string from a value (hex hash of the string).
 */
async function generateETag(value: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);
  const hex = Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `W/"${hex.slice(0, 16)}"`; // Weak ETag, first 16 hex chars
}

/**
 * Initialize D1 database tables using the bundled schema SQL.
 * Wrapped in try/catch so repeated calls are safe (tables may already exist).
 */
export async function initDatabase(db: D1Database): Promise<void> {
  try {
    await db.exec(schemaSql);
  } catch {
    // Tables may already exist — safe to ignore
  }
}

/**
 * Validate that the game ID is a 5-character alphanumeric string.
 */
export function isValidGameId(id: string): boolean {
  return /^[A-Z0-9]{5}$/.test(id.toUpperCase());
}

/**
 * POST /api/games — Create a new game.
 */
export async function handleCreateGame(db: D1Database, request: Request): Promise<Response> {
  const body = await parseJson<{
    playerCount?: number;
    playerTypes?: string[];
    aiPersonas?: (string | null)[];
  }>(request);

  const playerCount = body.playerCount;
  const playerTypes = body.playerTypes;
  const aiPersonas = body.aiPersonas;

  if (!playerCount || !playerTypes) {
    return errorResponse("Missing required fields: playerCount, playerTypes", 400);
  }

  if (playerCount < 2 || playerCount > 4) {
    return errorResponse("playerCount must be between 2 and 4", 400);
  }

  if (playerTypes.length !== playerCount) {
    return errorResponse("playerTypes array length must match playerCount", 400);
  }

  if (aiPersonas && aiPersonas.length > playerCount - 1) {
    return errorResponse("aiPersonas array length cannot exceed playerCount - 1", 400);
  }

  let gameId: string | undefined;
  let state: GameState | undefined;

  for (let attempt = 0; attempt < 10; attempt++) {
    gameId = generateGameId();
    const existing = await db.prepare("SELECT id FROM games WHERE id = ?").bind(gameId).first<{ id: string }>();

    if (!existing) {
      // Use StateManager.createDefault() as the base for type safety.
      // Then override fields that depend on the request body.
      state = StateManager.createDefault();
      state.version = StateManager.VERSION;
      state.numPlayers = playerCount;
      state.numAIPlayers = playerTypes.filter((type) => type === "ai").length;
      state.playerTypes = playerTypes;
      break;
    }
  }

  if (!gameId || !state) {
    return errorResponse("Failed to generate unique game ID", 500);
  }

  const t = now();

  await db
    .prepare("INSERT INTO games (id, state, created_at, updated_at) VALUES (?, ?, ?, ?)")
    .bind(gameId, JSON.stringify(state), t, t)
    .run();

  return jsonResponse({
    id: gameId,
    state: state as unknown as Record<string, unknown>,
    shareCode: gameId,
  });
}

/**
 * GET /api/games/:id — Get a game by ID.
 * Supports ETag caching via If-None-Match header (returns 304 when unchanged).
 */
export async function handleGetGame(db: D1Database, gameId: string, request: Request): Promise<Response> {
  if (!isValidGameId(gameId)) {
    return errorResponse("Invalid game ID format", 400);
  }

  const row = await db
    .prepare("SELECT id, state, updated_at FROM games WHERE id = ?")
    .bind(gameId)
    .first<{ id: string; state: string; updated_at: string }>();

  if (!row) {
    return errorResponse("Game not found", 404);
  }

  const etag = await generateETag(row.state);
  const ifNoneMatch = request.headers.get("If-None-Match");

  if (ifNoneMatch === etag) {
    return new Response(null, {
      status: 304,
      headers: { ETag: etag },
    });
  }

  const res = jsonResponse({
    id: row.id,
    state: JSON.parse(row.state),
    updatedAt: row.updated_at,
  });

  // Attach ETag to successful responses
  res.headers.set("ETag", etag);
  return res;
}

/**
 * PATCH /api/games/:id — Update a game's state.
 */
export async function handlePatchGame(db: D1Database, gameId: string, request: Request): Promise<Response> {
  if (!isValidGameId(gameId)) {
    return errorResponse("Invalid game ID format", 400);
  }

  const existing = await db.prepare("SELECT id FROM games WHERE id = ?").bind(gameId).first<{ id: string }>();

  if (!existing) {
    return errorResponse("Game not found", 404);
  }

  const body = await parseJson<{ state: Record<string, unknown> }>(request);

  if (!body.state) {
    return errorResponse("Missing 'state' in request body", 400);
  }

  const t = now();

  await db.prepare("UPDATE games SET state = ?, updated_at = ? WHERE id = ?").bind(JSON.stringify(body.state), t, gameId).run();

  return jsonResponse({
    id: gameId,
    state: body.state,
    updatedAt: t,
  });
}

/**
 * Route the request to the appropriate handler.
 */
export async function routeRequest(db: D1Database, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (request.method === "POST" && path === "/api/games") {
    return handleCreateGame(db, request);
  }

  const match = path.match(/^\/api\/games\/([A-Za-z0-9]+)$/);
  if (!match) {
    return errorResponse("Not found", 404);
  }

  const gameId = match[1];

  if (request.method === "GET") {
    return handleGetGame(db, gameId, request);
  }

  if (request.method === "PATCH") {
    return handlePatchGame(db, gameId, request);
  }

  return errorResponse("Not found", 404);
}

export default {
  async fetch(request: Request, env: Env & { DATABASE: D1Database }): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    const db = env.DATABASE;
    await initDatabase(db);

    try {
      return await routeRequest(db, request);
    } catch (error) {
      const err = error as {
        status?: number;
        body?: Record<string, unknown>;
      };
      if (err.status && err.body) {
        return jsonResponse(err.body, err.status);
      }
      return errorResponse("Internal server error", 500);
    }
  },
} satisfies ExportedHandler<Env & { DATABASE: D1Database }>;
