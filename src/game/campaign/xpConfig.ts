/**
 * Конфигурация системы опыта (XP) и уровней игрока.
 * Баланс рассчитан на 15 миссий кампании (~17,260 XP),
 * чтобы к концу игры игрок достиг 18 уровня:
 * 3 активные способности (по 1 в каждой фазе/секторе) + 3 модификации,
 * прокачанные до максимума (5 уровень).
 */

export const MAX_MODIFICATION_LEVEL = 5;
export const MAX_PLAYER_MODIFICATIONS = 3;
export const MAX_PLAYER_ABILITIES = 3;

/**
 * Количество опыта, необходимое для перехода с уровня L на уровень L + 1.
 * Индекс массива соответствует текущему уровню игрока (0 -> 1, 1 -> 2, ...).
 * 6 уровней в 1-м секторе (1,600 XP), 6 во 2-м (5,250 XP), 6 в 3-м (9,700 XP).
 */
export const XP_PER_LEVEL_REQUIRED: number[] = [
  50,    // 0 -> 1 (1-1: выбор 1-й способности [SHIFT])
  115,   // 1 -> 2 (1-1 / 1-2: выбор 1-й модификации)
  205,   // 2 -> 3 (1-2 / 1-3)
  285,   // 3 -> 4 (1-3 / 1-4)
  325,   // 4 -> 5 (1-4 / 1-5)
  330,   // 5 -> 6 (1-5, суммарно 1,310 XP)
  530,   // 6 -> 7 (2-1: выбор 2-й способности [Q])
  615,   // 7 -> 8 (2-2: выбор 2-й модификации)
  700,   // 8 -> 9 (2-3)
  780,   // 9 -> 10 (2-4)
  820,   // 10 -> 11 (2-4 / 2-5)
  860,   // 11 -> 12 (2-5, суммарно 5,610 XP)
  980,   // 12 -> 13 (3-1: выбор 3-й способности [E])
  1150,  // 13 -> 14 (3-1 / 3-2: выбор 3-й модификации)
  1310,  // 14 -> 15 (3-2 / 3-3)
  1480,  // 15 -> 16 (3-3 / 3-4)
  1560,  // 16 -> 17 (3-4 / 3-5)
  1460,  // 17 -> 18 (3-5, суммарно 13,550 XP — макс. прокачка 3 модификаций)
  3000,  // 18 -> 19 (запас сверх максимума)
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
