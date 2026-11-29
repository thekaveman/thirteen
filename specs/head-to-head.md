# Head-to-Head Design

> Ongoing design document for human vs. human online multiplayer.

## Decisions Made

### 1. Async / Turn-Based Mode ✓
**Decision:** Fully async/turn-based approach.

Players take turns at their own pace. Game state is persisted server-side. This aligns with all stated goals:
- ✅ Offline play is natural (take a turn offline, sync when online)
- ✅ Minimal server (just state persistence, no real-time sync)
- ✅ Share codes for inviting friends
- ✅ Mix of AI and human players

### 2. Share Code Format ✓
**Decision:** Short random 5-6 char alphanumeric code, with both options available:

1. **Direct code input:** User types a 5-6 char code into a "Join Game" dialog
2. **URL auto-join:** URL like `yoursite.com/join/K9M2PQ` — click/tap to auto-join
3. Both derive from the same game ID — no extra data stored

**Rationale:** Code input is flexible (email, text, verbal). URL sharing is frictionless (one tap). Both are supported by the same backend.

### 3. Server Infrastructure ✓
**Decision:** Minimal REST API on Cloudflare Workers + Cloudflare Pages for hosting

**Stack:**
- **Client:** Cloudflare Pages (free tier, GitHub integration, replaces GitHub Pages)
  - All hosting on Cloudflare: Pages for client, Workers for API, D1 for state
  - Single provider, same custom domain, cleaner infra
- **API:** Cloudflare Workers (free tier: 100k requests/day)
- **State storage:** Cloudflare D1 (SQLite)
  - Each game is a row with serialized JSON state
  - Atomic writes, built-in schema, easy to query later
  - Analytics events can also be stored in D1 (separate table)
- **Infra-as-code:** Terraform (already in user's workflow)
- **CI/CD:** GitHub Actions (already in user's workflow)
- **DNS:** Cloudflare (already in use)

### 4. Notification / "It's Your Turn" ✓
**Decision:** Polling every 10 seconds

- Client polls `GET /games/:id` every 10s
- If `ETag` or `Last-Modified` changed → UI updates
- Cost: ~86k polls/day/player → still in free tier
- When player opens app, it instantly shows latest state from server

### 5. Offline Play ✓
**Decision:** Blocking approach — offline player's turn holds the game state

**Sync Model:**
1. Player takes a turn while offline → move is queued locally (localStorage) with timestamp + game ID
2. Server: Game state is saved with this player as `currentPlayer`
3. Other players CAN see the game but CANNOT take a turn (it's the offline player's turn)
4. When the offline player goes online:
   - Client checks for pending moves → syncs queue to server
   - Server validates the move against current state
   - Since no one else could play while offline, the move is never stale
   - Server applies the move → returns latest state
   - Client updates UI with server state

**Rules:**
- Players can only take their own turns (never another player's)
- Single device per player per game (no cross-device syncing for now)
- No turn timeout (game blocks until offline player returns)
- Queued moves are never stale — game can't advance past the offline player

### 6. Game Creation Flow ✓
**Decision:** Host configures everything up front, then humans join.

**Flow:**
1. Host opens "Create Game" → picks:
   - Total players (2-4)
   - Which slots are human (host + guests) vs AI
   - For AI slots: which AI persona to use
2. Game is created with the configuration
3. Share code is generated and displayed to host
4. Game state is saved to server (D1)
5. Game is now "awaiting" — host can start or wait

### 7. Player Joining & Game Start ✓
**Decision:** Humans join via share code. Host controls when the game starts.

**Rules:**
- Host can start the game even if not all human slots are filled (AI fills empty slots)
- No spectators — only the configured players participate
- Once the game starts, no new players can join
- Maximum 4 players total (including host)
- Human slots are fixed — when a human joins, they take the next available human slot
- Each human must enter a name when joining

### 8. Join Flow UX ✓
**Decision:** Option C — URL auto-join with name entry

**Flow:**
1. User clicks link `yoursite.com/join/ABC12`
2. App auto-fetches game state from server
3. Shows game info: players, round, current state
4. If user is configured as a human player in this game → prompts for name
5. User enters name → takes their assigned seat
6. If game hasn't started: shows the lobby
7. If game is in progress: shows current state, waits for their turn
8. If user is NOT a human player in this game: shows "You're not a player in this game" message

**Manual code entry:** Same flow but user types the code into a "Join Game" dialog on the main site.

### 9. Client-Side API Module ✓
**Decision:** Thin `network/` module — game logic untouched

**Structure:**
```
src/app/
├── game/          ← existing, stays untouched
├── player/        ← existing, stays untouched
├── ai/            ← existing, stays untouched
├── network/       ← NEW
│   ├── api.ts     ← REST client (fetch wrappers)
│   ├── sync.ts    ← offline queue manager
│   └── types.ts   ← shared types for server responses
└── ui/            ← existing, extended
    ├── ui.ts
    └── join.ts    ← NEW (join game UI)
```

**Key principle:** The network layer is transparent to the game logic.
- ALL games go through the network layer (AI games + human games)
- The API module doesn't know about game types — it just syncs state
- `game/state.ts` (localStorage) stays as the source of truth for local persistence
- `network/` wraps it with server sync

**Data flow:**
```
GameClient.play(cards)
    → game.playCards()        ← existing game logic (unchanged)
    → sync.queueMove(move)    ← save to localStorage queue
    → sync.flush()            ← push queued moves to server
    → api.patchGame(id, state) ← persist to D1
```

### 10. API Access Control ✓
**Decision:** Option B — Game ID + per-player session token

**Flow:**
1. Share link: `yoursite.com/join/ABC12` (no secret in URL)
2. User clicks → app fetches game state (read-only, rate-limited)
3. App shows: "This game has X human slots. Enter your name to join."
4. User enters name → server responds with a per-player session token
5. All subsequent API calls use the session token: `PATCH /api/games/:id?token=SESSION_TOKEN`
6. Server validates: "Is this token valid for this game? Is it this player's turn?"

**Security characteristics:**
- No secret in the share URL (clean, no token leakage in referrer/logs)
- Read access requires only the game ID (rate-limited, brute-force impractical)
- Write access requires a claimed session token (per-player, server-generated)
- Turn validation on every move (server is the source of truth)
- HTTPS via Cloudflare (encrypts all transit, prevents packet sniffing)

**Threat model summary:**
- Packet sniffing → HTTPS (Cloudflare)
- Brute force → Rate limiting + 5-char alphanum = 1.2B combinations
- Uninvited guests → Session tokens only issued to configured player slots
- Out-of-turn moves → Server validates turn order
- Link forwarding → Social engineering (inherent to any link-based system)

### 11. Game Creation UI ✓
**Decision:** Minimal changes — extend existing UI

**Approach:**
- Reuse existing player slot setup (no new modal or panel)
- Add "Human" as a new option in the existing AI persona dropdown (comes first)
- When any additional slot has "Human" selected:
  - "Start" button becomes "Create" button
  - Show the share code and share link UI
  - The +/- AI buttons become +/- Player buttons
- When no human slots are selected: behavior is unchanged (AI-only game, "Start" button)

**Rationale:** Minimal visual change, familiar interaction pattern, no new screens.

### 12. D1 Game State Schema ✓
**Decision:** Three tables — games, player_tokens, analytics

```sql
CREATE TABLE games (
    id TEXT PRIMARY KEY,           -- 5-char alphanumeric (e.g., "K9M2P")
    state TEXT NOT NULL,           -- Full GameState JSON
    created_at TEXT NOT NULL,      -- ISO 8601 timestamp
    updated_at TEXT NOT NULL       -- ISO 8601 timestamp (for polling)
);

CREATE TABLE players (
    game_id TEXT NOT NULL REFERENCES games(id),
    player_index INTEGER NOT NULL,
    token TEXT NOT NULL UNIQUE,     -- Per-player session token (SHA-256 hash)
    player_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (game_id, player_index)
);

CREATE TABLE analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    event_type TEXT NOT NULL,       -- "game_init", "move", "round_played", etc.
    data TEXT NOT NULL,             -- JSON event data
    created_at TEXT NOT NULL
);
```

**Key decisions:**
- **`state` is raw JSON** — server doesn't parse, just stores and returns
- **No game-level access token** — not needed right now, per-player tokens handle all write access
- **`players` separate table** — one row per claimed player slot, stores a hash of the session token
- **`analytics` separate table** — batched events from client, written in bulk
- **Hybrid analytics**: Client batches events into the PATCH request alongside game state
  - Server writes game state + analytics in one transaction
  - No extra network roundtrips
  - Example: `{ "state": { ... }, "analytics": [{ "event": "move", "data": {...} }] }`

### 13. Test Strategy for Network Layer ✓
**Decision:** Option C — mixed unit + integration tests

**Split:**
- **Unit tests** (mocked fetch): `test_api.ts` — test thin HTTP client
- **Unit tests** (localStorage mock): `test_sync.ts` — test offline queue logic
- **Integration tests** (Miniflare + D1): `test_server.ts` — test real HTTP + real D1

**Why Miniflare:** Cloudflare's official local runtime for Workers. Spins up a real Workers instance with real D1 (in-memory SQLite). No abstraction layer, no interface mocking. Tests the actual Worker code as it runs in production.

### 14. Hosting Transition ✓
**Decision:** Cloudflare Pages for client + Cloudflare Workers for API + D1 for state

- All hosting on Cloudflare: Pages for client, Workers for API, D1 for state
- Single provider, same custom domain, cleaner infra
- Replaces GitHub Pages for the client
- DNS already in Cloudflare

### 15. Analytics Data Flow ✓
**Decision:** Hybrid — batched into game state PATCH requests

- Client batches analytics events into the PATCH request alongside game state
- Server writes game state + analytics in one transaction
- No extra network roundtrips
- Example: `{ "state": { ... }, "analytics": [{ "event": "move", "data": {...} }] }`

### 16. Implementation Phases ✓
**Decision:** 6 phases, independently deployable

| Phase | What's built | What you can do |
|-------|-------------|-----------------|
| **P1: Server skeleton** | Cloudflare Worker + D1 schema + 4 API endpoints | Create/read games via API |
| **P2: Network client** | `network/api.ts` + `network/sync.ts` + unit tests | Client syncs to server, offline queue works |
| **P3: Game creation UI** | "Create" button, share code display, human dropdown | Create games, see share codes |
| **P4: Join flow** | Join game UI, session token, name entry | Humans join via share code |
| **P5: Host start + sync** | Host starts game, polling detects changes | Full async multiplayer |
| **P6: Deployment** | Terraform + GitHub Actions, Cloudflare Pages, D1 | Live at custom domain |

**Order:** Start with P1 (server first), then build client integration on top. Verify the server contract before tying up client code.

## Notes

- Current codebase: pure client-side, localStorage persistence, AI + hot-seat
- No server infrastructure exists today
- Goal: ADD minimal server, keep game logic 100% client-side
- Max 4 players total
- Share code is out-of-band (email, text, etc.)
