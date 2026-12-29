import Phaser from 'phaser';
import { soundFx } from './audio';
import { MAP_WIDTH, MAP_HEIGHT } from './constants';
import { EnemyShip } from './types';
import { PlayerShip } from './PlayerShip';
import { ParticleManager } from './ParticleManager';

export type BossSummonType = 'scout' | 'interceptor' | 'assault' | 'frigate' | 'destroyer';

export interface BossBridge {
  fireSingleShot: (
    enemy: EnemyShip,
    angle: number,
    speed: number,
    damage: number,
    particleManager?: ParticleManager,
  ) => void;
  fireSpreadSalvo: (
    enemy: EnemyShip,
    centerAngle: number,
    count: number,
    spreadStep: number,
    speed: number,
    damage: number,
    particleManager?: ParticleManager,
  ) => void;
  fireCompactSalvo: (
    enemy: EnemyShip,
    angle: number,
    count: number,
    spacing: number,
    speed: number,
    damage: number,
    particleManager?: ParticleManager,
  ) => void;
  fireEnemyBullet: (
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    particleManager?: ParticleManager,
  ) => void;
  spawnBossSummon: (
    type: BossSummonType,
    x: number,
    y: number,
    impulseVx: number,
    impulseVy: number,
    shieldTag?: string,
  ) => void;
  countActiveBossSummons: () => number;
  hasLivingShieldEscorts: (tag: string) => boolean;
}

interface ClusterMissile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  splitCount: number;
  splitDamage: number;
  splitSpeed: number;
  color: number;
}

interface BossMine {
  x: number;
  y: number;
  armTimer: number;
  life: number;
  maxLife: number;
  radius: number;
  damage: number;
}

interface HostileGravityWell {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  pullForce: number;
}

interface BossRuntimeState {
  bossRef: EnemyShip;
  pattern: 'spread' | 'compact' | 'flagship';
  phase: number;
  strafeSign: number;
  strafeFlipTimer: number;
  salvoToggle: boolean;

  // Отслеживание скорости игрока для упреждения
  prevPlayerX: number | null;
  prevPlayerY: number | null;
  playerVx: number;
  playerVy: number;

  // Крейсер (Босс 1)
  clusterTimer: number;
  clusterChargeTimer: number;
  dashCooldownTimer: number;
  dashState: 'idle' | 'telegraph' | 'dashing';
  dashStateTimer: number;
  dashAngle: number;
  mineDropTimer: number;

  // Авианосец (Босс 2)
  compactFollowupTimer: number;
  summonTimer: number;
  shieldCooldownTimer: number;
  shieldActiveTimer: number;
  shieldTag: string;

  // Флагман (Босс 3)
  spiralActive: boolean;
  spiralStepsLeft: number;
  spiralStepTimer: number;
  spiralAngle: number;
  rapidBurstLeft: number;
  rapidBurstTimer: number;
  beamCooldownTimer: number;
  beamState: 'idle' | 'telegraph' | 'firing';
  beamStateTimer: number;
  beamAngle: number;
  beamReflectCooldown: number;
  gravityCooldownTimer: number;
  ringCooldownTimer: number;
  ringFollowupTimer: number;
}

const MAX_ACTIVE_BOSS_SUMMONS = 8;
const CRUISER_DASH_SPEED = 350;
const CRUISER_DASH_DURATION = 1.95; // 3x длиннее исходного рывка (0.65с -> 1.95с)
const CRUISER_DASH_MINE_INTERVAL = 0.22;
const CRUISER_DASH_TELEGRAPH_LENGTH = 720;

/**
 * Контроллер многофазного ИИ боссов:
 * - Босс 1 («Ракетный крейсер»): чередующийся веер, кластерные ракеты, форсаж-таран с минами
 * - Босс 2 («Ударный авианосец»): сдвоенный параллельный залп с упреждением, частый выпуск эскадрильи, энергощит с эскортом
 * - Босс 3 («Флагманский линкор»): 3 фазы, спиральный залп, ионный луч с телеграфом, гравитационные воронки, частый призыв и кольцевой шквал
 */
export class BossController {
  private scene: Phaser.Scene;
  private graphics: Phaser.GameObjects.Graphics;
  private hasDrawn = false;
  private state: BossRuntimeState | null = null;
  private clusterMissiles: ClusterMissile[] = [];
  private mines: BossMine[] = [];
  private gravityWells: HostileGravityWell[] = [];
  private animTime = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.graphics = this.scene.add.graphics();
    this.graphics.setDepth(10.5);
  }

  public reset(): void {
    this.state = null;
    this.clusterMissiles = [];
    this.mines = [];
    this.gravityWells = [];
    this.animTime = 0;
    if (this.hasDrawn) {
      this.graphics.clear();
      this.hasDrawn = false;
    }
  }

  public initBoss(boss: EnemyShip): void {
    this.reset();
    const pattern: 'spread' | 'compact' | 'flagship' =
      boss.shootPattern === 'compact' || boss.shootPattern === 'flagship'
        ? boss.shootPattern
        : 'spread';
    boss.bossPhase = 1;
    this.state = {
      bossRef: boss,
      pattern,
      phase: 1,
      strafeSign: Math.random() < 0.5 ? 1 : -1,
      strafeFlipTimer: 4.5,
      salvoToggle: false,

      prevPlayerX: null,
      prevPlayerY: null,
      playerVx: 0,
      playerVy: 0,

      clusterTimer: 3.5,
      clusterChargeTimer: 0,
      dashCooldownTimer: 3.5,
      dashState: 'idle',
      dashStateTimer: 0,
      dashAngle: 0,
      mineDropTimer: 0,

      compactFollowupTimer: -1,
      summonTimer: pattern === 'compact' ? 2.4 : 4.0,
      shieldCooldownTimer: 1.5,
      shieldActiveTimer: 0,
      shieldTag: 'boss2_shield_escort',

      spiralActive: false,
      spiralStepsLeft: 0,
      spiralStepTimer: 0,
      spiralAngle: 0,
      rapidBurstLeft: 0,
      rapidBurstTimer: 0,
      beamCooldownTimer: 4.5,
      beamState: 'idle',
      beamStateTimer: 0,
      beamAngle: 0,
      beamReflectCooldown: 0,
      gravityCooldownTimer: 5.5,
      ringCooldownTimer: 3.5,
      ringFollowupTimer: -1,
    };
  }

  public onBossDestroyed(): void {
    this.reset();
  }

  /**
   * Возвращает смещение (dx, dy) босса на текущем кадре с учётом тактического позиционирования и рывков.
   */
  public computeMovement(
    boss: EnemyShip,
    seconds: number,
    playerX: number,
    playerY: number,
    effectiveSpeed: number,
  ): { dx: number; dy: number; facingAngleOverride?: number } {
    if (!this.state || this.state.bossRef !== boss) {
      this.initBoss(boss);
    }
    const st = this.state!;
    const angleToPlayer = Phaser.Math.Angle.Between(boss.sprite.x, boss.sprite.y, playerX, playerY);

    // Босс 1 во время телеграфа и рывка
    if (st.pattern === 'spread') {
      if (st.dashState === 'telegraph') {
        return { dx: 0, dy: 0, facingAngleOverride: st.dashAngle };
      }
      if (st.dashState === 'dashing') {
        return {
          dx: Math.cos(st.dashAngle) * CRUISER_DASH_SPEED * seconds,
          dy: Math.sin(st.dashAngle) * CRUISER_DASH_SPEED * seconds,
          facingAngleOverride: st.dashAngle,
        };
      }
    }

    // Босс 3 при наведении/выстреле главного калибра замедляется и удерживает курс
    if (st.pattern === 'flagship' && st.beamState !== 'idle') {
      const slowFactor = st.beamState === 'firing' ? 0.15 : 0.35;
      return {
        dx: Math.cos(angleToPlayer) * effectiveSpeed * slowFactor * seconds,
        dy: Math.sin(angleToPlayer) * effectiveSpeed * slowFactor * seconds,
        facingAngleOverride: st.beamAngle,
      };
    }

    // Тактическое удержание дистанции + орбитальный стрейф
    const dist = Phaser.Math.Distance.Between(boss.sprite.x, boss.sprite.y, playerX, playerY);
    const minDist = st.pattern === 'compact' ? 330 : st.pattern === 'flagship' ? 280 : 260;
    const maxDist = st.pattern === 'compact' ? 450 : st.pattern === 'flagship' ? 390 : 360;

    let radialWeight = 0;
    if (dist > maxDist) radialWeight = 1.0;
    else if (dist < minDist) radialWeight = -0.55;
    else radialWeight = 0.15;

    const strafeWeight = st.pattern === 'compact' ? 0.85 : 0.72;
    const perpAngle = angleToPlayer + (Math.PI / 2) * st.strafeSign;

    const vx = Math.cos(angleToPlayer) * radialWeight + Math.cos(perpAngle) * strafeWeight;
    const vy = Math.sin(angleToPlayer) * radialWeight + Math.sin(perpAngle) * strafeWeight;
    const vLen = Math.hypot(vx, vy) || 1;

    return {
      dx: (vx / vLen) * effectiveSpeed * seconds,
      dy: (vy / vLen) * effectiveSpeed * seconds,
    };
  }

  public update(
    seconds: number,
    player: PlayerShip,
    bridge: BossBridge,
    particleManager?: ParticleManager,
  ): void {
    this.animTime += seconds;

    if (this.hasDrawn) {
      this.graphics.clear();
      this.hasDrawn = false;
    }

    const st = this.state;
    const boss = st?.bossRef;
    const bossAlive = !!(st && boss && boss.sprite?.active && boss.hp > 0);

    if (bossAlive && st && boss) {
      // Обновление скорости игрока для упреждения
      if (st.prevPlayerX !== null && st.prevPlayerY !== null && seconds > 0.001) {
        const instVx = (player.x - st.prevPlayerX) / seconds;
        const instVy = (player.y - st.prevPlayerY) / seconds;
        st.playerVx = Phaser.Math.Linear(st.playerVx, Phaser.Math.Clamp(instVx, -600, 600), 0.35);
        st.playerVy = Phaser.Math.Linear(st.playerVy, Phaser.Math.Clamp(instVy, -600, 600), 0.35);
      }
      st.prevPlayerX = player.x;
      st.prevPlayerY = player.y;

      st.strafeFlipTimer -= seconds;
      if (st.strafeFlipTimer <= 0) {
        st.strafeSign *= -1;
        st.strafeFlipTimer = Phaser.Math.FloatBetween(3.8, 6.2);
      }

      const hpRatio = boss.hp / Math.max(1, boss.maxHp);
      this.handlePhaseTransitions(st, boss, hpRatio, bridge, particleManager);

      if (st.pattern === 'spread') {
        this.updateCruiserBoss(st, boss, seconds, player, bridge, particleManager);
      } else if (st.pattern === 'compact') {
        this.updateCarrierBoss(st, boss, seconds, player, bridge, particleManager);
      } else {
        this.updateFlagshipBoss(st, boss, seconds, player, bridge, particleManager);
      }
    }

    // Обновляем особые снаряды, мины и гравитационные воронки (даже если босс только что исчез — или чистим при смерти)
    this.updateClusterMissiles(seconds, bridge, particleManager);
    this.updateMines(seconds, bridge, particleManager);
    this.updateHostileGravityWells(seconds, player);
    this.renderBossEffects(bossAlive ? st : null, bossAlive ? boss! : null);
  }

  private handlePhaseTransitions(
    st: BossRuntimeState,
    boss: EnemyShip,
    hpRatio: number,
    bridge: BossBridge,
    particleManager?: ParticleManager,
  ): void {
    if (st.pattern === 'spread' && st.phase === 1 && hpRatio <= 0.5) {
      st.phase = 2;
      boss.bossPhase = 2;
      st.dashCooldownTimer = 1.2;
      this.triggerPhaseBurst(boss, 0xf97316, particleManager);
    } else if (st.pattern === 'compact' && st.phase === 1 && hpRatio <= 0.6) {
      st.phase = 2;
      boss.bossPhase = 2;
      st.shieldCooldownTimer = 0.4; // Почти сразу включает первый энергощит
      this.triggerPhaseBurst(boss, 0x38bdf8, particleManager);
    } else if (st.pattern === 'flagship') {
      if (st.phase === 1 && hpRatio <= 0.65) {
        st.phase = 2;
        boss.bossPhase = 2;
        st.beamCooldownTimer = 1.6;
        st.gravityCooldownTimer = 2.8;
        this.triggerPhaseBurst(boss, 0xf43f5e, particleManager);
      } else if (st.phase === 2 && hpRatio <= 0.3) {
        st.phase = 3;
        boss.bossPhase = 3;
        st.ringCooldownTimer = 1.0;
        st.beamCooldownTimer = 2.5;
        this.triggerPhaseBurst(boss, 0xfbbf24, particleManager);
        // Бонус фазы 3: немедленный залп «Кольцо пустоты» и призыв эскорта
        this.fireVoidRing(boss, 12, 0, 350, (boss.bulletDamage ?? 24) * 0.85, bridge, particleManager);
        this.summonSquadron(boss, ['interceptor', 'interceptor', 'frigate'], bridge, particleManager);
      }
    }
  }

  private triggerPhaseBurst(
    boss: EnemyShip,
    color: number,
    particleManager?: ParticleManager,
  ): void {
    soundFx.playPhaseNotification(2);
    this.scene.cameras.main.shake(320, 0.016);
    this.spawnRing(boss.sprite.x, boss.sprite.y, boss.radius * 2.2, color);
    particleManager?.spawnBossSpawnEffect(boss.sprite.x, boss.sprite.y);
  }

  // =========================================================================
  // БОСС 1 (1-5): РАКЕТНЫЙ КРЕЙСЕР
  // =========================================================================
  private updateCruiserBoss(
    st: BossRuntimeState,
    boss: EnemyShip,
    seconds: number,
    player: PlayerShip,
    bridge: BossBridge,
    particleManager?: ParticleManager,
  ): void {
    const bx = boss.sprite.x;
    const by = boss.sprite.y;
    const angle = Phaser.Math.Angle.Between(bx, by, player.x, player.y);
    const distSq = (player.x - bx) ** 2 + (player.y - by) ** 2;
    const bDmg = boss.bulletDamage ?? 16;
    const bSpd = boss.bulletSpeed ?? 390;

    // 1. Рывок с минами (только во 2-й фазе)
    if (st.phase >= 2) {
      if (st.dashState === 'idle') {
        st.dashCooldownTimer -= seconds;
        if (st.dashCooldownTimer <= 0 && distSq <= 750 * 750) {
          st.dashState = 'telegraph';
          st.dashStateTimer = 0.75;
          st.dashAngle = angle;
          soundFx.playPhaseNotification(1);
        }
      } else if (st.dashState === 'telegraph') {
        st.dashStateTimer -= seconds;
        if (st.dashStateTimer <= 0) {
          st.dashState = 'dashing';
          st.dashStateTimer = CRUISER_DASH_DURATION;
          st.mineDropTimer = 0.08;
          soundFx.playRocketBoost();
        }
        return; // Во время подготовки к рывку не стреляем веером
      } else if (st.dashState === 'dashing') {
        st.dashStateTimer -= seconds;
        st.mineDropTimer -= seconds;
        if (st.mineDropTimer <= 0) {
          st.mineDropTimer = CRUISER_DASH_MINE_INTERVAL;
          this.mines.push({
            x: bx,
            y: by,
            armTimer: 0.45,
            life: 2.4,
            maxLife: 2.4,
            radius: 40,
            damage: 18,
          });
        }
        if (st.dashStateTimer <= 0) {
          st.dashState = 'idle';
          st.dashCooldownTimer = 7.2;
        }
        return;
      }
    }

    if (distSq > 1050 * 1050) return;

    // 2. Чередующийся веерный залп (5 и 6 со сдвигом на полшага)
    const cooldownMult = st.phase >= 2 ? 0.84 : 1.0;
    boss.shootTimer = (boss.shootTimer ?? 0) + seconds;
    if (boss.shootTimer >= (boss.shootCooldown ?? 2.0) * cooldownMult) {
      boss.shootTimer = 0;
      st.salvoToggle = !st.salvoToggle;
      const baseCount = boss.spreadCount ?? 5;
      const count = st.salvoToggle ? baseCount : baseCount + 1;
      const step = 0.17;
      bridge.fireSpreadSalvo(boss, angle, count, step, bSpd, bDmg, particleManager);
    }

    // 3. Кластерные ракеты (делятся в полёте на кольцо из 6 снарядов)
    if (st.clusterChargeTimer > 0) {
      st.clusterChargeTimer -= seconds;
      if (st.clusterChargeTimer <= 0) {
        const missileCount = st.phase >= 2 ? 3 : 2;
        const spread = st.phase >= 2 ? 0.42 : 0.34;
        const startA = angle - ((missileCount - 1) / 2) * spread;
        soundFx.playBossShoot();
        for (let i = 0; i < missileCount; i++) {
          const a = startA + i * spread;
          this.clusterMissiles.push({
            x: bx + Math.cos(a) * boss.radius * 0.75,
            y: by + Math.sin(a) * boss.radius * 0.75,
            vx: Math.cos(a) * 245,
            vy: Math.sin(a) * 245,
            life: 1.05,
            maxLife: 1.05,
            splitCount: 6,
            splitDamage: Math.round(bDmg * 0.75),
            splitSpeed: 315,
            color: 0xfb923c,
          });
        }
      }
    } else {
      st.clusterTimer -= seconds;
      if (st.clusterTimer <= 0) {
        st.clusterTimer = st.phase >= 2 ? 5.0 : 6.2;
        st.clusterChargeTimer = 0.45;
        this.spawnRing(bx, by, boss.radius * 1.4, 0xfb923c);
      }
    }
  }

  // =========================================================================
  // БОСС 2 (2-5): УДАРНЫЙ АВИАНОСЕЦ
  // =========================================================================
  private updateCarrierBoss(
    st: BossRuntimeState,
    boss: EnemyShip,
    seconds: number,
    player: PlayerShip,
    bridge: BossBridge,
    particleManager?: ParticleManager,
  ): void {
    const bx = boss.sprite.x;
    const by = boss.sprite.y;
    const angle = Phaser.Math.Angle.Between(bx, by, player.x, player.y);
    const distSq = (player.x - bx) ** 2 + (player.y - by) ** 2;
    const bDmg = boss.bulletDamage ?? 20;
    const bSpd = boss.bulletSpeed ?? 420;

    // 1. Тактический энергощит (Фаза 2)
    if (st.phase >= 2) {
      if (boss.isInvulnerable) {
        st.shieldActiveTimer -= seconds;
        const escortsAlive = bridge.hasLivingShieldEscorts(st.shieldTag);
        if (st.shieldActiveTimer <= 0 || !escortsAlive) {
          boss.isInvulnerable = false;
          st.shieldActiveTimer = 0;
          st.shieldCooldownTimer = 13.0;
          soundFx.playExplosion();
          this.spawnRing(bx, by, boss.radius * 2.0, 0x38bdf8);
        }
      } else {
        st.shieldCooldownTimer -= seconds;
        if (st.shieldCooldownTimer <= 0) {
          boss.isInvulnerable = true;
          st.shieldActiveTimer = 7.5;
          soundFx.playPhaseNotification(1);
          this.spawnRing(bx, by, boss.radius * 1.8, 0x60a5fa);
          // Выпуск 2 щитовых эскортов по бокам
          this.summonSquadron(
            boss,
            ['interceptor', 'interceptor'],
            bridge,
            particleManager,
            st.shieldTag,
          );
        }
      }
    }

    // 2. Частый выпуск эскадрильи (каждые 6.2 с в Ф1, 5.0 с в Ф2)
    st.summonTimer -= seconds;
    if (st.summonTimer <= 0) {
      st.summonTimer = st.phase >= 2 ? 5.0 : 6.2;
      const types: BossSummonType[] =
        st.phase >= 2
          ? ['interceptor', 'interceptor', 'scout']
          : ['scout', 'interceptor', 'scout'];
      this.summonSquadron(boss, types, bridge, particleManager);
    }

    if (distSq > 1100 * 1100) return;

    // 3. Сдвоенный параллельный залп с упреждением
    const cooldownMult = st.phase >= 2 ? 0.86 : 1.0;
    boss.shootTimer = (boss.shootTimer ?? 0) + seconds;
    if (boss.shootTimer >= (boss.shootCooldown ?? 1.65) * cooldownMult) {
      boss.shootTimer = 0;
      bridge.fireCompactSalvo(boss, angle, boss.spreadCount ?? 4, 16, bSpd, bDmg, particleManager);
      st.compactFollowupTimer = 0.28;
    }

    if (st.compactFollowupTimer >= 0) {
      st.compactFollowupTimer -= seconds;
      if (st.compactFollowupTimer <= 0) {
        st.compactFollowupTimer = -1;
        const dist = Math.sqrt(distSq);
        const leadTime = Math.min(0.65, dist / Math.max(200, bSpd));
        const predX = player.x + st.playerVx * leadTime * 0.7;
        const predY = player.y + st.playerVy * leadTime * 0.7;
        const leadAngle = Phaser.Math.Angle.Between(bx, by, predX, predY);
        bridge.fireCompactSalvo(boss, leadAngle, boss.spreadCount ?? 4, 16, bSpd * 1.05, bDmg, particleManager);
      }
    }
  }

  // =========================================================================
  // БОСС 3 (3-5): ФЛАГМАНСКИЙ ЛИНКОР
  // =========================================================================
  private updateFlagshipBoss(
    st: BossRuntimeState,
    boss: EnemyShip,
    seconds: number,
    player: PlayerShip,
    bridge: BossBridge,
    particleManager?: ParticleManager,
  ): void {
    const bx = boss.sprite.x;
    const by = boss.sprite.y;
    const angle = Phaser.Math.Angle.Between(bx, by, player.x, player.y);
    const distSq = (player.x - bx) ** 2 + (player.y - by) ** 2;
    const bDmg = boss.bulletDamage ?? 24;
    const bSpd = boss.bulletSpeed ?? 440;
    const rateMult = st.phase === 3 ? 0.75 : st.phase === 2 ? 0.9 : 1.0;

    // 1. Частый выпуск эскадрильи (Ф1: 8.0с, Ф2: 6.8с, Ф3: 5.5с)
    st.summonTimer -= seconds;
    if (st.summonTimer <= 0) {
      st.summonTimer = st.phase === 3 ? 5.5 : st.phase === 2 ? 6.8 : 8.0;
      const types: BossSummonType[] =
        st.phase === 3
          ? ['interceptor', 'frigate', 'interceptor']
          : st.phase === 2
            ? ['interceptor', 'interceptor', 'frigate']
            : ['interceptor', 'assault', 'scout'];
      this.summonSquadron(boss, types, bridge, particleManager);
    }

    // 2. Ионный луч главного калибра (Фаза 2 и 3)
    if (st.phase >= 2) {
      if (st.beamState === 'idle') {
        st.beamCooldownTimer -= seconds;
        if (st.beamCooldownTimer <= 0 && distSq <= 980 * 980) {
          st.beamState = 'telegraph';
          st.beamStateTimer = st.phase === 3 ? 0.85 : 1.0;
          st.beamAngle = angle;
          soundFx.playPhaseNotification(1);
        }
      } else if (st.beamState === 'telegraph') {
        st.beamStateTimer -= seconds;
        // До последних 0.35с луч плавно доводится на игрока, затем фиксируется (честное окно уклонения)
        if (st.beamStateTimer > 0.35) {
          const diff = Phaser.Math.Angle.Wrap(angle - st.beamAngle);
          st.beamAngle += Phaser.Math.Clamp(diff, -2.2 * seconds, 2.2 * seconds);
        }
        if (st.beamStateTimer <= 0) {
          st.beamState = 'firing';
          st.beamStateTimer = 1.05;
          st.beamReflectCooldown = 0;
          soundFx.playSuperTransform();
          this.scene.cameras.main.shake(220, 0.012);
        }
      } else if (st.beamState === 'firing') {
        st.beamStateTimer -= seconds;
        if (st.beamReflectCooldown > 0) {
          st.beamReflectCooldown -= seconds;
        }
        if (st.beamStateTimer <= 0) {
          st.beamState = 'idle';
          st.beamCooldownTimer = st.phase === 3 ? 6.8 : 8.5;
        }
      }

      // 3. Гравитационная воронка (Фаза 2 и 3)
      st.gravityCooldownTimer -= seconds;
      if (st.gravityCooldownTimer <= 0 && distSq <= 900 * 900) {
        st.gravityCooldownTimer = st.phase === 3 ? 7.8 : 9.5;
        const gx = Phaser.Math.Clamp(player.x + st.playerVx * 0.45, 180, MAP_WIDTH - 180);
        const gy = Phaser.Math.Clamp(player.y + st.playerVy * 0.45, 180, MAP_HEIGHT - 180);
        this.gravityWells.push({
          x: gx,
          y: gy,
          radius: 175,
          life: 3.4,
          maxLife: 3.4,
          pullForce: 120,
        });
        this.spawnRing(gx, gy, 175, 0xf43f5e);
      }
    }

    // 4. Кольцевые залпы «Кольцо пустоты» (Фаза 3)
    if (st.phase >= 3) {
      st.ringCooldownTimer -= seconds;
      if (st.ringCooldownTimer <= 0) {
        st.ringCooldownTimer = 5.6;
        this.fireVoidRing(boss, 12, this.animTimeRefOffset(), 345, bDmg * 0.85, bridge, particleManager);
        st.ringFollowupTimer = 0.45;
      }
      if (st.ringFollowupTimer >= 0) {
        st.ringFollowupTimer -= seconds;
        if (st.ringFollowupTimer <= 0) {
          st.ringFollowupTimer = -1;
          this.fireVoidRing(
            boss,
            12,
            Math.PI / 12,
            345,
            bDmg * 0.85,
            bridge,
            particleManager,
          );
        }
      }
    }

    if (distSq > 1100 * 1100) return;

    // 5. Основной залп: чередование широкого веера и вращающейся спирали
    boss.shootTimer = (boss.shootTimer ?? 0) + seconds;
    if (boss.shootTimer >= (boss.shootCooldown ?? 2.3) * rateMult) {
      boss.shootTimer = 0;
      st.salvoToggle = !st.salvoToggle;
      if (st.salvoToggle) {
        bridge.fireSpreadSalvo(boss, angle, boss.spreadCount ?? 7, 0.19, bSpd, bDmg, particleManager);
      } else {
        st.spiralActive = true;
        st.spiralStepsLeft = st.phase >= 2 ? 9 : 7;
        st.spiralStepTimer = 0;
        st.spiralAngle = angle;
      }
    }

    if (st.spiralActive) {
      st.spiralStepTimer -= seconds;
      if (st.spiralStepTimer <= 0) {
        st.spiralStepTimer = 0.11;
        soundFx.playBossShoot();
        const arms = st.phase >= 2 ? 3 : 2;
        for (let k = 0; k < arms; k++) {
          const armAngle = st.spiralAngle + (k * Math.PI * 2) / arms;
          const mx = bx + Math.cos(armAngle) * boss.radius * 0.7;
          const my = by + Math.sin(armAngle) * boss.radius * 0.7;
          bridge.fireEnemyBullet(mx, my, armAngle, bSpd * 0.88, Math.round(bDmg * 0.8), particleManager);
        }
        st.spiralAngle += 0.28 * st.strafeSign;
        st.spiralStepsLeft -= 1;
        if (st.spiralStepsLeft <= 0) {
          st.spiralActive = false;
        }
      }
    }

    // 6. Частые прицельные очереди по 3 снаряда (вместо 1 одиночного)
    if (boss.secondaryCooldown) {
      boss.secondaryShootTimer = (boss.secondaryShootTimer ?? 0) + seconds;
      if (boss.secondaryShootTimer >= boss.secondaryCooldown * rateMult) {
        boss.secondaryShootTimer = 0;
        st.rapidBurstLeft = 3;
        st.rapidBurstTimer = 0;
      }
    }
    if (st.rapidBurstLeft > 0) {
      st.rapidBurstTimer -= seconds;
      if (st.rapidBurstTimer <= 0) {
        st.rapidBurstTimer = 0.13;
        st.rapidBurstLeft -= 1;
        const dist = Math.sqrt(distSq);
        const leadTime = Math.min(0.45, dist / Math.max(240, bSpd));
        const predAngle = Phaser.Math.Angle.Between(
          bx,
          by,
          player.x + st.playerVx * leadTime * 0.55,
          player.y + st.playerVy * leadTime * 0.55,
        );
        bridge.fireSingleShot(boss, predAngle, bSpd * 1.08, Math.round(bDmg * 0.85), particleManager);
      }
    }
  }

  private fireVoidRing(
    boss: EnemyShip,
    count: number,
    offsetAngle: number,
    speed: number,
    damage: number,
    bridge: BossBridge,
    particleManager?: ParticleManager,
  ): void {
    soundFx.playBossShoot();
    const bx = boss.sprite.x;
    const by = boss.sprite.y;
    const r = boss.radius * 0.65;
    for (let i = 0; i < count; i++) {
      // Оставляем 1 узкое окно на 12 снарядов для маневра
      if (i === 0) continue;
      const a = offsetAngle + (i * Math.PI * 2) / count;
      bridge.fireEnemyBullet(bx + Math.cos(a) * r, by + Math.sin(a) * r, a, speed, Math.round(damage), particleManager);
    }
  }

  private summonSquadron(
    boss: EnemyShip,
    types: BossSummonType[],
    bridge: BossBridge,
    particleManager?: ParticleManager,
    shieldTag?: string,
  ): void {
    const activeCount = bridge.countActiveBossSummons();
    const budget = Math.max(0, MAX_ACTIVE_BOSS_SUMMONS - activeCount);
    if (budget <= 0) return;

    const toSpawn = shieldTag ? types : types.slice(0, budget);
    const bx = boss.sprite.x;
    const by = boss.sprite.y;
    const baseAngle = boss.sprite.rotation;
    soundFx.playPhaseNotification(1);
    this.spawnRing(bx, by, boss.radius * 1.5, shieldTag ? 0x38bdf8 : 0xf43f5e);

    for (let i = 0; i < toSpawn.length; i++) {
      const sideAngle = baseAngle + (i % 2 === 0 ? -Math.PI / 2 : Math.PI / 2) + (i - 0.5) * 0.35;
      const sx = Phaser.Math.Clamp(bx + Math.cos(sideAngle) * (boss.radius + 26), 150, MAP_WIDTH - 150);
      const sy = Phaser.Math.Clamp(by + Math.sin(sideAngle) * (boss.radius + 26), 150, MAP_HEIGHT - 150);
      const impulse = 240;
      bridge.spawnBossSummon(
        toSpawn[i],
        sx,
        sy,
        Math.cos(sideAngle) * impulse,
        Math.sin(sideAngle) * impulse,
        shieldTag,
      );
      particleManager?.spawnSparkBurst(sx, sy);
    }
  }

  private updateClusterMissiles(
    seconds: number,
    bridge: BossBridge,
    particleManager?: ParticleManager,
  ): void {
    for (let i = this.clusterMissiles.length - 1; i >= 0; i--) {
      const m = this.clusterMissiles[i];
      m.x += m.vx * seconds;
      m.y += m.vy * seconds;
      m.life -= seconds;
      if (m.life <= 0) {
        soundFx.playExplosion();
        this.spawnRing(m.x, m.y, 44, m.color);
        particleManager?.spawnHitSparks(m.x, m.y);
        const baseA = Math.atan2(m.vy, m.vx);
        for (let k = 0; k < m.splitCount; k++) {
          const a = baseA + (k * Math.PI * 2) / m.splitCount;
          bridge.fireEnemyBullet(m.x, m.y, a, m.splitSpeed, m.splitDamage, particleManager);
        }
        this.clusterMissiles.splice(i, 1);
      }
    }
  }

  private updateMines(
    seconds: number,
    bridge: BossBridge,
    particleManager?: ParticleManager,
  ): void {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const mine = this.mines[i];
      if (mine.armTimer > 0) {
        mine.armTimer -= seconds;
      }
      mine.life -= seconds;
      if (mine.life <= 0) {
        this.detonateMine(mine, bridge, particleManager);
        this.mines.splice(i, 1);
      }
    }
  }

  private detonateMine(
    mine: BossMine,
    bridge: BossBridge,
    particleManager?: ParticleManager,
  ): void {
    soundFx.playExplosion();
    this.spawnRing(mine.x, mine.y, mine.radius * 1.4, 0xf97316);
    particleManager?.spawnExplosion(mine.x, mine.y);
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      bridge.fireEnemyBullet(mine.x, mine.y, a, 280, Math.round(mine.damage * 0.7), particleManager);
    }
  }

  private updateHostileGravityWells(seconds: number, player: PlayerShip): void {
    for (let i = this.gravityWells.length - 1; i >= 0; i--) {
      const well = this.gravityWells[i];
      well.life -= seconds;
      if (well.life <= 0) {
        this.gravityWells.splice(i, 1);
        continue;
      }
      if (!player.isDashing && !player.isInStasis) {
        const dx = well.x - player.x;
        const dy = well.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= well.radius && dist > 12) {
          const pull = well.pullForce * (1 - (dist / well.radius) * 0.4) * seconds;
          player.shipSprite.x = Phaser.Math.Clamp(player.x + (dx / dist) * pull, 120, MAP_WIDTH - 120);
          player.shipSprite.y = Phaser.Math.Clamp(player.y + (dy / dist) * pull, 120, MAP_HEIGHT - 120);
        }
      }
    }
  }

  /**
   * Проверка столкновения игрока с особыми атаками босса (ионный луч, мины, кластеры).
   */
  public checkPlayerHazards(
    player: PlayerShip,
    bridge: BossBridge,
    particleManager: ParticleManager,
    onGameOver: () => void,
    onReflectBullet?: (x: number, y: number, angle: number, damage: number) => void,
  ): void {
    // 1. Взрыв мин при приближении игрока
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const mine = this.mines[i];
      if (mine.armTimer > 0) continue;
      const dist = Phaser.Math.Distance.Between(player.x, player.y, mine.x, mine.y);
      if (dist <= mine.radius + 14) {
        this.detonateMine(mine, bridge, particleManager);
        this.mines.splice(i, 1);
        if (!player.isDashing && !player.isInStasis && player.invulnTimer <= 0) {
          if (player.isMirrorShieldActive) {
            this.spawnRing(player.x, player.y, 34, 0x60a5fa);
          } else {
            const isDead = player.takeDamage(mine.damage);
            soundFx.playHit();
            this.scene.cameras.main.shake(180, 0.01);
            if (isDead) {
              onGameOver();
              return;
            }
          }
        }
      }
    }

    // 2. Попадание кластерных ракет напрямую в игрока
    for (let i = this.clusterMissiles.length - 1; i >= 0; i--) {
      const m = this.clusterMissiles[i];
      const dist = Phaser.Math.Distance.Between(player.x, player.y, m.x, m.y);
      if (dist <= 26) {
        if (player.isMirrorShieldActive) {
          const reflectAngle = Math.atan2(-m.vy, -m.vx);
          onReflectBullet?.(m.x, m.y, reflectAngle, m.splitDamage);
          this.spawnRing(m.x, m.y, 28, 0xbae6fd);
          this.clusterMissiles.splice(i, 1);
          continue;
        }
        if (!player.isDashing && !player.isInStasis && player.invulnTimer <= 0) {
          const isDead = player.takeDamage(m.splitDamage);
          soundFx.playHit();
          particleManager.spawnHitSparks(m.x, m.y);
          this.clusterMissiles.splice(i, 1);
          if (isDead) {
            onGameOver();
            return;
          }
        }
      }
    }

    // 3. Ионный луч Босса 3
    const st = this.state;
    const boss = st?.bossRef;
    if (st && boss && boss.sprite?.active && boss.hp > 0 && st.beamState === 'firing') {
      const bx = boss.sprite.x;
      const by = boss.sprite.y;
      const beamLen = 1150;
      const x1 = bx + Math.cos(st.beamAngle) * boss.radius * 0.7;
      const y1 = by + Math.sin(st.beamAngle) * boss.radius * 0.7;
      const x2 = x1 + Math.cos(st.beamAngle) * beamLen;
      const y2 = y1 + Math.sin(st.beamAngle) * beamLen;

      const segDx = x2 - x1;
      const segDy = y2 - y1;
      const segLenSq = segDx * segDx + segDy * segDy;
      const t = Phaser.Math.Clamp(((player.x - x1) * segDx + (player.y - y1) * segDy) / segLenSq, 0, 1);
      const projX = x1 + t * segDx;
      const projY = y1 + t * segDy;
      const dist = Phaser.Math.Distance.Between(player.x, player.y, projX, projY);

      if (dist <= 28) {
        if (player.isMirrorShieldActive) {
          if (st.beamReflectCooldown <= 0) {
            st.beamReflectCooldown = 0.22;
            const backAngle = Phaser.Math.Angle.Between(player.x, player.y, bx, by);
            onReflectBullet?.(player.x, player.y, backAngle, 22);
            this.spawnRing(player.x, player.y, 32, 0x60a5fa);
          }
        } else if (!player.isDashing && !player.isInStasis && player.invulnTimer <= 0) {
          const isDead = player.takeDamage(boss.bulletDamage ?? 24);
          soundFx.playHit();
          this.scene.cameras.main.shake(200, 0.014);
          particleManager.spawnHitSparks(player.x, player.y);
          if (isDead) {
            onGameOver();
            return;
          }
        }
      }
    }
  }

  private renderBossEffects(st: BossRuntimeState | null, boss: EnemyShip | null): void {
    const g = this.graphics;
    let drew = false;

    // 1. Враждебные гравитационные воронки
    for (const well of this.gravityWells) {
      drew = true;
      const ratio = well.life / well.maxLife;
      const pulse = 0.88 + Math.sin(this.animTime * 11) * 0.12;
      g.fillStyle(0xf43f5e, 0.12 * ratio);
      g.fillCircle(well.x, well.y, well.radius * pulse);
      g.lineStyle(2, 0xf43f5e, 0.65 * ratio);
      g.strokeCircle(well.x, well.y, well.radius * pulse);
      g.lineStyle(1.4, 0xfda4af, 0.55 * ratio);
      g.strokeCircle(well.x, well.y, well.radius * 0.48 * ratio);
    }

    // 2. Плазменные мины крейсера
    for (const mine of this.mines) {
      drew = true;
      const armed = mine.armTimer <= 0;
      const blink = armed ? 0.55 + Math.sin(this.animTime * 18) * 0.45 : 0.35;
      g.lineStyle(1.6, 0xf97316, armed ? 0.42 : 0.2);
      g.strokeCircle(mine.x, mine.y, mine.radius);
      g.fillStyle(armed ? 0xef4444 : 0xfbbf24, 0.85 * blink);
      g.fillCircle(mine.x, mine.y, 7);
      g.fillStyle(0xfef08a, 0.9);
      g.fillCircle(mine.x, mine.y, 3);
    }

    // 3. Кластерные ракеты
    for (const m of this.clusterMissiles) {
      drew = true;
      const pulse = 1 + Math.sin(this.animTime * 22) * 0.18;
      g.fillStyle(m.color, 0.3);
      g.fillCircle(m.x, m.y, 14 * pulse);
      g.fillStyle(0xfbbf24, 0.95);
      g.fillCircle(m.x, m.y, 7.5);
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(m.x, m.y, 3.5);
    }

    // 4. Эффекты активного босса
    if (st && boss && boss.sprite?.active) {
      const bx = boss.sprite.x;
      const by = boss.sprite.y;

      // Щит Босса 2
      if (boss.isInvulnerable) {
        drew = true;
        const r = boss.radius + 18 + Math.sin(this.animTime * 8) * 3;
        g.fillStyle(0x38bdf8, 0.14);
        g.fillCircle(bx, by, r);
        g.lineStyle(3, 0x60a5fa, 0.9);
        g.strokeCircle(bx, by, r);
        g.lineStyle(1.4, 0xbae6fd, 0.7);
        g.strokeCircle(bx, by, r - 6);
      }

      // Аура 2-й/3-й фазы
      if (st.phase >= 2 && !boss.isInvulnerable) {
        drew = true;
        const auraColor = st.phase === 3 ? 0xfbbf24 : st.pattern === 'spread' ? 0xf97316 : 0xf43f5e;
        const pulse = 0.28 + Math.sin(this.animTime * 6) * 0.14;
        g.lineStyle(2, auraColor, pulse);
        g.strokeCircle(bx, by, boss.radius + 10);
      }

      // Телеграф рывка Босса 1
      if (st.pattern === 'spread' && st.dashState === 'telegraph') {
        drew = true;
        const tx = bx + Math.cos(st.dashAngle) * CRUISER_DASH_TELEGRAPH_LENGTH;
        const ty = by + Math.sin(st.dashAngle) * CRUISER_DASH_TELEGRAPH_LENGTH;
        g.lineStyle(18, 0xf97316, 0.18);
        g.lineBetween(bx, by, tx, ty);
        g.lineStyle(2.5, 0xfef08a, 0.85);
        g.lineBetween(bx, by, tx, ty);
      }

      // Телеграф и выстрел ионного луча Босса 3
      if (st.pattern === 'flagship' && st.beamState !== 'idle') {
        drew = true;
        const beamLen = 1150;
        const x1 = bx + Math.cos(st.beamAngle) * boss.radius * 0.7;
        const y1 = by + Math.sin(st.beamAngle) * boss.radius * 0.7;
        const x2 = x1 + Math.cos(st.beamAngle) * beamLen;
        const y2 = y1 + Math.sin(st.beamAngle) * beamLen;

        if (st.beamState === 'telegraph') {
          const flash = 0.45 + Math.sin(this.animTime * 28) * 0.4;
          g.lineStyle(3, 0xef4444, flash);
          g.lineBetween(x1, y1, x2, y2);
          g.fillStyle(0xf43f5e, 0.5);
          g.fillCircle(x1, y1, 12 + (1 - st.beamStateTimer) * 10);
        } else {
          const flicker = 0.85 + Math.sin(this.animTime * 40) * 0.15;
          g.lineStyle(32 * flicker, 0xef4444, 0.25);
          g.lineBetween(x1, y1, x2, y2);
          g.lineStyle(16 * flicker, 0xf43f5e, 0.72);
          g.lineBetween(x1, y1, x2, y2);
          g.lineStyle(6 * flicker, 0xffffff, 0.95);
          g.lineBetween(x1, y1, x2, y2);
          g.fillStyle(0xffffff, 0.95);
          g.fillCircle(x1, y1, 14);
        }
      }
    }

    this.hasDrawn = drew;
  }

  private spawnRing(x: number, y: number, radius: number, color: number): void {
    const startR = Math.max(12, radius * 0.25);
    const ring = this.scene.add.circle(x, y, startR, color, 0.2);
    ring.setStrokeStyle(2.5, color, 0.9);
    ring.setDepth(13);
    this.scene.tweens.add({
      targets: ring,
      scale: radius / startR,
      alpha: 0,
      duration: 240,
      onComplete: () => ring.destroy(),
    });
  }

  private animTimeRefOffset(): number {
    return (this.animTime * 0.4) % (Math.PI * 2);
  }

  public destroy(): void {
    this.reset();
    this.graphics.destroy();
  }
}
