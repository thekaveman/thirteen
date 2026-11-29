import { beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import { Card, Rules, COMBINATION_TYPES } from "../../src/app/game/index.js";

describe("Rules", () => {
  let rules: Rules;

  beforeEach(() => {
    rules = new Rules();
  });

  describe("findStartingPlayer", () => {
    it("should find the player with the lowest card", () => {
      const hands = [
        [new Card("A", "♠"), new Card("K", "♣")],
        [new Card("3", "♦"), new Card("4", "♠")],
      ];
      const startingPlayer = rules.findStartingPlayer(hands);
      expect(startingPlayer).to.equal(1);
    });

    it("should select the last player if multiple have the same lowest card", () => {
      const hands = [
        [new Card("3", "♦"), new Card("K", "♣")],
        [new Card("3", "♠"), new Card("4", "♠")],
      ];
      const startingPlayer = rules.findStartingPlayer(hands);
      expect(startingPlayer).to.equal(1);
    });

    it("should handle empty hands", () => {
      const hands = [[], []];
      const startingPlayer = rules.findStartingPlayer(hands);
      expect(startingPlayer).to.equal(0); // Defaults to 0
    });
  });

  describe("Card Combination Logic", () => {
    it("getCombinationType() should identify all valid combination types", () => {
      expect(rules.getCombinationType([new Card("A", "♠")])).to.equal(COMBINATION_TYPES.SINGLE);
      expect(rules.getCombinationType([new Card("A", "♠"), new Card("A", "♦")])).to.equal(COMBINATION_TYPES.PAIR);
      expect(rules.getCombinationType([new Card("A", "♠"), new Card("A", "♣"), new Card("A", "♦")])).to.equal(
        COMBINATION_TYPES.TRIPLE
      );
      expect(rules.getCombinationType([new Card("A", "♠"), new Card("A", "♣"), new Card("A", "♦"), new Card("A", "♥")])).to.equal(
        COMBINATION_TYPES.FOUR_OF_A_KIND
      );
      expect(rules.getCombinationType([new Card("3", "♠"), new Card("4", "♦"), new Card("5", "♣")])).to.equal(
        COMBINATION_TYPES.STRAIGHT
      );
      // Three consecutive pairs is no longer a normal combo type; it is a bomb only
      const threeConsecutivePairs = [
        new Card("3", "♠"),
        new Card("3", "♦"),
        new Card("4", "♣"),
        new Card("4", "♥"),
        new Card("5", "♠"),
        new Card("5", "♦"),
      ];
      expect(rules.getCombinationType(threeConsecutivePairs)).to.equal(COMBINATION_TYPES.INVALID);
      expect(rules.getCombinationType([new Card("K", "♠"), new Card("A", "♠")])).to.equal(COMBINATION_TYPES.INVALID);
    });

    it("isSingle() should correctly identify a single", () => {
      expect(rules.isSingle([new Card("A", "♠")])).to.be.true;
      expect(rules.isSingle([new Card("A", "♠"), new Card("K", "♠")])).to.be.false;
    });

    it("isPair() should correctly identify a pair", () => {
      expect(rules.isPair([new Card("A", "♠"), new Card("A", "♦")])).to.be.true;
      expect(rules.isPair([new Card("A", "♠"), new Card("K", "♠")])).to.be.false;
    });

    it("isTriple() should correctly identify a triple", () => {
      expect(rules.isTriple([new Card("A", "♠"), new Card("A", "♦"), new Card("A", "♣")])).to.be.true;
      expect(rules.isTriple([new Card("A", "♠"), new Card("K", "♠"), new Card("Q", "♠")])).to.be.false;
    });

    it("isFourOfAKind() should correctly identify a four-of-a-kind", () => {
      expect(rules.isFourOfAKind([new Card("A", "♠"), new Card("A", "♦"), new Card("A", "♣"), new Card("A", "♥")])).to.be.true;
      expect(rules.isFourOfAKind([new Card("A", "♠"), new Card("K", "♠"), new Card("Q", "♠"), new Card("J", "♠")])).to.be.false;
    });

    it("isStraight() should correctly identify straights", () => {
      expect(rules.isStraight([new Card("3", "♠"), new Card("4", "♦"), new Card("5", "♣")])).to.be.true;
      expect(rules.isStraight([new Card("3", "♠"), new Card("5", "♦"), new Card("6", "♣")])).to.be.false;
      expect(rules.isStraight([new Card("K", "♠"), new Card("A", "♦"), new Card("2", "♣")])).to.be.false;
    });

    it("isConsecutivePairs() should correctly identify consecutive pairs", () => {
      const validPairs = [
        new Card("3", "♠"),
        new Card("3", "♦"),
        new Card("4", "♣"),
        new Card("4", "♥"),
        new Card("5", "♠"),
        new Card("5", "♦"),
      ];
      const invalidPairs = [
        new Card("3", "♠"),
        new Card("3", "♦"),
        new Card("4", "♣"),
        new Card("5", "♥"),
        new Card("5", "♠"),
        new Card("5", "♦"),
      ];
      const nonConsecutive = [new Card("3", "♠"), new Card("3", "♦"), new Card("5", "♣"), new Card("5", "♥")];
      const nonConsecutive6 = [
        new Card("3", "♠"),
        new Card("3", "♦"),
        new Card("5", "♣"),
        new Card("5", "♥"),
        new Card("7", "♠"),
        new Card("7", "♦"),
      ];
      const withTwos = [new Card("A", "♠"), new Card("A", "♦"), new Card("2", "♣"), new Card("2", "♥")];
      expect(rules.isConsecutivePairs(validPairs)).to.be.true;
      expect(rules.isConsecutivePairs(invalidPairs)).to.be.false;
      expect(rules.isConsecutivePairs(nonConsecutive)).to.be.false;
      expect(rules.isConsecutivePairs(nonConsecutive6)).to.be.false;
      expect(rules.isConsecutivePairs(withTwos)).to.be.false;
    });

    it("isBombForSingleTwo() should identify correct bombs for a single two", () => {
      const fourOfAKind = [new Card("A", "♠"), new Card("A", "♦"), new Card("A", "♣"), new Card("A", "♥")];
      const threeConsecutivePairs = [
        new Card("3", "♠"),
        new Card("3", "♦"),
        new Card("4", "♣"),
        new Card("4", "♥"),
        new Card("5", "♠"),
        new Card("5", "♦"),
      ];
      const invalidBomb = [new Card("A", "♠"), new Card("K", "♠"), new Card("Q", "♠")];
      expect(rules.isBombForSingleTwo(fourOfAKind)).to.be.true;
      expect(rules.isBombForSingleTwo(threeConsecutivePairs)).to.be.true;
      expect(rules.isBombForSingleTwo(invalidBomb)).to.be.false;
    });

    it("isBomb() should return true for consecutive pairs", () => {
      expect(rules.isBomb(COMBINATION_TYPES.CONSECUTIVE_PAIRS)).to.be.true;
      expect(rules.isBomb(COMBINATION_TYPES.CONSECUTIVE_PAIRS, [new Card("2", "♠")])).to.be.true;
    });

    it("isBomb() should return false for single combination type", () => {
      expect(rules.isBomb(COMBINATION_TYPES.SINGLE)).to.be.false;
      expect(rules.isBomb(COMBINATION_TYPES.PAIR)).to.be.false;
      expect(rules.isBomb(COMBINATION_TYPES.TRIPLE)).to.be.false;
      expect(rules.isBomb(COMBINATION_TYPES.STRAIGHT)).to.be.false;
    });

    it("isBomb() should return false for four_of_a_kind without bomb context", () => {
      expect(rules.isBomb(COMBINATION_TYPES.FOUR_OF_A_KIND)).to.be.false;
      expect(rules.isBomb(COMBINATION_TYPES.FOUR_OF_A_KIND, [])).to.be.false;
      expect(rules.isBomb(COMBINATION_TYPES.FOUR_OF_A_KIND, [new Card("5", "♠")])).to.be.false;
    });

    it("isBomb() should return true for four_of_a_kind played against a single 2", () => {
      expect(rules.isBomb(COMBINATION_TYPES.FOUR_OF_A_KIND, [new Card("2", "♠")])).to.be.true;
      expect(rules.isBomb(COMBINATION_TYPES.FOUR_OF_A_KIND, [new Card("2", "♥")])).to.be.true;
    });
  });

  describe("Play Validation", () => {
    it("should not allow playing cards that are not in the player's hand", () => {
      const playerHand = [new Card("3", "♠")];
      const selectedCards = [new Card("4", "♦")];
      const isValid = rules.isValidPlay(selectedCards, [], playerHand, 1, [playerHand]);
      expect(isValid).to.be.false;
    });

    it("should require the lowest card to be played on the first turn", () => {
      const allPlayerHands = [[new Card("4", "♠")], [new Card("3", "♦")]];
      const playerHand = allPlayerHands[0];
      const selectedCards = [new Card("4", "♠")];
      const isValid = rules.isValidPlay(selectedCards, [], playerHand, 0, allPlayerHands);
      expect(isValid).to.be.false;
    });

    it("should allow any valid combination on an empty pile (after first turn)", () => {
      const playerHand = [new Card("5", "♠")];
      const isValid = rules.isValidPlay([new Card("5", "♠")], [], playerHand, 1, [playerHand]);
      expect(isValid).to.be.true;
    });

    it("should require the same combination type as the play pile", () => {
      const playerHand = [new Card("5", "♠"), new Card("5", "♦")];
      const playPile = [new Card("4", "♠")];
      const isValid = rules.isValidPlay(playerHand, playPile, playerHand, 1, [playerHand]);
      expect(isValid).to.be.false;
    });

    it("should require a higher-value card for singles", () => {
      const playerHand = [new Card("5", "♠")];
      const playPile = [new Card("4", "♠")];
      const isValid = rules.isValidPlay(playerHand, playPile, playerHand, 1, [playerHand]);
      expect(isValid).to.be.true;
    });

    it("should require a higher-value pair", () => {
      const playerHand = [new Card("5", "♠"), new Card("5", "♦")];
      const playPile = [new Card("4", "♠"), new Card("4", "♦")];
      const isValid = rules.isValidPlay(playerHand, playPile, playerHand, 1, [playerHand]);
      expect(isValid).to.be.true;
    });

    it("should require a higher-value triple", () => {
      const playerHand = [new Card("5", "♠"), new Card("5", "♦"), new Card("5", "♣")];
      const playPile = [new Card("4", "♠"), new Card("4", "♦"), new Card("4", "♣")];
      const isValid = rules.isValidPlay(playerHand, playPile, playerHand, 1, [playerHand]);
      expect(isValid).to.be.true;
    });

    it("should require a higher-value straight", () => {
      const playerHand = [new Card("4", "♠"), new Card("5", "♦"), new Card("6", "♣")];
      const playPile = [new Card("3", "♠"), new Card("4", "♦"), new Card("5", "♣")];
      const isValid = rules.isValidPlay(playerHand, playPile, playerHand, 1, [playerHand]);
      expect(isValid).to.be.true;
    });

    it("should allow a four-of-a-kind to be played as a normal combo on first turn", () => {
      const bomb = [new Card("3", "♠"), new Card("3", "♦"), new Card("3", "♣"), new Card("3", "♥")];
      const isValid = rules.isValidPlay(bomb, [], bomb, 0, [bomb]);
      expect(isValid).to.be.true;
    });

    it("should allow a four-of-a-kind to be played as a normal combo on non-first turn", () => {
      const bomb = [new Card("4", "♠"), new Card("4", "♦"), new Card("4", "♣"), new Card("4", "♥")];
      const isValid = rules.isValidPlay(bomb, [], bomb, 1, [bomb]);
      expect(isValid).to.be.true;
    });

    describe("Bomb Logic", () => {
      it("should allow a four-of-a-kind to beat a single 2", () => {
        const bomb = [new Card("4", "♠"), new Card("4", "♦"), new Card("4", "♣"), new Card("4", "♥")];
        const playPile = [new Card("2", "♠")];
        const isValid = rules.isValidPlay(bomb, playPile, bomb, 1, [bomb]);
        expect(isValid).to.be.true;
      });

      it("should allow three consecutive pairs to beat a single 2", () => {
        const bomb = [
          new Card("3", "♠"),
          new Card("3", "♦"),
          new Card("4", "♣"),
          new Card("4", "♥"),
          new Card("5", "♠"),
          new Card("5", "♦"),
        ];
        const playPile = [new Card("2", "♠")];
        const isValid = rules.isValidPlay(bomb, playPile, bomb, 1, [bomb]);
        expect(isValid).to.be.true;
      });

      it("should allow a higher four-of-a-kind to beat a lower four-of-a-kind", () => {
        const playPile = [new Card("3", "♠"), new Card("3", "♦"), new Card("3", "♣"), new Card("3", "♥")];
        const bomb = [new Card("5", "♠"), new Card("5", "♦"), new Card("5", "♣"), new Card("5", "♥")];
        const isValid = rules.isValidPlay(bomb, playPile, bomb, 1, [bomb]);
        expect(isValid).to.be.true;
      });

      it("should allow a higher three consecutive pairs to beat a lower three consecutive pairs", () => {
        const playPile = [
          new Card("3", "♠"),
          new Card("3", "♦"),
          new Card("4", "♣"),
          new Card("4", "♥"),
          new Card("5", "♠"),
          new Card("5", "♦"),
        ];
        const bomb = [
          new Card("4", "♠"),
          new Card("4", "♦"),
          new Card("5", "♣"),
          new Card("5", "♥"),
          new Card("6", "♠"),
          new Card("6", "♦"),
        ];
        const isValid = rules.isValidPlay(bomb, playPile, bomb, 1, [bomb]);
        expect(isValid).to.be.true;
      });

      it("should reject three consecutive pairs as a normal play (start of round)", () => {
        const bomb = [
          new Card("3", "♠"),
          new Card("3", "♦"),
          new Card("4", "♣"),
          new Card("4", "♥"),
          new Card("5", "♠"),
          new Card("5", "♦"),
        ];
        const isValid = rules.isValidPlay(bomb, [], bomb, 1, [bomb]);
        expect(isValid).to.be.false;
      });

      it("should reject four consecutive pairs as any type of play", () => {
        const bomb = [
          new Card("3", "♠"),
          new Card("3", "♦"),
          new Card("4", "♣"),
          new Card("4", "♥"),
          new Card("5", "♠"),
          new Card("5", "♦"),
          new Card("6", "♣"),
          new Card("6", "♦"),
        ];
        expect(rules.isValidPlay(bomb, [], bomb, 1, [bomb])).to.be.false;
        const playPile = [new Card("2", "♠")];
        expect(rules.isValidPlay(bomb, playPile, bomb, 1, [bomb])).to.be.false;
      });

      it("should not allow a bomb on a non-2 card", () => {
        const bomb = [new Card("4", "♠"), new Card("4", "♦"), new Card("4", "♣"), new Card("4", "♥")];
        const playPile = [new Card("K", "♠")];
        const isValid = rules.isValidPlay(bomb, playPile, bomb, 1, [bomb]);
        expect(isValid).to.be.false;
      });

      it("should not allow a four-of-a-kind to bomb a pair of 2s", () => {
        const bomb = [new Card("4", "♠"), new Card("4", "♦"), new Card("4", "♣"), new Card("4", "♥")];
        const playPile = [new Card("2", "♠"), new Card("2", "♦")];
        const isValid = rules.isValidPlay(bomb, playPile, bomb, 1, [bomb]);
        expect(isValid).to.be.false;
      });

      it("should not allow three consecutive pairs to bomb a pair of 2s", () => {
        const bomb = [
          new Card("3", "♠"),
          new Card("3", "♦"),
          new Card("4", "♣"),
          new Card("4", "♥"),
          new Card("5", "♠"),
          new Card("5", "♦"),
        ];
        const playPile = [new Card("2", "♠"), new Card("2", "♦")];
        const isValid = rules.isValidPlay(bomb, playPile, bomb, 1, [bomb]);
        expect(isValid).to.be.false;
      });

      it("should not allow a three consecutive pairs to beat a four-of-a-kind bomb", () => {
        const playPile = [new Card("3", "♠"), new Card("3", "♦"), new Card("3", "♣"), new Card("3", "♥")];
        const bomb = [
          new Card("3", "♠"),
          new Card("3", "♦"),
          new Card("4", "♣"),
          new Card("4", "♥"),
          new Card("5", "♠"),
          new Card("5", "♦"),
        ];
        const isValid = rules.isValidPlay(bomb, playPile, bomb, 1, [bomb]);
        expect(isValid).to.be.false;
      });

      it("should not allow a four-of-a-kind to beat a three consecutive pairs bomb", () => {
        const playPile = [
          new Card("3", "♠"),
          new Card("3", "♦"),
          new Card("4", "♣"),
          new Card("4", "♥"),
          new Card("5", "♠"),
          new Card("5", "♦"),
        ];
        const bomb = [new Card("5", "♠"), new Card("5", "♦"), new Card("5", "♣"), new Card("5", "♥")];
        const isValid = rules.isValidPlay(bomb, playPile, bomb, 1, [bomb]);
        expect(isValid).to.be.false;
      });
    });
  });
});
