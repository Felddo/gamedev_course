import './style.css';
import './game/shop/shop.css';
import { createGame } from './game/config';
import { soundFx } from './game/audio';
import { GameScene } from './game/GameScene';
import { ShipBuilderModal, CustomShipAssembly } from './game/shipBuilder/ShipBuilderModal';
import { shipModificationModal } from './game/modifications/ShipModificationModal';
import { modsHudController } from './game/modifications/ModsHudController';
import { shopModal } from './game/shop/ShopModal';
import { campaignManager } from './game/campaign/CampaignManager';
import { CampaignMission, ScrapVictoryBreakdown } from './game/campaign/types';
import { VirtualJoystick } from './game/VirtualJoystick';
import { track, trackPageView } from './analytics';
import { closeVkApp, initVkBridge, isVkEmbedded } from './game/vkBridge';
import menuBgUrl from './assets/menu_bg.jpg';
import {
  isMobileOrTabletDevice,
  isPortraitOrientation,
  isIPhoneDevice,
  isIosDevice,
  updateDeviceClasses,
} from './game/deviceUtils';

// Применение классов устройства к body
updateDeviceClasses();
window.addEventListener('touchstart', () => {
  updateDeviceClasses();
  checkOrientation();
}, { once: true });

let phaserGame: Phaser.Game | null = null;
let isGameStarted = false;
let isGamePaused = false;
let wasPausedByOrientation = false;

// Голографический конструктор корабля (Ship Builder)
const shipBuilderModal = new ShipBuilderModal();

// Сенсорный джойстик для мобильных устройств
const virtualJoystick = new VirtualJoystick((x, y) => {
  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene') as GameScene;
    if (scene) {
      scene.setJoystickVector(x, y);
    }
  }
});

// DOM Elements
const mainMenu = document.getElementById('main-menu') as HTMLElement;
const gameContainer = document.getElementById('game') as HTMLElement;

// Установка фона главного экрана menu_bg.jpg
if (mainMenu) {
  mainMenu.style.backgroundImage = `
    linear-gradient(
      90deg,
      rgba(2, 6, 12, 0.88) 0%,
      rgba(2, 6, 12, 0.65) 30%,
      rgba(2, 6, 12, 0.25) 60%,
      rgba(2, 6, 12, 0.10) 80%,
      rgba(2, 6, 12, 0.35) 100%
    ),
    url("${menuBgUrl}")
  `;
  mainMenu.style.backgroundSize = 'cover';
  mainMenu.style.backgroundPosition = 'center center';
  mainMenu.style.backgroundRepeat = 'no-repeat';
}

const btnStart = document.getElementById('btn-start') as HTMLButtonElement;
const btnStartTitle = document.getElementById('btn-start-title') as HTMLElement;
const btnStartSub = document.getElementById('btn-start-sub') as HTMLElement;
const menuCampaignStatus = document.getElementById('menu-campaign-status') as HTMLElement;
const btnSettings = document.getElementById('btn-settings') as HTMLButtonElement;
const btnResetProgress = document.getElementById('btn-reset-progress') as HTMLButtonElement;
const btnExit = document.getElementById('btn-exit') as HTMLButtonElement;

// Pause Modal Elements
const modalPause = document.getElementById('modal-pause') as HTMLElement;
const btnPauseResume = document.getElementById('btn-pause-resume') as HTMLButtonElement;
const btnPauseSettings = document.getElementById('btn-pause-settings') as HTMLButtonElement;
const btnPauseReset = document.getElementById('btn-pause-reset') as HTMLButtonElement;
const btnPauseMenu = document.getElementById('btn-pause-menu') as HTMLButtonElement;
const btnPauseExit = document.getElementById('btn-pause-exit') as HTMLButtonElement;
const pauseVolumeSlider = document.getElementById('pause-volume-slider') as HTMLInputElement;
const pauseVolumeVal = document.getElementById('pause-volume-val') as HTMLElement;

// Modal Elements
const modalSettings = document.getElementById('modal-settings') as HTMLElement;
const modalSettingsCloseBtn = document.getElementById('modal-settings-close-btn') as HTMLButtonElement;
const modalSettingsX = document.getElementById('modal-settings-x') as HTMLButtonElement;
const toggleAudioBtn = document.getElementById('toggle-audio-btn') as HTMLButtonElement;
const toggleFullscreenBtn = document.getElementById('toggle-fullscreen-btn') as HTMLButtonElement;
const btnMenuFullscreen = document.getElementById('btn-menu-fullscreen') as HTMLButtonElement;
const btnPauseFullscreen = document.getElementById('btn-pause-fullscreen') as HTMLButtonElement | null;
const pauseFsBtnText = document.getElementById('pause-fs-btn-text') as HTMLElement | null;
const menuFullscreenNotice = document.getElementById('menu-fullscreen-notice') as HTMLElement;
const noticeTag = document.getElementById('notice-tag') as HTMLElement;
const noticeDesc = document.getElementById('notice-desc') as HTMLElement;
const menuFsBtnText = document.getElementById('menu-fs-btn-text') as HTMLElement;

const modalExit = document.getElementById('modal-exit') as HTMLElement;
const modalExitCancelBtn = document.getElementById('modal-exit-cancel-btn') as HTMLButtonElement;
const modalExitConfirmBtn = document.getElementById('modal-exit-confirm-btn') as HTMLButtonElement;
const modalReset = document.getElementById('modal-reset') as HTMLElement | null;
const modalResetCancelBtn = document.getElementById('modal-reset-cancel-btn') as HTMLButtonElement | null;
const modalResetConfirmBtn = document.getElementById('modal-reset-confirm-btn') as HTMLButtonElement | null;
const modalSessionEnded = document.getElementById('modal-session-ended') as HTMLElement | null;
const modalSessionReturnBtn = document.getElementById('modal-session-return-btn') as HTMLButtonElement | null;
const modalIosFullscreen = document.getElementById('modal-ios-fullscreen') as HTMLElement | null;
const modalIosFsCloseBtn = document.getElementById('modal-ios-fs-close-btn') as HTMLButtonElement | null;
const modalIosFsX = document.getElementById('modal-ios-fs-x') as HTMLButtonElement | null;

// Game Over Modal Elements
const modalGameOver = document.getElementById('modal-gameover') as HTMLElement;
const modalGoRestartBtn = document.getElementById('modal-go-restart-btn') as HTMLButtonElement;
const modalGoMenuBtn = document.getElementById('modal-go-menu-btn') as HTMLButtonElement;
const goTime = document.getElementById('go-time') as HTMLElement;
const goKills = document.getElementById('go-kills') as HTMLElement;
const goScore = document.getElementById('go-score') as HTMLElement;

// Mission Complete Modal Elements
const modalMissionComplete = document.getElementById('modal-mission-complete') as HTMLElement;
const mcTitle = document.getElementById('mc-title') as HTMLElement;
const mcSubtitle = document.getElementById('mc-subtitle') as HTMLElement | null;
const mcTime = document.getElementById('mc-time') as HTMLElement;
const mcKills = document.getElementById('mc-kills') as HTMLElement;
const mcScore = document.getElementById('mc-score') as HTMLElement | null;
const mcUnlockBanner = document.getElementById('mc-unlock-banner') as HTMLElement | null;
const mcUnlockText = document.getElementById('mc-unlock-text') as HTMLElement | null;
const mcUnlockIcon = document.getElementById('mc-unlock-icon') as HTMLElement | null;
const btnMcNext = document.getElementById('btn-mc-next') as HTMLButtonElement;
const btnMcNextText = document.getElementById('btn-mc-next-text') as HTMLElement;
const btnMcMenu = document.getElementById('btn-mc-menu') as HTMLButtonElement;

// Campaign Complete Modal Elements
const modalCampaignComplete = document.getElementById('modal-campaign-complete') as HTMLElement;
const ccTotalScore = document.getElementById('cc-total-score') as HTMLElement;
const ccTotalScrap = document.getElementById('cc-total-scrap') as HTMLElement;
const btnCcMenu = document.getElementById('btn-cc-menu') as HTMLButtonElement;
const btnCcRestart = document.getElementById('btn-cc-restart') as HTMLButtonElement;

// Scrap Currency UI Elements
const menuScrapBalance = document.getElementById('menu-scrap-balance') as HTMLElement;
const mcScrapTotal = document.getElementById('mc-scrap-total') as HTMLElement;
const mcScrapBalance = document.getElementById('mc-scrap-balance') as HTMLElement;

// HUD 3-х круговых слотов способностей (SHIFT, Q, E)
const dashHud = document.getElementById('dash-hud') as HTMLElement;
const abilitySlotEls = [0, 1, 2].map((i) => ({
  slot: document.getElementById(`ability-slot-${i}`) as HTMLElement | null,
  btn: document.getElementById(`ability-btn-${i}`) as HTMLButtonElement | null,
  icon: document.getElementById(`ability-icon-${i}`) as HTMLElement | null,
  timer: document.getElementById(`ability-timer-${i}`) as HTMLElement | null,
  lastAbilityId: '' as string,
  wasReady: false,
  lastFill: '',
  lastTimerText: '',
  lastIsActive: false,
  lastIsCooling: false,
  lastAccent: '',
  lastTitle: '',
}));

// Виньетка урона, тревога босса и шторка переходов между экранами
const damageVignette = document.getElementById('damage-vignette') as HTMLElement | null;
const screenTransitionEl = document.getElementById('screen-transition') as HTMLElement | null;
const sectorLoadingOverlay = document.getElementById('sector-loading-overlay') as HTMLElement | null;
const bossAlertBanner = document.getElementById('boss-alert-banner') as HTMLElement | null;
let damageFlashTimer: number | null = null;
let bossAlertTimer: number | null = null;
let missionVictoryModalTimer: number | null = null;

function showSectorLoadingOverlay(): void {
  sectorLoadingOverlay?.classList.remove('hidden');
}

function hideSectorLoadingOverlay(): void {
  sectorLoadingOverlay?.classList.add('hidden');
}

function resetDamageVignette(): void {
  if (damageFlashTimer !== null) {
    window.clearTimeout(damageFlashTimer);
    damageFlashTimer = null;
  }
  if (damageVignette) {
    damageVignette.classList.remove('flash', 'low-hp');
  }
}

function hideBossAlertBanner(): void {
  if (bossAlertTimer !== null) {
    window.clearTimeout(bossAlertTimer);
    bossAlertTimer = null;
  }
  bossAlertBanner?.classList.add('hidden');
}

function playScreenTransition(midAction: () => void): void {
  if (!screenTransitionEl) {
    midAction();
    return;
  }
  screenTransitionEl.classList.add('active');
  window.setTimeout(() => {
    midAction();
    window.requestAnimationFrame(() => {
      screenTransitionEl.classList.remove('active');
    });
  }, 190);
}

function animateCountUp(
  el: HTMLElement | null,
  targetValue: number,
  prefix = '',
  suffix = '',
  durationMs = 680,
): void {
  if (!el) return;
  const finalVal = Math.max(0, Math.round(targetValue));
  if (finalVal === 0) {
    el.textContent = `${prefix}0${suffix}`;
    return;
  }
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);
    const cur = Math.round(finalVal * eased);
    el.textContent = `${prefix}${cur}${suffix}`;
    if (t < 1) {
      window.requestAnimationFrame(step);
    } else {
      el.textContent = `${prefix}${finalVal}${suffix}`;
    }
  };
  window.requestAnimationFrame(step);
}

window.addEventListener('player-damaged', () => {
  if (!damageVignette) return;
  damageVignette.classList.remove('flash');
  void damageVignette.offsetWidth;
  damageVignette.classList.add('flash');
  if (damageFlashTimer !== null) window.clearTimeout(damageFlashTimer);
  damageFlashTimer = window.setTimeout(() => {
    damageVignette.classList.remove('flash');
    damageFlashTimer = null;
  }, 260);
});

window.addEventListener('player-low-hp', ((e: CustomEvent<{ isLow?: boolean }>) => {
  const isLow = Boolean(e.detail?.isLow);
  damageVignette?.classList.toggle('low-hp', isLow);
  helmetHudOverlay?.classList.toggle('low-hp', isLow);
}) as EventListener);

window.addEventListener('boss-spawned-alert', (() => {
  if (!bossAlertBanner) return;
  bossAlertBanner.classList.add('hidden');
  void bossAlertBanner.offsetWidth;
  bossAlertBanner.classList.remove('hidden');
  if (bossAlertTimer !== null) window.clearTimeout(bossAlertTimer);
  bossAlertTimer = window.setTimeout(() => {
    bossAlertBanner.classList.add('hidden');
    bossAlertTimer = null;
  }, 2150);
}) as EventListener);

const LOCKED_SLOT_ICON_SVG = `
  <svg class="ability-lock-svg" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="9" y="16" width="18" height="13" rx="2.5" fill="#0f172a" stroke="#475569" stroke-width="1.8"/>
    <path d="M13 16 V12 C13 9 15.2 7 18 7 C20.8 7 23 9 23 12 V16" stroke="#64748b" stroke-width="2" stroke-linecap="round"/>
    <circle cx="18" cy="22" r="2" fill="#64748b"/>
  </svg>
`;

// Top-center Esc Pause Button & Helmet Visor Overlay Elements
const topEscBtn = document.getElementById('btn-top-esc') as HTMLButtonElement;
const helmetHudOverlay = document.getElementById('helmet-hud-overlay') as HTMLElement | null;
const combatVisorHud = document.getElementById('combat-visor-hud') as HTMLElement | null;
const orientationWarning = document.getElementById('orientation-warning') as HTMLElement | null;

function setCombatHudChromeVisible(visible: boolean): void {
  dashHud?.classList.toggle('hidden', !visible);
  modsHudController.setVisible(visible);
  topEscBtn?.classList.toggle('hidden', !visible);
  helmetHudOverlay?.classList.toggle('hidden', !visible);
  if (!visible) {
    combatVisorHud?.classList.add('hidden');
    helmetHudOverlay?.classList.remove('low-hp');
  }
}

export function updateJoystickVisibility(): void {
  if (!virtualJoystick) return;
  const inCombat =
    isGameStarted &&
    !isGamePaused &&
    mainMenu.classList.contains('hidden') &&
    (modalPause ? modalPause.classList.contains('hidden') : true) &&
    (modalSettings ? modalSettings.classList.contains('hidden') : true) &&
    (modalIosFullscreen ? modalIosFullscreen.classList.contains('hidden') : true) &&
    (modalExit ? modalExit.classList.contains('hidden') : true) &&
    (modalReset ? modalReset.classList.contains('hidden') : true) &&
    (modalSessionEnded ? modalSessionEnded.classList.contains('hidden') : true) &&
    (modalGameOver ? modalGameOver.classList.contains('hidden') : true) &&
    (modalMissionComplete ? modalMissionComplete.classList.contains('hidden') : true) &&
    (modalCampaignComplete ? modalCampaignComplete.classList.contains('hidden') : true) &&
    !shipBuilderModal.isOpen() &&
    !shipModificationModal.isOpen() &&
    !shopModal.isOpen();

  const shouldShow = isMobileOrTabletDevice() && inCombat && !isPortraitOrientation();
  virtualJoystick.setVisible(shouldShow);
}

export function checkOrientation(): void {
  // Только на мобильных устройствах
  if (!isMobileOrTabletDevice()) {
    if (orientationWarning) orientationWarning.classList.add('hidden');
    wasPausedByOrientation = false;
    return;
  }

  const isPortrait = isPortraitOrientation();

  if (isPortrait) {
    if (orientationWarning) orientationWarning.classList.remove('hidden');
    if (!wasPausedByOrientation) {
      wasPausedByOrientation = true;
      if (isGameStarted && phaserGame) {
        const scene = phaserGame.scene.getScene('GameScene') as GameScene;
        if (scene && scene.scene.isActive() && !scene.scene.isPaused()) {
          phaserGame.scene.pause('GameScene');
        }
        sleepPhaserLoopIfIdle();
      }
      virtualJoystick.setVisible(false);
    }
  } else {
    if (orientationWarning) orientationWarning.classList.add('hidden');
    if (wasPausedByOrientation) {
      wasPausedByOrientation = false;
      if (
        isGameStarted &&
        !isGamePaused &&
        !shopModal.isOpen() &&
        !shipModificationModal.isOpen() &&
        !shipBuilderModal.isOpen() &&
        (!modalPause || modalPause.classList.contains('hidden'))
      ) {
        if (phaserGame) {
          const scene = phaserGame.scene.getScene('GameScene') as GameScene;
          if (scene && scene.scene.isPaused()) {
            phaserGame.scene.resume('GameScene');
          }
          wakePhaserLoop();
        }
      }
    }
    updateJoystickVisibility();
    if (isGameStarted && phaserGame?.loop?.running) {
      phaserGame.scale.refresh();
    }
  }
}

// Мгновенная проверка ориентации при входе в игру
checkOrientation();

const missionObjectiveBanner = document.getElementById('mission-objective-banner') as HTMLElement | null;
const missionObjBadge = document.getElementById('mission-obj-badge') as HTMLElement | null;
const missionObjTitle = document.getElementById('mission-obj-title') as HTMLElement | null;
const missionObjSubtitle = document.getElementById('mission-obj-subtitle') as HTMLElement | null;
let missionBannerTimeout: number | null = null;

function showPhaseAnnouncement(_phaseNumber?: number, _title?: string, _subtitle?: string): void {
  const mission = campaignManager.getCurrentMission();
  if (!missionObjectiveBanner || !mission) return;

  if (missionBannerTimeout !== null) {
    window.clearTimeout(missionBannerTimeout);
    missionBannerTimeout = null;
  }

  const totalEnemies =
    mission.targetKills ??
    Math.round((15 + ((mission.sector - 1) * 5 + (mission.mission - 1)) * 5) * 1.5);

  if (missionObjBadge) {
    missionObjBadge.textContent = `УРОВЕНЬ ${mission.id}`;
  }
  if (missionObjTitle) {
    missionObjTitle.textContent = 'УНИЧТОЖИТЬ ВРАГОВ';
  }
  if (missionObjSubtitle) {
    const bossNote = mission.isBoss ? ' (+БОСС)' : '';
    missionObjSubtitle.innerHTML = `ЦЕЛЬ: <span class="mission-obj-count">${totalEnemies}</span>${bossNote}`;
  }

  missionObjectiveBanner.classList.remove('hidden', 'animate-pulse');
  // Перезапуск голографической анимации появления
  void missionObjectiveBanner.offsetWidth;
  missionObjectiveBanner.classList.add('animate-pulse');

  missionBannerTimeout = window.setTimeout(() => {
    hidePhaseAnnouncement();
  }, 6000);
}

function hidePhaseAnnouncement(): void {
  if (missionBannerTimeout !== null) {
    window.clearTimeout(missionBannerTimeout);
    missionBannerTimeout = null;
  }
  if (missionObjectiveBanner) {
    missionObjectiveBanner.classList.add('hidden');
    missionObjectiveBanner.classList.remove('animate-pulse');
  }
}

/**
 * Инициализация звуковых эффектов при наведении на голографические кнопки
 */
function attachAudioHover(button: HTMLElement): void {
  button.addEventListener('mouseenter', () => {
    soundFx.playUiHover();
  });
}

[
  btnStart,
  btnSettings,
  btnResetProgress,
  btnExit,
  btnPauseResume,
  btnPauseSettings,
  btnPauseReset,
  btnPauseMenu,
  btnPauseExit,
  toggleAudioBtn,
  toggleFullscreenBtn,
  btnMenuFullscreen,
  modalSettingsCloseBtn,
  modalSettingsX,
  modalExitCancelBtn,
  modalExitConfirmBtn,
  modalResetCancelBtn,
  modalResetConfirmBtn,
  modalSessionReturnBtn,
  modalGoRestartBtn,
  modalGoMenuBtn,
  btnMcNext,
  btnMcMenu,
  btnCcMenu,
  btnCcRestart,
  ...abilitySlotEls.map((s) => s.btn),
].forEach((btn) => {
  if (btn) attachAudioHover(btn);
});

/**
 * Поставить игру на тактическую паузу (Escape)
 */
function shouldKeepPhaserLoopAsleep(): boolean {
  if (!isGameStarted || !mainMenu.classList.contains('hidden')) return true;
  if (isGamePaused || wasPausedByOrientation) return true;
  if (shipBuilderModal.isOpen() || shipModificationModal.isOpen() || shopModal.isOpen()) return true;
  if (modalPause && !modalPause.classList.contains('hidden')) return true;
  if (modalGameOver && !modalGameOver.classList.contains('hidden')) return true;
  if (modalMissionComplete && !modalMissionComplete.classList.contains('hidden')) return true;
  if (modalCampaignComplete && !modalCampaignComplete.classList.contains('hidden')) return true;
  return false;
}

function wakePhaserLoop(): void {
  if (phaserGame?.loop?.started && !phaserGame.loop.running) {
    phaserGame.loop.resetDelta();
    phaserGame.loop.wake();
  }
}

function sleepPhaserLoopIfIdle(deferUntilPostRender = false): void {
  if (!phaserGame?.loop?.running) return;
  const scene = phaserGame.scene.getScene('GameScene') as GameScene | undefined;
  if (scene && typeof scene.isReady === 'function' && !scene.isReady()) {
    return;
  }
  if (deferUntilPostRender) {
    phaserGame.events.once('postrender', () => {
      if (phaserGame?.loop?.running && shouldKeepPhaserLoopAsleep()) {
        phaserGame.loop.sleep();
      }
    });
    return;
  }
  phaserGame.loop.sleep();
}

function pauseGame(): void {
  if (!isGameStarted || !mainMenu.classList.contains('hidden')) return;
  if (sectorLoadingOverlay && !sectorLoadingOverlay.classList.contains('hidden')) return;
  if (modalGameOver && !modalGameOver.classList.contains('hidden')) return;
  if (!modalPause.classList.contains('hidden')) return;

  isGamePaused = true;
  soundFx.playUiClick();
  modalPause.classList.remove('hidden');
  updateJoystickVisibility();

  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene');
    if (scene && scene.scene.isActive() && !scene.scene.isPaused()) {
      phaserGame.scene.pause('GameScene');
    }
    sleepPhaserLoopIfIdle();
  }
}

/**
 * Снять игру с паузы и продолжить бой
 */
function resumeGame(): void {
  isGamePaused = false;
  soundFx.playUiClick();
  modsHudController.closeTooltip();
  modalPause.classList.add('hidden');
  modalSettings.classList.add('hidden');
  modalExit.classList.add('hidden');
  updateJoystickVisibility();

  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene');
    if (scene && scene.scene.isPaused()) {
      phaserGame.scene.resume('GameScene');
    }
    wakePhaserLoop();
  }
}

function resetCampaignAndShipToDefault(): void {
  campaignManager.resetCampaign();
  shipBuilderModal.resetToDefaultShip();

  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene') as GameScene | undefined;
    if (scene) {
      scene.activeShipAssembly = null;
    }
  }
}

/**
 * Запуск игры: игра замирает, корабль исчезает и появляется зеленое
 * голографическое окно с возможностью сделать свой корабль
 */
function launchGame(): void {
  soundFx.playUiClick();

  playScreenTransition(() => {
    if (campaignManager.isCampaignCompleted()) {
      resetCampaignAndShipToDefault();
    }
    updateMenuCampaignInfo();
    resetDamageVignette();
    hideBossAlertBanner();

    // Плавное скрытие главного меню и отображение игрового холста
    mainMenu.classList.add('hidden');
    gameContainer?.classList.remove('hidden');
    setCombatHudChromeVisible(false);
    modalPause?.classList.add('hidden');
    hideMissionComplete();
    hideCampaignComplete();
    isGamePaused = true;
    isGameStarted = true;
    updateJoystickVisibility();
    checkOrientation();

    hidePhaseAnnouncement();

    if (phaserGame) {
      wakePhaserLoop();
      try {
        phaserGame.scale.refresh();
        const scene = phaserGame.scene.getScene('GameScene') as GameScene;
        if (scene) {
          scene.pauseCombatSessionForBuilder(campaignManager.getCurrentMission());
        }
      } catch (err) {
        console.warn('GameScene еще инициализируется, фоновая пауза пропущена:', err);
      }
    }

    // Появление голографического зеленого окна конструктора корабля
    shipBuilderModal.open();
    trackPageView('app://ship-builder', 'Конструктор корабля');

    // Обновление размеров полноэкранного холста (если цикл не усыплён)
    window.requestAnimationFrame(() => {
      if (phaserGame?.loop?.running) {
        phaserGame.scale.refresh();
      }
    });
  });
}

function trackCombatStartAnalytics(mission: CampaignMission): void {
  trackPageView(`app://mission/${mission.id}`, `Миссия ${mission.id}`);
  const replayRunId = campaignManager.consumePendingReplayStart();
  if (replayRunId) {
    track('campaign_replay_started', {
      run_id: replayRunId,
    });
  }

  if (mission.id === '2-1' && campaignManager.markMission21Reached()) {
    track('mission_2_1_reached', {
      run_id: campaignManager.getRunId(),
      mission_id: '2-1',
    });
  }
}

/**
 * Прямой запуск следующей миссии без открытия конструктора корабля
 * (используется после получения модификаций на контрольных уровнях)
 */
function launchDirectCombat(nextMission: CampaignMission): void {
  isGamePaused = false;
  isGameStarted = true;
  mainMenu.classList.add('hidden');
  gameContainer?.classList.remove('hidden');
  setCombatHudChromeVisible(true);
  modalPause?.classList.add('hidden');
  hideMissionComplete();
  hideCampaignComplete();
  hideGameOver();
  updateJoystickVisibility();
  checkOrientation();

  let combatStartedNow = true;
  if (phaserGame) {
    if (phaserGame.loop?.started && !phaserGame.loop.running) {
      phaserGame.loop.wake();
    }
    const scene = phaserGame.scene.getScene('GameScene') as GameScene;
    if (scene) {
      if (scene.scene.isPaused()) {
        phaserGame.scene.resume('GameScene');
      }
      if (!scene.activeShipAssembly) {
        const savedAssembly = shipBuilderModal.getShipAssembly();
        if (savedAssembly.modules.length > 0) {
          scene.activeShipAssembly = savedAssembly;
        }
      }
      combatStartedNow = scene.startCombatSession(nextMission);
    }
  }

  if (combatStartedNow) {
    hideSectorLoadingOverlay();
    trackCombatStartAnalytics(nextMission);

    showPhaseAnnouncement(
      1,
      nextMission.title,
      `${nextMission.subtitle} // ${nextMission.briefing}`,
    );
  } else {
    showSectorLoadingOverlay();
  }

  window.requestAnimationFrame(() => {
    phaserGame?.scale.refresh();
  });
}

/**
 * Переход из конструктора в боевой режим при нажатии "В БОЙ // ЗАПУСК":
 * Появляется корабль игрока, игра снимается с паузы, отображается HUD и Фаза 1
 */
function startCombatFromBuilder(assembly?: CustomShipAssembly): void {
  soundFx.playUiClick();
  shipBuilderModal.close();

  isGamePaused = false;
  setCombatHudChromeVisible(true);
  updateJoystickVisibility();
  checkOrientation();

  const activeMission = campaignManager.getCurrentMission();
  let combatStartedNow = true;

  if (phaserGame) {
    if (phaserGame.loop?.started && !phaserGame.loop.running) {
      phaserGame.loop.wake();
    }
    const scene = phaserGame.scene.getScene('GameScene') as GameScene;
    if (scene) {
      combatStartedNow = scene.resumeCombatSessionFromBuilder(assembly, activeMission);
    }
  }

  if (combatStartedNow) {
    hideSectorLoadingOverlay();
    trackCombatStartAnalytics(activeMission);
    // Отображение голограммы миссии
    showPhaseAnnouncement(
      1,
      activeMission.title,
      `${activeMission.subtitle} // ${activeMission.briefing}`,
    );
  } else {
    showSectorLoadingOverlay();
  }

  window.requestAnimationFrame(() => {
    phaserGame?.scale.refresh();
  });
}

window.addEventListener('game-scene-combat-ready', () => {
  hideSectorLoadingOverlay();
  if (!isGameStarted || !mainMenu.classList.contains('hidden')) return;
  const activeMission = campaignManager.getCurrentMission();
  trackCombatStartAnalytics(activeMission);
  showPhaseAnnouncement(
    1,
    activeMission.title,
    `${activeMission.subtitle} // ${activeMission.briefing}`,
  );
  updateJoystickVisibility();
  window.requestAnimationFrame(() => {
    phaserGame?.scale.refresh();
  });
});

// Привязка коллбэков конструктора корабля
shipBuilderModal.onLaunch = (assembly: CustomShipAssembly) => {
  startCombatFromBuilder(assembly);
};

shipBuilderModal.onReturnToMenu = () => {
  returnToMainMenu();
};

shipBuilderModal.onToggleFullscreen = () => {
  void handleToggleFullscreen();
};

/**
 * Возврат в главное меню с отображением menu_bg.jpg и кнопок управления
 */
function returnToMainMenu(afterTransition?: () => void): void {
  if (missionVictoryModalTimer !== null) {
    window.clearTimeout(missionVictoryModalTimer);
    missionVictoryModalTimer = null;
  }
  playScreenTransition(() => {
    resetDamageVignette();
    hideBossAlertBanner();
    hideSectorLoadingOverlay();
    shopModal.close();
    shipModificationModal.close();
    shipBuilderModal.close();
    hideGameOver();
    hideMissionComplete();
    hideCampaignComplete();
    hidePhaseAnnouncement();
    modalPause?.classList.add('hidden');
    modalSettings?.classList.add('hidden');
    modalExit?.classList.add('hidden');
    modalReset?.classList.add('hidden');
    modalSessionEnded?.classList.add('hidden');
    isGamePaused = false;
    isGameStarted = false;
    updateJoystickVisibility();
    checkOrientation();

    updateMenuCampaignInfo();
    trackPageView('app://main-menu', 'Главное меню');

    setCombatHudChromeVisible(false);
    gameContainer?.classList.add('hidden');
    mainMenu.classList.remove('hidden');

    if (phaserGame) {
      const scene = phaserGame.scene.getScene('GameScene') as GameScene;
      if (scene) {
        if (scene.scene.isPaused()) {
          phaserGame.scene.resume('GameScene');
        }
        scene.enterMenuMode();
      }
    }
    campaignManager.restoreLevelStateOnRetry();
    campaignManager.clearLevelSnapshot();
    updateMenuCampaignInfo();

    afterTransition?.();
  });
}

window.addEventListener('return-to-menu', () => {
  returnToMainMenu();
});

window.addEventListener('resize', () => {
  updateDeviceClasses();
  if (phaserGame && isGameStarted) {
    phaserGame.scale.refresh();
  }
  checkOrientation();
  updateJoystickVisibility();
});

window.addEventListener('orientationchange', () => {
  updateDeviceClasses();
  checkOrientation();
  setTimeout(() => {
    updateDeviceClasses();
    if (phaserGame && isGameStarted) {
      phaserGame.scale.refresh();
    }
    checkOrientation();
    updateJoystickVisibility();
  }, 150);
});

window.visualViewport?.addEventListener('resize', () => {
  updateDeviceClasses();
  if (phaserGame && isGameStarted) {
    phaserGame.scale.refresh();
  }
  checkOrientation();
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    updateDeviceClasses();
    checkOrientation();
  });
} else {
  updateDeviceClasses();
  checkOrientation();
}

// Кнопка "Начать игру"
btnStart?.addEventListener('click', () => {
  launchGame();
});

// Кнопка "Настройки"
function openSettings(): void {
  soundFx.playUiClick();
  modalSettings.classList.remove('hidden');
  updateJoystickVisibility();
}

function closeSettings(): void {
  soundFx.playUiClick();
  modalSettings.classList.add('hidden');
  updateJoystickVisibility();
}

btnSettings?.addEventListener('click', openSettings);
modalSettingsCloseBtn?.addEventListener('click', closeSettings);
modalSettingsX?.addEventListener('click', closeSettings);

// Регулировка громкости и синхронизация со слайдером
function updateVolumeSliderUI(val: number): void {
  if (pauseVolumeSlider) {
    pauseVolumeSlider.value = val.toString();
    pauseVolumeSlider.style.setProperty('--slider-fill', `${val}%`);
  }
  if (pauseVolumeVal) {
    pauseVolumeVal.textContent = val === 0 ? '0% (ВЫКЛ)' : `${val}%`;
  }

  const waves = document.querySelectorAll<SVGElement>('.vol-wave');
  waves.forEach((w) => {
    w.style.opacity = val === 0 ? '0.2' : val < 50 ? '0.5' : '1';
  });

  const indicator = toggleAudioBtn?.querySelector('.toggle-text');
  if (val === 0 || soundFx.isMuted()) {
    toggleAudioBtn?.classList.remove('active');
    if (indicator) indicator.textContent = 'ВЫКЛ [OFF]';
  } else {
    toggleAudioBtn?.classList.add('active');
    if (indicator) indicator.textContent = 'ВКЛ [ON]';
  }
}

let lastSliderAudioTime = 0;
pauseVolumeSlider?.addEventListener('input', () => {
  const val = parseInt(pauseVolumeSlider.value, 10);
  soundFx.setVolume(val / 100);
  updateVolumeSliderUI(val);

  const now = Date.now();
  if (now - lastSliderAudioTime > 80) {
    soundFx.playUiHover();
    lastSliderAudioTime = now;
  }
});

pauseVolumeSlider?.addEventListener('change', () => {
  soundFx.playUiClick();
});

// Инициализация громкости (по умолчанию 100%)
updateVolumeSliderUI(100);

// Кнопки меню паузы
btnPauseResume?.addEventListener('click', resumeGame);
btnPauseSettings?.addEventListener('click', openSettings);

function openResetConfirm(): void {
  soundFx.playUiClick();
  modalReset?.classList.remove('hidden');
  updateJoystickVisibility();
}

function closeResetConfirm(): void {
  soundFx.playUiClick();
  modalReset?.classList.add('hidden');
  updateJoystickVisibility();
}

function confirmResetProgress(): void {
  soundFx.playUiClick();
  modalReset?.classList.add('hidden');
  resetCampaignAndShipToDefault();
  updateMenuCampaignInfo();
  modalPause?.classList.add('hidden');
  returnToMainMenu();
}

btnResetProgress?.addEventListener('click', openResetConfirm);
btnPauseReset?.addEventListener('click', openResetConfirm);
modalResetCancelBtn?.addEventListener('click', closeResetConfirm);
modalResetConfirmBtn?.addEventListener('click', confirmResetProgress);
modalReset?.addEventListener('click', (e) => {
  if (e.target === modalReset) closeResetConfirm();
});

btnPauseMenu?.addEventListener('click', () => {
  soundFx.playUiClick();
  returnToMainMenu();
});

btnPauseExit?.addEventListener('click', openExit);

// Переключатель звука в настройках
toggleAudioBtn?.addEventListener('click', () => {
  const isMuted = soundFx.toggleMute();
  soundFx.playUiClick();

  const indicator = toggleAudioBtn.querySelector('.toggle-text');
  if (isMuted) {
    toggleAudioBtn.classList.remove('active');
    if (indicator) indicator.textContent = 'ВЫКЛ [OFF]';
    updateVolumeSliderUI(0);
  } else {
    toggleAudioBtn.classList.add('active');
    if (indicator) indicator.textContent = 'ВКЛ [ON]';
    const vol = Math.round(soundFx.getVolume() * 100);
    updateVolumeSliderUI(vol > 0 ? vol : 100);
  }
});

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  mozFullScreenEnabled?: boolean;
  msFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

type StandaloneNavigator = Navigator & {
  standalone?: boolean;
};

function getFullscreenElement(): Element | null {
  const doc = document as FullscreenDocument;
  return (
    doc.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.mozFullScreenElement ||
    doc.msFullscreenElement ||
    null
  );
}

function isStandaloneMode(): boolean {
  const nav = window.navigator as StandaloneNavigator;
  if (nav.standalone === true) return true;
  if (window.matchMedia) {
    return window.matchMedia('(display-mode: standalone)').matches;
  }
  return false;
}

function isFullscreenApiSupported(): boolean {
  const doc = document as FullscreenDocument;
  const el = document.documentElement as FullscreenElement;
  const hasRequestMethod = Boolean(
    el.requestFullscreen ||
      el.webkitRequestFullscreen ||
      el.mozRequestFullScreen ||
      el.msRequestFullscreen,
  );
  if (!hasRequestMethod) return false;

  // На iPhone Safari полноэкранный API для HTML-элементов заблокирован системой
  if (isIPhoneDevice()) {
    return Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
  }

  return doc.fullscreenEnabled !== false && doc.webkitFullscreenEnabled !== false;
}

function openIosFullscreenModal(): void {
  soundFx.playUiClick();
  modalIosFullscreen?.classList.remove('hidden');
  updateJoystickVisibility();
}

function closeIosFullscreenModal(): void {
  soundFx.playUiClick();
  modalIosFullscreen?.classList.add('hidden');
  updateJoystickVisibility();
}

modalIosFsCloseBtn?.addEventListener('click', closeIosFullscreenModal);
modalIosFsX?.addEventListener('click', closeIosFullscreenModal);
modalIosFullscreen?.addEventListener('click', (e) => {
  if (e.target === modalIosFullscreen) closeIosFullscreenModal();
});

function isFullscreenHiddenOnPlatform(): boolean {
  return isVkEmbedded() && isIosDevice() && !isFullscreenApiSupported();
}

// Переключатель полного экрана (синхронизируется для настроек и главного меню)
function syncFullscreenUI(): void {
  const hideFullscreenUi = isFullscreenHiddenOnPlatform();
  const isNativeFs = !!getFullscreenElement();
  const isStandalone = !isNativeFs && isStandaloneMode();
  const isFs = isNativeFs || isStandalone;
  const needsIosGuide = !hideFullscreenUi && !isFs && !isFullscreenApiSupported() && isIosDevice();

  shipBuilderModal.setFullscreenState({
    isFullscreen: isFs,
    isStandalone,
    needsIosGuide,
    hidden: hideFullscreenUi,
  });

  const settingsFsRow = toggleFullscreenBtn?.closest('.modal-row') as HTMLElement | null;
  if (settingsFsRow) {
    settingsFsRow.style.display = hideFullscreenUi ? 'none' : '';
  }
  if (btnPauseFullscreen) {
    btnPauseFullscreen.style.display = hideFullscreenUi ? 'none' : '';
  }
  if (menuFullscreenNotice) {
    menuFullscreenNotice.style.display = hideFullscreenUi ? 'none' : '';
  }
  if (hideFullscreenUi) return;

  if (toggleFullscreenBtn) {
    const indicator = toggleFullscreenBtn.querySelector('.toggle-text');
    if (isFs) {
      toggleFullscreenBtn.classList.add('active');
      if (indicator) indicator.textContent = isStandalone ? 'АКТИВЕН' : 'ВЫЙТИ';
    } else if (needsIosGuide) {
      toggleFullscreenBtn.classList.remove('active');
      if (indicator) indicator.textContent = 'ИНСТРУКЦИЯ';
    } else {
      toggleFullscreenBtn.classList.remove('active');
      if (indicator) indicator.textContent = 'ЭКРАН';
    }
  }

  if (btnMenuFullscreen) {
    if (isFs) {
      btnMenuFullscreen.classList.add('active');
      if (menuFsBtnText) menuFsBtnText.innerHTML = isStandalone ? 'ПОЛНЫЙ<br>ЭКРАН' : 'ВЫЙТИ';
    } else if (needsIosGuide) {
      btnMenuFullscreen.classList.remove('active');
      if (menuFsBtnText) menuFsBtnText.innerHTML = 'КАК<br>ВКЛЮЧИТЬ';
    } else {
      btnMenuFullscreen.classList.remove('active');
      if (menuFsBtnText) menuFsBtnText.innerHTML = 'НА ВЕСЬ<br>ЭКРАН';
    }
  }

  if (btnPauseFullscreen) {
    if (isFs) {
      btnPauseFullscreen.classList.add('active');
      if (pauseFsBtnText) pauseFsBtnText.textContent = isStandalone ? 'ПОЛНЫЙ ЭКРАН' : 'ВЫЙТИ';
    } else if (needsIosGuide) {
      btnPauseFullscreen.classList.remove('active');
      if (pauseFsBtnText) pauseFsBtnText.textContent = 'КАК ВКЛЮЧИТЬ';
    } else {
      btnPauseFullscreen.classList.remove('active');
      if (pauseFsBtnText) pauseFsBtnText.textContent = 'НА ВЕСЬ ЭКРАН';
    }
  }

  if (menuFullscreenNotice) {
    if (isFs) {
      menuFullscreenNotice.classList.add('is-fullscreen');
      if (noticeTag) noticeTag.textContent = 'АКТИВЕН // FULLSCREEN';
      if (noticeDesc) noticeDesc.innerHTML = 'Полноэкранный режим<br>активирован';
    } else if (needsIosGuide) {
      menuFullscreenNotice.classList.remove('is-fullscreen');
      if (noticeTag) noticeTag.textContent = 'IPHONE // FULLSCREEN';
      if (noticeDesc) {
        noticeDesc.innerHTML = 'Для полного экрана на iPhone<br>добавьте игру на экран «Домой»';
      }
    } else {
      menuFullscreenNotice.classList.remove('is-fullscreen');
      if (noticeTag) noticeTag.textContent = 'РЕКОМЕНДАЦИЯ // DISPLAY';
      if (noticeDesc) noticeDesc.innerHTML = 'Для лучшего ощущения<br>включите полноэкранный режим';
    }
  }
}

async function requestAnyFullscreen(): Promise<boolean> {
  const el = document.documentElement as FullscreenElement;
  const req =
    el.requestFullscreen ||
    el.webkitRequestFullscreen ||
    el.mozRequestFullScreen ||
    el.msRequestFullscreen;

  if (typeof req !== 'function') return false;

  try {
    const result = req.call(el);
    if (result && typeof (result as Promise<void>).then === 'function') {
      await result;
    }
    return !!getFullscreenElement();
  } catch {
    return false;
  }
}

async function exitAnyFullscreen(): Promise<void> {
  const doc = document as FullscreenDocument;
  const exit =
    doc.exitFullscreen ||
    doc.webkitExitFullscreen ||
    doc.mozCancelFullScreen ||
    doc.msExitFullscreen;

  if (typeof exit !== 'function') return;

  try {
    const result = exit.call(doc);
    if (result && typeof (result as Promise<void>).then === 'function') {
      await result;
    }
  } catch {
    // Игнорируем ошибку выхода из полноэкранного режима
  }
}

async function handleToggleFullscreen(): Promise<void> {
  if (isFullscreenHiddenOnPlatform()) return;
  soundFx.playUiClick();

  if (getFullscreenElement()) {
    await exitAnyFullscreen();
    syncFullscreenUI();
    window.requestAnimationFrame(() => phaserGame?.scale.refresh());
    return;
  }

  if (isStandaloneMode()) {
    syncFullscreenUI();
    return;
  }

  if (isFullscreenApiSupported()) {
    const entered = await requestAnyFullscreen();
    syncFullscreenUI();
    if (entered) {
      window.requestAnimationFrame(() => phaserGame?.scale.refresh());
      return;
    }
  }

  // Fallback для iPhone Safari (где Fullscreen API для HTML заблокирован Apple)
  try {
    window.scrollTo(0, 1);
  } catch {
    // Игнорируем ошибку скролла
  }
  window.requestAnimationFrame(() => phaserGame?.scale.refresh());
  if (isIosDevice()) {
    openIosFullscreenModal();
  }
}

toggleFullscreenBtn?.addEventListener('click', () => {
  void handleToggleFullscreen();
});
btnMenuFullscreen?.addEventListener('click', () => {
  void handleToggleFullscreen();
});
btnPauseFullscreen?.addEventListener('click', () => {
  void handleToggleFullscreen();
});
document.addEventListener('fullscreenchange', syncFullscreenUI);
document.addEventListener('webkitfullscreenchange', syncFullscreenUI);
document.addEventListener('mozfullscreenchange', syncFullscreenUI);
document.addEventListener('MSFullscreenChange', syncFullscreenUI);

// Начальная синхронизация состояния
syncFullscreenUI();

// Кнопка "Выход"
function openExit(): void {
  soundFx.playUiClick();
  modalExit.classList.remove('hidden');
  updateJoystickVisibility();
}

function closeExit(): void {
  soundFx.playUiClick();
  modalExit.classList.add('hidden');
  updateJoystickVisibility();
}

btnExit?.addEventListener('click', openExit);
modalExitCancelBtn?.addEventListener('click', closeExit);

modalExitConfirmBtn?.addEventListener('click', () => {
  soundFx.playUiClick();
  closeExit();
  modalPause?.classList.add('hidden');
  closeVkApp();
  returnToMainMenu(() => {
    modalSessionEnded?.classList.remove('hidden');
  });
});

modalSessionReturnBtn?.addEventListener('click', () => {
  soundFx.playUiClick();
  modalSessionEnded?.classList.add('hidden');
  updateJoystickVisibility();
});

modalSessionEnded?.addEventListener('click', (e) => {
  if (e.target === modalSessionEnded) {
    soundFx.playUiClick();
    modalSessionEnded.classList.add('hidden');
  }
});

// Закрытие модальных окон по клику на фон
modalSettings?.addEventListener('click', (e) => {
  if (e.target === modalSettings) closeSettings();
});

modalExit?.addEventListener('click', (e) => {
  if (e.target === modalExit) closeExit();
});

// Управление голографическим окном гибели танка (Game Over)
function showGameOver(time: string, kills: number, score: number, reason?: string): void {
  resetDamageVignette();
  hideBossAlertBanner();
  if (goTime) goTime.textContent = time;
  animateCountUp(goKills, kills);
  animateCountUp(goScore, score);
  const descEl = document.getElementById('go-desc');
  if (descEl) {
    if (reason === 'meteor') {
      descEl.textContent = 'КРУШЕНИЕ: Космический корабль уничтожен в результате столкновения с метеоритом!';
    } else {
      descEl.textContent = 'Космический корабль уничтожен в секторе боя. Протокол прерван.';
    }
  }
  setCombatHudChromeVisible(false);
  modalPause?.classList.add('hidden');
  isGamePaused = false;
  modalGameOver?.classList.remove('hidden');
  updateJoystickVisibility();
  sleepPhaserLoopIfIdle();
}

function hideGameOver(): void {
  modalGameOver?.classList.add('hidden');
  modalPause?.classList.add('hidden');
  isGamePaused = false;
}

function restartFromGameOver(): void {
  soundFx.playUiClick();
  hideGameOver();
  hidePhaseAnnouncement();
  campaignManager.prepareRetry();
  gameContainer?.classList.remove('hidden');
  setCombatHudChromeVisible(false);
  isGameStarted = true;
  isGamePaused = true;
  updateJoystickVisibility();

  if (phaserGame) {
    wakePhaserLoop();
    try {
      phaserGame.scale.refresh();
      const scene = phaserGame.scene.getScene('GameScene') as GameScene;
      if (scene) {
        scene.pauseCombatSessionForBuilder();
      }
    } catch (err) {
      console.warn('GameScene еще инициализируется, фоновая пауза пропущена:', err);
    }
  }

  // Появление голографического зеленого окна конструктора корабля
  shipBuilderModal.open();

  window.requestAnimationFrame(() => {
    if (phaserGame?.loop?.running) {
      phaserGame.scale.refresh();
    }
  });
}

function returnToMenuFromGameOver(): void {
  soundFx.playUiClick();
  hideGameOver();
  returnToMainMenu();
}

modalGoRestartBtn?.addEventListener('click', restartFromGameOver);
modalGoMenuBtn?.addEventListener('click', returnToMenuFromGameOver);

// Управление окнами завершения миссии и кампании
function showMissionComplete(
  missionId: string,
  time: string,
  kills: number,
  score: number,
  nextSector: number,
  nextMission: number,
  scrapBreakdown?: ScrapVictoryBreakdown,
): void {
  resetDamageVignette();
  hideBossAlertBanner();
  hideGameOver();
  modalPause?.classList.add('hidden');
  isGamePaused = true;
  setCombatHudChromeVisible(false);
  updateJoystickVisibility();

  if (mcTitle) mcTitle.textContent = `МИССИЯ ${missionId} ВЫПОЛНЕНА`;
  if (mcSubtitle) mcSubtitle.textContent = '';
  if (mcTime) mcTime.textContent = time;
  animateCountUp(mcKills, kills);
  animateCountUp(mcScore, score);

  // Выделенное уведомление о разблокировке редких и легендарных деталей верфи
  if (mcUnlockBanner && mcUnlockText) {
    if (missionId === '1-5') {
      mcUnlockBanner.className = 'mc-unlock-banner unlock-rare-engine';
      if (mcUnlockIcon) mcUnlockIcon.textContent = '⭐';
      mcUnlockText.innerHTML = `
        <div class="mc-unlock-body">
          <div class="mc-unlock-headline">ДОСТУПНЫ РЕДКИЕ ЧАСТИ КОРАБЛЯ</div>
        </div>
      `;
    } else if (missionId === '2-5') {
      mcUnlockBanner.className = 'mc-unlock-banner unlock-legendary';
      if (mcUnlockIcon) mcUnlockIcon.textContent = '👑';
      mcUnlockText.innerHTML = `
        <div class="mc-unlock-body">
          <div class="mc-unlock-headline">ДОСТУПНЫ ЛЕГЕНДАРНЫЕ ЧАСТИ КОРАБЛЯ</div>
        </div>
      `;
    } else {
      mcUnlockBanner.className = 'mc-unlock-banner hidden';
      mcUnlockText.innerHTML = '';
    }
  }

  // Заполнение информации о добытом металлоломе (с анимацией накрутки чисел)
  if (scrapBreakdown) {
    animateCountUp(mcScrapTotal, scrapBreakdown.totalEarned, '+');
    animateCountUp(mcScrapBalance, scrapBreakdown.newBalance);
  } else {
    const currentBalance = campaignManager.getScrapBalance();
    if (mcScrapTotal) mcScrapTotal.textContent = '+0';
    animateCountUp(mcScrapBalance, currentBalance);
  }

  const isModReward = campaignManager.isModificationRewardMission(missionId) &&
    !campaignManager.isModificationMissionRewarded(missionId);

  if (btnMcNext) btnMcNext.disabled = false;
  if (btnMcNextText) {
    if (isModReward) {
      btnMcNextText.textContent = 'ДАЛЕЕ // ВЫБОР МОДИФИКАЦИИ [SPACE]';
    } else {
      btnMcNextText.textContent = `ДАЛЕЕ // ВЕРФЬ [${nextSector}-${nextMission}]`;
    }
  }

  modalMissionComplete?.classList.remove('hidden');
  updateMenuCampaignInfo();
  sleepPhaserLoopIfIdle();
}

function hideMissionComplete(): void {
  modalMissionComplete?.classList.add('hidden');
  mcUnlockBanner?.classList.add('hidden');
}

function showCampaignComplete(totalScore: number, scrapBalance?: number): void {
  resetDamageVignette();
  hideBossAlertBanner();
  hideGameOver();
  hideMissionComplete();
  modalPause?.classList.add('hidden');
  isGamePaused = true;
  setCombatHudChromeVisible(false);
  updateJoystickVisibility();

  animateCountUp(ccTotalScore, totalScore);
  animateCountUp(ccTotalScrap, scrapBalance ?? campaignManager.getScrapBalance());
  modalCampaignComplete?.classList.remove('hidden');
  updateMenuCampaignInfo();
  sleepPhaserLoopIfIdle();
}

function hideCampaignComplete(): void {
  modalCampaignComplete?.classList.add('hidden');
}

function startNextMission(): void {
  soundFx.playUiClick();
  hideMissionComplete();

  if (campaignManager.isCampaignCompleted()) {
    showCampaignComplete(campaignManager.getSaveData().totalScore);
    return;
  }

  openShipyardBeforeNextMission();
}

function openShipyardBeforeNextMission(): void {
  const nextMission = campaignManager.getCurrentMission();

  setCombatHudChromeVisible(false);
  modalPause?.classList.add('hidden');
  isGamePaused = true;
  isGameStarted = true;
  updateJoystickVisibility();

  if (phaserGame) {
    wakePhaserLoop();
    phaserGame.scale.refresh();
    const scene = phaserGame.scene.getScene('GameScene') as GameScene;
    if (scene) {
      scene.pauseCombatSessionForBuilder(nextMission);
    }
  }

  // Открытие конструктора корабля перед следующей миссией
  shipBuilderModal.open();

  window.requestAnimationFrame(() => {
    if (phaserGame?.loop?.running) {
      phaserGame.scale.refresh();
    }
  });
}

function returnToMenuFromMissionComplete(): void {
  soundFx.playUiClick();
  hideMissionComplete();
  returnToMainMenu();
}

function returnToMenuFromCampaignComplete(): void {
  soundFx.playUiClick();
  hideCampaignComplete();
  returnToMainMenu();
}

function restartCampaignFromBeginning(): void {
  soundFx.playUiClick();
  resetCampaignAndShipToDefault();
  hideCampaignComplete();
  updateMenuCampaignInfo();
  launchGame();
}

btnMcNext?.addEventListener('click', startNextMission);
btnMcMenu?.addEventListener('click', returnToMenuFromMissionComplete);
btnCcMenu?.addEventListener('click', returnToMenuFromCampaignComplete);
btnCcRestart?.addEventListener('click', restartCampaignFromBeginning);

// Слушатель завершения миссии (небольшая пауза, чтобы игрок увидел гиперпрыжок корабля)
window.addEventListener('mission-completed', ((e: CustomEvent) => {
  const detail = e.detail || {};
  if (missionVictoryModalTimer !== null) {
    window.clearTimeout(missionVictoryModalTimer);
  }
  missionVictoryModalTimer = window.setTimeout(() => {
    missionVictoryModalTimer = null;
    if (!isGameStarted || !mainMenu.classList.contains('hidden')) return;
    if (detail.isCampaignComplete) {
      const finalScrap = detail.scrapBreakdown?.newBalance ?? campaignManager.getScrapBalance();
      showCampaignComplete(detail.totalScore || detail.score || 0, finalScrap);
    } else {
      showMissionComplete(
        detail.missionId || `${detail.sector}-${detail.mission}`,
        detail.time || '00:00',
        detail.kills || 0,
        detail.score || 0,
        detail.nextSector || 1,
        detail.nextMission || 1,
        detail.scrapBreakdown,
      );
    }
  }, 420);
}) as EventListener);

function updateMenuCampaignInfo(): void {
  const currentMission = campaignManager.getCurrentMission();
  const completedCount = campaignManager.getCompletedCount();
  const isDone = campaignManager.isCampaignCompleted();
  const scrapBalance = campaignManager.getScrapBalance();

  if (btnStartTitle && btnStartSub) {
    if (isDone) {
      btnStartTitle.textContent = 'КАМПАНИЯ ЗАВЕРШЕНА';
      btnStartSub.textContent = 'SYS_REPLAY // НАЧАТЬ ЗАНОВО [1-1]';
    } else if (completedCount > 0) {
      btnStartTitle.textContent = 'ПРОДОЛЖИТЬ';
      btnStartSub.textContent = `SYS_RESUME // СЕКТОР ${currentMission.sector}: МИССИЯ ${currentMission.id}`;
    } else {
      btnStartTitle.textContent = 'НАЧАТЬ КАМПАНИЮ';
      btnStartSub.textContent = 'SYS_LAUNCH // СЕКТОР 1: МИССИЯ 1-1';
    }
  }

  if (menuCampaignStatus) {
    if (isDone) {
      menuCampaignStatus.textContent = 'SYS_STATUS: ВСЕ 15 МИССИЙ ПРОЙДЕНЫ // КАМПАНИЯ ЗАВЕРШЕНА';
    } else if (completedCount > 0) {
      menuCampaignStatus.textContent = `SYS_STATUS: СЕКТОР ${currentMission.sector} // МИССИЯ ${currentMission.id} [${completedCount}/15 ВЫПОЛНЕНО]`;
    } else {
      menuCampaignStatus.textContent = 'SYS_STATUS: СЕКТОР 1 // МИССИЯ 1-1';
    }
  }

  if (menuScrapBalance) {
    menuScrapBalance.textContent = scrapBalance.toString();
  }
}

window.addEventListener('tank-destroyed', ((e: CustomEvent) => {
  const detail = e.detail || {};
  showGameOver(detail.time || '00:00', detail.kills || 0, detail.score || 0, detail.reason);
}) as EventListener);

window.addEventListener('open-level-up-modal', ((e: CustomEvent) => {
  const scene = phaserGame?.scene.getScene('GameScene') as GameScene | undefined;
  if (!isGameStarted || !mainMenu.classList.contains('hidden')) {
    scene?.onLevelUpModalClosed(false);
    return;
  }
  if (!scene) return;
  const detail = e.detail || {};
  const sector = typeof detail.sector === 'number' ? detail.sector : 1;
  const level = typeof detail.level === 'number' ? detail.level : campaignManager.getPlayerLevel();

  isGamePaused = true;
  updateJoystickVisibility();
  sleepPhaserLoopIfIdle(true);
  shipModificationModal.openLevelUp(sector, level, () => {
    isGamePaused = false;
    updateJoystickVisibility();
    if (phaserGame) {
      const activeScene = phaserGame.scene.getScene('GameScene') as GameScene;
      if (activeScene) {
        activeScene.input.keyboard?.resetKeys();
        activeScene.onLevelUpModalClosed(!wasPausedByOrientation);
      }
      if (!wasPausedByOrientation) {
        wakePhaserLoop();
      }
    }
  });
}) as EventListener);

window.addEventListener('open-flying-shop', ((e: CustomEvent) => {
  const scene = phaserGame?.scene.getScene('GameScene') as GameScene | undefined;
  if (!isGameStarted || !mainMenu.classList.contains('hidden')) {
    scene?.onShopModalClosed(false);
    return;
  }
  if (!scene) return;
  const detail = e.detail || {};

  isGamePaused = true;
  updateJoystickVisibility();
  sleepPhaserLoopIfIdle(true);
  shopModal.open({
    offers: detail.offers || [],
    purchasedIds: detail.purchasedIds || new Set<string>(),
    getScrap: () => scene.getAvailableShopScrap(),
    onBuy: (offer) => scene.purchaseShopMissile(offer),
    onBuyPartLimit: (category, price) => scene.purchaseShopPartLimit(category, price),
    onClose: () => {
      isGamePaused = false;
      updateJoystickVisibility();
      if (phaserGame) {
        const activeScene = phaserGame.scene.getScene('GameScene') as GameScene;
        if (activeScene) {
          activeScene.input.keyboard?.resetKeys();
          activeScene.onShopModalClosed(!wasPausedByOrientation);
        }
        if (!wasPausedByOrientation) {
          wakePhaserLoop();
        }
      }
    },
  });
}) as EventListener);

function addTouchClick(el: HTMLElement | null, handler: (e: Event) => void): void {
  if (!el) return;
  let lastTrigger = 0;
  const trigger = (e: Event) => {
    e.preventDefault();
    const now = Date.now();
    if (now - lastTrigger < 250) return;
    lastTrigger = now;
    handler(e);
  };
  el.addEventListener('pointerdown', trigger);
  el.addEventListener('click', trigger);
}

// Интерактивный клик/тап по 3 кружкам способностей (SHIFT, Q, E)
abilitySlotEls.forEach((slotEl, slotIndex) => {
  addTouchClick(slotEl.btn, () => {
    window.dispatchEvent(
      new CustomEvent('request-ability-slot', { detail: { slotIndex } }),
    );
  });
});

// Клик/тап по кнопке паузы [ESC] в левом верхнем углу
addTouchClick(topEscBtn, () => {
  if (!modalPause.classList.contains('hidden')) {
    resumeGame();
  } else if (isGameStarted && mainMenu.classList.contains('hidden')) {
    pauseGame();
  }
});

// Отключение контекстного меню правой кнопки мыши
window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

function updateAbilityCircleState(
  ui: (typeof abilitySlotEls)[number],
  activeClass: 'dashing' | 'active',
  isActive: boolean,
  isReady: boolean,
  fillPercent: number,
  timerText: string,
): void {
  const { slot, btn, timer: timerEl } = ui;
  if (!btn) return;
  const clampedFill = isActive || !isReady ? Math.max(0, Math.min(100, fillPercent)).toFixed(1) : '100';
  const isCooling = !isActive && !isReady;

  if (ui.lastIsActive !== isActive) {
    ui.lastIsActive = isActive;
    slot?.classList.toggle(activeClass, isActive);
    btn.classList.toggle(activeClass, isActive);
  }
  if (ui.lastIsCooling !== isCooling) {
    ui.lastIsCooling = isCooling;
    slot?.classList.toggle('cooling', isCooling);
    btn.classList.toggle('cooling', isCooling);
  }
  if (ui.lastFill !== clampedFill) {
    ui.lastFill = clampedFill;
    btn.style.setProperty('--ability-fill', clampedFill);
  }
  if (timerEl && ui.lastTimerText !== timerText) {
    ui.lastTimerText = timerText;
    timerEl.textContent = timerText;
  }
}

// Синхронизация состояния всех 3 слотов способностей с кружками в правом нижнем углу
window.addEventListener('ability-hud-state', ((e: CustomEvent<{
  slots: Array<{
    unlocked: boolean;
    abilityId?: string;
    name?: string;
    iconSvg?: string;
    accentColor?: string;
    cooldown: number;
    maxCooldown: number;
    duration: number;
    maxDuration: number;
    isReady: boolean;
    isActive: boolean;
  }>;
}>) => {
  const slots = e.detail?.slots;
  if (!Array.isArray(slots)) return;

  const keyLabels = ['SHIFT', 'Q', 'E'];

  slots.forEach((state, idx) => {
    const ui = abilitySlotEls[idx];
    if (!ui || !ui.btn) return;

    if (!state.unlocked || !state.abilityId) {
      if (ui.lastAbilityId !== '__locked__') {
        ui.slot?.classList.add('is-locked');
        ui.slot?.classList.remove('cooling', 'active', 'dashing');
        ui.btn.classList.add('is-locked');
        ui.btn.classList.remove('cooling', 'active', 'dashing');
        ui.btn.style.setProperty('--ability-fill', '0');
        ui.btn.style.removeProperty('--ability-accent');
        ui.btn.style.removeProperty('--ability-glow');
        ui.btn.title = `Слот способности ${idx + 1} [${keyLabels[idx]}] (заблокировано)`;
        if (ui.icon) {
          ui.icon.innerHTML = LOCKED_SLOT_ICON_SVG;
        }
        ui.lastAbilityId = '__locked__';
        ui.lastFill = '0';
        ui.lastAccent = '';
        ui.lastTitle = ui.btn.title;
        ui.lastIsActive = false;
        ui.lastIsCooling = false;
      }
      ui.wasReady = false;
      if (ui.timer && ui.lastTimerText !== '') {
        ui.lastTimerText = '';
        ui.timer.textContent = '';
      }
      return;
    }

    const wasUnlocked = ui.lastAbilityId !== '' && ui.lastAbilityId !== '__locked__';
    if (wasUnlocked && !ui.wasReady && state.isReady) {
      ui.btn.classList.remove('just-ready');
      void ui.btn.offsetWidth;
      ui.btn.classList.add('just-ready');
    }
    ui.wasReady = state.isReady;

    if (ui.lastAbilityId === '' || ui.lastAbilityId === '__locked__') {
      ui.slot?.classList.remove('is-locked');
      ui.btn.classList.remove('is-locked');
    }
    if (state.accentColor && ui.lastAccent !== state.accentColor) {
      ui.lastAccent = state.accentColor;
      ui.btn.style.setProperty('--ability-accent', state.accentColor);
      ui.btn.style.setProperty('--ability-glow', `${state.accentColor}88`);
    }
    const nextTitle = `${state.name || state.abilityId} [${keyLabels[idx]}]`;
    if (ui.lastTitle !== nextTitle) {
      ui.lastTitle = nextTitle;
      ui.btn.title = nextTitle;
    }

    if (ui.icon && ui.lastAbilityId !== state.abilityId && state.iconSvg) {
      ui.icon.innerHTML = state.iconSvg;
      ui.lastAbilityId = state.abilityId;
    }

    const durationPercent = state.maxDuration > 0 ? (state.duration / state.maxDuration) * 100 : 100;
    const cooldownPercent = state.maxCooldown > 0
      ? ((state.maxCooldown - state.cooldown) / state.maxCooldown) * 100
      : 100;

    const timerText = state.isActive && state.maxDuration > 0
      ? state.duration.toFixed(1)
      : !state.isReady
        ? state.cooldown.toFixed(1)
        : '';

    updateAbilityCircleState(
      ui,
      'active',
      state.isActive,
      state.isReady,
      state.isActive ? durationPercent : cooldownPercent,
      timerText,
    );
  });
}) as EventListener);

// Горячие клавиши
window.addEventListener('keydown', (e) => {
  // Если открыт экран выбора модификаций корабля
  if (shipModificationModal && shipModificationModal.isOpen()) {
    return;
  }

  // Если открыто окно летающего магазина
  if (shopModal && shopModal.isOpen()) {
    if (e.key === 'Escape') {
      soundFx.playUiClick();
      shopModal.close();
    }
    return;
  }

  // Если открыт конструктор корабля
  if (shipBuilderModal && shipBuilderModal.isOpen()) {
    if (e.key === 'Escape') {
      returnToMainMenu();
      return;
    }
    if ((e.key === 'Enter' || e.code === 'Space') && document.activeElement?.tagName !== 'BUTTON') {
      shipBuilderModal.tryLaunch();
      return;
    }
    return;
  }

  // Если открыто окно поражения
  if (modalGameOver && !modalGameOver.classList.contains('hidden')) {
    if (e.key === 'Escape') {
      returnToMenuFromGameOver();
      return;
    }
    if (e.key === 'Enter' || e.code === 'Space') {
      restartFromGameOver();
      return;
    }
  }

  // Если открыто окно победы в миссии
  if (modalMissionComplete && !modalMissionComplete.classList.contains('hidden')) {
    if (e.key === 'Escape') {
      returnToMenuFromMissionComplete();
      return;
    }
    if (e.key === 'Enter' || e.code === 'Space') {
      startNextMission();
      return;
    }
  }

  // Если открыто окно завершения всей кампании
  if (modalCampaignComplete && !modalCampaignComplete.classList.contains('hidden')) {
    if (e.key === 'Escape') {
      returnToMenuFromCampaignComplete();
      return;
    }
    if (e.key === 'Enter' || e.code === 'Space') {
      restartCampaignFromBeginning();
      return;
    }
  }

  // F8: Быстрое завершение текущей миссии (для проверки и отладки)
  if (e.code === 'F8') {
    e.preventDefault();
    if (phaserGame && isGameStarted) {
      const scene = phaserGame.scene.getScene('GameScene') as GameScene;
      if (scene) {
        scene.triggerMissionVictory();
      }
    }
  }

  if (e.key === 'Escape') {
    // 0. Окно инструкции полноэкранного режима для iOS
    if (modalIosFullscreen && !modalIosFullscreen.classList.contains('hidden')) {
      closeIosFullscreenModal();
      return;
    }

    // 1. Окно настроек
    if (!modalSettings.classList.contains('hidden')) {
      closeSettings();
      return;
    }

    // 2. Окно подтверждения выхода
    if (!modalExit.classList.contains('hidden')) {
      closeExit();
      return;
    }

    // 2.1 Окно подтверждения сброса прогресса
    if (modalReset && !modalReset.classList.contains('hidden')) {
      closeResetConfirm();
      return;
    }

    // 2.2 Окно завершения сессии
    if (modalSessionEnded && !modalSessionEnded.classList.contains('hidden')) {
      soundFx.playUiClick();
      modalSessionEnded.classList.add('hidden');
      return;
    }

    // 3. Окно паузы (снятие с паузы и возврат в бой)
    if (!modalPause.classList.contains('hidden')) {
      resumeGame();
      return;
    }

    // 4. Во время игры (холст активен, не в главном меню) -> пауза
    if (isGameStarted && mainMenu.classList.contains('hidden')) {
      pauseGame();
      return;
    }
  }

  // Запуск по Enter / Пробел, если открыто главное меню и закрыты все модалки
  if (
    (e.key === 'Enter' || e.code === 'Space') &&
    !mainMenu.classList.contains('hidden') &&
    modalSettings.classList.contains('hidden') &&
    modalExit.classList.contains('hidden') &&
    (!modalReset || modalReset.classList.contains('hidden')) &&
    (!modalSessionEnded || modalSessionEnded.classList.contains('hidden')) &&
    modalPause.classList.contains('hidden') &&
    !shipBuilderModal.isOpen()
  ) {
    // Игнорируем если фокус на кнопке, чтобы не дублировать клик
    if (document.activeElement?.tagName !== 'BUTTON') {
      launchGame();
    }
  }
});

// Инициализация Phaser игрового мира сразу при загрузке страницы для главного экрана
phaserGame = createGame('game');
(window as unknown as { __PHASER_GAME__: Phaser.Game }).__PHASER_GAME__ = phaserGame;

function handlePlatformHide(): void {
  soundFx.setExternalSuspend(true);
  void campaignManager.flushVkStorageSync();
  const isInActiveCombat =
    isGameStarted &&
    mainMenu.classList.contains('hidden') &&
    (sectorLoadingOverlay ? sectorLoadingOverlay.classList.contains('hidden') : true) &&
    modalPause.classList.contains('hidden') &&
    (modalReset ? modalReset.classList.contains('hidden') : true) &&
    (modalSessionEnded ? modalSessionEnded.classList.contains('hidden') : true) &&
    modalGameOver.classList.contains('hidden') &&
    modalMissionComplete.classList.contains('hidden') &&
    modalCampaignComplete.classList.contains('hidden') &&
    !shipBuilderModal.isOpen() &&
    !shipModificationModal.isOpen() &&
    !shopModal.isOpen();

  if (isInActiveCombat) {
    pauseGame();
  }
}

function handlePlatformRestore(): void {
  soundFx.setExternalSuspend(false);
}

initVkBridge({
  onHide: handlePlatformHide,
  onRestore: handlePlatformRestore,
});

window.addEventListener('campaign-synced', () => {
  updateMenuCampaignInfo();
  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene') as GameScene | undefined;
    if (scene && scene.isMenuMode) {
      scene.activeShipAssembly = null;
    }
  }
});

void campaignManager.syncFromVkStorage();

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    handlePlatformHide();
  } else {
    handlePlatformRestore();
  }
});
window.addEventListener('pagehide', handlePlatformHide);

// Инициализация отображения текущей миссии кампании в главном меню
updateMenuCampaignInfo();

// Dev API для быстрой проверки и тестирования переходов (только в dev-сборке)
if (import.meta.env.DEV) {
  (window as unknown as { __CAMPAIGN_DEV__: unknown }).__CAMPAIGN_DEV__ = {
    winCurrentMission: () => {
      if (phaserGame) {
        const scene = phaserGame.scene.getScene('GameScene') as GameScene;
        if (scene) {
          scene.triggerMissionVictory();
        }
      }
    },
    setMission: (sector: number, mission: number) => {
      campaignManager.setMission(sector, mission);
      updateMenuCampaignInfo();
      const targetMission = campaignManager.getCurrentMission();
      if (phaserGame && isGameStarted) {
        const scene = phaserGame.scene.getScene('GameScene') as GameScene;
        if (scene) {
          scene.startCombatSession(targetMission);
        }
      }
    },
    resetCampaign: () => {
      resetCampaignAndShipToDefault();
      updateMenuCampaignInfo();
    },
    getState: () => campaignManager.getSaveData(),
  };
}

