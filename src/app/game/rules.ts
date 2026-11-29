import { COMBINATION_TYPES, RANKS } from "./index.js";
import type { Card } from "./deck.js";
import { Card as CardClass } from "./deck.js";

export class Rules {
  /**
   * Finds the player who should start the game based on the lowest card.
   * @param hands An array of sorted player hands.
   * @returns The index of the player who should start.
   */
  findStartingPlayer(hands: Card[][]): number {
    let startingPlayer = 0;
    const lowestCard = CardClass.findLowest(hands);
    if (lowestCard) {
      const lowestCardValue = lowestCard.value;

      for (let i = 0; i < hands.length; i++) {
        if (hands[i] && hands[i].length > 0 && hands[i][0].value == lowestCardValue) {
          startingPlayer = i;
        }
      }
    }

    return startingPlayer;
  }

  /**
   * Determines the combination type of a set of cards.
   * @param cards The cards to check.
   * @returns The combination type.
   */
  getCombinationType(cards: readonly Card[]): string {
    if (this.isSingle(cards)) return COMBINATION_TYPES.SINGLE;
    if (this.isPair(cards)) return COMBINATION_TYPES.PAIR;
    if (this.isTriple(cards)) return COMBINATION_TYPES.TRIPLE;
    if (this.isStraight(cards)) return COMBINATION_TYPES.STRAIGHT;
    if (this.isFourOfAKind(cards)) return COMBINATION_TYPES.FOUR_OF_A_KIND;
    return COMBINATION_TYPES.INVALID;
  }

  /**
   * Checks if a combination of cards is a bomb that can beat a single 2.
   * A bomb against a single 2 is either a four-of-a-kind or three consecutive pairs.
   * @param cards The cards to check.
   * @returns True if the cards form a bomb that beats a single 2.
   */
  isBombForSingleTwo(cards: readonly Card[]): boolean {
    const combinationType = this.getCombinationType(cards);
    if (combinationType === COMBINATION_TYPES.FOUR_OF_A_KIND) {
      return true;
    }
    if (this.isConsecutivePairs(cards)) {
      return true;
    }
    return false;
  }

  /**
   * Checks if a play qualifies as a bomb based on combination type and play pile context.
   * Consecutive pairs are always a bomb. Four-of-a-kind is a bomb when played against a single 2.
   * @param combinationType The type of combination being played.
   * @param playPile Optional play pile to determine bomb context (e.g., a single 2).
   * @returns True if the play is a bomb.
   */
  isBomb(combinationType: string, playPile?: readonly Card[]): boolean {
    if (combinationType === COMBINATION_TYPES.CONSECUTIVE_PAIRS) {
      return true;
    }
    if (combinationType === COMBINATION_TYPES.FOUR_OF_A_KIND) {
      if (playPile && playPile.length === 1 && playPile[0].rank === "2") {
        return true;
      }
      return false;
    }
    return false;
  }

  /**
   * Checks if a combination is consecutive pairs.
   * @param cards The cards to check.
   * @returns True if the combination is consecutive pairs.
   */
  isConsecutivePairs(cards: readonly Card[]): boolean {
    if (cards.length !== 6 || cards.length % 2 !== 0 || cards.some((card) => card.rank === "2")) {
      return false;
    }
    const pairs: Card[][] = [];
    for (let i = 0; i < cards.length; i += 2) {
      const pair = [cards[i], cards[i + 1]];
      if (!this.isPair(pair)) {
        return false;
      }
      pairs.push(pair);
    }
    for (let i = 0; i < pairs.length - 1; i++) {
      const rankIndex1 = RANKS.indexOf(pairs[i][0].rank);
      const rankIndex2 = RANKS.indexOf(pairs[i + 1][0].rank);
      if (rankIndex2 !== rankIndex1 + 1) {
        return false;
      }
    }
    return true;
  }

  /**
   * Checks if a combination is a four-of-a-kind.
   * @param cards The cards to check.
   * @returns True if the combination is a four-of-a-kind.
   */
  isFourOfAKind(cards: readonly Card[]): boolean {
    return cards.length === 4 && CardClass.allSameRank(cards);
  }

  /**
   * Checks if a combination is a pair.
   * @param cards The cards to check.
   * @returns True if the combination is a pair.
   */
  isPair(cards: readonly Card[]): boolean {
    return cards.length === 2 && CardClass.allSameRank(cards);
  }

  /**
   * Checks if a combination is a single card.
   * @param cards The cards to check.
   * @returns True if the combination is a single.
   */
  isSingle(cards: readonly Card[]): boolean {
    return cards.length === 1;
  }

  /**
   * Checks if a combination is a straight.
   * @param cards The cards to check.
   * @returns True if the combination is a straight.
   */
  isStraight(cards: readonly Card[]): boolean {
    if (cards.length < 3) {
      return false;
    }
    if (cards.some((card) => card.rank === "2")) {
      return false;
    }
    for (let i = 0; i < cards.length - 1; i++) {
      const rankIndex1 = RANKS.indexOf(cards[i].rank);
      const rankIndex2 = RANKS.indexOf(cards[i + 1].rank);
      if (rankIndex2 !== rankIndex1 + 1) {
        return false;
      }
    }
    return true;
  }

  /**
   * Checks if a combination is a triple.
   * @param cards The cards to check.
   * @returns True if the combination is a triple.
   */
  isTriple(cards: readonly Card[]): boolean {
    return cards.length === 3 && CardClass.allSameRank(cards);
  }

  /**
   * Checks if a card combination is a bomb (four-of-a-kind or consecutive pairs).
   */
  #isBomb(combinationType: string, cards: readonly Card[]): boolean {
    return combinationType === COMBINATION_TYPES.FOUR_OF_A_KIND || this.isConsecutivePairs(cards);
  }

  /**
   * Validates a bomb play against the current play pile.
   * Checks: bomb beats single 2, bomb vs bomb (same type, higher value), or rejects.
   */
  #validateBombPlay(
    selectedCards: readonly Card[],
    selectedCombinationType: string,
    playPile: readonly Card[],
    playPileCombinationType: string,
  ): boolean {
    // Bomb beating a single 2
    const topCard = playPile[playPile.length - 1];
    if (topCard.rank === "2" && playPile.length === 1) {
      return this.isBombForSingleTwo(selectedCards);
    }
    // Bomb vs bomb: same type, higher value
    const pileIsBomb = playPileCombinationType === COMBINATION_TYPES.FOUR_OF_A_KIND || this.isConsecutivePairs(playPile);
    if (pileIsBomb) {
      const selectedBombType = selectedCombinationType === COMBINATION_TYPES.FOUR_OF_A_KIND ? "four_of_a_kind" : "consecutive_pairs";
      const pileBombType = playPileCombinationType === COMBINATION_TYPES.FOUR_OF_A_KIND
        ? "four_of_a_kind"
        : this.isConsecutivePairs(playPile) ? "consecutive_pairs" : null;

      if (selectedBombType === pileBombType) {
        return selectedCards.reduce((max, card) => (card.value > max.value ? card : max)).value >
               playPile.reduce((max, card) => (card.value > max.value ? card : max)).value;
      }
      return false;
    }
    return false;
  }

  /**
   * Validates an opening play (first play of a round).
   * First player must hold the lowest card; subsequent players may play freely.
   */
  #validateOpeningPlay(
    selectedCards: readonly Card[],
    currentTurn: number,
    allPlayerHands: readonly Card[][],
  ): boolean {
    if (currentTurn === 0) {
      const lowestCard = CardClass.findLowest(allPlayerHands);
      return selectedCards.some((card) => card.value === lowestCard!.value);
    }
    return true;
  }

  /**
   * Validates a standard play (matching pile type, length, and value).
   */
  #validateStandardPlay(
    selectedCards: readonly Card[],
    selectedCombinationType: string,
    playPile: readonly Card[],
    playPileCombinationType: string,
    playPileHighest: Card,
  ): boolean {
    if (selectedCombinationType !== playPileCombinationType) {
      return false;
    }
    if (selectedCards.length !== playPile.length) {
      return false;
    }
    return selectedCards.reduce((max, card) => (card.value > max.value ? card : max)).value > playPileHighest.value;
  }

  /**
   * Checks if a play is valid according to the game rules.
   * @param selectedCards The cards the player has selected.
   * @param playPile The cards currently in the play pile.
   * @param playerHand The hand of the player making the play.
   * @param currentTurn The index of the current player's turn.
   * @param allPlayerHands All player hands.
   * @returns True if the play is valid.
   */
  isValidPlay(
    selectedCards: readonly Card[],
    playPile: readonly Card[],
    playerHand: readonly Card[],
    currentTurn: number,
    allPlayerHands: readonly Card[][]
  ): boolean {
    // All selected cards must be in the player's hand
    for (const card of selectedCards) {
      if (!playerHand.some((c) => c.rank === card.rank && c.suit === card.suit)) {
        return false;
      }
    }

    const selectedCombinationType = this.getCombinationType(selectedCards);
    const playPileCombinationType = this.getCombinationType(playPile);
    const playPileHighest = playPile.length > 0 ? playPile.reduce((max, card) => (card.value > max.value ? card : max)) : null;
    const isSelectedBomb = this.#isBomb(selectedCombinationType, selectedCards);

    // Reject bombs on empty pile (consecutive pairs can never be a normal combo)
    if (isSelectedBomb && playPile.length === 0 && selectedCombinationType !== COMBINATION_TYPES.FOUR_OF_A_KIND) {
      return false;
    }

    // Bomb validation
    if (isSelectedBomb && playPile.length > 0) {
      return this.#validateBombPlay(selectedCards, selectedCombinationType, playPile, playPileCombinationType);
    }

    // Reject invalid combinations
    if (selectedCombinationType === COMBINATION_TYPES.INVALID) {
      return false;
    }

    // Opening play
    if (playPile.length === 0) {
      return this.#validateOpeningPlay(selectedCards, currentTurn, allPlayerHands);
    }

    // Standard play
    return this.#validateStandardPlay(selectedCards, selectedCombinationType, playPile, playPileCombinationType, playPileHighest!);
  }
}
