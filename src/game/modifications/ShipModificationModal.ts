import { soundFx } from '../audio';
import {
  ShipModification,
  getModificationById,
  getModificationUpgradeDeltaLabel,
  getRandomModifications,
} from './modificationsData';
import { campaignManager } from '../campaign/CampaignManager';
import {
  MAX_MODIFICATION_LEVEL,
  MAX_PLAYER_ABILITIES,
  MAX_PLAYER_MODIFICATIONS,
} from '../campaign/xpConfig';
import { ShipAbility, getRandomAbilities } from '../abilities/abilitiesData';

export type ModificationModalMode = 'select' | 'upgrade' | 'ability';

const LOCK_ICON_SVG = `
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="16" y="28" width="32" height="24" rx="4" fill="#0f172a" stroke="#475569" stroke-width="2.5"/>
    <path d="M22 28 V20 C22 14.5 26.5 10 32 10 C37.5 10 42 14.5 42 20 V28" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>
    <circle cx="32" cy="39" r="3.5" fill="#64748b"/>
    <line x1="32" y1="42" x2="32" y2="47" stroke="#64748b" stroke-width="2.5" stroke-linecap="round"/>
  </svg>
`;

export class ShipModificationModal {
  private modalEl: HTMLElement | null = null;
  private cardsContainer: HTMLElement | null = null;
  private isOpenState = false;
  private currentMode: ModificationModalMode = 'select';
  private currentOffers: ShipModification[] = [];
  private currentAbilityOffers: ShipAbility[] = [];
  private currentSlots: Array<{ mod: ShipModification; level: number } | null> = [];
  private activeSector = 1;
  private onCompleteCallback: (() => void) | null = null;
  private keydownListener: ((e: KeyboardEvent) => void) | null = null;
  private isSelecting = false;

  constructor() {
    this.ensureDom();
  }

  private ensureDom(): void {
    let el = document.getElementById('modal-modification');
    if (!el) {
      el = document.createElement('div');
      el.id = 'modal-modification';
      el.className = 'hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Прокачка модификаций корабля');

      el.innerHTML = `
        <div class="modal-modification-window">
          <div class="modal-card-scanlines"></div>
          <header class="mod-header-wrap">
            <div class="mod-badge" id="mod-modal-badge">LEVEL UP // СИСТЕМА МОДИФИКАЦИЙ</div>
            <h2 class="mod-title" id="mod-modal-title">ВЫБЕРИТЕ МОДИФИКАЦИЮ</h2>
            <div class="mod-subtitle" id="mod-modal-subtitle">ВЫБЕРИТЕ 1 ИЗ 3 СИСТЕМ</div>
          </header>

          <div class="mod-cards-grid" id="mod-cards-grid"></div>

          <footer class="mod-footer">
            <span class="mod-hint-text" id="mod-hint-text">СОВЕТ: НАЖМИТЕ НА КАРТОЧКУ ИЛИ КЛАВИШИ [1], [2], [3] ДЛЯ ВЫБОРА</span>
          </footer>
        </div>
      `;

      document.body.appendChild(el);
    }

    this.modalEl = el;
    this.cardsContainer = el.querySelector('#mod-cards-grid');
  }

  public isOpen(): boolean {
    return this.isOpenState;
  }

  public openLevelUp(
    sector: number,
    playerLevel: number,
    onComplete: () => void,
  ): void {
    this.ensureDom();
    if (!this.modalEl || !this.cardsContainer) return;

    this.activeSector = sector;
    this.onCompleteCallback = onComplete;
    this.isOpenState = true;
    this.isSelecting = false;

    const shouldSelectAbility = campaignManager.shouldOfferNewAbility(sector);
    const shouldSelectMod = campaignManager.shouldOfferNewModification(sector);
    const hasUpgradable = campaignManager.hasUpgradableModification();
    this.currentMode = shouldSelectAbility
      ? 'ability'
      : shouldSelectMod || !hasUpgradable
        ? 'select'
        : 'upgrade';

    const badgeEl = this.modalEl.querySelector('#mod-modal-badge');
    const titleEl = this.modalEl.querySelector('#mod-modal-title');
    const subtitleEl = this.modalEl.querySelector('#mod-modal-subtitle');
    const hintEl = this.modalEl.querySelector('#mod-hint-text');

    if (this.currentMode === 'ability') {
      const unlockedIds = campaignManager.getUnlockedAbilityIds();
      this.currentAbilityOffers = getRandomAbilities(3, unlockedIds);
      this.cardsContainer.classList.remove('mod-cards-grid--4');
      const slotKeys = ['SHIFT', 'Q', 'E'];
      const slotKey = slotKeys[unlockedIds.length] ?? 'E';

      if (badgeEl) badgeEl.textContent = `УРОВЕНЬ ${playerLevel} // НОВАЯ СПОСОБНОСТЬ`;
      if (titleEl) titleEl.textContent = 'ВЫБЕРИТЕ СПОСОБНОСТЬ';
      if (subtitleEl) {
        subtitleEl.textContent = `ФАЗА ${sector} // ВЫБЕРИТЕ 1 ИЗ ${this.currentAbilityOffers.length} СПОСОБНОСТЕЙ (СЛОТ ${unlockedIds.length + 1} ИЗ ${MAX_PLAYER_ABILITIES} · КЛАВИША [${slotKey}])`;
      }
      if (hintEl) {
        hintEl.textContent = 'СОВЕТ: НАЖМИТЕ НА КАРТОЧКУ ИЛИ КЛАВИШИ [1], [2], [3] ДЛЯ ВЫБОРА';
      }

      this.renderAbilityCards(slotKey);
    } else if (this.currentMode === 'select') {
      const appliedIds = campaignManager.getAppliedUpgradeIds();
      this.currentOffers = getRandomModifications(3, appliedIds);
      this.cardsContainer.classList.remove('mod-cards-grid--4');

      if (badgeEl) badgeEl.textContent = `УРОВЕНЬ ${playerLevel} // НОВАЯ МОДИФИКАЦИЯ`;
      if (titleEl) titleEl.textContent = 'ВЫБЕРИТЕ МОДИФИКАЦИЮ';
      if (subtitleEl) {
        subtitleEl.textContent = `ФАЗА ${sector} // ВЫБЕРИТЕ 1 ИЗ ${this.currentOffers.length} СИСТЕМ (СЛОТ ${appliedIds.length + 1} ИЗ ${MAX_PLAYER_MODIFICATIONS})`;
      }
      if (hintEl) {
        hintEl.textContent = 'СОВЕТ: НАЖМИТЕ НА КАРТОЧКУ ИЛИ КЛАВИШИ [1], [2], [3] ДЛЯ ВЫБОРА';
      }

      this.renderSelectCards();
    } else {
      const appliedIds = campaignManager.getAppliedUpgradeIds();
      const levels = campaignManager.getModificationLevels();
      this.currentSlots = [];
      for (let i = 0; i < MAX_PLAYER_MODIFICATIONS; i++) {
        const id = appliedIds[i];
        const mod = id ? getModificationById(id) : undefined;
        if (mod) {
          this.currentSlots.push({ mod, level: levels[id] ?? 1 });
        } else {
          this.currentSlots.push(null);
        }
      }
      this.cardsContainer.classList.remove('mod-cards-grid--4');

      if (badgeEl) badgeEl.textContent = `УРОВЕНЬ ${playerLevel} // ПРОКАЧКА СИСТЕМ`;
      if (titleEl) titleEl.textContent = 'УЛУЧШЕНИЕ МОДИФИКАЦИЙ';
      if (subtitleEl) {
        subtitleEl.textContent = 'БЕСПЛАТНОЕ УСИЛЕНИЕ УСТАНОВЛЕННЫХ МОДИФИКАТОРОВ (МАКС. 5 УРОВНЕЙ)';
      }
      if (hintEl) {
        hintEl.textContent = 'СОВЕТ: НАЖМИТЕ НА ОТКРЫТУЮ КАРТОЧКУ ИЛИ КЛАВИШИ [1]–[3] ДЛЯ УЛУЧШЕНИЯ';
      }

      this.renderUpgradeSlots();
    }

    if (this.keydownListener) {
      window.removeEventListener('keydown', this.keydownListener);
    }

    this.keydownListener = (e: KeyboardEvent) => {
      if (!this.isOpenState || this.isSelecting) return;
      const idx = ['1', '2', '3'].indexOf(e.key);
      if (idx === -1) return;

      if (this.currentMode === 'ability' && this.currentAbilityOffers[idx]) {
        e.preventDefault();
        this.handleSelectAbility(this.currentAbilityOffers[idx], idx);
      } else if (this.currentMode === 'select' && this.currentOffers[idx]) {
        e.preventDefault();
        this.handleSelectNew(this.currentOffers[idx], idx);
      } else if (this.currentMode === 'upgrade') {
        const slot = this.currentSlots[idx];
        if (slot && slot.level < MAX_MODIFICATION_LEVEL) {
          e.preventDefault();
          this.handleUpgradeSlot(slot.mod, idx);
        }
      }
    };
    window.addEventListener('keydown', this.keydownListener);

    this.modalEl.classList.remove('hidden');
    soundFx.playSuperReady();
  }

  public close(): void {
    if (this.keydownListener) {
      window.removeEventListener('keydown', this.keydownListener);
      this.keydownListener = null;
    }
    if (this.modalEl) {
      this.modalEl.classList.add('hidden');
    }
    this.isOpenState = false;
    this.isSelecting = false;
  }

  private renderLevelBars(level: number, isLocked = false): string {
    let barsHtml = '<div class="mod-level-bars">';
    for (let i = 1; i <= MAX_MODIFICATION_LEVEL; i++) {
      const filledClass = !isLocked && i <= level ? 'filled' : '';
      const nextClass = !isLocked && i === level + 1 ? 'next-step' : '';
      barsHtml += `<span class="mod-level-bar ${filledClass} ${nextClass}"></span>`;
    }
    barsHtml += '</div>';
    return barsHtml;
  }

  private renderSelectCards(): void {
    const container = this.cardsContainer;
    if (!container) return;
    container.innerHTML = '';

    this.currentOffers.forEach((mod, index) => {
      const card = document.createElement('div');
      card.className = 'mod-card';
      card.setAttribute('data-mod-id', mod.id);
      card.setAttribute('data-index', index.toString());

      card.style.setProperty('--card-accent', mod.accentColor);
      card.style.setProperty('--card-secondary', mod.secondaryColor);
      card.style.setProperty('--card-badge-bg', mod.badgeBg);
      card.style.setProperty('--card-border', `${mod.accentColor}88`);
      card.style.setProperty('--card-glow', `${mod.accentColor}55`);
      card.style.setProperty('--card-inner-glow', `${mod.accentColor}22`);

      card.innerHTML = `
        <div class="mod-card-top">
          <span class="mod-category-badge">${mod.categoryLabel}</span>
          <span class="mod-card-index">[${index + 1}]</span>
        </div>

        <div class="mod-icon-wrapper">
          <div class="mod-icon-svg">${mod.iconSvg}</div>
        </div>

        <h3 class="mod-name">${mod.name}</h3>

        <div class="mod-bonus-badge">${mod.bonusValue}</div>

        <div class="mod-short-desc">${mod.shortDesc}</div>

        ${this.renderLevelBars(1)}

        <button type="button" class="mod-select-btn" data-btn-index="${index}">
          ВЫБРАТЬ // [${index + 1}]
        </button>
      `;

      card.addEventListener('mouseenter', () => {
        if (!card.classList.contains('dimmed') && !card.classList.contains('selected')) {
          soundFx.playUiHover();
        }
      });

      card.addEventListener('click', () => {
        if (!this.isSelecting) {
          this.handleSelectNew(mod, index);
        }
      });

      container.appendChild(card);
    });
  }

  private renderUpgradeSlots(): void {
    const container = this.cardsContainer;
    if (!container) return;
    container.innerHTML = '';

    this.currentSlots.forEach((slot, index) => {
      const card = document.createElement('div');
      card.setAttribute('data-index', index.toString());

      if (!slot) {
        card.className = 'mod-card mod-card--locked';
        card.innerHTML = `
          <div class="mod-card-top">
            <span class="mod-category-badge">СЛОТ ${index + 1}</span>
            <span class="mod-card-index">ЗАКРЫТО</span>
          </div>

          <div class="mod-icon-wrapper mod-icon-wrapper--locked">
            <div class="mod-icon-svg">${LOCK_ICON_SVG}</div>
          </div>

          <h3 class="mod-name">ЯЧЕЙКА ЗАБЛОКИРОВАНА</h3>

          <div class="mod-bonus-badge">НЕДОСТУПНО</div>

          <div class="mod-short-desc">Новый модификатор откроется при переходе в следующую фазу.</div>

          ${this.renderLevelBars(0, true)}

          <button type="button" class="mod-select-btn" disabled>
            ЗАКРЫТО
          </button>
        `;
        container.appendChild(card);
        return;
      }

      const { mod, level } = slot;
      const isMaxed = level >= MAX_MODIFICATION_LEVEL;

      card.className = isMaxed ? 'mod-card mod-card--maxed' : 'mod-card';
      card.setAttribute('data-mod-id', mod.id);

      card.style.setProperty('--card-accent', mod.accentColor);
      card.style.setProperty('--card-secondary', mod.secondaryColor);
      card.style.setProperty('--card-badge-bg', mod.badgeBg);
      card.style.setProperty('--card-border', `${mod.accentColor}88`);
      card.style.setProperty('--card-glow', `${mod.accentColor}55`);
      card.style.setProperty('--card-inner-glow', `${mod.accentColor}22`);

      card.innerHTML = `
        <div class="mod-card-top">
          <span class="mod-category-badge">${mod.categoryLabel} // УР. ${level}/${MAX_MODIFICATION_LEVEL}</span>
          <span class="mod-card-index">[${index + 1}]</span>
        </div>

        <div class="mod-icon-wrapper">
          <div class="mod-icon-svg">${mod.iconSvg}</div>
        </div>

        <h3 class="mod-name">${mod.name}</h3>

        <div class="mod-bonus-badge">${getModificationUpgradeDeltaLabel(mod.id, level)}</div>

        <div class="mod-short-desc">${mod.shortDesc}</div>

        ${this.renderLevelBars(level)}

        <button type="button" class="mod-select-btn" ${isMaxed ? 'disabled' : ''}>
          ${isMaxed ? 'МАКС. УРОВЕНЬ' : `УЛУЧШИТЬ → УР. ${level + 1} [${index + 1}]`}
        </button>
      `;

      if (!isMaxed) {
        card.addEventListener('mouseenter', () => {
          if (!card.classList.contains('dimmed') && !card.classList.contains('selected')) {
            soundFx.playUiHover();
          }
        });

        card.addEventListener('click', () => {
          if (!this.isSelecting) {
            this.handleUpgradeSlot(mod, index);
          }
        });
      }

      container.appendChild(card);
    });
  }

  private handleSelectNew(mod: ShipModification, index: number): void {
    if (!this.isOpenState || !this.cardsContainer || this.isSelecting) return;
    this.isSelecting = true;

    soundFx.playUpgradeSelect();

    const allCards = this.cardsContainer.querySelectorAll<HTMLElement>('.mod-card');
    allCards.forEach((c, idx) => {
      if (idx === index) {
        c.classList.add('selected');
        const btn = c.querySelector<HTMLButtonElement>('.mod-select-btn');
        if (btn) btn.textContent = 'ВЫБРАНО ✓';
      } else {
        c.classList.add('dimmed');
      }
    });

    campaignManager.selectNewModification(mod.id, this.activeSector);

    window.setTimeout(() => {
      this.close();
      const cb = this.onCompleteCallback;
      this.onCompleteCallback = null;
      cb?.();
    }, 380);
  }

  private handleUpgradeSlot(mod: ShipModification, index: number): void {
    if (!this.isOpenState || !this.cardsContainer || this.isSelecting) return;
    this.isSelecting = true;

    soundFx.playUpgradeSelect();
    campaignManager.upgradeModification(mod.id);

    const newLevel = campaignManager.getModificationLevel(mod.id);
    const allCards = this.cardsContainer.querySelectorAll<HTMLElement>('.mod-card');
    allCards.forEach((c, idx) => {
      if (idx === index) {
        c.classList.add('selected');
        const bars = c.querySelectorAll<HTMLElement>('.mod-level-bar');
        bars.forEach((b, bIdx) => {
          b.classList.remove('next-step');
          if (bIdx < newLevel) {
            b.classList.add('filled');
          }
        });
        const btn = c.querySelector<HTMLButtonElement>('.mod-select-btn');
        if (btn) btn.textContent = `УЛУЧШЕНО → УР. ${newLevel} ✓`;
      } else {
        c.classList.add('dimmed');
      }
    });

    window.setTimeout(() => {
      this.close();
      const cb = this.onCompleteCallback;
      this.onCompleteCallback = null;
      cb?.();
    }, 380);
  }

  private renderAbilityCards(slotKey: string): void {
    const container = this.cardsContainer;
    if (!container) return;
    container.innerHTML = '';

    this.currentAbilityOffers.forEach((ability, index) => {
      const card = document.createElement('div');
      card.className = 'mod-card';
      card.setAttribute('data-ability-id', ability.id);
      card.setAttribute('data-index', index.toString());

      card.style.setProperty('--card-accent', ability.accentColor);
      card.style.setProperty('--card-secondary', ability.secondaryColor);
      card.style.setProperty('--card-badge-bg', ability.badgeBg);
      card.style.setProperty('--card-border', `${ability.accentColor}88`);
      card.style.setProperty('--card-glow', `${ability.accentColor}55`);
      card.style.setProperty('--card-inner-glow', `${ability.accentColor}22`);

      card.innerHTML = `
        <div class="mod-card-top">
          <span class="mod-category-badge">${ability.categoryLabel}</span>
          <span class="mod-card-index">[${index + 1}]</span>
        </div>

        <div class="mod-icon-wrapper">
          <div class="mod-icon-svg">${ability.iconSvg}</div>
        </div>

        <h3 class="mod-name">${ability.name}</h3>

        <div class="mod-bonus-badge">${ability.bonusValue}</div>

        <div class="mod-short-desc">${ability.shortDesc}</div>

        <button type="button" class="mod-select-btn" data-btn-index="${index}">
          ВЫБРАТЬ [${slotKey}] // [${index + 1}]
        </button>
      `;

      card.addEventListener('mouseenter', () => {
        if (!card.classList.contains('dimmed') && !card.classList.contains('selected')) {
          soundFx.playUiHover();
        }
      });

      card.addEventListener('click', () => {
        if (!this.isSelecting) {
          this.handleSelectAbility(ability, index);
        }
      });

      container.appendChild(card);
    });
  }

  private handleSelectAbility(ability: ShipAbility, index: number): void {
    if (!this.isOpenState || !this.cardsContainer || this.isSelecting) return;
    this.isSelecting = true;

    soundFx.playUpgradeSelect();

    const allCards = this.cardsContainer.querySelectorAll<HTMLElement>('.mod-card');
    allCards.forEach((c, idx) => {
      if (idx === index) {
        c.classList.add('selected');
        const btn = c.querySelector<HTMLButtonElement>('.mod-select-btn');
        if (btn) btn.textContent = 'СПОСОБНОСТЬ ОТКРЫТА ✓';
      } else {
        c.classList.add('dimmed');
      }
    });

    campaignManager.selectNewAbility(ability.id, this.activeSector);
    window.dispatchEvent(
      new CustomEvent('ability-unlocked', {
        detail: { id: ability.id, sector: this.activeSector },
      }),
    );

    window.setTimeout(() => {
      this.close();
      const cb = this.onCompleteCallback;
      this.onCompleteCallback = null;
      cb?.();
    }, 380);
  }
}

export const shipModificationModal = new ShipModificationModal();
