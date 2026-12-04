import { AI } from "../src/app/ai/index.js";
import { AI_PERSONAS } from "../src/app/ai/personas.js";
import { Card, Game, GameClient } from "../src/app/game/index.js";
import { Player, PLAYER_TYPES, createPlayer } from "../src/app/player/index.js";
import { UI } from "../src/app/ui.js";

export class MockAmplitude {
  constructor() {
    this.events = [];
    this.error = new Error("Test analytics error");
    this.identifiedPlayer = null;
    this.Identify = class {
      constructor() {
        this._properties = {};
      }
      setOnce(key, value) {
        if (!this._properties.hasOwnProperty(key)) {
          this._properties[key] = value;
        }
        return this;
      }
      set(key, value) {
        this._properties[key] = value;
        return this;
      }
      add(key, value) {
        if (!this._properties.hasOwnProperty(key)) {
          this._properties[key] = 0;
        }
        this._properties[key] += value;
        return this;
      }
    };
  }

  track(eventType, payload) {
    this.events.push({ eventType, payload });
  }

  identify(player) {
    this.identifiedPlayer = player;
  }
}

export class MockAnalytics {
  constructor() {
    this.events = [];
  }

  gameInit(gameClient) {
    this.events.push({ eventType: "game_initialized", gameClient });
  }

  gameReset(gameClient) {
    this.events.push({ eventType: "game_reset", gameClient });
  }

  gameStarted(gameClient) {
    this.events.push({ eventType: "game_started", gameClient });
  }

  gameWon(gameClient) {
    this.events.push({ eventType: "game_won", gameClient });
  }

  gameResigned(gameClient) {
    this.events.push({ eventType: "game_resigned", gameClient });
  }

  roundPlayed(gameClient) {
    this.events.push({ eventType: "round_played", gameClient });
  }

  playerMoved(gameClient) {
    this.events.push({ eventType: "player_moved", gameClient });
  }

  playerPassed(gameClient) {
    this.events.push({ eventType: "player_passed", gameClient });
  }
}

export class MockAI extends AI {
  move: Card[] | undefined;
  validMoves: Card[][] | undefined;

  constructor(gameClient, move, persona = null) {
    super(gameClient, "mock", persona);
    this.move = move;
    this.validMoves = undefined;
    this.takeTurnCalled = false;
  }

  data() {
    return {
      id: this.id,
      type: this.type,
      name: this.name,
      isHuman: this.isHuman,
      game: this.gameClient.getId(),
    };
  }

  takeTurn(hand, playPile, _currentTurn, _playerHands) {
    this.takeTurnCalled = true;
    if (this.move !== undefined) {
      return this.move;
    }

    // If the play pile is empty, the AI must play a card.
    // For testing purposes, we'll make it play its lowest card.
    if (playPile.length === 0) {
      if (hand.length > 0) {
        return [hand[0]]; // Play the lowest card
      }
      return []; // No cards to play, effectively a pass (shouldn't happen in valid game start)
    }

    // Otherwise, simulate a pass for default behavior in tests
    return [];
  }

  findAllValidMoves(_hand, _playPile, _currentTurn, _allPlayerHands) {
    if (this.validMoves !== undefined) {
      return this.validMoves;
    }
    // Default: return a move if set, otherwise empty
    if (this.move && this.move.length > 0) {
      return [this.move];
    }
    return [];
  }
}

export class MockDeck {
  constructor() {
    this.cards = [
      new Card("3", "♠"),
      new Card("4", "♦"),
      new Card("5", "♣"),
      new Card("6", "♥"),
      new Card("7", "♠"),
      new Card("8", "♦"),
      new Card("9", "♣"),
      new Card("10", "♥"),
      new Card("J", "♠"),
      new Card("Q", "♦"),
      new Card("K", "♣"),
      new Card("A", "♥"),
      new Card("2", "♠"),
      new Card("3", "♦"),
      new Card("4", "♣"),
      new Card("5", "♥"),
      new Card("6", "♠"),
      new Card("7", "♦"),
      new Card("8", "♣"),
      new Card("9", "♥"),
      new Card("10", "♠"),
      new Card("J", "♦"),
      new Card("Q", "♣"),
      new Card("K", "♥"),
      new Card("A", "♠"),
      new Card("2", "♦"),
    ];
  }

  deal() {
    return [
      [
        new Card("3", "♠"),
        new Card("4", "♦"),
        new Card("5", "♣"),
        new Card("6", "♥"),
        new Card("7", "♠"),
        new Card("8", "♦"),
        new Card("9", "♣"),
        new Card("10", "♥"),
        new Card("J", "♠"),
        new Card("Q", "♦"),
        new Card("K", "♣"),
        new Card("A", "♥"),
        new Card("2", "♠"),
      ],
      [
        new Card("3", "♦"),
        new Card("4", "♣"),
        new Card("5", "♥"),
        new Card("6", "♠"),
        new Card("7", "♦"),
        new Card("8", "♣"),
        new Card("9", "♥"),
        new Card("10", "♠"),
        new Card("J", "♦"),
        new Card("Q", "♣"),
        new Card("K", "♥"),
        new Card("A", "♠"),
        new Card("2", "♦"),
      ],
    ];
  }

  shuffle() {}
}

export class MockGame extends Game {
  constructor(deck, stateKey) {
    super(deck, stateKey);
    this.loadCalled = false;
    this.playCardsCalled = false;
    this.passTurnCalled = false;
    this.initCalled = false;
    this.resignCalled = false;
    this.resetCalled = false;
    this.saveCalled = false;
    this.startCalled = false;

    this.onGameInitCalled = false;
    this.onGameResetCalled = false;
    this.onGameStartedCalled = false;
    this.onGameWonCalled = false;
    this.onGameResignedCalled = false;
    this.onPlayerMovedCalled = false;
    this.onPlayerPassedCalled = false;
    this.onRoundPlayedCalled = false;

    // Create a GameClient instance for this MockGame
    this.gameClient = new GameClient(this);

    this.hooks = {
      onGameInit: (_gameClient) => {
        this.onGameInitCalled = true;
      },
      onGameReset: (_gameClient) => {
        this.onGameResetCalled = true;
      },
      onGameStarted: (_gameClient) => {
        this.onGameStartedCalled = true;
      },
      onGameWon: (_gameClient) => {
        this.onGameWonCalled = true;
      },
      onGameResigned: (_gameClient) => {
        this.onGameResignedCalled = true;
      },
      onPlayerMoved: (_gameClient) => {
        this.onPlayerMovedCalled = true;
      },
      onPlayerPassed: (_gameClient) => {
        this.onPlayerPassedCalled = true;
      },
      onRoundPlayed: (_gameClient) => {
        this.onRoundPlayedCalled = true;
      },
    };

    // For testing load scenarios
    this.loadWillSucceed = false;
    this.gameOverOnLoad = false;
  }

  async load(ui) {
    this.loadCalled = true;
    if (this.loadWillSucceed) {
      this.gameState.gameOver = this.gameOverOnLoad;
      const loadedPlayerIds = this.gameState.players.map((p) => p.id);
      const loadedPlayerTypes = this.gameState.players.map((p) => p.type);

      this.gameState.players = await Promise.all(
        this.gameState.players.map(async (p, i) =>
          createPlayer({
            id: loadedPlayerIds[i],
            gameClient: new GameClient(this),
            type: loadedPlayerTypes[i],
            number: i,
            ui: ui,
            persona: p.type === PLAYER_TYPES.AI ? p.persona : null,
          })
        )
      );

      // Restore playerTypes from the loaded state
      this.gameState.playerTypes = loadedPlayerTypes;

      return { loaded: true, gameOver: this.gameOverOnLoad, loadedPlayerTypes };
    }
    return { loaded: false };
  }
  playCards() {
    this.playCardsCalled = true;
    super.playCards();
  }
  passTurn() {
    this.passTurnCalled = true;
    return super.passTurn();
  }
  init() {
    this.initCalled = true;
    super.init();
  }
  reset() {
    this.resetCalled = true;
    super.reset();
  }
  save() {
    this.saveCalled = true;
    super.save();
  }
  start() {
    this.startCalled = true;
    super.start();
  }
  resign(playerIndex) {
    this.resignCalled = true;
    super.resign(playerIndex);
  }
}

export class MockLocalStorage {
  constructor() {
    this.store = {};
  }

  clear() {
    this.store = {};
  }
  getItem(key) {
    return this.store[key] || null;
  }
  setItem(key, value) {
    this.store[key] = value;
  }
  removeItem(key) {
    delete this.store[key];
  }
}

export class MockPlayer extends Player {
  constructor(type, gameClient, number, persona = null) {
    super(type, gameClient, number);
    this.persona = persona; // Set persona to null if it's a human player
  }

  data() {
    return {
      id: this.id,
      type: this.type,
      number: this.number,
      persona: this.persona,
      game: this.gameClient.getId(),
    };
  }

  handleCardClick(_event) {}
}

export class MockUI {
  constructor(gameClient) {
    this.gameClient = gameClient;
    this.id = new UI(gameClient).id;
    this.initCalled = false;
    this.renderCalled = false;
    this._listeners = {};
    this.playButton = { style: { display: "" } };
    this.passButton = { style: { display: "" } };
    this.resignButton = { style: { display: "none" }, textContent: "Resign", disabled: false } as unknown as HTMLButtonElement;
    this.newGameButton = { style: { display: "" } };
    this.startGameButton = { style: { display: "" } };
    this.cancelButton = { style: { display: "" } };
    this.resetButton = { style: { display: "" } };
    this.addAIPlayerButton = { style: { display: "block" } };
    this.removeAIPlayerButton = { style: { display: "block" } };
    this.aiDropdown = { value: AI_PERSONAS.random.name };
    this.gameMessages = { textContent: "", classList: { add: () => {}, remove: () => {} } };
    this.playersHands = { innerHTML: "", appendChild: () => {} };
    this.playArea = { innerHTML: "", appendChild: () => {} };
    this.gameContent = { innerHTML: "", appendChild: () => {} };
  }

  on(eventName, listener) {
    if (!this._listeners[eventName]) {
      this._listeners[eventName] = [];
    }
    this._listeners[eventName].push(listener);
  }

  async emit(eventName, data) {
    if (this._listeners[eventName]) {
      await Promise.all(this._listeners[eventName].map((listener) => listener(data)));
    }
  }

  init() {
    this.initCalled = true;
  }
  render() {
    this.renderCalled = true;
  }
  displayMessage(message) {
    this.gameMessages.textContent = message;
  }
  clearMessage() {}
  createCardElement() {
    return { classList: { add: () => {}, remove: () => {} }, dataset: {}, addEventListener: () => {} };
  }
  renderCardsContainer() {}
  renderPlayArea() {}
  renderPlayerHand() {}
  renderPlayerHands() {}
  updateButtonStates() {}
  renderSelectedCards() {}
}
