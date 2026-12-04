import type { GameClient } from "./game/client.js";
import type { Card } from "./game/deck.js";
import type { PlayEntry } from "./game/state.js";
import { AI_PERSONAS } from "./ai/personas.js";
import { COMBINATION_TYPES, Card as CardClass, Rules } from "./game/index.js";
import { PLAYER_TYPES } from "./player/index.js";
import type { Player } from "./player/base.js";
import type { AIPlayer } from "./player/ai.js";
import { log } from "./utils.js";

export interface UIId {
  gameMessages: string;
  playersHands: string;
  playArea: string;
  gameContent: string;
  playButton: string;
  passButton: string;
  resignButton: string;
  newGameButton: string;
  startGameButton: string;
  cancelButton: string;
  resetButton: string;
  historyButton: string;
  historyModal: string;
  historyCloseButton: string;
  historyContent: string;
  aiSelection: string;
  aiDropdown: string;
  aiDescription: string;
  addAIPlayerButton: string;
  removeAIPlayerButton: string;
}

interface UIElementDef {
  id: string;
  event?: string;
  tag?: string;
}

// Single source of truth for all UI elements: DOM ID + optional click event + element tag
const UI_ELEMENTS: Record<keyof UIId, UIElementDef> = {
  gameMessages: { id: "game-messages" },
  playersHands: { id: "players-hands" },
  playArea: { id: "play-area" },
  gameContent: { id: "game-content" },
  playButton: { id: "play-button", event: "playClicked" },
  passButton: { id: "pass-button", event: "passClicked" },
  resignButton: { id: "resign-button", event: "resignClicked" },
  newGameButton: { id: "new-game-button", event: "newGameClicked" },
  startGameButton: { id: "start-game-button", event: "startClicked" },
  cancelButton: { id: "cancel-button", event: "cancelClicked" },
  resetButton: { id: "reset-button", event: "resetClicked" },
  historyButton: { id: "history-button", event: "historyClicked" },
  historyModal: { id: "history-modal" },
  historyCloseButton: { id: "history-close-button", event: "historyClosed" },
  historyContent: { id: "history-content" },
  aiSelection: { id: "ai-selection", tag: "div" },
  aiDropdown: { id: "ai-dropdown", tag: "select" },
  aiDescription: { id: "ai-description", tag: "p" },
  addAIPlayerButton: { id: "add-ai-player-button", event: "addAIPlayerClicked" },
  removeAIPlayerButton: { id: "remove-ai-player-button", event: "removeAIPlayerClicked" },
};

// Emoji indicators for combination type display in the play area header
const COMBINATION_EMOJI: Record<string, string> = {
  [COMBINATION_TYPES.SINGLE]: "\uD83C\uDCCF",
  [COMBINATION_TYPES.PAIR]: "\uD83C\uDCCF\u200D\uD83C\uDCCF",
  [COMBINATION_TYPES.TRIPLE]: "\uD83C\uDCCF\u200D\uD83C\uDCCF\u200D\uD83C\uDCCF",
  [COMBINATION_TYPES.STRAIGHT]: "\uD83E\uDE9C",
  [COMBINATION_TYPES.FOUR_OF_A_KIND]: "\uD83C\uDCCF\u200D\uD83C\uDCCF\u200D\uD83C\uDCCF\u200D\uD83C\uDCCF",
  [COMBINATION_TYPES.CONSECUTIVE_PAIRS]: "\uD83D\uDCA3",
};

type EventListener = (_data: unknown) => void;

type PreRenderCallback = (_cardSpan: HTMLElement, _card: Card) => void;

export class UI {
  gameClient: GameClient;
  id: UIId;
  messageTimeout: ReturnType<typeof setTimeout> | null;
  _listeners: Record<string, EventListener[]>;
  private readonly rules: Rules;

  // DOM element references (assigned in init(), null before that)
  gameMessages!: HTMLElement | null;
  playersHands!: HTMLElement | null;
  playArea!: HTMLElement | null;
  gameContent!: HTMLElement | null;
  playButton!: HTMLElement | null;
  passButton!: HTMLElement | null;
  resignButton!: HTMLElement | null;
  newGameButton!: HTMLElement | null;
  startGameButton!: HTMLElement | null;
  cancelButton!: HTMLElement | null;
  resetButton!: HTMLElement | null;
  historyButton!: HTMLElement | null;
  historyModal!: HTMLElement | null;
  historyCloseButton!: HTMLElement | null;
  historyContent!: HTMLElement | null;
  aiSelection!: HTMLElement | null;
  aiDropdown!: HTMLSelectElement | null;
  aiDescription!: HTMLElement | null;
  addAIPlayerButton!: HTMLElement | null;
  removeAIPlayerButton!: HTMLElement | null;

  /**
   * Initialize a new UI instance.
   * @param gameClient The GameClient instance for this UI.
   */
  constructor(gameClient: GameClient) {
    this.gameClient = gameClient;
    this.rules = new Rules();
    this.id = Object.fromEntries(Object.entries(UI_ELEMENTS).map(([k, v]) => [k, v.id])) as unknown as UIId;
    this.messageTimeout = null;
    this._listeners = {};

    // Initialize DOM element references to null
    for (const key of Object.keys(UI_ELEMENTS) as Array<keyof UIId>) {
      (this as unknown as Record<keyof UIId, null>)[key] = null;
    }
  }

  on(eventName: string, listener: EventListener): void {
    if (!this._listeners[eventName]) {
      this._listeners[eventName] = [];
    }
    this._listeners[eventName].push(listener);
  }

  emit(eventName: string, data: unknown): void {
    if (this._listeners[eventName]) {
      this._listeners[eventName].forEach((listener) => listener(data));
    }
  }

  /**
   * Binds DOM element references from the page.
   */
  #bindDOMElements(): void {
    const self = this as unknown as Record<string, unknown>;
    for (const [key, def] of Object.entries(UI_ELEMENTS)) {
      if (def.tag) {
        const el = document.createElement(def.tag);
        el.id = def.id;
        self[key] = el;
      } else {
        self[key] = document.getElementById(def.id);
      }
    }
  }

  /**
   * Attaches event listeners that emit UI events.
   */
  #bindEventListeners(): void {
    for (const [prop, def] of Object.entries(UI_ELEMENTS)) {
      if (!def.event) continue;
      const btn = (this as unknown as Record<string, HTMLElement | null>)[prop];
      if (btn)
        btn.addEventListener("click", (e) => {
          // Prevent default for history button to avoid page jump
          if (def.event === "historyClicked") e.preventDefault();
          this.emit(def.event!, undefined);
        });
    }
  }

  /**
   * Attaches modal-specific event listeners (overlay click, Escape key).
   */
  #bindModalListeners(): void {
    // Close modal when clicking the overlay background
    if (this.historyModal) {
      this.historyModal.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).id === "history-modal") {
          this.closeHistory();
        }
      });
    }
    // Close modal on Escape key
    const handleKeydown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        this.closeHistory();
        document.removeEventListener("keydown", handleKeydown);
      }
    };
    document.addEventListener("keydown", handleKeydown);
  }

  /**
   * Opens the history modal.
   */
  openHistory(): void {
    if (this.historyModal) {
      this.closeHistory(); // Clear any existing content first
      this.renderPlayHistory();
      this.historyModal.style.display = "flex";
    }
  }

  /**
   * Closes the history modal.
   */
  closeHistory(): void {
    if (this.historyModal) {
      this.historyModal.style.display = "none";
    }
  }

  /**
   * Renders the play history in the modal.
   */
  renderPlayHistory(): void {
    if (!this.historyContent) return;

    const history = this.gameClient.getPlayHistory();

    if (history.length === 0) {
      this.historyContent.innerHTML = `<div class="history-empty">Start a game to see the play log</div>`;
      return;
    }

    const grouped = this.gameClient.getPlayHistoryGroupedByRound();
    const currentRound = this.gameClient.getCurrentPlayRound();

    let html = "";
    for (const [round, entries] of grouped) {
      html += this.#renderHistoryRound(round, entries, currentRound);
    }

    this.historyContent.innerHTML = html;
  }

  /** Renders a single round's container with toggle and entries. */
  #renderHistoryRound(round: number, entries: PlayEntry[], currentRound: number): string {
    const isCurrentRound = round === currentRound;
    const checked = isCurrentRound ? " checked" : "";
    const labelText = isCurrentRound ? `Round ${round} (current)` : `Round ${round}`;
    let html = `<div class="history-round">`;
    html += `<input type="checkbox" class="round-checkbox" id="round-toggle-${round}"${checked}>`;
    html += `<label class="round-toggle" for="round-toggle-${round}"></label>`;
    html += `<div class="history-round-label">${labelText}</div>`;
    html += `<div class="round-content">`;
    for (const entry of entries) {
      html += this.#renderHistoryEntry(entry);
    }
    html += `</div></div>`;
    return html;
  }

  /** Renders a single play history entry (pass, win, resign, or play). */
  #renderHistoryEntry(entry: PlayEntry): string {
    const playerName = `Player ${entry.playerIndex + 1}`;
    let html = `<div class="history-entry">`;
    html += `<span class="history-entry-player">${playerName}</span>`;

    switch (entry.action) {
      case "pass":
        html += `<span class="history-entry-action pass">passed</span>`;
        break;
      case "win":
        html += `<span class="history-entry-action win">won the game!</span>`;
        break;
      case "resign":
        html += `<span class="history-entry-action resign">resigned</span>`;
        break;
      default:
        html += `<div class="history-play-area">`;
        html += `<div class="cards-container">`;
        for (const card of entry.cards ?? []) {
          html += this.#renderHistoryCard(card);
        }
        html += `</div></div>`;
    }

    html += `</div>`;
    return html;
  }

  /** Renders a single card span with appropriate color class. */
  #renderHistoryCard(card: Card): string {
    const colorClass = card.suit === "♥" || card.suit === "♦" ? "red" : "black";
    return `<span class="card ${colorClass}">${card.rank}${card.suit}</span>`;
  }

  /**
   * Initializes elements in the ui object.
   */
  init(): void {
    if (typeof document !== "undefined") {
      this.#bindDOMElements();
      this.#bindEventListeners();
      this.#bindModalListeners();
    }
    // Footer version is static — render it as soon as UI is initialized
    this.updateFooterVersion();
  }

  /**
   * Displays a message to the user.
   * @param message The message to display.
   * @param type The type of message (e.g., "error", "info").
   */
  displayMessage(message: string, type: string): void {
    log(`displayMessage: ${message}, type: ${type}`);
    if (this.gameMessages) {
      this.gameMessages.textContent = message;
      this.gameMessages.classList.add(type);
      this.gameMessages.classList.add("visible");
      clearTimeout(this.messageTimeout!);
      this.messageTimeout = setTimeout(() => {
        this.clearMessage();
      }, 3000); // Clear message after 3 seconds
    }
  }

  /**
   * Clears the displayed message.
   */
  clearMessage(): void {
    if (this.gameMessages) {
      this.gameMessages.textContent = "";
      this.gameMessages.className = "";
      this.gameMessages.classList.remove("visible");
    }
  }

  /**
   * Returns a character-based indicator for the given combination type.
   * @param combinationType The combination type (e.g., COMBINATION_TYPES.SINGLE).
   * @param playPile Optional play pile to determine bomb context.
   * @returns The character indicator.
   */
  getCombinationTypeIndicator(combinationType: string, playPile?: Card[]): string {
    // Four-of-a-kind needs bomb context (bomb vs normal)
    if (combinationType === COMBINATION_TYPES.FOUR_OF_A_KIND) {
      return this.rules.isBomb(combinationType, playPile) ? "\uD83D\uDCA3" : COMBINATION_EMOJI[COMBINATION_TYPES.FOUR_OF_A_KIND];
    }
    return COMBINATION_EMOJI[combinationType] ?? "\uD83D\uDFE2";
  }

  /**
   * Renders the play area in the DOM.
   */
  renderPlayArea(): void {
    if (this.gameContent) {
      const combinationType = this.gameClient.getPlayPileCombinationType();
      const playPile = this.gameClient.getPlayPile();
      // For straights, show the card count next to the ladder emoji
      let indicator = this.getCombinationTypeIndicator(combinationType, playPile);
      if (combinationType === COMBINATION_TYPES.STRAIGHT && playPile.length > 0) {
        indicator = `${indicator} <span class="straight-count">(${playPile.length})</span>`;
      }
      this.gameContent.innerHTML = `<h2>Play Area (Round ${this.gameClient.getRoundNumber()}) <span class="combination-type">${indicator}</span></h2>`;
      this.renderCardsContainer(playPile, this.gameContent);
    }
  }

  /**
   * Creates a card element.
   * @param card The card object.
   * @returns The card element.
   */
  createCardElement(card: Card): HTMLElement {
    if (typeof document === "undefined") {
      // Mock for Node.js environment
      return {
        classList: { add: () => {}, remove: () => {} },
        dataset: {},
        addEventListener: () => {},
      } as unknown as HTMLElement;
    }
    const cardSpan = document.createElement("span");
    cardSpan.textContent = `${card.rank}${card.suit}`;
    cardSpan.classList.add("card");
    if (["♦", "♥"].includes(card.suit)) {
      cardSpan.classList.add("red");
    } else {
      cardSpan.classList.add("black");
    }
    cardSpan.dataset.card = JSON.stringify(card);
    return cardSpan;
  }

  /**
   * Renders the entire game state in the DOM.
   */
  render(): void {
    this.renderPlayArea();
    this.renderPlayerHands();
    this.updateButtonStates();
    this.updateFooterVersion();
  }

  /**
   * Updates the version number in the footer.
   */
  updateFooterVersion(): void {
    if (typeof document === "undefined") return;
    const versionSpan = document.querySelector(".game-footer .version") as HTMLElement | null;
    if (versionSpan) {
      versionSpan.textContent = `v${this.gameClient.game?.gameState?.version ?? "0.0.0"}`;
    }
  }

  /**
   * Creates and renders the AI persona dropdown for a specific AI player slot.
   * Each call creates a unique dropdown for that slot.
   * @param playerIndex The index of the AI player.
   * @param parentElement The element to append the dropdown to.
   */
  renderAIPlayerSlot(playerIndex: number, parentElement: HTMLElement): void {
    if (typeof document === "undefined") {
      return;
    }

    // Use unique IDs for this specific slot
    const slotPrefix = `ai-slot-${playerIndex}`;
    const dropdownId = `${slotPrefix}-dropdown`;
    const labelId = `${slotPrefix}-label`;
    const descriptionId = `${slotPrefix}-description`;

    // Remove existing slot UI if re-rendering
    const existingSlot = parentElement.querySelector(`[id="${dropdownId}"]`)?.parentElement;
    if (existingSlot) existingSlot.remove();

    const wrapper = document.createElement("div");
    wrapper.id = `${slotPrefix}-wrapper`;
    wrapper.classList.add("ai-selector");

    const label = document.createElement("label");
    label.htmlFor = dropdownId;
    label.id = labelId;
    label.textContent = `Select AI ${playerIndex + 1}:`;
    wrapper.appendChild(label);

    const dropdown = document.createElement("select");
    dropdown.id = dropdownId;
    dropdown.dataset.playerIndex = String(playerIndex);

    for (const [key, persona] of Object.entries(AI_PERSONAS)) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = `${persona.icon} ${persona.friendly_name}`;
      dropdown.appendChild(option);
    }

    // Register the change event listener on this specific dropdown
    dropdown.addEventListener("change", () => {
      this.emit("aiChanged", { persona: dropdown.value, playerIndex: playerIndex });
    });

    wrapper.appendChild(dropdown);

    const description = document.createElement("p");
    description.id = descriptionId;
    wrapper.appendChild(description);

    parentElement.appendChild(wrapper);

    // Set initial selection based on game state
    const currentAIPersona = this.gameClient.getAIPersona(playerIndex - 1);
    if (typeof currentAIPersona === "string" && currentAIPersona) {
      dropdown.value = currentAIPersona;
      description.textContent = AI_PERSONAS[currentAIPersona]?.description ?? "";
    } else {
      dropdown.value = AI_PERSONAS.random.name;
      description.textContent = AI_PERSONAS.random.description;
    }
  }

  /**
   * Renders cards to a target element.
   * @param cards The array of cards.
   * @param targetElement The element in which to render.
   * @param preRender An optional function to run on each card element before rendering.
   */
  renderCardsContainer(cards: Card[], targetElement: HTMLElement, preRender: PreRenderCallback | null = null): void {
    if (typeof document === "undefined") {
      // Mock for Node.js environment
      return;
    }
    const cardsContainer = document.createElement("div");
    cardsContainer.classList.add("cards-container");
    targetElement.appendChild(cardsContainer);

    cards.forEach((card) => {
      const cardSpan = this.createCardElement(card);
      if (preRender != null) {
        preRender(cardSpan, card);
      }
      cardsContainer.appendChild(cardSpan);
    });
  }

  /**
   * Renders a single player's hand in the DOM.
   * @param playerIndex The index of the player.
   * @param handDiv The div element to render the hand in.
   */
  renderPlayerHand(playerIndex: number, handDiv: HTMLElement): void {
    const player = this.gameClient.getPlayers(playerIndex) as Player;

    this.#renderPlayerLabel(playerIndex, player, handDiv);
    this.#renderGamesCounter(playerIndex, handDiv);
    this.#renderCards(playerIndex, handDiv);
    this.#renderPassedBadge(playerIndex, handDiv);
    this.#renderCardCount(playerIndex, handDiv);
  }

  /** Builds the player label text (title + winner suffix). */
  #buildPlayerLabel(playerIndex: number, player: Player): string {
    let text = `Player ${playerIndex + 1}`;

    if (player.type === PLAYER_TYPES.AI) {
      const aiPlayer = player as AIPlayer;
      const persona = aiPlayer.ai.persona;
      if (persona && AI_PERSONAS[persona]) {
        text += `: ${AI_PERSONAS[persona].icon} ${AI_PERSONAS[persona].friendly_name} AI`;
      } else {
        text += " (AI)";
      }
    } else if (player.type === PLAYER_TYPES.HUMAN) {
      text += ": 🎮 You";
    }

    if (this.gameClient.isGameOver() && this.gameClient.getPlayerHands(playerIndex).length === 0) {
      this.displayMessage(`${text} - wins in ${this.gameClient.getRoundNumber()} rounds!`, "info");
      text += " (Winner!)";
    }

    return text;
  }

  /** Ensures an element matching a selector exists inside parent, returning it. */
  #ensureEl(parent: HTMLElement, selector: string, tag: string, prepend = false): HTMLElement {
    let el = parent.querySelector(selector) as HTMLElement | null;
    if (!el) {
      el = document.createElement(tag);
      if (selector.startsWith(".")) {
        el.classList.add(selector.slice(1));
      } else if (selector.startsWith("#")) {
        el.id = selector.slice(1);
      }
      if (prepend) {
        parent.prepend(el);
      } else {
        parent.appendChild(el);
      }
    }
    return el;
  }

  /** Renders the player label (h2). */
  #renderPlayerLabel(playerIndex: number, player: Player, handDiv: HTMLElement): void {
    const label = this.#buildPlayerLabel(playerIndex, player);
    const h2 = this.#ensureEl(handDiv, "h2", "h2", true);
    h2.textContent = label;
  }

  /** Renders the games won/played counter. */
  #renderGamesCounter(playerIndex: number, handDiv: HTMLElement): void {
    const el = this.#ensureEl(handDiv, ".games-counter", "p");
    const gamesWon = this.gameClient.getGamesWon(playerIndex) as number;
    const gamesPlayed = this.gameClient.getGamesPlayed(playerIndex) as number;
    el.textContent = `Won/Played: ${gamesWon}/${gamesPlayed}`;
  }

  /** Renders the cards container and individual cards. */
  #renderCards(playerIndex: number, handDiv: HTMLElement): void {
    const cardsContainer = this.#ensureEl(handDiv, ".cards-container", "div");
    cardsContainer.innerHTML = "";

    const preRender = (cardSpan: HTMLElement, card: Card): void => {
      const currentPlayer = this.gameClient.getPlayers(playerIndex) as Player;
      if (playerIndex === this.gameClient.getCurrentPlayerIndex() && currentPlayer.type === PLAYER_TYPES.HUMAN) {
        if (cardSpan && cardSpan.addEventListener) {
          cardSpan.addEventListener("click", () => {
            this.emit("cardClicked", card);
          });
        }
      }
      if (this.gameClient.isCardSelected(card)) {
        if (cardSpan) cardSpan.classList.add("selected");
      }
    };
    const playerHand = this.gameClient.getPlayerHands(playerIndex) as Card[];
    this.renderCardsContainer(playerHand, cardsContainer, preRender);
  }

  /** Conditionally adds or removes the "Passed" badge. */
  #renderPassedBadge(playerIndex: number, handDiv: HTMLElement): void {
    const playerPassed = this.gameClient.game?.gameState?.playerPassed?.[playerIndex];
    const shouldShow = this.gameClient.isGameStarted() && !this.gameClient.isGameOver() && playerPassed;
    const existing = handDiv.querySelector(".passed-badge") as HTMLElement | null;

    if (shouldShow && !existing) {
      const badge = document.createElement("span");
      badge.classList.add("passed-badge");
      badge.textContent = "Passed";
      handDiv.appendChild(badge);
    } else if (!shouldShow && existing) {
      existing.remove();
    }
  }

  /** Renders the card count ("Cards: X/13"). */
  #renderCardCount(playerIndex: number, handDiv: HTMLElement): void {
    const el = this.#ensureEl(handDiv, ".card-count", "p");
    const playerHand = this.gameClient.getPlayerHands(playerIndex) as Card[];
    el.textContent = `Cards: ${playerHand.length}/13`;
  }

  /** Applies highlight classes (current, round-winner, resigned) to a player's hand div. */
  #highlightPlayerClasses(handDiv: HTMLElement, playerIndex: number): void {
    const playerPassed = this.gameClient.game?.gameState?.playerPassed?.[playerIndex];
    const isCurrentPlayer = playerIndex === this.gameClient.getCurrentPlayerIndex();
    handDiv.classList.toggle("current", isCurrentPlayer && this.gameClient.isGameStarted() && !playerPassed);

    if (this.gameClient.isGameOver()) {
      const isResigned = this.gameClient.game?.gameState?.resigned;
      if (isResigned) {
        const resignedPlayer = this.gameClient.game?.gameState?.resignedPlayer;
        handDiv.classList.toggle("resigned", playerIndex === resignedPlayer);
        handDiv.classList.remove("round-winner");
      } else {
        const lastToPlay = this.gameClient.game?.gameState?.lastPlayerToPlay;
        handDiv.classList.toggle("round-winner", playerIndex === lastToPlay);
        handDiv.classList.remove("resigned");
      }
    } else {
      handDiv.classList.remove("round-winner");
      handDiv.classList.remove("resigned");
    }
  }

  /**
   * Renders all player hands in the DOM.
   */
  renderPlayerHands(): void {
    if (!this.playersHands) return;
    const playersHands = this.playersHands;
    playersHands.innerHTML = ""; // Clear the entire container once
    const allHands = this.gameClient.getPlayerHands() as Card[][];
    allHands.forEach((hand, i) => {
      const playerHandDiv = this.#ensureEl(playersHands, `#player-hand-${i}`, "div");
      playerHandDiv.classList.add("player-hand");

      const player = this.gameClient.getPlayers(i) as Player;
      playerHandDiv.classList.add(player.type);
      this.#highlightPlayerClasses(playerHandDiv, i);

      this.renderPlayerHand(i, playerHandDiv);

      // Render AI persona dropdown for each AI player slot before game starts
      if (player.type === PLAYER_TYPES.AI && !this.gameClient.isGameStarted() && !this.gameClient.isGameOver()) {
        this.renderAIPlayerSlot(i, playerHandDiv);
      }
    });
  }

  /**
   * Updates the description for the selected AI.
   */
  updateAIDescription(personaKey: string): void {
    if (this.aiDescription) {
      const persona = AI_PERSONAS[personaKey];
      this.aiDescription.textContent = persona ? persona.description : "";
    }
  }

  /**
   * Sets the display style of a button element if it exists.
   * @param button The button element to update.
   * @param display The display value to set.
   */
  #setButtonDisplay(button: HTMLElement | null, display: string): void {
    if (button) button.style.display = display;
  }

  /**
   * Updates the state of the play, pass, cancel, resign, reset, and AI management buttons.
   */
  updateButtonStates(): void {
    const currentPlayer = this.gameClient.getCurrentPlayer() as Player | undefined;
    if (!currentPlayer) return;
    const isHumanPlayerTurn = currentPlayer.type === PLAYER_TYPES.HUMAN;
    const numAIPlayers = this.gameClient.getNumAIPlayers();
    const resignConfirming = this.gameClient.game?.gameState?.resignConfirming ?? false;

    if (this.gameClient.isGameOver()) {
      this.#setButtonDisplay(this.playButton, "none");
      this.#setButtonDisplay(this.passButton, "none");
      this.#setButtonDisplay(this.resignButton, "none");
      this.#setButtonDisplay(this.cancelButton, "none");
      this.#setButtonDisplay(this.newGameButton, "block");
      this.#setButtonDisplay(this.startGameButton, "none");
      this.#setButtonDisplay(this.addAIPlayerButton, "none");
      this.#setButtonDisplay(this.removeAIPlayerButton, "none");
      if (this.resetButton) {
        this.#setButtonDisplay(this.resetButton, "block");
        (this.resetButton as HTMLButtonElement).disabled = false;
      }
    } else if (!this.gameClient.isGameStarted()) {
      this.#setButtonDisplay(this.playButton, "none");
      this.#setButtonDisplay(this.passButton, "none");
      this.#setButtonDisplay(this.resignButton, "none");
      this.#setButtonDisplay(this.cancelButton, "none");
      this.#setButtonDisplay(this.newGameButton, "none");
      this.#setButtonDisplay(this.startGameButton, "block");
      this.#setButtonDisplay(this.addAIPlayerButton, "block");
      this.#setButtonDisplay(this.removeAIPlayerButton, "block");
      if (this.resetButton) {
        this.#setButtonDisplay(this.resetButton, "block");
        (this.resetButton as HTMLButtonElement).disabled = false;
      }
      // Enable/disable add/remove buttons based on AI count
      if (this.addAIPlayerButton) {
        (this.addAIPlayerButton as HTMLButtonElement).disabled = numAIPlayers >= 3;
      }
      if (this.removeAIPlayerButton) {
        (this.removeAIPlayerButton as HTMLButtonElement).disabled = numAIPlayers <= 1;
      }
    } else {
      // Active game
      if (this.playButton) {
        this.#setButtonDisplay(this.playButton, "block");
        (this.playButton as HTMLButtonElement).disabled = resignConfirming || !isHumanPlayerTurn;
      }
      if (this.passButton) {
        this.#setButtonDisplay(this.passButton, "block");
        (this.passButton as HTMLButtonElement).disabled = resignConfirming || !isHumanPlayerTurn;
      }
      if (this.resignButton) {
        const btn = this.resignButton as HTMLButtonElement;
        btn.style.display = "block";
        btn.disabled = !resignConfirming && !isHumanPlayerTurn;
        btn.textContent = resignConfirming ? "Confirm?" : "Resign";
      }
      if (this.cancelButton) {
        this.#setButtonDisplay(this.cancelButton, "block");
        (this.cancelButton as HTMLButtonElement).disabled = !isHumanPlayerTurn;
      }
      this.#setButtonDisplay(this.newGameButton, "none");
      this.#setButtonDisplay(this.startGameButton, "none");
      this.#setButtonDisplay(this.addAIPlayerButton, "none");
      this.#setButtonDisplay(this.removeAIPlayerButton, "none");
      this.#setButtonDisplay(this.resetButton, "none");
    }
  }

  /**
   * Updates the 'selected' class on all card DOM elements in the current player's hand
   * based on the game's selectedCards.
   */
  renderSelectedCards(): void {
    if (typeof document === "undefined") {
      return;
    }
    const currentPlayerHandDiv = document.getElementById(`player-hand-${this.gameClient.getCurrentPlayerIndex()}`);
    if (!currentPlayerHandDiv) {
      return;
    }

    const cardElements = currentPlayerHandDiv.querySelectorAll(".card");
    cardElements.forEach((cardEl) => {
      const cardData = (cardEl as HTMLElement).dataset.card;
      if (!cardData) return;
      const card = CardClass.parse(cardData);
      const isSelected = this.gameClient.isCardSelected(card);
      if (isSelected) {
        cardEl.classList.add("selected");
      } else {
        cardEl.classList.remove("selected");
      }
    });
  }
}

export default UI;
