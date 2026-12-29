import Phaser from 'phaser';
import { soundFx } from './audio';
import { ParticleManager } from './ParticleManager';
import { getModificationValue } from './modifications/modificationsData';

const MAX_ACTIVE_XP_ITEMS = 100;
const MAX_XP_SPRITE_POOL = 120;
const XP_MERGE_RADIUS_SQ = 130 * 130;
const XP_MERGE_VALUE_CAP = 250;

export interface XpPickup {
  sprite: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  isMagnetized: boolean;
  rotationSpeed: number;
  pulseTimer: number;
  baseScale: number;
}

/**
 * Менеджер голубых треугольных кристаллов опыта (XP):
 * - Выпадают из уничтоженных врагов
 * - Притягиваются к кораблю игрока в радиусе магнитного захвата
 * - При сборе начисляют опыт и могут вызвать повышение уровня
 */
export class XpManager {
  private scene: Phaser.Scene;
  private items: XpPickup[] = [];
  private spritePool: Phaser.GameObjects.Sprite[] = [];
  private trailGraphics: Phaser.GameObjects.Graphics;
  private hasDrawnTrails = false;
  public magnetRadiusMultiplier = 1.0;
  private lastPickupSoundAt = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.trailGraphics = this.scene.add.graphics();
    this.trailGraphics.setDepth(14.5);
  }

  private acquireSprite(x: number, y: number): Phaser.GameObjects.Sprite {
    const reused = this.spritePool.pop();
    if (reused && reused.scene) {
      reused.setPosition(x, y);
      reused.setActive(true);
      reused.setVisible(true);
      reused.setRotation(0);
      return reused;
    }
    const sprite = this.scene.add.sprite(x, y, 'xp_triangle_icon');
    sprite.setOrigin(0.5, 0.5);
    sprite.setDepth(15);
    sprite.setBlendMode(Phaser.BlendModes.ADD);
    return sprite;
  }

  private releaseSprite(sprite: Phaser.GameObjects.Sprite): void {
    if (sprite && sprite.scene && this.spritePool.length < MAX_XP_SPRITE_POOL) {
      sprite.setActive(false);
      sprite.setVisible(false);
      this.spritePool.push(sprite);
      return;
    }
    sprite?.destroy();
  }

  private getScaleForValue(pieceValue: number): number {
    if (pieceValue >= 30) return 1.3;
    if (pieceValue >= 14) return 1.15;
    if (pieceValue >= 6) return 1.0;
    return 0.84;
  }

  public applyModification(id: string, level = 1): void {
    if (id === 'magnetic_collector') {
      this.magnetRadiusMultiplier = 1.0 + getModificationValue('magnetic_collector', level);
    }
  }

  public resetModifications(): void {
    this.magnetRadiusMultiplier = 1.0;
  }

  public getItems(): XpPickup[] {
    return this.items;
  }

  public pullToward(cx: number, cy: number, radius: number, force: number, seconds: number): void {
    for (const item of this.items) {
      if (!item.sprite?.active) continue;
      const dx = cx - item.x;
      const dy = cy - item.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8 && dist <= radius) {
        item.x += (dx / dist) * force * seconds;
        item.y += (dy / dist) * force * seconds;
        item.sprite.setPosition(item.x, item.y);
      }
    }
  }

  public spawnXp(x: number, y: number, totalXp: number, maxPieces = 2): void {
    if (totalXp <= 0) return;

    // По умолчанию 1 концентрированный кристалл; дробление допускается только если разрешено maxPieces > 1
    const rawCount = totalXp >= 30 ? 2 : 1;
    const pieceCount = Math.max(1, Math.min(maxPieces, rawCount));

    const baseValue = Math.floor(totalXp / pieceCount);
    let remainder = totalXp % pieceCount;

    for (let i = 0; i < pieceCount; i++) {
      const pieceValue = baseValue + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;

      // Объединяем близкие непритянутые кристаллы опыта для снижения нагрузки на устройство
      let mergedTarget: XpPickup | null = null;
      for (let j = this.items.length - 1; j >= 0; j--) {
        const existing = this.items[j];
        if (existing.isMagnetized || existing.value >= XP_MERGE_VALUE_CAP) continue;
        const dx = existing.x - x;
        const dy = existing.y - y;
        if (dx * dx + dy * dy <= XP_MERGE_RADIUS_SQ) {
          mergedTarget = existing;
          break;
        }
      }

      if (mergedTarget) {
        mergedTarget.value += pieceValue;
        mergedTarget.baseScale = this.getScaleForValue(mergedTarget.value);
        mergedTarget.sprite.setScale(mergedTarget.baseScale);
        continue;
      }

      const offsetX = Phaser.Math.Between(-14, 14);
      const offsetY = Phaser.Math.Between(-14, 14);

      const sprite = this.acquireSprite(x + offsetX, y + offsetY);
      const baseScale = this.getScaleForValue(pieceValue);
      sprite.setScale(baseScale);

      const burstAngle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const burstSpeed = Phaser.Math.Between(50, 125);
      const vx = Math.cos(burstAngle) * burstSpeed;
      const vy = Math.sin(burstAngle) * burstSpeed;

      this.items.push({
        sprite,
        x: x + offsetX,
        y: y + offsetY,
        vx,
        vy,
        value: pieceValue,
        isMagnetized: false,
        rotationSpeed: Phaser.Math.FloatBetween(-2.4, 2.4),
        pulseTimer: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseScale,
      });
    }

    if (this.items.length > MAX_ACTIVE_XP_ITEMS) {
      const excessCount = this.items.length - MAX_ACTIVE_XP_ITEMS;
      const removed = this.items.splice(0, excessCount);
      const sink = this.items[0];
      for (const oldItem of removed) {
        if (sink) {
          sink.value += oldItem.value;
          sink.baseScale = this.getScaleForValue(sink.value);
        }
        this.releaseSprite(oldItem.sprite);
      }
    }
  }

  public update(
    seconds: number,
    playerX: number,
    playerY: number,
    onCollect: (value: number) => void,
    particleManager?: ParticleManager,
  ): void {
    const MAGNET_RADIUS = 145 * this.magnetRadiusMultiplier;
    const MAGNET_RADIUS_SQ = MAGNET_RADIUS * MAGNET_RADIUS;
    const COLLECT_RADIUS = 30;
    const COLLECT_RADIUS_SQ = COLLECT_RADIUS * COLLECT_RADIUS;
    if (this.hasDrawnTrails) {
      this.trailGraphics.clear();
      this.hasDrawnTrails = false;
    }

    const view = this.scene.cameras.main?.worldView;
    const vLeft = view ? view.x - 60 : -Infinity;
    const vRight = view ? view.right + 60 : Infinity;
    const vTop = view ? view.y - 60 : -Infinity;
    const vBottom = view ? view.bottom + 60 : Infinity;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      const prevX = item.x;
      const prevY = item.y;

      if (Math.abs(item.vx) > 0.1 || Math.abs(item.vy) > 0.1) {
        const drag = Math.pow(0.08, seconds);
        item.vx *= drag;
        item.vy *= drag;
        item.x += item.vx * seconds;
        item.y += item.vy * seconds;
      }

      const isVisible =
        item.x >= vLeft && item.x <= vRight && item.y >= vTop && item.y <= vBottom;
      if (isVisible) {
        item.sprite.rotation += item.rotationSpeed * seconds;
        item.pulseTimer += seconds * 4.8;
        item.sprite.setScale(item.baseScale * (1 + Math.sin(item.pulseTimer) * 0.11));
      }

      const dx = playerX - item.x;
      const dy = playerY - item.y;
      let distSq = dx * dx + dy * dy;

      if (item.isMagnetized || distSq <= MAGNET_RADIUS_SQ) {
        item.isMagnetized = true;
        const dist = Math.sqrt(distSq);
        const pullSpeed = Math.min(1150, Math.max(500, 980 - dist * 1.4));
        const step = pullSpeed * seconds;

        if (dist > 0.001) {
          item.x += (dx / dist) * step;
          item.y += (dy / dist) * step;
          const ndx = playerX - item.x;
          const ndy = playerY - item.y;
          distSq = ndx * ndx + ndy * ndy;
        }

        if (isVisible) {
          const tailX = item.x - (item.x - prevX) * 2.2;
          const tailY = item.y - (item.y - prevY) * 2.2;
          this.hasDrawnTrails = true;
          this.trailGraphics.lineStyle(2.4 * item.baseScale, 0x38bdf8, 0.52);
          this.trailGraphics.lineBetween(tailX, tailY, item.x, item.y);
        }
      }

      item.sprite.setPosition(item.x, item.y);

      if (distSq <= COLLECT_RADIUS_SQ) {
        const now = this.scene.time?.now ?? performance.now();
        if (now - this.lastPickupSoundAt >= 65) {
          this.lastPickupSoundAt = now;
          soundFx.playScrapPickup();
        }
        if (particleManager) {
          particleManager.spawnXpPickup(item.x, item.y);
        }
        this.releaseSprite(item.sprite);
        this.items.splice(i, 1);
        onCollect(item.value);
      }
    }
  }

  public magnetizeAll(): void {
    for (const item of this.items) {
      item.isMagnetized = true;
    }
  }

  public collectAll(_playerX: number, _playerY: number, onCollect: (value: number) => void): void {
    let total = 0;
    for (const item of this.items) {
      total += item.value;
      this.releaseSprite(item.sprite);
    }
    this.items = [];
    if (total > 0) {
      onCollect(total);
    }
  }

  public reset(): void {
    this.resetModifications();
    this.trailGraphics?.clear();
    this.hasDrawnTrails = false;
    for (const item of this.items) {
      this.releaseSprite(item.sprite);
    }
    this.items = [];
  }

  public destroy(): void {
    this.reset();
    for (const s of this.spritePool) {
      s.destroy();
    }
    this.spritePool = [];
    this.trailGraphics?.destroy();
  }
}
