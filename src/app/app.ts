import type { Analytics as AnalyticsClass } from "./analytics.js";
import { Analytics } from "./analytics.js";
import type { Card } from "./game/deck.js";
import type { Deck } from "./game/deck.js";
import type { Game } from "./game/game.js";
import type { GameClient } from "./game/client.js";
import { Deck as DeckClass, Game as GameClass, GameClient as GameClientClass, StateManager } from "./game/index.js";
import type { Player } from "./player/base.js";
import type { AIPlayer } from "./player/ai.js";
import { createPlayer, PLAYER_TYPES } from "./player/index.js";
import { AI_PERSONAS } from "./ai/personas.js";
import { log } from "./utils.js";
import { UI as UI } from "./ui.js";

export interface AppOptions {
  stateKey?: string;
  DeckClass?: typeof Deck;
  GameClass?: typeof Game;
  UIClass?: typeof UI;
  AnalyticsClass?: typeof Analytics;
}

export class App {
  analytics: AnalyticsClass;
  gameClient: GameClient;
  ui: UI;
  setTimeout: ((_fn: () => void, _ms: number) => number) | undefined;
  humanPlayer!: Player | null;
  gameLoaded = false;
  selectedAI: string;
  aiPlayers: Player[];
  numAIPlayers: number;
  lastRoundWinnerIndex: number | null = null;

  /**
   * Creates a new app instance with dependencies.
   * @param gameClient The game client instance.
   * @param ui The UI instance.
   * @param analytics The analytics instance.
   */
  constructor(gameClient: GameClient, ui: UI, analytics: AnalyticsClass = new Analytics()) {
    this.analytics = analytics;
    this.gameClient = gameClient;
    this.attachHooks(); // attach analytics hooks

    this.ui = ui;
    this.setTimeout = typeof window !== "undefined" ? setTimeout.bind(window) : undefined;

    this.ui.init();
    this.ui.on("playClicked", () => this.handleHumanPlay());
    this.ui.on("passClicked", () => this.handleHumanPass());
    this.ui.on("newGameClicked", () => this.handleNewGameClick());
    this.ui.on("cancelClicked", () => this.handleCancelClick());
    this.ui.on("resignClicked", () => this.handleResignClick());
    this.ui.on("resetClicked", () => this.handleResetButtonClick());
    this.ui.on("startClicked", () => this.handleStartGameClick());
    this.ui.on("aiChanged", (data: unknown) => {
      const { persona, playerIndex } = data as { persona: string; playerIndex: number };
      this.handleAISelection(persona, playerIndex);
    });
    this.ui.on("addAIPlayerClicked", () => this.handleAddAIPlayerClick());
    this.ui.on("removeAIPlayerClicked", () => this.handleRemoveAIPlayerClick());
    this.ui.on("cardClicked", (card: unknown) => this.handleCardClick(card as Card));
    this.ui.on("historyClicked", () => this.ui.openHistory());
    this.ui.on("historyClosed", () => this.ui.closeHistory());

    this.selectedAI = AI_PERSONAS.random.name;
    this.aiPlayers = [];
    this.numAIPlayers = 1;
  }

  attachHooks(): void {
    this.gameClient.attachHooks(this.analytics);
  }

  /**
   * Clears localStorage.
   */
  clearStorage(): void {
    localStorage.clear();
  }

  /**
   * Creates a new AI player with the "Random" persona.
   * @returns The created AI player.
   */
  async addAIPlayer(): Promise<Player> {
    const aiPlayer = await createPlayer({
      gameClient: this.gameClient,
      type: PLAYER_TYPES.AI,
      number: this.numAIPlayers,
      persona: AI_PERSONAS.random.name,
      id: crypto.randomUUID(),
    });
    this.aiPlayers.push(aiPlayer);
    this.numAIPlayers++;
    return aiPlayer;
  }

  /**
   * Removes the last AI player.
   */
  removeAIPlayer(): void {
    if (this.aiPlayers.length > 0) {
      this.aiPlayers.pop();
      this.numAIPlayers--;
    }
  }

  handleAISelection(selectedAI: string, playerIndex?: number): void {
    this.selectedAI = selectedAI;
    // Determine which AI player slot to update
    const aiIndex = playerIndex !== undefined ? playerIndex : 1;
    // Update AI player persona if it exists
    const ai = this.aiPlayers[aiIndex - 1];
    if (ai && ai.type === PLAYER_TYPES.AI) {
      this.gameClient.setAIPersona(aiIndex, selectedAI);
    }
    if (this.humanPlayer && this.aiPlayers.length > 0) {
      this.gameClient.setPlayers([this.humanPlayer, ...this.aiPlayers]);
      this.ui.render();
    }
  }

  async handleAddAIPlayerClick(): Promise<void> {
    const aiPlayer = await this.addAIPlayer();
    // Update game client with the new player list
    if (this.humanPlayer) {
      this.gameClient.setPlayers([this.humanPlayer, ...this.aiPlayers]);
    }
    this.ui.render();
  }

  handleRemoveAIPlayerClick(): void {
    this.removeAIPlayer();
    // Update game client with the new player list
    if (this.humanPlayer) {
      this.gameClient.setPlayers([this.humanPlayer, ...this.aiPlayers]);
    }
    this.ui.render();
  }

  /**
   * Highlights the round winner with green. The green stays until they play their first card in the next round.
   * Round winner gets green ONLY (no blue highlight).
   */
  highlightRoundWinner(): void {
    // Skip highlighting if the game ended via resignation
    if (this.gameClient.game?.gameState?.resigned) return;
    // Only highlight when a round just ended
    if (!this.gameClient.game?.gameState?.roundEnded) return;
    // Clear the flag so we don't keep highlighting on subsequent renders
    this.gameClient.game.gameState.roundEnded = false;

    const winnerIndex = this.gameClient.getLastPlayerToPlay?.() ?? this.gameClient.getCurrentPlayerIndex();
    // Save the old winner index before updating
    const prevWinnerIndex = this.lastRoundWinnerIndex;
    this.lastRoundWinnerIndex = winnerIndex;
    const handDiv = document.getElementById(`player-hand-${winnerIndex}`);
    if (!handDiv) return;

    // Remove green from previous round winner
    if (prevWinnerIndex !== null && prevWinnerIndex !== winnerIndex) {
      const prevWinnerDiv = document.getElementById(`player-hand-${prevWinnerIndex}`);
      if (prevWinnerDiv) {
        prevWinnerDiv.classList.remove("round-winner");
      }
    }
    // Add green to the new round winner (blue is handled separately by renderPlayerHands)
    handDiv.classList.add("round-winner");
  }

  /**
   * Clears the round winner green highlight when they make their first play.
   * Does NOT clear the highlight when the game is over (game winner stays green).
   */
  clearRoundWinnerHighlight(): void {
    if (this.lastRoundWinnerIndex === null) return;
    // Don't clear the highlight when the game is over — game winner stays green
    if (this.gameClient.isGameOver()) return;
    const handDiv = document.getElementById(`player-hand-${this.lastRoundWinnerIndex}`);
    if (handDiv) {
      handDiv.classList.remove("round-winner");
    }
    this.lastRoundWinnerIndex = null;
  }

  handleAITurn(): void {
    const aiPlayer = this.gameClient.getCurrentPlayer() as AIPlayer;
    if (aiPlayer.type !== PLAYER_TYPES.AI) {
      return;
    }

    log(`handleAITurn: Calling takeTurn() for ${aiPlayer.ai.persona}`);
    const move = aiPlayer.takeTurn();
    log(`handleAITurn: takeTurn() for ${aiPlayer.ai.persona} returned: ${JSON.stringify(move)}`);

    if (move && move.length > 0) {
      log(`handleAITurn: ${aiPlayer.ai.persona} is playing cards.`);
      this.gameClient.play(move);
    } else {
      log(`handleAITurn: ${aiPlayer.ai.persona} is passing turn.`);
      this.gameClient.pass();
    }

    this.clearRoundWinnerHighlight();
    this.ui.render();
    this.highlightRoundWinner();
    this.nextTurn();
  }

  handleCardClick(card: Card): void {
    this.gameClient.toggleCardSelection(card);
    this.ui.renderSelectedCards();
  }

  async handleNewGameClick(): Promise<void> {
    log("Game initialized");
    this.gameClient.clearPlayHistory();
    this.gameClient.save();
    await this.init();
  }

  handleCancelClick(): void {
    // If during resignation confirmation, cancel the resignation flow
    const game = this.gameClient.game;
    if (game && game.gameState && game.gameState.resignConfirming) {
      log("Cancel clicked - dismissing resignation confirmation");
      game.gameState.resignConfirming = false;
      this.ui.updateButtonStates();
      return;
    }
    log("Cancel clicked - clearing selected cards");
    this.gameClient.clearSelectedCards();
    this.ui.renderSelectedCards();
  }

  /**
   * Handles the resign button click:
   * - First click: toggles resignConfirming to show confirmation state
   * - Second click (when confirming): calls game.resign()
   */
  handleResignClick(): void {
    const game = this.gameClient.game;
    if (!game) {
      log("Cannot resign: game not available");
      return;
    }
    const gameState = game.gameState;
    if (gameState.resignConfirming) {
      // Confirming: actually resign
      log("Resign confirmed");
      const playerIndex = this.gameClient.getCurrentPlayerIndex();
      this.gameClient.resign(playerIndex);
      gameState.resignConfirming = false;
      this.ui.updateButtonStates();
      this.ui.render();
      this.ui.displayMessage("You resigned", "resign");
      this.clearRoundWinnerHighlight();
    } else {
      // First click: show confirmation
      log("Resign clicked - showing confirmation");
      gameState.resignConfirming = true;
      this.ui.updateButtonStates();
    }
  }

  handleResetButtonClick(): void {
    log("Game reset");
    this.clearStorage();
    // Reset AI state before re-initializing
    this.numAIPlayers = 1;
    this.aiPlayers = [];
    this.lastRoundWinnerIndex = null;
    this.gameClient.reset();
    // Re-initialize with a fresh game (init creates players, sets them up, and deals)
    this.init();
  }

  handleStartGameClick(): void {
    log("Game started");
    // Set up all players (human + AI) and start the game
    const humanPlayer = this.gameClient.getFirstHumanPlayer();
    if (!humanPlayer) return;

    this.gameClient.start();
    this.ui.render();
    this.nextTurn();
  }

  handleHumanPlay(): void {
    this.ui.clearMessage();
    if (!this.gameClient.isGameStarted()) {
      this.gameClient.start();
      this.ui.render();
    }
    const selectedCards = this.gameClient.getSelectedCards();
    if (this.gameClient.isValidPlay(selectedCards)) {
      this.gameClient.play(selectedCards);
    } else {
      log("Invalid play", selectedCards);
      this.ui.displayMessage("Invalid play", "error");
    }
    this.clearRoundWinnerHighlight();
    this.ui.render();
    this.highlightRoundWinner();
    this.nextTurn();
  }

  handleHumanPass(): void {
    this.ui.clearMessage();
    if (!this.gameClient.isGameStarted()) {
      this.gameClient.start();
      this.ui.render();
    }
    const passSuccessful = this.gameClient.pass();
    if (!passSuccessful) {
      this.ui.displayMessage("You cannot pass on the first play of a round.", "error");
    }
    this.clearRoundWinnerHighlight();
    this.ui.render();
    this.highlightRoundWinner();
    this.nextTurn();
  }

  async init(): Promise<void> {
    // Create human player
    this.humanPlayer = await createPlayer({
      gameClient: this.gameClient,
      type: PLAYER_TYPES.HUMAN,
      number: 0,
      id: crypto.randomUUID(),
    });

    // Create AI players + deal
    await this.#startNewGame();
    this.gameClient.setPlayers([this.humanPlayer, ...this.aiPlayers]);

    // Render initial UI with dealt hands and start button
    this.ui.render();
  }

  /**
   * Creates AI players for a new game.
   * Uses saved AI configuration if available, otherwise defaults to 1 random AI.
   */
  async #startNewGame(): Promise<void> {
    const savedNumAIPlayers = this.gameClient.getNumAIPlayers();
    if (savedNumAIPlayers > 0) {
      this.numAIPlayers = savedNumAIPlayers;
      const aiPersonas = this.gameClient.getAIPersonas();

      this.aiPlayers = [];
      for (let i = 0; i < this.numAIPlayers; i++) {
        const persona = aiPersonas[i] || AI_PERSONAS.random.name;
        const aiPlayer = await createPlayer({
          gameClient: this.gameClient,
          type: PLAYER_TYPES.AI,
          number: i + 1,
          persona,
          id: crypto.randomUUID(),
        });
        this.aiPlayers.push(aiPlayer);
      }
    } else {
      this.numAIPlayers = 1;
      const aiPlayer = await createPlayer({
        gameClient: this.gameClient,
        type: PLAYER_TYPES.AI,
        number: 1,
        persona: AI_PERSONAS.random.name,
        id: crypto.randomUUID(),
      });
      this.aiPlayers = [aiPlayer];
    }
  }

  /**
   * Attempts to restore a saved game from localStorage.
   * If a saved game exists and is not over, restores player state.
   * Otherwise does nothing (game remains empty, ready for init()).
   * @returns true if a game was restored, false otherwise.
   */
  async #restoreIfAvailable(): Promise<boolean> {
    const loadedGameState = await this.gameClient.load(this.ui);
    if (loadedGameState.loaded && !loadedGameState.gameOver) {
      this.gameLoaded = true;
      this.numAIPlayers = this.gameClient.getNumAIPlayers();
      const aiPersonas = this.gameClient.getAIPersonas();

      // Create AI players with saved personas (load() already created player instances
      // with correct IDs, but we need AI instances for gameplay)
      this.aiPlayers = [];
      for (let i = 0; i < this.numAIPlayers; i++) {
        const persona = aiPersonas[i] || AI_PERSONAS.random.name;
        const aiPlayer = await createPlayer({
          gameClient: this.gameClient,
          type: PLAYER_TYPES.AI,
          number: i + 1,
          persona: persona || AI_PERSONAS.random.name,
          id: crypto.randomUUID(),
        });
        this.aiPlayers.push(aiPlayer);
      }

      // load() created a human player in gameState.players.
      // Use it (correct ID from saved state) + our AI instances.
      const restoredHumanPlayer = this.gameClient.game?.gameState?.players?.[0] as Player | undefined;
      const players = restoredHumanPlayer ? [restoredHumanPlayer, ...this.aiPlayers] : [...this.aiPlayers];
      this.gameClient.setPlayers(players, { skipDeal: true });
      this.ui.render();
      return true;
    }
    return false;
  }

  nextTurn(): void {
    log(
      `nextTurn called. Current player: ${this.gameClient.getCurrentPlayerIndex()}, type: ${
        this.gameClient.getCurrentPlayer()!.type
      }`
    );
    if (this.gameClient.isGameOver()) {
      return;
    }
    const currentPlayer = this.gameClient.getCurrentPlayer();
    const playerPassed = this.gameClient.game?.gameState?.playerPassed?.[this.gameClient.getCurrentPlayerIndex()];

    // If current player has passed, skip them quickly
    if (playerPassed && currentPlayer.type === PLAYER_TYPES.AI) {
      if (this.setTimeout) {
        this.setTimeout(() => this.nextTurn(), 200);
      }
      return;
    }

    if (currentPlayer.type === PLAYER_TYPES.AI) {
      if (this.setTimeout) {
        this.setTimeout(() => this.handleAITurn(), 750);
      }
    } else {
      log("Human player's turn. Waiting for user input.");
      // If it's a human player's turn, do nothing and wait for user input
      return;
    }
  }

  /**
   * Factory function to create an App instance with customizable dependencies.
   * Attempts to restore from localStorage first; if no saved game exists,
   * initializes a fresh game.
   * @param options Options for creating the app.
   * @returns A new App instance.
   */
  static async create(options: AppOptions = {}): Promise<App> {
    const {
      stateKey = StateManager.STATE_KEY,
      DeckClass: DeckCls = DeckClass,
      GameClass: GameCls = GameClass,
      UIClass: UICls = UI,
      AnalyticsClass: AnalyticsCls = Analytics,
    } = options;

    const deck = new DeckCls();
    const game = new GameCls(deck, stateKey);
    const gameClient = new GameClientClass(game);
    const app = new App(gameClient, new UICls(gameClient), new AnalyticsCls());

    // Attempt to restore from saved state first
    const restored = await app.#restoreIfAvailable();
    // Only initialize a fresh game if nothing was restored
    if (!restored) {
      await app.init();
    }
    return app;
  }
}
