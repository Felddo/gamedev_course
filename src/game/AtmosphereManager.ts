import Phaser from 'phaser';
import { CosmicDustParticle, CosmicStar } from './types';
import { MAP_WIDTH, MAP_HEIGHT } from './constants';
import { isMobileOrTabletDevice } from './deviceUtils';

const STAR_TEXTURE_KEY = 'cosmic_star_tiny';
const STAR_COUNT_DESKTOP = 85;
const STAR_COUNT_MOBILE = 55;
const STAR_SPAN_X = MAP_WIDTH;
const STAR_SPAN_Y = MAP_HEIGHT;
const STAR_DEPTH = -4;

interface ShootingComet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
  color: number;
}

/**
 * Менеджер процедурной космической среды:
 * - Глубокий звездный вакуум и процедурные туманности
 * - Многослойный параллакс звезд с мерцанием и оттенками
 * - Пролетающие кометы со светящимся хвостом
 * - Парящие светящиеся частицы звездной пыли
 */
export class AtmosphereManager {
  private scene: Phaser.Scene;
  private stardust: CosmicDustParticle[] = [];
  private stars: CosmicStar[] = [];
  private nebulas: Phaser.GameObjects.Image[] = [];
  private comets: ShootingComet[] = [];
  private cometGraphics: Phaser.GameObjects.Graphics | null = null;
  private hasCometsDrawn = false;
  private starAnimTimer = 0;
  private shootingStarTimer = 3.5;
  private lastCamX: number | null = null;
  private lastCamY: number | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public reset(): void {
    for (const dust of this.stardust) {
      dust.sprite.destroy();
    }
    this.stardust = [];

    for (const s of this.stars) {
      s.sprite.destroy();
    }
    this.stars = [];

    for (const n of this.nebulas) {
      n.destroy();
    }
    this.nebulas = [];

    this.comets = [];
    this.cometGraphics?.clear();
    this.cometGraphics?.destroy();
    this.cometGraphics = null;
    this.lastCamX = null;
    this.lastCamY = null;
  }

  /**
   * Построение процедурной космической карты
   */
  public createSpaceMap(): void {
    this.reset();
    this.ensureSpaceTextures();

    // 1. Космический фон глубокого вакуума
    this.scene.cameras.main.setBackgroundColor('#02040a');

    // 2. Процедурные космические туманности
    this.createProceduralNebulas();

    // 3. Процедурно генерируемые многослойные звезды с параллаксом
    this.cometGraphics = this.scene.add.graphics();
    this.cometGraphics.setDepth(-2);
    this.createProceduralMovingStars();
  }

  /**
   * Создание необходимых процедурных текстур для космоса, звезд и туманностей
   */
  private ensureSpaceTextures(): void {
    // 1. Текстура звезд (единый тип)
    if (!this.scene.textures.exists(STAR_TEXTURE_KEY)) {
      const g = this.scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffffff, 1);
      g.fillCircle(2, 2, 1.2);
      g.generateTexture(STAR_TEXTURE_KEY, 4, 4);
      g.destroy();
    }

    // 2. Процедурная частица звездной пыли
    if (!this.scene.textures.exists('cosmic_dust_particle')) {
      const g = this.scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(4, 4, 3);
      g.generateTexture('cosmic_dust_particle', 8, 8);
      g.destroy();
    }

    // 3. Процедурные текстуры туманностей (компактный 128px атлас для мягких светящихся облаков с низким fill-rate)
    if (!this.scene.textures.exists('nebula_cyan_cloud')) {
      const size = 128;
      const canvas = this.scene.textures.createCanvas('nebula_cyan_cloud', size, size);
      if (canvas) {
        const ctx = canvas.context;
        const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
        grad.addColorStop(0, 'rgba(34, 211, 238, 0.36)');
        grad.addColorStop(0.35, 'rgba(6, 182, 212, 0.24)');
        grad.addColorStop(0.7, 'rgba(14, 116, 144, 0.11)');
        grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        canvas.refresh();
      }
    }

    if (!this.scene.textures.exists('nebula_purple_cloud')) {
      const size = 128;
      const canvas = this.scene.textures.createCanvas('nebula_purple_cloud', size, size);
      if (canvas) {
        const ctx = canvas.context;
        const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
        grad.addColorStop(0, 'rgba(192, 132, 252, 0.34)');
        grad.addColorStop(0.35, 'rgba(126, 34, 206, 0.22)');
        grad.addColorStop(0.72, 'rgba(59, 7, 100, 0.1)');
        grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        canvas.refresh();
      }
    }

    if (!this.scene.textures.exists('nebula_rose_cloud')) {
      const size = 128;
      const canvas = this.scene.textures.createCanvas('nebula_rose_cloud', size, size);
      if (canvas) {
        const ctx = canvas.context;
        const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
        grad.addColorStop(0, 'rgba(251, 113, 133, 0.28)');
        grad.addColorStop(0.4, 'rgba(190, 18, 60, 0.17)');
        grad.addColorStop(0.75, 'rgba(80, 7, 36, 0.08)');
        grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        canvas.refresh();
      }
    }
  }

  /**
   * Размещение процедурных туманностей по секторам космической карты (высокая яркость при низком overdraw)
   */
  private createProceduralNebulas(): void {
    const nebulaSpots = [
      { x: 700, y: 550, texture: 'nebula_cyan_cloud', scale: 5.4, alpha: 0.42 },
      { x: 1600, y: 1900, texture: 'nebula_purple_cloud', scale: 6.0, alpha: 0.38 },
      { x: 3200, y: 800, texture: 'nebula_cyan_cloud', scale: 6.4, alpha: 0.36 },
      { x: 3800, y: 2200, texture: 'nebula_rose_cloud', scale: 5.8, alpha: 0.34 },
      { x: 2400, y: 1200, texture: 'nebula_purple_cloud', scale: 6.2, alpha: 0.32 },
      { x: 500, y: 2400, texture: 'nebula_rose_cloud', scale: 5.5, alpha: 0.32 },
      { x: 2800, y: 400, texture: 'nebula_purple_cloud', scale: 5.6, alpha: 0.3 },
      { x: 1200, y: 2700, texture: 'nebula_cyan_cloud', scale: 5.9, alpha: 0.34 },
      { x: 4100, y: 1200, texture: 'nebula_purple_cloud', scale: 5.8, alpha: 0.32 },
    ];

    for (const spot of nebulaSpots) {
      const cloud = this.scene.add.image(spot.x, spot.y, spot.texture);
      cloud.setScale(spot.scale);
      cloud.setAlpha(spot.alpha);
      cloud.setDepth(-8);
      cloud.setBlendMode(Phaser.BlendModes.ADD);
      this.nebulas.push(cloud);
    }
  }

  /**
   * Процедурно генерируемые двигающиеся звезды (3 слоя параллакса)
   */
  private createProceduralMovingStars(): void {
    this.stars = [];
    const cam = this.scene.cameras.main;
    const cx = cam.worldView ? cam.worldView.centerX : MAP_WIDTH / 2;
    const cy = cam.worldView ? cam.worldView.centerY : MAP_HEIGHT / 2;
    const starCount = isMobileOrTabletDevice() ? STAR_COUNT_MOBILE : STAR_COUNT_DESKTOP;

    const farTints = [0xcbd5e1, 0xbae6fd, 0xe0e7ff];
    const midTints = [0xffffff, 0x7dd3fc, 0xfde68a, 0xc4b5fd];
    const nearTints = [0xffffff, 0x67e8f9, 0xfef08a];

    for (let i = 0; i < starCount; i++) {
      const x = cx + Phaser.Math.Between(-STAR_SPAN_X / 2, STAR_SPAN_X / 2);
      const y = cy + Phaser.Math.Between(-STAR_SPAN_Y / 2, STAR_SPAN_Y / 2);
      const sprite = this.scene.add.sprite(x, y, STAR_TEXTURE_KEY);

      const roll = i / starCount;
      let layer = 1;
      let parallax = 0.55;
      let scale = 1.0;
      let baseAlpha = 0.6;
      let speedMult = 1.0;
      let tint = 0xffffff;

      if (roll < 0.45) {
        // Дальний слой: мелкие, тусклые, медленный параллакс
        layer = 0;
        parallax = 0.22;
        scale = Phaser.Math.FloatBetween(0.65, 0.95);
        baseAlpha = Phaser.Math.FloatBetween(0.22, 0.48);
        speedMult = 0.55;
        tint = farTints[i % farTints.length];
        sprite.setDepth(STAR_DEPTH - 2);
      } else if (roll < 0.82) {
        // Средний слой
        layer = 1;
        parallax = 0.55;
        scale = Phaser.Math.FloatBetween(1.0, 1.35);
        baseAlpha = Phaser.Math.FloatBetween(0.45, 0.78);
        speedMult = 1.0;
        tint = midTints[i % midTints.length];
        sprite.setDepth(STAR_DEPTH);
      } else {
        // Ближний слой: яркие крупные ориентиры скорости
        layer = 2;
        parallax = 0.85;
        scale = Phaser.Math.FloatBetween(1.35, 1.85);
        baseAlpha = Phaser.Math.FloatBetween(0.68, 0.95);
        speedMult = 1.45;
        tint = nearTints[i % nearTints.length];
        sprite.setDepth(STAR_DEPTH + 1);
      }

      sprite.setScale(scale);
      sprite.setTint(tint);
      sprite.setAlpha(baseAlpha);

      this.stars.push({
        sprite,
        x,
        y,
        vx: Phaser.Math.FloatBetween(-18, -10) * speedMult,
        vy: Phaser.Math.FloatBetween(3, 8) * speedMult,
        baseAlpha,
        twinkleSpeed: Phaser.Math.FloatBetween(1.2, 2.8),
        twinkleOffset: Math.random() * Math.PI * 2,
        layer,
        parallax,
      });
    }
  }

  private starTwinkleTimer = 0;

  /**
   * Непрерывное перемещение и мерцание звезд с параллаксом и тороидальным переносом вокруг камеры
   */
  public updateStars(seconds: number, cam?: Phaser.Cameras.Scene2D.Camera): void {
    this.starAnimTimer += seconds;
    this.starTwinkleTimer += seconds;
    const updateTwinkle = this.starTwinkleTimer >= 0.12;
    if (updateTwinkle) {
      this.starTwinkleTimer = 0;
    }

    const c = cam || this.scene.cameras.main;
    const pad = 120;
    const viewW = c.worldView && c.worldView.width > 0 ? c.worldView.width : 1600;
    const viewH = c.worldView && c.worldView.height > 0 ? c.worldView.height : 900;
    const left = (c.worldView ? c.worldView.x : 0) - pad;
    const right = left + viewW + pad * 2;
    const top = (c.worldView ? c.worldView.y : 0) - pad;
    const bottom = top + viewH + pad * 2;
    const totalW = right - left;
    const totalH = bottom - top;

    const curCamX = c.worldView ? c.worldView.centerX : 0;
    const curCamY = c.worldView ? c.worldView.centerY : 0;
    const camDx = this.lastCamX !== null ? curCamX - this.lastCamX : 0;
    const camDy = this.lastCamY !== null ? curCamY - this.lastCamY : 0;
    this.lastCamX = curCamX;
    this.lastCamY = curCamY;

    for (const star of this.stars) {
      const pFactor = 1 - (star.parallax ?? 0.6);
      star.x += star.vx * seconds + camDx * pFactor;
      star.y += star.vy * seconds + camDy * pFactor;

      while (star.x < left) {
        star.x += totalW;
      }
      while (star.x > right) {
        star.x -= totalW;
      }
      while (star.y < top) {
        star.y += totalH;
      }
      while (star.y > bottom) {
        star.y -= totalH;
      }

      star.sprite.setPosition(star.x, star.y);

      if (updateTwinkle) {
        const pulse = Math.sin(this.starAnimTimer * star.twinkleSpeed + star.twinkleOffset) * 0.22;
        star.sprite.setAlpha(Phaser.Math.Clamp(star.baseAlpha + pulse, 0.1, 1.0));
      }
    }

    // Периодический полет кометы
    this.shootingStarTimer -= seconds;
    if (this.shootingStarTimer <= 0) {
      this.shootingStarTimer = Phaser.Math.FloatBetween(5.0, 11.0);
      this.spawnShootingStar();
    }

    this.updateComets(seconds);
  }

  /**
   * Падающая звезда / комета, летящая сквозь поле обзора со светящейся головкой
   */
  private spawnShootingStar(): void {
    const cam = this.scene.cameras.main;
    const vx = cam.worldView ? cam.worldView.x : 0;
    const vy = cam.worldView ? cam.worldView.y : 0;
    const vw = cam.worldView ? cam.worldView.width : 1600;
    const vh = cam.worldView ? cam.worldView.height : 900;

    const startX = vx + Phaser.Math.Between(vw * 0.15, vw * 0.95);
    const startY = vy + Phaser.Math.Between(-20, vh * 0.45);
    const speed = Phaser.Math.Between(520, 820);
    const angle = Phaser.Math.FloatBetween(2.15, 2.75);
    const maxLife = Phaser.Math.FloatBetween(0.55, 0.95);
    const colors = [0x67e8f9, 0xa5f3fc, 0xfde68a, 0xc4b5fd];

    this.comets.push({
      x: startX,
      y: startY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      length: Phaser.Math.Between(95, 165),
      life: maxLife,
      maxLife,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }

  private updateComets(seconds: number): void {
    if (!this.cometGraphics) return;
    if (this.comets.length === 0) {
      if (this.hasCometsDrawn) {
        this.cometGraphics.clear();
        this.hasCometsDrawn = false;
      }
      return;
    }
    this.cometGraphics.clear();
    this.hasCometsDrawn = true;

    for (let i = this.comets.length - 1; i >= 0; i--) {
      const c = this.comets[i];
      c.x += c.vx * seconds;
      c.y += c.vy * seconds;
      c.life -= seconds;
      if (c.life <= 0) {
        this.comets.splice(i, 1);
        continue;
      }

      const progress = 1 - c.life / c.maxLife;
      const alpha = Math.sin(progress * Math.PI);
      const speed = Math.hypot(c.vx, c.vy) || 1;
      const dx = c.vx / speed;
      const dy = c.vy / speed;
      const tailLen = c.length * (0.45 + 0.55 * alpha);
      const tx = c.x - dx * tailLen;
      const ty = c.y - dy * tailLen;

      this.cometGraphics.lineStyle(3.0, c.color, alpha * 0.25);
      this.cometGraphics.lineBetween(tx, ty, c.x, c.y);
      this.cometGraphics.lineStyle(1.5, c.color, alpha * 0.78);
      this.cometGraphics.lineBetween(c.x - dx * tailLen * 0.6, c.y - dy * tailLen * 0.6, c.x, c.y);
      this.cometGraphics.fillStyle(0xffffff, alpha);
      this.cometGraphics.fillCircle(c.x, c.y, 2.2);
    }
  }

  /**
   * Атмосфера космоса: парящие светящиеся частицы звездной пыли
   */
  public createCosmicAtmosphere(): void {
    for (const dust of this.stardust) {
      dust.sprite.destroy();
    }
    this.stardust = [];

    const stardustCount = isMobileOrTabletDevice() ? 12 : 18;
    const cam = this.scene.cameras.main;
    const cx = cam.worldView ? cam.worldView.centerX : MAP_WIDTH / 2;
    const cy = cam.worldView ? cam.worldView.centerY : MAP_HEIGHT / 2;

    for (let i = 0; i < stardustCount; i++) {
      const x = cx + Phaser.Math.Between(-1400, 1400);
      const y = cy + Phaser.Math.Between(-900, 900);

      const sprite = this.scene.add.sprite(x, y, 'cosmic_dust_particle');
      sprite.setScale(Phaser.Math.FloatBetween(0.7, 1.5));
      sprite.setDepth(7);
      sprite.setTint(Math.random() < 0.6 ? 0x38bdf8 : 0xa78bfa);

      const baseAlpha = Phaser.Math.FloatBetween(0.25, 0.65);
      sprite.setAlpha(baseAlpha);

      this.stardust.push({
        sprite,
        vx: Phaser.Math.Between(-35, -15),
        vy: Phaser.Math.Between(5, 18),
        baseAlpha,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private wrapAroundCameraCenter(
    obj: { x: number; y: number },
    camCenterX: number,
    camCenterY: number,
    wrapX: number,
    wrapY: number,
  ): void {
    if (obj.x < camCenterX - wrapX) {
      obj.x += wrapX * 2;
    } else if (obj.x > camCenterX + wrapX) {
      obj.x -= wrapX * 2;
    }
    if (obj.y < camCenterY - wrapY) {
      obj.y += wrapY * 2;
    } else if (obj.y > camCenterY + wrapY) {
      obj.y -= wrapY * 2;
    }
  }

  private updateVisibilityCulledList(
    items: Phaser.GameObjects.Image[],
    viewLeft: number,
    viewTop: number,
    viewRight: number,
    viewBottom: number,
    margin: number,
  ): void {
    for (const item of items) {
      const isVisible =
        item.x >= viewLeft - margin &&
        item.x <= viewRight + margin &&
        item.y >= viewTop - margin &&
        item.y <= viewBottom + margin;
      if (item.visible !== isVisible) {
        item.setVisible(isVisible);
      }
    }
  }

  public updateCosmicAtmosphere(seconds: number, cam: Phaser.Cameras.Scene2D.Camera): void {
    this.updateStars(seconds, cam);

    // Бесшовный перенос туманностей вокруг камеры
    const camCenterX = cam.worldView ? cam.worldView.centerX : 0;
    const camCenterY = cam.worldView ? cam.worldView.centerY : 0;
    const wrapX = 3200;
    const wrapY = 2400;

    for (const cloud of this.nebulas) {
      this.wrapAroundCameraCenter(cloud, camCenterX, camCenterY, wrapX, wrapY);
    }

    const viewLeft = cam.worldView.x - 40;
    const viewTop = cam.worldView.y - 40;
    const viewRight = cam.worldView.right + 40;
    const viewBottom = cam.worldView.bottom + 40;

    this.updateVisibilityCulledList(this.nebulas, viewLeft, viewTop, viewRight, viewBottom, 520);

    for (const dust of this.stardust) {
      dust.sprite.x += dust.vx * seconds;
      dust.sprite.y += dust.vy * seconds;

      if (dust.sprite.x < viewLeft) {
        dust.sprite.x = viewRight;
        dust.sprite.y = Phaser.Math.Between(viewTop, viewBottom);
      } else if (dust.sprite.x > viewRight) {
        dust.sprite.x = viewLeft;
      }
      if (dust.sprite.y > viewBottom) {
        dust.sprite.y = viewTop;
        dust.sprite.x = Phaser.Math.Between(viewLeft, viewRight);
      } else if (dust.sprite.y < viewTop) {
        dust.sprite.y = viewBottom;
      }

      if (this.starTwinkleTimer === 0) {
        dust.pulsePhase += 0.26;
        const alphaPulse = dust.baseAlpha + Math.sin(dust.pulsePhase) * 0.18;
        dust.sprite.setAlpha(Phaser.Math.Clamp(alphaPulse, 0.12, 0.8));
      }
    }
  }

  public updateCosmicDust(seconds: number): void {
    this.updateStars(seconds);
    for (const dust of this.stardust) {
      dust.sprite.x += dust.vx * seconds;
      dust.sprite.y += dust.vy * seconds;
    }
  }

  public destroy(): void {
    this.reset();
  }
}
