import Phaser from 'phaser';
import { PLAYER_MAX_HP, MAP_WIDTH, MAP_HEIGHT } from './constants';
import { EnemyShip, Meteor, SpaceStation, ScrapPickup, FlyingShop } from './types';
import { CampaignMission } from './campaign/types';
import { isMobilePhone, getGameDpr } from './deviceUtils';

const RADAR_SIZE = 170;
const RADAR_SCAN_RADIUS = 1500;

// Разрешение для рендеринга текста в текстуры WebGL (ограничено 2x для снижения нагрузки на GPU)
const HUD_TEXT_RESOLUTION = Math.max(1, Math.min(2, Math.ceil(window.devicePixelRatio || 1)));

/**
 * Менеджер пользовательского интерфейса (HUD):
 * верхняя голографическая панель, индикатор босса миссии и тактический радар сектора.
 * Отрисовывается в выделенной статичной сцене HudScene (zoom = 1, scroll = 0, без shake),
 * что гарантирует абсолютную неподвижность и четкость шрифтов и цифр.
 */
export class HudManager {
  private scene: Phaser.Scene | null = null;
  private currentMission: CampaignMission | null = null;
  public playerMaxHp: number = PLAYER_MAX_HP;

  private lastWidth: number;
  private lastHeight: number;
  private isVisible = true;
  private pendingLayoutRaf: number | null = null;

  // Элементы верхней панели
  private hudContainer: Phaser.GameObjects.Container | null = null;
  private hudGraphics!: Phaser.GameObjects.Graphics;
  private hpLabel!: Phaser.GameObjects.Text;
  private hpBg!: Phaser.GameObjects.Rectangle;
  private hpGhostBar!: Phaser.GameObjects.Rectangle;
  private hpBarFill!: Phaser.GameObjects.Rectangle;
  private hpOverlayGraphics!: Phaser.GameObjects.Graphics;
  private hpText!: Phaser.GameObjects.Text;
  private timerLabel!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private killsLabel!: Phaser.GameObjects.Text;
  private killsText!: Phaser.GameObjects.Text;
  private scrapLabel!: Phaser.GameObjects.Text;
  private scrapText!: Phaser.GameObjects.Text;
  private phaseLabel!: Phaser.GameObjects.Text;
  private phaseText!: Phaser.GameObjects.Text;

  // Полоса опыта (XP) и уровень игрока под верхней панелью
  private xpBarBg!: Phaser.GameObjects.Rectangle;
  private xpBarFill!: Phaser.GameObjects.Rectangle;
  private xpBarHighlight!: Phaser.GameObjects.Rectangle;
  private xpBarBorder!: Phaser.GameObjects.Rectangle;
  private playerLevelText!: Phaser.GameObjects.Text;
  private lastXpFillWidth = -1;
  private displayXpRatio = 0;
  private lastPlayerLevel = -1;

  // Полоса здоровья босса и стрелка направления к нему
  private bossBarGraphics!: Phaser.GameObjects.Graphics;
  private bossBarText!: Phaser.GameObjects.Text;
  private bossGhostRatio = 1;
  private bossOffscreenGraphics!: Phaser.GameObjects.Graphics;

  // Тактический радар (Мини-карта)
  private radarContainer!: Phaser.GameObjects.Container;
  private radarBg!: Phaser.GameObjects.Rectangle;
  private radarGraphics!: Phaser.GameObjects.Graphics;

  // Динамические адаптивные размеры для мобильных экранов
  private currentHpBarWidth = 140;
  private currentHpBarHeight = 12;
  private currentRadarSize = RADAR_SIZE;

  // Кэш значений текста/стилей и анимации полос
  private textCache = new Map<Phaser.GameObjects.Text, string>();
  private lastHpFillColor = -1;
  private lastHpFillWidth = -1;
  private lastHpGhostWidth = -1;
  private hpGhostRatio = 1;
  private lastKillsCount = -1;
  private lastScrapCount = -1;
  private lastKillsColor = '';
  private radarUpdateTimer = 0;
  private lastLowHpState = false;
  private lastLowHpStrokeApplied = false;
  private hasBossBarDrawn = false;
  private hasBossOffscreenDrawn = false;
  private isPhoneCached = isMobilePhone();
  private lastUpdateAt = 0;

  constructor(width: number, height: number) {
    this.lastWidth = width;
    this.lastHeight = height;
  }

  private getLogicalWidth(): number {
    if (!this.scene) return this.lastWidth;
    const dpr = getGameDpr();
    return (this.scene.scale.width || this.lastWidth * dpr) / dpr;
  }

  private getLogicalHeight(): number {
    if (!this.scene) return this.lastHeight;
    const dpr = getGameDpr();
    return (this.scene.scale.height || this.lastHeight * dpr) / dpr;
  }

  /**
   * Подключение менеджера к выделенной сцене HudScene и создание всех элементов HUD.
   */
  public attachScene(scene: Phaser.Scene): void {
    if (this.hudContainer) {
      this.hudContainer.destroy(true);
      this.hudContainer = null;
      this.textCache.clear();
    }

    this.scene = scene;
    const width = this.getLogicalWidth();
    const height = this.getLogicalHeight();
    this.lastWidth = width;
    this.lastHeight = height;

    this.createHud(width, height);
    this.setVisible(this.isVisible);
    if (this.currentMission) {
      this.applyMissionUi(this.currentMission);
    }
  }

  private setTextCached(target: Phaser.GameObjects.Text | undefined, value: string): void {
    if (!target) return;
    if (this.textCache.get(target) === value) return;
    this.textCache.set(target, value);
    target.setText(value);
  }

  private createHud(width: number, height: number): void {
    if (!this.scene) return;

    this.hudContainer = this.scene.add.container(0, 0);
    this.hudContainer.setDepth(30);

    // 1. Графика зеленой голографической панели
    this.hudGraphics = this.scene.add.graphics();

    this.hpLabel = this.scene.add.text(0, 0, 'HP', {
      fontFamily: "'Rajdhani', -apple-system, sans-serif",
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#6ee7b7',
      resolution: HUD_TEXT_RESOLUTION,
    });

    this.hpBg = this.scene.add.rectangle(0, 0, 140, 12, 0x021c14);
    this.hpBg.setStrokeStyle(1, 0x10b981, 0.85);
    this.hpBg.setOrigin(0, 0.5);

    this.hpGhostBar = this.scene.add.rectangle(0, 0, 140, 12, 0xfef08a, 0.85);
    this.hpGhostBar.setOrigin(0, 0.5);

    this.hpBarFill = this.scene.add.rectangle(0, 0, 140, 12, 0x10b981);
    this.hpBarFill.setOrigin(0, 0.5);

    this.hpOverlayGraphics = this.scene.add.graphics();

    // Моноширинный шрифт (JetBrains Mono) для цифр предотвращает скачки ширины при изменении значений
    this.hpText = this.scene.add
      .text(0, 0, '100%', {
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ecfdf5',
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.timerLabel = this.scene.add
      .text(0, 0, 'ВРЕМЯ БОЯ', {
        fontFamily: "'Rajdhani', -apple-system, sans-serif",
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#6ee7b7',
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0.5);

    this.timerText = this.scene.add
      .text(0, 0, '00:00', {
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ecfdf5',
        stroke: '#022c22',
        strokeThickness: 2,
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0.5);

    // Блок целей — в единой зеленой голографической палитре
    this.killsLabel = this.scene.add
      .text(0, 0, 'ЦЕЛИ', {
        fontFamily: "'Rajdhani', -apple-system, sans-serif",
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#6ee7b7',
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0.5);

    this.killsText = this.scene.add
      .text(0, 0, '0 / 20', {
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ecfdf5',
        stroke: '#022c22',
        strokeThickness: 2,
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0.5);

    this.scrapLabel = this.scene.add
      .text(0, 0, 'МЕТАЛЛОЛОМ // SCRAP', {
        fontFamily: "'Rajdhani', -apple-system, sans-serif",
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#fde68a',
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0.5);

    this.scrapText = this.scene.add
      .text(0, 0, '0', {
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#451a03',
        strokeThickness: 2,
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0.5);

    // Надпись "Сектор х" скрыта по запросу пользователя, оставлено только название этапа
    this.phaseLabel = this.scene.add
      .text(0, 0, '', {
        fontFamily: "'Rajdhani', -apple-system, sans-serif",
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#6ee7b7',
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0.5)
      .setVisible(false);

    this.phaseText = this.scene.add
      .text(0, 0, 'ЭТАП 1-1', {
        fontFamily: "'Orbitron', 'JetBrains Mono', monospace",
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#6ee7b7',
        stroke: '#022c22',
        strokeThickness: 2,
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0.5);

    // 1.1. Полоска опыта (XP) под верхней зеленой панелью
    this.xpBarBg = this.scene.add.rectangle(0, 0, width, 20, 0x03050a, 0.94).setOrigin(0, 0);
    this.xpBarFill = this.scene.add.rectangle(0, 0, 0, 20, 0x2563eb, 0.95).setOrigin(0, 0);
    this.xpBarHighlight = this.scene.add.rectangle(0, 0, 0, 3, 0x60a5fa, 0.75).setOrigin(0, 0);
    this.xpBarBorder = this.scene.add.rectangle(0, 0, width, 1.5, 0x1e40af, 0.85).setOrigin(0, 0);

    this.playerLevelText = this.scene.add
      .text(0, 0, 'УР. 0', {
        fontFamily: "'Orbitron', 'JetBrains Mono', monospace",
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#e0f2fe',
        stroke: '#020617',
        strokeThickness: 3,
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(1, 0.5);

    // 1.2. Полоска здоровья босса миссии и указатель босса за экраном
    this.bossBarGraphics = this.scene.add.graphics();
    this.bossOffscreenGraphics = this.scene.add.graphics();

    this.bossBarText = this.scene.add
      .text(0, 0, '', {
        fontFamily: "'JetBrains Mono', 'Orbitron', monospace",
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fef2f2',
        stroke: '#7f1d1d',
        strokeThickness: 2,
        resolution: HUD_TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 0.5)
      .setVisible(false);

    // 2. Тактический радар сектора (Мини-карта)
    this.radarContainer = this.scene.add.container(0, 0);

    this.radarBg = this.scene.add.rectangle(0, 0, RADAR_SIZE, RADAR_SIZE, 0x020c08, 0.85);
    this.radarBg.setStrokeStyle(1.5, 0x10b981);

    this.radarGraphics = this.scene.add.graphics();
    this.radarContainer.add([this.radarBg, this.radarGraphics]);

    this.hudContainer.add([
      this.hudGraphics,
      this.hpBg,
      this.hpGhostBar,
      this.hpBarFill,
      this.hpOverlayGraphics,
      this.hpLabel,
      this.hpText,
      this.timerLabel,
      this.timerText,
      this.killsLabel,
      this.killsText,
      this.scrapLabel,
      this.scrapText,
      this.phaseLabel,
      this.phaseText,
      this.xpBarBg,
      this.xpBarFill,
      this.xpBarHighlight,
      this.xpBarBorder,
      this.playerLevelText,
      this.bossBarGraphics,
      this.bossBarText,
      this.bossOffscreenGraphics,
      this.radarContainer,
    ]);

    this.layoutHud(width);
    this.positionRadar(width, height);
  }

  /**
   * Метод сохранен для обратной совместимости вызовов из GameScene.
   * В отдельной сцене HudScene камера всегда имеет масштаб 1.0 и нулевой скролл.
   */
  public syncZoomTransform(): void {
    // Статичная сцена HudScene не нуждается в компенсации зума или скролла.
  }

  private getTopBarHeight(): number {
    return this.isPhoneCached ? 44 : 54;
  }

  private getXpBarHeight(): number {
    return this.isPhoneCached ? 16 : 20;
  }

  /**
   * Измеряет правую границу DOM-кнопки паузы (#btn-top-esc), учитывая safe-area-inset-left
   * (вырез/Dynamic Island на iPhone и вырезы на Android), чтобы полоса HP никогда не заходила под кнопку.
   */
  private getPauseButtonRightEdge(isPhone: boolean, isSmall: boolean): number {
    const fallback = isPhone ? 46 : (isSmall ? 76 : 86);
    if (typeof document === 'undefined') return fallback;

    const btn = document.getElementById('btn-top-esc');
    if (!btn) return fallback;

    const rect = btn.getBoundingClientRect();
    if (rect.width > 0 && rect.right > 0) {
      return Math.ceil(rect.right);
    }
    return fallback;
  }

  private getSafeAreaLeft(): number {
    if (typeof document === 'undefined' || !window.getComputedStyle) return 0;
    const raw = window.getComputedStyle(document.documentElement).getPropertyValue('--safe-area-left');
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.ceil(parsed) : 0;
  }

  private getSafeAreaRight(): number {
    if (typeof document === 'undefined' || !window.getComputedStyle) return 0;
    const raw = window.getComputedStyle(document.documentElement).getPropertyValue('--safe-area-right');
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.ceil(parsed) : 0;
  }

  /**
   * Отрисовка отдельного голографического модуля верхней панели со скошенными углами и уголками
   */
  private drawHoloPod(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    borderColor = 0x10b981,
    highlightColor = 0x6ee7b7,
    fillColor = 0x032218,
    chamfer = 6,
  ): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iw = Math.round(w);
    const ih = Math.round(h);
    const c = Math.round(Math.min(chamfer, iw * 0.2, ih * 0.35));
    const pts = [
      new Phaser.Math.Vector2(ix + c, iy),
      new Phaser.Math.Vector2(ix + iw, iy),
      new Phaser.Math.Vector2(ix + iw, iy + ih - c),
      new Phaser.Math.Vector2(ix + iw - c, iy + ih),
      new Phaser.Math.Vector2(ix, iy + ih),
      new Phaser.Math.Vector2(ix, iy + c),
    ];

    // Мягкое внешнее голографическое свечение
    g.lineStyle(3.5, borderColor, 0.14);
    g.strokePoints(pts, true);

    // Основная полупрозрачная изумрудная подложка
    g.fillStyle(fillColor, 0.92);
    g.fillPoints(pts, true);

    // Внутренний верхний блик голограммы
    g.fillStyle(borderColor, 0.08);
    g.fillRect(ix + c, iy + 1, Math.max(0, iw - c - 2), Math.max(2, Math.round(ih * 0.32)));

    // Контур модуля
    g.lineStyle(1.3, borderColor, 0.85);
    g.strokePoints(pts, true);

    // Акцентная верхняя грань
    g.lineStyle(2, highlightColor, 0.92);
    g.lineBetween(ix + c + 4, iy + 1, ix + iw - 4, iy + 1);

    // Тактические уголки (corner brackets)
    const br = 5;
    g.lineStyle(1.5, highlightColor, 0.95);
    // Правый верхний угол
    g.lineBetween(ix + iw - br, iy + 1, ix + iw - 1, iy + 1);
    g.lineBetween(ix + iw - 1, iy + 1, ix + iw - 1, iy + br);
    // Левый нижний угол
    g.lineBetween(ix + 1, iy + ih - br, ix + 1, iy + ih - 1);
    g.lineBetween(ix + 1, iy + ih - 1, ix + br, iy + ih - 1);
  }

  public layoutHud(width: number): void {
    this.lastWidth = width;
    if (!this.hudContainer) return;

    const isPhone = isMobilePhone();
    const topBarHeight = this.getTopBarHeight();
    const isSmall = width < 850;
    const isVerySmall = width < 680;

    this.hudGraphics.clear();

    // 1. Общая подложка верхней голографической панели + сканлайны
    const barSpanWidth = Math.ceil(width);
    this.hudGraphics.fillStyle(0x02120c, 0.92);
    this.hudGraphics.fillRect(0, 0, barSpanWidth, topBarHeight);

    // Верхняя мягкая изумрудная полоса свечения
    this.hudGraphics.fillStyle(0x064e3b, 0.22);
    this.hudGraphics.fillRect(0, 0, barSpanWidth, Math.floor(topBarHeight * 0.45));

    // Тонкие горизонтальные голографические scanlines
    this.hudGraphics.lineStyle(1, 0x10b981, 0.055);
    for (let sy = 4; sy < topBarHeight - 2; sy += 4) {
      this.hudGraphics.lineBetween(0, sy, barSpanWidth, sy);
    }

    // Верхняя тонкая линия и нижний неоновый кант с мягким свечением
    this.hudGraphics.lineStyle(1, 0x34d399, 0.32);
    this.hudGraphics.lineBetween(0, 1, barSpanWidth, 1);

    this.hudGraphics.lineStyle(4, 0x10b981, 0.16);
    this.hudGraphics.lineBetween(0, topBarHeight, barSpanWidth, topBarHeight);
    this.hudGraphics.lineStyle(1.6, 0x34d399, 0.92);
    this.hudGraphics.lineBetween(0, topBarHeight, barSpanWidth, topBarHeight);

    const padX = isPhone ? 8 : (isSmall ? 10 : 16);
    const rightSafe = this.getSafeAreaRight();
    const rightPad = Math.max(padX, rightSafe > 0 ? rightSafe + 4 : padX);
    const podY = isPhone ? 5 : 6;
    const podH = topBarHeight - podY * 2;

    // 2. Модуль прочности корабля (HP), строго правее кнопки паузы (с учетом safe-area-inset-left)
    const escRightEdge = this.getPauseButtonRightEdge(isPhone, isSmall);
    const hpPodX = Math.max(padX, escRightEdge + (isPhone ? 6 : 8));
    const hpStartX = hpPodX + 7;
    this.currentHpBarWidth = isPhone ? 58 : (isVerySmall ? 60 : (isSmall ? 78 : 138));
    this.currentHpBarHeight = isPhone ? 10 : 12;
    const hpPercentGap = isPhone ? 40 : (isSmall ? 36 : 48);
    const hpPodW = (hpStartX - hpPodX) + this.currentHpBarWidth + hpPercentGap;

    this.drawHoloPod(this.hudGraphics, hpPodX, podY, hpPodW, podH, 0x10b981, 0x6ee7b7, 0x032218, isPhone ? 4 : 6);
    this.hpBg.setSize(this.currentHpBarWidth, this.currentHpBarHeight);

    this.hpLabel.setPosition(hpStartX, podY + (isPhone ? 4 : 6));
    this.hpLabel.setFontSize(isPhone ? '9px' : (isSmall ? '9px' : '10px'));
    this.setTextCached(this.hpLabel, isPhone || isSmall ? 'HP' : 'ПРОЧНОСТЬ // HP');

    const barY = Math.round(podY + podH - (isPhone ? 10 : 12));
    this.hpBg.setPosition(hpStartX, barY);
    this.hpGhostBar.setPosition(hpStartX, barY);
    this.hpBarFill.setPosition(hpStartX, barY);
    this.hpText.setPosition(hpStartX + this.currentHpBarWidth + 5, barY);
    this.hpText.setFontSize(isPhone ? '11px' : (isSmall ? '10px' : '12px'));

    // Сегментные засечки и стеклянный блик поверх полосы HP
    this.hpOverlayGraphics.clear();
    this.hpOverlayGraphics.fillStyle(0xffffff, 0.14);
    this.hpOverlayGraphics.fillRect(
      hpStartX + 1,
      Math.round(barY - this.currentHpBarHeight / 2 + 1),
      Math.max(0, this.currentHpBarWidth - 2),
      2,
    );
    this.hpOverlayGraphics.lineStyle(1, 0x02120c, 0.65);
    const segments = isPhone ? 5 : 8;
    for (let i = 1; i < segments; i++) {
      const sx = Math.round(hpStartX + (this.currentHpBarWidth * i) / segments);
      this.hpOverlayGraphics.lineBetween(
        sx,
        Math.round(barY - this.currentHpBarHeight / 2),
        sx,
        Math.round(barY + this.currentHpBarHeight / 2),
      );
    }

    const hpRightEdge = hpPodX + hpPodW;

    // 3. Правый модуль: Текущий этап / Босс (с учетом safe-area-inset-right)
    const phaseBoxW = isPhone ? 84 : (isVerySmall ? 84 : (isSmall ? 98 : 134));
    const phaseBoxX = Math.round(width - rightPad - phaseBoxW);
    const phaseX = Math.round(phaseBoxX + phaseBoxW / 2);

    this.setTextCached(this.phaseLabel, '');
    this.phaseLabel.setVisible(false);
    this.phaseText.setPosition(phaseX, Math.round(podY + podH / 2));
    this.phaseText.setFontSize(isPhone ? '13px' : (isSmall ? '13px' : '15px'));
    this.phaseText.setColor('#6ee7b7');

    this.drawHoloPod(this.hudGraphics, phaseBoxX, podY, phaseBoxW, podH, 0x34d399, 0xa7f3d0, 0x042b1e, isPhone ? 4 : 6);

    // 4. Центральные модули: Цели, Время боя, Металлолом
    const centerGap = isPhone ? 5 : 10;
    const availableCenterLeft = hpRightEdge + centerGap;
    const availableCenterRight = phaseBoxX - centerGap;
    const availableSpan = Math.max(120, availableCenterRight - availableCenterLeft);

    const useCenteredDesktop = !isSmall && !isPhone && width >= 1080 && availableCenterLeft < width / 2 - 225;
    const killsBoxW = useCenteredDesktop ? 126 : Math.floor(Math.min(110, availableSpan * 0.31));
    const timerBoxW = useCenteredDesktop ? 142 : Math.floor(Math.min(126, availableSpan * 0.34));
    const scrapBoxW = useCenteredDesktop ? 132 : Math.floor(Math.min(116, availableSpan * 0.31));

    const centerX = Math.round(useCenteredDesktop ? width / 2 : availableCenterLeft + availableSpan * 0.5);
    const killsX = Math.round(useCenteredDesktop ? centerX - 152 : availableCenterLeft + availableSpan * 0.165);
    const scrapX = Math.round(useCenteredDesktop ? centerX + 152 : availableCenterLeft + availableSpan * 0.835);

    // Плашка целей
    this.drawHoloPod(
      this.hudGraphics,
      Math.round(killsX - killsBoxW / 2),
      podY,
      killsBoxW,
      podH,
      0x10b981,
      0x6ee7b7,
      0x032218,
      isPhone ? 4 : 6,
    );

    // Центральная плашка таймера (главный тактический блок)
    this.drawHoloPod(
      this.hudGraphics,
      Math.round(centerX - timerBoxW / 2),
      podY - (isPhone ? 0 : 1),
      timerBoxW,
      podH + (isPhone ? 0 : 2),
      0x34d399,
      0xa7f3d0,
      0x042b1e,
      isPhone ? 5 : 7,
    );

    // Плашка металлолома (изумрудная база с золотым верхним акцентом)
    this.drawHoloPod(
      this.hudGraphics,
      Math.round(scrapX - scrapBoxW / 2),
      podY,
      scrapBoxW,
      podH,
      0x10b981,
      0xfbbf24,
      0x032218,
      isPhone ? 4 : 6,
    );

    const labelY = Math.round(podY + (isPhone ? 9 : 11));
    const valueY = Math.round(podY + podH - (isPhone ? 10 : 12));

    // Таймер
    this.timerLabel.setPosition(centerX, labelY);
    this.timerLabel.setFontSize(isPhone ? '8.5px' : (isSmall ? '9px' : '10px'));
    this.timerLabel.setColor('#6ee7b7');
    this.timerText.setPosition(centerX, valueY);
    this.timerText.setFontSize(isPhone ? '14px' : (isSmall ? '13px' : '16px'));

    // Цели
    this.killsLabel.setPosition(killsX, labelY);
    this.killsLabel.setFontSize(isPhone ? '8.5px' : (isSmall ? '9px' : '10.5px'));
    this.killsLabel.setColor('#6ee7b7');
    this.killsText.setPosition(killsX, valueY);
    this.killsText.setFontSize(isPhone ? '13px' : (isSmall ? '12px' : '15px'));
    this.killsText.setColor('#ecfdf5');
    this.lastKillsColor = '#ecfdf5';

    // Металлолом
    this.scrapLabel.setPosition(scrapX, labelY);
    this.scrapLabel.setFontSize(isPhone ? '8.5px' : (isSmall ? '9px' : '10px'));
    this.setTextCached(this.scrapLabel, isPhone || isSmall ? '⚙ МЕТАЛЛ' : 'МЕТАЛЛОЛОМ');
    this.scrapText.setPosition(scrapX, valueY);
    this.scrapText.setFontSize(isPhone ? '13px' : (isSmall ? '12px' : '15px'));

    // Декоративные соединительные линии между модулями на широком экране
    if (useCenteredDesktop) {
      this.hudGraphics.lineStyle(1, 0x10b981, 0.35);
      const midY = Math.round(podY + podH / 2);
      this.hudGraphics.lineBetween(hpRightEdge + 3, midY, Math.round(killsX - killsBoxW / 2 - 3), midY);
      this.hudGraphics.lineBetween(Math.round(killsX + killsBoxW / 2 + 3), midY, Math.round(centerX - timerBoxW / 2 - 3), midY);
      this.hudGraphics.lineBetween(Math.round(centerX + timerBoxW / 2 + 3), midY, Math.round(scrapX - scrapBoxW / 2 - 3), midY);
      this.hudGraphics.lineBetween(Math.round(scrapX + scrapBoxW / 2 + 3), midY, phaseBoxX - 3, midY);
    }

    // 5. Черная полоса опыта под зеленой панелью + уровень игрока в правом углу
    const xpBarY = topBarHeight;
    const xpBarH = this.getXpBarHeight();
    this.xpBarBg.setPosition(0, xpBarY);
    this.xpBarBg.setSize(barSpanWidth, xpBarH);

    this.xpBarFill.setPosition(0, xpBarY);
    this.xpBarFill.setSize(Math.max(0, Math.min(barSpanWidth, this.lastXpFillWidth)), xpBarH - 1);

    this.xpBarHighlight.setPosition(0, xpBarY + 1);
    this.xpBarHighlight.setSize(Math.max(0, Math.min(barSpanWidth, this.lastXpFillWidth)), 2);

    this.xpBarBorder.setPosition(0, xpBarY + xpBarH - 1);
    this.xpBarBorder.setSize(barSpanWidth, 1.5);

    const lvlRightX = Math.round(width - rightPad - 4);
    const lvlCenterY = Math.round(xpBarY + xpBarH / 2);
    this.playerLevelText.setPosition(lvlRightX, lvlCenterY);
    this.playerLevelText.setFontSize(isPhone ? '12px' : '14px');
  }

  private positionRadar(width: number, height: number): void {
    this.lastWidth = width;
    this.lastHeight = height;
    if (!this.radarContainer) return;

    const isPhone = isMobilePhone();
    const isCompact = width < 850 || height < 520;
    this.currentRadarSize = isPhone ? 115 : (isCompact ? 115 : (width < 1100 ? 140 : RADAR_SIZE));
    const size = this.currentRadarSize;

    if (this.radarBg) {
      this.radarBg.setSize(size, size);
    }

    const leftSafe = this.getSafeAreaLeft();
    const lxMargin = Math.max(isPhone ? 12 : (isCompact ? 10 : 20), leftSafe > 0 ? leftSafe + 6 : 0);
    const rx = Math.round(size / 2 + lxMargin);
    const topBarHeight = this.getTopBarHeight();
    const xpBarHeight = this.getXpBarHeight();
    const topMargin = isPhone ? 10 : (isCompact ? 10 : 14);
    const preferredRy = topBarHeight + xpBarHeight + topMargin + size / 2;
    const ry = Math.round(Math.min(preferredRy, Math.max(90, height - size / 2 - 12)));
    this.radarContainer.setPosition(rx, ry);
  }

  public handleResize(width: number, height: number): void {
    this.isPhoneCached = isMobilePhone();
    this.lastWidth = width;
    this.lastHeight = height;
    this.layoutHud(width);
    this.positionRadar(width, height);
  }

  public setVisible(visible: boolean): void {
    this.isVisible = visible;
    if (this.hudContainer) {
      this.hudContainer.setVisible(visible);
    }
    if (this.bossBarText && !visible) {
      this.bossBarText.setVisible(false);
    }
    if (visible && this.hudContainer) {
      // Пересчет отступа после отображения DOM-кнопки паузы (#btn-top-esc)
      if (this.pendingLayoutRaf !== null) {
        window.cancelAnimationFrame(this.pendingLayoutRaf);
      }
      this.pendingLayoutRaf = window.requestAnimationFrame(() => {
        this.pendingLayoutRaf = null;
        if (this.hudContainer && this.scene) {
          this.layoutHud(this.getLogicalWidth());
          this.positionRadar(this.getLogicalWidth(), this.getLogicalHeight());
        }
      });
    }
  }

  private applyMissionUi(mission: CampaignMission): void {
    if (!this.hudContainer) return;

    this.setTextCached(this.phaseLabel, '');
    this.phaseLabel.setVisible(false);
    this.setTextCached(this.phaseText, mission.isBoss ? `БОСС ${mission.id}` : `ЭТАП ${mission.id}`);
    if (mission.isBoss) {
      this.setTextCached(this.timerLabel, 'ВРЕМЯ БОЯ');
      this.setTextCached(this.timerText, '00:00');
      const totalKills =
        mission.targetKills ??
        Math.round((15 + ((mission.sector - 1) * 5 + (mission.mission - 1)) * 5) * 1.5);
      const regularTotal = Math.max(0, totalKills - 1);
      this.setTextCached(this.killsLabel, 'ДО БОССА');
      this.setTextCached(this.killsText, `0 / ${regularTotal}`);
      if (this.lastKillsColor !== '#f0f9ff') {
        this.killsText.setColor('#f0f9ff');
        this.lastKillsColor = '#f0f9ff';
      }
    } else {
      this.setTextCached(this.timerLabel, 'ВРЕМЯ БОЯ');
      this.setTextCached(this.timerText, '00:00');
      const targetKills =
        mission.targetKills ??
        Math.round((15 + ((mission.sector - 1) * 5 + (mission.mission - 1)) * 5) * 1.5);
      this.setTextCached(this.killsLabel, 'ЦЕЛИ');
      this.setTextCached(this.killsText, `0 / ${targetKills}`);
      if (this.lastKillsColor !== '#ecfdf5') {
        this.killsText.setColor('#ecfdf5');
        this.lastKillsColor = '#ecfdf5';
      }
    }
    if (this.bossBarGraphics) this.bossBarGraphics.clear();
    if (this.bossBarText) this.bossBarText.setVisible(false);
  }

  public setMission(mission: CampaignMission): void {
    this.currentMission = mission;
    this.applyMissionUi(mission);
  }

  public update(
    playerHp: number,
    survivalTime: number,
    killsCount: number,
    _score: number,
    playerX: number,
    playerY: number,
    playerAngle: number,
    cam: Phaser.Cameras.Scene2D.Camera,
    enemies: EnemyShip[],
    _ignoredHolograms?: unknown,
    _currentPhase = 1,
    meteors: Meteor[] = [],
    stations: SpaceStation[] = [],
    targetedStation: SpaceStation | null = null,
    activeBoss: EnemyShip | null = null,
    scrapCount = 0,
    scrapItems: ScrapPickup[] = [],
    flyingShop: FlyingShop | null = null,
    playerLevel = 0,
    playerXp = 0,
    playerXpToNext = 100,
  ): void {
    if (!this.isVisible || !this.hudContainer) return;

    const nowMs = this.scene?.time.now ?? performance.now();
    const dt = this.lastUpdateAt > 0 ? Math.min(0.05, (nowMs - this.lastUpdateAt) / 1000) : 0.016;
    this.lastUpdateAt = nowMs;

    // 0. Плавная полоска опыта (XP) и вспышка при повышении уровня
    const targetXpRatio = playerXpToNext > 0 ? Phaser.Math.Clamp(playerXp / playerXpToNext, 0, 1) : 1;
    if (this.lastPlayerLevel !== -1 && playerLevel > this.lastPlayerLevel) {
      this.displayXpRatio = 0;
      if (this.scene) {
        this.playerLevelText.setScale(1.35);
        this.scene.tweens.add({
          targets: this.playerLevelText,
          scale: 1,
          duration: 320,
          ease: 'Back.easeOut',
        });
      }
    }
    this.lastPlayerLevel = playerLevel;
    this.displayXpRatio = Phaser.Math.Linear(this.displayXpRatio, targetXpRatio, Math.min(1, 12 * dt));
    const barSpanWidth = Math.ceil(this.getLogicalWidth());
    const xpFillW = Math.max(0, Math.round(barSpanWidth * this.displayXpRatio));
    if (xpFillW !== this.lastXpFillWidth) {
      this.lastXpFillWidth = xpFillW;
      const xpBarH = this.getXpBarHeight();
      this.xpBarFill.setSize(xpFillW, xpBarH - 1);
      this.xpBarHighlight.setSize(xpFillW, 2);
    }
    this.setTextCached(this.playerLevelText, `УР. ${playerLevel}`);

    // 1. Полоска прочности корабля + догоняющая полоска урона (ghost bar)
    const maxHp = this.playerMaxHp > 0 ? this.playerMaxHp : PLAYER_MAX_HP;
    const hpRatio = Phaser.Math.Clamp(playerHp / maxHp, 0, 1);
    if (hpRatio > this.hpGhostRatio) {
      this.hpGhostRatio = hpRatio;
    } else {
      this.hpGhostRatio = Phaser.Math.Linear(this.hpGhostRatio, hpRatio, Math.min(1, 5.5 * dt));
    }
    const ghostW = Math.max(0, Math.round(this.currentHpBarWidth * this.hpGhostRatio));
    if (ghostW !== this.lastHpGhostWidth) {
      this.lastHpGhostWidth = ghostW;
      this.hpGhostBar.setSize(ghostW, this.currentHpBarHeight);
    }

    const fillWidth = Math.max(0, Math.round(this.currentHpBarWidth * hpRatio));
    if (fillWidth !== this.lastHpFillWidth) {
      this.lastHpFillWidth = fillWidth;
      this.hpBarFill.setSize(fillWidth, this.currentHpBarHeight);
    }

    const hpColor = hpRatio > 0.5 ? 0x10b981 : hpRatio > 0.25 ? 0xf59e0b : 0xef4444;
    if (hpColor !== this.lastHpFillColor) {
      this.lastHpFillColor = hpColor;
      this.hpBarFill.setFillStyle(hpColor);
    }
    const isLowHp = hpRatio > 0 && hpRatio <= 0.3;
    if (isLowHp !== this.lastLowHpState) {
      this.lastLowHpState = isLowHp;
      window.dispatchEvent(new CustomEvent('player-low-hp', { detail: { isLow: isLowHp } }));
    }
    if (isLowHp) {
      this.lastLowHpStrokeApplied = false;
      this.hpBg.setStrokeStyle(1.8, 0xef4444, 0.55 + Math.sin(nowMs * 0.012) * 0.45);
    } else if (!this.lastLowHpStrokeApplied) {
      this.lastLowHpStrokeApplied = true;
      this.hpBg.setStrokeStyle(1, 0x10b981, 0.85);
    }
    const hpPercent = Math.ceil((Math.max(0, playerHp) / PLAYER_MAX_HP) * 100);
    this.setTextCached(this.hpText, `${hpPercent}%`);

    // Подпрыгивание счётчиков целей и металлолома при росте
    if (this.lastKillsCount !== -1 && killsCount > this.lastKillsCount && this.scene) {
      this.killsText.setScale(1.18);
      this.scene.tweens.killTweensOf(this.killsText);
      this.scene.tweens.add({ targets: this.killsText, scale: 1, duration: 180, ease: 'Quad.easeOut' });
    }
    this.lastKillsCount = killsCount;

    // 2. Таймер и индикация целей миссии кампании
    if (this.currentMission) {
      if (this.currentMission.isBoss) {
        const totalKills =
          this.currentMission.targetKills ??
          Math.round((15 + ((this.currentMission.sector - 1) * 5 + (this.currentMission.mission - 1)) * 5) * 1.5);
        if (activeBoss && activeBoss.hp > 0) {
          this.setTextCached(this.timerLabel, 'БОСС В СЕКТОРЕ');
          this.setTextCached(this.timerText, this.formatTime(survivalTime));
          this.setTextCached(this.phaseLabel, '');
          this.phaseLabel.setVisible(false);
          this.setTextCached(this.phaseText, 'БОСС ' + this.currentMission.id);
          this.setTextCached(this.killsLabel, 'ЦЕЛИ');
          this.setTextCached(this.killsText, `${killsCount} / ${totalKills}`);
          const nextColor = killsCount >= totalKills ? '#34d399' : '#ecfdf5';
          if (this.lastKillsColor !== nextColor) {
            this.killsText.setColor(nextColor);
            this.lastKillsColor = nextColor;
          }
          this.renderBossBar(activeBoss);
        } else {
          const regularTotal = Math.max(0, totalKills - 1);
          const allRegularKilled = killsCount >= regularTotal;
          this.setTextCached(this.timerLabel, 'ВРЕМЯ БОЯ');
          this.setTextCached(this.timerText, this.formatTime(survivalTime));
          this.setTextCached(this.phaseLabel, '');
          this.phaseLabel.setVisible(false);
          this.setTextCached(this.phaseText, 'БОСС ' + this.currentMission.id);
          this.setTextCached(this.killsLabel, allRegularKilled ? 'ЦЕЛИ' : 'ДО БОССА');
          this.setTextCached(
            this.killsText,
            allRegularKilled ? `${killsCount} / ${totalKills}` : `${killsCount} / ${regularTotal}`,
          );
          const nextColor = killsCount >= totalKills ? '#34d399' : '#ecfdf5';
          if (this.lastKillsColor !== nextColor) {
            this.killsText.setColor(nextColor);
            this.lastKillsColor = nextColor;
          }
          if (this.hasBossBarDrawn && this.bossBarGraphics) {
            this.bossBarGraphics.clear();
            this.hasBossBarDrawn = false;
          }
          if (this.bossBarText?.visible) this.bossBarText.setVisible(false);
        }
      } else {
        const targetKills =
          this.currentMission.targetKills ??
          Math.round((15 + ((this.currentMission.sector - 1) * 5 + (this.currentMission.mission - 1)) * 5) * 1.5);
        this.setTextCached(this.timerLabel, 'ВРЕМЯ БОЯ');
        this.setTextCached(this.timerText, this.formatTime(survivalTime));
        this.setTextCached(this.phaseLabel, '');
        this.phaseLabel.setVisible(false);
        this.setTextCached(this.phaseText, 'ЭТАП ' + this.currentMission.id);
        this.setTextCached(this.killsLabel, 'ЦЕЛИ');
        this.setTextCached(this.killsText, `${killsCount} / ${targetKills}`);
        const nextColor = killsCount >= targetKills ? '#34d399' : '#ecfdf5';
        if (this.lastKillsColor !== nextColor) {
          this.killsText.setColor(nextColor);
          this.lastKillsColor = nextColor;
        }
        if (this.hasBossBarDrawn && this.bossBarGraphics) {
          this.bossBarGraphics.clear();
          this.hasBossBarDrawn = false;
        }
        if (this.bossBarText?.visible) this.bossBarText.setVisible(false);
      }
    } else {
      this.setTextCached(this.timerLabel, 'ВРЕМЯ БОЯ');
      this.setTextCached(this.timerText, this.formatTime(survivalTime));
      this.setTextCached(this.phaseLabel, '');
      this.phaseLabel.setVisible(false);
      this.setTextCached(this.phaseText, 'ЭТАП 1-1');
      this.setTextCached(this.killsLabel, 'ЦЕЛИ');
      this.setTextCached(this.killsText, `${killsCount}`);
      if (this.lastKillsColor !== '#ecfdf5') {
        this.killsText.setColor('#ecfdf5');
        this.lastKillsColor = '#ecfdf5';
      }
      if (this.hasBossBarDrawn && this.bossBarGraphics) {
        this.bossBarGraphics.clear();
        this.hasBossBarDrawn = false;
      }
      if (this.bossBarText?.visible) this.bossBarText.setVisible(false);
    }

    // 3. Металлолом
    if (this.lastScrapCount !== -1 && scrapCount > this.lastScrapCount && this.scene) {
      this.scrapText.setScale(1.22);
      this.scene.tweens.killTweensOf(this.scrapText);
      this.scene.tweens.add({ targets: this.scrapText, scale: 1, duration: 200, ease: 'Back.easeOut' });
    }
    this.lastScrapCount = scrapCount;
    this.setTextCached(this.scrapText, `${scrapCount}`);

    // 3.5 Указатель направления к боссу, если он за пределами экрана
    this.renderBossOffscreenIndicator(activeBoss, cam);

    // 4. Тактический радар (~20 Гц для экономии CPU/GPU без потери плавности)
    const now = this.scene?.time.now ?? 0;
    if (now - this.radarUpdateTimer >= 50 || this.radarUpdateTimer === 0) {
      this.radarUpdateTimer = now || 1;
      this.updateRadar(playerX, playerY, playerAngle, cam, enemies, meteors, stations, targetedStation, scrapItems, flyingShop);
    }
  }

  private renderBossOffscreenIndicator(
    activeBoss: EnemyShip | null,
    cam: Phaser.Cameras.Scene2D.Camera,
  ): void {
    if (!this.bossOffscreenGraphics) return;
    if (this.hasBossOffscreenDrawn) {
      this.bossOffscreenGraphics.clear();
      this.hasBossOffscreenDrawn = false;
    }
    if (!activeBoss || !activeBoss.sprite?.active || activeBoss.hp <= 0 || !cam?.worldView) return;

    const wv = cam.worldView;
    const bx = activeBoss.sprite.x;
    const by = activeBoss.sprite.y;
    if (bx >= wv.x && bx <= wv.right && by >= wv.y && by <= wv.bottom) {
      return;
    }
    this.hasBossOffscreenDrawn = true;

    const logicalW = this.getLogicalWidth();
    const logicalH = this.getLogicalHeight();
    const cx = logicalW / 2;
    const cy = logicalH / 2;
    const angle = Math.atan2(by - wv.centerY, bx - wv.centerX);
    const padX = logicalW * 0.44;
    const padY = logicalH * 0.38;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const scaleX = Math.abs(cos) > 0.001 ? padX / Math.abs(cos) : Infinity;
    const scaleY = Math.abs(sin) > 0.001 ? padY / Math.abs(sin) : Infinity;
    const dist = Math.min(scaleX, scaleY);
    const ix = Phaser.Math.Clamp(cx + cos * dist, 42, logicalW - 42);
    const iy = Phaser.Math.Clamp(cy + sin * dist, 110, logicalH - 42);

    const pulse = 0.72 + Math.sin((this.scene?.time.now ?? 0) * 0.01) * 0.28;
    const tipX = ix + cos * 14;
    const tipY = iy + sin * 14;
    const leftX = ix - cos * 8 - sin * 9;
    const leftY = iy - sin * 8 + cos * 9;
    const rightX = ix - cos * 8 + sin * 9;
    const rightY = iy - sin * 8 - cos * 9;

    this.bossOffscreenGraphics.fillStyle(0xef4444, 0.25 * pulse);
    this.bossOffscreenGraphics.fillCircle(ix, iy, 18);
    this.bossOffscreenGraphics.fillStyle(0xef4444, 0.95 * pulse);
    this.bossOffscreenGraphics.lineStyle(2, 0xfef08a, 0.95 * pulse);
    this.bossOffscreenGraphics.fillTriangle(tipX, tipY, leftX, leftY, rightX, rightY);
    this.bossOffscreenGraphics.strokeTriangle(tipX, tipY, leftX, leftY, rightX, rightY);
  }

  private renderBossBar(boss: EnemyShip): void {
    if (!this.bossBarGraphics || !this.bossBarText || !this.scene) return;
    this.hasBossBarDrawn = true;
    const isPhone = this.isPhoneCached;
    const width = this.getLogicalWidth();
    const topBarHeight = this.getTopBarHeight();
    const xpBarHeight = this.getXpBarHeight();
    const barY = topBarHeight + xpBarHeight + 6;
    const barHeight = isPhone ? 15 : 16;
    const bossRatio = Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1);
    if (bossRatio > this.bossGhostRatio) {
      this.bossGhostRatio = bossRatio;
    } else {
      this.bossGhostRatio = Phaser.Math.Linear(this.bossGhostRatio, bossRatio, 0.12);
    }

    const barWidth = Math.round(Math.min(isPhone ? 340 : 460, width - (isPhone ? 20 : 40)));
    const barX = Math.round((width - barWidth) / 2);

    this.bossBarGraphics.clear();
    const isShielded = !!boss.isInvulnerable;
    // Подложка
    this.bossBarGraphics.fillStyle(isShielded ? 0x082f49 : 0x1a0606, 0.92);
    this.bossBarGraphics.fillRect(barX, barY, barWidth, barHeight);
    this.bossBarGraphics.lineStyle(1.5, isShielded ? 0x38bdf8 : 0xef4444, 0.95);
    this.bossBarGraphics.strokeRect(barX, barY, barWidth, barHeight);

    // Догоняющая полоска урона (ghost bar)
    const ghostWidth = Math.round((barWidth - 2) * this.bossGhostRatio);
    if (ghostWidth > 0) {
      this.bossBarGraphics.fillStyle(0xfef08a, 0.72);
      this.bossBarGraphics.fillRect(barX + 1, barY + 1, ghostWidth, barHeight - 2);
    }

    // Заполнение полосы прочности (или щита)
    const fillWidth = Math.round((barWidth - 2) * bossRatio);
    if (fillWidth > 0) {
      this.bossBarGraphics.fillStyle(isShielded ? 0x0284c7 : 0xdc2626, 0.95);
      this.bossBarGraphics.fillRect(barX + 1, barY + 1, fillWidth, barHeight - 2);
      this.bossBarGraphics.fillStyle(isShielded ? 0x7dd3fc : 0xf87171, 0.55);
      this.bossBarGraphics.fillRect(barX + 1, barY + 1, fillWidth, 2);
    }

    this.bossBarText.setVisible(this.isVisible);
    this.bossBarText.setFontSize('11px');
    this.bossBarText.setPosition(Math.round(width / 2), Math.round(barY + barHeight / 2));
    const percent = Math.ceil(bossRatio * 100);
    const phaseTag = boss.bossPhase && boss.bossPhase > 1 ? ` [Ф${boss.bossPhase}]` : '';
    const shieldTag = isShielded ? ' // ЩИТ' : '';
    this.setTextCached(
      this.bossBarText,
      `⚠ ${boss.bossName || 'БОСС'}${phaseTag}${shieldTag} // ${Math.ceil(boss.hp)} / ${boss.maxHp} (${percent}%)`,
    );
  }

  private updateRadar(
    playerX: number,
    playerY: number,
    playerAngle: number,
    cam: Phaser.Cameras.Scene2D.Camera,
    _enemies: EnemyShip[],
    _meteors: Meteor[] = [],
    stations: SpaceStation[] = [],
    targetedStation: SpaceStation | null = null,
    scrapItems: ScrapPickup[] = [],
    flyingShop: FlyingShop | null = null,
  ): void {
    this.radarGraphics.clear();
    const half = this.currentRadarSize / 2;
    const radarRadius = half - 5;
    const scanRadius = RADAR_SCAN_RADIUS;
    const scanRadiusSq = scanRadius * scanRadius;

    // Сетка радара и вращающийся луч сканера
    this.radarGraphics.lineStyle(1, 0x064e3b, 0.6);
    this.radarGraphics.strokeCircle(0, 0, radarRadius * 0.35);
    this.radarGraphics.strokeCircle(0, 0, radarRadius * 0.7);
    this.radarGraphics.strokeCircle(0, 0, radarRadius);
    this.radarGraphics.lineBetween(-radarRadius, 0, radarRadius, 0);
    this.radarGraphics.lineBetween(0, -radarRadius, 0, radarRadius);

    const sweepAngle = ((this.scene?.time.now ?? 0) * 0.0022) % (Math.PI * 2);
    this.radarGraphics.fillStyle(0x10b981, 0.14);
    this.radarGraphics.beginPath();
    this.radarGraphics.moveTo(0, 0);
    this.radarGraphics.arc(0, 0, radarRadius, sweepAngle - 0.45, sweepAngle);
    this.radarGraphics.closePath();
    this.radarGraphics.fillPath();
    this.radarGraphics.lineStyle(1.4, 0x34d399, 0.55);
    this.radarGraphics.lineBetween(0, 0, Math.cos(sweepAngle) * radarRadius, Math.sin(sweepAngle) * radarRadius);

    // Зона видимости камеры
    if (cam && cam.worldView) {
      const camW = (cam.worldView.width / scanRadius) * radarRadius;
      const camH = (cam.worldView.height / scanRadius) * radarRadius;
      this.radarGraphics.lineStyle(1, 0x38bdf8, 0.35);
      this.radarGraphics.strokeRect(-camW / 2, -camH / 2, camW, camH);
    }

    // Отображение пояса туманностей границ сектора на радаре при приближении к краю карты
    const bMinX = 130;
    const bMaxX = MAP_WIDTH - 130;
    const bMinY = 130;
    const bMaxY = MAP_HEIGHT - 130;
    this.radarGraphics.lineStyle(2.4, 0xa855f7, 0.85);

    if (Math.abs(playerX - bMinX) <= scanRadius) {
      const rx = ((bMinX - playerX) / scanRadius) * radarRadius;
      this.radarGraphics.lineBetween(rx, -radarRadius, rx, radarRadius);
    }
    if (Math.abs(playerX - bMaxX) <= scanRadius) {
      const rx = ((bMaxX - playerX) / scanRadius) * radarRadius;
      this.radarGraphics.lineBetween(rx, -radarRadius, rx, radarRadius);
    }
    if (Math.abs(playerY - bMinY) <= scanRadius) {
      const ry = ((bMinY - playerY) / scanRadius) * radarRadius;
      this.radarGraphics.lineBetween(-radarRadius, ry, radarRadius, ry);
    }
    if (Math.abs(playerY - bMaxY) <= scanRadius) {
      const ry = ((bMaxY - playerY) / scanRadius) * radarRadius;
      this.radarGraphics.lineBetween(-radarRadius, ry, radarRadius, ry);
    }

    // Космические станции на радаре
    for (const station of stations) {
      const dx = station.sprite.x - playerX;
      const dy = station.sprite.y - playerY;
      if (dx * dx + dy * dy <= scanRadiusSq) {
        const sx = (dx / scanRadius) * radarRadius;
        const sy = (dy / scanRadius) * radarRadius;
        if (targetedStation === station) {
          this.radarGraphics.lineStyle(2, 0xef4444, 1.0);
          this.radarGraphics.strokeCircle(sx, sy, 6.5);
          this.radarGraphics.fillStyle(0xf87171, 1.0);
          this.radarGraphics.fillCircle(sx, sy, 3.5);
        } else {
          this.radarGraphics.fillStyle(0x38bdf8, 1.0);
          this.radarGraphics.lineStyle(1.5, 0x818cf8, 0.9);
          this.radarGraphics.strokeCircle(sx, sy, 4.5);
          this.radarGraphics.fillCircle(sx, sy, 2.5);
        }
      }
    }

    // Метки вражеских кораблей (красные) + пульсирующий маркер босса
    for (const enemy of _enemies) {
      const dx = enemy.sprite.x - playerX;
      const dy = enemy.sprite.y - playerY;
      if (dx * dx + dy * dy <= scanRadiusSq) {
        const ex = (dx / scanRadius) * radarRadius;
        const ey = (dy / scanRadius) * radarRadius;
        if (enemy.isBoss) {
          const bossPulse = 4.5 + Math.sin((this.scene?.time.now ?? 0) * 0.01) * 1.8;
          this.radarGraphics.lineStyle(1.6, 0xfef08a, 0.95);
          this.radarGraphics.strokeCircle(ex, ey, bossPulse);
          this.radarGraphics.fillStyle(0xef4444, 1);
          this.radarGraphics.fillCircle(ex, ey, 3.6);
        } else {
          this.radarGraphics.fillStyle(0xef4444, 0.95);
          this.radarGraphics.fillCircle(ex, ey, 2.5);
        }
      }
    }

    // Фрагменты металлолома на радаре (янтарно-золотые маркеры)
    this.radarGraphics.fillStyle(0xfbbf24, 0.95);
    for (const item of scrapItems) {
      const dx = item.x - playerX;
      const dy = item.y - playerY;
      if (dx * dx + dy * dy <= scanRadiusSq) {
        const sx = (dx / scanRadius) * radarRadius;
        const sy = (dy / scanRadius) * radarRadius;
        this.radarGraphics.fillCircle(sx, sy, 2.0);
      }
    }

    // Летающий магазин на радаре (желтый значок лома со стрелками, указывающими на магазин)
    if (flyingShop && flyingShop.sprite?.active) {
      const dx = flyingShop.x - playerX;
      const dy = flyingShop.y - playerY;
      const dist = Math.hypot(dx, dy);
      const maxShopOffset = Math.max(8, radarRadius - 20);
      const rawScale = radarRadius / scanRadius;
      const scaledDist = dist * rawScale;
      const clampedScale = scaledDist > maxShopOffset && dist > 0.001
        ? maxShopOffset / dist
        : rawScale;
      const mx = dx * clampedScale;
      const my = dy * clampedScale;
      this.drawRadarScrapShopIcon(mx, my);
    }

    // Корабль игрока в центре радара (изумрудный маркер с вектором курса)
    this.radarGraphics.fillStyle(0x10b981, 1);
    this.radarGraphics.fillCircle(0, 0, 3.5);

    const arrowLen = 7;
    const ax = Math.cos(playerAngle) * arrowLen;
    const ay = Math.sin(playerAngle) * arrowLen;
    this.radarGraphics.lineStyle(1.5, 0x34d399, 1);
    this.radarGraphics.lineBetween(0, 0, ax, ay);
  }

  private drawRadarScrapShopIcon(x: number, y: number): void {
    const g = this.radarGraphics;
    // Мягкий желтый ореол вокруг значка магазина
    g.fillStyle(0xfacc15, 0.25);
    g.fillCircle(x, y, 8.5);

    // Шестиугольная пластина лома (повторяет форму scrap_metal_icon в желтом цвете)
    const outerR = 5.4;
    g.fillStyle(0xfacc15, 1.0);
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = (i * 60 * Math.PI) / 180;
      const px = x + outerR * Math.cos(angle);
      const py = y + outerR * Math.sin(angle);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fillPath();

    g.lineStyle(1.3, 0xfef08a, 1.0);
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = (i * 60 * Math.PI) / 180;
      const px = x + outerR * Math.cos(angle);
      const py = y + outerR * Math.sin(angle);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.strokePath();

    // Внутренний яркий желтый центр значка лома
    g.fillStyle(0xfef9c3, 1.0);
    g.fillCircle(x, y, 2.1);

    // Стрелочки вокруг значка магазина на миникарте, указывающие на магазин (дальше отходят от иконки)
    const pulse = (Math.sin((this.scene?.time.now ?? 0) * 0.006) * 0.5 + 0.5) * 4.5;
    const tipR = 9.0 + pulse;
    const shoulderR = tipR + 3.4;
    const tailR = tipR + 7.2;
    const headHalfW = 3.0;
    const shaftHalfW = 1.25;
    g.fillStyle(0xfde047, 0.98);
    g.lineStyle(0.9, 0xfef9c3, 0.95);
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + (i * Math.PI) / 2;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const tx = -uy;
      const ty = ux;

      const tipX = x + ux * tipR;
      const tipY = y + uy * tipR;
      const headLeftX = x + ux * shoulderR - tx * headHalfW;
      const headLeftY = y + uy * shoulderR - ty * headHalfW;
      const shoulderLeftX = x + ux * shoulderR - tx * shaftHalfW;
      const shoulderLeftY = y + uy * shoulderR - ty * shaftHalfW;
      const tailLeftX = x + ux * tailR - tx * shaftHalfW;
      const tailLeftY = y + uy * tailR - ty * shaftHalfW;
      const tailRightX = x + ux * tailR + tx * shaftHalfW;
      const tailRightY = y + uy * tailR + ty * shaftHalfW;
      const shoulderRightX = x + ux * shoulderR + tx * shaftHalfW;
      const shoulderRightY = y + uy * shoulderR + ty * shaftHalfW;
      const headRightX = x + ux * shoulderR + tx * headHalfW;
      const headRightY = y + uy * shoulderR + ty * headHalfW;

      g.beginPath();
      g.moveTo(tipX, tipY);
      g.lineTo(headLeftX, headLeftY);
      g.lineTo(shoulderLeftX, shoulderLeftY);
      g.lineTo(tailLeftX, tailLeftY);
      g.lineTo(tailRightX, tailRightY);
      g.lineTo(shoulderRightX, shoulderRightY);
      g.lineTo(headRightX, headRightY);
      g.closePath();
      g.fillPath();
      g.strokePath();
    }
  }

  public formatTime(totalSeconds: number): string {
    const mins = Math.floor(totalSeconds / 60);
    const secs = Math.floor(totalSeconds % 60);
    const padM = mins < 10 ? `0${mins}` : `${mins}`;
    const padS = secs < 10 ? `0${secs}` : `${secs}`;
    return `${padM}:${padS}`;
  }

  public destroy(): void {
    if (this.pendingLayoutRaf !== null) {
      window.cancelAnimationFrame(this.pendingLayoutRaf);
      this.pendingLayoutRaf = null;
    }
    if (this.hudContainer) {
      this.hudContainer.destroy(true);
      this.hudContainer = null;
    }
    this.textCache.clear();
    this.scene = null;
  }
}
