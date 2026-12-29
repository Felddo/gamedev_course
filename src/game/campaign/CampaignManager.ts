import { CAMPAIGN_MISSIONS } from './campaignData';
import { CampaignMission, CampaignSaveData, SavedDroppedPart, ScrapVictoryBreakdown } from './types';
import { SCRAP_CONFIG, rollScrap } from './scrapConfig';
import {
  DEFAULT_UNLOCKED_MODULES,
  getModuleById,
  isModuleAvailableForPurchase,
} from '../shipBuilder/modulesCatalog';
import {
  MODIFICATION_REWARD_MISSIONS,
  isModificationRewardMission,
} from '../modifications/modificationsData';
import {
  MAX_MODIFICATION_LEVEL,
  MAX_PLAYER_ABILITIES,
  MAX_PLAYER_MODIFICATIONS,
  getXpRequiredForLevel,
} from './xpConfig';
import { isVkEmbedded, vkStorageGet, vkStorageSet } from '../vkBridge';

const STORAGE_KEY = 'iron_resolve_campaign_save';
const LEVEL_SNAPSHOT_STORAGE_KEY = 'iron_resolve_level_snapshot_v1';
const VK_STORAGE_CAMPAIGN_KEY = 'iron_resolve_campaign_v1';
const VK_STORAGE_ASSEMBLY_KEY = 'iron_resolve_assembly_v1';
const VK_SYNC_DEBOUNCE_MS = 300;

/**
 * Менеджер сохранения и управления кампанией (15 миссий, 3 сектора).
 * Отвечает за:
 * - Сохранение и загрузку состояния кампании в localStorage
 * - Переход между миссиями при победе
 * - Защиту от повторного запуска уже завершенной миссии при перезагрузке
 * - Возможность повтора текущей миссии при поражении
 */
export class CampaignManager {
  private static instance: CampaignManager | null = null;
  private saveData: CampaignSaveData;
  private hasLocalSaveOnBoot = false;
  private vkSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private missionStartLevelSnapshot: {
    playerLevel: number;
    playerXp: number;
    appliedUpgradeIds: string[];
    modificationLevels: Record<string, number>;
    modSelectSectorsUsed: number[];
    unlockedAbilityIds: string[];
    abilitySelectSectorsUsed: number[];
  } | null = null;

  private constructor() {
    this.saveData = this.loadFromStorage();
  }

  private generateRunId(): string {
    return `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  private rollShopMissionsForSector(sector: number, minMission = 1): string[] {
    if (sector === 1) {
      return ['1-2', '1-4'];
    }
    const maxMission = sector === 3 ? 4 : 5;
    const clampedMin = Math.max(1, Math.min(maxMission - 1, minMission));
    const pool: number[] = [];
    for (let m = clampedMin; m <= maxMission; m++) {
      pool.push(m);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosen = pool.slice(0, 2).sort((a, b) => a - b);
    return chosen.map((m) => `${sector}-${m}`);
  }

  private createInitialShopMissions(): Record<number, string[]> {
    return {
      1: this.rollShopMissionsForSector(1),
      2: this.rollShopMissionsForSector(2),
      3: this.rollShopMissionsForSector(3),
    };
  }

  private normalizeShopMissionsBySector(
    raw: unknown,
    rawLegacy: unknown,
    currentSector: number,
    currentMission: number,
  ): Record<number, string[]> {
    const parsed = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const legacy = rawLegacy && typeof rawLegacy === 'object' ? (rawLegacy as Record<string, unknown>) : {};
    const result: Record<number, string[]> = { 1: ['1-2', '1-4'] };

    for (const sector of [1, 2, 3] as const) {
      const val = parsed[String(sector)] ?? parsed[sector];
      const maxMission = sector === 3 ? 4 : 5;
      const validPattern = new RegExp(`^${sector}-[1-${maxMission}]$`);
      if (Array.isArray(val)) {
        const validItems = Array.from(
          new Set(val.filter((item): item is string => typeof item === 'string' && validPattern.test(item))),
        );
        if (validItems.length >= 2) {
          result[sector] = validItems.slice(0, 2);
          continue;
        }
      }
      if (sector === 1) {
        result[1] = ['1-2', '1-4'];
      } else {
        const legacyVal = legacy[String(sector)] ?? legacy[sector];
        const minMission = currentSector === sector && currentMission < maxMission ? currentMission : 1;
        const rolled = this.rollShopMissionsForSector(sector, minMission);
        if (typeof legacyVal === 'string' && validPattern.test(legacyVal) && !rolled.includes(legacyVal)) {
          rolled[0] = legacyVal;
          rolled.sort();
        }
        result[sector] = rolled;
      }
    }

    return result;
  }

  public static getInstance(): CampaignManager {
    if (!CampaignManager.instance) {
      CampaignManager.instance = new CampaignManager();
    }
    return CampaignManager.instance;
  }

  private createDefaultSaveData(): CampaignSaveData {
    return {
      currentSector: 1,
      currentMission: 1,
      completedMissions: [],
      state: 'in_progress',
      totalScore: 0,
      missionScores: {},
      scrapBalance: 0,
      rewardedMissions: [],
      unlockedModuleIds: [...DEFAULT_UNLOCKED_MODULES],
      rewardedModuleMissions: [],
      appliedUpgradeIds: [],
      modificationLevels: {},
      modSelectSectorsUsed: [],
      unlockedAbilityIds: [],
      abilitySelectSectorsUsed: [],
      playerLevel: 0,
      playerXp: 0,
      rewardedTacticalMissions: [],
      equippedMissileId: undefined,
      upgradedShipPartCategories: [],
      shopMissionsBySector: this.createInitialShopMissions(),
      runId: undefined,
      totalShipBuilderTime: 0,
      trackedFirstModification: false,
      trackedMission21: false,
      trackedCampaignCompleted: false,
      pendingReplayStart: false,
      updatedAt: 0,
    };
  }

  private normalizeParsedSaveData(parsed: Partial<CampaignSaveData>): CampaignSaveData {
    const sector = typeof parsed.currentSector === 'number' ? Math.max(1, Math.min(3, parsed.currentSector)) : 1;
    const mission = typeof parsed.currentMission === 'number' ? Math.max(1, Math.min(5, parsed.currentMission)) : 1;
    const completed = Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [];
    const state = parsed.state === 'completed' ? 'completed' : 'in_progress';
    const totalScore = typeof parsed.totalScore === 'number' ? parsed.totalScore : 0;
    const missionScores = (parsed.missionScores && typeof parsed.missionScores === 'object') ? parsed.missionScores : {};
    const scrapBalance = typeof parsed.scrapBalance === 'number' && parsed.scrapBalance >= 0 ? Math.floor(parsed.scrapBalance) : 0;
    const rewardedMissions = Array.isArray(parsed.rewardedMissions) ? parsed.rewardedMissions : [];

    // Гарантируем, что базовые модули всегда включены в список открытых
    const unlockedRaw = Array.isArray(parsed.unlockedModuleIds) ? parsed.unlockedModuleIds : [];
    const unlockedSet = new Set<string>([...DEFAULT_UNLOCKED_MODULES, ...unlockedRaw]);
    const unlockedModuleIds = Array.from(unlockedSet);

    const rewardedModuleMissions = Array.isArray(parsed.rewardedModuleMissions) ? parsed.rewardedModuleMissions : [];
    const appliedUpgradeIds = Array.isArray(parsed.appliedUpgradeIds) ? parsed.appliedUpgradeIds : [];
    const modificationLevels: Record<string, number> = {};
    if (parsed.modificationLevels && typeof parsed.modificationLevels === 'object') {
      for (const [k, v] of Object.entries(parsed.modificationLevels)) {
        if (typeof v === 'number' && v >= 1) {
          modificationLevels[k] = Math.min(MAX_MODIFICATION_LEVEL, Math.floor(v));
        }
      }
    }
    for (const id of appliedUpgradeIds) {
      if (!modificationLevels[id]) {
        modificationLevels[id] = 1;
      }
    }
    const modSelectSectorsUsed = Array.isArray(parsed.modSelectSectorsUsed)
      ? parsed.modSelectSectorsUsed.filter((s): s is number => typeof s === 'number')
      : [];
    const unlockedAbilityIds = Array.isArray(parsed.unlockedAbilityIds)
      ? parsed.unlockedAbilityIds.filter((id): id is string => typeof id === 'string').slice(0, MAX_PLAYER_ABILITIES)
      : [];
    const abilitySelectSectorsUsed = Array.isArray(parsed.abilitySelectSectorsUsed)
      ? parsed.abilitySelectSectorsUsed.filter((s): s is number => typeof s === 'number')
      : [];
    const playerLevel =
      typeof parsed.playerLevel === 'number' && parsed.playerLevel >= 0
        ? Math.floor(parsed.playerLevel)
        : 0;
    const playerXp =
      typeof parsed.playerXp === 'number' && parsed.playerXp >= 0
        ? Math.floor(parsed.playerXp)
        : 0;
    const rewardedTacticalMissions = Array.isArray(parsed.rewardedTacticalMissions) ? parsed.rewardedTacticalMissions : [];
    const savedShipAssembly = Array.isArray(parsed.savedShipAssembly) && parsed.savedShipAssembly.length > 0
      ? parsed.savedShipAssembly
      : undefined;
    const equippedMissileId =
      typeof parsed.equippedMissileId === 'string' && parsed.equippedMissileId.length > 0
        ? parsed.equippedMissileId
        : undefined;
    const upgradedShipPartCategories = Array.isArray(parsed.upgradedShipPartCategories)
      ? parsed.upgradedShipPartCategories.filter((c): c is string => typeof c === 'string')
      : [];
    const shopMissionsBySector = this.normalizeShopMissionsBySector(
      parsed.shopMissionsBySector,
      parsed.shopMissionBySector,
      sector,
      mission,
    );
    const runId = typeof parsed.runId === 'string' && parsed.runId.length > 0 ? parsed.runId : undefined;
    const totalShipBuilderTime =
      typeof parsed.totalShipBuilderTime === 'number' && parsed.totalShipBuilderTime >= 0
        ? parsed.totalShipBuilderTime
        : 0;

    return {
      currentSector: sector,
      currentMission: mission,
      completedMissions: completed,
      state,
      totalScore,
      missionScores,
      scrapBalance,
      rewardedMissions,
      unlockedModuleIds,
      rewardedModuleMissions,
      appliedUpgradeIds,
      modificationLevels,
      modSelectSectorsUsed,
      unlockedAbilityIds,
      abilitySelectSectorsUsed,
      playerLevel,
      playerXp,
      rewardedTacticalMissions,
      savedShipAssembly,
      equippedMissileId,
      upgradedShipPartCategories,
      shopMissionsBySector,
      runId,
      totalShipBuilderTime,
      trackedFirstModification: Boolean(parsed.trackedFirstModification),
      trackedMission21: Boolean(parsed.trackedMission21),
      trackedCampaignCompleted: Boolean(parsed.trackedCampaignCompleted),
      pendingReplayStart: Boolean(parsed.pendingReplayStart),
      updatedAt: typeof parsed.updatedAt === 'number' && parsed.updatedAt > 0 ? parsed.updatedAt : Date.now(),
    };
  }

  /**
   * Загрузка сохраненного состояния из localStorage
   */
  private loadFromStorage(): CampaignSaveData {
    const defaultData = this.createDefaultSaveData();

    try {
      if (typeof localStorage === 'undefined') return defaultData;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultData;

      this.hasLocalSaveOnBoot = true;
      const parsed = JSON.parse(raw) as Partial<CampaignSaveData>;
      const data = this.normalizeParsedSaveData(parsed);

      const snapshotRaw = localStorage.getItem(LEVEL_SNAPSHOT_STORAGE_KEY);
      if (snapshotRaw) {
        try {
          const snap = JSON.parse(snapshotRaw) as {
            playerLevel?: unknown;
            playerXp?: unknown;
            appliedUpgradeIds?: unknown;
            modificationLevels?: unknown;
            modSelectSectorsUsed?: unknown;
            unlockedAbilityIds?: unknown;
            abilitySelectSectorsUsed?: unknown;
          };
          if (typeof snap.playerLevel === 'number' && snap.playerLevel >= 0) {
            data.playerLevel = Math.floor(snap.playerLevel);
          }
          if (typeof snap.playerXp === 'number' && snap.playerXp >= 0) {
            data.playerXp = Math.floor(snap.playerXp);
          }
          if (Array.isArray(snap.appliedUpgradeIds)) {
            data.appliedUpgradeIds = snap.appliedUpgradeIds.filter((id): id is string => typeof id === 'string');
          }
          if (snap.modificationLevels && typeof snap.modificationLevels === 'object') {
            const restoredLevels: Record<string, number> = {};
            for (const [k, v] of Object.entries(snap.modificationLevels)) {
              if (typeof v === 'number' && v >= 1) {
                restoredLevels[k] = Math.min(MAX_MODIFICATION_LEVEL, Math.floor(v));
              }
            }
            data.modificationLevels = restoredLevels;
          }
          if (Array.isArray(snap.modSelectSectorsUsed)) {
            data.modSelectSectorsUsed = snap.modSelectSectorsUsed.filter((s): s is number => typeof s === 'number');
          }
          if (Array.isArray(snap.unlockedAbilityIds)) {
            data.unlockedAbilityIds = snap.unlockedAbilityIds
              .filter((id): id is string => typeof id === 'string')
              .slice(0, MAX_PLAYER_ABILITIES);
          }
          if (Array.isArray(snap.abilitySelectSectorsUsed)) {
            data.abilitySelectSectorsUsed = snap.abilitySelectSectorsUsed.filter((s): s is number => typeof s === 'number');
          }
          localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch {
          // ignore corrupted snapshot
        }
        localStorage.removeItem(LEVEL_SNAPSHOT_STORAGE_KEY);
      }

      return data;
    } catch (e) {
      console.warn('[CampaignManager] Failed to read save from localStorage:', e);
      return defaultData;
    }
  }

  private writeLocalStorageOnly(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saveData));
    } catch (e) {
      console.warn('[CampaignManager] Failed to write save to localStorage:', e);
    }
  }

  /**
   * Запись состояния кампании в localStorage и отложенная синхронизация с VK Storage
   */
  public saveToStorage(): void {
    this.saveData.updatedAt = Date.now();
    this.hasLocalSaveOnBoot = true;
    this.writeLocalStorageOnly();
    this.scheduleVkStorageSync();
  }

  private scheduleVkStorageSync(): void {
    if (!isVkEmbedded()) return;
    if (this.vkSyncTimer !== null) {
      clearTimeout(this.vkSyncTimer);
    }
    this.vkSyncTimer = setTimeout(() => {
      this.vkSyncTimer = null;
      void this.flushVkStorageSync();
    }, VK_SYNC_DEBOUNCE_MS);
  }

  /**
   * Немедленная запись прогресса и сборки корабля в облачное хранилище VKWebAppStorage.
   */
  public async flushVkStorageSync(): Promise<void> {
    if (this.vkSyncTimer !== null) {
      clearTimeout(this.vkSyncTimer);
      this.vkSyncTimer = null;
    }
    if (!isVkEmbedded()) return;

    const { savedShipAssembly, ...campaignWithoutAssembly } = this.saveData;
    const campaignJson = JSON.stringify(campaignWithoutAssembly);
    const assemblyJson = JSON.stringify(savedShipAssembly ?? []);

    await Promise.all([
      vkStorageSet(VK_STORAGE_CAMPAIGN_KEY, campaignJson),
      vkStorageSet(VK_STORAGE_ASSEMBLY_KEY, assemblyJson),
    ]);
  }

  /**
   * Синхронизация прогресса с облаком VKWebAppStorage при запуске игры (кросс-платформа ПК <-> телефон).
   */
  public async syncFromVkStorage(): Promise<boolean> {
    if (!isVkEmbedded()) return false;

    const preSyncUpdatedAt = this.saveData.updatedAt;
    const cloudValues = await vkStorageGet([VK_STORAGE_CAMPAIGN_KEY, VK_STORAGE_ASSEMBLY_KEY]);
    if (!cloudValues) return false;

    const rawCampaign = cloudValues[VK_STORAGE_CAMPAIGN_KEY];
    const rawAssembly = cloudValues[VK_STORAGE_ASSEMBLY_KEY];

    let cloudData: CampaignSaveData | null = null;
    if (rawCampaign && rawCampaign.trim().length > 0) {
      try {
        const parsedCampaign = JSON.parse(rawCampaign) as Partial<CampaignSaveData>;
        if (rawAssembly && rawAssembly.trim().length > 0) {
          try {
            const parsedAssembly = JSON.parse(rawAssembly) as unknown;
            if (Array.isArray(parsedAssembly)) {
              parsedCampaign.savedShipAssembly = parsedAssembly as SavedDroppedPart[];
            }
          } catch {
            // Игнорируем поврежденную запись сборки в облаке
          }
        }
        cloudData = this.normalizeParsedSaveData(parsedCampaign);
      } catch (e) {
        console.warn('[CampaignManager] Failed to parse VK Storage save:', e);
      }
    }

    // Не перезаписываем состояние, если пользователь уже успел изменить прогресс в текущей сессии
    if (this.saveData.updatedAt !== preSyncUpdatedAt) {
      return false;
    }

    if (cloudData && (!this.hasLocalSaveOnBoot || cloudData.updatedAt > this.saveData.updatedAt)) {
      this.saveData = cloudData;
      this.hasLocalSaveOnBoot = true;
      this.writeLocalStorageOnly();
      this.notifyModificationsUpdated();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('campaign-synced'));
      }
      return true;
    }

    if (this.hasLocalSaveOnBoot && (!cloudData || this.saveData.updatedAt > cloudData.updatedAt)) {
      await this.flushVkStorageSync();
    }

    return false;
  }

  /**
   * Получить текущее сохраненное состояние
   */
  public getSaveData(): CampaignSaveData {
    return {
      ...this.saveData,
      completedMissions: [...this.saveData.completedMissions],
      rewardedMissions: [...this.saveData.rewardedMissions],
      unlockedModuleIds: [...this.saveData.unlockedModuleIds],
      rewardedModuleMissions: [...this.saveData.rewardedModuleMissions],
      appliedUpgradeIds: [...this.saveData.appliedUpgradeIds],
      modificationLevels: { ...this.saveData.modificationLevels },
      modSelectSectorsUsed: [...this.saveData.modSelectSectorsUsed],
      unlockedAbilityIds: [...(this.saveData.unlockedAbilityIds ?? [])],
      abilitySelectSectorsUsed: [...(this.saveData.abilitySelectSectorsUsed ?? [])],
      rewardedTacticalMissions: [...this.saveData.rewardedTacticalMissions],
      savedShipAssembly: this.saveData.savedShipAssembly ? [...this.saveData.savedShipAssembly] : undefined,
      upgradedShipPartCategories: [...(this.saveData.upgradedShipPartCategories ?? [])],
      shopMissionsBySector: this.saveData.shopMissionsBySector
        ? { ...this.saveData.shopMissionsBySector }
        : undefined,
    };
  }

  /**
   * Получить список всех установленных тактических улучшений кампании
   */
  public getAppliedUpgradeIds(): string[] {
    return [...this.saveData.appliedUpgradeIds];
  }

  /**
   * Зафиксировать получение тактического улучшения за миссию
   */
  public recordTacticalUpgradeReward(missionId: string, upgradeId: string): void {
    if (!this.saveData.appliedUpgradeIds.includes(upgradeId)) {
      this.saveData.appliedUpgradeIds.push(upgradeId);
    }
    if (!this.saveData.rewardedTacticalMissions.includes(missionId)) {
      this.saveData.rewardedTacticalMissions.push(missionId);
    }
    this.saveToStorage();
  }

  /**
   * Проверить, является ли миссия контрольной для получения модификации (1-2, 1-4, 2-1, 2-3, 3-1, 3-3)
   */
  public isModificationRewardMission(_missionId: string): boolean {
    return false;
  }

  /**
   * Проверить, была ли уже получена модификация за данную контрольную миссию
   */
  public isModificationMissionRewarded(missionId: string): boolean {
    return this.saveData.rewardedTacticalMissions.includes(missionId);
  }

  /**
   * Модификации теперь выдаются и улучшаются через систему уровней игрока.
   */
  public getPendingModificationMission(): string | null {
    return null;
  }

  public getPlayerLevel(): number {
    return this.saveData.playerLevel ?? 0;
  }

  public getPlayerXp(): number {
    return this.saveData.playerXp ?? 0;
  }

  public getXpToNextLevel(): number {
    return getXpRequiredForLevel(this.getPlayerLevel());
  }

  private notifyModificationsUpdated(): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('modifications-updated'));
    }
  }

  public getModificationLevels(): Record<string, number> {
    return { ...(this.saveData.modificationLevels ?? {}) };
  }

  public getModificationLevel(id: string): number {
    return this.saveData.modificationLevels?.[id] ?? 0;
  }

  /**
   * Снимок состояния уровня и модификаций перед началом миссии (для отката при поражении/переигровке).
   */
  public snapshotLevelState(): void {
    this.missionStartLevelSnapshot = {
      playerLevel: this.saveData.playerLevel,
      playerXp: this.saveData.playerXp,
      appliedUpgradeIds: [...this.saveData.appliedUpgradeIds],
      modificationLevels: { ...this.saveData.modificationLevels },
      modSelectSectorsUsed: [...this.saveData.modSelectSectorsUsed],
      unlockedAbilityIds: [...(this.saveData.unlockedAbilityIds ?? [])],
      abilitySelectSectorsUsed: [...(this.saveData.abilitySelectSectorsUsed ?? [])],
    };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LEVEL_SNAPSHOT_STORAGE_KEY, JSON.stringify(this.missionStartLevelSnapshot));
      }
    } catch (e) {
      console.warn('[CampaignManager] Failed to persist level snapshot:', e);
    }
  }

  public clearLevelSnapshot(): void {
    this.missionStartLevelSnapshot = null;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(LEVEL_SNAPSHOT_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  public restoreLevelStateOnRetry(): void {
    if (!this.missionStartLevelSnapshot) return;
    this.saveData.playerLevel = this.missionStartLevelSnapshot.playerLevel;
    this.saveData.playerXp = this.missionStartLevelSnapshot.playerXp;
    this.saveData.appliedUpgradeIds = [...this.missionStartLevelSnapshot.appliedUpgradeIds];
    this.saveData.modificationLevels = { ...this.missionStartLevelSnapshot.modificationLevels };
    this.saveData.modSelectSectorsUsed = [...this.missionStartLevelSnapshot.modSelectSectorsUsed];
    this.saveData.unlockedAbilityIds = [...this.missionStartLevelSnapshot.unlockedAbilityIds];
    this.saveData.abilitySelectSectorsUsed = [...this.missionStartLevelSnapshot.abilitySelectSectorsUsed];
    this.saveToStorage();
    void this.flushVkStorageSync();
    this.notifyModificationsUpdated();
  }

  /**
   * Начисление опыта игроку. Возвращает количество полученных уровней.
   */
  public addPlayerXp(amount: number): { levelsGained: number; newLevel: number } {
    if (amount <= 0) {
      return { levelsGained: 0, newLevel: this.saveData.playerLevel };
    }
    this.saveData.playerXp += amount;
    let levelsGained = 0;
    while (this.saveData.playerXp >= getXpRequiredForLevel(this.saveData.playerLevel)) {
      this.saveData.playerXp -= getXpRequiredForLevel(this.saveData.playerLevel);
      this.saveData.playerLevel += 1;
      levelsGained += 1;
    }
    if (levelsGained > 0) {
      this.saveToStorage();
    }
    return { levelsGained, newLevel: this.saveData.playerLevel };
  }

  /**
   * Определяет состояние окна прокачки при повышении уровня:
   * true -> выбор новой модификации (все 3 модификатора выдаются уже в 1-й фазе)
   * false -> улучшение уже имеющихся модификаций (максимум 3 слота, по 6 уровней)
   */
  public shouldOfferNewModification(_sector: number): boolean {
    return this.saveData.appliedUpgradeIds.length < MAX_PLAYER_MODIFICATIONS;
  }

  public getUnlockedAbilityIds(): string[] {
    return [...(this.saveData.unlockedAbilityIds ?? [])];
  }

  /**
   * Проверяет, нужно ли предложить выбор 1 из 3 способностей на начальных уровнях текущей фазы (сектора 1..3).
   * Способности не прокачиваются; всего максимум 3 способности (SHIFT, Q, E).
   */
  public shouldOfferNewAbility(sector: number): boolean {
    const owned = this.saveData.unlockedAbilityIds ?? [];
    if (owned.length >= MAX_PLAYER_ABILITIES) {
      return false;
    }
    const usedSectors = this.saveData.abilitySelectSectorsUsed ?? [];
    if (!usedSectors.includes(sector)) {
      return true;
    }
    return false;
  }

  public selectNewAbility(abilityId: string, sector: number): void {
    if (!this.saveData.unlockedAbilityIds) {
      this.saveData.unlockedAbilityIds = [];
    }
    if (!this.saveData.abilitySelectSectorsUsed) {
      this.saveData.abilitySelectSectorsUsed = [];
    }
    if (
      !this.saveData.unlockedAbilityIds.includes(abilityId) &&
      this.saveData.unlockedAbilityIds.length < MAX_PLAYER_ABILITIES
    ) {
      this.saveData.unlockedAbilityIds.push(abilityId);
    }
    if (!this.saveData.abilitySelectSectorsUsed.includes(sector)) {
      this.saveData.abilitySelectSectorsUsed.push(sector);
    }
    this.saveToStorage();
  }

  /**
   * Проверяет, есть ли хотя бы одна модификация, которую можно улучшить (уровень < 5).
   */
  public hasUpgradableModification(): boolean {
    return this.saveData.appliedUpgradeIds.some(
      (id) => (this.saveData.modificationLevels[id] ?? 1) < MAX_MODIFICATION_LEVEL,
    );
  }

  public selectNewModification(modId: string, sector: number): void {
    if (
      !this.saveData.appliedUpgradeIds.includes(modId) &&
      this.saveData.appliedUpgradeIds.length < MAX_PLAYER_MODIFICATIONS
    ) {
      this.saveData.appliedUpgradeIds.push(modId);
      this.saveData.modificationLevels[modId] = 1;
    }
    if (!this.saveData.modSelectSectorsUsed.includes(sector)) {
      this.saveData.modSelectSectorsUsed.push(sector);
    }
    this.saveToStorage();
    void this.flushVkStorageSync();
    this.notifyModificationsUpdated();
  }

  public upgradeModification(modId: string): void {
    if (!this.saveData.appliedUpgradeIds.includes(modId)) return;
    const current = this.saveData.modificationLevels[modId] ?? 1;
    if (current < MAX_MODIFICATION_LEVEL) {
      this.saveData.modificationLevels[modId] = current + 1;
      this.saveToStorage();
      this.notifyModificationsUpdated();
    }
  }

  /**
   * Зафиксировать получение модификации за контрольную миссию
   */
  public recordModificationReward(missionId: string, modificationId: string): void {
    this.recordTacticalUpgradeReward(missionId, modificationId);
  }

  /**
   * Получить список всех разблокированных модулей
   */
  public getUnlockedModuleIds(): string[] {
    return [...this.saveData.unlockedModuleIds];
  }

  /**
   * Проверить, разблокирован ли указанный модуль
   */
  public isModuleUnlocked(moduleId: string): boolean {
    return this.saveData.unlockedModuleIds.includes(moduleId);
  }

  /**
   * Проверить, открыт ли доступ к покупке модуля (по прогрессу кампании)
   */
  public isModuleAvailableForPurchase(moduleId: string): boolean {
    const mod = getModuleById(moduleId);
    if (!mod) return false;
    return isModuleAvailableForPurchase(
      mod,
      this.saveData.completedMissions,
      this.saveData.currentSector,
    );
  }

  /**
   * Покупка модуля в ангаре за металлолом:
   * Проверяет наличие детали, доступность по прогрессу (1-5 для редких, 2-5 для легендарных),
   * достаточность баланса металлолома, списывает валюту и добавляет деталь в разблокированные.
   */
  public buyModule(moduleId: string): {
    success: boolean;
    reason?: 'NOT_FOUND' | 'ALREADY_OWNED' | 'LOCKED_BY_STAGE' | 'INSUFFICIENT_SCRAP';
    newBalance?: number;
    moduleName?: string;
    price?: number;
  } {
    const mod = getModuleById(moduleId);
    if (!mod) {
      return { success: false, reason: 'NOT_FOUND' };
    }
    if (this.isModuleUnlocked(moduleId)) {
      return { success: false, reason: 'ALREADY_OWNED', moduleName: mod.name, price: mod.price };
    }
    if (!this.isModuleAvailableForPurchase(moduleId)) {
      return { success: false, reason: 'LOCKED_BY_STAGE', moduleName: mod.name, price: mod.price };
    }
    if (this.saveData.scrapBalance < mod.price) {
      return {
        success: false,
        reason: 'INSUFFICIENT_SCRAP',
        moduleName: mod.name,
        price: mod.price,
        newBalance: this.saveData.scrapBalance,
      };
    }

    this.saveData.scrapBalance -= mod.price;
    this.saveData.unlockedModuleIds.push(moduleId);
    this.saveToStorage();
    return {
      success: true,
      newBalance: this.saveData.scrapBalance,
      moduleName: mod.name,
      price: mod.price,
    };
  }

  /**
   * Разблокировать модуль по ID с немедленным сохранением
   */
  public unlockModule(moduleId: string): boolean {
    if (!this.saveData.unlockedModuleIds.includes(moduleId)) {
      this.saveData.unlockedModuleIds.push(moduleId);
      this.saveToStorage();
      return true;
    }
    return false;
  }

  /**
   * Проверить, была ли уже выдана награда-модуль за данную миссию
   */
  public isModuleMissionRewarded(missionId: string): boolean {
    return this.saveData.rewardedModuleMissions.includes(missionId);
  }

  /**
   * Зафиксировать получение награды-модуля за миссию (защита от повторного начисления)
   */
  public recordModuleReward(missionId: string, chosenModuleId?: string): void {
    if (chosenModuleId) {
      this.unlockModule(chosenModuleId);
    }
    if (!this.saveData.rewardedModuleMissions.includes(missionId)) {
      this.saveData.rewardedModuleMissions.push(missionId);
      this.saveToStorage();
    }
  }

  /**
   * Сохранить текущую раскладку деталей сборки корабля
   */
  public saveShipAssembly(assembly: SavedDroppedPart[]): void {
    this.saveData.savedShipAssembly = assembly.map((p) => ({ ...p }));
    this.saveToStorage();
  }

  /**
   * Получить сохраненную сборку корабля
   */
  public getSavedShipAssembly(): SavedDroppedPart[] | undefined {
    return this.saveData.savedShipAssembly ? [...this.saveData.savedShipAssembly] : undefined;
  }

  /**
   * Получить текущий баланс металлолома
   */
  public getScrapBalance(): number {
    return this.saveData.scrapBalance;
  }

  public spendScrap(amount: number): boolean {
    const cost = Math.max(0, Math.floor(amount));
    if (this.saveData.scrapBalance < cost) return false;
    this.saveData.scrapBalance -= cost;
    this.saveToStorage();
    return true;
  }

  public getEquippedMissileId(): string | undefined {
    return this.saveData.equippedMissileId;
  }

  public setEquippedMissileId(missileId: string | undefined): void {
    this.saveData.equippedMissileId = missileId;
    this.saveToStorage();
  }

  public getShopMissionsForSector(sector: number): string[] {
    if (sector === 1) return ['1-2', '1-4'];
    if (!this.saveData.shopMissionsBySector) {
      this.saveData.shopMissionsBySector = this.normalizeShopMissionsBySector(
        undefined,
        this.saveData.shopMissionBySector,
        this.saveData.currentSector,
        this.saveData.currentMission,
      );
      this.saveToStorage();
    }
    const existing = this.saveData.shopMissionsBySector[sector];
    if (Array.isArray(existing) && existing.length >= 2) return existing;

    const rolled = this.rollShopMissionsForSector(
      sector,
      this.saveData.currentSector === sector ? this.saveData.currentMission : 1,
    );
    this.saveData.shopMissionsBySector[sector] = rolled;
    this.saveToStorage();
    return rolled;
  }

  public shouldSpawnShopInMission(mission: CampaignMission): boolean {
    return this.getShopMissionsForSector(mission.sector).includes(mission.id);
  }

  public isShipPartLimitUpgraded(category: string): boolean {
    return (this.saveData.upgradedShipPartCategories ?? []).includes(category);
  }

  public upgradeShipPartLimit(category: string): boolean {
    if (!['guns', 'engines', 'body', 'wings'].includes(category)) return false;
    if (!this.saveData.upgradedShipPartCategories) {
      this.saveData.upgradedShipPartCategories = [];
    }
    if (this.saveData.upgradedShipPartCategories.includes(category)) {
      return false;
    }
    this.saveData.upgradedShipPartCategories.push(category);
    this.saveToStorage();
    return true;
  }

  /**
   * Получить максимальный лимит деталей для верфи по категории:
   * - pilot: 1
   * - body: 1 (начальный) -> 2 (после улучшения в магазине)
   * - wings: 2 (начальный) -> 4 (+2, после улучшения в магазине)
   * - engines: 1 (начальный) -> 2 (после улучшения в магазине)
   * - guns: 1 (начальный) -> 2 (после улучшения в магазине)
   */
  public getShipPartLimit(category: string): number {
    switch (category) {
      case 'guns':
        return 1 + (this.isShipPartLimitUpgraded('guns') ? 1 : 0);
      case 'engines':
        return 1 + (this.isShipPartLimitUpgraded('engines') ? 1 : 0);
      case 'body':
        return 1 + (this.isShipPartLimitUpgraded('body') ? 1 : 0);
      case 'wings':
        return 2 + (this.isShipPartLimitUpgraded('wings') ? 2 : 0);
      case 'pilot':
      default:
        return 1;
    }
  }

  /**
   * Получить текущую активную миссию кампании
   */
  public getCurrentMission(): CampaignMission {
    const currentId = `${this.saveData.currentSector}-${this.saveData.currentMission}`;
    const found = CAMPAIGN_MISSIONS.find((m) => m.id === currentId);
    return found || CAMPAIGN_MISSIONS[0];
  }

  /**
   * Проверка, пройдена ли миссия с данным ID
   */
  public isMissionCompleted(missionId: string): boolean {
    return this.saveData.completedMissions.includes(missionId);
  }

  /**
   * Проверка, завершена ли вся кампания (все 15 миссий)
   */
  public isCampaignCompleted(): boolean {
    return this.saveData.state === 'completed';
  }

  /**
   * Фиксация победы в текущей миссии:
   * 1. Сохраняет очки миссии.
   * 2. Начисляет валюту «Металлолом» (с поверженных врагов, награда за сектор, бонус за босса).
   *    Защита от дублирования: начисление происходит ровно один раз за миссию.
   * 3. Добавляет текущую миссию в список пройденных.
   * 4. МГНОВЕННО переводит указатель текущей миссии на следующую в localStorage,
   *    чтобы при обновлении экрана игрок не проходил её повторно.
   * 5. Если завершена миссия 3-5, отмечает всю кампанию как пройденную ('completed').
   */
  public recordVictory(
    score: number,
    _kills: number,
    _timeSeconds: number,
    scrapData?: {
      enemyScrap?: number;
      isBossMission?: boolean;
      wasBossKilled?: boolean;
    },
  ): {
    completedSector: number;
    completedMission: number;
    nextSector: number;
    nextMission: number;
    isCampaignComplete: boolean;
    scrapBreakdown: ScrapVictoryBreakdown;
  } {
    const currentSector = this.saveData.currentSector;
    const currentMission = this.saveData.currentMission;
    const missionId = `${currentSector}-${currentMission}`;

    // Добавляем в пройденные
    if (!this.saveData.completedMissions.includes(missionId)) {
      this.saveData.completedMissions.push(missionId);
    }

    // Сохраняем лучший счет за эту миссию
    const prevBest = this.saveData.missionScores[missionId] || 0;
    if (score > prevBest) {
      this.saveData.missionScores[missionId] = score;
    }
    this.saveData.totalScore += score;

    // Расчет наград валюты «Металлолом»
    const isBossMission = scrapData?.isBossMission ?? (currentMission === 5);
    const wasBossKilled = scrapData?.wasBossKilled ?? isBossMission;
    const enemyScrap = Math.max(0, Math.floor(scrapData?.enemyScrap ?? 0));
    const missionReward = isBossMission
      ? rollScrap(SCRAP_CONFIG.missionRewards.bossMission)
      : rollScrap(SCRAP_CONFIG.missionRewards.regular);
    const bossBonus = wasBossKilled ? SCRAP_CONFIG.missionRewards.bossKillBonus : 0;
    const totalEarned = enemyScrap + missionReward + bossBonus;

    // Защита от повторного начисления: проверяем, выдавалась ли награда за эту миссию
    const alreadyRewarded = this.saveData.rewardedMissions.includes(missionId);
    if (!alreadyRewarded) {
      this.saveData.scrapBalance += totalEarned;
      this.saveData.rewardedMissions.push(missionId);
    }

    // Рассчитываем следующую миссию
    let nextSector = currentSector;
    let nextMission = currentMission;
    let isCampaignComplete = false;

    if (currentSector === 3 && currentMission === 5) {
      // Финальная миссия 3-5 побеждена!
      this.saveData.state = 'completed';
      isCampaignComplete = true;
    } else if (currentMission < 5) {
      nextMission = currentMission + 1;
      this.saveData.currentSector = nextSector;
      this.saveData.currentMission = nextMission;
    } else {
      // Переход к следующему сектору (миссия 1)
      nextSector = currentSector + 1;
      nextMission = 1;
      this.saveData.currentSector = nextSector;
      this.saveData.currentMission = nextMission;
    }

    // При победе в миссиях детали не разблокируются бесплатно:
    // По завершении этапа 1-5 становятся доступны для покупки редкие части корабля (tier 2),
    // а по завершении этапа 2-5 становятся доступны для покупки легендарные части корабля (tier 3).
    // Покупка осуществляется игроком в ангаре за накопленный металлолом.

    // Мгновенная фиксация в localStorage и VK Storage
    this.saveToStorage();
    void this.flushVkStorageSync();

    return {
      completedSector: currentSector,
      completedMission: currentMission,
      nextSector,
      nextMission,
      isCampaignComplete,
      scrapBreakdown: {
        enemyScrap,
        missionReward,
        bossBonus,
        totalEarned,
        newBalance: this.saveData.scrapBalance,
        alreadyRewarded,
      },
    };
  }

  /**
   * Повтор текущей миссии (при поражении указатель прогресса не смещается)
   */
  public prepareRetry(): void {
    this.restoreLevelStateOnRetry();
    this.clearLevelSnapshot();
    this.saveToStorage();
  }

  /**
   * Полный сброс кампании (для старта заново)
   */
  public resetCampaign(): void {
    this.clearLevelSnapshot();
    const wasCompleted =
      this.saveData.state === 'completed' || Boolean(this.saveData.pendingReplayStart);

    this.saveData = {
      currentSector: 1,
      currentMission: 1,
      completedMissions: [],
      state: 'in_progress',
      totalScore: 0,
      missionScores: {},
      scrapBalance: 0,
      rewardedMissions: [],
      unlockedModuleIds: [...DEFAULT_UNLOCKED_MODULES],
      rewardedModuleMissions: [],
      appliedUpgradeIds: [],
      modificationLevels: {},
      modSelectSectorsUsed: [],
      unlockedAbilityIds: [],
      abilitySelectSectorsUsed: [],
      playerLevel: 0,
      playerXp: 0,
      rewardedTacticalMissions: [],
      savedShipAssembly: undefined,
      equippedMissileId: undefined,
      upgradedShipPartCategories: [],
      shopMissionsBySector: this.createInitialShopMissions(),
      runId: this.generateRunId(),
      totalShipBuilderTime: 0,
      trackedFirstModification: false,
      trackedMission21: false,
      trackedCampaignCompleted: false,
      pendingReplayStart: wasCompleted,
      updatedAt: Date.now(),
    };
    this.saveToStorage();
    void this.flushVkStorageSync();
    this.notifyModificationsUpdated();
  }

  public getRunId(): string {
    if (!this.saveData.runId) {
      this.saveData.runId = this.generateRunId();
      this.saveToStorage();
    }
    return this.saveData.runId;
  }

  public getTotalShipBuilderTime(): number {
    return this.saveData.totalShipBuilderTime ?? 0;
  }

  public addShipBuilderTime(elapsedSeconds: number): number {
    if (elapsedSeconds > 0 && Number.isFinite(elapsedSeconds)) {
      this.saveData.totalShipBuilderTime = (this.saveData.totalShipBuilderTime ?? 0) + elapsedSeconds;
      this.saveToStorage();
    }
    return this.saveData.totalShipBuilderTime ?? 0;
  }

  public markFirstModificationReached(): boolean {
    if (this.saveData.trackedFirstModification) return false;
    this.saveData.trackedFirstModification = true;
    this.saveToStorage();
    return true;
  }

  public markMission21Reached(): boolean {
    if (this.saveData.trackedMission21) return false;
    this.saveData.trackedMission21 = true;
    this.saveToStorage();
    return true;
  }

  public markCampaignCompleted(): boolean {
    if (this.saveData.trackedCampaignCompleted) return false;
    this.saveData.trackedCampaignCompleted = true;
    this.saveToStorage();
    return true;
  }

  public consumePendingReplayStart(): string | null {
    if (!this.saveData.pendingReplayStart) return null;
    this.saveData.pendingReplayStart = false;
    const newRunId = this.getRunId();
    this.saveToStorage();
    return newRunId;
  }

  /**
   * Установка произвольной миссии (для тестов или выбора)
   */
  public setMission(sector: number, mission: number): void {
    this.saveData.currentSector = Math.max(1, Math.min(3, sector));
    this.saveData.currentMission = Math.max(1, Math.min(5, mission));
    if (this.saveData.state === 'completed' && (sector < 3 || mission < 5)) {
      this.saveData.state = 'in_progress';
    }
    this.saveToStorage();
  }

  /**
   * Количество завершенных миссий
   */
  public getCompletedCount(): number {
    return this.saveData.completedMissions.length;
  }
}

export const campaignManager = CampaignManager.getInstance();
