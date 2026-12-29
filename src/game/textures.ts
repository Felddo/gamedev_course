import Phaser from 'phaser';

/**
 * Процедурная генерация эффектов и снарядов для космического боя.
 * Создает текстуры искр, плазмы, щита и выстрелов.
 */
export function ensureGameTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('spark_particle')) {
    return;
  }

  createSparkParticleTexture(scene);
  createExplosionFlashTextures(scene);
  createRockChipParticleTexture(scene);
  createFireTrailPatchTexture(scene);
  createShieldAuraTexture(scene);
  createEnemyBulletTexture(scene);
  createEnemyThrusterTexture(scene);
  createScrapMetalTexture(scene);
}

/**
 * Частица звездной пыли, искр попаданий и взрывов (с отступом 1px от краёв для ровного круга).
 */
function createSparkParticleTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 });
  g.fillStyle(0xffffff, 1);
  g.fillCircle(5, 5, 4);
  g.generateTexture('spark_particle', 10, 10);
  g.destroy();
}

/**
 * Круглые текстуры вспышки и ударного кольца для оптимизированного пула взрывов.
 */
function createExplosionFlashTextures(scene: Phaser.Scene): void {
  const size = 64;
  const half = size / 2;

  const flashCanvas = scene.textures.createCanvas('explosion_flash_circle', size, size);
  if (flashCanvas) {
    const ctx = flashCanvas.context;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half - 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.88)');
    grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.32)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    flashCanvas.refresh();
  }

  const ringCanvas = scene.textures.createCanvas('explosion_ring_circle', size, size);
  if (ringCanvas) {
    const ctx = ringCanvas.context;
    const grad = ctx.createRadialGradient(half, half, half * 0.35, half, half, half - 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.35)');
    grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ringCanvas.refresh();
  }
}

/**
 * Осколок породы / обшивки для пула частиц без аллокации Rectangle-объектов.
 */
function createRockChipParticleTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 });
  g.fillStyle(0xffffff, 1);
  g.fillRect(0, 0, 6, 6);
  g.generateTexture('rock_chip_particle', 6, 6);
  g.destroy();
}

/**
 * Плазменный след на траектории движения корабля (размер 26x14).
 */
function createFireTrailPatchTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 });

  // 1. Внешний ореол плазмы
  g.fillStyle(0xef4444, 0.45);
  g.fillEllipse(13, 7, 26, 14);

  // 2. Средний слой энергии
  g.fillStyle(0xf97316, 0.85);
  g.fillEllipse(13, 7, 18, 9);

  // 3. Высокотемпературное ядро
  g.fillStyle(0xfef08a, 0.98);
  g.fillEllipse(13, 7, 9, 4);

  g.generateTexture('fire_trail_patch', 26, 14);
  g.destroy();
}

/**
 * Голографический силовой щит форсажа и неуязвимости корабля (размер 72x72).
 */
function createShieldAuraTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 });

  // Внешний светящийся купол
  g.lineStyle(2.5, 0x38bdf8, 0.95);
  g.strokeCircle(36, 36, 32);

  // Внутреннее свечение поля
  g.fillStyle(0x06b6d4, 0.22);
  g.fillCircle(36, 36, 30);

  // Тактические маркеры силового щита
  g.lineStyle(2, 0x67e8f9, 0.9);
  g.strokeCircle(36, 36, 22);

  g.fillStyle(0xffffff, 0.85);
  g.fillRect(35, 2, 2, 6);
  g.fillRect(35, 64, 2, 6);
  g.fillRect(2, 35, 6, 2);
  g.fillRect(64, 35, 6, 2);

  g.generateTexture('shield_aura', 72, 72);
  g.destroy();
}

/**
 * Красный плазменный выстрел вражеских крейсеров (размер 22x22).
 */
function createEnemyBulletTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 });

  // 1. Внешний ореол плазмы
  g.fillStyle(0xef4444, 0.35);
  g.fillCircle(11, 11, 10);

  // 2. Раскаленное тело снаряда
  g.fillStyle(0xf43f5e, 0.85);
  g.fillCircle(11, 11, 6.5);

  // 3. Белое термоядерное ядро
  g.fillStyle(0xffffff, 1.0);
  g.fillCircle(11, 11, 3.2);

  g.generateTexture('enemy_bullet_red', 22, 22);
  g.destroy();
}

/**
 * Металлический осколок / слиток металлолома (валюта Scrap, размер 28x28).
 * Оформлен в янтарно-золотых металлических оттенках с технологическими насечками.
 */
function createScrapMetalTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 });

  // 1. Внешний теплый янтарный ореол металлического свечения
  g.fillStyle(0xd97706, 0.28);
  g.fillCircle(14, 14, 13);

  // 2. Вторичное свечение
  g.fillStyle(0xf59e0b, 0.45);
  g.fillCircle(14, 14, 9.5);

  // 3. Металлическая граненая пластина (шестиугольник)
  g.fillStyle(0xb45309, 0.95);
  g.beginPath();
  const radius = 7.5;
  for (let i = 0; i < 6; i++) {
    const angle = (i * 60 * Math.PI) / 180;
    const px = 14 + radius * Math.cos(angle);
    const py = 14 + radius * Math.sin(angle);
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fillPath();

  // 4. Внутренняя золотистая пластина со срезом
  g.fillStyle(0xfbbf24, 1.0);
  g.beginPath();
  const innerRadius = 5.2;
  for (let i = 0; i < 6; i++) {
    const angle = (i * 60 * Math.PI) / 180;
    const px = 14 + innerRadius * Math.cos(angle);
    const py = 14 + innerRadius * Math.sin(angle);
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fillPath();

  // 5. Ослепительно яркий металлический блик
  g.fillStyle(0xfef08a, 1.0);
  g.fillCircle(13, 12, 2.2);

  // 6. Золотая окантовка и технологические заклепки
  g.lineStyle(1.2, 0xfde68a, 0.95);
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * 60 * Math.PI) / 180;
    const px = 14 + radius * Math.cos(angle);
    const py = 14 + radius * Math.sin(angle);
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.strokePath();

  g.generateTexture('scrap_metal_icon', 28, 28);
  g.destroy();

  // Иконка голубого треугольного кристалла опыта (XP)
  const xpG = scene.add.graphics();
  // Мягкое внешнее голубое свечение
  xpG.fillStyle(0x0284c7, 0.28);
  xpG.fillTriangle(14, 1, 26, 23, 2, 23);
  // Основной ярко-голубой треугольник
  xpG.fillStyle(0x38bdf8, 0.96);
  xpG.fillTriangle(14, 3, 24, 21, 4, 21);
  // Внутренний светлый кристальный блик
  xpG.fillStyle(0xbae6fd, 0.9);
  xpG.fillTriangle(14, 7, 19, 18, 9, 18);
  // Ослепительное ядро
  xpG.fillStyle(0xffffff, 1.0);
  xpG.fillCircle(14, 15, 2.0);
  // Четкая неоновая окантовка
  xpG.lineStyle(1.4, 0x7dd3fc, 0.98);
  xpG.strokeTriangle(14, 3, 24, 21, 4, 21);
  xpG.generateTexture('xp_triangle_icon', 28, 26);
  xpG.destroy();
}

/**
 * Процедурная текстура реактивной струи дюз вражеских кораблей для пула спрайтов.
 */
function createEnemyThrusterTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists('enemy_thruster_flame')) return;

  const w = 32;
  const h = 14;
  const canvasTex = scene.textures.createCanvas('enemy_thruster_flame', w, h);
  if (!canvasTex) return;

  const ctx = canvasTex.context;
  const cy = h / 2;

  // Внешнее оранжевое пламя (тянущийся шлейф вдоль +X)
  const outerGrad = ctx.createLinearGradient(2, cy, w - 1, cy);
  outerGrad.addColorStop(0, 'rgba(251, 146, 60, 0.92)');
  outerGrad.addColorStop(0.45, 'rgba(249, 115, 22, 0.72)');
  outerGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.moveTo(3, cy - 4.5);
  ctx.quadraticCurveTo(w * 0.55, cy - 3.6, w - 1, cy);
  ctx.quadraticCurveTo(w * 0.55, cy + 3.6, 3, cy + 4.5);
  ctx.closePath();
  ctx.fill();

  // Яркое бело-жёлтое ядро у сопла
  const coreGrad = ctx.createRadialGradient(4.5, cy, 0.5, 4.5, cy, 5);
  coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  coreGrad.addColorStop(0.55, 'rgba(254, 240, 138, 0.88)');
  coreGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(4.5, cy, 5, 0, Math.PI * 2);
  ctx.fill();

  canvasTex.refresh();
}
