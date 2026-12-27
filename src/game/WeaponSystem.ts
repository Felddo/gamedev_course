import Phaser from 'phaser';
import { soundFx } from './audio';
import {
  BLASTER_COOLDOWN,
  BLASTER_SPEED,
  BLASTER_RANGE,
  SUPER_BLASTER_COOLDOWN,
  SUPER_BLASTER_SPEED,
  SUPER_BLASTER_DAMAGE,
  BLASTER_DAMAGE,
} from './constants';
import { LaserProjectile, EnemyShip, MissileTypeCodeRef, MissileRarityRef } from './types';
import { PlayerShip } from './PlayerShip';
import { ParticleManager } from './ParticleManager';
import { MissileTrailRenderer } from './MissileTrailRenderer';
import { CalculatedShipStats } from './shipBuilder/modulesCatalog';
import {
  DEFAULT_MISSILE_ID,
  MISSILE_RARITY_CONFIG,
  parseMissileId,
} from './shop/missilesCatalog';
import { getModificationValue } from './modifications/modificationsData';

export interface EnergyTrailSegment {
  missileUid: number;
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  life: number;
  maxLife: number;
  radius: number;
  damage: number;
  color: number;
  hitTickMap: Map<EnemyShip, number>;
}

/**
 * Оружейная система космического корабля:
 * носовые фотонно-плазменные орудия и режим перегрузки реактора (залповый огонь)
 */
export class WeaponSystem {
  private scene: Phaser.Scene;
  private lasers: LaserProjectile[] = [];
  private laserSpritePool: Phaser.GameObjects.Sprite[] = [];
  private energyTrails: EnergyTrailSegment[] = [];
  private trailGraphics: Phaser.GameObjects.Graphics | null = null;
  private hasEnergyTrailsDrawn = false;
  private missileTrailRenderer: MissileTrailRenderer;
  private nextMissileUid = 1;
  private blasterTimer = 0;
  private superMuzzleAlternate = 0;
  private equippedMissileId: string | null = null;
  private cachedMissileSpec: {
    textureKey: string;
    damage: number;
    typeCode: MissileTypeCodeRef;
    rarity: MissileRarityRef;
  } | null = null;

  // Характеристики от установленных боевых модулей конструктора
  public bulletDamageBonus = 0;
  public fireRateMultiplier = 1.0;
  public bulletSpeedBonus = 0;
  public extraProjectiles = 0;

  // Тактические апгрейды оружейной системы
  public appliedUpgrades = new Set<string>();
  public hasExplosiveShells = false;
  public hasTwinCannon = false;
  public hasRapidPlasma = false;
  public hasPiercing = false;
  public cooldownMultiplier = 1.0;

  // Модификации корабля
  public modFireRateMultiplier = 1.0;
  public modDamageMultiplier = 1.0;
  public hasAnnihilationProtocol = false;
  public annihilationBossBonus = 0;

  public getBulletDamage(baseDamage: number): number {
    return (baseDamage + this.bulletDamageBonus) * this.modDamageMultiplier;
  }

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.trailGraphics = this.scene.add.graphics();
    this.trailGraphics.setDepth(5.2);
    this.missileTrailRenderer = new MissileTrailRenderer(scene);
  }

  public setEquippedMissile(missileId?: string | null): void {
    this.equippedMissileId = missileId || null;
    this.cachedMissileSpec = null;
  }

  public getEquippedMissileId(): string | null {
    return this.equippedMissileId;
  }

  private getActiveMissileSpec(): {
    textureKey: string;
    damage: number;
    typeCode: MissileTypeCodeRef;
    rarity: MissileRarityRef;
  } {
    if (this.cachedMissileSpec) {
      return this.cachedMissileSpec;
    }
    const parsed = parseMissileId(this.equippedMissileId);
    if (parsed) {
      const texKey = this.scene.textures.exists(parsed.textureKey)
        ? parsed.textureKey
        : 'player_missile';
      this.cachedMissileSpec = {
        textureKey: texKey,
        damage: parsed.damage,
        typeCode: parsed.typeCode,
        rarity: parsed.rarity,
      };
      return this.cachedMissileSpec;
    }
    const fallback = parseMissileId(DEFAULT_MISSILE_ID);
    this.cachedMissileSpec = {
      textureKey: 'player_missile',
      damage: fallback ? fallback.damage : BLASTER_DAMAGE,
      typeCode: '010',
      rarity: 'common',
    };
    return this.cachedMissileSpec;
  }

  private acquireLaserSprite(x: number, y: number, textureKey: string): Phaser.GameObjects.Sprite {
    const reused = this.laserSpritePool.pop();
    if (reused && reused.scene) {
      reused.setTexture(textureKey);
      reused.setPosition(x, y);
      reused.setActive(true);
      reused.setVisible(true);
      reused.clearTint();
      reused.setAlpha(1);
      reused.setScale(1, 1);
      reused.setRotation(0);
      return reused;
    }
    return this.scene.add.sprite(x, y, textureKey);
  }

  private releaseLaserSprite(sprite: Phaser.GameObjects.Sprite): void {
    if (sprite && sprite.scene && this.laserSpritePool.length < 120) {
      sprite.setActive(false);
      sprite.setVisible(false);
      this.laserSpritePool.push(sprite);
      return;
    }
    sprite?.destroy();
  }

  public getLasers(): LaserProjectile[] {
    return this.lasers;
  }

  public getEnergyTrails(): EnergyTrailSegment[] {
    return this.energyTrails;
  }

  public removeLaser(index: number): void {
    const laser = this.lasers[index];
    if (laser) {
      this.releaseLaserSprite(laser.sprite);
      this.lasers.splice(index, 1);
    }
  }

  public reset(): void {
    for (const laser of this.lasers) {
      this.releaseLaserSprite(laser.sprite);
    }
    this.lasers = [];
    this.energyTrails = [];
    if (this.hasEnergyTrailsDrawn) {
      this.trailGraphics?.clear();
      this.hasEnergyTrailsDrawn = false;
    }
    this.missileTrailRenderer.reset();
    this.blasterTimer = 0;
    this.superMuzzleAlternate = 0;
    this.resetUpgrades();
  }

  public applyUpgrade(upgradeId: string, level = 1): void {
    if (this.appliedUpgrades.has(upgradeId)) return;
    this.appliedUpgrades.add(upgradeId);
    if (upgradeId === 'turret_explosive_shells') {
      this.hasExplosiveShells = true;
    } else if (upgradeId === 'turret_twin_cannon') {
      this.hasTwinCannon = true;
    } else if (upgradeId === 'turret_rapid_plasma') {
      this.hasRapidPlasma = true;
      this.cooldownMultiplier = 0.55;
    } else if (upgradeId === 'turret_piercing_slugs') {
      this.hasPiercing = true;
    } else if (upgradeId === 'overclocked_capacitor') {
      this.modFireRateMultiplier *= 1.0 + getModificationValue('overclocked_capacitor', level);
    } else if (upgradeId === 'reinforced_barrels') {
      this.modDamageMultiplier *= 1.0 + getModificationValue('reinforced_barrels', level);
      this.modFireRateMultiplier *= 0.9;
    } else if (upgradeId === 'annihilation_protocol') {
      this.hasAnnihilationProtocol = true;
      this.annihilationBossBonus = getModificationValue('annihilation_protocol', level);
    }
  }

  public resetUpgrades(): void {
    this.appliedUpgrades.clear();
    this.hasExplosiveShells = false;
    this.hasTwinCannon = false;
    this.hasRapidPlasma = false;
    this.hasPiercing = false;
    this.cooldownMultiplier = 1.0;
    this.modFireRateMultiplier = 1.0;
    this.modDamageMultiplier = 1.0;
    this.hasAnnihilationProtocol = false;
    this.annihilationBossBonus = 0;
  }

  public applyAssemblyStats(stats: CalculatedShipStats): void {
    this.bulletDamageBonus = stats.bulletDamageBonus;
    this.fireRateMultiplier = stats.fireRateMultiplier;
    this.bulletSpeedBonus = stats.bulletSpeedBonus;
    this.extraProjectiles = stats.extraProjectiles;
  }

  public handleBlasterFire(
    seconds: number,
    player: PlayerShip,
    nearestEnemy: EnemyShip | null,
    particleManager: ParticleManager,
    hasTarget = true,
  ): void {
    const baseCooldown = player.isSuperMode ? SUPER_BLASTER_COOLDOWN : BLASTER_COOLDOWN;
    const currentCooldown = (baseCooldown * this.cooldownMultiplier) / (this.fireRateMultiplier * this.modFireRateMultiplier);
    this.blasterTimer += seconds;
    if (this.blasterTimer < currentCooldown) return;

    if (!hasTarget) {
      this.blasterTimer = currentCooldown;
      return;
    }

    this.blasterTimer = 0;

    if (player.isSuperMode) {
      this.fireSuperBolt(player, nearestEnemy, particleManager);
    } else {
      const fireAngle = player.aimAngle;
      soundFx.playCannon();
      player.recoilOffset = 6.0;

      if (player.customAssembly && player.customAssembly.gunOffsets.length > 0) {
        // Динамический расчет точек огня для всех установленных пушек
        const rot = player.shipFacingAngle + Math.PI / 2;
        const cR = Math.cos(rot);
        const sR = Math.sin(rot);

        for (const gun of player.customAssembly.gunOffsets) {
          const gx = player.x + cR * gun.x - sR * gun.y;
          const gy = player.y + sR * gun.x + cR * gun.y;

          if (this.hasTwinCannon) {
            const sideAngle = fireAngle + Math.PI / 2;
            const x1 = gx + Math.cos(sideAngle) * 8;
            const y1 = gy + Math.sin(sideAngle) * 8;
            const x2 = gx - Math.cos(sideAngle) * 8;
            const y2 = gy - Math.sin(sideAngle) * 8;
            this.fireSingleBolt(x1, y1, fireAngle);
            this.fireSingleBolt(x2, y2, fireAngle);
            particleManager.spawnMuzzleFlash(x1, y1, fireAngle);
            particleManager.spawnMuzzleFlash(x2, y2, fireAngle);
          } else {
            this.fireSingleBolt(gx, gy, fireAngle);
            particleManager.spawnMuzzleFlash(gx, gy, fireAngle);
          }
        }
      } else {
        if (this.hasTwinCannon) {
          const muzzleDist = 26;
          const muzzleX = player.x + Math.cos(fireAngle) * muzzleDist;
          const muzzleY = player.y + Math.sin(fireAngle) * muzzleDist;
          const sideAngle = fireAngle + Math.PI / 2;
          const x1 = muzzleX + Math.cos(sideAngle) * 11;
          const y1 = muzzleY + Math.sin(sideAngle) * 11;
          const x2 = muzzleX - Math.cos(sideAngle) * 11;
          const y2 = muzzleY - Math.sin(sideAngle) * 11;

          this.fireSingleBolt(x1, y1, fireAngle);
          this.fireSingleBolt(x2, y2, fireAngle);
          particleManager.spawnMuzzleFlash(x1, y1, fireAngle);
          particleManager.spawnMuzzleFlash(x2, y2, fireAngle);
        } else {
          const muzzleDist = 28;
          const muzzleX = player.x + Math.cos(fireAngle) * muzzleDist;
          const muzzleY = player.y + Math.sin(fireAngle) * muzzleDist;

          this.fireSingleBolt(muzzleX, muzzleY, fireAngle);
          particleManager.spawnMuzzleFlash(muzzleX, muzzleY, fireAngle);
        }
      }
    }
  }

  private rightClickCooldownTimer = 0;

  public fireRightClickSalvo(player: PlayerShip, particleManager?: ParticleManager): void {
    if (this.rightClickCooldownTimer > 0) return;
    this.rightClickCooldownTimer = 0.16;

    soundFx.playSuperCannon();
    player.recoilOffset = 5.0;

    const fireAngle = player.aimAngle;
    const leftAngle = fireAngle - Math.PI / 2;
    const rightAngle = fireAngle + Math.PI / 2;

    const x1 = player.x + Math.cos(fireAngle) * 20 + Math.cos(leftAngle) * 13;
    const y1 = player.y + Math.sin(fireAngle) * 20 + Math.sin(leftAngle) * 13;
    const x2 = player.x + Math.cos(fireAngle) * 20 + Math.cos(rightAngle) * 13;
    const y2 = player.y + Math.sin(fireAngle) * 20 + Math.sin(rightAngle) * 13;
    const xCenter = player.x + Math.cos(fireAngle) * 28;
    const yCenter = player.y + Math.sin(fireAngle) * 28;

    this.fireSingleBolt(x1, y1, fireAngle);
    this.fireSingleBolt(x2, y2, fireAngle);
    this.fireSingleBolt(xCenter, yCenter, fireAngle);

    if (particleManager) {
      particleManager.spawnMuzzleFlash(x1, y1, fireAngle);
      particleManager.spawnMuzzleFlash(x2, y2, fireAngle);
      particleManager.spawnMuzzleFlash(xCenter, yCenter, fireAngle);
    }
  }

  public fireSingleBolt(x: number, y: number, angle: number): void {
    const spec = this.getActiveMissileSpec();
    const baseSpeed = this.hasRapidPlasma ? BLASTER_SPEED * 1.25 : BLASTER_SPEED;
    const speed = baseSpeed + this.bulletSpeedBonus;
    const sprite = this.acquireLaserSprite(x, y, spec.textureKey);
    sprite.setRotation(angle + Math.PI / 2);
    sprite.setScale(0.85, 0.85);
    sprite.setDepth(12);

    if (this.hasRapidPlasma && !this.equippedMissileId) {
      sprite.setTint(0x06b6d4);
    }

    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const bouncesLeft = spec.typeCode === '004' ? 1 : 0;
    const pierceCount = this.hasPiercing ? 2 : 1;

    this.lasers.push({
      sprite,
      vx,
      vy,
      lifetime: (BLASTER_RANGE * 1.15) / speed,
      damage: this.getBulletDamage(spec.damage),
      isExplosive: this.hasExplosiveShells,
      pierceCount,
      hitEnemies: pierceCount > 1 || bouncesLeft > 0 ? new Set() : undefined,
      missileTypeCode: spec.typeCode,
      missileRarity: spec.rarity,
      bouncesLeft,
      trailSpawnTimer: spec.typeCode === '001' ? 0.01 : undefined,
      visualTrailTimer: 0,
      trailPhase: 0,
      prevTrailX: x,
      prevTrailY: y,
      missileUid: this.nextMissileUid++,
      isSubProjectile: false,
    });
  }

  public spawnSubProjectile(
    x: number,
    y: number,
    angle: number,
    damage: number,
    rarity: MissileRarityRef = 'common',
    typeCode: MissileTypeCodeRef = '010',
    scale = 0.56,
    lifetime = 0.3,
    excludeEnemy?: EnemyShip,
  ): void {
    const colorFolder = MISSILE_RARITY_CONFIG[rarity]?.colorFolder || 'blue';
    const preferredKey = `missile_${colorFolder}_${typeCode}`;
    const textureKey = this.scene.textures.exists(preferredKey) ? preferredKey : 'player_missile';

    const speed = BLASTER_SPEED * 0.92 + this.bulletSpeedBonus;
    const sprite = this.acquireLaserSprite(x, y, textureKey);
    sprite.setRotation(angle + Math.PI / 2);
    sprite.setScale(scale, scale);
    sprite.setDepth(12);

    const hitEnemies = excludeEnemy ? new Set<EnemyShip>([excludeEnemy]) : undefined;

    this.lasers.push({
      sprite,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      lifetime,
      damage,
      isExplosive: false,
      pierceCount: 1,
      hitEnemies,
      missileTypeCode: typeCode,
      missileRarity: rarity,
      bouncesLeft: 0,
      visualTrailTimer: 0,
      trailPhase: 0,
      prevTrailX: x,
      prevTrailY: y,
      missileUid: this.nextMissileUid++,
      isSubProjectile: true,
    });
  }

  private fireSuperBolt(
    player: PlayerShip,
    _nearestEnemy: EnemyShip | null,
    particleManager: ParticleManager,
  ): void {
    soundFx.playSuperCannon();
    player.recoilOffset = 4.0;

    const spec = this.getActiveMissileSpec();
    const fireAngle = player.aimAngle;

    this.superMuzzleAlternate = (this.superMuzzleAlternate + 1) % 3;
    let muzzleX = player.x + Math.cos(fireAngle) * 28;
    let muzzleY = player.y + Math.sin(fireAngle) * 28;

    if (this.superMuzzleAlternate === 1) {
      const leftAngle = fireAngle - Math.PI / 2;
      muzzleX = player.x + Math.cos(fireAngle) * 22 + Math.cos(leftAngle) * 12;
      muzzleY = player.y + Math.sin(fireAngle) * 22 + Math.sin(leftAngle) * 12;
    } else if (this.superMuzzleAlternate === 2) {
      const rightAngle = fireAngle + Math.PI / 2;
      muzzleX = player.x + Math.cos(fireAngle) * 22 + Math.cos(rightAngle) * 12;
      muzzleY = player.y + Math.sin(fireAngle) * 22 + Math.sin(rightAngle) * 12;
    }

    const sprite = this.acquireLaserSprite(muzzleX, muzzleY, spec.textureKey);
    sprite.setRotation(fireAngle + Math.PI / 2);
    sprite.setScale(1.05, 1.05);
    sprite.setDepth(12);

    const vx = Math.cos(fireAngle) * SUPER_BLASTER_SPEED;
    const vy = Math.sin(fireAngle) * SUPER_BLASTER_SPEED;
    const levelBonusScale = 1 + Math.max(0, player.levelDamageScaleBonus || 0) * 0.5;
    const superDamage =
      (SUPER_BLASTER_DAMAGE + Math.max(0, spec.damage - BLASTER_DAMAGE)) * levelBonusScale;
    const bouncesLeft = spec.typeCode === '004' ? 1 : 0;
    const pierceCount = this.hasPiercing ? 2 : 1;

    this.lasers.push({
      sprite,
      vx,
      vy,
      lifetime: BLASTER_RANGE / SUPER_BLASTER_SPEED,
      damage: this.getBulletDamage(superDamage),
      isExplosive: this.hasExplosiveShells,
      pierceCount,
      hitEnemies: pierceCount > 1 || bouncesLeft > 0 ? new Set() : undefined,
      missileTypeCode: spec.typeCode,
      missileRarity: spec.rarity,
      bouncesLeft,
      trailSpawnTimer: spec.typeCode === '001' ? 0.01 : undefined,
      visualTrailTimer: 0,
      trailPhase: 0,
      prevTrailX: muzzleX,
      prevTrailY: muzzleY,
      missileUid: this.nextMissileUid++,
      isSubProjectile: false,
    });

    particleManager.spawnMuzzleFlash(muzzleX, muzzleY, fireAngle);
  }

  /**
   * Способность «Ракетный веер»: залп 7 самонаводящихся микроракет.
   */
  public fireHomingSwarm(
    player: PlayerShip,
    enemies: EnemyShip[],
    particleManager?: ParticleManager,
    damageScale = 1.0,
  ): void {
    soundFx.playSuperCannon();
    const count = 7;
    const baseAngle = player.aimAngle;
    const spreadSpan = Math.PI * 0.72;
    const speed = 560;
    const activeEnemies = enemies.filter((e) => e.sprite?.active && e.hp > 0);

    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) - 0.5 : 0;
      const angle = baseAngle + t * spreadSpan;
      const sx = player.x + Math.cos(angle) * 20;
      const sy = player.y + Math.sin(angle) * 20;

      const sprite = this.acquireLaserSprite(sx, sy, 'player_missile');
      sprite.setRotation(angle + Math.PI / 2);
      sprite.setScale(0.75, 0.75);
      sprite.setTint(0xfb7185);
      sprite.setDepth(12);

      const target =
        activeEnemies.length > 0 ? activeEnemies[i % activeEnemies.length] : null;

      this.lasers.push({
        sprite,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        lifetime: 2.2,
        damage: this.getBulletDamage(8.0 * damageScale),
        isExplosive: true,
        pierceCount: 1,
        missileTypeCode: '003',
        missileRarity: 'rare',
        bouncesLeft: 0,
        visualTrailTimer: 0,
        trailPhase: 0,
        prevTrailX: sx,
        prevTrailY: sy,
        missileUid: this.nextMissileUid++,
        isSubProjectile: true,
        isHoming: true,
        homingTarget: target,
      });

      particleManager?.spawnMuzzleFlash(sx, sy, angle);
    }
  }

  /**
   * Одиночный снаряд (для дрона-турели или отражённых снарядов зеркального купола).
   */
  public fireAbilityBolt(
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    tint = 0x60a5fa,
  ): void {
    const sprite = this.acquireLaserSprite(x, y, 'player_missile');
    sprite.setRotation(angle + Math.PI / 2);
    sprite.setScale(0.7, 0.7);
    sprite.setTint(tint);
    sprite.setDepth(12);

    this.lasers.push({
      sprite,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      lifetime: 1.4,
      damage,
      isExplosive: false,
      pierceCount: 1,
      visualTrailTimer: 0,
      trailPhase: 0,
      prevTrailX: x,
      prevTrailY: y,
      missileUid: this.nextMissileUid++,
      isSubProjectile: true,
    });
  }

  public update(seconds: number, enemies?: EnemyShip[]): void {
    if (this.rightClickCooldownTimer > 0) {
      this.rightClickCooldownTimer -= seconds;
    }
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const laser = this.lasers[i];
      if (laser.isHoming) {
        let target = laser.homingTarget;
        if ((!target || !target.sprite?.active || target.hp <= 0) && enemies && enemies.length > 0) {
          let bestDistSq = 650 * 650;
          target = null;
          for (const candidate of enemies) {
            if (!candidate.sprite?.active || candidate.hp <= 0) continue;
            const dx = candidate.sprite.x - laser.sprite.x;
            const dy = candidate.sprite.y - laser.sprite.y;
            const dSq = dx * dx + dy * dy;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              target = candidate;
            }
          }
          laser.homingTarget = target;
        }
        if (target && target.sprite?.active && target.hp > 0) {
          const speed = Math.hypot(laser.vx, laser.vy) || 520;
          const curAngle = Math.atan2(laser.vy, laser.vx);
          const desiredAngle = Phaser.Math.Angle.Between(
            laser.sprite.x,
            laser.sprite.y,
            target.sprite.x,
            target.sprite.y,
          );
          const diff = Phaser.Math.Angle.Wrap(desiredAngle - curAngle);
          const maxTurn = 6.5 * seconds;
          const newAngle = curAngle + Phaser.Math.Clamp(diff, -maxTurn, maxTurn);
          laser.vx = Math.cos(newAngle) * speed;
          laser.vy = Math.sin(newAngle) * speed;
          laser.sprite.setRotation(newAngle + Math.PI / 2);
        }
      }
      laser.sprite.x += laser.vx * seconds;
      laser.sprite.y += laser.vy * seconds;
      laser.lifetime -= seconds;

      // 001: Энергетическая ракета оставляет энергетический след на 0.5 сек
      if (laser.missileTypeCode === '001' && !laser.isSubProjectile) {
        laser.trailSpawnTimer = (laser.trailSpawnTimer ?? 0) - seconds;
        if (laser.trailSpawnTimer <= 0) {
          laser.trailSpawnTimer = 0.045;
          const color =
            laser.missileRarity === 'legendary'
              ? 0xf87171
              : laser.missileRarity === 'rare'
                ? 0x34d399
                : 0x38bdf8;
          const uid = laser.missileUid ?? 0;
          let prevX: number | undefined;
          let prevY: number | undefined;
          for (let j = this.energyTrails.length - 1; j >= 0; j--) {
            if (this.energyTrails[j].missileUid === uid) {
              prevX = this.energyTrails[j].x;
              prevY = this.energyTrails[j].y;
              break;
            }
          }
          this.energyTrails.push({
            missileUid: uid,
            x: laser.sprite.x,
            y: laser.sprite.y,
            prevX,
            prevY,
            life: 0.5,
            maxLife: 0.5,
            radius: 15,
            damage: Math.max(0.25, (laser.damage ?? BLASTER_DAMAGE) * 0.25),
            color,
            hitTickMap: new Map(),
          });
        }
      }

      this.missileTrailRenderer.emitForProjectile(laser, seconds);

      if (laser.lifetime <= 0) {
        this.removeLaser(i);
      }
    }

    // Обновление и отрисовка уникальных визуальных шлейфов для каждой ракеты
    this.missileTrailRenderer.update(seconds);

    // Обновление и отрисовка энергетического следа (ракета 001)
    if (this.trailGraphics) {
      if (this.energyTrails.length > 0 || this.hasEnergyTrailsDrawn) {
        this.trailGraphics.clear();
        this.hasEnergyTrailsDrawn = false;
      }
      for (let t = this.energyTrails.length - 1; t >= 0; t--) {
        const seg = this.energyTrails[t];
        seg.life -= seconds;
        if (seg.life <= 0) {
          this.energyTrails.splice(t, 1);
          continue;
        }
        this.hasEnergyTrailsDrawn = true;
        seg.hitTickMap.forEach((cd, enemy) => {
          const next = cd - seconds;
          if (next <= 0) seg.hitTickMap.delete(enemy);
          else seg.hitTickMap.set(enemy, next);
        });
        const ratio = seg.life / seg.maxLife;
        if (seg.prevX !== undefined && seg.prevY !== undefined) {
          this.trailGraphics.lineStyle(8 * ratio, seg.color, 0.28 * ratio);
          this.trailGraphics.lineBetween(seg.prevX, seg.prevY, seg.x, seg.y);
          this.trailGraphics.lineStyle(2.5 * ratio, 0xffffff, 0.45 * ratio);
          this.trailGraphics.lineBetween(seg.prevX, seg.prevY, seg.x, seg.y);
        }
        this.trailGraphics.fillStyle(seg.color, 0.22 * ratio);
        this.trailGraphics.fillCircle(seg.x, seg.y, seg.radius * (0.65 + ratio * 0.35));
        this.trailGraphics.fillStyle(0xffffff, 0.38 * ratio);
        this.trailGraphics.fillCircle(seg.x, seg.y, seg.radius * 0.32 * ratio);
      }
    }
  }

  public destroy(): void {
    this.reset();
    for (const s of this.laserSpritePool) {
      s.destroy();
    }
    this.laserSpritePool = [];
    this.missileTrailRenderer.destroy();
    if (this.trailGraphics) {
      this.trailGraphics.destroy();
      this.trailGraphics = null;
    }
  }
}
