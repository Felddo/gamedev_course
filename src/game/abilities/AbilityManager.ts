import Phaser from 'phaser';
import { soundFx } from '../audio';
import { MAP_WIDTH, MAP_HEIGHT, SUPER_DURATION } from '../constants';
import { PlayerShip } from '../PlayerShip';
import { WeaponSystem } from '../WeaponSystem';
import { EnemyManager } from '../EnemyManager';
import { MeteorManager } from '../MeteorManager';
import { ScrapManager } from '../ScrapManager';
import { XpManager } from '../XpManager';
import { ParticleManager } from '../ParticleManager';
import { EnemyShip } from '../types';
import { campaignManager } from '../campaign/CampaignManager';
import { AbilityId, ShipAbility, getAbilityById } from './abilitiesData';

export interface AbilitySlotRuntime {
  slotIndex: 0 | 1 | 2;
  ability: ShipAbility | null;
  cooldownTimer: number;
  maxCooldown: number;
  durationTimer: number;
  maxDuration: number;
  isActive: boolean;
}

export interface AbilityContext {
  playerShip: PlayerShip;
  weaponSystem: WeaponSystem;
  enemyManager: EnemyManager;
  meteorManager: MeteorManager;
  scrapManager: ScrapManager;
  xpManager: XpManager;
  particleManager: ParticleManager;
  onEnemyKilled: (
    scoreGained: number,
    ex: number,
    ey: number,
    enemyType?: EnemyShip['type'],
    isBoss?: boolean,
  ) => void;
  onScoreGained: (score: number) => void;
}

interface ActiveDrone {
  x: number;
  y: number;
  life: number;
  fireTimer: number;
  angle: number;
}

interface ActiveGravitySingularity {
  x: number;
  y: number;
  life: number;
  radius: number;
}

export class AbilityManager {
  private scene: Phaser.Scene;
  private slots: [AbilitySlotRuntime, AbilitySlotRuntime, AbilitySlotRuntime];
  private fxGraphics: Phaser.GameObjects.Graphics;

  private beamTickTimer = 0;
  private nanoHealAccumulator = 0;
  private activeDrones: ActiveDrone[] = [];
  private activeSingularities: ActiveGravitySingularity[] = [];
  private timeAccum = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.fxGraphics = this.scene.add.graphics();
    this.fxGraphics.setDepth(14);
    this.slots = [0, 1, 2].map((idx) => ({
      slotIndex: idx as 0 | 1 | 2,
      ability: null,
      cooldownTimer: 0,
      maxCooldown: 0,
      durationTimer: 0,
      maxDuration: 0,
      isActive: false,
    })) as [AbilitySlotRuntime, AbilitySlotRuntime, AbilitySlotRuntime];
  }

  public syncFromCampaign(): void {
    const unlockedIds = campaignManager.getUnlockedAbilityIds();
    for (let i = 0; i < 3; i++) {
      const id = unlockedIds[i];
      const ability = id ? getAbilityById(id) ?? null : null;
      const slot = this.slots[i];
      if (slot.ability?.id !== ability?.id) {
        slot.ability = ability;
        slot.cooldownTimer = 0;
        slot.durationTimer = 0;
        slot.isActive = false;
        slot.maxCooldown = ability ? ability.cooldown : 0;
        slot.maxDuration = ability ? ability.duration : 0;
      }
    }
    this.emitHudState();
  }

  public reset(): void {
    for (const slot of this.slots) {
      slot.cooldownTimer = 0;
      slot.durationTimer = 0;
      slot.isActive = false;
    }
    this.beamTickTimer = 0;
    this.nanoHealAccumulator = 0;
    this.activeDrones = [];
    this.activeSingularities = [];
    this.fxGraphics.clear();
    this.syncFromCampaign();
  }

  private getAbilityDamageScale(playerShip: PlayerShip): number {
    return 1 + (playerShip.installedStats?.abilityDamageBonus || 0);
  }

  private getAbilityCooldownScale(playerShip: PlayerShip): number {
    return 1 / (1 + (playerShip.installedStats?.abilityOverdriveBonus || 0));
  }

  public tryTriggerSlot(slotIndex: 0 | 1 | 2, ctx: AbilityContext): void {
    const slot = this.slots[slotIndex];
    if (!slot || !slot.ability) return;
    if (slot.isActive || slot.cooldownTimer > 0) return;
    if (ctx.playerShip.isGameOver || this.scene.scene.isPaused()) return;
    if (ctx.playerShip.isInStasis && slot.ability.id !== 'stasis_cocoon') return;

    this.activateAbility(slot, ctx);
    this.emitHudState();
  }

  private activateAbility(slot: AbilitySlotRuntime, ctx: AbilityContext): void {
    const ability = slot.ability;
    if (!ability) return;

    const { playerShip, weaponSystem, enemyManager, particleManager } = ctx;
    const id: AbilityId = ability.id;
    const cdScale = this.getAbilityCooldownScale(playerShip);
    const scaledCooldown = ability.cooldown * cdScale;

    switch (id) {
      case 'boost': {
        playerShip.tryTriggerDash(particleManager);
        slot.isActive = true;
        slot.maxDuration = ability.duration;
        slot.durationTimer = ability.duration;
        slot.maxCooldown =
          scaledCooldown *
          playerShip.dashCooldownMultiplier *
          (playerShip.installedStats?.dashCooldownMultiplier || 1.0);
        slot.cooldownTimer = 0;
        break;
      }

      case 'overdrive': {
        playerShip.tryTriggerSuperMode(particleManager);
        const totalDur = SUPER_DURATION + (playerShip.installedStats?.superDurationBonus || 0);
        slot.isActive = true;
        slot.maxDuration = totalDur;
        slot.durationTimer = totalDur;
        slot.maxCooldown = scaledCooldown;
        slot.cooldownTimer = 0;
        break;
      }

      case 'phase_blink': {
        const dir = playerShip.getMoveDirectionVector();
        const startX = playerShip.x;
        const startY = playerShip.y;
        const blinkDist = 260;
        const targetX = Phaser.Math.Clamp(startX + dir.dx * blinkDist, 120, MAP_WIDTH - 120);
        const targetY = Phaser.Math.Clamp(startY + dir.dy * blinkDist, 120, MAP_HEIGHT - 120);

        soundFx.playRocketBoost();
        this.spawnRing(startX, startY, 58, 0x22d3ee);
        particleManager.spawnSparkBurst(startX, startY);

        playerShip.teleportTo(targetX, targetY);
        playerShip.invulnTimer = Math.max(playerShip.invulnTimer, 0.45);
        enemyManager.pushEnemiesAway(targetX, targetY, 120, 380);

        this.spawnRing(targetX, targetY, 72, 0x67e8f9);
        particleManager.spawnSparkBurst(targetX, targetY);
        this.scene.cameras.main.shake(120, 0.005);

        slot.maxCooldown = scaledCooldown;
        slot.cooldownTimer = scaledCooldown;
        break;
      }

      case 'ram_brake': {
        soundFx.playRocketBoost();
        playerShip.isRamming = true;
        slot.isActive = true;
        slot.maxDuration = ability.duration;
        slot.durationTimer = ability.duration;
        slot.maxCooldown = scaledCooldown;
        this.spawnRing(playerShip.x, playerShip.y, 65, 0xfb923c);
        break;
      }

      case 'missile_swarm': {
        weaponSystem.fireHomingSwarm(
          playerShip,
          enemyManager.getEnemies(),
          particleManager,
          this.getAbilityDamageScale(playerShip),
        );
        this.scene.cameras.main.shake(140, 0.006);
        slot.maxCooldown = scaledCooldown;
        slot.cooldownTimer = scaledCooldown;
        break;
      }

      case 'ion_beam': {
        soundFx.playSuperTransform();
        this.beamTickTimer = 0;
        slot.isActive = true;
        slot.maxDuration = ability.duration;
        slot.durationTimer = ability.duration;
        slot.maxCooldown = scaledCooldown;
        break;
      }

      case 'drone_turret': {
        soundFx.playSuperReady();
        this.activeDrones.push({
          x: playerShip.x,
          y: playerShip.y,
          life: ability.duration,
          fireTimer: 0.1,
          angle: playerShip.aimAngle,
        });
        this.spawnRing(playerShip.x, playerShip.y, 48, 0xa3e635);
        slot.isActive = true;
        slot.maxDuration = ability.duration;
        slot.durationTimer = ability.duration;
        slot.maxCooldown = scaledCooldown;
        break;
      }

      case 'mirror_shield': {
        soundFx.playSuperReady();
        playerShip.isMirrorShieldActive = true;
        slot.isActive = true;
        slot.maxDuration = ability.duration;
        slot.durationTimer = ability.duration;
        slot.maxCooldown = scaledCooldown;
        this.spawnRing(playerShip.x, playerShip.y, 58, 0x60a5fa);
        break;
      }

      case 'nano_repair': {
        soundFx.playUpgradeSelect();
        playerShip.abilityDamageReduction = 0.4;
        this.nanoHealAccumulator = 0;
        slot.isActive = true;
        slot.maxDuration = ability.duration;
        slot.durationTimer = ability.duration;
        slot.maxCooldown = scaledCooldown;
        this.spawnRing(playerShip.x, playerShip.y, 54, 0x4ade80);
        break;
      }

      case 'stasis_cocoon': {
        soundFx.playSuperReady();
        playerShip.isInStasis = true;
        slot.isActive = true;
        slot.maxDuration = ability.duration;
        slot.durationTimer = ability.duration;
        slot.maxCooldown = scaledCooldown;
        this.spawnRing(playerShip.x, playerShip.y, 56, 0xa78bfa);
        break;
      }

      case 'emp_pulse': {
        soundFx.playExplosion();
        this.scene.cameras.main.shake(180, 0.008);
        enemyManager.triggerEmpPulse(
          playerShip.x,
          playerShip.y,
          380,
          12 * this.getAbilityDamageScale(playerShip),
          3.0,
          particleManager,
          ctx.onEnemyKilled,
        );
        slot.maxCooldown = scaledCooldown;
        slot.cooldownTimer = scaledCooldown;
        break;
      }

      case 'gravity_magnet': {
        soundFx.playSuperTransform();
        const vortexX = Phaser.Math.Clamp(
          playerShip.x + Math.cos(playerShip.aimAngle) * 160,
          120,
          MAP_WIDTH - 120,
        );
        const vortexY = Phaser.Math.Clamp(
          playerShip.y + Math.sin(playerShip.aimAngle) * 160,
          120,
          MAP_HEIGHT - 120,
        );
        enemyManager.addGravityWell(vortexX, vortexY, 460, ability.duration, 240, 0xe879f9);
        this.activeSingularities.push({
          x: vortexX,
          y: vortexY,
          life: ability.duration,
          radius: 460,
        });
        slot.isActive = true;
        slot.maxDuration = ability.duration;
        slot.durationTimer = ability.duration;
        slot.maxCooldown = scaledCooldown;
        break;
      }
    }
  }

  public update(seconds: number, ctx: AbilityContext): void {
    this.timeAccum += seconds;
    this.fxGraphics.clear();

    const { playerShip, weaponSystem, enemyManager, meteorManager, scrapManager, xpManager, particleManager } = ctx;

    // 1. Обновление таймеров слотов способностей
    for (const slot of this.slots) {
      if (!slot.ability) continue;

      if (slot.isActive) {
        slot.durationTimer = Math.max(0, slot.durationTimer - seconds);

        // Активные эффекты способностей
        this.updateActiveAbilityEffect(slot.ability.id, seconds, ctx);

        if (slot.durationTimer <= 0) {
          this.deactivateAbility(slot, ctx);
        }
      } else if (slot.cooldownTimer > 0) {
        const prev = slot.cooldownTimer;
        slot.cooldownTimer = Math.max(0, slot.cooldownTimer - seconds);
        if (prev > 0 && slot.cooldownTimer === 0) {
          soundFx.playDashReady();
        }
      }
    }

    // 2. Обновление автономных дронов-турелей
    for (let i = this.activeDrones.length - 1; i >= 0; i--) {
      const drone = this.activeDrones[i];
      drone.life -= seconds;
      if (drone.life <= 0) {
        this.spawnRing(drone.x, drone.y, 28, 0xa3e635);
        this.activeDrones.splice(i, 1);
        continue;
      }

      drone.fireTimer -= seconds;
      const target = enemyManager.findNearestEnemy(drone.x, drone.y, 440);
      if (target && target.sprite?.active) {
        drone.angle = Phaser.Math.Angle.Between(drone.x, drone.y, target.sprite.x, target.sprite.y);
        if (drone.fireTimer <= 0) {
          drone.fireTimer = 0.32;
          weaponSystem.fireAbilityBolt(
            drone.x,
            drone.y,
            drone.angle,
            760,
            weaponSystem.getBulletDamage(3.5 * this.getAbilityDamageScale(playerShip)),
            0xa3e635,
          );
          soundFx.playSuperCannon();
        }
      } else {
        drone.angle += 2.2 * seconds;
      }

      // Отрисовка дрона
      const pulse = 1 + Math.sin(this.timeAccum * 8) * 0.1;
      this.fxGraphics.lineStyle(2, 0xa3e635, 0.9);
      this.fxGraphics.fillStyle(0x1a2e05, 0.85);
      this.fxGraphics.fillCircle(drone.x, drone.y, 12 * pulse);
      this.fxGraphics.strokeCircle(drone.x, drone.y, 12 * pulse);
      this.fxGraphics.lineStyle(2.5, 0xecfccb, 0.95);
      this.fxGraphics.lineBetween(
        drone.x,
        drone.y,
        drone.x + Math.cos(drone.angle) * 16,
        drone.y + Math.sin(drone.angle) * 16,
      );
    }

    // 3. Обновление гравитационных воронок (стяжка метеоров, лома и опыта)
    for (let i = this.activeSingularities.length - 1; i >= 0; i--) {
      const sing = this.activeSingularities[i];
      sing.life -= seconds;
      if (sing.life <= 0) {
        soundFx.playExplosion();
        enemyManager.applyAreaBurst(
          sing.x,
          sing.y,
          220,
          22 * this.getAbilityDamageScale(playerShip),
          particleManager,
          ctx.onEnemyKilled,
          380,
          0xe879f9,
        );
        this.activeSingularities.splice(i, 1);
        continue;
      }

      meteorManager.pullToward(sing.x, sing.y, sing.radius, 240, seconds);
      scrapManager.pullToward(sing.x, sing.y, sing.radius, 360, seconds);
      xpManager.pullToward(sing.x, sing.y, sing.radius, 360, seconds);
    }

    this.emitHudState();
  }

  private updateActiveAbilityEffect(id: AbilityId, seconds: number, ctx: AbilityContext): void {
    const { playerShip, enemyManager, meteorManager, particleManager } = ctx;

    switch (id) {
      case 'ram_brake': {
        const r = 34 + Math.sin(this.timeAccum * 20) * 3;
        this.fxGraphics.lineStyle(3, 0xfb923c, 0.9);
        this.fxGraphics.strokeCircle(playerShip.x, playerShip.y, r);
        this.fxGraphics.lineStyle(1.5, 0xfed7aa, 0.7);
        this.fxGraphics.strokeCircle(playerShip.x, playerShip.y, r + 6);
        break;
      }

      case 'ion_beam': {
        const x1 = playerShip.x + Math.cos(playerShip.aimAngle) * 24;
        const y1 = playerShip.y + Math.sin(playerShip.aimAngle) * 24;
        const beamLen = 640;
        const x2 = x1 + Math.cos(playerShip.aimAngle) * beamLen;
        const y2 = y1 + Math.sin(playerShip.aimAngle) * beamLen;

        // Отрисовка ионного луча
        const flicker = 0.85 + Math.sin(this.timeAccum * 40) * 0.15;
        this.fxGraphics.lineStyle(22 * flicker, 0x0ea5e9, 0.28);
        this.fxGraphics.lineBetween(x1, y1, x2, y2);
        this.fxGraphics.lineStyle(11 * flicker, 0x38bdf8, 0.65);
        this.fxGraphics.lineBetween(x1, y1, x2, y2);
        this.fxGraphics.lineStyle(4, 0xe0f2fe, 0.95);
        this.fxGraphics.lineBetween(x1, y1, x2, y2);

        this.beamTickTimer -= seconds;
        if (this.beamTickTimer <= 0) {
          this.beamTickTimer = 0.12;
          const beamDmg = 5.0 * this.getAbilityDamageScale(playerShip);
          enemyManager.applyBeamDamage(x1, y1, x2, y2, 20, beamDmg, particleManager, ctx.onEnemyKilled);
          meteorManager.applyBeamDamage(x1, y1, x2, y2, 20, beamDmg, particleManager, ctx.onScoreGained);
        }
        break;
      }

      case 'mirror_shield': {
        const r = 36 + Math.sin(this.timeAccum * 14) * 2;
        this.fxGraphics.fillStyle(0x3b82f6, 0.14);
        this.fxGraphics.fillCircle(playerShip.x, playerShip.y, r);
        this.fxGraphics.lineStyle(2.8, 0x60a5fa, 0.92);
        this.fxGraphics.strokeCircle(playerShip.x, playerShip.y, r);
        break;
      }

      case 'nano_repair': {
        const totalHeal = playerShip.maxHp * 0.35;
        const healRate = totalHeal / 4.0;
        this.nanoHealAccumulator += healRate * seconds;
        if (this.nanoHealAccumulator >= 1) {
          const whole = Math.floor(this.nanoHealAccumulator);
          this.nanoHealAccumulator -= whole;
          playerShip.heal(whole);
        }
        const r = 30 + Math.sin(this.timeAccum * 10) * 3;
        this.fxGraphics.lineStyle(2, 0x4ade80, 0.75);
        this.fxGraphics.strokeCircle(playerShip.x, playerShip.y, r);
        break;
      }

      case 'stasis_cocoon': {
        const r = 34;
        this.fxGraphics.fillStyle(0x7c3aed, 0.28);
        this.fxGraphics.fillCircle(playerShip.x, playerShip.y, r);
        this.fxGraphics.lineStyle(3, 0xa78bfa, 0.95);
        this.fxGraphics.strokeCircle(playerShip.x, playerShip.y, r);
        break;
      }

      default:
        break;
    }
  }

  private deactivateAbility(slot: AbilitySlotRuntime, ctx: AbilityContext): void {
    slot.isActive = false;
    slot.durationTimer = 0;
    slot.cooldownTimer = slot.maxCooldown;

    const id = slot.ability?.id;
    const { playerShip, enemyManager, particleManager } = ctx;

    if (id === 'ram_brake') {
      playerShip.isRamming = false;
    } else if (id === 'mirror_shield') {
      playerShip.isMirrorShieldActive = false;
    } else if (id === 'nano_repair') {
      playerShip.abilityDamageReduction = 0;
    } else if (id === 'stasis_cocoon') {
      playerShip.isInStasis = false;
      soundFx.playExplosion();
      this.scene.cameras.main.shake(180, 0.008);
      enemyManager.triggerStasisShockwave(
        playerShip.x,
        playerShip.y,
        250,
        25 * this.getAbilityDamageScale(playerShip),
        particleManager,
        ctx.onEnemyKilled,
      );
    }
  }

  private spawnRing(x: number, y: number, radius: number, color: number): void {
    const ring = this.scene.add.circle(x, y, Math.max(10, radius * 0.25), color, 0.2);
    ring.setStrokeStyle(2.5, color, 0.95);
    ring.setDepth(14);
    this.scene.tweens.add({
      targets: ring,
      scale: radius / Math.max(10, radius * 0.25),
      alpha: 0,
      duration: 240,
      onComplete: () => ring.destroy(),
    });
  }

  public emitHudState(): void {
    window.dispatchEvent(
      new CustomEvent('ability-hud-state', {
        detail: {
          slots: this.slots.map((slot) => ({
            unlocked: Boolean(slot.ability),
            abilityId: slot.ability?.id,
            name: slot.ability?.name,
            iconSvg: slot.ability?.iconSvg,
            accentColor: slot.ability?.accentColor,
            cooldown: slot.cooldownTimer,
            maxCooldown: slot.maxCooldown,
            duration: slot.durationTimer,
            maxDuration: slot.maxDuration,
            isReady: Boolean(slot.ability) && !slot.isActive && slot.cooldownTimer <= 0,
            isActive: slot.isActive,
          })),
        },
      }),
    );
  }

  public destroy(): void {
    this.fxGraphics.destroy();
  }
}
