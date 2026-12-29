import Phaser from 'phaser';
import { PLAYER_MAX_HP, MAP_WIDTH, MAP_HEIGHT } from './constants';
import { EnemyShip, Meteor, SpaceStation, ScrapPickup, FlyingShop } from './types';
import { CampaignMission } from './campaign/types';
import { isMobilePhone, getGameDpr } from './deviceUtils';

const RADAR_SIZE = 166;
const RADAR_SCAN_RADIUS = 1500;
const RADAR_BG_TEXTURE_KEY = '__hud_radar_backdrop_tex__';

const VISOR_PRIMARY = 0x10b981;
const VISOR_BRIGHT = 0x34d399;
const VISOR_GOLD = 0xfbbf24;

interface VisorArcGeometry {
  edgeY: number;
  centerY: number;
  svgHeight: number;
}

interface VisorDomRefs {
  root: HTMLElement | null;
  bgSvg: SVGSVGElement | null;
  svg: SVGSVGElement | null;
  glassPath: SVGPathElement | null;
  innerArc: SVGPathElement | null;
  rimAura: SVGPathElement | null;
  rimGlow: SVGPathElement | null;
  rimPath: SVGPathElement | null;
  crestArc: SVGPathElement | null;
  traceLeft: SVGPathElement | null;
  traceRight: SVGPathElement | null;
  xpTrack: SVGPathElement | null;
  xpFill: SVGPathElement | null;
  hpBorder: SVGPathElement | null;
  hpTrack: SVGPathElement | null;
  hpGhost: SVGPathElement | null;
  hpFill: SVGPathElement | null;
  hpSegments: SVGPathElement | null;
  killsWing: HTMLElement | null;
  killsLabel: HTMLElement | null;
  killsValue: HTMLElement | null;
  scrapWing: HTMLElement | null;
  scrapLabel: HTMLElement | null;
  scrapValue: HTMLElement | null;
  levelText: HTMLElement | null;
  hpPercent: HTMLElement | null;
  hpLabel: HTMLElement | null;
  xpLevel: HTMLElement | null;
  bossBar: HTMLElement | null;
  bossGhost: HTMLElement | null;
  bossFill: HTMLElement | null;
  bossText: HTMLElement | null;
}

/**
 * Менеджер боевого HUD:
 * управляет чётким векторным SVG+HTML визором шлема (без пикселизации и резких краёв),
 * сглаженным 2x-радаром на Canvas2D и индикатором босса за экраном.
 */
export class HudManager {
  private scene: Phaser.Scene | null = null;
  private currentMission: CampaignMission | null = null;
  public playerMaxHp: number = PLAYER_MAX_HP;

  private lastWidth: number;
  private lastHeight: number;
  private isVisible = true;
  private pendingLayoutRaf: number | null = null;

  // Элементы Phaser HudScene (радар + стрелка босса за экраном)
  private hudContainer: Phaser.GameObjects.Container | null = null;
  private bossOffscreenGraphics!: Phaser.GameObjects.Graphics;
  private radarContainer!: Phaser.GameObjects.Container;
  private radarBgImage: Phaser.GameObjects.Image | null = null;
  private radarGraphics!: Phaser.GameObjects.Graphics;
  private currentRadarSize = RADAR_SIZE;
  private lastRadarTexSize = 0;

  // DOM-ссылки векторного визора
  private dom: VisorDomRefs = {
    root: null,
    bgSvg: null,
    svg: null,
    glassPath: null,
    innerArc: null,
    rimAura: null,
    rimGlow: null,
    rimPath: null,
    crestArc: null,
    traceLeft: null,
    traceRight: null,
    xpTrack: null,
    xpFill: null,
    hpBorder: null,
    hpTrack: null,
    hpGhost: null,
    hpFill: null,
    hpSegments: null,
    killsWing: null,
    killsLabel: null,
    killsValue: null,
    scrapWing: null,
    scrapLabel: null,
    scrapValue: null,
    levelText: null,
    hpPercent: null,
    hpLabel: null,
    xpLevel: null,
    bossBar: null,
    bossGhost: null,
    bossFill: null,
    bossText: null,
  };

  // Кэш значений для исключения лишних перерисовок DOM
  private domTextCache = new Map<HTMLElement, string>();
  private lastHpOffset = '';
  private lastHpGhostOffset = '';
  private lastHpStroke = '';
  private lastXpOffset = '';
  private lastBossFillPct = '';
  private lastBossGhostPct = '';
  private lastBossVisible = false;
  private lastBossShielded = false;
  private lastKillsComplete = false;
  private lastIsBossLevel = false;

  private hpGhostRatio = 1;
  private displayXpRatio = 0;
  private bossGhostRatio = 1;
  private lastPlayerLevel = -1;
  private lastKillsCount = -1;
  private lastScrapCount = -1;
  private radarUpdateTimer = 0;
  private lastLowHpState = false;
  private hasBossOffscreenDrawn = false;
  private isPhoneCached = isMobilePhone();
  private lastUpdateAt = 0;

  constructor(width: number, height: number) {
    this.lastWidth = width;
    this.lastHeight = height;
  }

  private queryDomRefs(): void {
    if (typeof document === 'undefined') return;
    const byId = <T extends HTMLElement | SVGElement>(id: string): T | null =>
      document.getElementById(id) as T | null;

    this.dom = {
      root: byId<HTMLElement>('combat-visor-hud'),
      bgSvg: byId<SVGSVGElement>('visor-bg-svg'),
      svg: byId<SVGSVGElement>('visor-svg'),
      glassPath: byId<SVGPathElement>('visor-glass-path'),
      innerArc: byId<SVGPathElement>('visor-inner-arc'),
      rimAura: byId<SVGPathElement>('visor-rim-aura'),
      rimGlow: byId<SVGPathElement>('visor-rim-glow'),
      rimPath: byId<SVGPathElement>('visor-rim-path'),
      crestArc: byId<SVGPathElement>('visor-crest-arc'),
      traceLeft: byId<SVGPathElement>('visor-trace-left'),
      traceRight: byId<SVGPathElement>('visor-trace-right'),
      xpTrack: byId<SVGPathElement>('visor-xp-track'),
      xpFill: byId<SVGPathElement>('visor-xp-fill'),
      hpBorder: byId<SVGPathElement>('visor-hp-border'),
      hpTrack: byId<SVGPathElement>('visor-hp-track'),
      hpGhost: byId<SVGPathElement>('visor-hp-ghost'),
      hpFill: byId<SVGPathElement>('visor-hp-fill'),
      hpSegments: byId<SVGPathElement>('visor-hp-segments'),
      killsWing: byId<HTMLElement>('visor-kills-wing'),
      killsLabel: byId<HTMLElement>('visor-kills-label'),
      killsValue: byId<HTMLElement>('visor-kills-value'),
      scrapWing: byId<HTMLElement>('visor-scrap-wing'),
      scrapLabel: byId<HTMLElement>('visor-scrap-label'),
      scrapValue: byId<HTMLElement>('visor-scrap-value'),
      levelText: byId<HTMLElement>('visor-level-text'),
      hpPercent: byId<HTMLElement>('visor-hp-percent'),
      hpLabel: byId<HTMLElement>('visor-hp-label'),
      xpLevel: byId<HTMLElement>('visor-xp-level'),
      bossBar: byId<HTMLElement>('visor-boss-bar'),
      bossGhost: byId<HTMLElement>('visor-boss-ghost'),
      bossFill: byId<HTMLElement>('visor-boss-fill'),
      bossText: byId<HTMLElement>('visor-boss-text'),
    };
    this.domTextCache.clear();
  }

  private setDomTextCached(el: HTMLElement | null, value: string): void {
    if (!el) return;
    if (this.domTextCache.get(el) === value) return;
    this.domTextCache.set(el, value);
    el.textContent = value;
  }

  private triggerPop(el: HTMLElement | null): void {
    if (!el) return;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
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

  public attachScene(scene: Phaser.Scene): void {
    if (this.hudContainer) {
      this.hudContainer.destroy(true);
      this.hudContainer = null;
      this.radarBgImage = null;
      this.lastRadarTexSize = 0;
    }

    this.scene = scene;
    this.queryDomRefs();

    const width = this.getLogicalWidth();
    const height = this.getLogicalHeight();
    this.lastWidth = width;
    this.lastHeight = height;

    this.createPhaserHud(width, height);
    this.setVisible(this.isVisible);
    if (this.currentMission) {
      this.applyMissionUi(this.currentMission);
    }
  }

  private createPhaserHud(width: number, height: number): void {
    if (!this.scene) return;

    this.hudContainer = this.scene.add.container(0, 0);
    this.hudContainer.setDepth(30);

    this.bossOffscreenGraphics = this.scene.add.graphics();

    this.radarContainer = this.scene.add.container(0, 0);
    this.radarGraphics = this.scene.add.graphics();
    this.radarContainer.add([this.radarGraphics]);

    this.hudContainer.add([this.bossOffscreenGraphics, this.radarContainer]);

    this.layoutHud(width);
    this.positionRadar(width, height);
  }

  public syncZoomTransform(): void {
    // Статичная сцена HudScene не нуждается в компенсации зума или скролла.
  }

  private getVisorGeometry(width: number): VisorArcGeometry {
    const isPhone = this.isPhoneCached;
    const isSmall = width < 850;
    return {
      edgeY: isPhone ? 36 : (isSmall ? 40 : 45),
      centerY: isPhone ? 62 : (isSmall ? 68 : 74),
      svgHeight: isPhone ? 76 : 92,
    };
  }

  private getVisorBottomY(x: number, width: number, geom?: VisorArcGeometry): number {
    const g = geom ?? this.getVisorGeometry(width);
    const halfW = Math.max(1, width / 2);
    const u = Math.max(-1, Math.min(1, (x - halfW) / halfW));
    const curve = Math.pow(Math.max(0, 1 - u * u), 1.35);
    return g.edgeY + (g.centerY - g.edgeY) * curve;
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

  private getPauseButtonRightEdge(isPhone: boolean, isSmall: boolean): number {
    const fallback = isPhone ? 46 : (isSmall ? 76 : 88);
    if (typeof document === 'undefined') return fallback;
    const btn = document.getElementById('btn-top-esc');
    if (!btn) return fallback;
    const rect = btn.getBoundingClientRect();
    if (rect.width > 0 && rect.right > 0) {
      return Math.ceil(rect.right);
    }
    return fallback;
  }

  private buildCurvePath(width: number, yOffset: number, geom: VisorArcGeometry, samples = 64): string {
    let d = '';
    for (let i = 0; i <= samples; i++) {
      const px = (width * i) / samples;
      const py = this.getVisorBottomY(px, width, geom) + yOffset;
      d += `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)},${py.toFixed(1)} `;
    }
    return d.trim();
  }

  public layoutHud(width: number): void {
    this.lastWidth = width;
    if (!this.dom.root) {
      this.queryDomRefs();
    }

    const isPhone = this.isPhoneCached;
    const isSmall = width < 850;
    const isVerySmall = width < 680;
    const geom = this.getVisorGeometry(width);
    const w = Math.max(320, Math.round(width));
    const centerX = w / 2;

    if (this.dom.svg) {
      const vb = `0 0 ${w} ${geom.svgHeight}`;
      this.dom.bgSvg?.setAttribute('viewBox', vb);
      this.dom.svg.setAttribute('viewBox', vb);
      const bottomCurve = this.buildCurvePath(w, 0, geom);
      const innerCurve = this.buildCurvePath(w, -5, geom);
      const xpCurve = this.buildCurvePath(w, 5, geom);

      this.dom.glassPath?.setAttribute('d', `${bottomCurve} L ${w},0 L 0,0 Z`);
      this.dom.rimAura?.setAttribute('d', bottomCurve);
      this.dom.rimGlow?.setAttribute('d', bottomCurve);
      this.dom.rimPath?.setAttribute('d', bottomCurve);
      this.dom.innerArc?.setAttribute('d', innerCurve);
      this.dom.xpTrack?.setAttribute('d', xpCurve);
      this.dom.xpFill?.setAttribute('d', xpCurve);

      // Мягкая верхняя дуга-рамка над центральным узлом
      const crestR = isPhone ? 128 : 176;
      const crestCy = geom.centerY - crestR - 3;
      const a0 = Math.PI * 0.27;
      const a1 = Math.PI * 0.73;
      const x0 = centerX + Math.cos(a1) * crestR;
      const y0 = crestCy + Math.sin(a1) * crestR;
      const x1 = centerX + Math.cos(a0) * crestR;
      const y1 = crestCy + Math.sin(a0) * crestR;
      this.dom.crestArc?.setAttribute('d', `M ${x0.toFixed(1)},${y0.toFixed(1)} A ${crestR},${crestR} 0 0,0 ${x1.toFixed(1)},${y1.toFixed(1)}`);

      // Изогнутая центральная дуга прочности
      const hpWidth = isPhone ? 148 : (isVerySmall ? 166 : (isSmall ? 202 : 252));
      const hpCenterY = isPhone ? 34 : 39;
      const hpDip = isPhone ? 3.5 : 5;
      const hpLeft = centerX - hpWidth / 2;
      const hpRight = centerX + hpWidth / 2;
      const hpEdgeY = hpCenterY - hpDip * 0.45;
      const hpCtrlY = hpCenterY + hpDip * 1.45;
      const hpD = `M ${hpLeft.toFixed(1)},${hpEdgeY.toFixed(1)} Q ${centerX.toFixed(1)},${hpCtrlY.toFixed(1)} ${hpRight.toFixed(1)},${hpEdgeY.toFixed(1)}`;

      const trackWidth = isPhone ? '7.5' : '9';
      const fillWidth = isPhone ? '6' : '7.5';
      const borderWidth = isPhone ? '10' : '11.5';

      this.dom.hpBorder?.setAttribute('d', hpD);
      this.dom.hpBorder?.setAttribute('stroke-width', borderWidth);
      this.dom.hpTrack?.setAttribute('d', hpD);
      this.dom.hpTrack?.setAttribute('stroke-width', trackWidth);
      this.dom.hpGhost?.setAttribute('d', hpD);
      this.dom.hpGhost?.setAttribute('stroke-width', fillWidth);
      this.dom.hpFill?.setAttribute('d', hpD);
      this.dom.hpFill?.setAttribute('stroke-width', fillWidth);

      // Аккуратные сегменты поверх дуги прочности
      const segments = isPhone ? 10 : 14;
      const step = 100 / segments;
      const gap = 1.4;
      this.dom.hpSegments?.setAttribute('d', hpD);
      this.dom.hpSegments?.setAttribute('pathLength', '100');
      this.dom.hpSegments?.setAttribute('stroke-width', trackWidth);
      this.dom.hpSegments?.setAttribute('stroke-dasharray', `${gap} ${(step - gap).toFixed(2)}`);
      this.dom.hpSegments?.setAttribute('stroke-dashoffset', `${(-step + gap / 2).toFixed(2)}`);

      if (this.dom.hpPercent) {
        this.dom.hpPercent.style.left = `calc(50% + ${Math.round(hpWidth / 2 + (isPhone ? 10 : 14))}px)`;
      }

      // Позиционирование красивых крыльев «ЦЕЛИ» и «МЕТАЛЛОЛОМ» + соединительные трассы
      const escRightEdge = this.getPauseButtonRightEdge(isPhone, isSmall);
      const rightSafe = this.getSafeAreaRight();
      const edgePad = isPhone ? 10 : (isSmall ? 12 : 18);
      const leftPad = Math.max(edgePad, escRightEdge + (isPhone ? 10 : 14));
      const rightPad = Math.max(edgePad, rightSafe > 0 ? rightSafe + 10 : edgePad);
      const crestHalfW = isPhone ? 112 : (isVerySmall ? 124 : (isSmall ? 152 : 186));
      const wingGap = isPhone ? 10 : 16;
      const wingHalfW = isPhone ? 46 : (isSmall ? 58 : 72);

      const maxKillsX = centerX - crestHalfW - wingGap - wingHalfW;
      const minKillsX = leftPad + wingHalfW;
      const preferredKillsX = Math.round(w * 0.21);
      const killsX = Math.round(Math.max(minKillsX, Math.min(maxKillsX, preferredKillsX)));

      const minScrapX = centerX + crestHalfW + wingGap + wingHalfW;
      const maxScrapX = w - rightPad - wingHalfW;
      const preferredScrapX = Math.round(w * 0.79);
      const scrapX = Math.round(Math.min(maxScrapX, Math.max(minScrapX, preferredScrapX)));

      const killsTop = Math.max(4, Math.round(this.getVisorBottomY(killsX, w, geom) - (isPhone ? 33 : 40)));
      const scrapTop = Math.max(4, Math.round(this.getVisorBottomY(scrapX, w, geom) - (isPhone ? 33 : 40)));

      if (this.dom.killsWing) {
        this.dom.killsWing.style.left = `${killsX}px`;
        this.dom.killsWing.style.top = `${killsTop}px`;
      }
      if (this.dom.scrapWing) {
        this.dom.scrapWing.style.left = `${scrapX}px`;
        this.dom.scrapWing.style.top = `${scrapTop}px`;
      }

      // Плавные энерготрассы от «Целей» и «Металлолома» к центральному блоку
      const leftStart = killsX + wingHalfW - 4;
      const leftEnd = hpLeft - (isPhone ? 12 : 16);
      if (leftStart + 14 < leftEnd) {
        const y1 = killsTop + (isPhone ? 16 : 20);
        const y2 = hpCenterY;
        const mid = (leftStart + leftEnd) * 0.5;
        this.dom.traceLeft?.setAttribute(
          'd',
          `M ${leftStart.toFixed(1)},${y1.toFixed(1)} L ${(mid - 8).toFixed(1)},${y1.toFixed(1)} L ${(mid + 8).toFixed(1)},${y2.toFixed(1)} L ${leftEnd.toFixed(1)},${y2.toFixed(1)}`,
        );
      } else {
        this.dom.traceLeft?.setAttribute('d', '');
      }

      const rightStart = scrapX - wingHalfW + 4;
      const rightEnd = hpRight + (isPhone ? 46 : 56);
      if (rightStart - 14 > rightEnd) {
        const y1 = scrapTop + (isPhone ? 16 : 20);
        const y2 = hpCenterY;
        const mid = (rightStart + rightEnd) * 0.5;
        this.dom.traceRight?.setAttribute(
          'd',
          `M ${rightStart.toFixed(1)},${y1.toFixed(1)} L ${(mid + 8).toFixed(1)},${y1.toFixed(1)} L ${(mid - 8).toFixed(1)},${y2.toFixed(1)} L ${rightEnd.toFixed(1)},${y2.toFixed(1)}`,
        );
      } else {
        this.dom.traceRight?.setAttribute('d', '');
      }

      // Уровень XP под правой дугой (на телефоне левее вертикальной колонки модификаторов)
      const lvlX = Math.round(w - rightPad - (isPhone ? 62 : 2));
      const lvlY = Math.round(this.getVisorBottomY(lvlX, w, geom) + (isPhone ? 14 : 18));
      if (this.dom.xpLevel) {
        this.dom.xpLevel.style.left = `${lvlX}px`;
        this.dom.xpLevel.style.top = `${lvlY}px`;
      }
    }
  }

  /**
   * Рисует сглаженную круглую подложку радара через 2x Canvas2D-текстуру (без WebGL-лесенок).
   */
  private drawRadarBackdrop(size: number): void {
    if (!this.scene || !this.radarContainer) return;
    if (this.lastRadarTexSize === size && this.radarBgImage) return;
    this.lastRadarTexSize = size;

    const scale = 2;
    const pad = 8;
    const texCssSize = size + pad * 2;
    const pxSize = texCssSize * scale;

    if (this.scene.textures.exists(RADAR_BG_TEXTURE_KEY)) {
      this.scene.textures.remove(RADAR_BG_TEXTURE_KEY);
    }

    const canvasTex = this.scene.textures.createCanvas(RADAR_BG_TEXTURE_KEY, pxSize, pxSize);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    ctx.clearRect(0, 0, pxSize, pxSize);
    ctx.save();
    ctx.scale(scale, scale);

    const c = texCssSize / 2;
    const outerR = size / 2;
    const ringR = outerR - 3;

    // Мягкий радиальный градиент стекла радара
    const bgGrad = ctx.createRadialGradient(c, c, ringR * 0.1, c, c, ringR);
    bgGrad.addColorStop(0, 'rgba(3, 28, 20, 0.72)');
    bgGrad.addColorStop(0.75, 'rgba(2, 20, 14, 0.76)');
    bgGrad.addColorStop(1, 'rgba(2, 14, 10, 0.84)');

    ctx.beginPath();
    ctx.arc(c, c, ringR, 0, Math.PI * 2);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Внешнее мягкое голографическое свечение и чёткий ободок
    ctx.beginPath();
    ctx.arc(c, c, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(c, c, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 4 внешние орбитальные дуги шлема
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.36)';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const a0 = i * (Math.PI / 2) + 0.2;
      const a1 = (i + 1) * (Math.PI / 2) - 0.2;
      ctx.beginPath();
      ctx.arc(c, c, outerR + 1.5, a0, a1);
      ctx.stroke();
    }

    // 12 сглаженных делений по окружности
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.5)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const rIn = i % 3 === 0 ? ringR - 6 : ringR - 3.5;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * rIn, c + Math.sin(a) * rIn);
      ctx.lineTo(c + Math.cos(a) * ringR, c + Math.sin(a) * ringR);
      ctx.stroke();
    }

    ctx.restore();
    canvasTex.refresh();

    if (this.radarBgImage) {
      this.radarBgImage.destroy();
    }
    this.radarBgImage = this.scene.add.image(0, 0, RADAR_BG_TEXTURE_KEY);
    this.radarBgImage.setDisplaySize(texCssSize, texCssSize);
    this.radarContainer.addAt(this.radarBgImage, 0);
  }

  private positionRadar(width: number, height: number): void {
    this.lastWidth = width;
    this.lastHeight = height;
    if (!this.radarContainer) return;

    const isPhone = isMobilePhone();
    const isCompact = width < 850 || height < 520;
    this.currentRadarSize = isPhone ? 110 : (isCompact ? 112 : (width < 1100 ? 136 : RADAR_SIZE));
    const size = this.currentRadarSize;

    this.drawRadarBackdrop(size);

    const leftSafe = this.getSafeAreaLeft();
    const lxMargin = Math.max(isPhone ? 12 : (isCompact ? 10 : 20), leftSafe > 0 ? leftSafe + 6 : 0);
    const rx = Math.round(size / 2 + lxMargin);
    const geom = this.getVisorGeometry(width);
    const visorLeftY = this.getVisorBottomY(rx, width, geom);
    const topMargin = isPhone ? 12 : (isCompact ? 12 : 16);
    const preferredRy = visorLeftY + 8 + topMargin + size / 2;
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
    if (this.dom.root) {
      this.dom.root.classList.toggle('hidden', !visible);
    }
    if (!visible && this.dom.bossBar) {
      this.dom.bossBar.classList.add('hidden');
      this.lastBossVisible = false;
    }
    if (visible) {
      if (this.pendingLayoutRaf !== null) {
        window.cancelAnimationFrame(this.pendingLayoutRaf);
      }
      this.pendingLayoutRaf = window.requestAnimationFrame(() => {
        this.pendingLayoutRaf = null;
        if (this.scene) {
          this.layoutHud(this.getLogicalWidth());
          this.positionRadar(this.getLogicalWidth(), this.getLogicalHeight());
        }
      });
    }
  }

  private getLevelLabel(mission: CampaignMission): string {
    const isNarrowPhone = this.isPhoneCached && this.lastWidth < 620;
    if (mission.isBoss) {
      return `БОСС ${mission.id}`;
    }
    return isNarrowPhone ? `УР. ${mission.id}` : `УРОВЕНЬ ${mission.id}`;
  }

  private applyMissionUi(mission: CampaignMission): void {
    if (!this.dom.root) {
      this.queryDomRefs();
    }

    this.setDomTextCached(this.dom.levelText, this.getLevelLabel(mission));
    if (this.lastIsBossLevel !== mission.isBoss) {
      this.lastIsBossLevel = mission.isBoss;
      this.dom.levelText?.classList.toggle('is-boss', mission.isBoss);
    }

    if (mission.isBoss) {
      const totalKills =
        mission.targetKills ??
        Math.round((15 + ((mission.sector - 1) * 5 + (mission.mission - 1)) * 5) * 1.5);
      const regularTotal = Math.max(0, totalKills - 1);
      this.setDomTextCached(this.dom.killsLabel, 'ДО БОССА');
      this.setDomTextCached(this.dom.killsValue, `0 / ${regularTotal}`);
    } else {
      const targetKills =
        mission.targetKills ??
        Math.round((15 + ((mission.sector - 1) * 5 + (mission.mission - 1)) * 5) * 1.5);
      this.setDomTextCached(this.dom.killsLabel, 'ЦЕЛИ');
      this.setDomTextCached(this.dom.killsValue, `0 / ${targetKills}`);
    }

    if (this.lastKillsComplete) {
      this.lastKillsComplete = false;
      this.dom.killsWing?.classList.remove('is-complete');
    }

    if (this.dom.bossBar) {
      this.dom.bossBar.classList.add('hidden');
      this.lastBossVisible = false;
    }
  }

  public setMission(mission: CampaignMission): void {
    this.currentMission = mission;
    this.applyMissionUi(mission);
  }

  public update(
    playerHp: number,
    _survivalTime: number,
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

    // 0. Плавная изогнутая полоса опыта (XP) со схлопыванием хвоста интерполяции
    const targetXpRatio = playerXpToNext > 0 ? Phaser.Math.Clamp(playerXp / playerXpToNext, 0, 1) : 1;
    if (this.lastPlayerLevel !== -1 && playerLevel > this.lastPlayerLevel) {
      this.displayXpRatio = 0;
      this.triggerPop(this.dom.xpLevel);
    }
    this.lastPlayerLevel = playerLevel;
    if (Math.abs(targetXpRatio - this.displayXpRatio) < 0.001) {
      this.displayXpRatio = targetXpRatio;
    } else {
      this.displayXpRatio = Phaser.Math.Linear(this.displayXpRatio, targetXpRatio, Math.min(1, 12 * dt));
    }
    const xpOffset = (Math.round((100 - this.displayXpRatio * 100) * 2) / 2).toFixed(1);
    if (xpOffset !== this.lastXpOffset && this.dom.xpFill) {
      this.lastXpOffset = xpOffset;
      this.dom.xpFill.setAttribute('stroke-dashoffset', xpOffset);
    }
    this.setDomTextCached(this.dom.xpLevel, `УР. ${playerLevel}`);

    // 1. Центральная изогнутая полоса прочности + догоняющий след урона
    const maxHp = this.playerMaxHp > 0 ? this.playerMaxHp : PLAYER_MAX_HP;
    const hpRatio = Phaser.Math.Clamp(playerHp / maxHp, 0, 1);
    if (hpRatio > this.hpGhostRatio || Math.abs(hpRatio - this.hpGhostRatio) < 0.001) {
      this.hpGhostRatio = hpRatio;
    } else {
      this.hpGhostRatio = Phaser.Math.Linear(this.hpGhostRatio, hpRatio, Math.min(1, 5.5 * dt));
    }

    const hpOffset = (Math.round((100 - hpRatio * 100) * 2) / 2).toFixed(1);
    if (hpOffset !== this.lastHpOffset && this.dom.hpFill) {
      this.lastHpOffset = hpOffset;
      this.dom.hpFill.setAttribute('stroke-dashoffset', hpOffset);
    }

    const ghostOffset = (Math.round((100 - this.hpGhostRatio * 100) * 2) / 2).toFixed(1);
    if (ghostOffset !== this.lastHpGhostOffset && this.dom.hpGhost) {
      this.lastHpGhostOffset = ghostOffset;
      this.dom.hpGhost.setAttribute('stroke-dashoffset', ghostOffset);
    }

    const hpStroke = hpRatio > 0.5 ? '#10b981' : hpRatio > 0.25 ? '#f59e0b' : '#ef4444';
    if (hpStroke !== this.lastHpStroke && this.dom.hpFill) {
      this.lastHpStroke = hpStroke;
      this.dom.hpFill.setAttribute('stroke', hpStroke);
    }

    const isLowHp = hpRatio > 0 && hpRatio <= 0.3;
    if (isLowHp !== this.lastLowHpState) {
      this.lastLowHpState = isLowHp;
      this.dom.root?.classList.toggle('low-hp', isLowHp);
      window.dispatchEvent(new CustomEvent('player-low-hp', { detail: { isLow: isLowHp } }));
    }

    const hpPercent = Math.ceil((Math.max(0, playerHp) / PLAYER_MAX_HP) * 100);
    this.setDomTextCached(this.dom.hpPercent, `${hpPercent}%`);

    // Анимация счётчика целей при росте
    if (this.lastKillsCount !== -1 && killsCount > this.lastKillsCount) {
      this.triggerPop(this.dom.killsValue);
    }
    this.lastKillsCount = killsCount;

    // 2. Индикация уровня и целей миссии кампании (без времени боя)
    if (this.currentMission) {
      this.setDomTextCached(this.dom.levelText, this.getLevelLabel(this.currentMission));
      if (this.lastIsBossLevel !== this.currentMission.isBoss) {
        this.lastIsBossLevel = this.currentMission.isBoss;
        this.dom.levelText?.classList.toggle('is-boss', this.currentMission.isBoss);
      }

      if (this.currentMission.isBoss) {
        const totalKills =
          this.currentMission.targetKills ??
          Math.round((15 + ((this.currentMission.sector - 1) * 5 + (this.currentMission.mission - 1)) * 5) * 1.5);
        if (activeBoss && activeBoss.hp > 0) {
          this.setDomTextCached(this.dom.killsLabel, 'ЦЕЛИ');
          this.setDomTextCached(this.dom.killsValue, `${killsCount} / ${totalKills}`);
          const isComplete = killsCount >= totalKills;
          if (isComplete !== this.lastKillsComplete) {
            this.lastKillsComplete = isComplete;
            this.dom.killsWing?.classList.toggle('is-complete', isComplete);
          }
          this.renderBossBar(activeBoss);
        } else {
          const regularTotal = Math.max(0, totalKills - 1);
          const allRegularKilled = killsCount >= regularTotal;
          this.setDomTextCached(this.dom.killsLabel, allRegularKilled ? 'ЦЕЛИ' : 'ДО БОССА');
          this.setDomTextCached(
            this.dom.killsValue,
            allRegularKilled ? `${killsCount} / ${totalKills}` : `${killsCount} / ${regularTotal}`,
          );
          const isComplete = killsCount >= totalKills;
          if (isComplete !== this.lastKillsComplete) {
            this.lastKillsComplete = isComplete;
            this.dom.killsWing?.classList.toggle('is-complete', isComplete);
          }
          this.hideBossBar();
        }
      } else {
        const targetKills =
          this.currentMission.targetKills ??
          Math.round((15 + ((this.currentMission.sector - 1) * 5 + (this.currentMission.mission - 1)) * 5) * 1.5);
        this.setDomTextCached(this.dom.killsLabel, 'ЦЕЛИ');
        this.setDomTextCached(this.dom.killsValue, `${killsCount} / ${targetKills}`);
        const isComplete = killsCount >= targetKills;
        if (isComplete !== this.lastKillsComplete) {
          this.lastKillsComplete = isComplete;
          this.dom.killsWing?.classList.toggle('is-complete', isComplete);
        }
        this.hideBossBar();
      }
    } else {
      this.setDomTextCached(this.dom.levelText, 'УРОВЕНЬ 1-1');
      this.setDomTextCached(this.dom.killsLabel, 'ЦЕЛИ');
      this.setDomTextCached(this.dom.killsValue, `${killsCount}`);
      if (this.lastKillsComplete) {
        this.lastKillsComplete = false;
        this.dom.killsWing?.classList.remove('is-complete');
      }
      this.hideBossBar();
    }

    // 3. Металлолом
    if (this.lastScrapCount !== -1 && scrapCount > this.lastScrapCount) {
      this.triggerPop(this.dom.scrapValue);
    }
    this.lastScrapCount = scrapCount;
    this.setDomTextCached(this.dom.scrapLabel, this.isPhoneCached || this.lastWidth < 850 ? 'МЕТАЛЛ' : 'МЕТАЛЛОЛОМ');
    this.setDomTextCached(this.dom.scrapValue, `${scrapCount}`);

    // 3.5 Указатель направления к боссу, если он за пределами экрана
    this.renderBossOffscreenIndicator(activeBoss, cam);

    // 4. Круглый голографический радар (~20 Гц)
    const now = this.scene?.time.now ?? 0;
    if (now - this.radarUpdateTimer >= 50 || this.radarUpdateTimer === 0) {
      this.radarUpdateTimer = now || 1;
      this.updateRadar(playerX, playerY, playerAngle, cam, enemies, meteors, stations, targetedStation, scrapItems, flyingShop);
    }
  }

  private hideBossBar(): void {
    if (this.lastBossVisible && this.dom.bossBar) {
      this.lastBossVisible = false;
      this.dom.bossBar.classList.add('hidden');
    }
  }

  private renderBossBar(boss: EnemyShip): void {
    if (!this.dom.bossBar) return;
    if (!this.lastBossVisible) {
      this.lastBossVisible = true;
      this.dom.bossBar.classList.remove('hidden');
    }

    const bossRatio = Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1);
    if (bossRatio > this.bossGhostRatio || Math.abs(bossRatio - this.bossGhostRatio) < 0.001) {
      this.bossGhostRatio = bossRatio;
    } else {
      this.bossGhostRatio = Phaser.Math.Linear(this.bossGhostRatio, bossRatio, 0.12);
    }

    const isShielded = !!boss.isInvulnerable;
    if (isShielded !== this.lastBossShielded) {
      this.lastBossShielded = isShielded;
      this.dom.bossBar.classList.toggle('is-shielded', isShielded);
    }

    const fillPct = `${(bossRatio * 100).toFixed(2)}%`;
    if (fillPct !== this.lastBossFillPct && this.dom.bossFill) {
      this.lastBossFillPct = fillPct;
      this.dom.bossFill.style.width = fillPct;
    }

    const ghostPct = `${(this.bossGhostRatio * 100).toFixed(2)}%`;
    if (ghostPct !== this.lastBossGhostPct && this.dom.bossGhost) {
      this.lastBossGhostPct = ghostPct;
      this.dom.bossGhost.style.width = ghostPct;
    }

    const percent = Math.ceil(bossRatio * 100);
    const phaseTag = boss.bossPhase && boss.bossPhase > 1 ? ` [Ф${boss.bossPhase}]` : '';
    const shieldTag = isShielded ? ' // ЩИТ' : '';
    this.setDomTextCached(
      this.dom.bossText,
      `⚠ ${boss.bossName || 'БОСС'}${phaseTag}${shieldTag} // ${Math.ceil(boss.hp)} / ${boss.maxHp} (${percent}%)`,
    );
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
    const iy = Phaser.Math.Clamp(cy + sin * dist, 118, logicalH - 42);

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
    this.radarGraphics.lineStyle(1, 0x064e3b, 0.65);
    this.radarGraphics.strokeCircle(0, 0, radarRadius * 0.35);
    this.radarGraphics.strokeCircle(0, 0, radarRadius * 0.7);
    this.radarGraphics.lineBetween(-radarRadius, 0, radarRadius, 0);
    this.radarGraphics.lineBetween(0, -radarRadius, 0, radarRadius);

    const sweepAngle = ((this.scene?.time.now ?? 0) * 0.0022) % (Math.PI * 2);
    this.radarGraphics.fillStyle(VISOR_PRIMARY, 0.14);
    this.radarGraphics.beginPath();
    this.radarGraphics.moveTo(0, 0);
    this.radarGraphics.arc(0, 0, radarRadius, sweepAngle - 0.45, sweepAngle);
    this.radarGraphics.closePath();
    this.radarGraphics.fillPath();
    this.radarGraphics.lineStyle(1.4, VISOR_BRIGHT, 0.55);
    this.radarGraphics.lineBetween(0, 0, Math.cos(sweepAngle) * radarRadius, Math.sin(sweepAngle) * radarRadius);

    if (cam && cam.worldView) {
      const camW = Math.min(radarRadius * 1.3, (cam.worldView.width / scanRadius) * radarRadius);
      const camH = Math.min(radarRadius * 1.3, (cam.worldView.height / scanRadius) * radarRadius);
      this.radarGraphics.lineStyle(1, 0x38bdf8, 0.35);
      this.radarGraphics.strokeRect(-camW / 2, -camH / 2, camW, camH);
    }

    const bMinX = 130;
    const bMaxX = MAP_WIDTH - 130;
    const bMinY = 130;
    const bMaxY = MAP_HEIGHT - 130;
    this.radarGraphics.lineStyle(2.2, 0xa855f7, 0.85);

    if (Math.abs(playerX - bMinX) <= scanRadius) {
      const rx = ((bMinX - playerX) / scanRadius) * radarRadius;
      const chord = Math.sqrt(Math.max(0, radarRadius * radarRadius - rx * rx));
      if (chord > 2) this.radarGraphics.lineBetween(rx, -chord, rx, chord);
    }
    if (Math.abs(playerX - bMaxX) <= scanRadius) {
      const rx = ((bMaxX - playerX) / scanRadius) * radarRadius;
      const chord = Math.sqrt(Math.max(0, radarRadius * radarRadius - rx * rx));
      if (chord > 2) this.radarGraphics.lineBetween(rx, -chord, rx, chord);
    }
    if (Math.abs(playerY - bMinY) <= scanRadius) {
      const ry = ((bMinY - playerY) / scanRadius) * radarRadius;
      const chord = Math.sqrt(Math.max(0, radarRadius * radarRadius - ry * ry));
      if (chord > 2) this.radarGraphics.lineBetween(-chord, ry, chord, ry);
    }
    if (Math.abs(playerY - bMaxY) <= scanRadius) {
      const ry = ((bMaxY - playerY) / scanRadius) * radarRadius;
      const chord = Math.sqrt(Math.max(0, radarRadius * radarRadius - ry * ry));
      if (chord > 2) this.radarGraphics.lineBetween(-chord, ry, chord, ry);
    }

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
          this.radarGraphics.fillRect(ex - 2, ey - 2, 4, 4);
        }
      }
    }

    this.radarGraphics.fillStyle(VISOR_GOLD, 0.95);
    for (const item of scrapItems) {
      const dx = item.x - playerX;
      const dy = item.y - playerY;
      if (dx * dx + dy * dy <= scanRadiusSq) {
        const sx = (dx / scanRadius) * radarRadius;
        const sy = (dy / scanRadius) * radarRadius;
        this.radarGraphics.fillRect(sx - 1.5, sy - 1.5, 3, 3);
      }
    }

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

    this.radarGraphics.fillStyle(VISOR_PRIMARY, 1);
    this.radarGraphics.fillCircle(0, 0, 3.5);

    const arrowLen = 7;
    const ax = Math.cos(playerAngle) * arrowLen;
    const ay = Math.sin(playerAngle) * arrowLen;
    this.radarGraphics.lineStyle(1.6, VISOR_BRIGHT, 1);
    this.radarGraphics.lineBetween(0, 0, ax, ay);
  }

  private drawRadarScrapShopIcon(x: number, y: number): void {
    const g = this.radarGraphics;
    g.fillStyle(0xfacc15, 0.25);
    g.fillCircle(x, y, 8.5);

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

    g.fillStyle(0xfef9c3, 1.0);
    g.fillCircle(x, y, 2.1);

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
    if (this.scene && this.scene.textures.exists(RADAR_BG_TEXTURE_KEY)) {
      this.scene.textures.remove(RADAR_BG_TEXTURE_KEY);
    }
    this.radarBgImage = null;
    this.lastRadarTexSize = 0;
    if (this.hudContainer) {
      this.hudContainer.destroy(true);
      this.hudContainer = null;
      this.radarBgImage = null;
      this.lastRadarTexSize = 0;
    }
    this.dom.root?.classList.add('hidden');
    this.domTextCache.clear();
    this.scene = null;
  }
}
