/**
 * Каталог из 12 активных способностей корабля (включая Ускорение и Овердрайв).
 * Способности не прокачиваются и открываются по 1 в начале каждой фазы (сектора 1, 2, 3).
 */

export type AbilityId =
  | 'boost'
  | 'overdrive'
  | 'phase_blink'
  | 'ram_brake'
  | 'missile_swarm'
  | 'ion_beam'
  | 'drone_turret'
  | 'mirror_shield'
  | 'nano_repair'
  | 'stasis_cocoon'
  | 'emp_pulse'
  | 'gravity_magnet';

export type AbilityCategory = 'mobility' | 'offense' | 'defense' | 'tactics';

export interface ShipAbility {
  id: AbilityId;
  name: string;
  category: AbilityCategory;
  categoryLabel: string;
  bonusValue: string;
  shortDesc: string;
  cooldown: number;
  duration: number;
  accentColor: string;
  secondaryColor: string;
  badgeBg: string;
  iconSvg: string;
}

export const SHIP_ABILITIES: ShipAbility[] = [
  // 1. Ускорение (Форсаж)
  {
    id: 'boost',
    name: 'Ускорение (Форсаж)',
    category: 'mobility',
    categoryLabel: 'МОБИЛЬНОСТЬ',
    bonusValue: 'РЫВОК // КД 5С',
    shortDesc: 'Мощный импульс двигателей с кратковременной неуязвимостью и силовым щитом.',
    cooldown: 5.0,
    duration: 0.44,
    accentColor: '#34d399',
    secondaryColor: '#10b981',
    badgeBg: 'rgba(16, 185, 129, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="13" y="2" width="10" height="4" rx="1.5" fill="#34d399" fill-opacity="0.9" />
        <path d="M12 6 H24 L22 13 H14 L12 6 Z" fill="#042f2e" stroke="#10b981" stroke-width="1.5" stroke-linejoin="round" />
        <rect x="11.5" y="13" width="13" height="3" rx="1" fill="#065f46" stroke="#34d399" stroke-width="1.2" />
        <path d="M14 16 L8 24 H28 L22 16 Z" fill="#064e3b" stroke="#34d399" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M10 24.5 L18 35 L26 24.5 Q18 28 10 24.5 Z" fill="#f97316" />
        <path d="M12.5 24.5 L18 32 L23.5 24.5 Q18 27 12.5 24.5 Z" fill="#facc15" />
        <path d="M15 24.5 L18 29 L21 24.5 Q18 26 15 24.5 Z" fill="#ffffff" />
      </svg>
    `,
  },

  // 2. Овердрайв реактора
  {
    id: 'overdrive',
    name: 'Овердрайв реактора',
    category: 'offense',
    categoryLabel: 'АТАКА',
    bonusValue: '5С ЗАЛП // КД 5С',
    shortDesc: 'Перегрузка орудий на 5 сек: резкий рост скорострельности и урона ракет.',
    cooldown: 5.0,
    duration: 5.0,
    accentColor: '#f59e0b',
    secondaryColor: '#d97706',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="9" y="8" width="18" height="20" rx="3" fill="#064e3b" stroke="#34d399" stroke-width="1.4" />
        <rect x="4" y="6" width="4" height="18" rx="1.5" fill="#042f2e" stroke="#10b981" stroke-width="1.2" />
        <polygon points="4,6 6,2 8,6" fill="#ef4444" />
        <rect x="28" y="6" width="4" height="18" rx="1.5" fill="#042f2e" stroke="#10b981" stroke-width="1.2" />
        <polygon points="28,6 30,2 32,6" fill="#ef4444" />
        <circle cx="18" cy="18" r="5" fill="#f59e0b" stroke="#fde047" stroke-width="1.3" />
        <rect x="16.5" y="2" width="3" height="11" fill="#34d399" />
      </svg>
    `,
  },

  // 3. Фазовый скачок (Телепорт)
  {
    id: 'phase_blink',
    name: 'Фазовый скачок',
    category: 'mobility',
    categoryLabel: 'МОБИЛЬНОСТЬ',
    bonusValue: 'ТЕЛЕПОРТ // КД 6С',
    shortDesc: 'Мгновенный гиперпрыжок на 260 px по курсу сквозь пули и метеоры.',
    cooldown: 6.0,
    duration: 0,
    accentColor: '#22d3ee',
    secondaryColor: '#06b6d4',
    badgeBg: 'rgba(34, 211, 238, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="10" cy="24" r="5" stroke="#0891b2" stroke-width="1.8" stroke-dasharray="3 2" opacity="0.7" />
        <path d="M13 21 L25 9" stroke="#67e8f9" stroke-width="2.2" stroke-dasharray="3 2" stroke-linecap="round" />
        <polygon points="26,8 19,10 24,15" fill="#22d3ee" />
        <circle cx="26" cy="10" r="6" stroke="#22d3ee" stroke-width="1.8" fill="rgba(34,211,238,0.18)" />
        <circle cx="26" cy="10" r="2.2" fill="#ecfeff" />
      </svg>
    `,
  },

  // 4. Дрифт-удар (Таранное поле)
  {
    id: 'ram_brake',
    name: 'Таранное поле',
    category: 'mobility',
    categoryLabel: 'МОБИЛЬНОСТЬ',
    bonusValue: '1.8С ТАРАН // КД 7С',
    shortDesc: 'На 1.8 сек покрывает нос полем: крошит метеоры и сносит врагов при таране.',
    cooldown: 7.0,
    duration: 1.8,
    accentColor: '#fb923c',
    secondaryColor: '#ea580c',
    badgeBg: 'rgba(251, 146, 60, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M6 22 L18 6 L30 22" stroke="#fb923c" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M10 26 L18 14 L26 26" stroke="#fed7aa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        <polygon points="18,17 23,28 18,25 13,28" fill="#f97316" stroke="#ffedd5" stroke-width="1.2" />
      </svg>
    `,
  },

  // 5. Ракетный веер (Залп роем)
  {
    id: 'missile_swarm',
    name: 'Ракетный веер',
    category: 'offense',
    categoryLabel: 'АТАКА',
    bonusValue: '7 РАКЕТ // КД 7С',
    shortDesc: 'Запускает веер из 7 самонаводящихся микроракет по ближайшим врагам.',
    cooldown: 7.0,
    duration: 0,
    accentColor: '#f43f5e',
    secondaryColor: '#e11d48',
    badgeBg: 'rgba(244, 63, 94, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 30 L18 7" stroke="#fb7185" stroke-width="2.4" stroke-linecap="round" />
        <polygon points="18,4 15,10 21,10" fill="#fda4af" />
        <path d="M15 29 L8 12" stroke="#f43f5e" stroke-width="2" stroke-linecap="round" />
        <polygon points="7,9 6,15 11,13" fill="#fb7185" />
        <path d="M21 29 L28 12" stroke="#f43f5e" stroke-width="2" stroke-linecap="round" />
        <polygon points="29,9 30,15 25,13" fill="#fb7185" />
        <circle cx="18" cy="30" r="3" fill="#fde047" />
      </svg>
    `,
  },

  // 6. Орбитальный лазер (Ионный луч)
  {
    id: 'ion_beam',
    name: 'Ионный луч',
    category: 'offense',
    categoryLabel: 'АТАКА',
    bonusValue: '2.2С ЛУЧ // КД 9С',
    shortDesc: 'Непрерывный пробивающий луч на 2.2 сек, сжигающий врагов и метеоры.',
    cooldown: 9.0,
    duration: 2.2,
    accentColor: '#38bdf8',
    secondaryColor: '#0284c7',
    badgeBg: 'rgba(56, 189, 248, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="14" y="4" width="8" height="28" rx="4" fill="#0ea5e9" opacity="0.45" />
        <rect x="16" y="4" width="4" height="28" rx="2" fill="#e0f2fe" />
        <circle cx="18" cy="28" r="5" fill="#38bdf8" stroke="#ffffff" stroke-width="1.3" />
        <line x1="8" y1="14" x2="12" y2="14" stroke="#7dd3fc" stroke-width="1.6" stroke-linecap="round" />
        <line x1="24" y1="14" x2="28" y2="14" stroke="#7dd3fc" stroke-width="1.6" stroke-linecap="round" />
      </svg>
    `,
  },

  // 7. Дрон-турель
  {
    id: 'drone_turret',
    name: 'Дрон-турель',
    category: 'offense',
    categoryLabel: 'АТАКА',
    bonusValue: '10С ОГОНЬ // КД 11С',
    shortDesc: 'Разворачивает автономного дрона на 10 сек, ведущего огонь по врагам.',
    cooldown: 11.0,
    duration: 10.0,
    accentColor: '#a3e635',
    secondaryColor: '#65a30d',
    badgeBg: 'rgba(163, 230, 53, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="18,7 28,13 28,23 18,29 8,23 8,13" fill="#1a2e05" stroke="#a3e635" stroke-width="1.8" />
        <circle cx="18" cy="18" r="4.5" fill="#bef264" />
        <line x1="18" y1="3" x2="18" y2="9" stroke="#ecfccb" stroke-width="2" stroke-linecap="round" />
        <circle cx="8" cy="13" r="2" fill="#84cc16" />
        <circle cx="28" cy="13" r="2" fill="#84cc16" />
      </svg>
    `,
  },

  // 8. Отражающий энергощит
  {
    id: 'mirror_shield',
    name: 'Зеркальный купол',
    category: 'defense',
    categoryLabel: 'ЗАЩИТА',
    bonusValue: '3С ОТРАЖЕНИЕ // КД 10С',
    shortDesc: 'На 3 сек окружает корабль щитом, отражающим вражеские снаряды обратно.',
    cooldown: 10.0,
    duration: 3.0,
    accentColor: '#60a5fa',
    secondaryColor: '#2563eb',
    badgeBg: 'rgba(96, 165, 250, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 4 L30 9 V18 C30 25.5 24.5 30.5 18 33 C11.5 30.5 6 25.5 6 18 V9 L18 4 Z"
          fill="rgba(37,99,235,0.28)" stroke="#60a5fa" stroke-width="2" stroke-linejoin="round" />
        <path d="M12 18 L18 12 L24 18" stroke="#dbeafe" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        <line x1="18" y1="12" x2="18" y2="25" stroke="#93c5fd" stroke-width="2" stroke-linecap="round" />
      </svg>
    `,
  },

  // 9. Нано-ремонт
  {
    id: 'nano_repair',
    name: 'Нано-ремонт',
    category: 'defense',
    categoryLabel: 'ЗАЩИТА',
    bonusValue: '+35% HP // КД 12С',
    shortDesc: 'За 4 сек восстанавливает 35% прочности и снижает входящий урон на 40%.',
    cooldown: 12.0,
    duration: 4.0,
    accentColor: '#4ade80',
    secondaryColor: '#16a34a',
    badgeBg: 'rgba(74, 222, 128, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="18" r="13" fill="rgba(22,163,74,0.22)" stroke="#4ade80" stroke-width="1.8" />
        <rect x="15" y="9" width="6" height="18" rx="1.5" fill="#bbf7d0" />
        <rect x="9" y="15" width="18" height="6" rx="1.5" fill="#bbf7d0" />
      </svg>
    `,
  },

  // 10. Стазис-кокон
  {
    id: 'stasis_cocoon',
    name: 'Стазис-кокон',
    category: 'defense',
    categoryLabel: 'ЗАЩИТА',
    bonusValue: '2С СТАЗИС + ВЗРЫВ // КД 11С',
    shortDesc: '2 сек полной неуязвимости в коконе, затем ударная волна и сброс пуль.',
    cooldown: 11.0,
    duration: 2.0,
    accentColor: '#a78bfa',
    secondaryColor: '#7c3aed',
    badgeBg: 'rgba(167, 139, 250, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="18,4 29,11 29,25 18,32 7,25 7,11" fill="rgba(124,58,237,0.26)" stroke="#a78bfa" stroke-width="2" />
        <polygon points="18,9 24,14 24,22 18,27 12,22 12,14" fill="rgba(196,181,253,0.35)" stroke="#ddd6fe" stroke-width="1.4" />
        <circle cx="18" cy="18" r="3" fill="#ffffff" />
      </svg>
    `,
  },

  // 11. ЭМИ-импульс
  {
    id: 'emp_pulse',
    name: 'ЭМИ-импульс',
    category: 'tactics',
    categoryLabel: 'ТАКТИКА',
    bonusValue: 'СБРОС ПУЛЬ + СТАН // КД 9С',
    shortDesc: 'Волна энергии уничтожает вражеские пули и замедляет врагов на 3 сек.',
    cooldown: 9.0,
    duration: 0,
    accentColor: '#818cf8',
    secondaryColor: '#4f46e5',
    badgeBg: 'rgba(129, 140, 248, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="18" r="13" stroke="#818cf8" stroke-width="1.6" stroke-dasharray="4 3" />
        <circle cx="18" cy="18" r="8" stroke="#a5b4fc" stroke-width="1.6" />
        <path d="M20 9 L14 19 H19 L16 27 L23 17 H18 Z" fill="#e0e7ff" stroke="#6366f1" stroke-width="1" />
      </svg>
    `,
  },

  // 12. Гравитационный магнит (Сингулярность)
  {
    id: 'gravity_magnet',
    name: 'Сингулярность',
    category: 'tactics',
    categoryLabel: 'ТАКТИКА',
    bonusValue: '4С СТЯЖКА // КД 10С',
    shortDesc: 'Создаёт гравиворонку: стягивает врагов, метеоры, лом и опыт на 4 сек.',
    cooldown: 10.0,
    duration: 4.0,
    accentColor: '#e879f9',
    secondaryColor: '#c026d3',
    badgeBg: 'rgba(232, 121, 249, 0.16)',
    iconSvg: `
      <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="18" r="5" fill="#1e1b4b" stroke="#e879f9" stroke-width="2" />
        <path d="M18 5 C25 5 31 11 31 18" stroke="#f0abfc" stroke-width="2" stroke-linecap="round" />
        <path d="M18 31 C11 31 5 25 5 18" stroke="#f0abfc" stroke-width="2" stroke-linecap="round" />
        <path d="M8 10 C11 7 15 6 18 6" stroke="#c084fc" stroke-width="1.6" stroke-linecap="round" />
        <path d="M28 26 C25 29 21 30 18 30" stroke="#c084fc" stroke-width="1.6" stroke-linecap="round" />
      </svg>
    `,
  },
];

export function getAbilityById(id: string): ShipAbility | undefined {
  return SHIP_ABILITIES.find((a) => a.id === id);
}

export function getRandomAbilities(count: number, excludeIds: string[] = []): ShipAbility[] {
  const pool = SHIP_ABILITIES.filter((a) => !excludeIds.includes(a.id));
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}
