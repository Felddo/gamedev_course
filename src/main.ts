import './style.css';
import './game/shop/shop.css';
import { createGame } from './game/config';
import { soundFx } from './game/audio';
import { GameScene } from './game/GameScene';
import { ShipBuilderModal, CustomShipAssembly } from './game/shipBuilder/ShipBuilderModal';
import { shipModificationModal } from './game/modifications/ShipModificationModal';
import { shopModal } from './game/shop/ShopModal';
import { campaignManager } from './game/campaign/CampaignManager';
import { CampaignMission, ScrapVictoryBreakdown } from './game/campaign/types';
import { VirtualJoystick } from './game/VirtualJoystick';
import { track } from './analytics';
import menuBgUrl from './assets/menu_bg.jpg';
import {
  isMobilePhone,
  isTabletDevice,
  isMobileOrTabletDevice,
  isPortraitOrientation,
  isIPhoneDevice,
  isIosDevice,
  updateDeviceClasses,
} from './game/deviceUtils';

export {
  isMobilePhone,
  isTabletDevice,
  isMobileOrTabletDevice,
  isPortraitOrientation,
  updateDeviceClasses,
};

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
export const virtualJoystick = new VirtualJoystick((x, y) => {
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
const menuFullscreenNotice = document.getElementById('menu-fullscreen-notice') as HTMLElement;
const noticeTag = document.getElementById('notice-tag') as HTMLElement;
const noticeDesc = document.getElementById('notice-desc') as HTMLElement;
const menuFsBtnText = document.getElementById('menu-fs-btn-text') as HTMLElement;

const modalExit = document.getElementById('modal-exit') as HTMLElement;
const modalExitCancelBtn = document.getElementById('modal-exit-cancel-btn') as HTMLButtonElement;
const modalExitConfirmBtn = document.getElementById('modal-exit-confirm-btn') as HTMLButtonElement;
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

// Rocket Dash HUD Elements (Клавиша SHIFT)
const dashHud = document.getElementById('dash-hud') as HTMLElement;
const dashAbilitySlot = document.getElementById('dash-ability-slot') as HTMLElement | null;
const dashTriggerCard = document.getElementById('dash-trigger-card') as HTMLElement;
const dashTimerText = document.getElementById('dash-timer-text') as HTMLElement;

// Super Tank Overdrive HUD Elements (Клавиша Q)
const superAbilitySlot = document.getElementById('super-ability-slot') as HTMLElement | null;
const superTriggerCard = document.getElementById('super-trigger-card') as HTMLElement;
const superTimerText = document.getElementById('super-timer-text') as HTMLElement;

// Top-left Esc Pause Button Element
const topEscBtn = document.getElementById('btn-top-esc') as HTMLButtonElement;
const orientationWarning = document.getElementById('orientation-warning') as HTMLElement | null;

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
          scene.scene.pause();
        }
      }
      virtualJoystick.setVisible(false);
    }
  } else {
    if (orientationWarning) orientationWarning.classList.add('hidden');
    if (wasPausedByOrientation) {
      wasPausedByOrientation = false;
      if (isGameStarted && !isGamePaused && !shopModal.isOpen() && (!modalPause || modalPause.classList.contains('hidden'))) {
        if (phaserGame) {
          const scene = phaserGame.scene.getScene('GameScene') as GameScene;
          if (scene && scene.scene.isPaused()) {
            scene.scene.resume();
          }
        }
      }
    }
    updateJoystickVisibility();
    if (isGameStarted && phaserGame) {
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

function formatEnemyWord(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return 'ВРАГОВ';
  if (mod10 === 1) return 'ВРАГА';
  if (mod10 >= 2 && mod10 <= 4) return 'ВРАГА';
  return 'ВРАГОВ';
}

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
    missionObjBadge.textContent = `БОЕВАЯ ЗАДАЧА // УРОВЕНЬ ${mission.id}`;
  }
  if (missionObjTitle) {
    missionObjTitle.textContent = 'УНИЧТОЖИТЬ ВСЕХ ВРАГОВ';
  }
  if (missionObjSubtitle) {
    const enemyWord = formatEnemyWord(totalEnemies);
    const bossNote = mission.isBoss ? ' (ВКЛЮЧАЯ БОССА)' : '';
    missionObjSubtitle.innerHTML = `НЕОБХОДИМО ЛИКВИДИРОВАТЬ: <span class="mission-obj-count">${totalEnemies}</span> ${enemyWord}${bossNote}`;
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
  modalGoRestartBtn,
  modalGoMenuBtn,
  btnMcNext,
  btnMcMenu,
  btnCcMenu,
  btnCcRestart,
  dashTriggerCard,
  superTriggerCard,
].forEach((btn) => {
  if (btn) attachAudioHover(btn);
});

/**
 * Поставить игру на тактическую паузу (Escape)
 */
function pauseGame(): void {
  if (!isGameStarted || !mainMenu.classList.contains('hidden')) return;
  if (modalGameOver && !modalGameOver.classList.contains('hidden')) return;
  if (!modalPause.classList.contains('hidden')) return;

  isGamePaused = true;
  soundFx.playUiClick();
  modalPause.classList.remove('hidden');
  updateJoystickVisibility();

  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene');
    if (scene && scene.scene.isActive() && !scene.scene.isPaused()) {
      scene.scene.pause();
    }
  }
}

/**
 * Снять игру с паузы и продолжить бой
 */
function resumeGame(): void {
  isGamePaused = false;
  soundFx.playUiClick();
  modalPause.classList.add('hidden');
  modalSettings.classList.add('hidden');
  modalExit.classList.add('hidden');
  updateJoystickVisibility();

  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene');
    if (scene && scene.scene.isPaused()) {
      scene.scene.resume();
    }
  }
}

/**
 * Запуск игры: игра замирает, корабль исчезает и появляется зеленое
 * голографическое окно с возможностью сделать свой корабль
 */
function launchGame(): void {
  soundFx.playUiClick();

  if (campaignManager.isCampaignCompleted()) {
    campaignManager.resetCampaign();
  }
  updateMenuCampaignInfo();

  // Плавное скрытие главного меню и отображение игрового холста
  mainMenu.classList.add('hidden');
  gameContainer?.classList.remove('hidden');
  dashHud?.classList.add('hidden');
  topEscBtn?.classList.add('hidden');
  modalPause?.classList.add('hidden');
  hideMissionComplete();
  hideCampaignComplete();
  isGamePaused = true;
  isGameStarted = true;
  updateJoystickVisibility();
  checkOrientation();

  hidePhaseAnnouncement();

  if (phaserGame) {
    if (phaserGame.loop?.started && !phaserGame.loop.running) {
      phaserGame.loop.wake();
    }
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

  // Проверяем, есть ли неразыгранная модификация за завершенную контрольную миссию (например, после перезагрузки)
  const pendingMission = campaignManager.getPendingModificationMission();
  if (pendingMission) {
    updateJoystickVisibility();
    shipModificationModal.open(pendingMission, () => {
      if (phaserGame) {
        const scene = phaserGame.scene.getScene('GameScene') as GameScene;
        if (scene) {
          scene.applyCampaignUpgrades();
        }
      }
      const nextMission = campaignManager.getCurrentMission();
      launchDirectCombat(nextMission);
    });
    return;
  }

  // Появление голографического зеленого окна конструктора корабля
  shipBuilderModal.open();

  // Обновление размеров полноэкранного холста
  window.requestAnimationFrame(() => {
    phaserGame?.scale.refresh();
  });
}

function trackCombatStartAnalytics(mission: CampaignMission): void {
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
  dashHud?.classList.remove('hidden');
  topEscBtn?.classList.remove('hidden');
  modalPause?.classList.add('hidden');
  hideMissionComplete();
  hideCampaignComplete();
  hideGameOver();
  updateJoystickVisibility();
  checkOrientation();

  if (phaserGame) {
    if (phaserGame.loop?.started && !phaserGame.loop.running) {
      phaserGame.loop.wake();
    }
    const scene = phaserGame.scene.getScene('GameScene') as GameScene;
    if (scene) {
      if (scene.scene.isPaused()) {
        scene.scene.resume();
      }
      if (!scene.activeShipAssembly) {
        const savedAssembly = shipBuilderModal.getShipAssembly();
        if (savedAssembly.modules.length > 0) {
          scene.activeShipAssembly = savedAssembly;
        }
      }
      scene.startCombatSession(nextMission);
    }
  }

  trackCombatStartAnalytics(nextMission);

  showPhaseAnnouncement(
    1,
    nextMission.title,
    `${nextMission.subtitle} // ${nextMission.briefing}`,
  );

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
  dashHud?.classList.remove('hidden');
  topEscBtn?.classList.remove('hidden');
  updateJoystickVisibility();
  checkOrientation();

  if (phaserGame) {
    if (phaserGame.loop?.started && !phaserGame.loop.running) {
      phaserGame.loop.wake();
    }
    const scene = phaserGame.scene.getScene('GameScene') as GameScene;
    if (scene) {
      scene.resumeCombatSessionFromBuilder(assembly);
    }
  }

  const activeMission = campaignManager.getCurrentMission();
  trackCombatStartAnalytics(activeMission);
  // Отображение голограммы миссии
  showPhaseAnnouncement(
    1,
    activeMission.title,
    `${activeMission.subtitle} // ${activeMission.briefing}`,
  );

  window.requestAnimationFrame(() => {
    phaserGame?.scale.refresh();
  });
}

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
function returnToMainMenu(): void {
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
  isGamePaused = false;
  isGameStarted = false;
  updateJoystickVisibility();
  checkOrientation();

  updateMenuCampaignInfo();

  dashHud?.classList.add('hidden');
  topEscBtn?.classList.add('hidden');
  gameContainer?.classList.add('hidden');
  mainMenu.classList.remove('hidden');

  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene') as GameScene;
    if (scene) {
      if (scene.scene.isPaused()) {
        scene.scene.resume();
      }
      scene.enterMenuMode();
    }
  }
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

function handleResetProgress(): void {
  soundFx.playUiClick();
  const confirmed = window.confirm(
    'Вы уверены, что хотите сбросить весь прогресс кампании?\nВсе пройденные миссии, баланс металлолома и улучшения будут сброшены к миссии 1-1.'
  );
  if (!confirmed) return;

  campaignManager.resetCampaign();
  shipBuilderModal.loadDefaultShipPreset();

  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene') as GameScene;
    if (scene) {
      scene.activeShipAssembly = null;
      scene.startCombatSession();
    }
  }

  updateMenuCampaignInfo();
  modalPause?.classList.add('hidden');
  returnToMainMenu();
}

btnResetProgress?.addEventListener('click', handleResetProgress);
btnPauseReset?.addEventListener('click', handleResetProgress);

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

// Переключатель полного экрана (синхронизируется для настроек и главного меню)
function syncFullscreenUI(): void {
  const isNativeFs = !!getFullscreenElement();
  const isStandalone = !isNativeFs && isStandaloneMode();
  const isFs = isNativeFs || isStandalone;
  const needsIosGuide = !isFs && !isFullscreenApiSupported() && isIosDevice();

  shipBuilderModal.setFullscreenState({
    isFullscreen: isFs,
    isStandalone,
    needsIosGuide,
  });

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
  isGamePaused = false;
  gameContainer.classList.add('hidden');
  dashHud?.classList.add('hidden');
  topEscBtn?.classList.add('hidden');

  if (phaserGame) {
    const scene = phaserGame.scene.getScene('GameScene');
    if (scene && scene.scene.isActive() && !scene.scene.isPaused()) {
      scene.scene.pause();
    }
  }

  mainMenu.classList.remove('hidden');
  mainMenu.innerHTML = `
    <div style="
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      background: #020c08;
      font-family: 'Orbitron', monospace;
      color: #34d399;
      text-align: center;
      gap: 16px;
      letter-spacing: 2px;
    ">
      <div style="font-size: 24px; font-weight: 800;">СЕССИЯ ЗАВЕРШЕНА // TERMINATED</div>
      <div style="font-size: 14px; color: #a7f3d0; font-family: 'Rajdhani', sans-serif;">
        Для повторного запуска обновите страницу в браузере (F5)
      </div>
    </div>
  `;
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
  if (goTime) goTime.textContent = time;
  if (goKills) goKills.textContent = kills.toString();
  if (goScore) goScore.textContent = score.toString();
  const descEl = document.getElementById('go-desc');
  if (descEl) {
    if (reason === 'meteor') {
      descEl.textContent = 'КРУШЕНИЕ: Космический корабль уничтожен в результате столкновения с метеоритом!';
    } else {
      descEl.textContent = 'Космический корабль уничтожен в секторе боя. Протокол прерван.';
    }
  }
  dashHud?.classList.add('hidden');
  topEscBtn?.classList.add('hidden');
  modalPause?.classList.add('hidden');
  isGamePaused = false;
  modalGameOver?.classList.remove('hidden');
  updateJoystickVisibility();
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
  dashHud?.classList.add('hidden');
  topEscBtn?.classList.add('hidden');
  isGameStarted = true;
  isGamePaused = true;
  updateJoystickVisibility();

  if (phaserGame) {
    if (phaserGame.loop?.started && !phaserGame.loop.running) {
      phaserGame.loop.wake();
    }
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
    phaserGame?.scale.refresh();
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
  title: string,
  subtitle: string,
  time: string,
  kills: number,
  score: number,
  nextSector: number,
  nextMission: number,
  scrapBreakdown?: ScrapVictoryBreakdown,
): void {
  hideGameOver();
  modalPause?.classList.add('hidden');
  isGamePaused = true;
  dashHud?.classList.add('hidden');
  topEscBtn?.classList.add('hidden');
  updateJoystickVisibility();

  if (mcTitle) mcTitle.textContent = `МИССИЯ ${missionId} ВЫПОЛНЕНА`;
  if (mcSubtitle) mcSubtitle.textContent = '';
  if (mcTime) mcTime.textContent = time;
  if (mcKills) mcKills.textContent = kills.toString();
  if (mcScore) mcScore.textContent = score.toString();

  // Выделенное уведомление о разблокировке деталей и лимитов верфи
  if (mcUnlockBanner && mcUnlockText) {
    if (missionId === '1-3') {
      mcUnlockBanner.className = 'mc-unlock-banner unlock-guns';
      if (mcUnlockIcon) mcUnlockIcon.textContent = '⚡';
      mcUnlockText.innerHTML = `
        <div class="mc-unlock-body">
          <div class="mc-unlock-headline">МОДЕРНИЗАЦИЯ ОРУЖИЯ</div>
          <div class="mc-unlock-subtext">ЛИМИТ ПУШЕК УВЕЛИЧЕН НА 1 <span class="mc-limit-tag">МАКС: 2 ПУШКИ</span></div>
        </div>
      `;
    } else if (missionId === '1-5') {
      mcUnlockBanner.className = 'mc-unlock-banner unlock-rare-engine';
      if (mcUnlockIcon) mcUnlockIcon.textContent = '⭐';
      mcUnlockText.innerHTML = `
        <div class="mc-unlock-body">
          <div class="mc-unlock-headline">ДОСТУПНЫ РЕДКИЕ ЧАСТИ КОРАБЛЯ</div>
          <div class="mc-unlock-subtext mc-subtext-engine">🚀 ЛИМИТ ДВИГАТЕЛЕЙ УВЕЛИЧЕН НА 1 <span class="mc-limit-tag">МАКС: 2 ДВИГАТЕЛЯ</span></div>
        </div>
      `;
    } else if (missionId === '2-2') {
      mcUnlockBanner.className = 'mc-unlock-banner unlock-body';
      if (mcUnlockIcon) mcUnlockIcon.textContent = '🛡️';
      mcUnlockText.innerHTML = `
        <div class="mc-unlock-body">
          <div class="mc-unlock-headline">МОДЕРНИЗАЦИЯ КАРКАСА</div>
          <div class="mc-unlock-subtext">ЛИМИТ ТЕЛА УВЕЛИЧЕН НА 1 <span class="mc-limit-tag">МАКС: 2 КОРПУСА</span></div>
        </div>
      `;
    } else if (missionId === '2-4') {
      mcUnlockBanner.className = 'mc-unlock-banner unlock-wings';
      if (mcUnlockIcon) mcUnlockIcon.textContent = '🪽';
      mcUnlockText.innerHTML = `
        <div class="mc-unlock-body">
          <div class="mc-unlock-headline">АЭРОДИНАМИЧЕСКИЙ ПРОРЫВ</div>
          <div class="mc-unlock-subtext">ЛИМИТ КРЫЛЬЕВ УВЕЛИЧЕН НА 2 <span class="mc-limit-tag">ТО ЕСТЬ 4 КРЫЛА</span></div>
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

  // Заполнение информации о добытом металлоломе
  if (scrapBreakdown) {
    if (mcScrapTotal) mcScrapTotal.textContent = `+${scrapBreakdown.totalEarned}`;
    if (mcScrapBalance) mcScrapBalance.textContent = scrapBreakdown.newBalance.toString();
  } else {
    const currentBalance = campaignManager.getScrapBalance();
    if (mcScrapTotal) mcScrapTotal.textContent = '+0';
    if (mcScrapBalance) mcScrapBalance.textContent = currentBalance.toString();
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
}

function hideMissionComplete(): void {
  modalMissionComplete?.classList.add('hidden');
  mcUnlockBanner?.classList.add('hidden');
}

function showCampaignComplete(totalScore: number, scrapBalance?: number): void {
  hideGameOver();
  hideMissionComplete();
  modalPause?.classList.add('hidden');
  isGamePaused = true;
  dashHud?.classList.add('hidden');
  topEscBtn?.classList.add('hidden');
  updateJoystickVisibility();

  if (ccTotalScore) ccTotalScore.textContent = totalScore.toString();
  if (ccTotalScrap) {
    ccTotalScrap.textContent = (scrapBalance ?? campaignManager.getScrapBalance()).toString();
  }
  modalCampaignComplete?.classList.remove('hidden');
  updateMenuCampaignInfo();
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

  // Проверяем, полагается ли выбор модификации за завершенную контрольную миссию
  const pendingMission = campaignManager.getPendingModificationMission();
  if (pendingMission) {
    updateJoystickVisibility();
    shipModificationModal.open(pendingMission, (_selectedMod) => {
      // Модификация немедленно применяется к кораблю в сцене
      if (phaserGame) {
        const scene = phaserGame.scene.getScene('GameScene') as GameScene;
        if (scene) {
          scene.applyCampaignUpgrades();
        }
      }
      // На уровнях с модификациями окно конструктора пропускается — сразу в бой
      const nextMission = campaignManager.getCurrentMission();
      launchDirectCombat(nextMission);
    });
    return;
  }

  openShipyardBeforeNextMission();
}

function openShipyardBeforeNextMission(): void {
  const nextMission = campaignManager.getCurrentMission();

  dashHud?.classList.add('hidden');
  topEscBtn?.classList.add('hidden');
  modalPause?.classList.add('hidden');
  isGamePaused = true;
  isGameStarted = true;
  updateJoystickVisibility();

  if (phaserGame) {
    phaserGame.scale.refresh();
    const scene = phaserGame.scene.getScene('GameScene') as GameScene;
    if (scene) {
      scene.pauseCombatSessionForBuilder(nextMission);
    }
  }

  // Открытие конструктора корабля перед следующей миссией
  shipBuilderModal.open();

  window.requestAnimationFrame(() => {
    phaserGame?.scale.refresh();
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
  campaignManager.resetCampaign();
  hideCampaignComplete();
  updateMenuCampaignInfo();
  launchGame();
}

btnMcNext?.addEventListener('click', startNextMission);
btnMcMenu?.addEventListener('click', returnToMenuFromMissionComplete);
btnCcMenu?.addEventListener('click', returnToMenuFromCampaignComplete);
btnCcRestart?.addEventListener('click', restartCampaignFromBeginning);

// Слушатель завершения миссии
window.addEventListener('mission-completed', ((e: CustomEvent) => {
  const detail = e.detail || {};
  if (detail.isCampaignComplete) {
    const finalScrap = detail.scrapBreakdown?.newBalance ?? campaignManager.getScrapBalance();
    showCampaignComplete(detail.totalScore || detail.score || 0, finalScrap);
  } else {
    showMissionComplete(
      detail.missionId || `${detail.sector}-${detail.mission}`,
      detail.title || 'Миссия',
      detail.subtitle || '',
      detail.time || '00:00',
      detail.kills || 0,
      detail.score || 0,
      detail.nextSector || 1,
      detail.nextMission || 1,
      detail.scrapBreakdown,
    );
  }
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

window.addEventListener('open-flying-shop', ((e: CustomEvent) => {
  if (!isGameStarted || !mainMenu.classList.contains('hidden')) return;
  const scene = phaserGame?.scene.getScene('GameScene') as GameScene | undefined;
  if (!scene) return;
  const detail = e.detail || {};

  isGamePaused = true;
  updateJoystickVisibility();
  shopModal.open({
    offers: detail.offers || [],
    purchasedIds: detail.purchasedIds || new Set<string>(),
    getScrap: () => scene.getAvailableShopScrap(),
    onBuy: (offer) => scene.purchaseShopMissile(offer),
    onClose: () => {
      isGamePaused = false;
      updateJoystickVisibility();
      if (phaserGame && !wasPausedByOrientation) {
        const activeScene = phaserGame.scene.getScene('GameScene') as GameScene;
        if (activeScene) {
          activeScene.input.keyboard?.resetKeys();
          if (activeScene.scene.isPaused()) {
            activeScene.scene.resume();
          }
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

// Интерактивный клик/тап по плашке ракетного рывка внизу экрана
addTouchClick(dashTriggerCard, () => {
  window.dispatchEvent(new CustomEvent('request-tank-dash'));
});

// Интерактивный клик/тап по плашке супертанка внизу экрана
addTouchClick(superTriggerCard, () => {
  window.dispatchEvent(new CustomEvent('request-tank-super'));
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
  slot: HTMLElement | null,
  btn: HTMLElement | null,
  timerEl: HTMLElement | null,
  activeClass: 'dashing' | 'active',
  isActive: boolean,
  isReady: boolean,
  fillPercent: number,
  timerText: string,
): void {
  if (!btn) return;
  const clampedFill = Math.max(0, Math.min(100, fillPercent)).toFixed(1);

  slot?.classList.toggle(activeClass, isActive);
  slot?.classList.toggle('cooling', !isActive && !isReady);
  btn.classList.toggle(activeClass, isActive);
  btn.classList.toggle('cooling', !isActive && !isReady);
  btn.style.setProperty('--ability-fill', isActive || !isReady ? clampedFill : '100');

  if (timerEl) {
    timerEl.textContent = timerText;
  }
}

// Синхронизация состояния ракетного рывка с круговой кнопкой способности
window.addEventListener('tank-dash-state', ((e: CustomEvent<{
  cooldown: number;
  maxCooldown: number;
  isReady: boolean;
  isDashing: boolean;
}>) => {
  const state = e.detail;
  if (!state) return;

  const progressPercent = state.maxCooldown > 0
    ? ((state.maxCooldown - state.cooldown) / state.maxCooldown) * 100
    : 0;

  updateAbilityCircleState(
    dashAbilitySlot,
    dashTriggerCard,
    dashTimerText,
    'dashing',
    state.isDashing,
    state.isReady,
    state.isDashing ? 100 : progressPercent,
    !state.isDashing && !state.isReady ? state.cooldown.toFixed(1) : '',
  );
}) as EventListener);

// Синхронизация состояния овердрайва супертанка с круговой кнопкой способности
window.addEventListener('tank-super-state', ((e: CustomEvent<{
  cooldown: number;
  maxCooldown: number;
  duration: number;
  maxDuration: number;
  isReady: boolean;
  isActive: boolean;
}>) => {
  const state = e.detail;
  if (!state) return;

  const durationPercent = state.maxDuration > 0 ? (state.duration / state.maxDuration) * 100 : 0;
  const cooldownPercent = state.maxCooldown > 0
    ? ((state.maxCooldown - state.cooldown) / state.maxCooldown) * 100
    : 0;

  const timerText = state.isActive
    ? state.duration.toFixed(1)
    : !state.isReady
      ? state.cooldown.toFixed(1)
      : '';

  updateAbilityCircleState(
    superAbilitySlot,
    superTriggerCard,
    superTimerText,
    'active',
    state.isActive,
    state.isReady,
    state.isActive ? durationPercent : cooldownPercent,
    timerText,
  );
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

// Инициализация отображения текущей миссии кампании в главном меню
updateMenuCampaignInfo();

// Dev API для быстрой проверки и тестирования переходов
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
    campaignManager.resetCampaign();
    updateMenuCampaignInfo();
  },
  getState: () => campaignManager.getSaveData(),
};

