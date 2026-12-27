import Phaser from 'phaser';
import { soundFx } from './audio';
import { getModificationValue } from './modifications/modificationsData';
import {
  PLAYER_SPEED,
  PLAYER_MAX_HP,
  PLAYER_INVULN_TIME,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_SPEED,
  SUPER_DURATION,
  SUPER_COOLDOWN,
  SHIP_SCALE,
  MAP_WIDTH,
  MAP_HEIGHT,
  PLAYER_ATTACK_RADIUS,
} from './constants';
import { EnemyShip } from './types';
import { AtmosphereManager } from './AtmosphereManager';
import { ParticleManager } from './ParticleManager';
import { CustomShipAssembly } from './shipBuilder/ShipBuilderModal';
import { calculateAssemblyStats, CalculatedShipStats } from './shipBuilder/modulesCatalog';
import { track } from '../analytics';
import { campaignManager } from './campaign/CampaignManager';

/**
 * Боевой космический корабль игрока:
 * - Модульная система сборки из конструктора верфи
 * - Маневровые и маршевые двигатели со световыми соплами
 * - Наведение носовых орудий по направлению курсора
 * - Форсаж / ракетный рывок (Shift)
 * - Режим боевой перегрузки реактора / овердрайв (ПКМ)
 */
export class PlayerShip {
  private scene: Phaser.Scene;

  public shipSprite!: Phaser.GameObjects.Sprite;
  public customShipContainer!: Phaser.GameObjects.Container;
  private customPartSprites: Phaser.GameObjects.Sprite[] = [];
  private customPartMeta: Array<{
    sprite: Phaser.GameObjects.Sprite;
    baseX: number;
    baseY: number;
    baseRot: number;
    isGun: boolean;
  }> = [];
  public customAssembly: CustomShipAssembly | null = null;
  private isShipVisible = true;
  private shieldSprite!: Phaser.GameObjects.Sprite;
  private superAuraGraphics!: Phaser.GameObjects.Graphics;
  public engineFlames: Phaser.GameObjects.Sprite[] = [];
  public attackRangeCircle!: Phaser.GameObjects.Graphics;

  // Совместимый геттер для корпуса
  public get hullSprite(): Phaser.GameObjects.Sprite {
    return this.shipSprite;
  }

  public lastMoveAngle = -Math.PI / 2;
  public aimAngle = -Math.PI / 2;
  public recoilOffset = 0;

  // Совместимый геттер для угла прицеливания орудий
  public get turretAimAngle(): number {
    return this.aimAngle;
  }

  // Физическое направление носа корабля (не зависит от угла автонаводки орудий)
  public get shipFacingAngle(): number {
    return this.shipSprite ? this.shipSprite.rotation + Math.PI / 2 : this.lastMoveAngle;
  }

  // Показатели корабля
  public installedStats: CalculatedShipStats | null = null;
  public maxHp = PLAYER_MAX_HP;
  public damageReduction = 0;
  public hp = PLAYER_MAX_HP;
  public invulnTimer = 0;
  public isGameOver = false;

  // Тактические апгрейды (Двигатели и Орудия)
  public appliedUpgrades = new Set<string>();
  public speedMultiplier = 2.0;
  public dashCooldownMultiplier = 1.0;
  public hasFireTrail = false;
  public hasRamSpikes = false;
  public hasEmpDrift = false;
  public onFireTrailSpawn: ((x: number, y: number) => void) | null = null;
  private normalFireTrailTimer = 0;

  // Модификации корабля (Soul Knight style)
  public attackRadiusMultiplier = 1.0;
  public modDamageReduction = 0;
  public modMoveSpeedMultiplier = 1.0;
  public hasNanoKillRepair = false;
  public hasSelfDefensePulse = false;
  private selfDefensePulseCooldownTimer = 0;
  private selfDefensePulseCooldownDuration = 9.0;
  public onSelfDefensePulse: (() => void) | null = null;

  public getAttackRadius(): number {
    return PLAYER_ATTACK_RADIUS * this.attackRadiusMultiplier;
  }

  // Режим автопилота для главного экрана
  public isAutopilot = false;
  private autopilotDashTimer = 0;

  public setAutopilot(enabled: boolean): void {
    this.isAutopilot = enabled;
  }

  // Механика форсажа (Shift)
  public dashCooldownTimer = 0;
  public isDashing = false;
  private dashTimer = 0;
  private dashMoveAngle = -Math.PI / 2;
  private dashDirX = 0;
  private dashDirY = -1;
  private dashDriftYaw = 0;
  private dashFlameTimer = 0;
  private dashAfterimageTimer = 0;
  private damageShieldTimer = 0;
  private warpAnimTimer = 0;
  private warpAnimDuration = 0.36;
  private warpOutTimer = 0;
  private animScaleX = 1.0;
  private animScaleY = 1.0;
  private turnBank = 0;
  private wasMoving = false;
  private accelDeform = 0;
  private accelDeformVel = 0;
  private healDisplayAccum = 0;
  private healDisplayTimer = 0;
  public onHealed: ((amount: number) => void) | null = null;

  // Механика перегрузки реактора (ПКМ)
  public isSuperMode = false;
  public superDurationTimer = 0;
  public superCooldownTimer = 0;
  private superFlameTimer = 0;

  // Управление с виртуального джойстика (сенсорный ввод)
  public joystickVector = { x: 0, y: 0 };
  public isJoystickActive = false;

  public setJoystickVector(x: number, y: number): void {
    const len = Math.hypot(x, y);
    if (len > 0.05) {
      const normLen = Math.min(1.0, len);
      this.joystickVector.x = (x / len) * normLen;
      this.joystickVector.y = (y / len) * normLen;
      this.isJoystickActive = true;
    } else {
      this.joystickVector.x = 0;
      this.joystickVector.y = 0;
      this.isJoystickActive = false;
    }
  }

  public resetJoystick(): void {
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;
    this.isJoystickActive = false;
  }

  // Состояния активных способностей (управляются AbilityManager)
  public isRamming = false;
  public isMirrorShieldActive = false;
  public isInStasis = false;
  public abilityDamageReduction = 0;
  public levelDamageScaleBonus = 0;
  public onAbilitySlotPressed?: (slotIndex: 0 | 1 | 2) => void;

  // Управление
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
  private shiftKey!: Phaser.Input.Keyboard.Key;
  private qKey!: Phaser.Input.Keyboard.Key;

  // Слушатели событий
  private abilitySlotRequestListener!: (e: Event) => void;
  private onWindowShiftListener!: (e: KeyboardEvent) => void;
  private onWindowCombatModeListener!: (e: KeyboardEvent) => void;
  private onWindowMouseDownListener!: (e: MouseEvent) => void;
  private onContextMenuListener!: (e: MouseEvent) => void;
  private onWindowMouseMove!: (e: MouseEvent) => void;
  private onWindowResizeRect!: () => void;
  private cachedCanvasRect: { left: number; top: number; width: number; height: number } | null = null;
  private partsNeedReset = false;
  private wasInvuln = false;
  private nozzlePointsPool: Array<{ x: number; y: number; flameRot: number; rearAngle: number }> = [];

  public cursorWorldX = 0;
  public cursorWorldY = 0;
  public hasCursorMoved = false;

  constructor(scene: Phaser.Scene, startX: number, startY: number) {
    this.scene = scene;
    this.create(startX, startY);
  }

  public get x(): number {
    return this.shipSprite.x;
  }

  public get y(): number {
    return this.shipSprite.y;
  }

  private create(startX: number, startY: number): void {
    // 1. Корпус космолета игрока spaceShips_001
    this.shipSprite = this.scene.add.sprite(startX, startY, 'player_ship');
    this.shipSprite.setOrigin(0.5, 0.5);
    this.shipSprite.setScale(SHIP_SCALE);
    this.shipSprite.setDepth(10);
    this.shipSprite.rotation = this.lastMoveAngle - Math.PI / 2;

    // 1.1 Контейнер модульного корабля из конструктора верфи
    this.customShipContainer = this.scene.add.container(startX, startY);
    this.customShipContainer.setDepth(10);
    this.customShipContainer.setVisible(false);

    // 2. Единое пламя сопла маршевого двигателя
    const initialFlame = this.scene.add.sprite(startX, startY, 'space_effect_004');
    initialFlame.setOrigin(0.5, 0);
    initialFlame.setDepth(9);

    this.engineFlames = [initialFlame];

    // 2.5 Малозаметный круг боевого радиуса поражения корабля
    this.attackRangeCircle = this.scene.add.graphics();
    this.attackRangeCircle.setDepth(4);
    this.drawAttackRangeCircle();
    this.attackRangeCircle.setPosition(startX, startY);
    this.attackRangeCircle.setVisible(false);

    // 3. Голографический силовой щит форсажа и неуязвимости
    this.shieldSprite = this.scene.add.sprite(startX, startY, 'shield_aura');
    this.shieldSprite.setDepth(13);
    this.shieldSprite.setScale(1.15 * SHIP_SCALE);
    this.shieldSprite.setVisible(false);

    // 3.1 Энергетическая аура режима овердрайва
    this.superAuraGraphics = this.scene.add.graphics();
    this.superAuraGraphics.setDepth(8.8);
    this.superAuraGraphics.setVisible(false);

    // 4. Клавиатурное управление
    if (!this.scene.input.keyboard) {
      throw new Error('Клавиатура недоступна в браузере');
    }

    this.cursors = this.scene.input.keyboard.createCursorKeys();
    this.wasd = this.scene.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;

    this.shiftKey = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.qKey = this.scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);

    // 5. Регистрация событий управления форсажем и овердрайвом
    this.setupListeners();

    // 6. Начальная синхронизация состояния с UI
    this.emitDashState();
    this.emitSuperState();
  }

  private setupListeners(): void {
    this.abilitySlotRequestListener = (e: Event) => {
      if (this.isAutopilot) return;
      const custom = e as CustomEvent<{ slotIndex?: number }>;
      const idx = custom.detail?.slotIndex;
      if (idx === 0 || idx === 1 || idx === 2) {
        this.onAbilitySlotPressed?.(idx);
      }
    };
    window.addEventListener('request-ability-slot', this.abilitySlotRequestListener);

    this.onWindowShiftListener = (e: KeyboardEvent) => {
      if (this.isAutopilot) return;
      if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') && !e.repeat) {
        this.onAbilitySlotPressed?.(0);
      }
    };
    window.addEventListener('keydown', this.onWindowShiftListener);

    this.onWindowCombatModeListener = (e: KeyboardEvent) => {
      if (this.isAutopilot) return;
      if (e.repeat) return;
      if (e.code === 'KeyQ' || e.key === 'q' || e.key === 'Q' || e.key === 'й' || e.key === 'Й') {
        this.onAbilitySlotPressed?.(1);
      } else if (e.code === 'KeyE' || e.key === 'e' || e.key === 'E' || e.key === 'у' || e.key === 'У') {
        this.onAbilitySlotPressed?.(2);
      }
    };
    window.addEventListener('keydown', this.onWindowCombatModeListener);

    this.scene.input.mouse?.disableContextMenu();

    this.scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isAutopilot) return;
      if (pointer.rightButtonDown() || pointer.button === 2) {
        window.dispatchEvent(new CustomEvent('player-right-click-fire'));
      }
    });

    this.onWindowMouseDownListener = (e: MouseEvent) => {
      if (this.isAutopilot) return;
      if (e.button === 2) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('player-right-click-fire'));
      }
    };
    window.addEventListener('mousedown', this.onWindowMouseDownListener);

    this.onContextMenuListener = (e: MouseEvent) => {
      e.preventDefault();
    };
    window.addEventListener('contextmenu', this.onContextMenuListener);

    this.scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      const worldPoint = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.cursorWorldX = worldPoint.x;
      this.cursorWorldY = worldPoint.y;
      this.hasCursorMoved = true;
    });

    const refreshCanvasRect = () => {
      const canvas = this.scene.game.canvas;
      if (canvas) {
        const r = canvas.getBoundingClientRect();
        this.cachedCanvasRect = { left: r.left, top: r.top, width: r.width, height: r.height };
      }
    };
    this.onWindowResizeRect = () => {
      this.cachedCanvasRect = null;
    };
    window.addEventListener('resize', this.onWindowResizeRect);

    this.onWindowMouseMove = (e: MouseEvent) => {
      if (!this.cachedCanvasRect) {
        refreshCanvasRect();
      }
      const rect = this.cachedCanvasRect;
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const screenX = ((e.clientX - rect.left) / rect.width) * this.scene.scale.width;
      const screenY = ((e.clientY - rect.top) / rect.height) * this.scene.scale.height;
      const worldPoint = this.scene.cameras.main.getWorldPoint(screenX, screenY);
      this.cursorWorldX = worldPoint.x;
      this.cursorWorldY = worldPoint.y;
      this.hasCursorMoved = true;
    };
    window.addEventListener('mousemove', this.onWindowMouseMove);
  }

  /**
   * Установка кастомной модульной сборки корабля из верфи
   */
  public setCustomAssembly(assembly: CustomShipAssembly | null): void {
    this.customAssembly = assembly;

    this.customShipContainer.removeAll(true);
    this.customPartSprites = [];
    this.customPartMeta = [];

    const shouldShow = this.isShipVisible && !this.isGameOver;

    if (!assembly || assembly.modules.length === 0) {
      this.customShipContainer.setVisible(false);
      this.shipSprite.setVisible(shouldShow);
      this.installedStats = null;
      this.maxHp = PLAYER_MAX_HP;
      this.damageReduction = 0;
      this.hp = Math.min(this.hp, this.maxHp);
      return;
    }

    // Расчет характеристик по фактически установленным модулям
    this.installedStats = calculateAssemblyStats(assembly.modules);
    this.maxHp = this.installedStats.maxHp;
    this.damageReduction = this.installedStats.damageReduction;
    this.hp = this.maxHp;

    const sortedModules = [...assembly.modules].sort((a, b) => a.zIndex - b.zIndex);

    sortedModules.forEach((mod) => {
      let texKey = mod.textureKey;
      let isFallback = false;
      if (!this.scene.textures.exists(texKey)) {
        isFallback = true;
        texKey = this.scene.textures.exists('player_ship') ? 'player_ship' : '__DEFAULT';
      }

      const baseRot = (mod.rotationDeg * Math.PI) / 180;
      const sprite = this.scene.add.sprite(mod.offsetX, mod.offsetY, texKey);
      sprite.setOrigin(0.5, 0.5);
      sprite.setRotation(baseRot);
      const scale = 0.5;
      sprite.setScale((mod.flipX ? -1 : 1) * scale, scale);

      if (isFallback && mod.url) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (!this.scene.textures.exists(mod.textureKey)) {
            this.scene.textures.addImage(mod.textureKey, img);
          }
          if (sprite && sprite.active) {
            sprite.setTexture(mod.textureKey);
          }
        };
        img.src = mod.url;
      }

      this.customShipContainer.add(sprite);
      this.customPartSprites.push(sprite);
      this.customPartMeta.push({
        sprite,
        baseX: mod.offsetX,
        baseY: mod.offsetY,
        baseRot,
        isGun: mod.category === 'guns',
      });
    });

    // Сразу ориентируем контейнер и выставляем позицию
    this.customShipContainer.setPosition(this.shipSprite.x, this.shipSprite.y);
    this.customShipContainer.setRotation(this.shipFacingAngle + Math.PI / 2);
    this.customShipContainer.setAlpha(this.shipSprite.alpha);

    // Скрываем стандартный монолитный корпус и активируем собранный корабль
    this.shipSprite.setVisible(false);
    this.customShipContainer.setVisible(shouldShow);

    // Синхронизируем пламя для всех двигателей (включая второй двигатель)
    this.syncEngineFlames(shouldShow);
  }

  /**
   * Синхронизация спрайта пламени для каждого установленного двигателя (1 язык пламени на двигатель)
   */
  private syncEngineFlames(shouldShow: boolean): void {
    const requiredEngines =
      this.customAssembly && this.customAssembly.engineOffsets.length > 0
        ? this.customAssembly.engineOffsets.length
        : 1;

    while (this.engineFlames.length < requiredEngines) {
      const flame = this.scene.add.sprite(this.shipSprite.x, this.shipSprite.y, 'space_effect_004');
      flame.setOrigin(0.5, 0);
      flame.setDepth(9);
      flame.setVisible(shouldShow);

      this.engineFlames.push(flame);
    }

    while (this.engineFlames.length > requiredEngines) {
      const removed = this.engineFlames.pop();
      if (removed) {
        removed.destroy();
      }
    }
  }

  /**
   * Отрисовка минималистичного круга радиуса поражения корабля в стиле зеленой голограммы
   */
  public drawAttackRangeCircle(): void {
    if (!this.attackRangeCircle) return;
    this.attackRangeCircle.clear();

    const radius = this.getAttackRadius();

    // 1. Заметная, но мягкая изумрудная голографическая заливка области поражения
    this.attackRangeCircle.fillStyle(0x10b981, 0.065);
    this.attackRangeCircle.fillCircle(0, 0, radius);

    // Мягкий внутренний голографический ореол вдоль внутренней кромки зоны
    this.attackRangeCircle.lineStyle(12, 0x34d399, 0.045);
    this.attackRangeCircle.strokeCircle(0, 0, Math.max(10, radius - 6));

    // 2. Мягкое внешнее голографическое свечение по периметру
    this.attackRangeCircle.lineStyle(4, 0x10b981, 0.07);
    this.attackRangeCircle.strokeCircle(0, 0, radius);

    // 3. Тонкая базовая окружность радиуса поражения
    this.attackRangeCircle.lineStyle(1.1, 0x10b981, 0.22);
    this.attackRangeCircle.strokeCircle(0, 0, radius);

    // 4. Четыре аккуратных голографических дуги-акцента по осям
    const arcHalfSpan = Phaser.Math.DegToRad(11);
    this.attackRangeCircle.lineStyle(1.8, 0x34d399, 0.3);
    for (let i = 0; i < 4; i++) {
      const centerAngle = (i * Math.PI) / 2;
      this.attackRangeCircle.beginPath();
      this.attackRangeCircle.arc(0, 0, radius, centerAngle - arcHalfSpan, centerAngle + arcHalfSpan);
      this.attackRangeCircle.strokePath();
    }

    // 5. Минималистичные внутренние риски по 4 основным и 4 диагональным направлениям
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const isCardinal = i % 2 === 0;
      const tickInner = radius - (isCardinal ? 5 : 3);
      const tickOuter = radius + (isCardinal ? 2 : 0);
      this.attackRangeCircle.lineStyle(isCardinal ? 1.4 : 1.0, 0x6ee7b7, isCardinal ? 0.34 : 0.18);
      this.attackRangeCircle.lineBetween(
        Math.cos(angle) * tickInner,
        Math.sin(angle) * tickInner,
        Math.cos(angle) * tickOuter,
        Math.sin(angle) * tickOuter,
      );
    }
  }

  /**
   * Вычисление мировой точки выхлопа сопла первого двигателя (для обратной совместимости)
   */
  public getEngineExhaustPoint(): { x: number; y: number; rearAngle: number } {
    let rearAngle = this.shipFacingAngle + Math.PI;
    let exhaustX = this.shipSprite.x;
    let exhaustY = this.shipSprite.y;

    if (this.customAssembly && this.customAssembly.engineOffsets.length > 0) {
      const enz = this.customAssembly.engineOffsets[0];
      const rot = this.shipFacingAngle + Math.PI / 2;
      exhaustX = this.shipSprite.x + Math.cos(rot) * enz.x - Math.sin(rot) * enz.y;
      exhaustY = this.shipSprite.y + Math.sin(rot) * enz.x + Math.cos(rot) * enz.y;
      rearAngle += (enz.angleOffset * Math.PI) / 180;
    }

    return { x: exhaustX, y: exhaustY, rearAngle };
  }

  /**
   * Вычисление мировых точек выхлопа всех двигателей, установленных на корабль
   */
  public getAllEngineExhaustPoints(): Array<{ x: number; y: number; rearAngle: number }> {
    if (this.customAssembly && this.customAssembly.engineOffsets.length > 0) {
      const containerRot = this.shipFacingAngle + Math.PI / 2;
      const cR = Math.cos(containerRot);
      const sR = Math.sin(containerRot);

      return this.customAssembly.engineOffsets.map((enz) => {
        const exhaustX = this.shipSprite.x + cR * enz.x - sR * enz.y;
        const exhaustY = this.shipSprite.y + sR * enz.x + cR * enz.y;
        const rearAngle = this.shipFacingAngle + Math.PI + (enz.angleOffset * Math.PI) / 180;
        return { x: exhaustX, y: exhaustY, rearAngle };
      });
    }

    return [this.getEngineExhaustPoint()];
  }

  public getMoveDirectionVector(): { dx: number; dy: number; angle: number } {
    let dx = 0;
    let dy = 0;
    if (this.cursors.left.isDown || this.wasd.left.isDown) dx -= 1;
    if (this.cursors.right.isDown || this.wasd.right.isDown) dx += 1;
    if (this.cursors.up.isDown || this.wasd.up.isDown) dy -= 1;
    if (this.cursors.down.isDown || this.wasd.down.isDown) dy += 1;

    if (dx === 0 && dy === 0 && this.isJoystickActive) {
      dx = this.joystickVector.x;
      dy = this.joystickVector.y;
    }

    const angle = dx !== 0 || dy !== 0 ? Math.atan2(dy, dx) : this.lastMoveAngle;
    return { dx: Math.cos(angle), dy: Math.sin(angle), angle };
  }

  public teleportTo(newX: number, newY: number): void {
    this.shipSprite.setPosition(newX, newY);
    this.customShipContainer?.setPosition(newX, newY);
    this.attackRangeCircle?.setPosition(newX, newY);
    this.shieldSprite?.setPosition(newX, newY);
  }

  public tryTriggerDash(particleManager?: ParticleManager): void {
    if (this.dashCooldownTimer > 0 || this.isGameOver || this.isDashing || this.scene.scene.isPaused()) return;

    let dx = 0;
    let dy = 0;

    if (this.cursors.left.isDown || this.wasd.left.isDown) dx -= 1;
    if (this.cursors.right.isDown || this.wasd.right.isDown) dx += 1;
    if (this.cursors.up.isDown || this.wasd.up.isDown) dy -= 1;
    if (this.cursors.down.isDown || this.wasd.down.isDown) dy += 1;

    if (dx === 0 && dy === 0 && this.isJoystickActive) {
      dx = this.joystickVector.x;
      dy = this.joystickVector.y;
    }

    let moveAngle = this.lastMoveAngle;
    if (dx !== 0 || dy !== 0) {
      moveAngle = Math.atan2(dy, dx);
    }

    this.isDashing = true;
    this.dashTimer = DASH_DURATION;
    const dashCdMod = this.installedStats?.dashCooldownMultiplier || 1.0;
    const overdriveCdScale = 1 / (1 + (this.installedStats?.abilityOverdriveBonus || 0));
    this.dashCooldownTimer = DASH_COOLDOWN * this.dashCooldownMultiplier * dashCdMod * overdriveCdScale;
    this.dashMoveAngle = moveAngle;
    this.dashDirX = Math.cos(moveAngle);
    this.dashDirY = Math.sin(moveAngle);

    // Векторное отклонение при форсаже
    const driftSign = Math.random() < 0.5 ? -1 : 1;
    this.dashDriftYaw = driftSign * Phaser.Math.FloatBetween(0.42, 0.72);

    // Неуязвимость во время форсажа
    this.invulnTimer = Math.max(this.invulnTimer, DASH_DURATION + 0.15);

    // Звуковой эффект и сотрясение экрана
    soundFx.playRocketBoost();
    this.scene.cameras.main.shake(170, 0.007);

    // Силовой щит
    this.shieldSprite.setPosition(this.shipSprite.x, this.shipSprite.y);
    this.shieldSprite.setVisible(true);
    this.shieldSprite.setAlpha(0.95);

    // Вспышка сопел двигателей (для всех установленных двигателей)
    if (particleManager) {
      const exhaustPoints = this.getAllEngineExhaustPoints();
      for (const exhaust of exhaustPoints) {
        particleManager.spawnDashBurstFire(exhaust.x, exhaust.y, exhaust.rearAngle);
        particleManager.spawnShipDashTrail(exhaust.x, exhaust.y, exhaust.rearAngle);
      }
    }

    this.emitDashState();

    const gameScene = this.scene as { isMenuMode?: boolean; isMissionWon?: boolean };
    if (this.isShipVisible && !this.isAutopilot && !gameScene.isMenuMode && !gameScene.isMissionWon) {
      track('ability_shift_used', {
        run_id: campaignManager.getRunId(),
      });
    }
  }

  public tryTriggerSuperMode(particleManager?: ParticleManager): void {
    if (this.superCooldownTimer > 0 || this.isSuperMode || this.isGameOver || this.scene.scene.isPaused()) return;

    this.isSuperMode = true;
    const superDurBonus = this.installedStats?.superDurationBonus || 0;
    this.superDurationTimer = SUPER_DURATION + superDurBonus;
    this.superCooldownTimer = 0;

    soundFx.playSuperTransform();
    this.scene.cameras.main.shake(200, 0.008);

    // Лёгкий импульс зума камеры при активации овердрайва
    const gameScene = this.scene as {
      isMenuMode?: boolean;
      isMissionWon?: boolean;
      getTargetCameraZoom?: () => number;
    };
    if (typeof gameScene.getTargetCameraZoom === 'function' && !gameScene.isMenuMode) {
      const baseZoom = gameScene.getTargetCameraZoom();
      this.scene.tweens.killTweensOf(this.scene.cameras.main);
      this.scene.cameras.main.setZoom(baseZoom * 0.96);
      this.scene.tweens.add({
        targets: this.scene.cameras.main,
        zoom: baseZoom,
        duration: 320,
        ease: 'Cubic.easeOut',
      });
    }

    if (particleManager) {
      const exhaustPoints = this.getAllEngineExhaustPoints();
      for (const exhaust of exhaustPoints) {
        particleManager.spawnSuperActivationBurst(exhaust.x, exhaust.y, exhaust.rearAngle);
        particleManager.spawnShipDashTrail(exhaust.x, exhaust.y, exhaust.rearAngle);
      }
    }

    this.emitSuperState();

    if (this.isShipVisible && !this.isAutopilot && !gameScene.isMenuMode && !gameScene.isMissionWon) {
      track('ability_q_used', {
        run_id: campaignManager.getRunId(),
      });
    }
  }

  public exitSuperMode(): void {
    this.isSuperMode = false;
    this.superDurationTimer = 0;
    const superCdMod = this.installedStats?.superCooldownMultiplier || 1.0;
    const overdriveCdScale = 1 / (1 + (this.installedStats?.abilityOverdriveBonus || 0));
    this.superCooldownTimer = SUPER_COOLDOWN * superCdMod * overdriveCdScale;

    this.emitSuperState();
  }

  // Кэш состояния способностей для предотвращения лишних DOM-обновлений каждый кадр
  private lastEmittedDashKey = '';
  private lastEmittedSuperKey = '';

  public emitDashState(force = false): void {
    const dashCdMod = this.installedStats?.dashCooldownMultiplier || 1.0;
    const overdriveCdScale = 1 / (1 + (this.installedStats?.abilityOverdriveBonus || 0));
    const maxCooldown = DASH_COOLDOWN * this.dashCooldownMultiplier * dashCdMod * overdriveCdScale;
    const isReady = this.dashCooldownTimer <= 0;
    const key = `${this.isDashing ? 1 : 0}_${isReady ? 1 : 0}_${Math.round(this.dashCooldownTimer * 10)}_${Math.round(maxCooldown * 10)}`;
    if (!force && key === this.lastEmittedDashKey) return;
    this.lastEmittedDashKey = key;

    window.dispatchEvent(
      new CustomEvent('tank-dash-state', {
        detail: {
          cooldown: this.dashCooldownTimer,
          maxCooldown,
          isReady,
          isDashing: this.isDashing,
        },
      }),
    );
  }

  public emitSuperState(force = false): void {
    const superCdMod = this.installedStats?.superCooldownMultiplier || 1.0;
    const overdriveCdScale = 1 / (1 + (this.installedStats?.abilityOverdriveBonus || 0));
    const superDurBonus = this.installedStats?.superDurationBonus || 0;
    const maxCooldown = SUPER_COOLDOWN * superCdMod * overdriveCdScale;
    const maxDuration = SUPER_DURATION + superDurBonus;
    const isReady = !this.isSuperMode && this.superCooldownTimer <= 0;
    const key = `${this.isSuperMode ? 1 : 0}_${isReady ? 1 : 0}_${Math.round(this.superCooldownTimer * 10)}_${Math.round(this.superDurationTimer * 10)}_${Math.round(maxCooldown * 10)}_${Math.round(maxDuration * 10)}`;
    if (!force && key === this.lastEmittedSuperKey) return;
    this.lastEmittedSuperKey = key;

    window.dispatchEvent(
      new CustomEvent('tank-super-state', {
        detail: {
          cooldown: this.superCooldownTimer,
          maxCooldown,
          duration: this.superDurationTimer,
          maxDuration,
          isReady,
          isActive: this.isSuperMode,
        },
      }),
    );
  }

  public triggerAutopilotDash(moveAngle: number, particleManager?: ParticleManager): void {
    if (this.dashCooldownTimer > 0 || this.isGameOver || this.isDashing || this.scene.scene.isPaused()) return;

    this.isDashing = true;
    this.dashTimer = DASH_DURATION;
    const dashCdMod = this.installedStats?.dashCooldownMultiplier || 1.0;
    const overdriveCdScale = 1 / (1 + (this.installedStats?.abilityOverdriveBonus || 0));
    this.dashCooldownTimer = DASH_COOLDOWN * this.dashCooldownMultiplier * dashCdMod * overdriveCdScale;
    this.dashMoveAngle = moveAngle;
    this.dashDirX = Math.cos(moveAngle);
    this.dashDirY = Math.sin(moveAngle);

    const driftSign = Math.random() < 0.5 ? -1 : 1;
    this.dashDriftYaw = driftSign * Phaser.Math.FloatBetween(0.42, 0.72);
    this.invulnTimer = Math.max(this.invulnTimer, DASH_DURATION + 0.15);

    soundFx.playRocketBoost();

    this.shieldSprite.setPosition(this.shipSprite.x, this.shipSprite.y);
    this.shieldSprite.setVisible(true);
    this.shieldSprite.setAlpha(0.95);

    if (particleManager) {
      const exhaustPoints = this.getAllEngineExhaustPoints();
      for (const exhaust of exhaustPoints) {
        particleManager.spawnDashBurstFire(exhaust.x, exhaust.y, exhaust.rearAngle);
        particleManager.spawnShipDashTrail(exhaust.x, exhaust.y, exhaust.rearAngle);
      }
    }
  }

  public update(
    seconds: number,
    nearestEnemy: EnemyShip | null,
    _atmosphere: AtmosphereManager,
    particleManager: ParticleManager,
    survivalTime: number,
  ): void {
    let isMoving = false;
    let frameTurnDelta = 0;

    if (this.isAutopilot) {
      if (this.isDashing) {
        this.dashTimer -= seconds;
        const progress = 1 - Math.max(0, this.dashTimer / DASH_DURATION);
        const dashSpeed = DASH_SPEED * (this.installedStats?.dashSpeedMultiplier || 1.0) * this.modMoveSpeedMultiplier;
        const currentSpeed = Phaser.Math.Linear(dashSpeed, (PLAYER_SPEED * 1.3) * this.modMoveSpeedMultiplier, progress);

        const sideAngle = this.dashMoveAngle + Math.PI / 2;
        const driftSlip = Math.sin(progress * Math.PI) * 195 * Math.sign(this.dashDriftYaw);

        const moveX = (this.dashDirX * currentSpeed + Math.cos(sideAngle) * driftSlip) * seconds;
        const moveY = (this.dashDirY * currentSpeed + Math.sin(sideAngle) * driftSlip) * seconds;

        this.shipSprite.x += moveX;
        this.shipSprite.y += moveY;

        this.lastMoveAngle = this.dashMoveAngle;
        isMoving = true;

        this.shieldSprite.setPosition(this.shipSprite.x, this.shipSprite.y);
        this.shieldSprite.rotation += 9 * seconds;
        this.shieldSprite.setScale((1.15 + Math.sin(survivalTime * 28) * 0.08) * SHIP_SCALE);

        if (this.dashTimer <= 0) {
          this.isDashing = false;
          this.dashTimer = 0;
          this.shieldSprite.setVisible(false);
        }
      } else {
        let desiredMoveAngle: number;
        if (nearestEnemy && nearestEnemy.sprite && nearestEnemy.sprite.active) {
          const dx = nearestEnemy.sprite.x - this.shipSprite.x;
          const dy = nearestEnemy.sprite.y - this.shipSprite.y;
          const dist = Math.hypot(dx, dy);
          const enemyAngle = Math.atan2(dy, dx);

          // Наведение орудий в сторону врага
          this.aimAngle = enemyAngle;

          // Тактические маневры в космосе
          if (dist > 440) {
            desiredMoveAngle = enemyAngle + Math.sin(survivalTime * 2.6) * 0.35;
          } else if (dist < 190) {
            desiredMoveAngle = enemyAngle + Math.PI + Math.sin(survivalTime * 3.2) * 0.45;
          } else {
            desiredMoveAngle = enemyAngle + Math.PI / 2 + Math.sin(survivalTime * 2.0) * 0.35;
          }

          // Периодический рывок форсажа при автопилоте
          this.autopilotDashTimer += seconds;
          if (this.autopilotDashTimer >= 4.5 && this.dashCooldownTimer <= 0) {
            this.autopilotDashTimer = 0;
            this.triggerAutopilotDash(desiredMoveAngle, particleManager);
          }
        } else {
          // Патрулирование по плавной дуге
          const patrolAngle = survivalTime * 0.7;
          desiredMoveAngle = patrolAngle;
          this.aimAngle = patrolAngle;
        }

        const angleDiff = Phaser.Math.Angle.Wrap(desiredMoveAngle - this.lastMoveAngle);
        this.lastMoveAngle = this.lastMoveAngle + angleDiff * Math.min(1, 4.2 * seconds);

        const currentSpeed = PLAYER_SPEED * this.speedMultiplier * this.modMoveSpeedMultiplier;
        this.shipSprite.x += Math.cos(this.lastMoveAngle) * currentSpeed * seconds;
        this.shipSprite.y += Math.sin(this.lastMoveAngle) * currentSpeed * seconds;
        isMoving = true;

        const targetShipRotation = this.lastMoveAngle - Math.PI / 2;
        const rotDiff = Phaser.Math.Angle.Wrap(targetShipRotation - this.shipSprite.rotation);
        frameTurnDelta = rotDiff;
        this.shipSprite.rotation += rotDiff * Math.min(1, 10 * seconds);
      }
    } else {
      if (this.isInStasis) {
        // В стазис-коконе корабль неподвижен и неуязвим
      } else if (this.isDashing) {
        this.dashTimer -= seconds;
        const progress = 1 - Math.max(0, this.dashTimer / DASH_DURATION);
        const dashSpeed = DASH_SPEED * (this.installedStats?.dashSpeedMultiplier || 1.0) * this.modMoveSpeedMultiplier;
        const currentSpeed = Phaser.Math.Linear(dashSpeed, (PLAYER_SPEED * 1.3) * this.modMoveSpeedMultiplier, progress);

        const sideAngle = this.dashMoveAngle + Math.PI / 2;
        const driftSlip = Math.sin(progress * Math.PI) * 195 * Math.sign(this.dashDriftYaw);

        const moveX = (this.dashDirX * currentSpeed + Math.cos(sideAngle) * driftSlip) * seconds;
        const moveY = (this.dashDirY * currentSpeed + Math.sin(sideAngle) * driftSlip) * seconds;

        this.shipSprite.x += moveX;
        this.shipSprite.y += moveY;

        this.lastMoveAngle = this.dashMoveAngle;
        isMoving = true;

        const targetRotation = this.dashMoveAngle - Math.PI / 2;
        const diff = Phaser.Math.Angle.Wrap(targetRotation - this.shipSprite.rotation);
        frameTurnDelta = diff;
        this.shipSprite.rotation += diff * Math.min(1, 16 * seconds);

        this.shieldSprite.setPosition(this.shipSprite.x, this.shipSprite.y);
        this.shieldSprite.rotation += 9 * seconds;
        this.shieldSprite.setScale((1.15 + Math.sin(survivalTime * 28) * 0.08) * SHIP_SCALE);

        if (this.dashTimer <= 0) {
          this.isDashing = false;
          this.dashTimer = 0;
          this.shieldSprite.setVisible(false);
        }
      } else {
        let dx = 0;
        let dy = 0;

        if (this.cursors.left.isDown || this.wasd.left.isDown) dx -= 1;
        if (this.cursors.right.isDown || this.wasd.right.isDown) dx += 1;
        if (this.cursors.up.isDown || this.wasd.up.isDown) dy -= 1;
        if (this.cursors.down.isDown || this.wasd.down.isDown) dy += 1;

        let inputMagnitude = 1.0;

        if (dx !== 0 || dy !== 0) {
          const kLen = Math.hypot(dx, dy);
          dx /= kLen;
          dy /= kLen;
          inputMagnitude = 1.0;
          isMoving = true;
        } else if (this.isJoystickActive) {
          const jLen = Math.hypot(this.joystickVector.x, this.joystickVector.y);
          if (jLen > 0.05) {
            inputMagnitude = Math.min(1.0, jLen);
            dx = this.joystickVector.x / jLen;
            dy = this.joystickVector.y / jLen;
            isMoving = true;
          }
        }

        if (isMoving) {
          const modSpeedMult = this.installedStats?.speedMultiplier || 1.0;
          const moveX = dx * inputMagnitude * PLAYER_SPEED * this.speedMultiplier * modSpeedMult * this.modMoveSpeedMultiplier * seconds;
          const moveY = dy * inputMagnitude * PLAYER_SPEED * this.speedMultiplier * modSpeedMult * this.modMoveSpeedMultiplier * seconds;

          this.shipSprite.x += moveX;
          this.shipSprite.y += moveY;

          const moveAngle = Math.atan2(dy, dx);
          this.lastMoveAngle = moveAngle;

          // Корпус плавно ориентируется по вектору движения, маневренность зависит от установленных крыльев
          const targetRotation = moveAngle - Math.PI / 2;
          const diff = Phaser.Math.Angle.Wrap(targetRotation - this.shipSprite.rotation);
          const bonusRate = Math.min(8, (this.installedStats?.turnSpeedBonus || 0) * 0.15);
          const turnMultiplier = this.installedStats?.turnSpeedMultiplier || 1.0;
          const turnRate = Math.min(24, (14 + bonusRate) * turnMultiplier);

          // Плавное сглаживание: предотвращает любые рывки и резкие скачки даже при нескольких парах крыльев
          const lerpFactor = 1 - Math.exp(-turnRate * seconds);
          const smoothLerp = Math.min(0.38, Math.max(0.01, lerpFactor));
          frameTurnDelta = diff;
          this.shipSprite.rotation += diff * smoothLerp;

          // Плазменный след двигателей при тактическом улучшении
          if (this.hasFireTrail) {
            this.normalFireTrailTimer += seconds;
            if (this.normalFireTrailTimer >= 0.12) {
              this.normalFireTrailTimer = 0;
              const exhaustPoints = this.getAllEngineExhaustPoints();
              for (const exhaust of exhaustPoints) {
                particleManager.spawnDashFireTrail(
                  exhaust.x,
                  exhaust.y,
                  exhaust.rearAngle,
                  this.shipSprite.rotation,
                );
                if (this.onFireTrailSpawn) {
                  this.onFireTrailSpawn(exhaust.x, exhaust.y);
                }
              }
            }
          }
        }
      }
    }

    // Ограничение перемещения корабля пределами сектора (внутри пояса туманностей)
    this.shipSprite.x = Phaser.Math.Clamp(this.shipSprite.x, 130, MAP_WIDTH - 130);
    this.shipSprite.y = Phaser.Math.Clamp(this.shipSprite.y, 130, MAP_HEIGHT - 130);

    // Плавный squash & stretch при газе вперёд, торможении, форсаже и варпе
    if (this.warpAnimTimer > 0) {
      this.warpAnimTimer = Math.max(0, this.warpAnimTimer - seconds);
    }
    if (this.warpOutTimer > 0) {
      this.warpOutTimer = Math.max(0, this.warpOutTimer - seconds);
    }

    // Импульс деформации при начале движения вперёд и противоположный при остановке
    if (isMoving && !this.wasMoving) {
      this.accelDeformVel += 7.5;
    } else if (!isMoving && this.wasMoving) {
      this.accelDeformVel -= 9.5;
    }
    this.wasMoving = isMoving;

    const targetDeform = this.isDashing ? 0.95 : isMoving ? 0.42 : 0;
    const springStiffness = 150;
    const springDamping = 14;
    const springAccel = (targetDeform - this.accelDeform) * springStiffness - this.accelDeformVel * springDamping;
    this.accelDeformVel += springAccel * seconds;
    this.accelDeform = Phaser.Math.Clamp(this.accelDeform + this.accelDeformVel * seconds, -1.0, 1.15);

    if (this.warpAnimTimer > 0) {
      const t = 1 - this.warpAnimTimer / this.warpAnimDuration;
      const easeOut = 1 - Math.pow(1 - t, 3);
      this.animScaleX = Phaser.Math.Linear(0.35, 1.0, easeOut);
      this.animScaleY = Phaser.Math.Linear(1.55, 1.0, easeOut);
    } else {
      // accelDeform > 0: вытягивание вперёд вдоль движения (scaleY > 1, scaleX < 1)
      // accelDeform < 0: сжатие в противоположную сторону при остановке (scaleY < 1, scaleX > 1)
      const stretchY = this.accelDeform >= 0
        ? 1 + this.accelDeform * 0.16
        : 1 + this.accelDeform * 0.19;
      const stretchX = this.accelDeform >= 0
        ? 1 - this.accelDeform * 0.11
        : 1 - this.accelDeform * 0.15;
      this.animScaleX = Phaser.Math.Clamp(stretchX, 0.82, 1.2);
      this.animScaleY = Phaser.Math.Clamp(stretchY, 0.78, 1.22);
    }

    // Призрачный шлейф корабля при форсаже
    if (this.isDashing && !this.isAutopilot) {
      this.dashAfterimageTimer -= seconds;
      if (this.dashAfterimageTimer <= 0) {
        this.dashAfterimageTimer = 0.045;
        particleManager.spawnShipAfterimage(
          this.shipSprite.x,
          this.shipSprite.y,
          this.shipFacingAngle,
          this.customAssembly,
          'player_ship',
          SHIP_SCALE,
          this.isSuperMode ? 0xfb923c : 0x38bdf8,
          0.36,
        );
      }
    } else {
      this.dashAfterimageTimer = 0;
    }

    // Плавный изгиб (крен) корабля в сторону поворота
    const targetBank = Math.abs(frameTurnDelta) > 0.015
      ? Phaser.Math.Clamp(frameTurnDelta * 1.9, -1, 1)
      : 0;
    const bankLerp = 1 - Math.exp(-(targetBank !== 0 ? 12 : 9) * seconds);
    this.turnBank = Phaser.Math.Linear(this.turnBank, targetBank, bankLerp);
    if (Math.abs(this.turnBank) < 0.004 && targetBank === 0) {
      this.turnBank = 0;
    }
    const bankScaleX = 1 - Math.abs(this.turnBank) * 0.14;

    // Синхронизация кастомного модульного корабля, изгиба при повороте и отдачи орудий
    const shouldShow = this.isShipVisible && !this.isGameOver;
    const containerRot = this.shipFacingAngle + Math.PI / 2;
    if (this.customAssembly && this.customAssembly.modules.length > 0) {
      this.shipSprite.setVisible(false);
      this.customShipContainer.setPosition(this.shipSprite.x, this.shipSprite.y);
      this.customShipContainer.setRotation(containerRot);
      this.customShipContainer.setScale(this.animScaleX * bankScaleX, this.animScaleY);
      this.customShipContainer.setAlpha(this.shipSprite.alpha);
      this.customShipContainer.setVisible(shouldShow);

      if (this.customPartMeta.length > 0) {
        if (this.turnBank !== 0 || this.recoilOffset !== 0) {
          this.partsNeedReset = true;
          const recoilShift = this.recoilOffset * 0.85;
          for (const meta of this.customPartMeta) {
            const yNorm = meta.baseY / 34;
            const bendX = this.turnBank * Math.min(1.6, yNorm * yNorm) * 5.8;
            const bendRot = this.turnBank * Phaser.Math.Clamp(-meta.baseY / 40, -1.35, 1.35) * 0.18;
            const gunRx = meta.isGun ? -Math.sin(meta.baseRot) * recoilShift : 0;
            const gunRy = meta.isGun ? Math.cos(meta.baseRot) * recoilShift : 0;
            meta.sprite.setPosition(meta.baseX + bendX + gunRx, meta.baseY + gunRy);
            meta.sprite.setRotation(meta.baseRot + bendRot);
          }
        } else if (this.partsNeedReset) {
          this.partsNeedReset = false;
          for (const meta of this.customPartMeta) {
            meta.sprite.setPosition(meta.baseX, meta.baseY);
            meta.sprite.setRotation(meta.baseRot);
          }
        }
      }
    } else {
      this.shipSprite.setRotation(this.shipSprite.rotation + this.turnBank * 0.06);
      this.shipSprite.setScale(SHIP_SCALE * this.animScaleX * bankScaleX, SHIP_SCALE * this.animScaleY);
      this.shipSprite.setVisible(shouldShow);
      this.customShipContainer?.setVisible(false);
    }

    // Аура режима овердрайва
    if (this.isSuperMode && shouldShow) {
      this.superAuraGraphics.setVisible(true);
      this.superAuraGraphics.clear();
      const pulse = 1 + Math.sin(survivalTime * 16) * 0.08;
      const auraR = 38 * pulse;
      this.superAuraGraphics.fillStyle(0xf97316, 0.12);
      this.superAuraGraphics.fillCircle(this.shipSprite.x, this.shipSprite.y, auraR);
      this.superAuraGraphics.lineStyle(2.2, 0xfacc15, 0.55);
      this.superAuraGraphics.strokeCircle(this.shipSprite.x, this.shipSprite.y, auraR);
    } else {
      this.superAuraGraphics.setVisible(false);
    }

    // 2. Расчет позиций сопел всех двигателей (1 язык пламени на каждый двигатель)
    const nozzlePoints = this.nozzlePointsPool;
    let nozzleCount = 0;
    const setNozzle = (x: number, y: number, flameRot: number, rearAngle: number) => {
      if (nozzleCount < nozzlePoints.length) {
        const item = nozzlePoints[nozzleCount];
        item.x = x;
        item.y = y;
        item.flameRot = flameRot;
        item.rearAngle = rearAngle;
      } else {
        nozzlePoints.push({ x, y, flameRot, rearAngle });
      }
      nozzleCount++;
    };

    if (this.customAssembly && this.customAssembly.engineOffsets.length > 0) {
      const containerRot = this.shipFacingAngle + Math.PI / 2;
      const cR = Math.cos(containerRot);
      const sR = Math.sin(containerRot);

      for (let i = 0; i < this.customAssembly.engineOffsets.length; i++) {
        const enz = this.customAssembly.engineOffsets[i];
        const enzRad = (enz.angleOffset * Math.PI) / 180;
        const tailBendAngle = -this.turnBank * 0.16;
        const flameRot = this.shipFacingAngle + Math.PI / 2 + enzRad + tailBendAngle;
        const rearAngle = this.shipFacingAngle + Math.PI + enzRad + tailBendAngle;
        const enzYNorm = enz.y / 34;
        const enzBendX = this.turnBank * Math.min(1.6, enzYNorm * enzYNorm) * 5.8;

        const pX = (enz.x + enzBendX) * this.animScaleX * bankScaleX;
        const pY = enz.y * this.animScaleY;

        setNozzle(
          this.shipSprite.x + cR * pX - sR * pY,
          this.shipSprite.y + sR * pX + cR * pY,
          flameRot,
          rearAngle,
        );
      }
    } else {
      const rot = this.shipSprite.rotation;
      const flameRot = rot + Math.PI - this.turnBank * 0.16;
      const rearAngle = this.shipFacingAngle + Math.PI - this.turnBank * 0.16;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);

      const nozzleOffsetY = -34 * SHIP_SCALE * this.animScaleY;
      setNozzle(
        this.shipSprite.x - sinR * nozzleOffsetY,
        this.shipSprite.y + cosR * nozzleOffsetY,
        flameRot,
        rearAngle,
      );
    }
    nozzlePoints.length = nozzleCount;

    if (this.engineFlames.length !== nozzlePoints.length) {
      this.syncEngineFlames(shouldShow);
    }

    // Позиционирование и плавное голографическое вращение круга радиуса поражения корабля
    if (this.attackRangeCircle) {
      this.attackRangeCircle.setPosition(this.shipSprite.x, this.shipSprite.y);
      this.attackRangeCircle.rotation += seconds * 0.1;
    }

    // 3. Эффекты единого пламени сопла и выхлопа каждого двигателя
    if (this.isDashing) {
      const sy = (2.0 + Math.random() * 0.4) * SHIP_SCALE;
      const sx = (1.3 + Math.random() * 0.2) * SHIP_SCALE;

      for (let i = 0; i < nozzlePoints.length; i++) {
        const n = nozzlePoints[i];
        const flame = this.engineFlames[i];
        if (flame) {
          flame.setPosition(n.x, n.y).setRotation(n.flameRot);
          flame.setTexture('space_effect_017').setScale(sx, sy).setAlpha(1.0);
        }
      }

      this.dashFlameTimer += seconds;
      if (this.dashFlameTimer >= 0.02) {
        this.dashFlameTimer = 0;
        for (const n of nozzlePoints) {
          particleManager.spawnShipDashTrail(n.x, n.y, n.rearAngle);
        }
      }
    } else if (this.isSuperMode) {
      const sy = (1.7 + Math.random() * 0.35) * SHIP_SCALE;
      const sx = (1.2 + Math.random() * 0.2) * SHIP_SCALE;

      for (let i = 0; i < nozzlePoints.length; i++) {
        const n = nozzlePoints[i];
        const flame = this.engineFlames[i];
        if (flame) {
          flame.setPosition(n.x, n.y).setRotation(n.flameRot);
          flame.setTexture('space_effect_018').setScale(sx, sy).setAlpha(1.0);
        }
      }

      this.superFlameTimer += seconds;
      if (this.superFlameTimer >= 0.03) {
        this.superFlameTimer = 0;
        for (const n of nozzlePoints) {
          particleManager.spawnShipExhaust(n.x, n.y, n.rearAngle, true);
        }
      }
    } else if (isMoving) {
      const sy = (1.25 + Math.random() * 0.3) * SHIP_SCALE;
      const sx = (1.15 + Math.random() * 0.15) * SHIP_SCALE;

      for (let i = 0; i < nozzlePoints.length; i++) {
        const n = nozzlePoints[i];
        const flame = this.engineFlames[i];
        if (flame) {
          flame.setPosition(n.x, n.y).setRotation(n.flameRot);
          flame.setTexture('space_effect_004').setScale(sx, sy).setAlpha(0.95);
        }
      }

      if (Math.random() < 0.35) {
        for (const n of nozzlePoints) {
          particleManager.spawnShipExhaust(n.x, n.y, n.rearAngle, false);
        }
      }
    } else {
      const sy = (0.72 + Math.sin(survivalTime * 12) * 0.08) * SHIP_SCALE;
      const sx = 0.9 * SHIP_SCALE;

      for (let i = 0; i < nozzlePoints.length; i++) {
        const n = nozzlePoints[i];
        const flame = this.engineFlames[i];
        if (flame) {
          flame.setPosition(n.x, n.y).setRotation(n.flameRot);
          flame.setTexture('space_effect_004').setScale(sx, sy).setAlpha(0.82);
        }
      }
    }

    // Затухание отдачи выстрелов
    if (this.recoilOffset > 0) {
      this.recoilOffset = Math.max(0, this.recoilOffset - 35 * seconds);
    }

    // Таймер отображения накопленного лечения (для плавного всплывающего +HP)
    if (this.healDisplayTimer > 0) {
      this.healDisplayTimer -= seconds;
      if (this.healDisplayTimer <= 0 && this.healDisplayAccum >= 1) {
        const amt = Math.round(this.healDisplayAccum);
        this.healDisplayAccum = 0;
        this.onHealed?.(amt);
      }
    }

    if (this.damageShieldTimer > 0) {
      this.damageShieldTimer = Math.max(0, this.damageShieldTimer - seconds);
    }

    // Щит и плавная пульсация при неуязвимости (спавн, урон, форсаж)
    if (this.invulnTimer > 0) {
      this.wasInvuln = true;
      this.invulnTimer -= seconds;
      const pulseAlpha = this.isDashing
        ? 1.0
        : 0.72 + Math.sin(survivalTime * 22) * 0.25;
      this.shipSprite.setAlpha(pulseAlpha);
      this.customShipContainer?.setAlpha(pulseAlpha);
      for (const flame of this.engineFlames) {
        flame?.setAlpha(pulseAlpha);
      }

      if (this.shieldSprite && shouldShow) {
        this.shieldSprite.setVisible(true);
        this.shieldSprite.setPosition(this.shipSprite.x, this.shipSprite.y);
        if (this.isDashing) {
          this.shieldSprite.clearTint();
          this.shieldSprite.setAlpha(0.92);
        } else if (this.damageShieldTimer > 0) {
          this.shieldSprite.setTint(0xf87171);
          this.shieldSprite.rotation += 5.5 * seconds;
          this.shieldSprite.setScale((1.08 + Math.sin(survivalTime * 24) * 0.08) * SHIP_SCALE);
          this.shieldSprite.setAlpha(0.55 + Math.sin(survivalTime * 24) * 0.25);
        } else {
          this.shieldSprite.setTint(0x38bdf8);
          this.shieldSprite.rotation += 2.6 * seconds;
          this.shieldSprite.setScale((1.12 + Math.sin(survivalTime * 12) * 0.06) * SHIP_SCALE);
          this.shieldSprite.setAlpha(0.45 + Math.sin(survivalTime * 14) * 0.25);
        }
      }
    } else if (this.wasInvuln) {
      this.wasInvuln = false;
      this.shipSprite.setAlpha(1);
      this.customShipContainer?.setAlpha(1);
      for (const flame of this.engineFlames) {
        flame?.setAlpha(1);
      }
      if (!this.isDashing && this.shieldSprite) {
        this.shieldSprite.setVisible(false);
        this.shieldSprite.clearTint();
      }
    }

    // Таймер перезарядки форсажа
    if (this.dashCooldownTimer > 0) {
      const prevCooldown = this.dashCooldownTimer;
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - seconds);
      if (prevCooldown > 0 && this.dashCooldownTimer === 0) {
        soundFx.playDashReady();
      }
    }

    // Таймеры режима перегрузки реактора
    if (this.isSuperMode) {
      this.superDurationTimer = Math.max(0, this.superDurationTimer - seconds);
      if (this.superDurationTimer <= 0) {
        this.exitSuperMode();
      }
    } else if (this.superCooldownTimer > 0) {
      const prevSuperCooldown = this.superCooldownTimer;
      this.superCooldownTimer = Math.max(0, this.superCooldownTimer - seconds);
      if (prevSuperCooldown > 0 && this.superCooldownTimer === 0) {
        soundFx.playSuperReady();
      }
    }

    // Таймер перезарядки импульса самозащиты
    if (this.selfDefensePulseCooldownTimer > 0) {
      this.selfDefensePulseCooldownTimer = Math.max(0, this.selfDefensePulseCooldownTimer - seconds);
    }

    this.emitDashState();
    this.emitSuperState();
  }

  public playWarpIn(particleManager?: ParticleManager): void {
    this.warpAnimTimer = this.warpAnimDuration;
    this.animScaleX = 0.35;
    this.animScaleY = 1.55;
    if (particleManager) {
      particleManager.spawnWarpStreak(this.shipSprite.x, this.shipSprite.y, this.shipFacingAngle, 0x34d399);
    }
  }

  public playWarpOut(particleManager?: ParticleManager): void {
    this.warpOutTimer = 0.45;
    for (const flame of this.engineFlames) {
      flame?.setVisible(false);
    }
    this.attackRangeCircle?.setVisible(false);
    this.shieldSprite?.setVisible(false);
    this.superAuraGraphics?.setVisible(false);

    if (particleManager) {
      particleManager.spawnWarpOutTeleport(this.shipSprite.x, this.shipSprite.y, this.shipFacingAngle);
    }
    for (const sp of this.customPartSprites) {
      sp.setTint(0x67e8f9);
    }
    const target = this.customAssembly && this.customAssembly.modules.length > 0
      ? this.customShipContainer
      : this.shipSprite;
    if (target) {
      this.scene.tweens.add({
        targets: target,
        scaleX: 0.16,
        scaleY: 2.5,
        alpha: 0,
        duration: 360,
        ease: 'Cubic.easeIn',
      });
    }
  }

  public heal(amount: number, immediatePopup = false): number {
    if (amount <= 0 || this.hp <= 0 || this.isGameOver) return 0;
    const prevHp = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const actual = this.hp - prevHp;
    if (actual > 0) {
      if (immediatePopup) {
        this.onHealed?.(Math.max(1, Math.round(actual)));
      } else {
        this.healDisplayAccum += actual;
        if (this.healDisplayTimer <= 0) {
          this.healDisplayTimer = 0.32;
        }
        if (this.healDisplayAccum >= 4) {
          const emitAmt = Math.round(this.healDisplayAccum);
          this.healDisplayAccum = 0;
          this.healDisplayTimer = 0;
          this.onHealed?.(emitAmt);
        }
      }
    }
    return actual;
  }

  public takeDamage(amount: number): boolean {
    if (this.isAutopilot) {
      this.hp = Math.max(this.maxHp * 0.65, this.hp - amount * 0.25);
      this.invulnTimer = 0.45;
      return false;
    }
    if (this.invulnTimer > 0 || this.isDashing || this.isInStasis || this.isRamming) return false;

    const baseReducedDamage = amount * (1 - this.damageReduction) * (1 - this.abilityDamageReduction);
    const netDamage = Math.max(1, baseReducedDamage * (1 - this.modDamageReduction));
    this.hp = Math.max(0, this.hp - netDamage);
    this.invulnTimer = this.installedStats?.invulnDuration ?? PLAYER_INVULN_TIME;
    this.damageShieldTimer = 0.55;
    window.dispatchEvent(new CustomEvent('player-damaged'));

    if (this.hp > 0 && this.hasSelfDefensePulse && this.selfDefensePulseCooldownTimer <= 0) {
      this.selfDefensePulseCooldownTimer = this.selfDefensePulseCooldownDuration;
      this.onSelfDefensePulse?.();
    }

    return this.hp <= 0;
  }

  public setVisible(visible: boolean): void {
    this.shipSprite.setVisible(visible);
    this.isShipVisible = visible;
    const shouldShow = visible && !this.isGameOver;

    if (this.customAssembly && this.customAssembly.modules.length > 0) {
      this.shipSprite.setVisible(false);
      this.customShipContainer?.setVisible(shouldShow);
    } else {
      this.shipSprite.setVisible(shouldShow);
      this.customShipContainer?.setVisible(false);
    }
    for (const flame of this.engineFlames) {
      flame?.setVisible(shouldShow);
    }
    this.attackRangeCircle?.setVisible(shouldShow);
    if (!shouldShow) {
      this.shieldSprite?.setVisible(false);
      this.superAuraGraphics?.setVisible(false);
    }
  }

  public applyUpgrade(upgradeId: string, level = 1): void {
    if (this.appliedUpgrades.has(upgradeId)) return;
    this.appliedUpgrades.add(upgradeId);
    if (upgradeId === 'tracks_turbo') {
      this.speedMultiplier = 1.35;
      this.dashCooldownMultiplier = 0.75;
      this.emitDashState();
    } else if (upgradeId === 'tracks_fire_trail') {
      this.hasFireTrail = true;
    } else if (upgradeId === 'tracks_ram_spikes') {
      this.hasRamSpikes = true;
    } else if (upgradeId === 'tracks_emp_drift') {
      this.hasEmpDrift = true;
    } else if (upgradeId === 'enhanced_targeting') {
      this.attackRadiusMultiplier = 1.0 + getModificationValue('enhanced_targeting', level);
      this.drawAttackRangeCircle();
    } else if (upgradeId === 'reinforced_armor') {
      this.modDamageReduction = getModificationValue('reinforced_armor', level);
    } else if (upgradeId === 'afterburner_thrusters') {
      this.modMoveSpeedMultiplier = 1.0 + getModificationValue('afterburner_thrusters', level);
    } else if (upgradeId === 'nano_kill_repair') {
      this.hasNanoKillRepair = true;
    } else if (upgradeId === 'self_defense_pulse') {
      this.hasSelfDefensePulse = true;
      this.selfDefensePulseCooldownDuration = getModificationValue('self_defense_pulse', level);
    }
  }

  public reset(startX: number, startY: number): void {
    this.isShipVisible = true;
    this.isGameOver = false;
    this.shipSprite.setPosition(startX, startY);
    this.customShipContainer?.setPosition(startX, startY);
    this.customShipContainer?.setRotation(this.shipFacingAngle + Math.PI / 2);
    for (const flame of this.engineFlames) {
      flame?.setPosition(startX, startY);
    }
    this.attackRangeCircle?.setPosition(startX, startY);
    this.shieldSprite?.setPosition(startX, startY);
    this.hp = this.maxHp;
    this.invulnTimer = 3.0; // 3 секунды неуязвимости и активного щита при спавне/рестарте
    this.damageShieldTimer = 0;
    this.warpAnimTimer = 0;
    this.warpOutTimer = 0;
    this.animScaleX = 1.0;
    this.animScaleY = 1.0;
    this.turnBank = 0;
    this.wasMoving = false;
    this.accelDeform = 0;
    this.accelDeformVel = 0;
    this.healDisplayAccum = 0;
    for (const sp of this.customPartSprites) {
      sp.clearTint();
    }
    this.healDisplayTimer = 0;
    this.shipSprite.setAlpha(1);
    this.customShipContainer?.setAlpha(1);
    this.customShipContainer?.setScale(1, 1);
    this.shipSprite.setScale(SHIP_SCALE, SHIP_SCALE);
    this.superAuraGraphics?.setVisible(false);
    this.isGameOver = false;
    this.isDashing = false;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.isSuperMode = false;
    this.superDurationTimer = 0;
    this.superCooldownTimer = 0;
    this.isAutopilot = false;
    this.lastMoveAngle = -Math.PI / 2;
    this.aimAngle = -Math.PI / 2;
    this.shipSprite.rotation = -Math.PI;
    this.setVisible(true);
    this.resetUpgrades();
    this.emitDashState();
    this.emitSuperState();
  }

  public resetUpgrades(): void {
    this.appliedUpgrades.clear();
    this.speedMultiplier = 1.0;
    this.dashCooldownMultiplier = 1.0;
    this.hasFireTrail = false;
    this.hasRamSpikes = false;
    this.hasEmpDrift = false;
    this.normalFireTrailTimer = 0;
    this.attackRadiusMultiplier = 1.0;
    this.modDamageReduction = 0;
    this.modMoveSpeedMultiplier = 1.0;
    this.hasNanoKillRepair = false;
    this.hasSelfDefensePulse = false;
    this.selfDefensePulseCooldownTimer = 0;
    this.selfDefensePulseCooldownDuration = 9.0;
    this.isRamming = false;
    this.isMirrorShieldActive = false;
    this.isInStasis = false;
    this.abilityDamageReduction = 0;
    this.drawAttackRangeCircle();
    this.emitDashState();
  }

  public destroy(): void {
    window.removeEventListener('request-ability-slot', this.abilitySlotRequestListener);
    window.removeEventListener('keydown', this.onWindowShiftListener);
    window.removeEventListener('keydown', this.onWindowCombatModeListener);
    window.removeEventListener('mousedown', this.onWindowMouseDownListener);
    window.removeEventListener('contextmenu', this.onContextMenuListener);
    if (this.onWindowMouseMove) {
      window.removeEventListener('mousemove', this.onWindowMouseMove);
    }
    if (this.onWindowResizeRect) {
      window.removeEventListener('resize', this.onWindowResizeRect);
    }

    this.shipSprite.destroy();
    this.customShipContainer?.destroy();
    this.shieldSprite.destroy();
    this.superAuraGraphics?.destroy();
    for (const flame of this.engineFlames) {
      flame?.destroy();
    }
    this.engineFlames = [];
    this.attackRangeCircle?.destroy();
  }
}

// Экспорт алиаса для обратной совместимости
export { PlayerShip as PlayerTank };
