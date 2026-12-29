import Phaser from 'phaser';
import { soundFx } from './audio';
import {
  BLASTER_DAMAGE,
  PLAYER_ATTACK_RADIUS,
  MAP_WIDTH,
  MAP_HEIGHT,
  GAME_PHASES,
  PhaseInfo,
  REGULAR_ENEMY_DEFS,
  RegularEnemyDef,
  ENEMY_BULLET_LIFETIME,
  ENEMY_FRIGATE_SHOOT_RANGE,
  ENEMY_DESTROYER_SHOOT_RANGE,
} from './constants';
export type { RegularEnemyDef };
export { REGULAR_ENEMY_DEFS };
import { EnemyShip, EnemyBullet, Meteor } from './types';
import { PlayerShip } from './PlayerShip';
import { WeaponSystem } from './WeaponSystem';
import { ParticleManager } from './ParticleManager';
import { CampaignMission, MissionBossConfig } from './campaign/types';
import { BossController, BossBridge, BossSummonType } from './BossController';

interface GravityWell {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  pullForce: number;
  color: number;
}

/**
 * Менеджер вражеских космических кораблей:
 * волны спавна, перехват корабля игрока, стрельба плазменными зарядами,
 * поддержка боссов кампании и расчет попаданий/столкновений в открытом космосе.
 */
export class EnemyManager {
  private scene: Phaser.Scene;
  private enemies: EnemyShip[] = [];
  private enemyBullets: EnemyBullet[] = [];
  private enemyBulletPool: Phaser.GameObjects.Sprite[] = [];
  private enemyThrusterPool: Phaser.GameObjects.Sprite[] = [];
  private activeEnemyThrusters: Phaser.GameObjects.Sprite[] = [];
  private gravityWells: GravityWell[] = [];
  private gravityGraphics: Phaser.GameObjects.Graphics | null = null;
  private hasGravityDrawn = false;
  private thrusterGraphics: Phaser.GameObjects.Graphics | null = null;
  private hasThrusterFxDrawn = false;
  private interceptZaps: Array<{ x1: number; y1: number; x2: number; y2: number; life: number }> = [];
  private bossController: BossController;
  private spawnTimer = 0;
  private currentSpawnInterval = 0.1;
  private currentPhase = 1;

  // Интеграция с системой кампании
  private currentMission: CampaignMission | null = null;
  private isSpawningStopped = false;
  private bossSpawned = false;
  private activeBoss: EnemyShip | null = null;
  private totalRegularToSpawn = 0;
  private spawnedRegularCount = 0;

  public onBossSpawned?: (boss: EnemyShip) => void;
  public onBossDestroyed?: (boss: EnemyShip) => void;
  public onHitStopRequested?: (duration: number) => void;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.gravityGraphics = this.scene.add.graphics();
    this.gravityGraphics.setDepth(5.4);
    this.thrusterGraphics = this.scene.add.graphics();
    this.thrusterGraphics.setDepth(6.5);
    this.bossController = new BossController(scene);
  }

  public setMission(mission: CampaignMission): void {
    this.currentMission = mission;
    this.isSpawningStopped = false;
    this.bossSpawned = false;
    this.activeBoss = null;
    const totalEnemies =
      mission.targetKills ??
      Math.round((15 + ((mission.sector - 1) * 5 + (mission.mission - 1)) * 5) * 1.5);
    this.totalRegularToSpawn = mission.isBoss ? Math.max(0, totalEnemies - 1) : totalEnemies;
    this.spawnedRegularCount = 0;
  }

  public getMissionTotalEnemies(): number {
    if (!this.currentMission) return 0;
    return this.totalRegularToSpawn + (this.currentMission.isBoss ? 1 : 0);
  }

  public getRegularEnemiesTotal(): number {
    return this.totalRegularToSpawn;
  }

  public isBossSpawned(): boolean {
    return this.bossSpawned;
  }

  public areAllMissionEnemiesSpawned(): boolean {
    if (!this.currentMission) return false;
    if (this.currentMission.isBoss) {
      return this.spawnedRegularCount >= this.totalRegularToSpawn && this.bossSpawned;
    }
    return this.spawnedRegularCount >= this.totalRegularToSpawn;
  }

  public getCurrentMission(): CampaignMission | null {
    return this.currentMission;
  }

  public stopSpawning(): void {
    this.isSpawningStopped = true;
  }

  private acquireEnemyBulletSprite(x: number, y: number): Phaser.GameObjects.Sprite {
    const reused = this.enemyBulletPool.pop();
    if (reused && reused.scene) {
      reused.setPosition(x, y);
      reused.setActive(true);
      reused.setVisible(true);
      reused.setAlpha(1);
      reused.clearTint();
      return reused;
    }
    return this.scene.add.sprite(x, y, 'enemy_bullet_red');
  }

  private releaseEnemyBulletSprite(sprite: Phaser.GameObjects.Sprite | undefined): void {
    if (sprite && sprite.scene && this.enemyBulletPool.length < 160) {
      sprite.setActive(false);
      sprite.setVisible(false);
      this.enemyBulletPool.push(sprite);
      return;
    }
    sprite?.destroy();
  }

  private acquireEnemyThrusterSprite(): Phaser.GameObjects.Sprite {
    const reused = this.enemyThrusterPool.pop();
    if (reused && reused.scene) {
      reused.setActive(true);
      reused.setVisible(true);
      return reused;
    }
    const created = this.scene.add.sprite(0, 0, 'enemy_thruster_flame');
    created.setOrigin(0.14, 0.5);
    created.setDepth(6.5);
    created.setAlpha(0.88);
    return created;
  }

  private releaseUnusedEnemyThrusters(keepCount: number): void {
    while (this.activeEnemyThrusters.length > keepCount) {
      const sprite = this.activeEnemyThrusters.pop();
      if (!sprite) continue;
      if (sprite.scene && this.enemyThrusterPool.length < 96) {
        sprite.setActive(false);
        sprite.setVisible(false);
        this.enemyThrusterPool.push(sprite);
      } else {
        sprite.destroy();
      }
    }
  }

  public clearActiveThreats(): void {
    // 1. Уничтожаем все летящие вражеские снаряды
    for (const bullet of this.enemyBullets) {
      this.releaseEnemyBulletSprite(bullet.sprite);
    }
    this.enemyBullets = [];
    this.gravityWells = [];
    if (this.hasGravityDrawn) {
      this.gravityGraphics?.clear();
      this.hasGravityDrawn = false;
    }
    if (this.hasThrusterFxDrawn) {
      this.thrusterGraphics?.clear();
      this.hasThrusterFxDrawn = false;
    }
    this.releaseUnusedEnemyThrusters(0);

    // 2. Оставшиеся рядовые враги прекращают атаку и деактивируются
    for (const enemy of this.enemies) {
      if (enemy.sprite && enemy.sprite.active) {
        this.scene.tweens.add({
          targets: enemy.sprite,
          alpha: 0,
          scale: 0.1,
          duration: 400,
          onComplete: () => {
            this.destroyEnemySprites(enemy);
          },
        });
      }
    }
    this.enemies = [];
    this.gravityWells = [];
    this.gravityGraphics?.clear();
    this.activeBoss = null;
    this.bossController.reset();
  }

  public getActiveBoss(): EnemyShip | null {
    return this.activeBoss;
  }

  public getEnemies(): EnemyShip[] {
    return this.enemies;
  }

  public getCurrentPhaseInfo(): PhaseInfo {
    return GAME_PHASES.find((p) => p.number === this.currentPhase) || GAME_PHASES[0];
  }

  public setPhase(phase: number): void {
    const prevPhase = this.getCurrentPhaseInfo();
    this.currentPhase = phase;
    const newPhase = this.getCurrentPhaseInfo();

    if (
      prevPhase &&
      newPhase &&
      prevPhase.healthMultiplier > 0 &&
      newPhase.healthMultiplier !== prevPhase.healthMultiplier
    ) {
      const ratio = newPhase.healthMultiplier / prevPhase.healthMultiplier;
      for (const enemy of this.enemies) {
        enemy.maxHp = Math.max(1, Math.round(enemy.maxHp * ratio));
        enemy.hp = Math.max(1, Math.min(enemy.maxHp, Math.round(enemy.hp * ratio)));
      }
    }
  }

  public reset(): void {
    for (const enemy of this.enemies) {
      this.destroyEnemySprites(enemy);
    }
    this.enemies = [];

    for (const bullet of this.enemyBullets) {
      this.releaseEnemyBulletSprite(bullet.sprite);
    }
    this.enemyBullets = [];
    this.gravityWells = [];
    if (this.hasGravityDrawn) {
      this.gravityGraphics?.clear();
      this.hasGravityDrawn = false;
    }
    if (this.hasThrusterFxDrawn) {
      this.thrusterGraphics?.clear();
      this.hasThrusterFxDrawn = false;
    }
    this.releaseUnusedEnemyThrusters(0);
    this.interceptZaps = [];

    this.spawnTimer = 0;
    this.currentSpawnInterval = 0.1;
    this.currentPhase = 1;
    this.isSpawningStopped = false;
    this.bossSpawned = false;
    this.activeBoss = null;
    this.totalRegularToSpawn = 0;
    this.spawnedRegularCount = 0;
    this.bossController.reset();
  }

  private destroyEnemySprites(enemy: EnemyShip): void {
    enemy.sprite.destroy();
  }

  public findNearestEnemy(playerX: number, playerY: number, maxRange = PLAYER_ATTACK_RADIUS): EnemyShip | null {
    let nearest: EnemyShip | null = null;
    let minDistSq = maxRange * maxRange;

    for (const enemy of this.enemies) {
      if (!enemy.sprite || !enemy.sprite.active || enemy.hp <= 0) {
        continue;
      }
      const dx = enemy.sprite.x - playerX;
      const dy = enemy.sprite.y - playerY;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDistSq) {
        minDistSq = distSq;
        nearest = enemy;
      }
    }

    return nearest;
  }

  public handleSpawning(
    seconds: number,
    survivalTime: number,
    cam: Phaser.Cameras.Scene2D.Camera,
    _killsCount = 0,
  ): void {
    if (this.isSpawningStopped) return;

    // 1. Босс появляется только после уничтожения всех обычных врагов миссии
    if (
      this.currentMission?.isBoss &&
      !this.bossSpawned &&
      this.currentMission.bossConfig &&
      this.spawnedRegularCount >= this.totalRegularToSpawn &&
      this.enemies.length === 0
    ) {
      this.spawnBoss(cam, this.currentMission.bossConfig);
      this.bossSpawned = true;
    }

    // 2. Постепенный спавн фиксированного числа рядовых вражеских звеньев
    if (this.currentMission && this.spawnedRegularCount >= this.totalRegularToSpawn) {
      return;
    }

    this.spawnTimer += seconds;
    let spawnIntensity = 1.0;
    if (this.currentMission) {
      spawnIntensity = Math.max(0.1, this.currentMission.enemyConfig.spawnIntensity);
      this.currentSpawnInterval = Math.max(
        0.25,
        (0.58 - Math.min(60, survivalTime) * 0.0025) / Math.max(0.55, Math.sqrt(spawnIntensity)),
      );
      if (this.spawnTimer >= this.currentSpawnInterval) {
        this.spawnTimer = Math.min(this.spawnTimer - this.currentSpawnInterval, this.currentSpawnInterval * 0.5);
        const remaining = this.totalRegularToSpawn - this.spawnedRegularCount;
        const minBatch = this.currentMission.sector >= 2 ? 2 : 1;
        const maxBatch = this.currentMission.sector >= 3 ? 4 : 3;
        const batchCount = Math.min(remaining, Phaser.Math.Between(minBatch, maxBatch));
        for (let i = 0; i < batchCount; i++) {
          this.spawnRandomEnemy(cam);
          this.spawnedRegularCount += 1;
        }
      }
    } else {
      const phaseInfo = this.getCurrentPhaseInfo();
      spawnIntensity = Math.max(0.05, phaseInfo.spawnIntensity || 1.0);
      this.currentSpawnInterval = Math.max(0.05, (0.4 - survivalTime * 0.005) / spawnIntensity);
      while (this.spawnTimer >= this.currentSpawnInterval) {
        this.spawnTimer -= this.currentSpawnInterval;
        this.spawnRandomEnemy(cam);
      }
    }
  }

  public spawnBoss(cam: Phaser.Cameras.Scene2D.Camera, bossConfig: MissionBossConfig): void {
    const viewLeft = cam.worldView.x;
    const viewTop = cam.worldView.y;
    const viewRight = cam.worldView.right;
    const viewBottom = cam.worldView.bottom;

    const edge = Phaser.Math.Between(0, 3);
    const offset = 120;
    let x = 0;
    let y = 0;

    switch (edge) {
      case 0:
        x = Phaser.Math.Between(viewLeft + 50, viewRight - 50);
        y = viewTop - offset;
        break;
      case 1:
        x = Phaser.Math.Between(viewLeft + 50, viewRight - 50);
        y = viewBottom + offset;
        break;
      case 2:
        x = viewLeft - offset;
        y = Phaser.Math.Between(viewTop + 50, viewBottom - 50);
        break;
      case 3:
        x = viewRight + offset;
        y = Phaser.Math.Between(viewTop + 50, viewBottom - 50);
        break;
    }

    const textureKey = bossConfig.texture || 'boss_rocket_001';
    const sprite = this.scene.add.sprite(x, y, textureKey);
    sprite.setOrigin(0.5, 0.5);
    sprite.setScale(bossConfig.scale);
    if (bossConfig.tint) {
      sprite.setTint(bossConfig.tint);
    }
    sprite.setDepth(9);

    const bossEnemy: EnemyShip = {
      type: 'boss',
      sprite,
      hp: bossConfig.hp,
      maxHp: bossConfig.hp,
      speed: bossConfig.speed,
      scoreValue: 3000,
      radius: Math.round(54 * (bossConfig.scale / 0.95)),
      collisionDamage: 35,
      isHitFlash: 0,
      isInvulnerable: false,
      isBoss: true,
      bossPhase: 1,
      baseTint: bossConfig.tint,
      bossName: bossConfig.name,
      shootCooldown: bossConfig.shootCooldown,
      shootTimer: 0.5,
      secondaryCooldown: bossConfig.rapidCooldown,
      secondaryShootTimer: bossConfig.rapidCooldown ? 0.3 : undefined,
      animPhase: 0,
      spreadCount: bossConfig.spreadCount,
      shootPattern: bossConfig.pattern || 'spread',
      bulletSpeed: bossConfig.bulletSpeed,
      bulletDamage: bossConfig.bulletDamage,
    };

    this.activeBoss = bossEnemy;
    this.enemies.push(bossEnemy);
    this.bossController.initBoss(bossEnemy);

    soundFx.playPhaseNotification(2);
    this.scene.cameras.main.shake(450, 0.02);

    if (this.onBossSpawned) {
      this.onBossSpawned(bossEnemy);
    }
  }

  private spawnRandomEnemy(cam: Phaser.Cameras.Scene2D.Camera): void {
    const viewLeft = cam.worldView.x;
    const viewTop = cam.worldView.y;
    const viewRight = cam.worldView.right;
    const viewBottom = cam.worldView.bottom;

    const edge = Phaser.Math.Between(0, 3);
    const offset = 75;
    let x = 0;
    let y = 0;

    switch (edge) {
      case 0:
        x = Phaser.Math.Between(viewLeft - 30, viewRight + 30);
        y = viewTop - offset;
        break;
      case 1:
        x = Phaser.Math.Between(viewLeft - 30, viewRight + 30);
        y = viewBottom + offset;
        break;
      case 2:
        x = viewLeft - offset;
        y = Phaser.Math.Between(viewTop - 30, viewBottom + 30);
        break;
      case 3:
        x = viewRight + offset;
        y = Phaser.Math.Between(viewTop - 30, viewBottom + 30);
        break;
    }

    if (this.currentMission) {
      const cfg = this.currentMission.enemyConfig;
      const s = cfg.scoutRatio ?? 0;
      const i = cfg.interceptorRatio ?? 0;
      const a = cfg.assaultRatio ?? 0;
      const f = cfg.frigateRatio ?? 0;
      const d = cfg.destroyerRatio ?? 0;

      const total = s + i + a + f + d;
      const roll = Math.random() * (total > 0 ? total : 1);

      let threshold = 0;
      if (roll < (threshold += s)) {
        this.spawnEnemyByType('scout', x, y);
      } else if (roll < (threshold += i)) {
        this.spawnEnemyByType('interceptor', x, y);
      } else if (roll < (threshold += a)) {
        this.spawnEnemyByType('assault', x, y);
      } else if (roll < (threshold += f)) {
        this.spawnEnemyByType('frigate', x, y);
      } else {
        this.spawnEnemyByType('destroyer', x, y);
      }
      return;
    }

    // Режим бесконечной игры / фаз
    const phaseInfo = this.getCurrentPhaseInfo();
    const phase = phaseInfo.number;
    const roll = Math.random();

    if (phase >= 4) {
      if (roll < 0.20) this.spawnEnemyByType('destroyer', x, y);
      else if (roll < 0.45) this.spawnEnemyByType('frigate', x, y);
      else if (roll < 0.65) this.spawnEnemyByType('assault', x, y);
      else if (roll < 0.85) this.spawnEnemyByType('interceptor', x, y);
      else this.spawnEnemyByType('scout', x, y);
    } else if (phase >= 2) {
      if (roll < 0.10) this.spawnEnemyByType('destroyer', x, y);
      else if (roll < 0.30) this.spawnEnemyByType('frigate', x, y);
      else if (roll < 0.55) this.spawnEnemyByType('assault', x, y);
      else if (roll < 0.80) this.spawnEnemyByType('interceptor', x, y);
      else this.spawnEnemyByType('scout', x, y);
    } else {
      if (roll < 0.15) this.spawnEnemyByType('assault', x, y);
      else if (roll < 0.50) this.spawnEnemyByType('interceptor', x, y);
      else this.spawnEnemyByType('scout', x, y);
    }
  }

  public spawnEnemyByType(
    type: BossSummonType,
    x: number,
    y: number,
    options?: {
      isBossSummon?: boolean;
      impulseVx?: number;
      impulseVy?: number;
      shieldTag?: string;
    },
  ): EnemyShip {
    const def = REGULAR_ENEMY_DEFS[type] || REGULAR_ENEMY_DEFS.scout;

    const sprite = this.scene.add.sprite(x, y, def.texture);
    sprite.setOrigin(0.5, 0.5);
    sprite.setScale(def.scale);
    sprite.setDepth(7);

    const hpMult = this.currentMission
      ? this.currentMission.enemyConfig.healthMultiplier
      : Math.max(0.1, this.getCurrentPhaseInfo().healthMultiplier || 1.0);
    const speedMult = this.currentMission ? this.currentMission.enemyConfig.speedMultiplier : 1.0;
    const summonScale = options?.isBossSummon ? 0.78 : 1.0;
    const enemyHp = Math.max(1, Math.round(def.hp * hpMult * summonScale));

    const enemyObj: EnemyShip = {
      type: def.type,
      sprite,
      hp: enemyHp,
      maxHp: enemyHp,
      speed: def.speed * speedMult,
      scoreValue: options?.isBossSummon ? Math.round(def.scoreValue * 0.5) : def.scoreValue,
      radius: def.radius,
      collisionDamage: def.collisionDamage,
      isHitFlash: 0,
      isInvulnerable: false,
      isBossSummon: options?.isBossSummon,
      bossShieldTag: options?.shieldTag,
      knockbackVx: options?.impulseVx,
      knockbackVy: options?.impulseVy,
      shootCooldown: def.shootCooldown,
      shootTimer: def.shootCooldown ? Phaser.Math.FloatBetween(0.3, def.shootCooldown) : undefined,
      shootPattern: def.shootPattern,
      spreadCount: def.spreadCount,
      bulletSpeed: def.bulletSpeed,
      bulletDamage: def.bulletDamage,
      animPhase: Math.random() * Math.PI * 2,
      recoil: 0,
    };
    this.enemies.push(enemyObj);
    return enemyObj;
  }

  private getBossBridge(): BossBridge {
    return {
      fireSingleShot: (enemy, angle, speed, damage, particleManager) => {
        this.fireSingleShot(enemy, angle, speed, damage, particleManager);
      },
      fireSpreadSalvo: (enemy, centerAngle, count, spreadStep, speed, damage, particleManager) => {
        this.fireSpreadSalvo(enemy, centerAngle, count, spreadStep, speed, damage, particleManager);
      },
      fireCompactSalvo: (enemy, angle, count, spacing, speed, damage, particleManager) => {
        this.fireCompactSalvo(enemy, angle, count, spacing, speed, damage, particleManager);
      },
      fireEnemyBullet: (x, y, angle, speed, damage, particleManager) => {
        this.fireEnemyBulletWithParams(x, y, angle, speed, damage, particleManager, true);
      },
      spawnBossSummon: (type, x, y, impulseVx, impulseVy, shieldTag) => {
        this.spawnEnemyByType(type, x, y, {
          isBossSummon: true,
          impulseVx,
          impulseVy,
          shieldTag,
        });
      },
      countActiveBossSummons: () => {
        let count = 0;
        for (const e of this.enemies) {
          if (e.isBossSummon && e.hp > 0 && e.sprite?.active) count += 1;
        }
        return count;
      },
      hasLivingShieldEscorts: (tag) => {
        return this.enemies.some((e) => e.bossShieldTag === tag && e.hp > 0 && e.sprite?.active);
      },
    };
  }

  public update(
    seconds: number,
    playerX: number,
    playerY: number,
    particleManager?: ParticleManager,
    playerShip?: PlayerShip,
  ): void {
    // 0. Обновление гравитационных полей притяжения (ракета 007)
    if (this.gravityGraphics) {
      if (this.gravityWells.length > 0 || this.hasGravityDrawn) {
        this.gravityGraphics.clear();
        this.hasGravityDrawn = false;
      }
      for (let gIdx = this.gravityWells.length - 1; gIdx >= 0; gIdx--) {
        const well = this.gravityWells[gIdx];
        well.life -= seconds;
        if (well.life <= 0) {
          this.gravityWells.splice(gIdx, 1);
          continue;
        }
        this.hasGravityDrawn = true;
        const ratio = well.life / well.maxLife;
        const pulse = 0.85 + Math.sin((well.maxLife - well.life) * 14) * 0.15;
        this.gravityGraphics.fillStyle(well.color, 0.12 * ratio);
        this.gravityGraphics.fillCircle(well.x, well.y, well.radius * pulse);
        this.gravityGraphics.lineStyle(1.8, well.color, 0.55 * ratio);
        this.gravityGraphics.strokeCircle(well.x, well.y, well.radius * pulse);
        this.gravityGraphics.lineStyle(1.4, 0xffffff, 0.4 * ratio);
        this.gravityGraphics.strokeCircle(well.x, well.y, well.radius * 0.45 * ratio);
      }
    }

    // 1. Обновление кинематики и траекторий врагов + дюзы (пул спрайтов) и мини-HP
    if (this.hasThrusterFxDrawn) {
      this.thrusterGraphics?.clear();
      this.hasThrusterFxDrawn = false;
    }
    if (this.thrusterGraphics && this.interceptZaps.length > 0) {
      for (let z = this.interceptZaps.length - 1; z >= 0; z--) {
        const zap = this.interceptZaps[z];
        zap.life -= seconds;
        if (zap.life <= 0) {
          this.interceptZaps.splice(z, 1);
          continue;
        }
        this.thrusterGraphics.lineStyle(2, 0x38bdf8, Math.min(1, zap.life / 0.14) * 0.95);
        this.thrusterGraphics.lineBetween(zap.x1, zap.y1, zap.x2, zap.y2);
        this.hasThrusterFxDrawn = true;
      }
    }
    let thrusterCursor = 0;
    const view = this.scene.cameras.main?.worldView;
    const vLeft = view ? view.x - 80 : 0;
    const vRight = view ? view.right + 80 : MAP_WIDTH;
    const vTop = view ? view.y - 80 : 0;
    const vBottom = view ? view.bottom + 80 : MAP_HEIGHT;
    const knockbackDecay = Math.pow(0.0015, seconds);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];

      const pdx = playerX - enemy.sprite.x;
      const pdy = playerY - enemy.sprite.y;
      const distToPlayerSq = pdx * pdx + pdy * pdy;

      // В ограниченной карте: удерживаем корабли в пределах боевой зоны, чтобы ни один враг не потерялся
      enemy.sprite.x = Phaser.Math.Clamp(enemy.sprite.x, -120, MAP_WIDTH + 120);
      enemy.sprite.y = Phaser.Math.Clamp(enemy.sprite.y, -120, MAP_HEIGHT + 120);

      const angle = Phaser.Math.Angle.Between(
        enemy.sprite.x,
        enemy.sprite.y,
        playerX,
        playerY,
      );

      // Замедление от ракеты-замедлителя (002)
      let effectiveSpeed = enemy.speed;
      if (enemy.slowTimer && enemy.slowTimer > 0) {
        enemy.slowTimer -= seconds;
        if (enemy.slowTimer > 0) {
          const rawSlow = enemy.slowMultiplier ?? 0.55;
          effectiveSpeed *= enemy.isBoss ? Math.max(0.75, rawSlow) : rawSlow;
        } else {
          enemy.slowTimer = 0;
          if (enemy.isHitFlash <= 0) {
            if (enemy.baseTint) {
              enemy.sprite.setTint(enemy.baseTint);
            } else {
              enemy.sprite.clearTint();
            }
          }
        }
      }

      // Курс на сближение с кораблем игрока (у боссов — тактический стрейф, дистанция и рывки)
      let facingAngle = angle;
      if (enemy.isBoss) {
        const move = this.bossController.computeMovement(enemy, seconds, playerX, playerY, effectiveSpeed);
        enemy.sprite.x += move.dx;
        enemy.sprite.y += move.dy;
        if (move.facingAngleOverride !== undefined) {
          facingAngle = move.facingAngleOverride;
        }
      } else {
        enemy.sprite.x += Math.cos(angle) * effectiveSpeed * seconds;
        enemy.sprite.y += Math.sin(angle) * effectiveSpeed * seconds;
      }

      // Притяжение от гравитационных зон (007)
      for (const well of this.gravityWells) {
        const gdx = well.x - enemy.sprite.x;
        const gdy = well.y - enemy.sprite.y;
        const gDist = Math.hypot(gdx, gdy);
        if (gDist <= well.radius && gDist > 8) {
          const pull = well.pullForce * (enemy.isBoss ? 0.35 : 1.0) * seconds;
          enemy.sprite.x += (gdx / gDist) * pull;
          enemy.sprite.y += (gdy / gDist) * pull;
        }
      }

      // Импульс отбрасывания от ударной волны (006)
      if (enemy.knockbackVx || enemy.knockbackVy) {
        const kvx = enemy.knockbackVx ?? 0;
        const kvy = enemy.knockbackVy ?? 0;
        enemy.sprite.x += kvx * seconds;
        enemy.sprite.y += kvy * seconds;
        enemy.knockbackVx = Math.abs(kvx * knockbackDecay) < 5 ? 0 : kvx * knockbackDecay;
        enemy.knockbackVy = Math.abs(kvy * knockbackDecay) < 5 ? 0 : kvy * knockbackDecay;
      }

      // Ограничение врагов пределами боевого сектора (внутри пояса туманностей)
      enemy.sprite.x = Phaser.Math.Clamp(enemy.sprite.x, 130, MAP_WIDTH - 130);
      enemy.sprite.y = Phaser.Math.Clamp(enemy.sprite.y, 130, MAP_HEIGHT - 130);

      // Плавное покачивание кораблей при полете
      enemy.animPhase = (enemy.animPhase ?? 0) + seconds * 4.2;
      const flySway = Math.sin(enemy.animPhase) * 0.04;
      // Боссы развернуты на 180 градусов, чтобы смотреть носовой частью вперед
      const baseRotation = enemy.isBoss ? (facingAngle + Math.PI / 2) : (facingAngle - Math.PI / 2);
      enemy.sprite.rotation = baseRotation + flySway;

      // Отрисовка пламени дюз (из пула спрайтов) и полосок прочности элитных кораблей (только в кадре)
      if (
        enemy.sprite.x >= vLeft &&
        enemy.sprite.x <= vRight &&
        enemy.sprite.y >= vTop &&
        enemy.sprite.y <= vBottom
      ) {
        const rearAngle = angle + Math.PI;
        const thrustOffset = enemy.radius * 0.88;
        const tx = enemy.sprite.x + Math.cos(rearAngle) * thrustOffset;
        const ty = enemy.sprite.y + Math.sin(rearAngle) * thrustOffset;
        const flicker = 0.85 + Math.sin((enemy.animPhase ?? 0) * 5.5) * 0.25;
        const flameLen = (enemy.isBoss ? 22 : enemy.type === 'destroyer' ? 14 : 9) * flicker;
        const flameR = enemy.isBoss ? 7.5 : enemy.type === 'destroyer' ? 4.8 : 3.2;

        let flameSprite = this.activeEnemyThrusters[thrusterCursor];
        if (!flameSprite || !flameSprite.scene) {
          flameSprite = this.acquireEnemyThrusterSprite();
          this.activeEnemyThrusters[thrusterCursor] = flameSprite;
        }
        flameSprite.setPosition(tx, ty);
        flameSprite.setRotation(rearAngle);
        flameSprite.setScale(flameLen / 26, (flameR * 1.1) / 4.5);
        thrusterCursor += 1;

        // Полоска HP над повреждёнными фрегатами и эсминцами
        if (
          this.thrusterGraphics &&
          !enemy.isBoss &&
          (enemy.type === 'frigate' || enemy.type === 'destroyer') &&
          enemy.hp < enemy.maxHp
        ) {
          const bw = enemy.type === 'destroyer' ? 40 : 32;
          const bh = 4;
          const bx = enemy.sprite.x - bw / 2;
          const by = enemy.sprite.y - enemy.radius - 12;
          const hpPct = Phaser.Math.Clamp(enemy.hp / enemy.maxHp, 0, 1);
          this.thrusterGraphics.fillStyle(0x020617, 0.85);
          this.thrusterGraphics.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
          this.thrusterGraphics.fillStyle(0xef4444, 0.92);
          this.thrusterGraphics.fillRect(bx, by, Math.max(1, bw * hpPct), bh);
          this.hasThrusterFxDrawn = true;
        }
      }

      // Логика стрельбы обычных стреляющих противников (боссами управляет BossController)
      if (!enemy.isBoss && enemy.shootPattern) {
        // Обычные стреляющие корабли: Ракетный фрегат (одиночный) и Тяжёлый эсминец (веер из 3)
        const range = enemy.type === 'destroyer' ? ENEMY_DESTROYER_SHOOT_RANGE : ENEMY_FRIGATE_SHOOT_RANGE;
        if (distToPlayerSq <= range * range) {
          enemy.shootTimer = (enemy.shootTimer ?? 0) + seconds;
          if (enemy.shootTimer >= (enemy.shootCooldown ?? 2.0)) {
            enemy.shootTimer = 0;
            const bSpd = enemy.bulletSpeed ?? 340;
            const bDmg = enemy.bulletDamage ?? 12;

            if (enemy.shootPattern === 'spread') {
              this.fireSpreadSalvo(enemy, angle, enemy.spreadCount ?? 3, 0.18, bSpd, bDmg, particleManager);
            } else {
              this.fireSingleShot(enemy, angle, bSpd, bDmg, particleManager);
            }
          }
        }
      }

      // Белая вспышка при попадании
      if (enemy.isHitFlash > 0) {
        enemy.isHitFlash -= seconds;
        if (enemy.isHitFlash <= 0) {
          if (enemy.slowTimer && enemy.slowTimer > 0) {
            enemy.sprite.setTint(0x67e8f9);
          } else if (enemy.baseTint) {
            enemy.sprite.setTint(enemy.baseTint);
          } else {
            enemy.sprite.clearTint();
          }
        }
      }
    }

    this.releaseUnusedEnemyThrusters(thrusterCursor);

    // 1.5 Многофазный ИИ и особые атаки активного босса
    if (playerShip) {
      this.bossController.update(seconds, playerShip, this.getBossBridge(), particleManager);
    }

    // 2. Обновление полета красных плазменных зарядов врагов
    for (let b = this.enemyBullets.length - 1; b >= 0; b--) {
      const bullet = this.enemyBullets[b];
      if (!bullet || !bullet.sprite?.active) {
        this.enemyBullets.splice(b, 1);
        continue;
      }
      bullet.sprite.x += bullet.vx * seconds;
      bullet.sprite.y += bullet.vy * seconds;
      bullet.lifetime -= seconds;

      if (bullet.lifetime <= 0) {
        this.releaseEnemyBulletSprite(bullet.sprite);
        this.enemyBullets.splice(b, 1);
      }
    }
  }

  /**
   * Разрушение снарядов боссов при столкновении с метеоритами без урона и раскола самих метеоритов
   */
  public checkBulletMeteorCollisions(meteors: Meteor[], particleManager?: ParticleManager): void {
    if (!meteors.length || !this.enemyBullets.length) return;

    for (let b = this.enemyBullets.length - 1; b >= 0; b--) {
      const bullet = this.enemyBullets[b];
      if (!bullet || !bullet.sprite?.active || !bullet.isBossBullet) continue;
      const bx = bullet.sprite.x;
      const by = bullet.sprite.y;

      for (let m = meteors.length - 1; m >= 0; m--) {
        const meteor = meteors[m];
        if (!meteor.sprite?.active) continue;
        const dx = bx - meteor.sprite.x;
        const dy = by - meteor.sprite.y;
        const hitDist = meteor.radius + 8;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          particleManager?.spawnHitSparks(bx, by);
          this.releaseEnemyBulletSprite(bullet.sprite);
          this.enemyBullets.splice(b, 1);
          break;
        }
      }
    }
  }

  private fireSingleShot(
    enemy: EnemyShip,
    angle: number,
    speed: number,
    damage: number,
    particleManager?: ParticleManager,
  ): void {
    if (enemy.isBoss) {
      soundFx.playBossShoot();
    } else {
      soundFx.playTerminatorShoot();
    }
    const muzzleDist = enemy.radius * 0.7;
    const muzzleX = enemy.sprite.x + Math.cos(angle) * muzzleDist;
    const muzzleY = enemy.sprite.y + Math.sin(angle) * muzzleDist;
    this.fireEnemyBulletWithParams(muzzleX, muzzleY, angle, speed, damage, particleManager, Boolean(enemy.isBoss));
  }

  private fireSpreadSalvo(
    enemy: EnemyShip,
    centerAngle: number,
    count: number,
    spreadStep: number,
    speed: number,
    damage: number,
    particleManager?: ParticleManager,
  ): void {
    // Звук выстрела воспроизводится один раз на весь залп, а не на каждый отдельный снаряд
    if (enemy.isBoss) {
      soundFx.playBossShoot();
    } else {
      soundFx.playTerminatorShoot();
    }
    const startAngle = centerAngle - ((count - 1) / 2) * spreadStep;
    const muzzleDist = enemy.radius * 0.7;

    for (let s = 0; s < count; s++) {
      const shotAngle = startAngle + s * spreadStep;
      const muzzleX = enemy.sprite.x + Math.cos(shotAngle) * muzzleDist;
      const muzzleY = enemy.sprite.y + Math.sin(shotAngle) * muzzleDist;
      this.fireEnemyBulletWithParams(muzzleX, muzzleY, shotAngle, speed, damage, particleManager, Boolean(enemy.isBoss));
    }
  }

  private fireCompactSalvo(
    enemy: EnemyShip,
    angle: number,
    count: number,
    spacing: number,
    speed: number,
    damage: number,
    particleManager?: ParticleManager,
  ): void {
    // Звук выстрела воспроизводится один раз на весь залп
    if (enemy.isBoss) {
      soundFx.playBossShoot();
    } else {
      soundFx.playTerminatorShoot();
    }
    // Вектор, перпендикулярный направлению на игрока
    const perpX = -Math.sin(angle);
    const perpY = Math.cos(angle);
    const muzzleDist = enemy.radius * 0.7;
    const baseX = enemy.sprite.x + Math.cos(angle) * muzzleDist;
    const baseY = enemy.sprite.y + Math.sin(angle) * muzzleDist;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spacing;
      const muzzleX = baseX + perpX * offset;
      const muzzleY = baseY + perpY * offset;
      // Все снаряды летят строго параллельно под одним углом к игроку
      this.fireEnemyBulletWithParams(muzzleX, muzzleY, angle, speed, damage, particleManager, Boolean(enemy.isBoss));
    }
  }

  public fireEnemyBulletWithParams(
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    particleManager?: ParticleManager,
    isBossBullet = false,
  ): void {
    const bulletSprite = this.acquireEnemyBulletSprite(x, y);
    bulletSprite.setDepth(11);

    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;

    this.enemyBullets.push({
      sprite: bulletSprite,
      vx,
      vy,
      lifetime: ENEMY_BULLET_LIFETIME,
      damage,
      isBossBullet,
    });

    if (particleManager) {
      particleManager.spawnEnemyMuzzleFlash(x, y, angle);
    }
  }

  public checkLaserCollisions(
    weaponSystem: WeaponSystem,
    particleManager: ParticleManager,
    onEnemyKilled: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
  ): void {
    const lasers = weaponSystem.getLasers();

    for (let l = lasers.length - 1; l >= 0; l--) {
      const laser = lasers[l];
      if (!laser || !laser.sprite?.active) continue;
      const lx = laser.sprite.x;
      const ly = laser.sprite.y;
      const projectileRadius = (laser.damage && laser.damage > BLASTER_DAMAGE) ? 14 : 10;

      for (let e = this.enemies.length - 1; e >= 0; e--) {
        const enemy = this.enemies[e];
        if (!enemy || !enemy.sprite?.active || enemy.hp <= 0) continue;

        if (laser.hitEnemies && laser.hitEnemies.has(enemy)) {
          continue;
        }

        const hitRadius = enemy.radius + projectileRadius;
        const hitRadiusSq = hitRadius * hitRadius;
        const dx = lx - enemy.sprite.x;
        const dy = ly - enemy.sprite.y;

        let isHit = dx * dx + dy * dy <= hitRadiusSq;
        if (!isHit) {
          // Проверка промежуточной точки для предотвращения туннелирования высокоскоростных снарядов
          const mdx = lx - laser.vx * 0.009 - enemy.sprite.x;
          const mdy = ly - laser.vy * 0.009 - enemy.sprite.y;
          if (mdx * mdx + mdy * mdy <= hitRadiusSq) {
            isHit = true;
          }
        }

        if (isHit) {
          const hitX = lx;
          const hitY = ly;
          soundFx.playHit();
          particleManager.spawnHitSparks(hitX, hitY);

          const needsHitSet =
            (laser.pierceCount ?? 1) > 1 ||
            (laser.missileTypeCode === '004' && (laser.bouncesLeft ?? 0) > 0);
          if (needsHitSet) {
            if (!laser.hitEnemies) {
              laser.hitEnemies = new Set();
            }
            laser.hitEnemies.add(enemy);
          }

          enemy.sprite.setTint(enemy.isInvulnerable ? 0x38bdf8 : 0xffffff);
          enemy.isHitFlash = 0.08;

          if (!enemy.isInvulnerable) {
            const baseDamage = laser.damage ?? BLASTER_DAMAGE;
            const isBoss = enemy.type === 'boss' || !!enemy.isBoss || this.activeBoss === enemy;
            const damage = (isBoss && weaponSystem.hasAnnihilationProtocol)
              ? baseDamage * (1 + weaponSystem.annihilationBossBonus)
              : baseDamage;
            enemy.hp -= damage;

            // Взрывные снаряды: осколочно-фугасный урон по площади
            if (laser.isExplosive) {
              this.applyAreaDamage(
                hitX,
                hitY,
                110,
                baseDamage * 0.7,
                enemy,
                weaponSystem,
                particleManager,
                onEnemyKilled,
              );
            }
          }

          const baseDamage = laser.damage ?? BLASTER_DAMAGE;

          // Уникальные механики 10 типов ракет из магазина
          const missileCode = laser.missileTypeCode;
          const missileRarity = laser.missileRarity ?? 'common';
          let bouncedToTarget = false;

          if (missileCode === '002') {
            // 002: Ракета-замедлитель (обновляется, не складывается)
            enemy.slowTimer = 2.0;
            enemy.slowMultiplier = 0.55;
          } else if (missileCode === '003' && !laser.isSubProjectile) {
            // 003: Веерная ракета — разлёт веером из 4 небольших снарядов
            const flightAngle = Math.atan2(laser.vy, laser.vx);
            const fanOffsets = [-0.55, -0.18, 0.18, 0.55];
            const subDamage = baseDamage * 0.45;
            for (const offset of fanOffsets) {
              weaponSystem.spawnSubProjectile(
                hitX,
                hitY,
                flightAngle + offset,
                subDamage,
                missileRarity,
                '010',
                0.55,
                0.28,
                enemy,
              );
            }
          } else if (missileCode === '004' && (laser.bouncesLeft ?? 0) > 0) {
            // 004: Ракета-рикошет — 1 отскок к ближайшей другой цели
            const nextTarget = this.findNearestRicochetTarget(hitX, hitY, 380, laser.hitEnemies!);
            if (nextTarget) {
              laser.bouncesLeft = (laser.bouncesLeft ?? 1) - 1;
              const speed = Math.hypot(laser.vx, laser.vy) || 650;
              const bounceAngle = Phaser.Math.Angle.Between(
                hitX,
                hitY,
                nextTarget.sprite.x,
                nextTarget.sprite.y,
              );
              laser.vx = Math.cos(bounceAngle) * speed;
              laser.vy = Math.sin(bounceAngle) * speed;
              laser.sprite.setRotation(bounceAngle + Math.PI / 2);
              laser.prevTrailX = hitX;
              laser.prevTrailY = hitY;
              laser.lifetime = Math.max(laser.lifetime, 0.5);
              bouncedToTarget = true;
            }
          } else if (missileCode === '005' && !laser.isSubProjectile) {
            // 005: Ракета-взрыватель — дополнительный небольшой взрыв вокруг точки попадания
            this.spawnMissileExplosionRing(hitX, hitY, 85, 0xf97316, particleManager);
            this.applyAreaDamage(
              hitX,
              hitY,
              85,
              baseDamage * 0.6,
              enemy,
              weaponSystem,
              particleManager,
              onEnemyKilled,
            );
          } else if (missileCode === '006' && !laser.isSubProjectile) {
            // 006: Импульсная ракета — ударная волна, слегка отталкивающая ближайших врагов
            this.spawnMissileExplosionRing(hitX, hitY, 125, 0x38bdf8, particleManager);
            for (const target of this.enemies) {
              if (!target.sprite?.active || target.hp <= 0) continue;
              const dx = target.sprite.x - hitX;
              const dy = target.sprite.y - hitY;
              const pushDist = Math.hypot(dx, dy);
              if (pushDist <= 125) {
                const pushAngle = pushDist > 0.001
                  ? Math.atan2(dy, dx)
                  : Math.atan2(laser.vy, laser.vx);
                const impulse = target.isBoss ? 70 : 210;
                target.knockbackVx = (target.knockbackVx ?? 0) + Math.cos(pushAngle) * impulse;
                target.knockbackVy = (target.knockbackVy ?? 0) + Math.sin(pushAngle) * impulse;
              }
            }
          } else if (missileCode === '007' && !laser.isSubProjectile) {
            // 007: Гравитационная ракета — небольшая область притяжения
            const wellColor =
              missileRarity === 'legendary'
                ? 0xf87171
                : missileRarity === 'rare'
                  ? 0x34d399
                  : 0x60a5fa;
            this.gravityWells.push({
              x: hitX,
              y: hitY,
              radius: 145,
              life: 1.4,
              maxLife: 1.4,
              pullForce: 140,
              color: wellColor,
            });
          } else if (missileCode === '008' && !laser.isSubProjectile) {
            // 008: Ракета треугольник — 3 снаряда под углом 120° (форма логотипа Mercedes-Benz)
            const backAngle = Math.atan2(laser.vy, laser.vx) + Math.PI;
            const step120 = (Math.PI * 2) / 3;
            const subDamage = baseDamage * 0.55;
            for (let k = 0; k < 3; k++) {
              weaponSystem.spawnSubProjectile(
                hitX,
                hitY,
                backAngle + k * step120,
                subDamage,
                missileRarity,
                '010',
                0.62,
                0.32,
                enemy,
              );
            }
          } else if (missileCode === '009' && !laser.isSubProjectile) {
            // 009: Ракета-перехватчик — уничтожает один вражеский снаряд поблизости
            this.interceptNearestEnemyBullet(hitX, hitY, 280, particleManager);
          }

          const enemyIdx = this.enemies.indexOf(enemy);
          if (enemyIdx !== -1 && enemy.hp <= 0) {
            this.destroyEnemy(enemyIdx, particleManager, onEnemyKilled);
          }

          if (!bouncedToTarget) {
            if (laser.pierceCount && laser.pierceCount > 1) {
              laser.pierceCount -= 1;
            } else {
              weaponSystem.removeLaser(l);
            }
          }
          break;
        }
      }
    }
  }

  private applyAreaDamage(
    x: number,
    y: number,
    radius: number,
    splashBaseDamage: number,
    excludeEnemy: EnemyShip,
    weaponSystem: WeaponSystem,
    particleManager: ParticleManager,
    onEnemyKilled: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
  ): void {
    particleManager.spawnExplosion(x, y);
    const radiusSq = radius * radius;

    for (let s = this.enemies.length - 1; s >= 0; s--) {
      const splashTarget = this.enemies[s];
      if (!splashTarget || splashTarget === excludeEnemy) continue;

      const dx = splashTarget.sprite.x - x;
      const dy = splashTarget.sprite.y - y;
      if (dx * dx + dy * dy <= radiusSq) {
        if (splashTarget.isInvulnerable) {
          splashTarget.sprite.setTint(0x38bdf8);
          splashTarget.isHitFlash = 0.08;
          continue;
        }
        splashTarget.sprite.setTint(0xffffff);
        splashTarget.isHitFlash = 0.08;
        const splashIsBoss =
          splashTarget.type === 'boss' ||
          !!splashTarget.isBoss ||
          this.activeBoss === splashTarget;
        const splashDamage =
          splashIsBoss && weaponSystem.hasAnnihilationProtocol
            ? splashBaseDamage * (1 + weaponSystem.annihilationBossBonus)
            : splashBaseDamage;
        splashTarget.hp -= splashDamage;
        if (splashTarget.hp <= 0) {
          this.destroyEnemy(s, particleManager, onEnemyKilled);
        }
      }
    }
  }

  private findNearestRicochetTarget(
    x: number,
    y: number,
    maxRange: number,
    excluded: Set<EnemyShip>,
  ): EnemyShip | null {
    let nearest: EnemyShip | null = null;
    let bestDistSq = maxRange * maxRange;
    for (const candidate of this.enemies) {
      if (!candidate.sprite?.active || candidate.hp <= 0 || excluded.has(candidate)) {
        continue;
      }
      const dx = candidate.sprite.x - x;
      const dy = candidate.sprite.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        nearest = candidate;
      }
    }
    return nearest;
  }

  private spawnMissileExplosionRing(
    x: number,
    y: number,
    radius: number,
    color: number,
    particleManager?: ParticleManager,
  ): void {
    if (particleManager) {
      particleManager.spawnRingEffect(x, y, radius, color);
      return;
    }
    const ring = this.scene.add.circle(x, y, Math.max(12, radius * 0.25), color, 0.22);
    ring.setStrokeStyle(2.5, color, 0.9);
    ring.setDepth(13);
    this.scene.tweens.add({
      targets: ring,
      scale: radius / Math.max(12, radius * 0.25),
      alpha: 0,
      duration: 210,
      onComplete: () => ring.destroy(),
    });
  }

  private interceptNearestEnemyBullet(
    x: number,
    y: number,
    maxRange: number,
    particleManager: ParticleManager,
  ): void {
    let bestIdx = -1;
    let bestDistSq = maxRange * maxRange;

    for (let i = 0; i < this.enemyBullets.length; i++) {
      const b = this.enemyBullets[i];
      if (!b || !b.sprite?.active) continue;
      const dx = b.sprite.x - x;
      const dy = b.sprite.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) return;
    const bullet = this.enemyBullets[bestIdx];
    const bx = bullet.sprite.x;
    const by = bullet.sprite.y;
    this.releaseEnemyBulletSprite(bullet.sprite);
    this.enemyBullets.splice(bestIdx, 1);

    particleManager.spawnHitSparks(bx, by);
    if (this.interceptZaps.length < 24) {
      this.interceptZaps.push({ x1: x, y1: y, x2: bx, y2: by, life: 0.14 });
    }
  }

  /**
   * Нанесение урона энергетическим следом (ракета 001)
   */
  public checkEnergyTrailDamage(
    weaponSystem: WeaponSystem,
    particleManager: ParticleManager,
    onEnemyKilled: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
  ): void {
    const trails = weaponSystem.getEnergyTrails();
    if (trails.length === 0 || this.enemies.length === 0) return;

    for (let e = this.enemies.length - 1; e >= 0; e--) {
      const enemy = this.enemies[e];
      if (!enemy || !enemy.sprite?.active || enemy.hp <= 0 || enemy.isInvulnerable) continue;

      for (const seg of trails) {
        if ((seg.hitTickMap.get(enemy) ?? 0) > 0) continue;
        const dx = seg.x - enemy.sprite.x;
        const dy = seg.y - enemy.sprite.y;
        const maxR = seg.radius + enemy.radius;
        if (dx * dx + dy * dy <= maxR * maxR) {
          seg.hitTickMap.set(enemy, 0.16);
          enemy.hp -= seg.damage;
          enemy.sprite.setTint(0xffffff);
          enemy.isHitFlash = 0.05;
          particleManager.spawnHitSparks(enemy.sprite.x, enemy.sprite.y);
          if (enemy.hp <= 0) {
            this.destroyEnemy(e, particleManager, onEnemyKilled);
            break;
          }
        }
      }
    }
  }

  /**
   * Нанесение урона плазменным шлейфом
   */
  public checkFireDamage(
    x: number,
    y: number,
    radius: number,
    damage: number,
    particleManager: ParticleManager,
    onEnemyKilled: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
  ): void {
    for (let e = this.enemies.length - 1; e >= 0; e--) {
      const enemy = this.enemies[e];
      if (!enemy || !enemy.sprite?.active || enemy.hp <= 0 || enemy.isInvulnerable) continue;
      const dx = enemy.sprite.x - x;
      const dy = enemy.sprite.y - y;
      const maxR = radius + enemy.radius;
      if (dx * dx + dy * dy <= maxR * maxR) {
        enemy.hp -= damage;
        enemy.sprite.setTint(0xf97316);
        enemy.isHitFlash = 0.06;
        if (enemy.hp <= 0) {
          this.destroyEnemy(e, particleManager, onEnemyKilled);
        }
      }
    }
  }

  public destroyEnemy(
    index: number,
    particleManager: ParticleManager,
    onEnemyKilled?: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
  ): void {
    const enemy = this.enemies[index];
    if (!enemy) return;

    soundFx.playExplosion();

    const ex = enemy.sprite.x;
    const ey = enemy.sprite.y;
    const texKey = enemy.sprite.texture?.key || 'enemy_ship_001';
    const rot = enemy.sprite.rotation;
    const scl = enemy.sprite.scaleX;
    const isLargeEnemy = !!enemy.isBoss || enemy.type === 'destroyer' || enemy.type === 'frigate';

    particleManager.spawnEnemyDebris(ex, ey, texKey, rot, scl, isLargeEnemy);

    if (enemy.isBoss) {
      this.activeBoss = null;
      this.bossController.onBossDestroyed();
      this.onHitStopRequested?.(0.055);
      this.scene.cameras.main.shake(650, 0.035);
      particleManager.spawnBigExplosion(ex, ey);
      particleManager.spawnBigExplosion(ex + 28, ey - 20);
      particleManager.spawnBigExplosion(ex - 28, ey + 20);
      this.scene.time.delayedCall(110, () => {
        if (this.scene.scene.isActive()) {
          particleManager.spawnBigExplosion(ex + Phaser.Math.Between(-35, 35), ey + Phaser.Math.Between(-35, 35));
        }
      });
      this.scene.time.delayedCall(220, () => {
        if (this.scene.scene.isActive()) {
          particleManager.spawnStationMegaExplosion(ex, ey, 140, 0);
        }
      });
    } else if (enemy.type === 'destroyer' || enemy.type === 'frigate') {
      particleManager.spawnBigExplosion(ex, ey);
    } else {
      particleManager.spawnExplosion(ex, ey);
    }

    const scoreVal = enemy.scoreValue;
    const enemyType = enemy.type;
    const isBoss = !!enemy.isBoss;
    const isBossSummon = !!enemy.isBossSummon;

    this.destroyEnemySprites(enemy);
    this.enemies.splice(index, 1);

    // После гибели босса уничтожаем оставшуюся вызванную эскадрилью, чтобы бой завершился сразу
    if (isBoss) {
      for (let s = this.enemies.length - 1; s >= 0; s--) {
        const summon = this.enemies[s];
        if (summon.isBossSummon) {
          if (summon.sprite?.active) {
            particleManager.spawnExplosion(summon.sprite.x, summon.sprite.y);
          }
          this.destroyEnemySprites(summon);
          this.enemies.splice(s, 1);
        }
      }
    }

    if (isBoss && this.onBossDestroyed) {
      this.onBossDestroyed(enemy);
    }

    if (onEnemyKilled) {
      onEnemyKilled(scoreVal, ex, ey, enemyType, isBoss, isBossSummon);
    }
  }

  public checkPlayerCollisions(
    player: PlayerShip,
    particleManager: ParticleManager,
    onGameOver: () => void,
    onEnemyKilled?: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
    onReflectBullet?: (x: number, y: number, angle: number, damage: number) => void,
  ): void {
    // 0. Особые атаки и опасности босса (ионный луч, мины, кластерные ракеты)
    this.bossController.checkPlayerHazards(
      player,
      this.getBossBridge(),
      particleManager,
      onGameOver,
      onReflectBullet,
    );
    if (player.isGameOver) return;
    // 1. Попадание красных плазменных зарядов в корабль игрока (или отражение Зеркальным куполом)
    const bulletHitRadius = player.isMirrorShieldActive ? 34 : 16;
    const bulletHitRadiusSq = bulletHitRadius * bulletHitRadius;
    for (let b = this.enemyBullets.length - 1; b >= 0; b--) {
      const bullet = this.enemyBullets[b];
      if (!bullet || !bullet.sprite?.active) {
        if (b < this.enemyBullets.length) {
          this.enemyBullets.splice(b, 1);
        }
        continue;
      }
      const bdx = bullet.sprite.x - player.x;
      const bdy = bullet.sprite.y - player.y;

      if (bdx * bdx + bdy * bdy < bulletHitRadiusSq) {
        if (player.isMirrorShieldActive) {
          const bx = bullet.sprite.x;
          const by = bullet.sprite.y;
          const target = this.findNearestEnemy(bx, by, 700);
          const reflectAngle = target
            ? Phaser.Math.Angle.Between(bx, by, target.sprite.x, target.sprite.y)
            : Math.atan2(-bullet.vy, -bullet.vx);
          onReflectBullet?.(bx, by, reflectAngle, Math.max(8, bullet.damage));
          particleManager.spawnHitSparks(bx, by);
          this.spawnMissileExplosionRing(bx, by, 26, 0xbae6fd, particleManager);
          this.releaseEnemyBulletSprite(bullet.sprite);
          const idx = this.enemyBullets.indexOf(bullet);
          if (idx !== -1) this.enemyBullets.splice(idx, 1);
          continue;
        }

        const bx = bullet.sprite.x;
        const by = bullet.sprite.y;
        const isDead = player.takeDamage(bullet.damage);
        soundFx.playHit();
        this.scene.cameras.main.shake(140, 0.007);
        particleManager.spawnHitSparks(bx, by);

        this.releaseEnemyBulletSprite(bullet.sprite);
        const idx = this.enemyBullets.indexOf(bullet);
        if (idx !== -1) this.enemyBullets.splice(idx, 1);
        b = Math.min(b, this.enemyBullets.length);

        if (isDead) {
          onGameOver();
          return;
        }
      }
    }

    // 2. Кинетический таран (форсаж с шипами ИЛИ способность «Таранное поле»)
    if ((player.hasRamSpikes && player.isDashing) || player.isRamming) {
      const levelScale = 1 + Math.max(0, player.levelDamageScaleBonus || 0);
      const ramDamage = player.isRamming ? Math.round(45 * levelScale) : Math.round(20 * levelScale);
      const ramRadiusBonus = player.isRamming ? 28 : 20;
      for (let e = this.enemies.length - 1; e >= 0; e--) {
        const enemy = this.enemies[e];
        if (!enemy || !enemy.sprite?.active || enemy.hp <= 0) continue;
        const dx = enemy.sprite.x - player.x;
        const dy = enemy.sprite.y - player.y;
        const maxR = enemy.radius + ramRadiusBonus;
        if (dx * dx + dy * dy < maxR * maxR) {
          soundFx.playExplosion();
          particleManager.spawnExplosion(enemy.sprite.x, enemy.sprite.y);
          if (enemy.isInvulnerable) {
            enemy.sprite.setTint(0x38bdf8);
            enemy.isHitFlash = 0.08;
            continue;
          }
          enemy.hp -= ramDamage;
          enemy.sprite.setTint(0xfb923c);
          enemy.isHitFlash = 0.08;
          const pushAngle = Math.atan2(dy, dx);
          enemy.knockbackVx = (enemy.knockbackVx ?? 0) + Math.cos(pushAngle) * (enemy.isBoss ? 120 : 420);
          enemy.knockbackVy = (enemy.knockbackVy ?? 0) + Math.sin(pushAngle) * (enemy.isBoss ? 120 : 420);
          if (enemy.hp <= 0) {
            this.destroyEnemy(e, particleManager, onEnemyKilled);
          }
        }
      }
      return;
    }

    // 3. Контактное столкновение вражеских кораблей со звездолетом игрока
    if (player.invulnTimer > 0 || player.isDashing || player.isInStasis) return;

    for (const enemy of this.enemies) {
      const dx = enemy.sprite.x - player.x;
      const dy = enemy.sprite.y - player.y;
      const maxR = enemy.radius + 10;

      if (dx * dx + dy * dy < maxR * maxR) {
        const damage = enemy.collisionDamage ?? 15;
        const isDead = player.takeDamage(damage);
        soundFx.playHit();
        this.scene.cameras.main.shake(140, 0.007);
        particleManager.spawnHitSparks(player.x, player.y);

        if (isDead) {
          onGameOver();
        }
        break;
      }
    }
  }

  /**
   * Импульс самозащиты (модификация self_defense_pulse):
   * уничтожает ближайшие вражеские снаряды, сильно отталкивает врагов и наносит малый урон.
   */
  public triggerSelfDefensePulse(
    px: number,
    py: number,
    particleManager: ParticleManager,
    onEnemyKilled?: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
  ): void {
    const pulseRadius = 250;
    const pulseDamage = 1.5;

    this.spawnMissileExplosionRing(px, py, pulseRadius, 0x22d3ee, particleManager);
    this.spawnMissileExplosionRing(px, py, pulseRadius * 0.6, 0xa5f3fc, particleManager);

    for (let b = this.enemyBullets.length - 1; b >= 0; b--) {
      const bullet = this.enemyBullets[b];
      if (!bullet.sprite?.active) {
        this.enemyBullets.splice(b, 1);
        continue;
      }
      const dist = Phaser.Math.Distance.Between(px, py, bullet.sprite.x, bullet.sprite.y);
      if (dist <= pulseRadius) {
        particleManager.spawnHitSparks(bullet.sprite.x, bullet.sprite.y);
        this.releaseEnemyBulletSprite(bullet.sprite);
        this.enemyBullets.splice(b, 1);
      }
    }

    for (let e = this.enemies.length - 1; e >= 0; e--) {
      const enemy = this.enemies[e];
      if (!enemy || !enemy.sprite?.active || enemy.hp <= 0) continue;

      const dx = enemy.sprite.x - px;
      const dy = enemy.sprite.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist <= pulseRadius + enemy.radius) {
        const pushAngle = dist > 0.001 ? Math.atan2(dy, dx) : Phaser.Math.FloatBetween(0, Math.PI * 2);
        const impulse = enemy.isBoss ? 140 : 460;
        enemy.knockbackVx = (enemy.knockbackVx ?? 0) + Math.cos(pushAngle) * impulse;
        enemy.knockbackVy = (enemy.knockbackVy ?? 0) + Math.sin(pushAngle) * impulse;

        if (!enemy.isInvulnerable) {
          enemy.hp -= pulseDamage;
        }
        enemy.sprite.setTint(0x67e8f9);
        enemy.isHitFlash = 0.08;
        if (enemy.hp <= 0) {
          this.destroyEnemy(e, particleManager, onEnemyKilled);
        }
      }
    }
  }

  public triggerEmpPulse(
    px: number,
    py: number,
    radius: number,
    damage: number,
    slowDuration: number,
    particleManager: ParticleManager,
    onEnemyKilled?: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
  ): void {
    this.spawnMissileExplosionRing(px, py, radius, 0x818cf8, particleManager);
    this.spawnMissileExplosionRing(px, py, radius * 0.65, 0xc7d2fe, particleManager);

    for (let b = this.enemyBullets.length - 1; b >= 0; b--) {
      const bullet = this.enemyBullets[b];
      if (!bullet.sprite?.active) {
        this.enemyBullets.splice(b, 1);
        continue;
      }
      if (Phaser.Math.Distance.Between(px, py, bullet.sprite.x, bullet.sprite.y) <= radius) {
        particleManager.spawnHitSparks(bullet.sprite.x, bullet.sprite.y);
        this.releaseEnemyBulletSprite(bullet.sprite);
        this.enemyBullets.splice(b, 1);
      }
    }

    for (let e = this.enemies.length - 1; e >= 0; e--) {
      const enemy = this.enemies[e];
      if (!enemy || !enemy.sprite?.active || enemy.hp <= 0) continue;
      if (Phaser.Math.Distance.Between(px, py, enemy.sprite.x, enemy.sprite.y) <= radius + enemy.radius) {
        enemy.slowTimer = Math.max(enemy.slowTimer ?? 0, slowDuration);
        enemy.slowMultiplier = 0.25;
        if (!enemy.isInvulnerable) {
          enemy.hp -= damage;
        }
        enemy.sprite.setTint(enemy.isInvulnerable ? 0x38bdf8 : 0xa5b4fc);
        enemy.isHitFlash = 0.12;
        if (enemy.hp <= 0) {
          this.destroyEnemy(e, particleManager, onEnemyKilled);
        }
      }
    }
  }

  public triggerStasisShockwave(
    px: number,
    py: number,
    radius: number,
    damage: number,
    particleManager: ParticleManager,
    onEnemyKilled?: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
  ): void {
    this.spawnMissileExplosionRing(px, py, radius, 0xa78bfa, particleManager);
    for (let b = this.enemyBullets.length - 1; b >= 0; b--) {
      const bullet = this.enemyBullets[b];
      if (!bullet.sprite?.active) {
        this.enemyBullets.splice(b, 1);
        continue;
      }
      if (Phaser.Math.Distance.Between(px, py, bullet.sprite.x, bullet.sprite.y) <= radius) {
        this.releaseEnemyBulletSprite(bullet.sprite);
        this.enemyBullets.splice(b, 1);
      }
    }
    this.applyAreaBurst(px, py, radius, damage, particleManager, onEnemyKilled, 520, 0xddd6fe);
  }

  public applyAreaBurst(
    px: number,
    py: number,
    radius: number,
    damage: number,
    particleManager: ParticleManager,
    onEnemyKilled?: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
    pushForce = 300,
    tint = 0xe879f9,
  ): void {
    this.spawnMissileExplosionRing(px, py, radius, tint, particleManager);
    for (let e = this.enemies.length - 1; e >= 0; e--) {
      const enemy = this.enemies[e];
      if (!enemy || !enemy.sprite?.active || enemy.hp <= 0) continue;
      const dx = enemy.sprite.x - px;
      const dy = enemy.sprite.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius + enemy.radius) {
        const pushAngle = dist > 0.001 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
        const impulse = enemy.isBoss ? pushForce * 0.25 : pushForce;
        enemy.knockbackVx = (enemy.knockbackVx ?? 0) + Math.cos(pushAngle) * impulse;
        enemy.knockbackVy = (enemy.knockbackVy ?? 0) + Math.sin(pushAngle) * impulse;
        if (!enemy.isInvulnerable) {
          enemy.hp -= damage;
        }
        enemy.sprite.setTint(enemy.isInvulnerable ? 0x38bdf8 : tint);
        enemy.isHitFlash = 0.1;
        if (enemy.hp <= 0) {
          this.destroyEnemy(e, particleManager, onEnemyKilled);
        }
      }
    }
  }

  public applyBeamDamage(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    halfWidth: number,
    damage: number,
    particleManager: ParticleManager,
    onEnemyKilled?: (
      score: number,
      x: number,
      y: number,
      enemyType?: EnemyShip['type'],
      isBoss?: boolean,
      isBossSummon?: boolean,
    ) => void,
  ): void {
    const segDx = x2 - x1;
    const segDy = y2 - y1;
    const segLenSq = segDx * segDx + segDy * segDy;
    if (segLenSq < 1) return;

    for (let e = this.enemies.length - 1; e >= 0; e--) {
      const enemy = this.enemies[e];
      if (!enemy || !enemy.sprite?.active || enemy.hp <= 0) continue;
      const t = Phaser.Math.Clamp(
        ((enemy.sprite.x - x1) * segDx + (enemy.sprite.y - y1) * segDy) / segLenSq,
        0,
        1,
      );
      const projX = x1 + t * segDx;
      const projY = y1 + t * segDy;
      const dist = Phaser.Math.Distance.Between(enemy.sprite.x, enemy.sprite.y, projX, projY);
      if (dist <= enemy.radius + halfWidth) {
        if (!enemy.isInvulnerable) {
          enemy.hp -= damage;
        }
        enemy.sprite.setTint(enemy.isInvulnerable ? 0x38bdf8 : 0x7dd3fc);
        enemy.isHitFlash = 0.08;
        particleManager.spawnHitSparks(enemy.sprite.x, enemy.sprite.y);
        if (enemy.hp <= 0) {
          this.destroyEnemy(e, particleManager, onEnemyKilled);
        }
      }
    }
  }

  public addGravityWell(
    x: number,
    y: number,
    radius: number,
    duration: number,
    pullForce: number,
    color = 0xe879f9,
  ): void {
    this.gravityWells.push({
      x,
      y,
      radius,
      life: duration,
      maxLife: duration,
      pullForce,
      color,
    });
  }

  public pushEnemiesAway(px: number, py: number, radius: number, force: number): void {
    for (const enemy of this.enemies) {
      if (!enemy.sprite?.active || enemy.hp <= 0) continue;
      const dx = enemy.sprite.x - px;
      const dy = enemy.sprite.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius + enemy.radius) {
        const angle = dist > 0.001 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
        const impulse = enemy.isBoss ? force * 0.25 : force;
        enemy.knockbackVx = (enemy.knockbackVx ?? 0) + Math.cos(angle) * impulse;
        enemy.knockbackVy = (enemy.knockbackVy ?? 0) + Math.sin(angle) * impulse;
      }
    }
  }

  public destroy(): void {
    this.reset();
    for (const s of this.enemyBulletPool) {
      s.destroy();
    }
    this.enemyBulletPool = [];
    this.releaseUnusedEnemyThrusters(0);
    for (const s of this.enemyThrusterPool) {
      s.destroy();
    }
    this.enemyThrusterPool = [];
    if (this.gravityGraphics) {
      this.gravityGraphics.destroy();
      this.gravityGraphics = null;
    }
    if (this.thrusterGraphics) {
      this.thrusterGraphics.destroy();
      this.thrusterGraphics = null;
    }
    this.bossController.destroy();
  }
}
