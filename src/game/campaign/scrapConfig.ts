/**
 * Конфигурация единственной игровой валюты — «Металлолом» (Scrap Metal).
 * Все параметры наград и выпадения валюты централизованы здесь.
 */

export interface ScrapDropRange {
  min: number;
  max: number;
}

export interface ScrapRewardConfig {
  /**
   * Выпадение металлолома на поле боя при уничтожении кораблей противника
   */
  enemyDrops: {
    scout: ScrapDropRange;         // Обычный легкий противник (2–4)
    interceptor: ScrapDropRange;   // Обычный скоростной противник (3–5)
    assault: ScrapDropRange;       // Тяжёлый штурмовик (4–7)
    frigate: ScrapDropRange;       // Ракетный фрегат (6–10)
    destroyer: ScrapDropRange;     // Тяжёлый эсминец (повышенная награда 12–18)
    boss: ScrapDropRange;          // Босс миссии (отдельная повышенная награда при взрыве, 30–50)
    defaultRegular: ScrapDropRange;// Значение по умолчанию для обычных противников (2–4)
  };

  /**
   * Награды металлолома, начисляемые при успешном завершении миссии
   */
  missionRewards: {
    regular: ScrapDropRange;       // Обычная миссия (15–25)
    bossMission: ScrapDropRange;   // Боссовая миссия (40–60)
    bossKillBonus: number;         // Дополнительный фиксированный бонус за ликвидацию босса (~50)
  };
}

/**
 * Единая глобальная конфигурация наград валюты «Металлолом»
 */
export const SCRAP_CONFIG: ScrapRewardConfig = {
  enemyDrops: {
    scout: { min: 2, max: 3 },
    interceptor: { min: 2, max: 4 },
    assault: { min: 3, max: 6 },
    frigate: { min: 5, max: 8 },
    destroyer: { min: 9, max: 15 },
    boss: { min: 24, max: 40 },
    defaultRegular: { min: 2, max: 3 },
  },
  missionRewards: {
    regular: { min: 12, max: 20 },
    bossMission: { min: 32, max: 48 },
    bossKillBonus: 40,
  },
};

/**
 * Генерация случайного количества металлолома в заданном диапазоне [min, max] включительно.
 */
export function rollScrap(range: ScrapDropRange): number {
  const min = Math.min(range.min, range.max);
  const max = Math.max(range.min, range.max);
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Определение количества металлолома при уничтожении конкретного врага.
 * @param enemyType Тип уничтоженного корабля противника
 * @param isBoss Является ли корабль боссом миссии
 */
export function getEnemyScrapDrop(enemyType?: string, isBoss?: boolean): number {
  if (isBoss) {
    return rollScrap(SCRAP_CONFIG.enemyDrops.boss);
  }

  switch (enemyType) {
    case 'destroyer':
      return rollScrap(SCRAP_CONFIG.enemyDrops.destroyer);
    case 'frigate':
      return rollScrap(SCRAP_CONFIG.enemyDrops.frigate);
    case 'assault':
      return rollScrap(SCRAP_CONFIG.enemyDrops.assault);
    case 'interceptor':
      return rollScrap(SCRAP_CONFIG.enemyDrops.interceptor);
    case 'scout':
      return rollScrap(SCRAP_CONFIG.enemyDrops.scout);
    default:
      return rollScrap(SCRAP_CONFIG.enemyDrops.defaultRegular);
  }
}
