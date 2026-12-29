import { campaignManager } from '../campaign/CampaignManager';
import { MAX_MODIFICATION_LEVEL, MAX_PLAYER_MODIFICATIONS } from '../campaign/xpConfig';
import {
  getModificationBonusLabel,
  getModificationById,
  ShipModification,
} from './modificationsData';

interface SlotElements {
  root: HTMLElement;
  btn: HTMLButtonElement;
  icon: HTMLElement;
  levels: HTMLElement;
  tooltip: HTMLElement;
  tooltipName: HTMLElement;
  tooltipLevel: HTMLElement;
  tooltipBonus: HTMLElement;
  tooltipDesc: HTMLElement;
}

const EMPTY_SLOT_SVG = `
  <svg class="mods-hud-empty-svg" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M8 12 V8 H12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M24 12 V8 H20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M8 20 V24 H12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M24 20 V24 H20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="16" cy="16" r="2.2" fill="currentColor" opacity="0.45"/>
  </svg>
`;

/**
 * Управляет компактной сеткой из 3 модификаторов в правом верхнем углу HUD.
 * Показывает иконки, наклонные черты уровня под каждой иконкой и описание
 * при наведении курсора или нажатии (мышью/пальцем), в том числе поверх паузы.
 */
export class ModsHudController {
  private container: HTMLElement | null = null;
  private slots: SlotElements[] = [];
  private activeSlotIndex: number | null = null;
  private pinnedSlotIndex: number | null = null;
  private isInitialized = false;

  public init(): void {
    if (this.isInitialized) return;
    this.container = document.getElementById('mods-hud');
    const grid = document.getElementById('mods-hud-grid');
    if (!this.container || !grid) return;

    this.slots = [];
    grid.innerHTML = '';

    for (let i = 0; i < MAX_PLAYER_MODIFICATIONS; i++) {
      const slotEl = this.createSlotElement(i);
      grid.appendChild(slotEl.root);
      this.slots.push(slotEl);
    }

    document.addEventListener('pointerdown', this.handleOutsidePointerDown, true);
    window.addEventListener('modifications-updated', this.handleModificationsUpdated);
    window.addEventListener('resize', this.handleWindowResize);

    this.isInitialized = true;
    this.refresh();
  }

  private createSlotElement(index: number): SlotElements {
    const root = document.createElement('div');
    root.className = 'mods-hud-slot is-empty';
    root.dataset.slot = String(index);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mods-hud-card';
    btn.setAttribute('aria-label', `Слот модификатора ${index + 1}`);
    btn.setAttribute('aria-expanded', 'false');

    const icon = document.createElement('div');
    icon.className = 'mods-hud-icon';
    icon.innerHTML = EMPTY_SLOT_SVG;
    btn.appendChild(icon);

    const levels = document.createElement('div');
    levels.className = 'mods-hud-levels';
    levels.setAttribute('aria-hidden', 'true');

    const tooltip = document.createElement('div');
    tooltip.className = 'mods-hud-tooltip hidden';
    tooltip.setAttribute('role', 'tooltip');

    const tooltipHeader = document.createElement('div');
    tooltipHeader.className = 'mods-hud-tooltip-header';

    const tooltipName = document.createElement('span');
    tooltipName.className = 'mods-hud-tooltip-name';

    const tooltipLevel = document.createElement('span');
    tooltipLevel.className = 'mods-hud-tooltip-level';

    tooltipHeader.appendChild(tooltipName);
    tooltipHeader.appendChild(tooltipLevel);

    const tooltipBonus = document.createElement('div');
    tooltipBonus.className = 'mods-hud-tooltip-bonus';

    const tooltipDesc = document.createElement('p');
    tooltipDesc.className = 'mods-hud-tooltip-desc';

    tooltip.appendChild(tooltipHeader);
    tooltip.appendChild(tooltipBonus);
    tooltip.appendChild(tooltipDesc);

    const body = document.createElement('div');
    body.className = 'mods-hud-body';
    body.appendChild(btn);
    body.appendChild(levels);

    root.appendChild(body);
    root.appendChild(tooltip);

    root.addEventListener('pointerenter', (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (root.classList.contains('is-empty')) return;
      this.openTooltip(index, false);
    });

    root.addEventListener('pointerleave', (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (this.pinnedSlotIndex === index) return;
      if (this.activeSlotIndex === index) {
        this.closeTooltip();
      }
    });

    btn.addEventListener('click', (e: MouseEvent) => {
      e.stopPropagation();
      if (root.classList.contains('is-empty')) return;

      if (this.pinnedSlotIndex === index && this.activeSlotIndex === index) {
        this.pinnedSlotIndex = null;
        this.closeTooltip();
      } else {
        this.openTooltip(index, true);
      }
    });

    return {
      root,
      btn,
      icon,
      levels,
      tooltip,
      tooltipName,
      tooltipLevel,
      tooltipBonus,
      tooltipDesc,
    };
  }

  private handleOutsidePointerDown = (e: PointerEvent): void => {
    if (this.activeSlotIndex === null && this.pinnedSlotIndex === null) return;
    if (!this.container) return;
    const target = e.target as Node | null;
    if (target && this.container.contains(target)) return;
    this.pinnedSlotIndex = null;
    this.closeTooltip();
  };

  private handleModificationsUpdated = (): void => {
    this.refresh();
  };

  private handleWindowResize = (): void => {
    if (this.activeSlotIndex !== null) {
      this.positionTooltip(this.activeSlotIndex);
    }
  };

  public setVisible(visible: boolean): void {
    if (!this.container) {
      this.init();
    }
    if (!this.container) return;

    if (visible) {
      this.refresh();
      this.container.classList.remove('hidden');
    } else {
      this.pinnedSlotIndex = null;
      this.closeTooltip();
      this.container.classList.add('hidden');
    }
  }

  public refresh(): void {
    if (!this.isInitialized) return;
    const appliedIds = campaignManager.getAppliedUpgradeIds();

    for (let i = 0; i < MAX_PLAYER_MODIFICATIONS; i++) {
      const slot = this.slots[i];
      if (!slot) continue;

      const modId = appliedIds[i];
      const mod: ShipModification | undefined = modId ? getModificationById(modId) : undefined;

      if (!mod) {
        slot.root.classList.add('is-empty');
        slot.root.style.removeProperty('--mod-accent');
        slot.icon.innerHTML = EMPTY_SLOT_SVG;
        slot.levels.innerHTML = '';
        slot.btn.setAttribute('aria-label', `Пустой слот модификатора ${i + 1}`);
        slot.btn.setAttribute('aria-expanded', 'false');
        slot.tooltip.classList.add('hidden');
        if (this.activeSlotIndex === i) this.activeSlotIndex = null;
        if (this.pinnedSlotIndex === i) this.pinnedSlotIndex = null;
        continue;
      }

      const level = Math.max(1, Math.min(MAX_MODIFICATION_LEVEL, campaignManager.getModificationLevel(mod.id) || 1));
      slot.root.classList.remove('is-empty');
      slot.root.style.setProperty('--mod-accent', mod.accentColor);
      slot.icon.innerHTML = mod.iconSvg;
      slot.btn.setAttribute('aria-label', `${mod.name} (Уровень ${level})`);

      slot.levels.innerHTML = '';
      for (let lvl = 0; lvl < level; lvl++) {
        const slash = document.createElement('span');
        slash.className = 'mods-hud-slash';
        slot.levels.appendChild(slash);
      }

      slot.tooltipName.textContent = mod.name;
      slot.tooltipLevel.textContent = `УР. ${level}/${MAX_MODIFICATION_LEVEL}`;
      slot.tooltipBonus.textContent = getModificationBonusLabel(mod.id, level);
      slot.tooltipDesc.textContent = mod.shortDesc;
    }

    if (this.activeSlotIndex !== null) {
      this.positionTooltip(this.activeSlotIndex);
    }
  }

  private openTooltip(index: number, pin: boolean): void {
    if (pin) {
      this.pinnedSlotIndex = index;
    }

    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      const isTarget = i === index;
      slot.root.classList.toggle('is-active', isTarget);
      slot.btn.setAttribute('aria-expanded', isTarget ? 'true' : 'false');
      slot.tooltip.classList.toggle('hidden', !isTarget);
    }

    this.activeSlotIndex = index;
    this.positionTooltip(index);
  }

  public closeTooltip(): void {
    this.activeSlotIndex = null;
    for (const slot of this.slots) {
      slot.root.classList.remove('is-active');
      slot.btn.setAttribute('aria-expanded', 'false');
      slot.tooltip.classList.add('hidden');
    }
  }

  private positionTooltip(index: number): void {
    const slot = this.slots[index];
    if (!slot || slot.tooltip.classList.contains('hidden')) return;

    slot.tooltip.style.setProperty('--tooltip-shift-y', '0px');
    const tooltipRect = slot.tooltip.getBoundingClientRect();
    const slotRect = slot.root.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const edgePad = 10;

    let shiftY = 0;
    if (tooltipRect.bottom > viewportHeight - edgePad) {
      shiftY = viewportHeight - edgePad - tooltipRect.bottom;
    } else if (tooltipRect.top < edgePad) {
      shiftY = edgePad - tooltipRect.top;
    }

    slot.tooltip.style.setProperty('--tooltip-shift-y', `${Math.round(shiftY)}px`);

    const slotCenterY = slotRect.top + slotRect.height / 2;
    const shiftedTop = tooltipRect.top + shiftY;
    const arrowTop = Math.max(14, Math.min(tooltipRect.height - 14, slotCenterY - shiftedTop));
    slot.tooltip.style.setProperty('--arrow-top', `${Math.round(arrowTop)}px`);
  }
}

export const modsHudController = new ModsHudController();
