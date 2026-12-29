import Phaser from 'phaser';
import { soundFx } from './audio';
import { ParticleManager } from './ParticleManager';
import { ScrapPickup } from './types';
import { getModificationValue } from './modifications/modificationsData';

const MAX_ACTIVE_SCRAP_ITEMS = 100;
const MAX_SCRAP_SPRITE_POOL = 120;
const SCRAP_MERGE_RADIUS_SQ = 65 * 65;
const SCRAP_MERGE_VALUE_CAP = 250;

/**
 * Менеджер единственной валюты «Металлолом» (Scrap Metal):
 * - Выпадение янтарных металлических фрагментов металлолома из уничтоженных врагов
 * - Магнитный захват и притягивание металлолома к кораблю игрока при сближении
 * - Звуковая и визуальная обратная связь при сборе
 * - Автосбор оставшегося на карте металлолома при победе в миссии
 */
export class ScrapManager {
  private scene: Phaser.Scene;
  private items: ScrapPickup[] = [];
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
    const sprite = this.scene.add.sprite(x, y, 'scrap_metal_icon');
    sprite.setOrigin(0.5, 0.5);
    sprite.setDepth(15);
    sprite.setBlendMode(Phaser.BlendModes.ADD);
    return sprite;
  }

  private releaseSprite(sprite: Phaser.GameObjects.Sprite): void {
    if (sprite && sprite.scene && this.spritePool.length < MAX_SCRAP_SPRITE_POOL) {
      sprite.setActive(false);
      sprite.setVisible(false);
      this.spritePool.push(sprite);
      return;
    }
    sprite?.destroy();
  }

  private getScaleForValue(pieceValue: number): number {
    if (pieceValue >= 30) return 1.32;
    if (pieceValue >= 12) return 1.14;
    if (pieceValue >= 5) return 0.98;
    return 0.86;
  }

  public applyModification(id: string, level = 1): void {
    if (id === 'magnetic_collector') {
      this.magnetRadiusMultiplier = 1.0 + getModificationValue('magnetic_collector', level);
    }
  }

  public resetModifications(): void {
    this.magnetRadiusMultiplier = 1.0;
  }

  public getItems(): ScrapPickup[] {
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

  /**
   * Спавн металлических фрагментов металлолома в координатах гибели вражеского судна
   */
  public spawnScrap(x: number, y: number, totalAmount: number, maxPieces = 3): void {
    if (totalAmount <= 0) return;

    // Разбиваем общее количество на 1-2 (или до 3 для босса) визуальных фрагмента без лишнего спама спрайтов
    let pieceCount = 1;
    if (totalAmount >= 30) {
      pieceCount = 3;
    } else if (totalAmount >= 10) {
      pieceCount = 2;
    }
    pieceCount = Math.max(1, Math.min(maxPieces, pieceCount));

    const basePieceValue = Math.floor(totalAmount / pieceCount);
    let remainder = totalAmount % pieceCount;

    for (let i = 0; i < pieceCount; i++) {
      const pieceValue = basePieceValue + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;

      // При скоплении предметов на карте объединяем ближайшие непритянутые фрагменты без потери лома
      if (this.items.length >= 20) {
        let mergedTarget: ScrapPickup | null = null;
        for (let j = this.items.length - 1; j >= 0; j--) {
          const existing = this.items[j];
          if (existing.isMagnetized || existing.value >= SCRAP_MERGE_VALUE_CAP) continue;
          const dx = existing.x - x;
          const dy = existing.y - y;
          if (dx * dx + dy * dy <= SCRAP_MERGE_RADIUS_SQ) {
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
      }

      const offsetX = Phaser.Math.Between(-12, 12);
      const offsetY = Phaser.Math.Between(-12, 12);

      const sprite = this.acquireSprite(x + offsetX, y + offsetY);
      const baseScale = this.getScaleForValue(pieceValue);
      sprite.setScale(baseScale);

      // Стартовый импульс разлета металлолома при взрыве
      const burstAngle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const burstSpeed = Phaser.Math.Between(45, 120);
      const vx = Math.cos(burstAngle) * burstSpeed;
      const vy = Math.sin(burstAngle) * burstSpeed;

      this.items.push({
        sprite,
        x: x + offsetX,
        y: y + offsetY,
        prevX: x + offsetX,
        prevY: y + offsetY,
        vx,
        vy,
        value: pieceValue,
        isMagnetized: false,
        rotationSpeed: Phaser.Math.FloatBetween(-2.8, 2.8),
        pulseTimer: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseScale,
      });
    }

    // Защита от переполнения без потери накопленного металлолома
    if (this.items.length > MAX_ACTIVE_SCRAP_ITEMS) {
      const removed = this.items.splice(0, this.items.length - MAX_ACTIVE_SCRAP_ITEMS);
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

  /**
   * Обновление состояния металлолома: разлет, вращение, притяжение к кораблю и сбор
   */
  public update(
    seconds: number,
    playerX: number,
    playerY: number,
    onCollect: (value: number) => void,
    particleManager?: ParticleManager,
  ): void {
    const MAGNET_RADIUS = 135 * this.magnetRadiusMultiplier;
    const MAGNET_RADIUS_SQ = MAGNET_RADIUS * MAGNET_RADIUS;
    const COLLECT_RADIUS = 28;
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

      // 1. Плавное затухание импульса разлета
      if (Math.abs(item.vx) > 0.1 || Math.abs(item.vy) > 0.1) {
        const drag = Math.pow(0.08, seconds);
        item.vx *= drag;
        item.vy *= drag;
        item.x += item.vx * seconds;
        item.y += item.vy * seconds;
      }

      // 2. Вращение и лёгкая пульсация фрагмента (только для видимых на экране)
      const isVisible =
        item.x >= vLeft && item.x <= vRight && item.y >= vTop && item.y <= vBottom;
      if (isVisible) {
        item.sprite.rotation += item.rotationSpeed * seconds;
        item.pulseTimer += seconds * 4.2;
        item.sprite.setScale(item.baseScale * (1 + Math.sin(item.pulseTimer) * 0.1));
      }

      // 3. Дистанция до корабля игрока
      const dx = playerX - item.x;
      const dy = playerY - item.y;
      let distSq = dx * dx + dy * dy;

      // 4. Магнитное притягивание к кораблю игрока + светящийся шлейф
      if (item.isMagnetized || distSq <= MAGNET_RADIUS_SQ) {
        item.isMagnetized = true;
        const dist = Math.sqrt(distSq);

        const pullSpeed = Math.min(1100, Math.max(480, 960 - dist * 1.5));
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
          this.trailGraphics.lineStyle(2.4 * item.baseScale, 0xf59e0b, 0.52);
          this.trailGraphics.lineBetween(tailX, tailY, item.x, item.y);
        }
      }

      item.prevX = prevX;
      item.prevY = prevY;
      item.sprite.setPosition(item.x, item.y);

      // 5. Момент подбора металлолома кораблем
      if (distSq <= COLLECT_RADIUS_SQ) {
        const now = this.scene.time?.now ?? performance.now();
        if (now - this.lastPickupSoundAt >= 65) {
          this.lastPickupSoundAt = now;
          soundFx.playScrapPickup();
        }
        if (particleManager) {
          particleManager.spawnScrapPickup(item.x, item.y, item.value);
        }
        onCollect(item.value);

        this.releaseSprite(item.sprite);
        this.items.splice(i, 1);
      }
    }
  }

  public magnetizeAll(): void {
    for (const item of this.items) {
      item.isMagnetized = true;
    }
  }

  /**
   * Автоматический сбор всех оставшихся на карте фрагментов при победе в миссии,
   * чтобы добыча игрока не терялась перед показом экрана победы.
   */
  public collectAll(_playerX: number, _playerY: number, onCollect: (value: number) => void): void {
    for (const item of this.items) {
      onCollect(item.value);
      this.releaseSprite(item.sprite);
    }
    this.items = [];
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
