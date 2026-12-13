import Phaser from 'phaser';
import { Meteor } from './types';
import { MAP_WIDTH, MAP_HEIGHT, GAME_PHASES, PhaseInfo } from './constants';
import { PlayerShip } from './PlayerShip';
import { WeaponSystem } from './WeaponSystem';
import { EnemyManager } from './EnemyManager';
import { ParticleManager } from './ParticleManager';
import { soundFx } from './audio';
import { CampaignMission } from './campaign/types';

const METEOR_TEXTURES = ['meteor_001', 'meteor_002', 'meteor_003', 'meteor_004'];

/**
 * Менеджер метеоритов: периодический спавн астероидов различных размеров,
 * физическое движение в невесомости с вращением, столкновения с лазерами,
 * уничтожение врагов и МГНОВЕННАЯ СМЕРТЬ корабля при таране метеорита.
 * Настройки количества и частоты спавна управляются фазами игры (GAME_PHASES)
 * или конфигурацией активной миссии кампании.
 */
export class MeteorManager {
  private scene: Phaser.Scene;
  private meteors: Meteor[] = [];
  private spawnTimer = 0.5;
  private isSpawningStopped = false;

  // Настройки текущей фазы
  private currentPhaseNumber = 1;
  public maxMeteors = 10;
  public spawnInterval = 2.2;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.setPhase(1);
  }

  public getMeteors(): Meteor[] {
    return this.meteors;
  }

  public getCurrentPhaseInfo(): PhaseInfo {
    return GAME_PHASES.find((p) => p.number === this.currentPhaseNumber) || GAME_PHASES[0];
  }

  public stopSpawning(): void {
    this.isSpawningStopped = true;
  }

  public setMission(mission: CampaignMission): void {
    this.isSpawningStopped = false;
    this.maxMeteors = mission.enemyConfig.maxMeteors;
    this.spawnInterval = mission.enemyConfig.meteorSpawnInterval;
  }

  /**
   * Настройка количества метеоритов в зависимости от активной фазы игры
   */
  public setPhase(phase: number): void {
    this.currentPhaseNumber = phase;
    const phaseInfo = this.getCurrentPhaseInfo();
    if (phaseInfo) {
      this.maxMeteors = phaseInfo.maxMeteors ?? 10;
      this.spawnInterval = phaseInfo.meteorSpawnInterval ?? 2.2;
    }
  }

  /**
   * Начальный спавн метеоритов по карте при старте матча (по настройке фазы).
   * Гарантирует чистоту перед спавном и отсутствие метеоритов в зоне респавна игрока.
   */
  public createInitialMeteors(customCount?: number): void {
    this.reset();
    this.isSpawningStopped = false;

    const count = customCount !== undefined ? customCount : (this.getCurrentPhaseInfo().initialMeteorCount ?? 5);
    const cam = this.scene.cameras.main;
    const cx = cam.worldView ? cam.worldView.centerX : MAP_WIDTH / 2;
    const cy = cam.worldView ? cam.worldView.centerY : MAP_HEIGHT / 2;

    for (let i = 0; i < count; i++) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      // Спавн на безопасном расстоянии от спавна игрока (800..1400px)
      const dist = Phaser.Math.FloatBetween(800, 1400);
      const x = cx + Math.cos(angle) * dist;
      const y = cy + Math.sin(angle) * dist;
      // Траектория полета смещена по касательной, чтобы астероиды не сходились в точку респавна
      const tangentOffset = (Math.random() < 0.5 ? 1 : -1) * Phaser.Math.FloatBetween(0.8, 1.6);
      const trajAngle = angle + Math.PI + tangentOffset;
      this.spawnMeteorAt(x, y, trajAngle);
    }
  }

  /**
   * Очистить зону вокруг координат от любых метеоритов для безопасного старта или респавна
   */
  public clearMeteorsNear(x: number, y: number, safeRadius: number): void {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      const dist = Phaser.Math.Distance.Between(x, y, m.sprite.x, m.sprite.y);
      if (dist < safeRadius) {
        m.sprite.destroy();
        this.meteors.splice(i, 1);
      }
    }
  }

  /**
   * Обновление состояния метеоритов: движение, вращение, частицы хвоста и спавн
   */
  public update(
    seconds: number,
    cam: Phaser.Cameras.Scene2D.Camera,
    particleManager: ParticleManager,
  ): void {
    // 1. Таймер периодического появления новых метеоритов (согласно настройкам фазы/миссии)
    this.spawnTimer -= seconds;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = Phaser.Math.FloatBetween(this.spawnInterval * 0.8, this.spawnInterval * 1.25);
      if (!this.isSpawningStopped && this.meteors.length < this.maxMeteors) {
        this.spawnMeteorAroundCamera(cam);
      }
    }

    // 2. Обновление каждого активного метеорита (метеориты свободно пролетают сквозь барьер сектора)
    const camCenterX = cam.worldView ? cam.worldView.centerX : 0;
    const camCenterY = cam.worldView ? cam.worldView.centerY : 0;

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      const sprite = m.sprite;

      // Линейное перемещение дрейфующих астероидов
      sprite.x += m.vx * seconds;
      sprite.y += m.vy * seconds;

      // Свободное вращение в невесомости
      sprite.rotation += m.angularVelocity * seconds;

      // Эффект вспышки при попадании
      if (m.isHitFlash > 0) {
        m.isHitFlash -= seconds;
        if (m.isHitFlash <= 0) {
          sprite.clearTint();
        }
      }

      // Частицы космической пыли и искр в хвосте летящего метеорита
      m.trailTimer -= seconds;
      if (m.trailTimer <= 0) {
        const visualScale = m.radius / 92;
        m.trailTimer = visualScale > 0.8 ? 0.08 : 0.15;
        this.emitMeteorTrail(m, particleManager);
      }

      // Очистка метеоритов, улетевших далеко за пределы обзора
      const distToCamera = Phaser.Math.Distance.Between(
        sprite.x,
        sprite.y,
        camCenterX,
        camCenterY,
      );
      if (distToCamera > 2400) {
        sprite.destroy();
        this.meteors.splice(i, 1);
      }
    }
  }

  /**
   * Спавн метеорита на границе видимости камеры, летящего сквозь сектор
   */
  private spawnMeteorAroundCamera(cam: Phaser.Cameras.Scene2D.Camera): void {
    let startX = 0;
    let startY = 0;

    const vw = cam.worldView ? cam.worldView.width : 1600;
    const vh = cam.worldView ? cam.worldView.height : 900;
    const vx = cam.worldView ? cam.worldView.x : 0;
    const vy = cam.worldView ? cam.worldView.y : 0;
    const offset = Phaser.Math.Between(100, 180);

    const side = Phaser.Math.Between(0, 3); // 0: top, 1: right, 2: bottom, 3: left
    if (side === 0) {
      startX = Phaser.Math.Between(vx - 50, vx + vw + 50);
      startY = vy - offset;
    } else if (side === 1) {
      startX = vx + vw + offset;
      startY = Phaser.Math.Between(vy - 50, vy + vh + 50);
    } else if (side === 2) {
      startX = Phaser.Math.Between(vx - 50, vx + vw + 50);
      startY = vy + vh + offset;
    } else {
      startX = vx - offset;
      startY = Phaser.Math.Between(vy - 50, vy + vh + 50);
    }

    // Целимся в случайную точку внутри экрана игрока
    const targetX = vx + vw * Phaser.Math.FloatBetween(0.15, 0.85);
    const targetY = vy + vh * Phaser.Math.FloatBetween(0.15, 0.85);

    const angle = Math.atan2(targetY - startY, targetX - startX) + Phaser.Math.FloatBetween(-0.25, 0.25);
    this.spawnMeteorAt(startX, startY, angle);
  }

  /**
   * Спавн метеорита в конкретной точке под заданным углом с градацией размеров
   */
  public spawnMeteorAt(
    x: number,
    y: number,
    flightAngle: number,
    forcedCategory?: 'small' | 'medium' | 'large' | 'giant',
  ): Meteor {
    const textureKey = Phaser.Utils.Array.GetRandom(METEOR_TEXTURES);

    // Определение категории размера (разные размеры как в ТЗ)
    let category = forcedCategory;
    if (!category) {
      const roll = Math.random();
      if (roll < 0.38) {
        category = 'small';
      } else if (roll < 0.74) {
        category = 'medium';
      } else if (roll < 0.91) {
        category = 'large';
      } else {
        category = 'giant';
      }
    }

    let scale = 0.5;
    let speed = 160;
    let hp = 4;

    switch (category) {
      case 'small':
        scale = Phaser.Math.FloatBetween(0.26, 0.38);
        speed = Phaser.Math.Between(190, 290);
        hp = 2;
        break;
      case 'medium':
        scale = Phaser.Math.FloatBetween(0.48, 0.68);
        speed = Phaser.Math.Between(130, 200);
        hp = 6;
        break;
      case 'large':
        scale = Phaser.Math.FloatBetween(0.78, 1.05);
        speed = Phaser.Math.Between(80, 135);
        hp = 14;
        break;
      case 'giant':
        scale = Phaser.Math.FloatBetween(1.2, 1.55);
        speed = Phaser.Math.Between(50, 90);
        hp = 26;
        break;
    }

    const sprite = this.scene.add.sprite(x, y, textureKey);
    sprite.setScale(scale);
    sprite.setDepth(8);

    // Радиус столкновения рассчитывается по фактическим размерам спрайта на экране
    const avgDim = ((sprite.displayWidth || 210 * scale) + (sprite.displayHeight || 210 * scale)) * 0.5;
    const radius = Math.max(14, avgDim * 0.43);

    const meteor: Meteor = {
      sprite,
      vx: Math.cos(flightAngle) * speed,
      vy: Math.sin(flightAngle) * speed,
      angularVelocity: Phaser.Math.FloatBetween(-2.4, 2.4),
      radius,
      scale,
      hp,
      maxHp: hp,
      isHitFlash: 0,
      trailTimer: 0.05,
      sizeCategory: category,
    };

    this.meteors.push(meteor);
    return meteor;
  }

  /**
   * Столкновение с метеоритом:
   * всегда наносит 50% урона от максимального HP корабля, а сам метеорит отскакивает и не исчезает.
   * Защита: во время щита неуязвимости при спавне или форсаже урон блокируется.
   */
  public checkPlayerCollision(
    player: PlayerShip,
    onFatalCrash: () => void,
    particleManager?: ParticleManager,
  ): boolean {
    if (player.isGameOver) return false;

    // Щит неуязвимости при спавне, форсаже или стазисе спасает от столкновения
    if (player.invulnTimer > 0 || player.isDashing || player.isInStasis) {
      return false;
    }

    // Радиус хитбокса корабля игрока (с учетом уменьшенного масштаба)
    const playerRadius = 20;

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      const dist = Phaser.Math.Distance.Between(player.x, player.y, m.sprite.x, m.sprite.y);
      const minDist = playerRadius + m.radius;

      // Проверка перекрытия круговых коллайдеров
      if (dist < minDist) {
        if (player.isRamming && particleManager) {
          this.destroyMeteor(i, particleManager, () => {});
          this.scene.cameras.main.shake(120, 0.006);
          continue;
        }
        const { nx, ny } = this.computeCollisionNormal(
          m.sprite.x,
          m.sprite.y,
          player.x,
          player.y,
          dist,
        );
        const overlap = minDist - dist + 4;
        m.sprite.x -= nx * overlap;
        m.sprite.y -= ny * overlap;
        this.reflectMeteor(m, nx, ny);
        m.sprite.setTint(0xffffff);
        m.isHitFlash = 0.12;

        if (particleManager) {
          this.emitImpactSparks(
            m.sprite.x + nx * m.radius,
            m.sprite.y + ny * m.radius,
            particleManager,
          );
        }

        const meteorDamage = Math.max(1, Math.ceil(player.maxHp * 0.5));
        player.hp = Math.max(0, player.hp - meteorDamage);

        if (player.hp <= 0) {
          onFatalCrash();
          return true;
        }

        player.invulnTimer = Math.max(player.invulnTimer, 1.0);
        soundFx.playHit();
        this.scene.cameras.main.shake(240, 0.014);
        return true;
      }
    }

    return false;
  }

  private computeCollisionNormal(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    dist: number,
  ): { nx: number; ny: number } {
    if (dist > 0.001) {
      return {
        nx: (toX - fromX) / dist,
        ny: (toY - fromY) / dist,
      };
    }
    const angle = Math.random() * Math.PI * 2;
    return { nx: Math.cos(angle), ny: Math.sin(angle) };
  }

  private reflectMeteor(meteor: Meteor, nx: number, ny: number): void {
    const dot = meteor.vx * nx + meteor.vy * ny;
    if (dot > 0) {
      meteor.vx -= 1.8 * dot * nx;
      meteor.vy -= 1.8 * dot * ny;
    } else {
      const speed = Math.max(150, Math.hypot(meteor.vx, meteor.vy));
      meteor.vx = -nx * speed;
      meteor.vy = -ny * speed;
    }
    meteor.angularVelocity = Phaser.Math.FloatBetween(-3.2, 3.2);
  }

  /**
   * Урон метеоритам от непрерывного ионного луча
   */
  public applyBeamDamage(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    halfWidth: number,
    damage: number,
    particleManager: ParticleManager,
    onScoreGained: (score: number, x: number, y: number) => void,
  ): void {
    const segDx = x2 - x1;
    const segDy = y2 - y1;
    const segLenSq = segDx * segDx + segDy * segDy;
    if (segLenSq < 1) return;

    for (let mIdx = this.meteors.length - 1; mIdx >= 0; mIdx--) {
      const m = this.meteors[mIdx];
      if (!m.sprite?.active) continue;
      const t = Phaser.Math.Clamp(
        ((m.sprite.x - x1) * segDx + (m.sprite.y - y1) * segDy) / segLenSq,
        0,
        1,
      );
      const projX = x1 + t * segDx;
      const projY = y1 + t * segDy;
      const dist = Phaser.Math.Distance.Between(m.sprite.x, m.sprite.y, projX, projY);
      if (dist <= m.radius + halfWidth) {
        m.hp -= damage;
        m.isHitFlash = 0.08;
        m.sprite.setTint(0x7dd3fc);
        particleManager.spawnHitSparks(m.sprite.x, m.sprite.y);
        if (m.hp <= 0) {
          this.destroyMeteor(mIdx, particleManager, onScoreGained);
        }
      }
    }
  }

  /**
   * Притягивание метеоритов к центру гравитационной воронки
   */
  public pullToward(cx: number, cy: number, radius: number, force: number, seconds: number): void {
    for (const m of this.meteors) {
      if (!m.sprite?.active) continue;
      const dx = cx - m.sprite.x;
      const dy = cy - m.sprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 12 && dist <= radius) {
        const pull = force * (1 - (dist / radius) * 0.5) * seconds;
        m.vx += (dx / dist) * pull;
        m.vy += (dy / dist) * pull;
      }
    }
  }

  /**
   * Взаимодействие снарядов бластера с метеоритами:
   * попадания высекают искры и сколы камня, при разрушении крупный метеорит раскалывается на обломки!
   */
  public checkLaserCollisions(
    weaponSystem: WeaponSystem,
    particleManager: ParticleManager,
    onScoreGained: (score: number, x: number, y: number) => void,
  ): void {
    const projectiles = weaponSystem.getLasers();

    for (let pIdx = projectiles.length - 1; pIdx >= 0; pIdx--) {
      const laser = projectiles[pIdx];
      const lx = laser.sprite.x;
      const ly = laser.sprite.y;

      for (let mIdx = this.meteors.length - 1; mIdx >= 0; mIdx--) {
        const meteor = this.meteors[mIdx];
        const dist = Phaser.Math.Distance.Between(lx, ly, meteor.sprite.x, meteor.sprite.y);

        if (dist < meteor.radius + 12) {
          // Уничтожаем снаряд и создаем искры удара о камень
          laser.sprite.destroy();
          projectiles.splice(pIdx, 1);

          this.emitImpactSparks(lx, ly, particleManager);
          soundFx.playHit();

          // Урон метеориту
          const damage = laser.damage || 1.5;
          meteor.hp -= damage;
          meteor.isHitFlash = 0.08;
          meteor.sprite.setTint(0xffffff);

          if (meteor.hp <= 0) {
            this.destroyMeteor(mIdx, particleManager, onScoreGained);
          }

          break; // Снаряд уже уничтожен
        }
      }
    }
  }

  /**
   * Разрушение метеорита огнем орудий
   */
  private destroyMeteor(
    mIdx: number,
    particleManager: ParticleManager,
    onScoreGained: (score: number, x: number, y: number) => void,
  ): void {
    const m = this.meteors[mIdx];
    const mx = m.sprite.x;
    const my = m.sprite.y;
    const cat = m.sizeCategory;

    const visualScale = Math.max(0.35, m.radius / 92);
    soundFx.playExplosion();
    this.emitMeteorExplosion(mx, my, visualScale, particleManager);

    // Очки за уничтожение космического тела
    let scoreReward = 30;
    if (cat === 'medium') scoreReward = 60;
    if (cat === 'large') scoreReward = 120;
    if (cat === 'giant') scoreReward = 250;
    onScoreGained(scoreReward, mx, my);

    // Удаляем исходный спрайт
    m.sprite.destroy();
    this.meteors.splice(mIdx, 1);

    // Раскалывание крупных метеоритов на мелкие осколки!
    if (cat === 'giant') {
      const angle1 = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const angle2 = angle1 + Math.PI * Phaser.Math.FloatBetween(0.65, 0.95);
      this.spawnMeteorAt(mx - 25, my - 25, angle1, 'medium');
      this.spawnMeteorAt(mx + 25, my + 25, angle2, 'medium');
    } else if (cat === 'large') {
      const angle1 = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const angle2 = angle1 + Math.PI * Phaser.Math.FloatBetween(0.65, 0.95);
      this.spawnMeteorAt(mx - 15, my - 15, angle1, 'small');
      this.spawnMeteorAt(mx + 15, my + 15, angle2, 'small');
    }
  }

  /**
   * Проверка столкновений метеоритов с вражескими кораблями.
   * Астероиды ОТСКАКИВАЮТ от вражеских кораблей и НЕ убивают их.
   */
  public checkEnemyCollisions(
    enemyManager: EnemyManager,
    particleManager: ParticleManager,
    _onEnemyKilled?: (score: number, x: number, y: number, enemyType?: any, isBoss?: boolean) => void,
  ): void {
    const enemies = enemyManager.getEnemies();
    for (let mIdx = this.meteors.length - 1; mIdx >= 0; mIdx--) {
      const meteor = this.meteors[mIdx];

      for (let e = enemies.length - 1; e >= 0; e--) {
        const enemy = enemies[e];
        const dist = Phaser.Math.Distance.Between(meteor.sprite.x, meteor.sprite.y, enemy.sprite.x, enemy.sprite.y);
        const minDist = meteor.radius + enemy.radius;

        if (dist <= minDist) {
          const { nx, ny } = this.computeCollisionNormal(
            meteor.sprite.x,
            meteor.sprite.y,
            enemy.sprite.x,
            enemy.sprite.y,
            dist,
          );

          const overlap = minDist - dist + 3;

          // Дрейфующий астероид: отскакивает от врага
          meteor.sprite.x -= nx * overlap * 0.6;
          meteor.sprite.y -= ny * overlap * 0.6;
          enemy.sprite.x += nx * overlap * 0.4;
          enemy.sprite.y += ny * overlap * 0.4;

          // Физический отскок астероида
          this.reflectMeteor(meteor, nx, ny);

          soundFx.playHit();
          this.emitImpactSparks(enemy.sprite.x, enemy.sprite.y, particleManager);
          // ВРАГИ НЕ ПОГИБАЮТ И НЕ ПОЛУЧАЮТ УРОНА ОТ АСТЕРОИДОВ
        }
      }
    }
  }

  /**
   * Частицы пыли и искр позади летящего астероида или обломка конструкции
   */
  private emitMeteorTrail(meteor: Meteor, _particleManager: ParticleManager): void {
    const flightAngle = Math.atan2(meteor.vy, meteor.vx);
    const rearAngle = flightAngle + Math.PI;

    const offsetDist = meteor.radius * 0.7;
    const tx = meteor.sprite.x + Math.cos(rearAngle) * offsetDist;
    const ty = meteor.sprite.y + Math.sin(rearAngle) * offsetDist;
    const visualScale = Phaser.Math.Clamp(meteor.radius / 92, 0.3, 1.8);

    const trailColor = Math.random() < 0.6 ? 0xb45309 : 0x78716c;

    // Пылевые / дымовые частицы
    const dust = this.scene.add.circle(
      tx + Phaser.Math.Between(-6, 6),
      ty + Phaser.Math.Between(-6, 6),
      Phaser.Math.FloatBetween(2, 4.5) * visualScale,
      trailColor,
      0.65,
    );
    dust.setDepth(7);

    this.scene.tweens.add({
      targets: dust,
      alpha: 0,
      scale: 0.2,
      duration: Phaser.Math.Between(350, 700),
      ease: 'Quad.easeOut',
      onComplete: () => dust.destroy(),
    });
  }

  /**
   * Искры при ударе снаряда о твердую породу или металлическую обшивку
   */
  private emitImpactSparks(x: number, y: number, particleManager: ParticleManager): void {
    particleManager.spawnHitSparks(x, y);

    const chipColor = 0xd97706;
    for (let i = 0; i < 4; i++) {
      const rockChip = this.scene.add.rectangle(
        x,
        y,
        Phaser.Math.Between(2, 4),
        Phaser.Math.Between(2, 4),
        chipColor,
      );
      rockChip.setDepth(14);

      this.scene.tweens.add({
        targets: rockChip,
        x: x + Phaser.Math.Between(-25, 25),
        y: y + Phaser.Math.Between(-25, 25),
        alpha: 0,
        rotation: Phaser.Math.FloatBetween(-3, 3),
        duration: Phaser.Math.Between(250, 450),
        onComplete: () => rockChip.destroy(),
      });
    }
  }

  /**
   * Мощный разрыв препятствия на обломки и взрывную волну
   */
  private emitMeteorExplosion(
    x: number,
    y: number,
    scale: number,
    particleManager: ParticleManager,
  ): void {
    particleManager.spawnExplosion(x, y);

    // Осколки камня или обшивки
    const chipCount = Math.floor(10 + scale * 12);
    for (let i = 0; i < chipCount; i++) {
      const shardSize = Phaser.Math.Between(3, 7) * scale;
      const shardColor = Math.random() < 0.5 ? 0x92400e : 0x78716c;
      const shard = this.scene.add.rectangle(
        x,
        y,
        shardSize,
        shardSize,
        shardColor,
      );
      shard.setDepth(14);

      const angle = Math.random() * Math.PI * 2;
      const dist = Phaser.Math.Between(40, 160) * scale;

      this.scene.tweens.add({
        targets: shard,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        rotation: Phaser.Math.FloatBetween(-6, 6),
        duration: Phaser.Math.Between(400, 850),
        ease: 'Cubic.easeOut',
        onComplete: () => shard.destroy(),
      });
    }
  }

  public reset(): void {
    for (const m of this.meteors) {
      m.sprite.destroy();
    }
    this.meteors = [];
    this.spawnTimer = 0.5;
  }

  public destroy(): void {
    this.reset();
  }
}
