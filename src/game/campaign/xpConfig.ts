/**
 * Конфигурация системы опыта (XP) и уровней игрока.
 * Баланс рассчитан на 15 миссий кампании (~9,000+ XP),
 * чтобы к концу 1-й фазы игрок получил все 3 модификатора,
 * а к концу кампании достиг 21+ уровня и прокачал все 3 модификации до максимума (6 уровень).
 */

export const MAX_MODIFICATION_LEVEL = 6;
export const MAX_PLAYER_MODIFICATIONS = 3;
export const MAX_PLAYER_ABILITIES = 3;

/**
 * Количество опыта, необходимое для перехода с уровня L на уровень L + 1.
 * Индекс массива соответствует текущему уровню игрока (0 -> 1, 1 -> 2, ...).
 * Уровни 1..6 (750 XP) набираются в 1-м секторе (все 3 модификатора + 1-я способность).
 * Уровни 7..21 (6,560 XP) набираются во 2-м и 3-м секторах (полная прокачка всех 3 модификаций до 6 ур.).
 */
export const XP_PER_LEVEL_REQUIRED: number[] = [
  30,   // 0 -> 1 (1-1: выбор 1-й способности [SHIFT])
  60,   // 1 -> 2 (1-1 / 1-2: выбор 1-й модификации)
  110,  // 2 -> 3 (1-2 / 1-3: выбор 2-й модификации)
  150,  // 3 -> 4 (1-3 / 1-4: выбор 3-й модификации)
  190,  // 4 -> 5 (1-4: улучшение модификаций)
  210,  // 5 -> 6 (1-5: улучшение модификаций, суммарно 750 XP)
  250,  // 6 -> 7 (2-1: выбор 2-й способности [Q])
  280,  // 7 -> 8
  310,  // 8 -> 9
  340,  // 9 -> 10
  370,  // 10 -> 11
  400,  // 11 -> 12
  430,  // 12 -> 13
  460,  // 13 -> 14 (3-1: выбор 3-й способности [E])
  490,  // 14 -> 15
  520,  // 15 -> 16
  550,  // 16 -> 17
  580,  // 17 -> 18
  620,  // 18 -> 19
  660,  // 19 -> 20
  700,  // 20 -> 21 (суммарно 7,310 XP — макс. прокачка 3 модификаций до 6 ур.)
  1200, // 21 -> 22 (запас сверх максимума)
];

export function getXpRequiredForLevel(level: number): number {
  if (level < 0) return XP_PER_LEVEL_REQUIRED[0];
  if (level < XP_PER_LEVEL_REQUIRED.length) {
    return XP_PER_LEVEL_REQUIRED[level];
  }
  const extra = level - XP_PER_LEVEL_REQUIRED.length + 1;
  return 3250 + extra * 1000;
}

/**
 * Опыт, выпадающий из уничтоженного врага в зависимости от его типа.
 */
export function getEnemyXpDrop(enemyType?: string, isBoss?: boolean): number {
  if (isBoss) return 50;

  switch (enemyType) {
    case 'destroyer':
      return 10;
    case 'frigate':
      return 6;
    case 'assault':
      return 4;
    case 'interceptor':
      return 3;
    case 'scout':
    default:
      return 2;
  }
}
