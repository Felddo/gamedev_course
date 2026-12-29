import Phaser from 'phaser';
import { DebrisParticle } from './types';
import { CustomShipAssembly } from './shipBuilder/ShipBuilderModal';

const MAX_ACTIVE_PARTICLES = 150;
const MAX_SOFT_PARTICLES = 95;
const MAX_POOL_PER_TEXTURE = 180;

/**
 * Менеджер визуальных спецэффектов космического боя:
 * плазменные вспышки, искры столкновений, взрывы, след маршевых сопел
 */
export class ParticleManager {
  private scene: Phaser.Scene;
  private particles: DebrisParticle[] = [];
  private spritePools = new Map<string, Phaser.GameObjects.Sprite[]>();
  private lastScrapPickupFxAt = 0;
  private lastXpPickupFxAt = 0;
  private lastHitSparkFxAt = 0;
  private lastEnemyMuzzleFxAt = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  private isNearCamera(x: number, y: number, margin = 120): boolean {
    const view = this.scene.cameras.main?.worldView;
    if (!view || view.width <= 0) return true;
    return (
      x >= view.x - margin &&
      x <= view.right + margin &&
      y >= view.y - margin &&
      y <= view.bottom + margin
    );
  }

  private acquirePooledSprite(textureKey: string, x: number, y: number): Phaser.GameObjects.Sprite {
    const pool = this.spritePools.get(textureKey);
    const reused = pool?.pop();
    if (reused && reused.scene) {
      reused.setPosition(x, y);
      reused.setActive(true);
      reused.setVisible(true);
      reused.setRotation(0);
      reused.setScale(1, 1);
      reused.setAlpha(1);
      reused.clearTint();
      reused.setBlendMode(Phaser.BlendModes.NORMAL);
      return reused;
    }
    return this.scene.add.sprite(x, y, textureKey);
  }

  private releaseParticle(p: DebrisParticle): void {
    if (p.pooledKey && p.sprite instanceof Phaser.GameObjects.Sprite && p.sprite.scene) {
      let pool = this.spritePools.get(p.pooledKey);
      if (!pool) {
        pool = [];
        this.spritePools.set(p.pooledKey, pool);
      }
      if (pool.length < MAX_POOL_PER_TEXTURE) {
        p.sprite.setActive(false);
        p.sprite.setVisible(false);
        pool.push(p.sprite);
        return;
      }
    }
    p.sprite.destroy();
  }

  public reset(): void {
    for (const p of this.particles) {
      this.releaseParticle(p);
    }
    this.particles.length = 0;
  }

  public update(seconds: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.sprite.x += p.vx * seconds;
      p.sprite.y += p.vy * seconds;
      if (p.vr) {
        p.sprite.rotation += p.vr * seconds;
      }
      if (p.scaleVel) {
        const nextScale = Math.max(0.05, p.sprite.scaleX + p.scaleVel * seconds);
        p.sprite.setScale(nextScale);
      }
      p.alpha -= p.decay * seconds;
      p.sprite.setAlpha(Math.max(0, p.alpha));

      if (p.alpha <= 0) {
        this.releaseParticle(p);
        const last = this.particles.length - 1;
        if (i !== last) {
          this.particles[i] = this.particles[last];
        }
        this.particles.pop();
      }
    }
  }

  /**
   * Сноп искр и стартовая вспышка из дюз при начале форсажа
   */
  public spawnDashBurstFire(x: number, y: number, rearAngle: number): void {
    const rx = x + Math.cos(rearAngle) * 26;
    const ry = y + Math.sin(rearAngle) * 26;

    const flashKey = this.scene.textures.exists('explosion_flash_circle')
      ? 'explosion_flash_circle'
      : 'spark_particle';
    const flash = this.acquirePooledSprite(flashKey, rx, ry);
    flash.setScale(flashKey === 'explosion_flash_circle' ? 0.6 : 4.5);
    flash.setTint(0xfacc15);
    flash.setDepth(14);
    flash.setBlendMode(Phaser.BlendModes.ADD);
    this.particles.push({
      sprite: flash,
      vx: 0,
      vy: 0,
      alpha: 0.95,
      decay: 7.5,
      scaleVel: flashKey === 'explosion_flash_circle' ? 5.5 : 38,
      pooledKey: flashKey,
    });

    for (let i = 0; i < 18; i++) {
      const spark = this.acquirePooledSprite('spark_particle', rx, ry);
      spark.setScale(Phaser.Math.FloatBetween(1.0, 1.8));
      const colors = [0xffffff, 0xfacc15, 0xf97316, 0xef4444];
      spark.setTint(colors[i % colors.length]);
      spark.setDepth(12);

      const spread = rearAngle + (Math.random() - 0.5) * 1.1;
      const speed = Phaser.Math.Between(140, 360);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(spread) * speed,
        vy: Math.sin(spread) * speed,
        alpha: 1.0,
        decay: 3.2,
        pooledKey: 'spark_particle',
      });
    }
  }

  /**
   * Плазменный шлейф двигателей в открытом космосе при активном улучшении
   */
  public spawnDashFireTrail(x: number, y: number, rearAngle: number, shipRotation: number): void {
    if (this.particles.length >= MAX_ACTIVE_PARTICLES) return;
    const sideAngle = rearAngle + Math.PI / 2;
    const rx = x + Math.cos(rearAngle) * 22;
    const ry = y + Math.sin(rearAngle) * 22;

    const offsets = [-18, 0, 18];
    for (const offset of offsets) {
      const tx = rx + Math.cos(sideAngle) * offset + (Math.random() - 0.5) * 6;
      const ty = ry + Math.sin(sideAngle) * offset + (Math.random() - 0.5) * 6;

      const firePatch = this.acquirePooledSprite('fire_trail_patch', tx, ty);
      firePatch.setRotation(shipRotation + (Math.random() - 0.5) * 0.4);
      firePatch.setScale(Phaser.Math.FloatBetween(0.9, 1.4));
      firePatch.setDepth(3);
      firePatch.setAlpha(0.95);

      this.particles.push({
        sprite: firePatch,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        alpha: 0.95,
        decay: 0.72,
        pooledKey: 'fire_trail_patch',
      });

      if (Math.random() < 0.65) {
        const ember = this.acquirePooledSprite('spark_particle', tx, ty);
        ember.setScale(Phaser.Math.FloatBetween(0.5, 0.9));
        ember.setTint(0xfacc15);
        ember.setDepth(4);
        this.particles.push({
          sprite: ember,
          vx: (Math.random() - 0.5) * 25,
          vy: -Phaser.Math.Between(15, 45),
          alpha: 0.9,
          decay: 1.4,
          pooledKey: 'spark_particle',
        });
      }
    }
  }

  /**
   * Круговой выброс плазменных искр при активации режима овердрайва
   */
  public spawnSuperActivationBurst(x: number, y: number, rearAngle: number): void {
    for (let i = 0; i < 18; i++) {
      const spark = this.acquirePooledSprite('spark_particle', x, y);
      spark.setScale(Phaser.Math.FloatBetween(1.0, 2.0));
      spark.setTint(Math.random() < 0.5 ? 0xfacc15 : 0xf97316);
      spark.setDepth(12);

      const angle = rearAngle + (Math.random() - 0.5) * Math.PI * 0.8;
      const spd = Phaser.Math.Between(180, 480);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        alpha: 1.0,
        decay: 3.5,
        pooledKey: 'spark_particle',
      });
    }
  }

  /**
   * След плазмы и выхлопа космолета из спрайтов космических эффектов
   */
  public spawnShipExhaust(x: number, y: number, exhaustAngle: number, isSuper: boolean): void {
    if (this.particles.length >= MAX_ACTIVE_PARTICLES) return;
    const smokeKeys = ['space_effect_008', 'space_effect_010', 'space_effect_013'];
    const chosenKey = smokeKeys[Math.floor(Math.random() * smokeKeys.length)];
    if (!this.scene.textures.exists(chosenKey)) return;

    const smoke = this.acquirePooledSprite(chosenKey, x, y);
    smoke.setRotation(Math.random() * Math.PI * 2);
    smoke.setScale(Phaser.Math.FloatBetween(0.35, 0.65));
    smoke.setDepth(8);
    smoke.setAlpha(0.65);
    if (isSuper) {
      smoke.setTint(0x38bdf8);
    }

    const spread = exhaustAngle + (Math.random() - 0.5) * 0.45;
    const speed = Phaser.Math.Between(45, 95);
    this.particles.push({
      sprite: smoke,
      vx: Math.cos(spread) * speed,
      vy: Math.sin(spread) * speed,
      alpha: 0.65,
      decay: 2.2,
      pooledKey: chosenKey,
    });
  }

  /**
   * Световой шлейф сопел при форсаже космолета
   */
  public spawnShipDashTrail(x: number, y: number, exhaustAngle: number): void {
    if (this.particles.length >= MAX_ACTIVE_PARTICLES) return;
    const key = Math.random() < 0.65 ? 'space_effect_017' : 'space_effect_008';
    if (!this.scene.textures.exists(key)) return;

    const part = this.acquirePooledSprite(key, x, y);
    part.setRotation(exhaustAngle + Math.PI / 2);
    part.setScale(Phaser.Math.FloatBetween(0.7, 1.2));
    part.setDepth(9);
    part.setAlpha(0.85);

    const speed = Phaser.Math.Between(60, 140);
    this.particles.push({
      sprite: part,
      vx: Math.cos(exhaustAngle) * speed,
      vy: Math.sin(exhaustAngle) * speed,
      alpha: 0.85,
      decay: 3.8,
      pooledKey: key,
    });
  }

  /**
   * Вспышка носового орудия корабля
   */
  public spawnMuzzleFlash(x: number, y: number, angle: number): void {
    if (this.particles.length >= MAX_ACTIVE_PARTICLES - 15) return;
    const flashKey = this.scene.textures.exists('explosion_flash_circle')
      ? 'explosion_flash_circle'
      : 'spark_particle';
    const flash = this.acquirePooledSprite(flashKey, x, y);
    flash.setScale(flashKey === 'explosion_flash_circle' ? 0.3 : 2.2);
    flash.setTint(0xfacc15);
    flash.setDepth(15);
    flash.setAlpha(0.95);
    flash.setBlendMode(Phaser.BlendModes.ADD);
    this.particles.push({
      sprite: flash,
      vx: 0,
      vy: 0,
      alpha: 0.95,
      decay: 13.0,
      scaleVel: flashKey === 'explosion_flash_circle' ? 3.2 : 24,
      pooledKey: flashKey,
    });

    const smokeCount = this.particles.length >= MAX_SOFT_PARTICLES ? 0 : 2;
    for (let i = 0; i < smokeCount; i++) {
      const smoke = this.acquirePooledSprite('spark_particle', x, y);
      smoke.setScale(Phaser.Math.FloatBetween(0.8, 1.3));
      smoke.setTint(0x94a3b8);
      smoke.setDepth(14);

      const spreadAngle = angle + (Math.random() - 0.5) * 0.45;
      const speed = Phaser.Math.Between(50, 130);

      this.particles.push({
        sprite: smoke,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed,
        alpha: 0.7,
        decay: 3.0,
        pooledKey: 'spark_particle',
      });
    }
  }

  /**
   * Искры при кинетическом и плазменном попадании
   */
  public spawnHitSparks(x: number, y: number): void {
    if (this.particles.length >= MAX_ACTIVE_PARTICLES - 10 || !this.isNearCamera(x, y)) return;
    const now = this.scene.time?.now ?? performance.now();
    if (now - this.lastHitSparkFxAt < 22 && this.particles.length >= 60) return;
    this.lastHitSparkFxAt = now;

    const count = this.particles.length >= MAX_SOFT_PARTICLES ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const sprite = this.acquirePooledSprite('spark_particle', x, y);
      sprite.setScale(0.7);
      sprite.setTint(0xfacc15);
      sprite.setDepth(12);

      const angle = Math.random() * Math.PI * 2;
      const speed = Phaser.Math.Between(80, 180);

      this.particles.push({
        sprite,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 5,
        pooledKey: 'spark_particle',
      });
    }
  }

  /**
   * Пылевой шлейф позади метеорита (без создания Circle + Tween)
   */
  public spawnMeteorTrailDust(x: number, y: number, radius: number, color: number): void {
    if (this.particles.length >= MAX_SOFT_PARTICLES || !this.isNearCamera(x, y, 80)) return;
    const dust = this.acquirePooledSprite('spark_particle', x, y);
    dust.setScale(Math.max(0.45, radius * 0.25));
    dust.setTint(color);
    dust.setDepth(7);
    dust.setAlpha(0.65);

    this.particles.push({
      sprite: dust,
      vx: 0,
      vy: 0,
      alpha: 0.65,
      decay: Phaser.Math.FloatBetween(0.95, 1.85),
      scaleVel: -0.9,
      pooledKey: 'spark_particle',
    });
  }

  /**
   * Каменные сколы при ударе о метеорит (без создания Rectangle + Tween)
   */
  public spawnRockChips(x: number, y: number, count = 4): void {
    if (this.particles.length >= MAX_ACTIVE_PARTICLES - 15 || !this.isNearCamera(x, y)) return;
    const texKey = this.scene.textures.exists('rock_chip_particle') ? 'rock_chip_particle' : 'spark_particle';
    const chipColor = 0xd97706;
    const cappedCount = Math.min(count, this.particles.length >= MAX_SOFT_PARTICLES ? 2 : 3);
    for (let i = 0; i < cappedCount; i++) {
      const chip = this.acquirePooledSprite(texKey, x, y);
      chip.setScale(Phaser.Math.FloatBetween(0.4, 0.75));
      chip.setTint(chipColor);
      chip.setDepth(14);
      const angle = Math.random() * Math.PI * 2;
      const spd = Phaser.Math.Between(35, 85);
      this.particles.push({
        sprite: chip,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        vr: Phaser.Math.FloatBetween(-6, 6),
        alpha: 1,
        decay: Phaser.Math.FloatBetween(2.3, 3.8),
        pooledKey: texKey,
      });
    }
  }

  /**
   * Обломки породы при разрушении метеорита (без создания Rectangle + Tween)
   */
  public spawnMeteorShards(x: number, y: number, scale: number): void {
    if (this.particles.length >= MAX_ACTIVE_PARTICLES || !this.isNearCamera(x, y)) return;
    const texKey = this.scene.textures.exists('rock_chip_particle') ? 'rock_chip_particle' : 'spark_particle';
    const chipCount = Math.min(12, Math.floor(5 + scale * 6));
    for (let i = 0; i < chipCount; i++) {
      if (this.particles.length >= MAX_ACTIVE_PARTICLES) break;
      const shard = this.acquirePooledSprite(texKey, x, y);
      shard.setScale(Phaser.Math.FloatBetween(0.55, 1.2) * scale);
      shard.setTint(i % 2 === 0 ? 0x92400e : 0x78716c);
      shard.setDepth(14);

      const angle = Math.random() * Math.PI * 2;
      const speed = Phaser.Math.Between(80, 240) * Math.max(0.6, scale);
      this.particles.push({
        sprite: shard,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vr: Phaser.Math.FloatBetween(-8, 8),
        alpha: 1,
        decay: Phaser.Math.FloatBetween(1.3, 2.4),
        pooledKey: texKey,
      });
    }
  }

  /**
   * Сноп искр при столкновении
   */
  public spawnSparkBurst(x: number, y: number): void {
    this.spawnHitSparks(x, y);
  }

  /**
   * Взрыв при уничтожении вражеского корабля
   */
  public spawnExplosion(x: number, y: number): void {
    if (!this.isNearCamera(x, y) || this.particles.length >= MAX_ACTIVE_PARTICLES) return;
    const flashKey = this.scene.textures.exists('explosion_flash_circle')
      ? 'explosion_flash_circle'
      : 'spark_particle';
    const flash = this.acquirePooledSprite(flashKey, x, y);
    flash.setScale(flashKey === 'explosion_flash_circle' ? 0.9 : 6.8);
    flash.setTint(0xffedd5);
    flash.setDepth(15);
    flash.setBlendMode(Phaser.BlendModes.ADD);
    this.particles.push({
      sprite: flash,
      vx: 0,
      vy: 0,
      alpha: 0.95,
      decay: 5.2,
      scaleVel: flashKey === 'explosion_flash_circle' ? 4.2 : 28,
      pooledKey: flashKey,
    });

    const sparkCount = this.particles.length >= MAX_SOFT_PARTICLES ? 3 : 7;
    for (let i = 0; i < sparkCount; i++) {
      if (this.particles.length >= MAX_ACTIVE_PARTICLES) break;
      const sprite = this.acquirePooledSprite('spark_particle', x, y);
      sprite.setScale(Phaser.Math.FloatBetween(0.8, 1.4));
      sprite.setTint(Math.random() < 0.5 ? 0xef4444 : 0xf97316);
      sprite.setDepth(14);

      const angle = Math.random() * Math.PI * 2;
      const speed = Phaser.Math.Between(70, 240);

      this.particles.push({
        sprite,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 2.2,
        pooledKey: 'spark_particle',
      });
    }
  }

  /**
   * Пулированная ударная волна-кольцо (вместо add.circle + Tween при каждом попадании)
   */
  public spawnRingEffect(x: number, y: number, radius: number, color: number, decay = 4.4): void {
    if (!this.isNearCamera(x, y) || this.particles.length >= MAX_ACTIVE_PARTICLES) return;
    const ringKey = this.scene.textures.exists('explosion_ring_circle')
      ? 'explosion_ring_circle'
      : 'spark_particle';
    const ring = this.acquirePooledSprite(ringKey, x, y);
    const startScale = ringKey === 'explosion_ring_circle' ? Math.max(0.4, radius / 95) : 3.5;
    ring.setScale(startScale);
    ring.setTint(color);
    ring.setDepth(13);
    ring.setAlpha(0.85);
    ring.setBlendMode(Phaser.BlendModes.ADD);
    this.particles.push({
      sprite: ring,
      vx: 0,
      vy: 0,
      alpha: 0.85,
      decay,
      scaleVel: ringKey === 'explosion_ring_circle' ? (radius / 32) * decay * 0.75 : 22,
      pooledKey: ringKey,
    });
  }

  /**
   * Эффектный взрыв корабля игрока перед появлением окна поражения:
   * вспышка реактора, ударные волны, сноп искр, дым и разлёт обломков модулей.
   */
  public spawnPlayerShipExplosion(
    x: number,
    y: number,
    shipFacingAngle: number,
    assembly?: CustomShipAssembly | null,
  ): void {
    // 1. Яркая вспышка детонации реактора
    const coreFlash = this.scene.add.circle(x, y, 36, 0xffffff, 1.0);
    coreFlash.setDepth(18);
    this.scene.tweens.add({
      targets: coreFlash,
      scale: 2.6,
      alpha: 0,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => coreFlash.destroy(),
    });

    // 2. Оранжево-жёлтая взрывная волна
    const blastRing = this.scene.add.circle(x, y, 26, 0xf97316, 0.85);
    blastRing.setStrokeStyle(3, 0xfef08a, 0.95);
    blastRing.setDepth(17);
    this.scene.tweens.add({
      targets: blastRing,
      scale: 4.4,
      alpha: 0,
      duration: 540,
      ease: 'Cubic.easeOut',
      onComplete: () => blastRing.destroy(),
    });

    // 3. Вторичная красная ударная волна
    const outerWave = this.scene.add.circle(x, y, 22, 0xef4444, 0.55);
    outerWave.setStrokeStyle(2, 0xfca5a5, 0.85);
    outerWave.setDepth(16.5);
    this.scene.tweens.add({
      targets: outerWave,
      scale: 5.8,
      alpha: 0,
      duration: 760,
      ease: 'Cubic.easeOut',
      onComplete: () => outerWave.destroy(),
    });

    // 4. Клубы плазменного дыма
    const smokeKeys = ['space_effect_008', 'space_effect_010', 'space_effect_013'];
    for (let i = 0; i < 8; i++) {
      const key = smokeKeys[i % smokeKeys.length];
      if (!this.scene.textures.exists(key)) continue;
      const smoke = this.scene.add.sprite(
        x + Phaser.Math.Between(-12, 12),
        y + Phaser.Math.Between(-12, 12),
        key,
      );
      smoke.setScale(Phaser.Math.FloatBetween(0.75, 1.35));
      smoke.setRotation(Math.random() * Math.PI * 2);
      smoke.setTint(i % 2 === 0 ? 0xf97316 : 0x64748b);
      smoke.setDepth(15);

      const angle = (Math.PI * 2 * i) / 8 + Phaser.Math.FloatBetween(-0.25, 0.25);
      const speed = Phaser.Math.Between(55, 165);
      this.particles.push({
        sprite: smoke,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vr: Phaser.Math.FloatBetween(-2.2, 2.2),
        alpha: 0.9,
        decay: Phaser.Math.FloatBetween(0.85, 1.35),
      });
    }

    // 5. Интенсивный сноп искр и плазменных осколков
    const sparkColors = [0xffffff, 0xfef08a, 0xf97316, 0xef4444, 0x38bdf8];
    for (let i = 0; i < 36; i++) {
      const spark = this.scene.add.sprite(x, y, 'spark_particle');
      spark.setScale(Phaser.Math.FloatBetween(1.0, 2.3));
      spark.setTint(sparkColors[i % sparkColors.length]);
      spark.setDepth(16);
      spark.setBlendMode(Phaser.BlendModes.ADD);

      const angle = Math.random() * Math.PI * 2;
      const speed = Phaser.Math.Between(90, 390);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1.0,
        decay: Phaser.Math.FloatBetween(0.95, 1.75),
      });
    }

    // 6. Разлёт модулей разрушенного корабля игрока
    if (assembly && assembly.modules.length > 0) {
      const containerRot = shipFacingAngle + Math.PI / 2;
      const cosR = Math.cos(containerRot);
      const sinR = Math.sin(containerRot);

      for (const mod of assembly.modules) {
        if (!this.scene.textures.exists(mod.textureKey)) continue;
        const wx = x + cosR * mod.offsetX - sinR * mod.offsetY;
        const wy = y + sinR * mod.offsetX + cosR * mod.offsetY;

        const debris = this.scene.add.sprite(wx, wy, mod.textureKey);
        debris.setOrigin(0.5, 0.5);
        debris.setRotation(containerRot + (mod.rotationDeg * Math.PI) / 180);
        debris.setScale((mod.flipX ? -1 : 1) * 0.5, 0.5);
        debris.setDepth(15.5);
        debris.setTint(0xfca5a5);

        const baseAngle =
          Math.hypot(wx - x, wy - y) > 2
            ? Math.atan2(wy - y, wx - x) + Phaser.Math.FloatBetween(-0.45, 0.45)
            : Math.random() * Math.PI * 2;
        const speed = Phaser.Math.Between(110, 240);

        this.particles.push({
          sprite: debris,
          vx: Math.cos(baseAngle) * speed,
          vy: Math.sin(baseAngle) * speed,
          vr: Phaser.Math.FloatBetween(-5.5, 5.5),
          alpha: 1.0,
          decay: 0.85,
        });
      }
    }
  }

  /**
   * Красная дульная вспышка выстрела вражеского крейсера
   */
  public spawnEnemyMuzzleFlash(x: number, y: number, angle: number): void {
    if (this.particles.length >= MAX_SOFT_PARTICLES || !this.isNearCamera(x, y)) return;
    const now = this.scene.time?.now ?? performance.now();
    if (now - this.lastEnemyMuzzleFxAt < 32 && this.particles.length >= 50) return;
    this.lastEnemyMuzzleFxAt = now;

    const flashKey = this.scene.textures.exists('explosion_flash_circle')
      ? 'explosion_flash_circle'
      : 'spark_particle';
    const flash = this.acquirePooledSprite(flashKey, x, y);
    flash.setScale(flashKey === 'explosion_flash_circle' ? 0.45 : 3.5);
    flash.setTint(0xff0044);
    flash.setDepth(14);
    flash.setBlendMode(Phaser.BlendModes.ADD);
    this.particles.push({
      sprite: flash,
      vx: 0,
      vy: 0,
      alpha: 0.9,
      decay: 9.0,
      scaleVel: flashKey === 'explosion_flash_circle' ? 2.8 : 20,
      pooledKey: flashKey,
    });

    for (let i = 0; i < 2; i++) {
      const spark = this.acquirePooledSprite('spark_particle', x, y);
      spark.setScale(Phaser.Math.FloatBetween(0.6, 1.2));
      spark.setTint(i % 2 === 0 ? 0xef4444 : 0xffffff);
      spark.setDepth(13);

      const spread = angle + (Math.random() - 0.5) * 0.9;
      const speed = Phaser.Math.Between(120, 260);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(spread) * speed,
        vy: Math.sin(spread) * speed,
        alpha: 1,
        decay: 4.5,
        pooledKey: 'spark_particle',
      });
    }
  }

  /**
   * Мощный взрыв при ликвидации тяжелого крейсера
   */
  public spawnBigExplosion(x: number, y: number): void {
    if (!this.isNearCamera(x, y)) return;
    const ringKey = this.scene.textures.exists('explosion_ring_circle')
      ? 'explosion_ring_circle'
      : 'spark_particle';
    const flashKey = this.scene.textures.exists('explosion_flash_circle')
      ? 'explosion_flash_circle'
      : 'spark_particle';

    const ring = this.acquirePooledSprite(ringKey, x, y);
    ring.setScale(ringKey === 'explosion_ring_circle' ? 1.15 : 9.0);
    ring.setTint(0xff0044);
    ring.setDepth(15);
    ring.setBlendMode(Phaser.BlendModes.ADD);
    this.particles.push({
      sprite: ring,
      vx: 0,
      vy: 0,
      alpha: 0.85,
      decay: 3.3,
      scaleVel: ringKey === 'explosion_ring_circle' ? 6.2 : 48,
      pooledKey: ringKey,
    });

    const core = this.acquirePooledSprite(flashKey, x, y);
    core.setScale(flashKey === 'explosion_flash_circle' ? 0.65 : 5.0);
    core.setTint(0xffffff);
    core.setDepth(16);
    core.setBlendMode(Phaser.BlendModes.ADD);
    this.particles.push({
      sprite: core,
      vx: 0,
      vy: 0,
      alpha: 1.0,
      decay: 6.6,
      scaleVel: flashKey === 'explosion_flash_circle' ? 3.8 : 34,
      pooledKey: flashKey,
    });

    const sparkCount = this.particles.length >= MAX_ACTIVE_PARTICLES
      ? 0
      : this.particles.length >= MAX_SOFT_PARTICLES
        ? 5
        : 12;
    for (let i = 0; i < sparkCount; i++) {
      const sprite = this.acquirePooledSprite('spark_particle', x, y);
      sprite.setScale(Phaser.Math.FloatBetween(1.0, 2.0));
      const tints = [0xffffff, 0xef4444, 0xf97316, 0x94a3b8, 0x38bdf8];
      sprite.setTint(tints[i % tints.length]);
      sprite.setDepth(15);

      const angle = Math.random() * Math.PI * 2;
      const speed = Phaser.Math.Between(90, 360);

      this.particles.push({
        sprite,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: Phaser.Math.FloatBetween(1.4, 2.5),
        pooledKey: 'spark_particle',
      });
    }
  }

  /**
   * Колоссальный взрыв космической станции с ударной плазменной волной
   */
  public spawnStationMegaExplosion(x: number, y: number, explosionRadius: number, xpReward: number): void {
    // 1. Расширяющаяся плазменная ударная волна
    const shockwave = this.scene.add.circle(x, y, 40, 0x38bdf8, 0.9);
    shockwave.setDepth(16);
    this.scene.tweens.add({
      targets: shockwave,
      scale: explosionRadius / 35,
      alpha: 0,
      duration: 480,
      ease: 'Cubic.easeOut',
      onComplete: () => shockwave.destroy(),
    });

    // 2. Вторичная огненная волна детонации реактора
    const fireWave = this.scene.add.circle(x, y, 25, 0xf97316, 0.95);
    fireWave.setDepth(17);
    this.scene.tweens.add({
      targets: fireWave,
      scale: (explosionRadius * 0.7) / 20,
      alpha: 0,
      duration: 360,
      ease: 'Quad.easeOut',
      onComplete: () => fireWave.destroy(),
    });

    // 3. Ослепительная ядерная вспышка в эпицентре
    const coreFlash = this.scene.add.circle(x, y, 45, 0xffffff, 1.0);
    coreFlash.setDepth(18);
    this.scene.tweens.add({
      targets: coreFlash,
      alpha: 0,
      scale: 1.8,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: () => coreFlash.destroy(),
    });

    // 4. Осколки обшивки, искры и плазменные сгустки
    for (let i = 0; i < 28; i++) {
      const spark = this.acquirePooledSprite('spark_particle', x, y);
      spark.setScale(Phaser.Math.FloatBetween(1.2, 2.6));
      const colors = [0xffffff, 0x38bdf8, 0x06b6d4, 0xfacc15, 0xf97316, 0xef4444];
      spark.setTint(colors[i % colors.length]);
      spark.setDepth(16);

      const angle = Math.random() * Math.PI * 2;
      const speed = Phaser.Math.Between(120, explosionRadius * 1.8);

      this.particles.push({
        sprite: spark,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1.0,
        decay: Phaser.Math.FloatBetween(0.8, 1.8),
        pooledKey: 'spark_particle',
      });
    }

    // 5. Всплывающий текст полученного опыта (только при наличии опыта)
    if (xpReward > 0) {
      const xpText = this.scene.add.text(x, y - 20, `+${xpReward} ОПЫТ`, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '22px',
        color: '#38bdf8',
        stroke: '#020617',
        strokeThickness: 5,
      });
      xpText.setOrigin(0.5, 0.5);
      xpText.setDepth(20);

      this.scene.tweens.add({
        targets: xpText,
        y: y - 85,
        alpha: 0,
        scale: 1.25,
        duration: 1200,
        ease: 'Cubic.easeOut',
        onComplete: () => xpText.destroy(),
      });
    }
  }

  /**
   * Янтарно-золотая вспышка и металлические искры при подбирании металлолома
   */
  public spawnScrapPickup(x: number, y: number, _scrapValue: number): void {
    const now = this.scene.time?.now ?? performance.now();
    if (now - this.lastScrapPickupFxAt < 75 || this.particles.length >= 160) return;
    this.lastScrapPickupFxAt = now;

    const colors = [0xfef08a, 0xfbbf24, 0xf59e0b];
    for (let i = 0; i < 3; i++) {
      const spark = this.acquirePooledSprite('spark_particle', x, y);
      spark.setScale(0.9);
      spark.setTint(colors[i]);
      spark.setDepth(16);
      spark.setBlendMode(Phaser.BlendModes.ADD);

      const angle = (i * Math.PI * 2) / 3 + Phaser.Math.FloatBetween(-0.4, 0.4);
      const speed = Phaser.Math.Between(70, 140);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 0.95,
        decay: 4.5,
        pooledKey: 'spark_particle',
      });
    }
  }

  /**
   * Искры металлической пыли при магнитном полете металлолома к кораблю
   */
  public spawnScrapTrailSpark(_x: number, _y: number): void {
    // Упрощено для стабильного FPS на мобильных устройствах
  }

  /**
   * Эффект ионизации космического газа и свечение туманности при касании границы сектора
   */
  public spawnXpPickup(x: number, y: number): void {
    const now = this.scene.time?.now ?? performance.now();
    if (now - this.lastXpPickupFxAt < 75 || this.particles.length >= 160) return;
    this.lastXpPickupFxAt = now;

    const colors = [0xe0f2fe, 0x38bdf8];
    for (let i = 0; i < 2; i++) {
      const spark = this.acquirePooledSprite('spark_particle', x, y);
      spark.setScale(0.85);
      spark.setTint(colors[i]);
      spark.setDepth(16);
      spark.setBlendMode(Phaser.BlendModes.ADD);

      const angle = i * Math.PI + Phaser.Math.FloatBetween(-0.5, 0.5);
      const speed = Phaser.Math.Between(60, 120);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 0.9,
        decay: 4.8,
        pooledKey: 'spark_particle',
      });
    }
  }

  public spawnXpTrailSpark(_x: number, _y: number): void {
    // Упрощено для стабильного FPS на мобильных устройствах
  }

  public spawnNebulaContact(x: number, y: number): void {
    const ring = this.scene.add.circle(x, y, 16, 0xa855f7, 0.45);
    ring.setDepth(12);
    ring.setStrokeStyle(2, 0x38bdf8, 0.7);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.4,
      alpha: 0,
      duration: 380,
      ease: 'Sine.easeOut',
      onComplete: () => ring.destroy(),
    });

    const colors = [0xc084fc, 0x38bdf8, 0x818cf8, 0xa855f7];
    for (let i = 0; i < 6; i++) {
      const p = this.scene.add.circle(
        x + Phaser.Math.Between(-10, 10),
        y + Phaser.Math.Between(-10, 10),
        Phaser.Math.FloatBetween(2, 4),
        Phaser.Utils.Array.GetRandom(colors),
        0.8,
      );
      p.setDepth(13);
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const speed = Phaser.Math.Between(30, 90);
      this.scene.tweens.add({
        targets: p,
        x: p.x + Math.cos(angle) * speed,
        y: p.y + Math.sin(angle) * speed,
        alpha: 0,
        scale: 0.3,
        duration: Phaser.Math.Between(280, 500),
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  /**
   * Всплывающие зелёные цифры лечения (+HP)
   */
  public spawnHealNumber(x: number, y: number, amount: number): void {
    const val = Math.max(1, Math.round(amount));
    const txt = this.scene.add.text(
      x + Phaser.Math.Between(-14, 14),
      y - 26,
      `+${val} HP`,
      {
        fontFamily: "'JetBrains Mono', system-ui, sans-serif",
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#4ade80',
        stroke: '#022c22',
        strokeThickness: 4,
      },
    );
    txt.setOrigin(0.5, 0.5);
    txt.setDepth(21);

    this.scene.tweens.add({
      targets: txt,
      y: txt.y - 44,
      alpha: 0,
      scale: 1.15,
      duration: 850,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  /**
   * Восходящие зелёные микро-частицы нано-ремонта
   */
  public spawnRepairParticles(x: number, y: number): void {
    if (this.particles.length >= 180) return;
    const ox = Phaser.Math.Between(-24, 24);
    const oy = Phaser.Math.Between(-12, 18);
    const texKey = this.scene.textures.exists('rock_chip_particle') ? 'rock_chip_particle' : 'spark_particle';
    const p = this.acquirePooledSprite(texKey, x + ox, y + oy);
    p.setScale(0.5, 1.15);
    p.setTint(0x4ade80);
    p.setDepth(14);
    this.particles.push({
      sprite: p,
      vx: Phaser.Math.FloatBetween(-12, 12),
      vy: Phaser.Math.FloatBetween(-65, -35),
      alpha: 0.95,
      decay: 2.2,
      pooledKey: texKey,
    });
  }

  /**
   * Призрачный силуэт корабля для рывка (Shift) и фазового скачка
   */
  public spawnShipAfterimage(
    x: number,
    y: number,
    facingAngle: number,
    assembly: CustomShipAssembly | null | undefined,
    fallbackTexture: string,
    fallbackScale: number,
    tint = 0x38bdf8,
    alpha = 0.4,
  ): void {
    if (this.particles.length >= 190) return;

    if (assembly && assembly.modules.length > 0) {
      const containerRot = facingAngle + Math.PI / 2;
      const cosR = Math.cos(containerRot);
      const sinR = Math.sin(containerRot);
      // Берём ключевые модули (до 4 штук) для лёгкого и красивого шлейфа
      const keyMods = assembly.modules
        .filter((m) => m.category === 'body' || m.category === 'wings' || m.category === 'pilot')
        .slice(0, 4);
      const modsToDraw = keyMods.length > 0 ? keyMods : assembly.modules.slice(0, 3);

      for (const mod of modsToDraw) {
        if (!this.scene.textures.exists(mod.textureKey)) continue;
        const wx = x + cosR * mod.offsetX - sinR * mod.offsetY;
        const wy = y + sinR * mod.offsetX + cosR * mod.offsetY;
        const ghost = this.scene.add.sprite(wx, wy, mod.textureKey);
        ghost.setOrigin(0.5, 0.5);
        ghost.setRotation(containerRot + (mod.rotationDeg * Math.PI) / 180);
        ghost.setScale((mod.flipX ? -1 : 1) * 0.5, 0.5);
        ghost.setTint(tint);
        ghost.setBlendMode(Phaser.BlendModes.ADD);
        ghost.setDepth(8.5);
        ghost.setAlpha(alpha);
        this.particles.push({
          sprite: ghost,
          vx: 0,
          vy: 0,
          alpha,
          decay: alpha * 4.5,
        });
      }
      return;
    }

    if (!this.scene.textures.exists(fallbackTexture)) return;
    const ghost = this.scene.add.sprite(x, y, fallbackTexture);
    ghost.setOrigin(0.5, 0.5);
    ghost.setRotation(facingAngle - Math.PI / 2);
    ghost.setScale(fallbackScale);
    ghost.setTint(tint);
    ghost.setBlendMode(Phaser.BlendModes.ADD);
    ghost.setDepth(8.5);
    ghost.setAlpha(alpha);
    this.particles.push({
      sprite: ghost,
      vx: 0,
      vy: 0,
      alpha,
      decay: alpha * 4.5,
    });
  }

  /**
   * Световая полоса и волна гиперпрыжка (при входе и выходе с арены)
   */
  public spawnWarpStreak(x: number, y: number, facingAngle: number, color = 0x34d399): void {
    const ring = this.scene.add.circle(x, y, 16, color, 0.25);
    ring.setStrokeStyle(3, 0xe0f2fe, 0.95);
    ring.setDepth(16);
    this.scene.tweens.add({
      targets: ring,
      scale: 4.2,
      alpha: 0,
      duration: 360,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });

    const streak = this.scene.add.rectangle(x, y, 130, 10, color, 0.9);
    streak.setRotation(facingAngle);
    streak.setDepth(15.5);
    streak.setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: streak,
      scaleX: 2.2,
      scaleY: 0.15,
      alpha: 0,
      duration: 320,
      ease: 'Quad.easeOut',
      onComplete: () => streak.destroy(),
    });

    for (let i = 0; i < 16; i++) {
      const spark = this.scene.add.sprite(x, y, 'spark_particle');
      spark.setScale(Phaser.Math.FloatBetween(0.9, 1.7));
      spark.setTint(i % 2 === 0 ? color : 0xffffff);
      spark.setBlendMode(Phaser.BlendModes.ADD);
      spark.setDepth(16);
      const a = facingAngle + Math.PI + Phaser.Math.FloatBetween(-0.7, 0.7);
      const spd = Phaser.Math.Between(140, 360);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        alpha: 1,
        decay: 3.0,
      });
    }
  }

  /**
   * Чистая научно-фантастическая телепортация корабля при завершении уровня (без взрывов и огня)
   */
  public spawnWarpOutTeleport(x: number, y: number, facingAngle: number): void {
    // 1. Внешнее кольцо портала, сжимающееся к кораблю
    const outerPortal = this.scene.add.circle(x, y, 52, 0x06b6d4, 0.14);
    outerPortal.setStrokeStyle(2.5, 0x67e8f9, 0.95);
    outerPortal.setDepth(16.5);
    this.scene.tweens.add({
      targets: outerPortal,
      scale: 0.15,
      alpha: 0,
      duration: 340,
      ease: 'Cubic.easeIn',
      onComplete: () => outerPortal.destroy(),
    });

    // 2. Внутренняя лазурная вспышка дематериализации
    const coreFlash = this.scene.add.circle(x, y, 20, 0xe0f2fe, 0.95);
    coreFlash.setDepth(17);
    coreFlash.setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: coreFlash,
      scaleX: 0.4,
      scaleY: 2.2,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => coreFlash.destroy(),
    });

    // 3. Направленный луч варп-прыжка по курсу корабля
    const warpBeam = this.scene.add.rectangle(x, y, 210, 12, 0x38bdf8, 0.85);
    warpBeam.setRotation(facingAngle);
    warpBeam.setDepth(16);
    warpBeam.setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: warpBeam,
      scaleX: 2.4,
      scaleY: 0.1,
      alpha: 0,
      duration: 360,
      ease: 'Quad.easeOut',
      onComplete: () => warpBeam.destroy(),
    });

    // 4. Голубые и мятные частицы телепортации, уходящие в луч
    const colors = [0x67e8f9, 0x34d399, 0xe0f2fe];
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Phaser.Math.Between(24, 62);
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      const spark = this.scene.add.sprite(px, py, 'spark_particle');
      spark.setScale(Phaser.Math.FloatBetween(0.7, 1.3));
      spark.setTint(colors[i % colors.length]);
      spark.setBlendMode(Phaser.BlendModes.ADD);
      spark.setDepth(16.8);

      const spd = Phaser.Math.Between(120, 280);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(facingAngle) * spd,
        vy: Math.sin(facingAngle) * spd,
        alpha: 0.95,
        decay: 2.7,
      });
    }
  }

  /**
   * Эффект варп-выхода босса в сектор
   */
  public spawnBossSpawnEffect(x: number, y: number): void {
    const wave = this.scene.add.circle(x, y, 28, 0xef4444, 0.3);
    wave.setStrokeStyle(3.5, 0xfca5a5, 0.95);
    wave.setDepth(15);
    this.scene.tweens.add({
      targets: wave,
      scale: 5.0,
      alpha: 0,
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => wave.destroy(),
    });

    for (let i = 0; i < 22; i++) {
      const spark = this.scene.add.sprite(x, y, 'spark_particle');
      spark.setScale(Phaser.Math.FloatBetween(1.1, 2.2));
      spark.setTint(i % 2 === 0 ? 0xef4444 : 0xfef08a);
      spark.setBlendMode(Phaser.BlendModes.ADD);
      spark.setDepth(15);
      const a = (Math.PI * 2 * i) / 22 + Phaser.Math.FloatBetween(-0.15, 0.15);
      const spd = Phaser.Math.Between(120, 320);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        alpha: 1,
        decay: 2.0,
      });
    }
  }

  /**
   * Белая вспышка корпуса и разлёт обломков обшивки при уничтожении вражеского корабля
   */
  public spawnEnemyDebris(
    x: number,
    y: number,
    textureKey: string,
    rotation: number,
    scale: number,
    isLarge = false,
  ): void {
    if (this.scene.textures.exists(textureKey)) {
      const pop = this.acquirePooledSprite(textureKey, x, y);
      pop.setOrigin(0.5, 0.5);
      pop.setRotation(rotation);
      pop.setScale(scale);
      pop.setTint(0xffffff);
      pop.setBlendMode(Phaser.BlendModes.ADD);
      pop.setDepth(14.5);
      this.particles.push({
        sprite: pop,
        vx: 0,
        vy: 0,
        alpha: 0.95,
        decay: 8.6,
        scaleVel: scale * 3.4,
        pooledKey: textureKey,
      });
    }

    const shardCount = this.particles.length >= MAX_ACTIVE_PARTICLES
      ? 0
      : this.particles.length >= MAX_SOFT_PARTICLES
        ? 2
        : (isLarge ? 5 : 3);
    const shardColors = [0x94a3b8, 0xef4444, 0xf97316, 0xfbbf24];
    for (let i = 0; i < shardCount; i++) {
      const spark = this.acquirePooledSprite('spark_particle', x, y);
      spark.setScale(Phaser.Math.FloatBetween(0.65, isLarge ? 1.35 : 0.95));
      spark.setTint(shardColors[i % shardColors.length]);
      spark.setDepth(14);
      spark.setBlendMode(Phaser.BlendModes.ADD);
      const angle = Math.random() * Math.PI * 2;
      const spd = Phaser.Math.Between(80, isLarge ? 260 : 180);
      this.particles.push({
        sprite: spark,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        alpha: 1.0,
        decay: Phaser.Math.FloatBetween(1.6, 2.6),
        pooledKey: 'spark_particle',
      });
    }
  }

  public destroy(): void {
    this.reset();
    for (const pool of this.spritePools.values()) {
      for (const s of pool) {
        s.destroy();
      }
    }
    this.spritePools.clear();
  }
}
