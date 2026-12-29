import { PLAYER_INVULN_TIME, PLAYER_MAX_HP } from '../constants';

export type ModuleCategory = 'pilot' | 'body' | 'wings' | 'engines' | 'guns';
export type ModuleRarityType = 'common' | 'rare' | 'legendary';

export interface ModuleStats {
  maxHpBonus?: number;
  invulnDuration?: number; // длительность неуязвимости после получения урона (в секундах)
  bulletDamageBonus?: number;
  fireRateMultiplier?: number;
  bulletSpeedBonus?: number;
  extraProjectiles?: number;
  speedMultiplier?: number;
  dashCooldownMultiplier?: number;
  turnSpeedMultiplier?: number;
  abilityOverdriveBonus?: number; // ускорение перезарядки способностей (0.15 = +15%)
  abilityDamageBonus?: number; // бонус к урону способностей (0.10 = +10%)
}

export interface ModuleRarityConfig {
  type: ModuleRarityType;
  title: string;
  color: string;
  borderColor: string;
  glowColor: string;
  bgLight: string;
}

export const MODULE_RARITIES: Record<ModuleRarityType, ModuleRarityConfig> = {
  common: {
    type: 'common',
    title: 'ОБЫЧНЫЙ',
    color: '#94a3b8',
    borderColor: 'rgba(148, 163, 184, 0.75)',
    glowColor: 'rgba(148, 163, 184, 0.3)',
    bgLight: 'rgba(148, 163, 184, 0.12)',
  },
  rare: {
    type: 'rare',
    title: 'РЕДКИЙ',
    color: '#facc15',
    borderColor: '#eab308',
    glowColor: 'rgba(234, 179, 8, 0.4)',
    bgLight: 'rgba(234, 179, 8, 0.14)',
  },
  legendary: {
    type: 'legendary',
    title: 'ЛЕГЕНДАРНЫЙ',
    color: '#ef4444',
    borderColor: '#ef4444',
    glowColor: 'rgba(239, 68, 68, 0.5)',
    bgLight: 'rgba(239, 68, 68, 0.16)',
  },
};

export interface ShipModule {
  id: string;
  name: string;
  category: ModuleCategory;
  partId: string; // ID в каталоге деталей
  rarity: ModuleRarityType;
  statsLines: string[]; // Характеристики в процентном соотношении (каждая с новой строки)
  tier: number; // 0 = Базовые, 1 = Сектор 1, 2 = Сектор 2 (Редкие), 3 = Сектор 3 (Легендарные)
  price: number; // Стоимость покупки за валюту «Металлолом»
  stats: ModuleStats;
  url?: string;
}

export interface CalculatedShipStats {
  maxHp: number;
  invulnDuration: number;
  damageReduction: number;
  speedMultiplier: number;
  dashCooldownMultiplier: number;
  turnSpeedMultiplier: number;
  turnSpeedBonus: number;
  superDurationBonus: number;
  superCooldownMultiplier: number;
  abilityOverdriveBonus: number;
  abilityDamageBonus: number;
  bulletDamageBonus: number;
  fireRateMultiplier: number;
  bulletSpeedBonus: number;
  extraProjectiles: number;
  gunCount: number;
  moduleNames: string[];
}

export const MODULE_REWARD_MISSIONS = ['1-1', '1-3', '2-1', '2-3', '3-1', '3-3'];

export const SHIP_MODULES_CATALOG: ShipModule[] = [
  // =========================================================================
  // 1. КАБИНА // PILOT (9 деталей: 4 обычные, 3 редкие, 2 легендарные)
  // =========================================================================
  // --- ОБЫЧНЫЕ (4 детали) ---
  {
    id: 'mod_pilot_orion',
    name: '«Орион»',
    category: 'pilot',
    partId: 'pilot_black_spaceParts_054',
    rarity: 'common',
    tier: 0,
    price: 100,
    statsLines: ['+15% овердрайв', '+10% урон ум.'],
    stats: {
      abilityOverdriveBonus: 0.15,
      abilityDamageBonus: 0.1,
    },
  },
  {
    id: 'mod_pilot_centurion',
    name: '«Центурион»',
    category: 'pilot',
    partId: 'pilot_white_spaceParts_058',
    rarity: 'common',
    tier: 0,
    price: 100,
    statsLines: ['+20% овердрайв', '+5% урон ум.'],
    stats: {
      abilityOverdriveBonus: 0.2,
      abilityDamageBonus: 0.05,
    },
  },
  {
    id: 'mod_pilot_apex',
    name: '«Апекс»',
    category: 'pilot',
    partId: 'pilot_black_spaceParts_059',
    rarity: 'common',
    tier: 0,
    price: 120,
    statsLines: ['+10% овердрайв', '+15% урон ум.'],
    stats: {
      abilityOverdriveBonus: 0.1,
      abilityDamageBonus: 0.15,
    },
  },
  {
    id: 'mod_pilot_guardian',
    name: '«Страж»',
    category: 'pilot',
    partId: 'pilot_white_spaceParts_060',
    rarity: 'common',
    tier: 0,
    price: 120,
    statsLines: ['+25% овердрайв', '+10% урон ум.'],
    stats: {
      abilityOverdriveBonus: 0.25,
      abilityDamageBonus: 0.1,
    },
  },
  // --- РЕДКИЕ (3 детали) ---
  {
    id: 'mod_pilot_overlord',
    name: '«Оверлорд»',
    category: 'pilot',
    partId: 'pilot_black_spaceParts_057',
    rarity: 'rare',
    tier: 2,
    price: 280,
    statsLines: ['+35% овердрайв', '+25% урон ум.'],
    stats: {
      abilityOverdriveBonus: 0.35,
      abilityDamageBonus: 0.25,
    },
  },
  {
    id: 'mod_pilot_phantom',
    name: '«Фантом»',
    category: 'pilot',
    partId: 'pilot_white_spaceParts_064',
    rarity: 'rare',
    tier: 2,
    price: 300,
    statsLines: ['+30% овердрайв', '+35% урон ум.'],
    stats: {
      abilityOverdriveBonus: 0.3,
      abilityDamageBonus: 0.35,
    },
  },
  {
    id: 'mod_pilot_spectre',
    name: '«Спектр»',
    category: 'pilot',
    partId: 'pilot_black_spaceParts_065',
    rarity: 'rare',
    tier: 2,
    price: 300,
    statsLines: ['+45% овердрайв', '+20% урон ум.'],
    stats: {
      abilityOverdriveBonus: 0.45,
      abilityDamageBonus: 0.2,
    },
  },
  // --- ЛЕГЕНДАРНЫЕ (2 детали) ---
  {
    id: 'mod_pilot_nemesis',
    name: '«Немезида»',
    category: 'pilot',
    partId: 'pilot_white_spaceParts_062',
    rarity: 'legendary',
    tier: 3,
    price: 720,
    statsLines: ['+60% овердрайв', '+50% урон ум.'],
    stats: {
      abilityOverdriveBonus: 0.6,
      abilityDamageBonus: 0.5,
    },
  },
  {
    id: 'mod_pilot_archon',
    name: '«Архонт»',
    category: 'pilot',
    partId: 'pilot_black_spaceParts_069',
    rarity: 'legendary',
    tier: 3,
    price: 760,
    statsLines: ['+50% овердрайв', '+65% урон ум.'],
    stats: {
      abilityOverdriveBonus: 0.5,
      abilityDamageBonus: 0.65,
    },
  },

  // =========================================================================
  // 2. ТЕЛО // BODY (9 деталей: 4 обычные, 3 редкие, 2 легендарные)
  // =========================================================================
  // --- ОБЫЧНЫЕ (4 детали) ---
  {
    id: 'mod_body_standard',
    name: '«Вектор»',
    category: 'body',
    partId: 'body_black_spaceParts_047',
    rarity: 'common',
    tier: 0,
    price: 100,
    statsLines: ['+15% HP', 'Неуязв. 0.2с'],
    stats: {
      maxHpBonus: 15,
      invulnDuration: 0.2,
    },
  },
  {
    id: 'mod_body_reinforced',
    name: '«Кевлар»',
    category: 'body',
    partId: 'body_white_spaceParts_034',
    rarity: 'common',
    tier: 0,
    price: 120,
    statsLines: ['+20% HP', 'Неуязв. 0.4с'],
    stats: {
      maxHpBonus: 20,
      invulnDuration: 0.4,
    },
  },
  {
    id: 'mod_body_skat',
    name: '«Скат»',
    category: 'body',
    partId: 'body_black_spaceParts_049',
    rarity: 'common',
    tier: 0,
    price: 120,
    statsLines: ['+25% HP', 'Неуязв. 0.3с'],
    stats: {
      maxHpBonus: 25,
      invulnDuration: 0.3,
    },
  },
  {
    id: 'mod_body_bastida',
    name: '«Бастида»',
    category: 'body',
    partId: 'body_white_spaceParts_035',
    rarity: 'common',
    tier: 0,
    price: 130,
    statsLines: ['+15% HP', 'Неуязв. 0.6с'],
    stats: {
      maxHpBonus: 15,
      invulnDuration: 0.6,
    },
  },
  // --- РЕДКИЕ (3 детали) ---
  {
    id: 'mod_body_bastion',
    name: '«Бастион»',
    category: 'body',
    partId: 'body_black_spaceParts_048',
    rarity: 'rare',
    tier: 2,
    price: 300,
    statsLines: ['+45% HP', 'Неуязв. 0.9с'],
    stats: {
      maxHpBonus: 45,
      invulnDuration: 0.9,
    },
  },
  {
    id: 'mod_body_titan',
    name: '«Титан»',
    category: 'body',
    partId: 'body_white_spaceParts_036',
    rarity: 'rare',
    tier: 2,
    price: 320,
    statsLines: ['+55% HP', 'Неуязв. 0.8с'],
    stats: {
      maxHpBonus: 55,
      invulnDuration: 0.8,
    },
  },
  {
    id: 'mod_body_citadel',
    name: '«Цитадель»',
    category: 'body',
    partId: 'body_black_spaceParts_050',
    rarity: 'rare',
    tier: 2,
    price: 340,
    statsLines: ['+40% HP', 'Неуязв. 1.2с'],
    stats: {
      maxHpBonus: 40,
      invulnDuration: 1.2,
    },
  },
  // --- ЛЕГЕНДАРНЫЕ (2 детали) ---
  {
    id: 'mod_body_dreadnought',
    name: '«Дредноут»',
    category: 'body',
    partId: 'body_black_spaceParts_055',
    rarity: 'legendary',
    tier: 3,
    price: 760,
    statsLines: ['+80% HP', 'Неуязв. 1.6с'],
    stats: {
      maxHpBonus: 80,
      invulnDuration: 1.6,
    },
  },
  {
    id: 'mod_body_leviathan',
    name: '«Левиафан»',
    category: 'body',
    partId: 'body_white_spaceParts_042',
    rarity: 'legendary',
    tier: 3,
    price: 800,
    statsLines: ['+100% HP', 'Неуязв. 2.0с'],
    stats: {
      maxHpBonus: 100,
      invulnDuration: 2.0,
    },
  },

  // =========================================================================
  // 3. КРЫЛЬЯ // WINGS (18 деталей: 8 обычные синие, 6 редкие зеленые, 4 легендарные красные)
  // =========================================================================
  // --- ОБЫЧНЫЕ (8 синих деталей) ---
  {
    id: 'mod_wings_standard',
    name: '«Дельта»',
    category: 'wings',
    partId: 'wings_blue_spaceParts_010',
    rarity: 'common',
    tier: 0,
    price: 70,
    statsLines: ['+15% поворот', '+5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.15,
      speedMultiplier: 1.05,
    },
  },
  {
    id: 'mod_wings_interceptor',
    name: '«Сокол»',
    category: 'wings',
    partId: 'wings_blue_spaceParts_012',
    rarity: 'common',
    tier: 0,
    price: 70,
    statsLines: ['+20% поворот', '+7.5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.2,
      speedMultiplier: 1.075,
    },
  },
  {
    id: 'mod_wings_swift',
    name: '«Стриж»',
    category: 'wings',
    partId: 'wings_blue_spaceParts_014',
    rarity: 'common',
    tier: 0,
    price: 80,
    statsLines: ['+25% поворот', '+2.5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.25,
      speedMultiplier: 1.025,
    },
  },
  {
    id: 'mod_wings_arrow',
    name: '«Стрела»',
    category: 'wings',
    partId: 'wings_blue_spaceParts_016',
    rarity: 'common',
    tier: 0,
    price: 80,
    statsLines: ['+7.5% скорость', '+15% поворот'],
    stats: {
      speedMultiplier: 1.075,
      turnSpeedMultiplier: 1.15,
    },
  },
  {
    id: 'mod_wings_hawk',
    name: '«Ястреб»',
    category: 'wings',
    partId: 'wings_blue_spaceParts_018',
    rarity: 'common',
    tier: 0,
    price: 90,
    statsLines: ['+10% скорость', '+20% поворот'],
    stats: {
      speedMultiplier: 1.1,
      turnSpeedMultiplier: 1.2,
    },
  },
  {
    id: 'mod_wings_turn',
    name: '«Вираж»',
    category: 'wings',
    partId: 'wings_blue_spaceParts_020',
    rarity: 'common',
    tier: 0,
    price: 90,
    statsLines: ['+30% поворот', '+5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.3,
      speedMultiplier: 1.05,
    },
  },
  {
    id: 'mod_wings_glider',
    name: '«Планер»',
    category: 'wings',
    partId: 'wings_blue_spaceParts_022',
    rarity: 'common',
    tier: 0,
    price: 95,
    statsLines: ['+15% поворот', '+7.5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.15,
      speedMultiplier: 1.075,
    },
  },
  {
    id: 'mod_wings_azure',
    name: '«Азур»',
    category: 'wings',
    partId: 'wings_blue_spaceParts_024',
    rarity: 'common',
    tier: 0,
    price: 100,
    statsLines: ['+25% поворот', '+5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.25,
      speedMultiplier: 1.05,
    },
  },
  // --- РЕДКИЕ (6 зеленых деталей) ---
  {
    id: 'mod_wings_petrel',
    name: '«Буревестник»',
    category: 'wings',
    partId: 'wings_green_spaceParts_013',
    rarity: 'rare',
    tier: 2,
    price: 220,
    statsLines: ['+45% поворот', '+10% скорость'],
    stats: {
      turnSpeedMultiplier: 1.45,
      speedMultiplier: 1.1,
    },
  },
  {
    id: 'mod_wings_blade',
    name: '«Клинок»',
    category: 'wings',
    partId: 'wings_green_spaceParts_011',
    rarity: 'rare',
    tier: 2,
    price: 230,
    statsLines: ['+50% поворот', '+12.5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.5,
      speedMultiplier: 1.125,
    },
  },
  {
    id: 'mod_wings_vortex',
    name: '«Вихрь»',
    category: 'wings',
    partId: 'wings_green_spaceParts_019',
    rarity: 'rare',
    tier: 2,
    price: 240,
    statsLines: ['+55% поворот', '+7.5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.55,
      speedMultiplier: 1.075,
    },
  },
  {
    id: 'mod_wings_phantom',
    name: '«Фантом»',
    category: 'wings',
    partId: 'wings_green_spaceParts_015',
    rarity: 'rare',
    tier: 2,
    price: 250,
    statsLines: ['+60% поворот', '+15% скорость'],
    stats: {
      turnSpeedMultiplier: 1.6,
      speedMultiplier: 1.15,
    },
  },
  {
    id: 'mod_wings_emerald',
    name: '«Изумруд»',
    category: 'wings',
    partId: 'wings_green_spaceParts_017',
    rarity: 'rare',
    tier: 2,
    price: 260,
    statsLines: ['+55% поворот', '+12.5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.55,
      speedMultiplier: 1.125,
    },
  },
  {
    id: 'mod_wings_cyclone',
    name: '«Циклон»',
    category: 'wings',
    partId: 'wings_green_spaceParts_021',
    rarity: 'rare',
    tier: 2,
    price: 270,
    statsLines: ['+65% поворот', '+10% скорость'],
    stats: {
      turnSpeedMultiplier: 1.65,
      speedMultiplier: 1.1,
    },
  },
  // --- ЛЕГЕНДАРНЫЕ (4 красные детали) ---
  {
    id: 'mod_wings_valkyrie',
    name: '«Валькирия»',
    category: 'wings',
    partId: 'wings_red_spaceParts_001',
    rarity: 'legendary',
    tier: 3,
    price: 560,
    statsLines: ['+90% поворот', '+20% скорость'],
    stats: {
      turnSpeedMultiplier: 1.9,
      speedMultiplier: 1.2,
    },
  },
  {
    id: 'mod_wings_armageddon',
    name: '«Армагеддон»',
    category: 'wings',
    partId: 'wings_red_spaceParts_002',
    rarity: 'legendary',
    tier: 3,
    price: 600,
    statsLines: ['+100% поворот', '+25% скорость'],
    stats: {
      turnSpeedMultiplier: 2.0,
      speedMultiplier: 1.25,
    },
  },
  {
    id: 'mod_wings_crimson',
    name: '«Багрянец»',
    category: 'wings',
    partId: 'wings_red_spaceParts_003',
    rarity: 'legendary',
    tier: 3,
    price: 620,
    statsLines: ['+95% поворот', '+22.5% скорость'],
    stats: {
      turnSpeedMultiplier: 1.95,
      speedMultiplier: 1.225,
    },
  },
  {
    id: 'mod_wings_phoenix',
    name: '«Феникс»',
    category: 'wings',
    partId: 'wings_red_spaceParts_004',
    rarity: 'legendary',
    tier: 3,
    price: 650,
    statsLines: ['+110% поворот', '+27.5% скорость'],
    stats: {
      turnSpeedMultiplier: 2.1,
      speedMultiplier: 1.275,
    },
  },

  // =========================================================================
  // 4. ДВИГАТЕЛИ // ENGINES (6 деталей: 3 обычные, 2 редкие, 1 легендарная)
  // =========================================================================
  // --- ОБЫЧНЫЕ (3 детали) ---
  {
    id: 'mod_engine_standard',
    name: '«Ион-1»',
    category: 'engines',
    partId: 'engines_0',
    rarity: 'common',
    tier: 0,
    price: 90,
    statsLines: ['+7.5% скорость', '-15% КД рывка'],
    stats: {
      speedMultiplier: 1.075,
      dashCooldownMultiplier: 0.85,
    },
  },
  {
    id: 'mod_engine_afterburner',
    name: '«Комета»',
    category: 'engines',
    partId: 'engines_1',
    rarity: 'common',
    tier: 0,
    price: 110,
    statsLines: ['+10% скорость', '-10% КД рывка'],
    stats: {
      speedMultiplier: 1.1,
      dashCooldownMultiplier: 0.9,
    },
  },
  {
    id: 'mod_engine_impulse',
    name: '«Импульс»',
    category: 'engines',
    partId: 'engines_2',
    rarity: 'common',
    tier: 0,
    price: 115,
    statsLines: ['+6% скорость', '-20% КД рывка'],
    stats: {
      speedMultiplier: 1.06,
      dashCooldownMultiplier: 0.8,
    },
  },
  // --- РЕДКИЕ (2 детали) ---
  {
    id: 'mod_engine_vortex',
    name: '«Квазар»',
    category: 'engines',
    partId: 'engines_3',
    rarity: 'rare',
    tier: 2,
    price: 240,
    statsLines: ['+15% скорость', '-25% КД рывка'],
    stats: {
      speedMultiplier: 1.15,
      dashCooldownMultiplier: 0.75,
    },
  },
  {
    id: 'mod_engine_warp',
    name: '«Пульсар»',
    category: 'engines',
    partId: 'engines_4',
    rarity: 'rare',
    tier: 2,
    price: 260,
    statsLines: ['+17.5% скорость', '-30% КД рывка'],
    stats: {
      speedMultiplier: 1.175,
      dashCooldownMultiplier: 0.7,
    },
  },
  // --- ЛЕГЕНДАРНАЯ (1 деталь) ---
  {
    id: 'mod_engine_singularity',
    name: '«Сингулярность»',
    category: 'engines',
    partId: 'engines_5',
    rarity: 'legendary',
    tier: 3,
    price: 640,
    statsLines: ['+30% скорость', '-50% КД рывка'],
    stats: {
      speedMultiplier: 1.3,
      dashCooldownMultiplier: 0.5,
    },
  },

  // =========================================================================
  // 5. ПУШКИ // GUNS (6 деталей: 3 обычные, 2 редкие, 1 легендарная)
  // =========================================================================
  // --- ОБЫЧНЫЕ (3 детали) ---
  {
    id: 'mod_gun_standard',
    name: '«Искра»',
    category: 'guns',
    partId: 'guns_0',
    rarity: 'common',
    tier: 0,
    price: 100,
    statsLines: ['+15% урон', '+15% темп'],
    stats: {
      bulletDamageBonus: 2,
      fireRateMultiplier: 1.15,
      bulletSpeedBonus: 30,
    },
  },
  {
    id: 'mod_gun_rapid',
    name: '«Шквал»',
    category: 'guns',
    partId: 'guns_1',
    rarity: 'common',
    tier: 0,
    price: 120,
    statsLines: ['+10% урон', '+35% темп'],
    stats: {
      bulletDamageBonus: 1,
      fireRateMultiplier: 1.35,
      bulletSpeedBonus: 60,
    },
  },
  {
    id: 'mod_gun_burst',
    name: '«Разряд»',
    category: 'guns',
    partId: 'guns_4',
    rarity: 'common',
    tier: 0,
    price: 110,
    statsLines: ['+20% урон', '+20% темп'],
    stats: {
      bulletDamageBonus: 3,
      fireRateMultiplier: 1.2,
      bulletSpeedBonus: 45,
    },
  },
  // --- РЕДКИЕ (2 детали) ---
  {
    id: 'mod_gun_heavy_cannon',
    name: '«Вулкан»',
    category: 'guns',
    partId: 'guns_2',
    rarity: 'rare',
    tier: 2,
    price: 300,
    statsLines: ['+40% урон', '+20% темп'],
    stats: {
      bulletDamageBonus: 6,
      fireRateMultiplier: 1.2,
      bulletSpeedBonus: 80,
    },
  },
  {
    id: 'mod_gun_sniper',
    name: '«Копьё»',
    category: 'guns',
    partId: 'guns_3',
    rarity: 'rare',
    tier: 2,
    price: 320,
    statsLines: ['+30% урон', '+35% темп'],
    stats: {
      bulletDamageBonus: 5,
      fireRateMultiplier: 1.35,
      bulletSpeedBonus: 110,
    },
  },
  // --- ЛЕГЕНДАРНАЯ (1 деталь) ---
  {
    id: 'mod_gun_twin_accelerator',
    name: '«Рельсотрон»',
    category: 'guns',
    partId: 'guns_5',
    rarity: 'legendary',
    tier: 3,
    price: 700,
    statsLines: ['+80% урон', '+45% темп'],
    stats: {
      bulletDamageBonus: 12,
      fireRateMultiplier: 1.45,
      bulletSpeedBonus: 140,
    },
  },
];

// Все базовые модули (обычные, tier: 0) открыты по умолчанию для свободного конструктора
export const DEFAULT_UNLOCKED_MODULES: string[] = SHIP_MODULES_CATALOG
  .filter((m) => m.tier === 0)
  .map((m) => m.id);

// Кэш для быстрого поиска
const MODULE_BY_ID = new Map<string, ShipModule>();
const MODULE_BY_PART_ID = new Map<string, ShipModule>();

SHIP_MODULES_CATALOG.forEach((mod) => {
  MODULE_BY_ID.set(mod.id, mod);
  MODULE_BY_PART_ID.set(mod.partId, mod);
});

export function getModuleById(id: string): ShipModule | undefined {
  return MODULE_BY_ID.get(id);
}

export function getModuleByPartId(partId: string): ShipModule | undefined {
  return MODULE_BY_PART_ID.get(partId);
}

export function isModuleRewardMission(missionId: string): boolean {
  return MODULE_REWARD_MISSIONS.includes(missionId);
}

/**
 * Проверка, открыт ли доступ к ПОКУПКЕ модуля в ангаре:
 * - Обычные (tier 0): доступны всегда
 * - Редкие (tier 2): становятся доступны для покупки после прохождения этапа 1-5
 * - Легендарные (tier 3): становятся доступны для покупки после прохождения этапа 2-5
 */
export function isModuleAvailableForPurchase(
  mod?: ShipModule | null,
  completedMissions: string[] = [],
  currentSector: number = 1,
): boolean {
  if (!mod || mod.tier <= 0) return true;
  if (mod.tier === 2) {
    return completedMissions.includes('1-5') || currentSector >= 2;
  }
  if (mod.tier === 3) {
    return completedMissions.includes('2-5') || currentSector >= 3;
  }
  return false;
}

export function getModuleRarity(mod?: ShipModule | null): ModuleRarityConfig {
  if (mod && mod.rarity) {
    return MODULE_RARITIES[mod.rarity];
  }
  if (!mod || mod.tier <= 1) {
    return MODULE_RARITIES.common;
  }
  if (mod.tier === 2) {
    return MODULE_RARITIES.rare;
  }
  return MODULE_RARITIES.legendary;
}

export function getModuleStatsLines(mod?: ShipModule | null, category?: string): string[] {
  if (mod && mod.statsLines && mod.statsLines.length > 0) {
    return mod.statsLines;
  }
  switch (category) {
    case 'guns':
      return ['+15% урон', '+15% темп'];
    case 'body':
      return ['+15% HP', 'Неуязв. 0.2с'];
    case 'engines':
      return ['+7.5% скорость', '-15% КД рывка'];
    case 'wings':
      return ['+15% поворот', '+5% скорость'];
    case 'pilot':
      return ['+15% овердрайв', '+10% урон ум.'];
    default:
      return ['+10% мощности'];
  }
}

/**
 * Строгий расчет боевых характеристик корабля исключительно по фактически установленным модулям.
 */
export function calculateAssemblyStats(
  installedModules: Array<{ category: string; textureKey?: string }>
): CalculatedShipStats {
  let maxHpBonus = 0;
  let invulnDurationSum = 0;
  let hasBodyInvuln = false;
  let speedMultiplier = 1.0;
  let dashCooldownMultiplier = 1.0;
  let turnSpeedMultiplier = 1.0;
  let abilityOverdriveBonus = 0;
  let abilityDamageBonus = 0;
  let bulletDamageBonus = 0;
  let fireRateMultiplier = 1.0;
  let bulletSpeedBonus = 0;
  let extraProjectiles = 0;
  let gunCount = 0;
  const moduleNames: string[] = [];

  installedModules.forEach((item) => {
    const mod = item.textureKey ? getModuleByPartId(item.textureKey) : undefined;
    if (mod) {
      moduleNames.push(mod.name);
      const st = mod.stats;

      if (mod.category === 'body') {
        maxHpBonus += st.maxHpBonus || 0;
        if (typeof st.invulnDuration === 'number') {
          invulnDurationSum += st.invulnDuration;
          hasBodyInvuln = true;
        }
      } else if (mod.category === 'guns') {
        gunCount++;
        bulletDamageBonus += st.bulletDamageBonus || 0;
        fireRateMultiplier *= st.fireRateMultiplier || 1.0;
        bulletSpeedBonus += st.bulletSpeedBonus || 0;
        extraProjectiles += st.extraProjectiles || 0;
      } else if (mod.category === 'engines') {
        speedMultiplier *= st.speedMultiplier || 1.0;
        dashCooldownMultiplier *= st.dashCooldownMultiplier || 1.0;
      } else if (mod.category === 'wings') {
        // Крылья устанавливаются симметрично парами: каждое крыло дает половину бонуса пары (аддитивно)
        turnSpeedMultiplier += ((st.turnSpeedMultiplier || 1.0) - 1.0) * 0.5;
        speedMultiplier += ((st.speedMultiplier || 1.0) - 1.0) * 0.5;
      } else if (mod.category === 'pilot') {
        abilityOverdriveBonus += st.abilityOverdriveBonus || 0;
        abilityDamageBonus += st.abilityDamageBonus || 0;
      }
    }
  });

  const finalTurnSpeedMultiplier = Math.min(2.5, Math.max(0.5, turnSpeedMultiplier));
  const finalInvulnDuration = hasBodyInvuln
    ? Math.min(2.0, Math.max(0.2, invulnDurationSum))
    : PLAYER_INVULN_TIME;

  return {
    maxHp: PLAYER_MAX_HP + maxHpBonus,
    invulnDuration: finalInvulnDuration,
    damageReduction: 0,
    speedMultiplier,
    dashCooldownMultiplier,
    turnSpeedMultiplier: finalTurnSpeedMultiplier,
    turnSpeedBonus: 0,
    superDurationBonus: 0,
    superCooldownMultiplier: 1.0,
    abilityOverdriveBonus,
    abilityDamageBonus,
    bulletDamageBonus,
    fireRateMultiplier,
    bulletSpeedBonus,
    extraProjectiles,
    gunCount: Math.max(1, gunCount),
    moduleNames,
  };
}
