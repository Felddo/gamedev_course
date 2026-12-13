import Phaser from 'phaser';
import { soundFx } from './audio';
import { ParticleManager } from './ParticleManager';
import { getModificationValue } from './modifications/modificationsData';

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
  public magnetRadiusMultiplier = 1.0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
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

  public spawnXp(x: number, y: number, totalXp: number): void {
    if (totalXp <= 0) return;

    let pieceCount = 1;
    if (totalXp >= 30) {
      pieceCount = 4;
    } else if (totalXp >= 10) {
      pieceCount = 3;
    } else if (totalXp >= 5) {
      pieceCount = 2;
    }

    const baseValue = Math.floor(totalXp / pieceCount);
    let remainder = totalXp % pieceCount;

    for (let i = 0; i < pieceCount; i++) {
      const pieceValue = baseValue + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;

      const offsetX = Phaser.Math.Between(-14, 14);
      const offsetY = Phaser.Math.Between(-14, 14);

      const sprite = this.scene.add.sprite(x + offsetX, y + offsetY, 'xp_triangle_icon');
      sprite.setOrigin(0.5, 0.5);
      sprite.setDepth(15);
      sprite.setBlendMode(Phaser.BlendModes.ADD);

      let baseScale = 0.78;
      if (pieceValue >= 10) baseScale = 1.15;
      else if (pieceValue >= 4) baseScale = 0.95;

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

    if (this.items.length > 220) {
      const removed = this.items.splice(0, this.items.length - 220);
      for (const oldItem of removed) {
        oldItem.sprite.destroy();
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
    const MAGNET_RADIUS = 175 * this.magnetRadiusMultiplier;
    const COLLECT_RADIUS = 32;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];

      if (Math.abs(item.vx) > 0.1 || Math.abs(item.vy) > 0.1) {
        const drag = Math.pow(0.08, seconds);
        item.vx *= drag;
        item.vy *= drag;
        item.x += item.vx * seconds;
        item.y += item.vy * seconds;
      }

      item.pulseTimer += seconds;
      item.sprite.rotation += item.rotationSpeed * seconds;
      const pulse = 1.0 + Math.sin(item.pulseTimer * 4.5) * 0.12;
      item.sprite.setScale(item.baseScale * pulse);
      item.sprite.setAlpha(0.88 + Math.sin(item.pulseTimer * 3.4) * 0.12);

      const dx = playerX - item.x;
      const dy = playerY - item.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= MAGNET_RADIUS || item.isMagnetized) {
        item.isMagnetized = true;
        const pullSpeed = Math.min(1150, Math.max(500, 980 - dist * 1.4));
        const step = pullSpeed * seconds;

        if (dist > 0.001) {
          item.x += (dx / dist) * step;
          item.y += (dy / dist) * step;
        }

        if (particleManager && Math.random() < 0.2) {
          particleManager.spawnXpTrailSpark(item.x, item.y);
        }
      }

      item.sprite.setPosition(item.x, item.y);

      if (dist <= COLLECT_RADIUS) {
        soundFx.playScrapPickup();
        if (particleManager) {
          particleManager.spawnXpPickup(item.x, item.y);
        }
        item.sprite.destroy();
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
      item.sprite.destroy();
    }
    this.items = [];
    if (total > 0) {
      onCollect(total);
    }
  }

  public reset(): void {
    this.resetModifications();
    for (const item of this.items) {
      item.sprite.destroy();
    }
    this.items = [];
  }

  public destroy(): void {
    this.reset();
  }
}
