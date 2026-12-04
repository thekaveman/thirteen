import { afterEach, beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import * as sinon from "sinon";
import { AI_PERSONAS } from "../../src/app/ai/personas.js";
import { Card, Game, StateManager } from "../../src/app/game/index.js";
import { HumanPlayer, AIPlayer } from "../../src/app/player/index.js";
import { MockAI, MockDeck, MockUI } from "../mocks.ts";
import { GameClient } from "../../src/app/game/index.js";

const TEST_STATE_KEY = `${StateManager.STATE_KEY}-tests`;

describe("Game", () => {
  let game: Game;

  beforeEach(() => {
    localStorage.clear();
    game = new Game(new MockDeck(), TEST_STATE_KEY);
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe("Initialization", () => {
    it("should initialize with correct default game state", () => {
      expect(game.gameState.numPlayers).to.equal(0);
      expect(game.gameState.playerHands).to.be.an("array").that.is.empty;
      expect(game.gameState.playPile).to.be.an("array").that.is.empty;
      expect(game.gameState.currentPlayer).to.equal(0);
      expect(game.gameState.currentTurn).to.equal(0);
      expect(game.gameState.selectedCards).to.be.an("array").that.is.empty;
      expect(game.gameState.consecutivePasses).to.equal(0);
      expect(game.gameState.lastPlayerToPlay).to.equal(-1);
      expect(game.gameState.roundNumber).to.equal(1);
      expect(game.gameState.roundsWon).to.be.an("array").that.is.empty;
      expect(game.gameState.gameOver).to.be.false;
    });

    it("init() should reset all game state flags", () => {
      const originalGameId = game.id;
      const originalGamesWon = [1, 1];
      game.gameState.numPlayers = 2;
      game.gameState.playerHands = [[], [new Card("A", "♠")]];
      game.gameState.playPile = [new Card("7", "♠")];
      game.gameState.currentPlayer = 1;
      game.gameState.currentTurn = 5;
      game.gameState.selectedCards = [new Card("A", "♠")];
      game.gameState.consecutivePasses = 1;
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.roundNumber = 2;
      game.gameState.roundsWon = [1, 0];
      game.gameState.gamesWon = originalGamesWon;
      game.gameState.gameStarted = true;
      game.gameState.gameOver = true;
      game.gameState.roundEnded = true;
      game.gameState.resignConfirming = true;
      game.gameState.resigned = true;
      game.gameState.resignedPlayer = 0;

      game.init();

      expect(game.gameState.playerHands).to.have.lengthOf(game.gameState.numPlayers);
      expect(game.gameState.playPile).to.be.empty;
      expect(game.gameState.currentPlayer).to.equal(0);
      expect(game.gameState.currentTurn).to.equal(0);
      expect(game.gameState.selectedCards).to.be.empty;
      expect(game.gameState.consecutivePasses).to.equal(0);
      expect(game.gameState.lastPlayerToPlay).to.equal(-1);
      expect(game.gameState.roundNumber).to.equal(1);
      expect(game.gameState.roundsWon).to.deep.equal([0, 0]);
      expect(game.gameState.gamesWon).to.deep.equal(originalGamesWon);
      expect(game.id).to.equal(originalGameId);
      expect(game.gameState.gameStarted).to.be.false;
      expect(game.gameState.gameOver).to.be.false;
      expect(game.gameState.roundEnded).to.be.false;
      expect(game.gameState.resignConfirming).to.be.false;
      expect(game.gameState.resigned).to.be.false;
      expect(game.gameState.resignedPlayer).to.equal(-1);
    });
  });

  describe("Player Setup", () => {
    it("setPlayers() should initialize players and associated game state", () => {
      const players = [
        new HumanPlayer(new GameClient(game), 0),
        new AIPlayer(new GameClient(game), 1, new MockAI(new GameClient(game), [], "mock")),
      ];
      const originalGamesWon = [2, 1];
      game.gameState.gamesWon = originalGamesWon;

      game.setPlayers(players);

      expect(game.gameState.numPlayers).to.equal(players.length);
      expect(game.gameState.players).to.have.lengthOf(players.length);
      expect(game.gameState.playerTypes).to.deep.equal(["human", "ai"]);
      expect(game.gameState.numAIPlayers).to.equal(1);
      expect(game.gameState.aiPersonas).to.have.lengthOf(1);
      expect(game.gameState.roundsWon).to.have.lengthOf(players.length);
      expect(game.gameState.roundsWon).to.deep.equal([0, 0]);
      expect(game.gameState.gamesWon).to.deep.equal(originalGamesWon);
    });

    it("setPlayers() with skipDeal should not re-deal or reset game state", () => {
      const players = [
        new HumanPlayer(new GameClient(game), 0),
        new AIPlayer(new GameClient(game), 1, new MockAI(new GameClient(game), [], "mock")),
      ];

      // Pre-set game state to simulate a fully restored saved state
      game.gameState.numPlayers = 2;
      game.gameState.playerHands = [
        [new Card("A", "♠"), new Card("K", "♠")],
        [new Card("Q", "♠"), new Card("J", "♠")],
      ];
      game.gameState.playPile = [new Card("3", "♠")];
      game.gameState.roundsWon = [1, 0];
      game.gameState.playerPassed = [false, true];
      game.gameState.currentPlayer = 1;
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.consecutivePasses = 1;

      game.setPlayers(players, { skipDeal: true });

      // Player metadata should be set
      expect(game.gameState.numPlayers).to.equal(2);
      expect(game.gameState.playerTypes).to.deep.equal(["human", "ai"]);
      expect(game.gameState.numAIPlayers).to.equal(1);
      expect(game.gameState.aiPersonas).to.have.lengthOf(1);

      // Hands should be preserved (not re-dealt)
      expect(game.gameState.playerHands[0][0].rank).to.equal("A");
      expect(game.gameState.playerHands[0][0].suit).to.equal("♠");
      expect(game.gameState.playerHands[1][0].rank).to.equal("Q");
      expect(game.gameState.playerHands[1][0].suit).to.equal("♠");

      // Restored game state fields should NOT be overwritten
      expect(game.gameState.roundsWon).to.deep.equal([1, 0]);
      expect(game.gameState.playerPassed).to.deep.equal([false, true]);
      expect(game.gameState.currentPlayer).to.equal(1);
      expect(game.gameState.lastPlayerToPlay).to.equal(0);
      expect(game.gameState.consecutivePasses).to.equal(1);
      // playPile should be preserved (not touched)
      expect(game.gameState.playPile).to.have.lengthOf(1);
    });

    it("should save numAIPlayers and aiPersonas in setPlayers()", () => {
      game.gameState.numPlayers = 2;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new AIPlayer(new GameClient(game), 1, new MockAI(new GameClient(game), [], AI_PERSONAS.random.name)),
      ];

      game.setPlayers(game.gameState.players);

      expect(game.gameState.numAIPlayers).to.equal(1);
      expect(game.gameState.aiPersonas).to.have.lengthOf(1);
      expect(game.gameState.aiPersonas[0]).to.equal(AI_PERSONAS.random.name);
    });

    it("should save multiple AI personas in setPlayers()", () => {
      const aiPlayers = [
        new AIPlayer(new GameClient(game), 0, new MockAI(new GameClient(game), [], AI_PERSONAS.random.name)),
        new AIPlayer(new GameClient(game), 1, new MockAI(new GameClient(game), [], AI_PERSONAS.aggressive.name)),
        new AIPlayer(new GameClient(game), 2, new MockAI(new GameClient(game), [], AI_PERSONAS.conservative.name)),
      ];
      const players = [new HumanPlayer(new GameClient(game), 0), ...aiPlayers];
      game.setPlayers(players);

      expect(game.gameState.numAIPlayers).to.equal(3);
      expect(game.gameState.aiPersonas).to.deep.equal([
        AI_PERSONAS.random.name,
        AI_PERSONAS.aggressive.name,
        AI_PERSONAS.conservative.name,
      ]);
    });

    it("start() should deal cards and find starting player", () => {
      const players = [
        new HumanPlayer(new GameClient(game), 0),
        new AIPlayer(new GameClient(game), 1, new MockAI(new GameClient(game), [], "mock")),
      ];

      game.setPlayers(players);
      game.start();

      // Should have dealt cards (13 each for 2 players from the MockDeck)
      expect(game.gameState.playerHands[0]).to.have.lengthOf(13);
      expect(game.gameState.playerHands[1]).to.have.lengthOf(13);
      expect(game.gameState.currentPlayer).to.be.a("number");
      expect(game.gameState.lastPlayerToPlay).to.equal(game.gameState.currentPlayer);
      expect(game.gameState.gameStarted).to.be.true;
    });

    it("start() should initialize the game state for starting", () => {
      const players = [
        new HumanPlayer(new GameClient(game), 0),
        new AIPlayer(new GameClient(game), 1, new MockAI(new GameClient(game), [], "mock")),
      ];
      game.setPlayers(players);
      game.start();

      expect(game.gameState.gameStarted).to.be.true;
      expect(game.gameState.currentPlayer).to.be.oneOf([0, 1]);
      expect(game.gameState.lastPlayerToPlay).to.equal(game.gameState.currentPlayer);
    });
  });

  describe("Reset", () => {
    it("reset() should reset cumulative stats and generate a new ID", () => {
      const originalGameId = game.id;
      game.gameState.numPlayers = 2;
      game.gameState.gamesWon = [1, 2];
      game.gameState.gamesPlayed = [5, 3];
      game.gameState.gamesResigned = [0, 1];
      game.gameState.numAIPlayers = 2;

      game.reset();

      expect(game.id).to.not.equal(originalGameId);
      expect(game.gameState.gamesWon).to.deep.equal([0, 0]);
      expect(game.gameState.gamesPlayed).to.deep.equal([0, 0]);
      expect(game.gameState.gamesResigned).to.deep.equal([0, 0]);
      expect(game.gameState.numAIPlayers).to.equal(0);
      // Round state is NOT reset by reset() — that's setPlayers()/init() responsibility
    });

    it("reset() should trigger the onGameReset hook", () => {
      const hookSpy = sinon.spy();
      game.hooks.onGameReset = hookSpy;
      game.reset();
      expect(hookSpy.called).to.be.true;
    });
  });

  describe("Save and Load", () => {
    it("save() should save the game state to localStorage", () => {
      game.save();
      const savedGame = localStorage.getItem(TEST_STATE_KEY);
      expect(savedGame).to.exist;
      const parsedGame = JSON.parse(savedGame);
      expect(parsedGame.id).to.equal(game.id);
      expect(parsedGame.stateKey).to.equal(TEST_STATE_KEY);
    });

    it("load() should fail for invalid saved JSON", async () => {
      localStorage.setItem(TEST_STATE_KEY, "invalid json");
      try {
        await game.load(new MockUI(new GameClient(game)));
      } catch (e) {
        expect(e).to.be.an.instanceOf(SyntaxError);
      }
    });

    it("load() should not load if no saved state exists", async () => {
      const loaded = await game.load(new MockUI(new GameClient(game)));
      expect(loaded.loaded).to.be.false;
    });

    it("load() should not load if no ui is provided", async () => {
      game.save();
      const loaded = await game.load(null);
      expect(loaded.loaded).to.be.false;
    });

    it("load() should correctly rehydrate game data", async () => {
      const mockUI = new MockUI(new GameClient(game));
      const mockAI = new MockAI(new GameClient(game), [new Card("3", "♠")], AI_PERSONAS.random.name);
      const mockPlayers = [new AIPlayer(new GameClient(game), 0, mockAI), new HumanPlayer(new GameClient(game), 1)];

      game.setPlayers(mockPlayers);
      // setPlayers() doesn't deal cards; manually set up playerHands for the test
      game.gameState.numPlayers = 2;
      game.gameState.playerHands = [
        [new Card("K", "♠"), new Card("Q", "♠")],
        [new Card("J", "♠"), new Card("10", "♠")],
      ];
      game.gameState.playPile = [new Card("K", "♠"), new Card("K", "♦")];
      game.gameState.selectedCards = [new Card("A", "♠")];
      game.gameState.playerTypes = ["ai", "human"];
      game.save();

      const newGame = new Game(new MockDeck(), TEST_STATE_KEY);
      const loadedGameState = await newGame.load(mockUI);

      expect(loadedGameState.loaded).to.be.true;
      expect(newGame.id).to.equal(game.id);
      expect(localStorage.getItem(TEST_STATE_KEY)).to.exist;
      const loadedData = JSON.parse(localStorage.getItem(TEST_STATE_KEY)!);
      expect(loadedData.stateKey).to.equal(TEST_STATE_KEY);

      expect(loadedGameState.loadedPlayerTypes).to.deep.equal(game.gameState.playerTypes);

      expect(newGame.gameState.playerHands[0][0]).to.be.an.instanceOf(Card);
      expect(newGame.gameState.playPile[0]).to.be.an.instanceOf(Card);
      expect(newGame.gameState.selectedCards[0]).to.be.an.instanceOf(Card);

      expect(newGame.gameState.playPile[0].rank).to.equal("K");
      expect(newGame.gameState.playPile[0].suit).to.equal("♠");
      expect(newGame.gameState.selectedCards[0].rank).to.equal("A");
      expect(newGame.gameState.selectedCards[0].suit).to.equal("♠");
    });

    it("load() should preserve both player hands and playPile (full mid-game reload simulation)", async () => {
      const mockUI = new MockUI(new GameClient(game));
      const mockAI = new MockAI(new GameClient(game), [new Card("3", "♠")], AI_PERSONAS.random.name);
      const mockPlayers = [new AIPlayer(new GameClient(game), 0, mockAI), new HumanPlayer(new GameClient(game), 1)];

      game.setPlayers(mockPlayers);
      game.gameState.gameStarted = true;

      // Simulate mid-game: player 0 has 5 cards, player 1 has 8 cards, playPile has 2 cards
      game.gameState.playerHands[0] = [
        new Card("K", "♠"),
        new Card("Q", "♦"),
        new Card("J", "♣"),
        new Card("10", "♥"),
        new Card("9", "♠"),
      ];
      game.gameState.playerHands[1] = [
        new Card("A", "♠"),
        new Card("2", "♦"),
        new Card("3", "♥"),
        new Card("4", "♣"),
        new Card("5", "♠"),
        new Card("6", "♦"),
        new Card("7", "♥"),
        new Card("8", "♣"),
      ];
      game.gameState.playPile = [new Card("3", "♠"), new Card("3", "♦")];
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.currentPlayer = 1;
      game.gameState.consecutivePasses = 0;
      game.gameState.roundNumber = 2;
      game.save();

      // Simulate loading from a fresh game instance (like a browser refresh)
      const newGame = new Game(new MockDeck(), TEST_STATE_KEY);
      const loadedGameState = await newGame.load(mockUI);

      expect(loadedGameState.loaded).to.be.true;

      // Both hands should be preserved exactly
      expect(newGame.gameState.playerHands[0]).to.have.lengthOf(5);
      expect(newGame.gameState.playerHands[0][0].rank).to.equal("K");
      expect(newGame.gameState.playerHands[1]).to.have.lengthOf(8);
      expect(newGame.gameState.playerHands[1][0].rank).to.equal("A");

      // PlayPile should also be preserved
      expect(newGame.gameState.playPile).to.have.lengthOf(2);
      expect(newGame.gameState.playPile[0].rank).to.equal("3");
      expect(newGame.gameState.playPile[0].suit).to.equal("♠");

      // Other state should be preserved too
      expect(newGame.gameState.currentPlayer).to.equal(1);
      expect(newGame.gameState.lastPlayerToPlay).to.equal(0);
      expect(newGame.gameState.roundNumber).to.equal(2);
      expect(newGame.gameState.gameStarted).to.be.true;
    });

    it("load() should initialize playerPassed if missing (backward compat)", async () => {
      game.gameState.numPlayers = 3;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
        new HumanPlayer(new GameClient(game), 2),
      ];
      game.gameState.playerPassed = [true, false, false];
      game.save();

      // Manually remove playerPassed from saved state to simulate old save format
      const saved = localStorage.getItem(TEST_STATE_KEY);
      const parsed = JSON.parse(saved);
      delete parsed.gameState.playerPassed;
      localStorage.setItem(TEST_STATE_KEY, JSON.stringify(parsed));

      const newGame = new Game(new MockDeck(), TEST_STATE_KEY);
      const loaded = await newGame.load(new MockUI(new GameClient(newGame)));
      expect(loaded.loaded).to.be.true;
      expect(newGame.gameState.playerPassed).to.deep.equal([false, false, false]);
    });

    it("playHistory should be saved to localStorage with the rest of the state", () => {
      game.gameState.currentPlayer = 0;
      game.gameState.numPlayers = 2;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
      ];
      const card = new Card("K", "♠");
      game.gameState.playerHands = [[card], []];
      game.gameState.selectedCards = [card];
      game.gameState.playHistory = [{ round: 1, playerIndex: 0, action: "play", cards: [card] }];

      game.save();

      const saved = localStorage.getItem(TEST_STATE_KEY);
      expect(saved).to.exist;
      const parsed = JSON.parse(saved);
      expect(parsed.gameState.playHistory).to.have.lengthOf(1);
      expect(parsed.gameState.playHistory[0].action).to.equal("play");
    });

    it("playHistory should be loaded from localStorage and restored", async () => {
      const card = new Card("A", "♥");
      game.gameState.currentPlayer = 0;
      game.gameState.numPlayers = 1;
      game.gameState.players = [new HumanPlayer(new GameClient(game), 0)];
      game.gameState.playerHands = [[card]];
      game.gameState.selectedCards = [card];
      game.gameState.playHistory = [{ round: 1, playerIndex: 0, action: "play", cards: [card] }];

      game.save();

      const newGame = new Game(new MockDeck(), TEST_STATE_KEY);
      const loaded = await newGame.load(new MockUI(new GameClient(newGame)));

      expect(loaded.loaded).to.be.true;
      expect(newGame.gameState.playHistory).to.have.lengthOf(1);
      expect(newGame.gameState.playHistory[0].round).to.equal(1);
      expect(newGame.gameState.playHistory[0].playerIndex).to.equal(0);
      expect(newGame.gameState.playHistory[0].action).to.equal("play");
    });

    it("should migrate missing playHistory field during load", async () => {
      const card = new Card("A", "♠");
      game.gameState.currentPlayer = 0;
      game.gameState.numPlayers = 1;
      game.gameState.players = [new HumanPlayer(new GameClient(game), 0)];
      game.gameState.playerHands = [[card]];
      game.save();

      // Simulate old save without playHistory
      const saved = JSON.parse(localStorage.getItem(TEST_STATE_KEY)!);
      delete saved.gameState.playHistory;
      localStorage.setItem(TEST_STATE_KEY, JSON.stringify(saved));

      const newGame = new Game(new MockDeck(), TEST_STATE_KEY);
      const loaded = await newGame.load(new MockUI(new GameClient(newGame)));

      expect(loaded.loaded).to.be.true;
      expect(newGame.gameState.playHistory).to.be.an("array").that.is.empty;
    });

    it("should preserve history after init() on a loaded game-over state", async () => {
      const card = new Card("K", "♠");
      game.gameState.currentPlayer = 0;
      game.gameState.numPlayers = 2;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
      ];
      game.gameState.playerHands = [[card], []];
      game.gameState.selectedCards = [card];
      game.gameState.playHistory = [{ round: 1, playerIndex: 0, action: "play", cards: [card] }];
      game.gameState.gameOver = true;
      game.gameState.gameStarted = false;

      game.save();

      // Simulate loading and re-initializing (as App does)
      const newGame = new Game(new MockDeck(), TEST_STATE_KEY);
      const loaded = await newGame.load(new MockUI(new GameClient(newGame)));

      // After load, history is still present (it was restored from saved state)
      expect(loaded.loaded).to.be.true;
      expect(newGame.gameState.playHistory).to.have.lengthOf(1);

      // After init(), history should STILL be present (init doesn't clear it)
      newGame.init();
      expect(newGame.gameState.playHistory).to.have.lengthOf(1);

      // After setPlayers (skipDeal), history should STILL be present
      newGame.setPlayers([
        new HumanPlayer(new GameClient(newGame), 0),
        new HumanPlayer(new GameClient(newGame), 1),
      ], { skipDeal: true });
      expect(newGame.gameState.playHistory).to.have.lengthOf(1);
    });

    it("should have empty history for a fresh game (no saved state)", async () => {
      const newGame = new Game(new MockDeck(), TEST_STATE_KEY);
      const loaded = await newGame.load(new MockUI(new GameClient(newGame)));

      expect(loaded.loaded).to.be.false;

      // After init(), history should be empty (fresh game)
      newGame.init();
      expect(newGame.gameState.playHistory).to.be.an("array").that.is.empty;
    });

    it("should clear history when clearPlayHistory() + save() is called before init()", async () => {
      const card = new Card("K", "♠");
      game.gameState.currentPlayer = 0;
      game.gameState.numPlayers = 2;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
      ];
      game.gameState.playerHands = [[card], []];
      game.gameState.selectedCards = [card];
      game.gameState.playHistory = [{ round: 1, playerIndex: 0, action: "play", cards: [card] }];
      game.gameState.gameOver = true;
      game.gameState.gameStarted = false;

      game.save();

      // Simulate "New Game" button flow: clearPlayHistory() + save() before init()
      const newGame = new Game(new MockDeck(), TEST_STATE_KEY);
      const gc = new GameClient(newGame);

      // Clear and persist (as handleNewGameClick does)
      gc.clearPlayHistory();
      gc.save();

      // Now load should see empty history
      await newGame.load(new MockUI(gc));
      expect(newGame.gameState.playHistory).to.be.an("array").that.is.empty;

      // After init(), still empty
      newGame.init();
      expect(newGame.gameState.playHistory).to.be.an("array").that.is.empty;
    });

    it("should preserve history after load when no explicit clear is called", async () => {
      const card = new Card("K", "♠");
      game.gameState.currentPlayer = 0;
      game.gameState.numPlayers = 2;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
      ];
      game.gameState.playerHands = [[card], []];
      game.gameState.selectedCards = [card];
      game.gameState.playHistory = [{ round: 1, playerIndex: 0, action: "play", cards: [card] }];
      game.gameState.gameOver = true;
      game.gameState.gameStarted = false;

      game.save();

      // Simulate page reload after game ends (no button handler called)
      const newGame = new Game(new MockDeck(), TEST_STATE_KEY);
      const gc = new GameClient(newGame);

      // Load without any explicit clearing
      const loaded = await newGame.load(new MockUI(gc));
      expect(loaded.loaded).to.be.true;
      expect(newGame.gameState.playHistory).to.have.lengthOf(1);

      // After init() (as App would call), history is preserved
      newGame.init();
      expect(newGame.gameState.playHistory).to.have.lengthOf(1);

      // After setPlayers() (without skipDeal), history is still preserved
      newGame.setPlayers([
        new HumanPlayer(new GameClient(newGame), 0),
        new HumanPlayer(new GameClient(newGame), 1),
      ]);
      expect(newGame.gameState.playHistory).to.have.lengthOf(1);
    });
  });

  describe("Gameplay", () => {
    it("nextPlayer() should cycle through players", () => {
      game.gameState.numPlayers = 2;
      game.gameState.currentPlayer = 0;
      game.nextPlayer();
      expect(game.gameState.currentPlayer).to.equal(1);
      game.nextPlayer();
      expect(game.gameState.currentPlayer).to.equal(0);
    });

    it("passTurn() should not be allowed on the first play of a round", () => {
      game.gameState.playPile = [];
      const originalState = { ...game.gameState };
      const passSuccessful = game.passTurn();
      expect(passSuccessful).to.be.false;
      expect(game.gameState.currentPlayer).to.equal(originalState.currentPlayer);
      expect(game.gameState.consecutivePasses).to.equal(originalState.consecutivePasses);
    });

    it("passTurn() should increment passes and switch player", () => {
      game.gameState.numPlayers = 3;
      game.gameState.currentPlayer = 0;
      game.gameState.consecutivePasses = 0;
      game.gameState.playPile = [new Card("3", "♠")];
      game.gameState.selectedCards = [new Card("A", "♠")];

      const passSuccessful = game.passTurn();

      expect(passSuccessful).to.be.true;
      expect(game.gameState.currentPlayer).to.equal(1);
      expect(game.gameState.selectedCards).to.be.empty;
      expect(game.gameState.consecutivePasses).to.equal(1);
    });

    it("playCards() should update game state correctly", () => {
      game.gameState.currentPlayer = 0;
      game.gameState.numPlayers = 2;
      const cardToPlay = new Card("4", "♠");
      game.gameState.playerHands = [[cardToPlay, new Card("5", "♠")], []];
      game.gameState.selectedCards = [cardToPlay];
      game.gameState.playPile = [];
      game.gameState.currentTurn = 1;
      game.gameState.consecutivePasses = 1;

      game.playCards();

      expect(game.gameState.playerHands[0]).to.have.lengthOf(1);
      expect(game.gameState.playPile).to.have.lengthOf(1);
      expect(game.gameState.playPile[0].value).to.equal(Card.getValue("4", "♠"));
      expect(game.gameState.selectedCards).to.be.empty;
      expect(game.gameState.currentPlayer).to.equal(1);
      expect(game.gameState.consecutivePasses).to.equal(0);
      expect(game.gameState.lastPlayerToPlay).to.equal(0);
      expect(game.gameState.gameOver).to.be.false;
    });

    it("playCards() should end the game when a player plays their last card", () => {
      game.gameState.currentPlayer = 0;
      game.gameState.numPlayers = 2;
      const cardToPlay = new Card("4", "♠");
      game.gameState.playerHands = [[cardToPlay], []];
      game.gameState.selectedCards = [cardToPlay];
      game.gameState.gamesWon = [0, 0];

      game.playCards();

      expect(game.gameState.gameOver).to.be.true;
      expect(game.gameState.gamesWon[0]).to.equal(1);
    });

    it("win() should update game state correctly", () => {
      game.gameState.numPlayers = 2;
      game.gameState.currentPlayer = 0;
      game.gameState.gamesWon = [0, 0];
      game.gameState.roundsWon = [0, 0];
      game.gameState.playPile = [new Card("A", "♠")];
      game.gameState.gameStarted = true;

      game.win();

      expect(game.gameState.gameOver).to.be.true;
      expect(game.gameState.gameStarted).to.be.false;
      expect(game.gameState.gamesWon[0]).to.equal(1);
      expect(game.gameState.roundsWon[0]).to.equal(1);
      expect(game.gameState.playPile).to.have.lengthOf(1);
    });

    // roundEnded flag behavior

    describe("roundEnded flag", () => {
      it("should be initialized to false", function () {
        expect(game.gameState.roundEnded).to.be.false;
      });

      it("should be set to true when round ends via play (all others passed)", function () {
        const aiPlayers = [new AIPlayer(new GameClient(game), 1, new MockAI(new GameClient(game), [], "mock"))];
        const players = [new HumanPlayer(new GameClient(game), 0), ...aiPlayers];
        game.setPlayers(players);
        game.gameState.lastPlayerToPlay = 0;
        // Must set playerPassed AFTER setPlayers() since it resets playerPassed
        game.gameState.playerPassed = [false, true];
        game.gameState.numPlayers = 2;

        game.playCards();

        expect(game.gameState.roundEnded).to.be.true;
      });

      it("should be set to true when round ends via pass (all others passed)", function () {
        const aiPlayers = [new AIPlayer(new GameClient(game), 1, new MockAI(new GameClient(game), [], "mock"))];
        const players = [new HumanPlayer(new GameClient(game), 0), ...aiPlayers];
        game.setPlayers(players);
        game.gameState.lastPlayerToPlay = 0;
        game.gameState.playPile = [new Card("A", "♠")];
        // Player 1 must have passed BEFORE player 0's pass ends the round
        game.gameState.playerPassed[1] = true;

        game.passTurn();

        expect(game.gameState.roundEnded).to.be.true;
      });

      it("should be set to true when a player wins the game (plays last card)", function () {
        const aiPlayers = [new AIPlayer(new GameClient(game), 1, new MockAI(new GameClient(game), [], "mock"))];
        const players = [new HumanPlayer(new GameClient(game), 0), ...aiPlayers];
        game.setPlayers(players);
        game.gameState.lastPlayerToPlay = 0;
        game.gameState.playerHands = [[], []]; // Both players have 0 cards
        game.gameState.selectedCards = [];

        game.playCards();

        expect(game.gameState.roundEnded).to.be.true;
        expect(game.gameState.gameOver).to.be.true;
      });

      it("should skip past passed players in the while loop when 3+ players", function () {
        // Set up a 3-player game state directly without using setPlayers(deal)
        // since MockDeck only deals 2 hands
        game.gameState.numPlayers = 3;
        game.gameState.playerPassed = [false, true, false];
        game.gameState.lastPlayerToPlay = 0;
        game.gameState.consecutivePasses = 0;
        game.gameState.selectedCards = [];
        // Give player 0 some cards so they don't auto-win
        game.gameState.playerHands = [[new Card("3", "♠"), new Card("4", "♦")], [new Card("5", "♣")], [new Card("6", "♥")]];

        game.playCards();

        // The while loop should skip player 1 (passed) and land on player 2 (not passed)
        expect(game.gameState.currentPlayer).to.equal(2);
      });
    });
  });

  describe("Turn Order & Passing", () => {
    beforeEach(() => {
      game.gameState.numPlayers = 3;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
        new HumanPlayer(new GameClient(game), 2),
      ];
    });

    it("should initialize playerPassed array in init()", () => {
      game.init();

      expect(game.gameState.playerPassed).to.be.an("array").that.has.lengthOf(3);
      expect(game.gameState.playerPassed).to.deep.equal([false, false, false]);
    });

    it("should reset playerPassed array on init() call for a new round", () => {
      game.init();
      game.gameState.playerPassed = [true, true, true];

      game.init();

      expect(game.gameState.playerPassed).to.deep.equal([false, false, false]);
    });

    it("should mark player as passed when passTurn() is called", () => {
      game.init();
      game.gameState.currentPlayer = 1;
      game.gameState.playPile = [new Card("3", "♠")];

      game.passTurn();

      expect(game.gameState.playerPassed[1]).to.be.true;
    });

    it("should not be possible to play cards after passing", () => {
      game.init();
      // Mark player 0 as passed, then advance to them
      game.gameState.playerPassed = [true, false, false];
      game.gameState.currentPlayer = 0;
      game.gameState.lastPlayerToPlay = 1;
      game.gameState.playPile = [new Card("K", "♠")];

      const cardToPlay = new Card("4", "♠");
      game.gameState.playerHands = [[cardToPlay], [], []];
      game.gameState.selectedCards = [cardToPlay];

      game.playCards();

      // Cards should NOT have been played (state unchanged)
      expect(game.gameState.playerHands[0]).to.have.lengthOf(1);
      expect(game.gameState.selectedCards).to.have.lengthOf(1);
    });

    it("nextRound() should clear all playerPassed values", () => {
      game.init();
      game.gameState.currentPlayer = 0;
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.roundNumber = 1;
      game.gameState.playerPassed = [true, false, true];
      game.gameState.playPile = [new Card("A", "♠")];

      game.nextRound();

      expect(game.gameState.playerPassed).to.deep.equal([false, false, false]);
      expect(game.gameState.playPile).to.be.empty;
    });

    it("should end the round when all non-passed players except lastPlayerToPlay have passed", () => {
      game.init();
      game.gameState.currentPlayer = 2;
      game.gameState.lastPlayerToPlay = 1;
      game.gameState.roundNumber = 1;
      game.gameState.roundsWon = [0, 0, 0];
      game.gameState.playPile = [new Card("A", "♠")];
      // Player 0 has passed, player 2 is about to pass
      game.gameState.playerPassed = [true, false, false];

      game.passTurn();

      // Player 2 passed, so all non-last players (0 and 2) have passed
      expect(game.gameState.playPile).to.be.empty;
      expect(game.gameState.roundNumber).to.equal(2);
      expect(game.gameState.roundsWon[1]).to.equal(1);
      expect(game.gameState.currentPlayer).to.equal(1);
    });

    it("should NOT end the round when a non-passed player other than lastPlayerToPlay remains", () => {
      game.init();
      game.gameState.currentPlayer = 1;
      game.gameState.lastPlayerToPlay = 2;
      game.gameState.roundNumber = 1;
      game.gameState.playPile = [new Card("A", "♠")];
      // No one has passed yet
      game.gameState.playerPassed = [false, false, false];

      game.passTurn();

      // Player 1 passed, but player 0 has NOT passed
      // All non-last players (0 and 1): player 0 hasn't passed → round continues
      expect(game.gameState.playPile).to.not.be.empty;
      expect(game.gameState.roundNumber).to.equal(1);
      // Next active player after 1 is 2 (lastPlayerToPlay, not passed)
      expect(game.gameState.currentPlayer).to.equal(2);
    });

    it("should end the round after playCards() when all other players have passed", () => {
      game.init();
      game.gameState.currentPlayer = 0;
      game.gameState.lastPlayerToPlay = 1;
      game.gameState.roundNumber = 1;
      game.gameState.roundsWon = [0, 0, 0];
      game.gameState.playPile = [new Card("A", "♠")];
      // Players 1 and 2 have passed, player 0 has not
      game.gameState.playerPassed = [false, true, true];

      const cardToPlay = new Card("4", "♠");
      // Player has 2 cards, plays 1 (not their last card, so no win)
      game.gameState.playerHands = [[cardToPlay, new Card("5", "♠")], [], []];
      game.gameState.selectedCards = [cardToPlay];

      game.playCards();

      // Player 0 plays, becomes lastPlayerToPlay
      // Non-last players (1 and 2) have both passed → round ends
      expect(game.gameState.playPile).to.be.empty;
      expect(game.gameState.roundNumber).to.equal(2);
      expect(game.gameState.roundsWon[0]).to.equal(1);
      expect(game.gameState.currentPlayer).to.equal(0);
    });

    it("should work correctly with 2 players (1+1 mode)", () => {
      game.gameState.numPlayers = 2;
      game.gameState.players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
      game.init();

      // Player 0 starts and plays
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.currentPlayer = 0;
      game.gameState.playPile = [new Card("3", "♠")];

      // Player 1 passes
      game.gameState.currentPlayer = 1;
      game.gameState.playerPassed = [false, true];

      game.passTurn();

      // Round should end (all other players except lastPlayerToPlay have passed)
      expect(game.gameState.playPile).to.be.empty;
      expect(game.gameState.roundNumber).to.equal(2);
      expect(game.gameState.currentPlayer).to.equal(0);
      expect(game.gameState.playerPassed).to.deep.equal([false, false]);
    });

    it("should end round with 3 players: P1 plays, P2 passes, P3 passes", () => {
      game.gameState.numPlayers = 3;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
        new HumanPlayer(new GameClient(game), 2),
      ];
      game.init();

      // P1 (index 0) plays first
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.currentPlayer = 0;
      game.gameState.playPile = [new Card("3", "♠")];

      // P2 (index 1) passes
      game.gameState.currentPlayer = 1;
      game.gameState.playerPassed = [false, true, false];
      game.passTurn();
      expect(game.gameState.roundNumber).to.equal(1); // Round not ended yet, P3 still active

      // P3 (index 2) passes → round ends
      game.gameState.currentPlayer = 2;
      game.passTurn();

      expect(game.gameState.playPile).to.be.empty;
      expect(game.gameState.roundNumber).to.equal(2);
      expect(game.gameState.roundsWon[0]).to.equal(1);
      expect(game.gameState.currentPlayer).to.equal(0);
    });

    it("should end round with 4 players: all pass after first play", () => {
      game.gameState.numPlayers = 4;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
        new HumanPlayer(new GameClient(game), 2),
        new HumanPlayer(new GameClient(game), 3),
      ];
      game.init();

      // P1 plays first
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.playPile = [new Card("3", "♠")];

      // P2, P3, P4 all pass
      game.gameState.playerPassed = [false, true, true, true];
      game.gameState.currentPlayer = 3;
      game.passTurn();

      expect(game.gameState.playPile).to.be.empty;
      expect(game.gameState.roundNumber).to.equal(2);
      expect(game.gameState.currentPlayer).to.equal(0);
    });

    it("should handle multiple plays in a round", () => {
      game.gameState.numPlayers = 3;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
        new HumanPlayer(new GameClient(game), 2),
      ];
      game.init();

      // P1 plays → becomes lastPlayerToPlay
      game.gameState.currentPlayer = 0;
      game.gameState.playPile = [];
      game.gameState.selectedCards = [new Card("3", "♠")];
      game.gameState.playerHands = [[new Card("3", "♠"), new Card("4", "♠")], [], []];
      game.playCards();
      expect(game.gameState.lastPlayerToPlay).to.equal(0);
      expect(game.gameState.roundNumber).to.equal(1); // Round still ongoing

      // P2 passes
      game.gameState.currentPlayer = 1;
      game.passTurn();
      expect(game.gameState.playerPassed[1]).to.be.true;

      // P3 plays → becomes lastPlayerToPlay
      game.gameState.currentPlayer = 2;
      game.gameState.selectedCards = [new Card("4", "♠")];
      game.gameState.playerHands = [[new Card("4", "♠")], [], [new Card("4", "♠"), new Card("5", "♠")]];
      game.playCards();
      expect(game.gameState.lastPlayerToPlay).to.equal(2);
      expect(game.gameState.roundNumber).to.equal(1); // Round still ongoing

      // P2 tries to play but has passed → rejected
      game.gameState.currentPlayer = 1;
      const card = new Card("5", "♠");
      game.gameState.selectedCards = [card];
      game.gameState.playerHands = [[], [], [card]];
      game.playCards();
      // Cards should NOT have been played (selectedCards still has the card)
      expect(game.gameState.selectedCards).to.have.lengthOf(1);
    });

    it("should skip passed players in turn order", () => {
      game.gameState.numPlayers = 4;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
        new HumanPlayer(new GameClient(game), 2),
        new HumanPlayer(new GameClient(game), 3),
      ];
      game.init();

      // === First phase of round ===
      // P1 plays 3♠ (starting card)
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.playPile = [new Card("3", "♠")];

      // P2 passes → turn skips to P3
      game.gameState.currentPlayer = 1;
      game.passTurn();
      expect(game.gameState.currentPlayer).to.equal(2);

      // P3 passes → turn skips to P4
      game.gameState.currentPlayer = 2;
      game.passTurn();
      expect(game.gameState.currentPlayer).to.equal(3);

      // P4 passes → all others passed, round ends
      game.gameState.currentPlayer = 3;
      game.passTurn();
      expect(game.gameState.playPile).to.be.empty;
      expect(game.gameState.roundNumber).to.equal(2);

      // === Second phase of new round ===
      // P1 now leads with a new play
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.playPile = [new Card("4", "♠")];
      // Reset passed state for new round
      game.gameState.playerPassed = [false, false, false, false];

      // P2 passes → turn skips to P3
      game.gameState.currentPlayer = 1;
      game.passTurn();
      expect(game.gameState.currentPlayer).to.equal(2);

      // P3 passes → turn skips to P4
      game.gameState.currentPlayer = 2;
      game.passTurn();
      expect(game.gameState.currentPlayer).to.equal(3);

      // P4 passes → round ends
      game.gameState.currentPlayer = 3;
      game.passTurn();
      expect(game.gameState.playPile).to.be.empty;
      expect(game.gameState.roundNumber).to.equal(3);
    });

    it("should skip multiple consecutive passed players and end round when all have passed", () => {
      game.gameState.numPlayers = 3;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
        new HumanPlayer(new GameClient(game), 2),
      ];
      game.init();

      // P1 plays the first card
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.playPile = [new Card("3", "♠")];

      // P2 passes (playerPassed[1] is set to true by passTurn)
      game.gameState.currentPlayer = 1;
      game.passTurn();
      expect(game.gameState.currentPlayer).to.equal(2);

      // P3 passes (playerPassed[2] is set to true by passTurn)
      game.gameState.currentPlayer = 2;
      game.passTurn();
      // Both P2 and P3 have passed, round should end
      expect(game.gameState.playPile).to.be.empty;
      expect(game.gameState.roundNumber).to.equal(2);
    });

    it("should cycle through passed players and end round when lastPlayerToPlay is reached", () => {
      game.gameState.numPlayers = 4;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
        new HumanPlayer(new GameClient(game), 2),
        new HumanPlayer(new GameClient(game), 3),
      ];
      game.init();

      // P1 plays the first card
      game.gameState.lastPlayerToPlay = 0;
      game.gameState.playPile = [new Card("3", "♠")];

      // P4 has passed; P2 and P3 have not
      game.gameState.playerPassed = [false, false, false, true];

      // P3 passes → shouldEndRound() returns FALSE (P2 hasn't passed)
      // nextPlayer = 3 (passed) → while loop body executes (line 242-243)
      // nextPlayer = 0 (lastPlayerToPlay) → while loop exits
      // shouldEndRound() returns FALSE (P2 hasn't passed) → skip if block
      // currentPlayer = 0
      game.gameState.currentPlayer = 2;
      game.passTurn();
      expect(game.gameState.currentPlayer).to.equal(0);
    });
  });

  describe("Game Statistics", () => {
    describe("gamesWon", () => {
      beforeEach(() => {
        game.gameState.numPlayers = 2;
        game.gameState.players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
      });

      it("should preserve gamesWon when setPlayers is called with same player count", () => {
        const originalGamesWon = [3, 2];
        game.gameState.gamesWon = originalGamesWon;

        const players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.setPlayers(players);

        // gamesWon should be preserved (same count)
        expect(game.gameState.gamesWon).to.deep.equal(originalGamesWon);
      });

      it("should preserve gamesWon for existing players when adding a player", () => {
        game.gameState.gamesWon = [3, 2];
        game.gameState.numPlayers = 2;

        const players = [
          new HumanPlayer(new GameClient(game), 0),
          new HumanPlayer(new GameClient(game), 1),
          new HumanPlayer(new GameClient(game), 2),
        ];
        game.setPlayers(players);

        // Existing player wins preserved, new player starts at 0
        expect(game.gameState.gamesWon).to.deep.equal([3, 2, 0]);
      });

      it("should truncate gamesWon when removing a player", () => {
        game.gameState.gamesWon = [3, 2, 1];
        game.gameState.numPlayers = 3;

        const players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.setPlayers(players);

        // Truncate to remove the last player's wins
        expect(game.gameState.gamesWon).to.deep.equal([3, 2]);
      });

      it("should initialize gamesWon with correct size for 4 players", () => {
        const players = [
          new HumanPlayer(new GameClient(game), 0),
          new HumanPlayer(new GameClient(game), 1),
          new HumanPlayer(new GameClient(game), 2),
          new HumanPlayer(new GameClient(game), 3),
        ];
        game.setPlayers(players);

        expect(game.gameState.gamesWon).to.have.lengthOf(4);
        expect(game.gameState.gamesWon).to.deep.equal([0, 0, 0, 0]);
      });
    });

    describe("gamesPlayed", () => {
      it("should increment gamesPlayed for all players when a game ends", () => {
        const players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.setPlayers(players);
        game.start();
        game.win();

        expect(game.gameState.gamesPlayed).to.deep.equal([1, 1]);
      });

      it("should preserve gamesPlayed across new games", () => {
        const players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.setPlayers(players);
        game.start();
        game.win();
        game.init(); // Simulate new game
        game.start();
        game.win();

        // gamesPlayed should be preserved (not reset by init)
        expect(game.gameState.gamesPlayed).to.deep.equal([2, 2]);
      });

      it("should increment gamesPlayed for all players on each completed game", () => {
        const players = [
          new HumanPlayer(new GameClient(game), 0),
          new HumanPlayer(new GameClient(game), 1),
          new HumanPlayer(new GameClient(game), 2),
        ];
        game.setPlayers(players);

        // Complete 3 games: start -> win -> init -> start -> win -> init -> start -> win
        game.start();
        game.win();
        game.init();
        game.start();
        game.win();
        game.init();
        game.start();
        game.win();

        // All 3 players increment on each of the 3 completed games
        expect(game.gameState.gamesPlayed).to.deep.equal([3, 3, 3]);
      });

      it("should preserve gamesPlayed when adding a player", () => {
        game.gameState.gamesPlayed = [5, 3];

        const players = [
          new HumanPlayer(new GameClient(game), 0),
          new HumanPlayer(new GameClient(game), 1),
          new HumanPlayer(new GameClient(game), 2),
        ];
        game.setPlayers(players);

        // Existing player wins preserved, new player starts at 0
        expect(game.gameState.gamesPlayed).to.deep.equal([5, 3, 0]);
      });

      it("should truncate gamesPlayed when removing a player", () => {
        game.gameState.gamesPlayed = [5, 3, 1];

        const players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.setPlayers(players);

        // Truncate to remove the last player's count
        expect(game.gameState.gamesPlayed).to.deep.equal([5, 3]);
      });
    });

    describe("gamesResigned", () => {
      it("should initialize gamesResigned array in init()", () => {
        game.gameState.numPlayers = 2;
        game.init();

        expect(game.gameState.gamesResigned).to.be.an("array").that.has.lengthOf(2);
        expect(game.gameState.gamesResigned).to.deep.equal([0, 0]);
      });

      it("should initialize gamesResigned array in setPlayers()", () => {
        const players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.setPlayers(players);

        expect(game.gameState.gamesResigned).to.be.an("array").that.has.lengthOf(2);
        expect(game.gameState.gamesResigned).to.deep.equal([0, 0]);
      });
    });
  });

  describe("Play History", () => {
    describe("playCards() records history", () => {
      it("should record a play entry when playCards() is called", () => {
        game.gameState.currentPlayer = 0;
        game.gameState.numPlayers = 2;
        game.gameState.players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        const cardToPlay = new Card("4", "♠");
        game.gameState.playerHands = [[cardToPlay, new Card("3", "♦")], [new Card("5", "♦")]];
        game.gameState.selectedCards = [cardToPlay];
        game.gameState.playPile = [];

        game.playCards();

        // Only the play entry — player doesn't win (still has cards)
        expect(game.gameState.playHistory).to.have.lengthOf(1);
        expect(game.gameState.playHistory[0]).to.deep.equal({
          round: 1,
          playerIndex: 0,
          action: "play",
          cards: [cardToPlay],
        });
      });

      it("should record the correct round number for plays in round 2", () => {
        game.gameState.currentPlayer = 0;
        game.gameState.numPlayers = 2;
        game.gameState.players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.gameState.roundNumber = 2;
        const cardToPlay = new Card("5", "♦");
        game.gameState.playerHands = [[cardToPlay], []];
        game.gameState.selectedCards = [cardToPlay];
        game.gameState.playPile = [new Card("3", "♠")];
        game.gameState.lastPlayerToPlay = 1;
        game.gameState.playerPassed = [false, false];

        game.playCards();

        expect(game.gameState.playHistory[0]).to.have.property("round", 2);
      });
    });

    describe("passTurn() records history", () => {
      it("should record a pass entry when passTurn() succeeds", () => {
        game.gameState.numPlayers = 3;
        game.gameState.currentPlayer = 0;
        game.gameState.consecutivePasses = 0;
        game.gameState.playPile = [new Card("3", "♠")];
        game.gameState.selectedCards = [];

        const passSuccessful = game.passTurn();

        expect(passSuccessful).to.be.true;
        expect(game.gameState.playHistory).to.have.lengthOf(1);
        expect(game.gameState.playHistory[0]).to.deep.equal({
          round: 1,
          playerIndex: 0,
          action: "pass",
        });
      });

      it("should NOT record a pass when passTurn() fails (first play of round)", () => {
        game.gameState.playPile = [];
        game.gameState.currentPlayer = 0;
        game.passTurn();

        expect(game.gameState.playHistory).to.be.an("array").that.is.empty;
      });

      it("should record the correct player index for passes", () => {
        game.gameState.numPlayers = 3;
        game.gameState.players = [
          new HumanPlayer(new GameClient(game), 0),
          new HumanPlayer(new GameClient(game), 1),
          new HumanPlayer(new GameClient(game), 2),
        ];
        game.gameState.currentPlayer = 2;
        game.gameState.playPile = [new Card("A", "♠")];
        game.gameState.lastPlayerToPlay = 0;
        game.gameState.playerPassed = [false, true, false];

        game.passTurn();

        expect(game.gameState.playHistory[0]).to.have.property("playerIndex", 2);
      });
    });

    describe("win() records history", () => {
      it("should add a win entry to the current round when a player wins", () => {
        game.gameState.currentPlayer = 0;
        game.gameState.roundNumber = 3;
        game.gameState.numPlayers = 2;
        game.gameState.players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.gameState.playerHands = [[new Card("K", "♠")], [new Card("Q", "♠"), new Card("J", "♦")]];
        game.gameState.selectedCards = [new Card("K", "♠")];
        game.gameState.playPile = [new Card("5", "♣")];
        game.gameState.lastPlayerToPlay = 0;
        game.gameState.playerPassed = [false, false];

        game.playCards();

        // Should have play + win entries
        expect(game.gameState.playHistory).to.have.lengthOf(2);
        expect(game.gameState.playHistory[0]).to.deep.equal({
          round: 3,
          playerIndex: 0,
          action: "play",
          cards: [new Card("K", "♠")],
        });
        expect(game.gameState.playHistory[1]).to.deep.equal({
          round: 3,
          playerIndex: 0,
          action: "win",
        });
      });
    });

    describe("resign() records history", () => {
      it("should add a resigned entry to the current round when a player resigns", () => {
        game.gameState.currentPlayer = 1;
        game.gameState.roundNumber = 2;
        game.gameState.numPlayers = 2;
        game.gameState.players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.gameState.playerHands = [[new Card("A", "♠"), new Card("2", "♦")], [new Card("K", "♠")]];

        game.resign(1);

        expect(game.gameState.playHistory).to.have.lengthOf(1);
        expect(game.gameState.playHistory[0]).to.deep.equal({
          round: 2,
          playerIndex: 1,
          action: "resign",
        });
        expect(game.gameState.gameOver).to.be.true;
        expect(game.gameState.resigned).to.be.true;
        expect(game.gameState.resignedPlayer).to.equal(1);
      });

      it("should record resignation even when the round has no other plays yet", () => {
        game.gameState.currentPlayer = 0;
        game.gameState.roundNumber = 5;
        game.gameState.numPlayers = 3;
        game.gameState.players = [
          new HumanPlayer(new GameClient(game), 0),
          new HumanPlayer(new GameClient(game), 1),
          new HumanPlayer(new GameClient(game), 2),
        ];
        game.gameState.playerHands = [[new Card("A", "♠")], [new Card("K", "♠")], [new Card("Q", "♦")]];

        // Player 1 resigns on their turn — round 5 has no other plays
        game.resign(1);

        expect(game.gameState.playHistory).to.have.lengthOf(1);
        expect(game.gameState.playHistory[0]).to.deep.equal({
          round: 5,
          playerIndex: 1,
          action: "resign",
        });
      });
    });

    describe("init() preserves history", () => {
      it("should NOT clear playHistory when init() is called", () => {
        const card = new Card("4", "♠");
        game.gameState.playHistory = [
          { round: 1, playerIndex: 0, action: "play", cards: [card] },
          { round: 1, playerIndex: 1, action: "pass" },
        ];

        game.init();

        expect(game.gameState.playHistory).to.have.lengthOf(2);
      });
    });

    describe("Multiple plays in a round", () => {
      it("should record plays and passes in chronological order", () => {
        game.gameState.currentPlayer = 0;
        game.gameState.numPlayers = 3;
        game.gameState.players = [
          new HumanPlayer(new GameClient(game), 0),
          new HumanPlayer(new GameClient(game), 1),
          new HumanPlayer(new GameClient(game), 2),
        ];
        game.gameState.roundNumber = 1;

        // Player 0 plays
        const playCard1 = new Card("3", "♠");
        game.gameState.playerHands = [[playCard1, new Card("4", "♠")], [], []];
        game.gameState.selectedCards = [playCard1];
        game.playCards();

        // Player 1 passes
        game.gameState.currentPlayer = 1;
        game.gameState.playPile = [playCard1];
        game.gameState.lastPlayerToPlay = 0;
        game.gameState.playerPassed = [false, true, false];
        game.passTurn();

        // Player 2 passes
        game.gameState.currentPlayer = 2;
        game.passTurn();

        // Player 0 plays again in the new round
        game.gameState.roundNumber = 2;
        const playCard2 = new Card("5", "♦");
        game.gameState.playerHands = [[new Card("4", "♠"), playCard2], [], []];
        game.gameState.selectedCards = [playCard2];
        game.playCards();

        expect(game.gameState.playHistory).to.have.lengthOf(4);
        expect(game.gameState.playHistory[0]).to.deep.equal({ round: 1, playerIndex: 0, action: "play", cards: [playCard1] });
        expect(game.gameState.playHistory[1]).to.deep.equal({ round: 1, playerIndex: 1, action: "pass" });
        expect(game.gameState.playHistory[2]).to.deep.equal({ round: 1, playerIndex: 2, action: "pass" });
        expect(game.gameState.playHistory[3]).to.deep.equal({ round: 2, playerIndex: 0, action: "play", cards: [playCard2] });
      });
    });
  });

  describe("Resignation", () => {
    let sandbox;

    beforeEach(() => {
      sandbox = sinon.createSandbox();
      game.gameState.numPlayers = 2;
      game.gameState.players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
      game.setPlayers(game.gameState.players);
      game.gameState.gamesPlayed = [0, 0];
    });

    afterEach(() => {
      sandbox.restore();
    });

    it("should initialize resigned to false in init()", () => {
      game.init();

      expect(game.gameState.resigned).to.be.false;
    });

    it("resign() should set gameOver and resigned to true", () => {
      game.init();
      game.gameState.currentPlayer = 0;
      game.gameState.gamesPlayed = [1, 1];

      game.resign(0);

      expect(game.gameState.gameOver).to.be.true;
      expect(game.gameState.resigned).to.be.true;
    });

    it("resign() should increment gamesPlayed for all players but NOT gamesWon", () => {
      game.init();
      game.gameState.currentPlayer = 0;
      game.gameState.gamesPlayed = [1, 1];
      game.gameState.gamesWon = [2, 1];

      game.resign(0);

      expect(game.gameState.gamesPlayed).to.deep.equal([2, 2]);
      expect(game.gameState.gamesWon).to.deep.equal([2, 1]);
    });

    it("resign() should increment gamesResigned for the resigning player", () => {
      game.init();
      game.gameState.currentPlayer = 0;
      game.gameState.gamesResigned = [0, 0];

      game.resign(0);

      expect(game.gameState.gamesResigned).to.deep.equal([1, 0]);
    });

    it("resign() should trigger onGameResigned hook", () => {
      game.init();
      game.gameState.currentPlayer = 0;
      const hookSpy = sandbox.spy(game.hooks, "onGameResigned");

      game.resign(0);

      expect(hookSpy.called).to.be.true;
    });

    it("resign() should save to localStorage", () => {
      const saveSpy = sandbox.spy(game, "save");
      game.gameState.currentPlayer = 0;

      game.resign(0);

      expect(saveSpy.called).to.be.true;
    });

    it("setPlayers() should reset resignConfirming to false", () => {
      game.gameState.resignConfirming = true;

      game.setPlayers(game.gameState.players);

      expect(game.gameState.resignConfirming).to.be.false;
    });

    describe("defensive array initialization", () => {
      beforeEach(() => {
        // Set up game state directly without calling setPlayers/init
        game.gameState.numPlayers = 2;
        game.gameState.players = [new HumanPlayer(new GameClient(game), 0), new HumanPlayer(new GameClient(game), 1)];
        game.gameState.gamesResigned = [];
        game.gameState.gamesPlayed = [];
      });

      it("resign() should grow gamesPlayed when shorter than numPlayers", () => {
        game.resign(0);

        expect(game.gameState.gamesPlayed).to.have.lengthOf(2);
        expect(game.gameState.gamesPlayed).to.deep.equal([1, 1]);
      });

      it("resign() should grow gamesResigned when shorter than numPlayers", () => {
        game.resign(0);

        expect(game.gameState.gamesResigned).to.have.lengthOf(2);
        expect(game.gameState.gamesResigned).to.deep.equal([1, 0]);
      });

      it("resign() should work with pre-sized gamesPlayed but not gamesResigned", () => {
        game.gameState.gamesPlayed = [0, 0];
        game.resign(0);

        expect(game.gameState.gamesPlayed).to.deep.equal([1, 1]);
        expect(game.gameState.gamesResigned).to.deep.equal([1, 0]);
      });
    });
  });
});
