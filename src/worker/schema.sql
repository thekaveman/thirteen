CREATE TABLE games (
    id TEXT PRIMARY KEY,
    state TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE players (
    game_id TEXT NOT NULL REFERENCES games(id),
    player_index INTEGER NOT NULL,
    token TEXT NOT NULL UNIQUE,
    player_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (game_id, player_index)
);

CREATE TABLE analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
);
