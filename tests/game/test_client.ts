import { beforeEach, describe, it } from "mocha";
import { AI_PERSONAS } from "../../src/app/ai/personas.js";
import { expect } from "chai";
import * as sinon from "sinon";
import { Deck, Card, Game, GameClient, StateManager } from "../../src/app/game/index.js";
import { HumanPlayer, AIPlayer, PLAYER_TYPES } from "../../src/app/player/index.js";
import { MockAI, MockUI } from "../mocks.ts";

const TEST_STATE_KEY = `${StateManager.STATE_KEY}-client-tests`;

describe("GameClient", () => {
  let game: Game, gameClient: GameClient;

  beforeEach(() => {
    game = new Game(new Deck(), TEST_STATE_KEY);
    gameClient = new GameClient(game);
  });

  describe("constructor", () => {
    it("should create a new GameClient instance", () => {
      expect(gameClient).to.be.an.instanceOf(GameClient);
    });

    it("should have a game property", () => {
      expect(gameClient.game).to.equal(game);
    });
  });

  describe("Getters", () => {
    it("getAnalyticsData() should return a comprehensive analytics object", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
      game.gameState.gameOver = true;
      const data = gameClient.getAnalyticsData();
      expect(data).to.have.property("id");
      expect(data).to.have.property("ended");
      expect(data).to.have.property("round");
      expect(data).to.have.property("started");
      expect(data).to.have.property("turn");
      expect(data).to.have.property("hands");
      expect(data).to.have.property("players");
      expect(data).to.have.property("combination");
      expect(data).to.have.property("move");
      expect(data).to.have.property("pile");
      expect(data).to.have.property("consecutive_passes");
      expect(data).to.have.property("human_player");
      expect(data).to.have.property("ai_player");
      expect(data).to.have.property("game_rounds");
      expect(data).to.have.property("game_turns");
      expect(data).to.have.property("player_rounds_won");
      expect(data).to.have.property("player_turns");
      expect(data).to.have.property("player_games_won");
    });

    it("getAIPersona() should return the persona for a given AI slot index", () => {
      const players = [
        new HumanPlayer(gameClient, 0),
        new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name)),
        new AIPlayer(gameClient, 2, new MockAI(gameClient, [], AI_PERSONAS.aggressive.name)),
      ];
      gameClient.setPlayers(players);
      expect(gameClient.getAIPersona(0)).to.equal(AI_PERSONAS.random.name);
      expect(gameClient.getAIPersona(1)).to.equal(AI_PERSONAS.aggressive.name);
    });

    it("getAIPersona() should return null for an out-of-range index", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
      expect(gameClient.getAIPersona(5)).to.be.null;
    });

    it("getCurrentPlayer() should return the current player", () => {
      const players = [new HumanPlayer(gameClient, 0)];
      gameClient.setPlayers(players);
      expect(gameClient.getCurrentPlayer()).to.equal(players[0]);
    });

    it("getCurrentPlayerIndex() should return the current player index", () => {
      game.gameState.currentPlayer = 1;
      expect(gameClient.getCurrentPlayerIndex()).to.equal(1);
    });

    it("getCurrentTurn() should return the current turn number", () => {
      game.gameState.currentTurn = 5;
      expect(gameClient.getCurrentTurn()).to.equal(5);
    });

    it("getFirstAIPlayer() should return the first AI player", () => {
      const players = [
        new HumanPlayer(gameClient, 0),
        new AIPlayer(gameClient, 1, new MockAI(gameClient, [], "mock")),
        new AIPlayer(gameClient, 2, new MockAI(gameClient, [], "mock2")),
      ];
      gameClient.setPlayers(players);
      const aiPlayer = gameClient.getFirstAIPlayer();
      expect(aiPlayer).to.exist;
      expect(aiPlayer.type).to.equal(PLAYER_TYPES.AI);
      expect(aiPlayer.number).to.equal(1);
    });

    it("getFirstHumanPlayer() should return the first human player", () => {
      const players = [
        new AIPlayer(gameClient, 0, new MockAI(gameClient, [], "mock")),
        new HumanPlayer(gameClient, 1),
        new HumanPlayer(gameClient, 2),
      ];
      gameClient.setPlayers(players);
      const humanPlayer = gameClient.getFirstHumanPlayer();
      expect(humanPlayer).to.exist;
      expect(humanPlayer.type).to.equal(PLAYER_TYPES.HUMAN);
      expect(humanPlayer.number).to.equal(1);
    });

    it("getGamesWon() should return all games won when no index is provided", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
      game.gameState.gamesWon = [1, 0];
      const allGamesWon = gameClient.getGamesWon();
      expect(allGamesWon).to.deep.equal([1, 0]);
    });

    it("getGamesWon() should return a single value when index is provided", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
      game.gameState.gamesWon = [1, 0];
      expect(gameClient.getGamesWon(0)).to.equal(1);
      expect(gameClient.getGamesWon(1)).to.equal(0);
    });

    it("getPlayPile() should return the play pile", () => {
      const playPile = [new Card("A", "♠")];
      game.gameState.playPile = playPile;
      expect(gameClient.getPlayPile()).to.equal(playPile);
    });

    it("getPlayerHands() should return the player hands", () => {
      const hands = [[new Card("A", "♠")], [new Card("K", "♠")]];
      game.gameState.playerHands = hands;
      expect(gameClient.getPlayerHands()).to.equal(hands);
    });

    it("getPlayerHand() should return the hand of a specific player", () => {
      const hands = [[new Card("A", "♠")], [new Card("K", "♠")]];
      game.gameState.playerHands = hands;
      expect(gameClient.getPlayerHands(1)).to.equal(hands[1]);
    });

    it("getPlayerPersonas() should return all personas when no index is provided", () => {
      const players = [
        new HumanPlayer(gameClient, 0),
        new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name)),
        new AIPlayer(gameClient, 2, new MockAI(gameClient, [], AI_PERSONAS.aggressive.name)),
      ];
      gameClient.setPlayers(players);
      const personas = gameClient.getPlayerPersonas();
      expect(personas).to.deep.equal([null, AI_PERSONAS.random.name, AI_PERSONAS.aggressive.name]);
    });

    it("getPlayerPersonas() should return a single persona when index is provided", () => {
      const players = [
        new HumanPlayer(gameClient, 0),
        new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name)),
        new AIPlayer(gameClient, 2, new MockAI(gameClient, [], AI_PERSONAS.aggressive.name)),
      ];
      gameClient.setPlayers(players);
      expect(gameClient.getPlayerPersonas(1)).to.equal(AI_PERSONAS.random.name);
      expect(gameClient.getPlayerPersonas(2)).to.equal(AI_PERSONAS.aggressive.name);
    });

    it("getPlayers() should return the list of players", () => {
      const players = [new HumanPlayer(gameClient, 0)];
      game.gameState.players = players;
      expect(gameClient.getPlayers()).to.equal(players);
    });

    it("getPlayerTurns() should return all player turns when no index is provided", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
      game.gameState.playerTurns = [3, 2];
      const allTurns = gameClient.getPlayerTurns();
      expect(allTurns).to.deep.equal([3, 2]);
    });

    it("getPlayerTurns() should return a single value when index is provided", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
      game.gameState.playerTurns = [3, 2];
      expect(gameClient.getPlayerTurns(0)).to.equal(3);
      expect(gameClient.getPlayerTurns(1)).to.equal(2);
    });

    it("getRoundsWon() should return all rounds won when no index is provided", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
      game.gameState.roundsWon = [1, 0];
      const allRoundsWon = gameClient.getRoundsWon();
      expect(allRoundsWon).to.deep.equal([1, 0]);
    });

    it("getRoundsWon() should return a single value when index is provided", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
      game.gameState.roundsWon = [1, 0];
      expect(gameClient.getRoundsWon(0)).to.equal(1);
      expect(gameClient.getRoundsWon(1)).to.equal(0);
    });

    it("getSelectedCards() should return the selected cards", () => {
      const selectedCards = [new Card("A", "♠")];
      game.gameState.selectedCards = selectedCards;
      expect(gameClient.getSelectedCards()).to.equal(selectedCards);
    });

    it("isGameOver() should return the game over state", () => {
      game.gameState.gameOver = true;
      expect(gameClient.isGameOver()).to.be.true;
    });

    it("isGameStarted() should return the game started state", () => {
      game.gameState.gameStarted = true;
      expect(gameClient.isGameStarted()).to.be.true;
    });
  });

  describe("Actions", () => {
    beforeEach(() => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
    });

    it("attachHooks() should trigger onGameWon when game is won", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);

      const analytics = {
        gameInit: sinon.spy(),
        gameReset: sinon.spy(),
        gameStarted: sinon.spy(),
        gameWon: sinon.spy(),
        playerMoved: sinon.spy(),
        playerPassed: sinon.spy(),
        roundPlayed: sinon.spy(),
      };

      gameClient.attachHooks(analytics);

      // Trigger the onGameWon hook by calling it directly
      const hookResult = game.hooks.onGameWon(new GameClient(game));
      expect(analytics.gameWon.calledOnce).to.be.true;
      expect(analytics.gameWon.firstCall.args[0]).to.be.an.instanceOf(GameClient);
    });

    it("clearSelectedCards() should empty the selectedCards array", () => {
      game.gameState.selectedCards = [new Card("A", "♠")];
      gameClient.clearSelectedCards();
      expect(game.gameState.selectedCards).to.be.an("array").that.is.empty;
    });

    it("init() should call game.init", () => {
      const spy = sinon.spy(game, "init");
      gameClient.init();
      sinon.assert.calledOnce(spy);
    });

    it("isValidPlay() should call game.rules.isValidPlay", () => {
      const spy = sinon.spy(game.rules, "isValidPlay");
      // Set up playerHands since isValidPlay checks it
      game.gameState.numPlayers = 2;
      game.gameState.playerHands = [[], []];
      const cards = [new Card("A", "♠")];
      gameClient.isValidPlay(cards);
      sinon.assert.calledOnce(spy);
    });

    it("load() should call game.load", () => {
      const spy = sinon.spy(game, "load");
      const ui = new MockUI(gameClient);
      gameClient.load(ui);
      sinon.assert.calledWith(spy, ui);
    });

    it("nextRound() should call game.nextRound", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
      gameClient.setPlayers(players);
      const spy = sinon.spy(game, "nextRound");
      gameClient.nextRound();
      sinon.assert.calledOnce(spy);
    });

    it("pass() should call game.passTurn", () => {
      const spy = sinon.spy(game, "passTurn");
      game.gameState.playPile = [new Card("3", "♠")];
      gameClient.pass();
      sinon.assert.calledOnce(spy);
    });

    it("play() should call game.playCards", () => {
      // Set up playerHands since playCards accesses it
      game.gameState.numPlayers = 2;
      game.gameState.playerHands = [[], []];
      const spy = sinon.spy(game, "playCards");
      const move = [new Card("3", "♠")];
      gameClient.play(move);
      sinon.assert.calledOnce(spy);
    });

    it("reset() should call game.reset", () => {
      const spy = sinon.spy(game, "reset");
      gameClient.reset();
      sinon.assert.calledOnce(spy);
    });

    it("setAIPersona() should update the persona for an AI player", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], "mock"))];
      gameClient.setPlayers(players);
      gameClient.setAIPersona(1, "new_persona");
      expect(gameClient.getPlayerPersonas(1)).to.equal("new_persona");
    });

    it("setAIPersona() should not update the persona for a human player", () => {
      const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], "mock"))];
      gameClient.setPlayers(players);
      gameClient.setAIPersona(0, "new_persona");
      expect(gameClient.getPlayerPersonas(0)).to.not.equal("new_persona");
    });

    it("setPlayerHand() should replace a player's hand", () => {
      const players = [new HumanPlayer(gameClient, 0)];
      gameClient.setPlayers(players);
      const newHand = [new Card("A", "♠"), new Card("K", "♣")];
      gameClient.setPlayerHand(0, newHand);
      expect(game.gameState.playerHands[0]).to.deep.equal(newHand);
    });

    it("setPlayPile() should replace the play pile", () => {
      const newPlayPile = [new Card("A", "♠"), new Card("K", "♣")];
      gameClient.setPlayPile(newPlayPile);
      expect(game.gameState.playPile).to.deep.equal(newPlayPile);
    });

    it("setPlayers() should call game.setPlayers", () => {
      const spy = sinon.spy(game, "setPlayers");
      const players = [new HumanPlayer(gameClient, 0)];
      gameClient.setPlayers(players);
      sinon.assert.calledWith(spy, players);
    });

    it("start() should call game.start", () => {
      const spy = sinon.spy(game, "start");
      gameClient.start();
      sinon.assert.calledOnce(spy);
    });

    it("toggleCardSelection() should add a card to selectedCards", () => {
      const card = new Card("A", "♠");
      gameClient.toggleCardSelection(card);
      expect(game.gameState.selectedCards).to.deep.include(card);
    });

    it("toggleCardSelection() should remove a card from selectedCards", () => {
      const card = new Card("A", "♠");
      game.gameState.selectedCards = [card];
      gameClient.toggleCardSelection(card);
      expect(game.gameState.selectedCards).to.not.deep.include(card);
    });

    it("toggleCardSelection() should sort the cards after adding one", () => {
      const card1 = new Card("A", "♠");
      const card2 = new Card("3", "♦");
      game.gameState.selectedCards = [card1];
      gameClient.toggleCardSelection(card2);
      expect(game.gameState.selectedCards[0].value).to.equal(card2.value);
      expect(game.gameState.selectedCards[1].value).to.equal(card1.value);
    });
  });

  it("win() should call game.win", () => {
    const players = [new HumanPlayer(gameClient, 0), new AIPlayer(gameClient, 1, new MockAI(gameClient, [], AI_PERSONAS.random.name))];
    gameClient.setPlayers(players);
    const spy = sinon.spy(game, "win");
    gameClient.win();
    sinon.assert.calledOnce(spy);
  });

  describe("getPlayHistory()", () => {
    it("should return the playHistory array from the game state", () => {
      const game2 = new Game(new (class {
        cards = [];
        shuffle() {}
        deal() { return []; }
      } as unknown as typeof Card)());
      const gc = new GameClient(game2);
      const card = new Card("A", "♠");
      game2.gameState.playHistory = [{ round: 1, playerIndex: 0, action: "play", cards: [card] }];

      const history = gc.getPlayHistory();

      expect(history).to.have.lengthOf(1);
      expect(history[0]).to.have.property("action", "play");
    });

    it("should return an empty array when no plays have been made", () => {
      const game2 = new Game(new (class {
        cards = [];
        shuffle() {}
        deal() { return []; }
      } as unknown as typeof Card)());
      const gc = new GameClient(game2);

      const history = gc.getPlayHistory();

      expect(history).to.be.an("array").that.is.empty;
    });
  });

  describe("clearPlayHistory()", () => {
    it("should clear playHistory when called explicitly", () => {
      const game2 = new Game(new (class {
        cards = [];
        shuffle() {}
        deal() { return []; }
      } as unknown as typeof Card)());
      const gc = new GameClient(game2);
      const card = new Card("4", "♠");
      game2.gameState.playHistory = [
        { round: 1, playerIndex: 0, action: "play", cards: [card] },
        { round: 1, playerIndex: 1, action: "pass" },
      ];

      gc.clearPlayHistory();

      expect(game2.gameState.playHistory).to.be.an("array").that.is.empty;
    });

    it("should clear playHistory when reset() followed by clearPlayHistory() is called", () => {
      const card = new Card("4", "♠");
      game.gameState.currentPlayer = 0;
      game.gameState.numPlayers = 2;
      game.gameState.players = [
        new HumanPlayer(new GameClient(game), 0),
        new HumanPlayer(new GameClient(game), 1),
      ];
      game.gameState.playerHands = [[card], []];
      game.gameState.selectedCards = [card];
      game.gameState.playHistory = [{ round: 1, playerIndex: 0, action: "play", cards: [card] }];

      game.reset();
      gameClient.clearPlayHistory();

      expect(game.gameState.playHistory).to.be.an("array").that.is.empty;
    });
  });

  describe("getPlayHistoryGroupedByRound()", () => {
    it("should group entries by round number", () => {
      const game2 = new Game(new (class {
        cards = [];
        shuffle() {}
        deal() { return []; }
      } as unknown as typeof Card)(), TEST_STATE_KEY);
      const gc = new GameClient(game2);
      game2.gameState.playHistory = [
        { round: 1, playerIndex: 0, action: "play", cards: [new Card("3", "♠")] },
        { round: 1, playerIndex: 1, action: "pass" },
        { round: 2, playerIndex: 0, action: "play", cards: [new Card("5", "♦")] },
      ];

      const grouped = gc.getPlayHistoryGroupedByRound();

      expect(grouped.size).to.equal(2);
      expect(grouped.get(1)!).to.have.lengthOf(2);
      expect(grouped.get(2)!).to.have.lengthOf(1);
    });

    it("should return an empty map when history is empty", () => {
      const game2 = new Game(new (class {
        cards = [];
        shuffle() {}
        deal() { return []; }
      } as unknown as typeof Card)(), TEST_STATE_KEY);
      const gc = new GameClient(game2);

      const grouped = gc.getPlayHistoryGroupedByRound();

      expect(grouped.size).to.equal(0);
    });
  });

  describe("getCurrentPlayRound()", () => {
    it("should return the max round when game is active", () => {
      const game2 = new Game(new (class {
        cards = [];
        shuffle() {}
        deal() { return []; }
      } as unknown as typeof Card)(), TEST_STATE_KEY);
      const gc = new GameClient(game2);
      game2.gameState.gameStarted = true;
      game2.gameState.playHistory = [
        { round: 1, playerIndex: 0, action: "play", cards: [new Card("3", "♠")] },
        { round: 2, playerIndex: 0, action: "play", cards: [new Card("5", "♦")] },
      ];

      expect(gc.getCurrentPlayRound()).to.equal(2);
    });

    it("should return 0 when game is not started", () => {
      const game2 = new Game(new (class {
        cards = [];
        shuffle() {}
        deal() { return []; }
      } as unknown as typeof Card)(), TEST_STATE_KEY);
      const gc = new GameClient(game2);
      game2.gameState.gameStarted = false;
      game2.gameState.playHistory = [
        { round: 1, playerIndex: 0, action: "play", cards: [new Card("3", "♠")] },
      ];

      expect(gc.getCurrentPlayRound()).to.equal(0);
    });

    it("should return 0 when history is empty", () => {
      const game2 = new Game(new (class {
        cards = [];
        shuffle() {}
        deal() { return []; }
      } as unknown as typeof Card)(), TEST_STATE_KEY);
      const gc = new GameClient(game2);
      game2.gameState.gameStarted = true;

      expect(gc.getCurrentPlayRound()).to.equal(0);
    });
  });
});
