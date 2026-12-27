import { soundFx } from '../audio';
import { campaignManager } from '../campaign/CampaignManager';
import { MISSILE_RARITY_CONFIG, ShopMissileOffer } from './missilesCatalog';

export interface ShopOpenOptions {
  offers: ShopMissileOffer[];
  purchasedIds: Set<string>;
  getScrap: () => number;
  onBuy: (offer: ShopMissileOffer) => boolean;
  onBuyPartLimit: (category: string, price: number) => boolean;
  onClose: () => void;
}

interface PartLimitOffer {
  category: 'guns' | 'engines' | 'body' | 'wings';
  name: string;
  limitLabel: string;
  price: number;
  accentColor: string;
  iconSvg: string;
}

const PART_LIMIT_OFFERS: PartLimitOffer[] = [
  {
    category: 'guns',
    name: 'ПУШКИ',
    limitLabel: '1 → 2 (+1)',
    price: 450,
    accentColor: '#f87171',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 20V9M17 20V9M5 9h4M15 9h4M7 9V4M17 9V4"/></svg>`,
  },
  {
    category: 'engines',
    name: 'ДВИГАТЕЛИ',
    limitLabel: '1 → 2 (+1)',
    price: 340,
    accentColor: '#fb923c',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8l-1 6H9L8 4z"/><path d="M9 10l-3 5h12l-3-5"/><path d="M9 15l3 5 3-5"/></svg>`,
  },
  {
    category: 'body',
    name: 'КОРПУС',
    limitLabel: '1 → 2 (+1)',
    price: 400,
    accentColor: '#34d399',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z"/></svg>`,
  },
  {
    category: 'wings',
    name: 'КРЫЛЬЯ',
    limitLabel: '2 → 4 (+2)',
    price: 360,
    accentColor: '#38bdf8',
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M12 9L3 14v3l9-3M12 9l9 5v3l-9-3"/></svg>`,
  },
];

/**
 * Окно летающего космического магазина:
 * - Верхняя строка: 3 случайные ракеты с характеристиками и ценами
 * - Нижняя строка: расширение лимита частей корабля (макс. 1 раз на категорию)
 * - Адаптивно для ПК и телефонов (портрет и ландшафт)
 */
export class ShopModal {
  private modalEl: HTMLElement | null = null;
  private cardsGridEl: HTMLElement | null = null;
  private partsGridEl: HTMLElement | null = null;
  private scrapValEl: HTMLElement | null = null;
  private statusNoticeEl: HTMLElement | null = null;
  private exitBtn: HTMLButtonElement | null = null;
  private isOpenState = false;
  private options: ShopOpenOptions | null = null;

  constructor() {
    this.ensureDom();
  }

  private ensureDom(): void {
    let el = document.getElementById('modal-flying-shop');
    if (!el) {
      el = document.createElement('div');
      el.id = 'modal-flying-shop';
      el.className = 'holo-modal-backdrop hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Летающий магазин');

      el.innerHTML = `
        <div class="holo-modal-window shop-modal-window">
          <div class="modal-card-scanlines"></div>
          <span class="corner-bracket corner-tl"></span>
          <span class="corner-bracket corner-tr"></span>
          <span class="corner-bracket corner-bl"></span>
          <span class="corner-bracket corner-br"></span>

          <header class="modal-card-header shop-modal-header">
            <div class="modal-card-title-wrap">
              <span class="modal-badge shop-badge">SHOP</span>
              <h2>КОСМИЧЕСКИЙ МАГАЗИН</h2>
            </div>

            <div class="shop-scrap-pill" title="Доступный металлолом">
              <span class="shop-scrap-icon">⚙</span>
              <span class="shop-scrap-label">ЛОМ:</span>
              <span id="shop-scrap-balance" class="shop-scrap-val">0</span>
            </div>
          </header>

          <div class="modal-card-body shop-modal-body">
            <div class="shop-row-section">
              <div class="shop-row-label">РАКЕТЫ</div>
              <div id="shop-cards-grid" class="shop-cards-grid"></div>
            </div>
            <div class="shop-row-section">
              <div class="shop-row-label">ЛИМИТ ЧАСТЕЙ КОРАБЛЯ <span class="shop-row-hint">МАКС. 1 РАЗ</span></div>
              <div id="shop-parts-grid" class="shop-parts-grid"></div>
            </div>
            <div id="shop-status-notice" class="shop-status-notice" aria-live="polite"></div>
          </div>

          <footer class="modal-card-footer shop-modal-footer">
            <button id="btn-shop-exit" class="modal-action-btn shop-exit-btn" type="button">
              ВЫЙТИ
            </button>
          </footer>
        </div>
      `;

      document.body.appendChild(el);
    }

    this.modalEl = el;
    this.cardsGridEl = el.querySelector('#shop-cards-grid');
    this.partsGridEl = el.querySelector('#shop-parts-grid');
    this.scrapValEl = el.querySelector('#shop-scrap-balance');
    this.statusNoticeEl = el.querySelector('#shop-status-notice');

    const btn = el.querySelector<HTMLButtonElement>('#btn-shop-exit');
    if (btn && btn !== this.exitBtn) {
      this.exitBtn = btn;
      this.exitBtn.addEventListener('mouseenter', () => soundFx.playUiHover());
      this.exitBtn.addEventListener('click', () => {
        soundFx.playUiClick();
        this.close();
      });
    }
  }

  public isOpen(): boolean {
    return this.isOpenState;
  }

  public open(options: ShopOpenOptions): void {
    this.ensureDom();
    if (!this.modalEl) return;

    this.options = options;
    this.isOpenState = true;
    this.setNotice('');
    this.updateScrapDisplay();
    this.renderCards();
    this.renderPartLimitCards();
    this.modalEl.classList.remove('hidden');
  }

  public close(): void {
    if (!this.isOpenState) {
      this.modalEl?.classList.add('hidden');
      this.options = null;
      return;
    }

    this.isOpenState = false;
    this.modalEl?.classList.add('hidden');
    const cb = this.options?.onClose;
    this.options = null;
    if (cb) {
      cb();
    }
  }

  private updateScrapDisplay(): void {
    if (!this.scrapValEl || !this.options) return;
    this.scrapValEl.textContent = `${this.options.getScrap()}`;
  }

  private setNotice(text: string, isError = false): void {
    if (!this.statusNoticeEl) return;
    this.statusNoticeEl.textContent = text;
    this.statusNoticeEl.classList.toggle('is-error', isError);
    this.statusNoticeEl.classList.toggle('visible', text.length > 0);
  }

  private renderCards(): void {
    const grid = this.cardsGridEl;
    const opts = this.options;
    if (!grid || !opts) return;

    grid.innerHTML = '';
    const scrap = opts.getScrap();

    opts.offers.forEach((offer, idx) => {
      const rarityInfo = MISSILE_RARITY_CONFIG[offer.rarity];
      const isPurchased = opts.purchasedIds.has(offer.id);
      const canAfford = scrap >= offer.price;

      const card = document.createElement('div');
      card.className = `shop-missile-card rarity-${offer.rarity}${isPurchased ? ' purchased' : ''}`;
      card.style.setProperty('--shop-delay', `${idx * 65}ms`);
      card.style.setProperty('--rarity-border', rarityInfo.borderColor);
      card.style.setProperty('--rarity-glow', rarityInfo.glowColor);
      card.style.setProperty('--rarity-badge-bg', rarityInfo.badgeBg);
      card.style.setProperty('--rarity-text', rarityInfo.textColor);

      const priceLabel = isPurchased ? 'КУПЛЕНО ✓' : `⚙ ${offer.price}`;

      card.innerHTML = `
        <div class="shop-card-top">
          <div class="shop-card-model-box">
            <img class="shop-missile-img" src="${offer.spriteUrl}" alt="${offer.name}" draggable="false" />
          </div>
          <div class="shop-card-header">
            <h3 class="shop-card-title">${offer.name}</h3>
            <span class="shop-rarity-tag">${rarityInfo.label}</span>
          </div>
        </div>

        <p class="shop-card-desc">${offer.description}</p>

        <button type="button" class="shop-buy-btn${!canAfford && !isPurchased ? ' insufficient' : ''}" ${isPurchased ? 'disabled' : ''}>
          ${priceLabel}
        </button>
      `;

      const buyBtn = card.querySelector<HTMLButtonElement>('.shop-buy-btn');
      if (buyBtn && !isPurchased) {
        buyBtn.addEventListener('mouseenter', () => soundFx.playUiHover());
        buyBtn.addEventListener('click', () => {
          if (!this.options) return;
          if (this.options.getScrap() < offer.price) {
            soundFx.playUiClick();
            this.setNotice(`Недостаточно металлолома: нужно ⚙ ${offer.price}`, true);
            return;
          }
          const ok = this.options.onBuy(offer);
          if (ok) {
            soundFx.playUpgradeSelect();
            this.updateScrapDisplay();
            this.renderCards();
            this.renderPartLimitCards();
            this.setNotice(`Установлена ракета «${offer.name}» ✓`, false);
          }
        });
      }

      grid.appendChild(card);
    });
  }

  private renderPartLimitCards(): void {
    const grid = this.partsGridEl;
    const opts = this.options;
    if (!grid || !opts) return;

    grid.innerHTML = '';
    const scrap = opts.getScrap();

    PART_LIMIT_OFFERS.forEach((part, idx) => {
      const isUpgraded = campaignManager.isShipPartLimitUpgraded(part.category);
      const canAfford = scrap >= part.price;

      const card = document.createElement('div');
      card.className = `shop-part-card${isUpgraded ? ' upgraded' : ''}`;
      card.style.setProperty('--shop-delay', `${(idx + 3) * 55}ms`);
      card.style.setProperty('--part-accent', part.accentColor);

      const btnLabel = isUpgraded ? 'УЛУЧШЕНО ✓' : `⚙ ${part.price}`;

      card.innerHTML = `
        <div class="shop-part-top">
          <span class="shop-part-icon">${part.iconSvg}</span>
          <div class="shop-part-info">
            <div class="shop-part-name">${part.name}</div>
            <div class="shop-part-limit">${part.limitLabel}</div>
          </div>
        </div>
        <button type="button" class="shop-part-buy-btn${!canAfford && !isUpgraded ? ' insufficient' : ''}" ${isUpgraded ? 'disabled' : ''}>
          ${btnLabel}
        </button>
      `;

      const buyBtn = card.querySelector<HTMLButtonElement>('.shop-part-buy-btn');
      if (buyBtn && !isUpgraded) {
        buyBtn.addEventListener('mouseenter', () => soundFx.playUiHover());
        buyBtn.addEventListener('click', () => {
          if (!this.options) return;
          if (this.options.getScrap() < part.price) {
            soundFx.playUiClick();
            this.setNotice(`Недостаточно металлолома: нужно ⚙ ${part.price}`, true);
            return;
          }
          const ok = this.options.onBuyPartLimit(part.category, part.price);
          if (ok) {
            soundFx.playUpgradeSelect();
            this.updateScrapDisplay();
            this.renderCards();
            this.renderPartLimitCards();
            this.setNotice(`Лимит «${part.name}» увеличен (${part.limitLabel.split('→')[1].trim()}) ✓`, false);
          }
        });
      }

      grid.appendChild(card);
    });
  }
}

export const shopModal = new ShopModal();
