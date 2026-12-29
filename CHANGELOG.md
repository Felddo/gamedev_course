# CHANGELOG

Короткий журнал работы над проектом. Не нужно писать длинный отчёт.

## Снижение нагрузки на GPU/CPU, фикс зависания после выбора модификаций и откат при смерти

**Что сделано:**
- **Оптимизация рендера, FPS/DPR и энергосбережение:**
  - В [config.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/config.ts) добавлено ограничение частоты кадров `fps: { limit: 60 }` и отключён аппаратный WebGL MSAA (`antialiasGL: false` с сохранением линейной фильтрации); в [deviceUtils.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/deviceUtils.ts) потолок `getGameDpr()` снижен до `1.5`, а в [FlyingShopManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/FlyingShopManager.ts) разрешение текста снижено до `1.5`.
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) и [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) добавлено усыпление игрового цикла (`game.loop.sleep()`) вне активного боя (главное меню, пауза, конструктор, летающий магазин, окно модификаций/способностей, экраны поражения и победы, портретная блокировка).
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) для скрытого главного меню `.main-menu.hidden` задано `display: none`, а с треугольных кнопок способностей (`.ability-circle-btn`, `.ability-ring-progress`, SVG-иконки, анимации) убраны тяжёлые покадровые CSS-фильтры `drop-shadow` и `grayscale`.
  - В [textures.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/textures.ts) и [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts) покадровая отрисовка пламени дюз врагов через `Phaser.Graphics` заменена на переиспользуемый пул спрайтов `enemy_thruster_flame` с пропуском лишних `clear()`.
  - В [AtmosphereManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/AtmosphereManager.ts) и [NeonBarrierManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/NeonBarrierManager.ts) текстуры секторных и пограничных туманностей переведены с `512×512` на `128×128` с уменьшенным размером пятен, более жёстким отсечением по границам камеры (`margin` `520`/`540`) и сниженной частотой обновлений звёзд и пыли.
- **Исправление зависания при взятии модификаторов, способностей и покупок + сброс при смерти:**
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) и [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) переходы паузы и возобновления переведены на синхронные `sys.pause()` / `sys.resume()`, сон цикла для модальных окон уровня/магазина отложен до `'postrender'`, а при пробуждении выполняется `resetDelta()`.
  - В [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts), [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) и [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) снимок уровня `LEVEL_SNAPSHOT_STORAGE_KEY` сохраняется в `localStorage` до победы в миссии и автоматически откатывает взятые модификаторы, способности и уровень при смерти (`triggerGameOver`, `prepareRetry`), выходе в меню или перезагрузке страницы.

## Фикс зависания при первом запуске, интеграция VK Bridge и ребрендинг в «КосмоКрафт»

**Что сделано:**
- **Исправление зависания при первом холодном запуске после сборки корабля:**
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) добавлены отслеживание готовности сцены (`isSceneReady`, `isReady()`) и очередь отложенных переходов `pendingSessionAction`: при открытии конструктора или нажатии «В БОЙ» до завершения `preload()`/`create()` боевая сессия корректно запускается сразу после инициализации сцены без зависания в `isMenuMode`, а `this.scene.resume()` вызывается безусловно.
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts), [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) и [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) добавлен экран догрузки `#sector-loading-overlay` («ЗАГРУЗКА СЕКТОРА...») с автозапуском боя по событию `game-scene-combat-ready` и защитой от паузы во время догрузки.
- **Стабильность боя и соответствие требованиям VK Games / Яндекс Метрики:**
  - В [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts) добавлены проверки активности врагов во всех обратных циклах по `this.enemies`, чтобы гибель босса (удаляющая эскадрилью) или цепной урон по площади не вызывали выход за границы массива.
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) и [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) нативный `window.confirm()` заменён на внутриигровое модальное окно `#modal-reset`, а тупиковый экран выхода (`F5`) — на `#modal-session-ended` с кнопкой возврата в главное меню.
  - В [AbilityManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/abilities/AbilityManager.ts), [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) и [analytics.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/analytics.ts) цели `ability_shift_used`, `ability_q_used` и `ability_e_used` перенесены в единый обработчик активации всех 12 способностей и добавлены SPA-хиты `trackPageView()`.
- **Интеграция VK Mini Apps и пауза при сворачивании:**
  - Добавлен [vkBridge.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/vkBridge.ts) (`initVkBridge()`, `closeVkApp()`, `isVkEmbedded()`) и конфиг [vk-hosting-config.json](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/vk-hosting-config.json); в [package.json](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/package.json) подключены `@vkontakte/vk-bridge`, `@vkontakte/vk-miniapps-deploy` и скрипты `predeploy`/`deploy`.
  - В [audio.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/audio.ts) добавлен `setExternalSuspend()`, а в [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) настроена автопауза боя и отключение звука при `VKWebAppViewHide` / `visibilitychange` / `pagehide`.
- **Ребрендинг проекта в «КосмоКрафт»:**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html), [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css), [README.md](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/README.md), [HomeWork.md](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/HomeWork.md), [ARCHITECTURE.drawio](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/ARCHITECTURE.drawio), [campaignData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/campaignData.ts) и [types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/types.ts) название игры обновлено на «КосмоКрафт».

## Многофазные боссы, новые двигатели и пушки, правка статов для мобильных

**Что сделано:**
- **Переработка боссов кампании и появление после полной зачистки:**
  - Добавлен [BossController.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/BossController.ts) и интегрирован с [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts), [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts), [types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/types.ts), [campaign/types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/types.ts) и [AbilityManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/abilities/AbilityManager.ts).
  - В [campaignData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/campaignData.ts) повышено здоровье всех трёх боссов (`520` / `2200` / `4500` HP).
  - Босс 1 («Ракетный крейсер») получил чередующиеся веерные залпы, кластерные ракеты и фазу 2 с телеграфом рывка-тарана и плазменными минами; Босс 2 («Ударный авианосец») — сдвоенные залпы с упреждением, частый выпуск эскадрильи и энергощит (`isInvulnerable`) с эскортом во 2-й фазе; Босс 3 («Флагманский линкор») — 3 фазы, спиральный огонь, очереди по 3 снаряда, частый призыв эскадрильи, ионный луч с телеграфом, гравитационные воронки и кольцевые залпы.
  - Боссы теперь выходят в сектор только после уничтожения всех рядовых врагов волны; в [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) обновлён счётчик `ДО БОССА` и добавлена индикация фазы и щита на полосе прочности босса.
- **Минималистичное уведомление о появлении босса:**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html), [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) и [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) баннер босса заменён на компактный полупрозрачный треугольник с `!` и подписью `БОСС`, автоматически исчезающий через ~2.1 сек.
- **Новые двигатели и пушки, удаление «силы рывка» и мобильная читаемость характеристик:**
  - В [modulesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/modulesCatalog.ts) и [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) добавлены по 2 новых двигателя и 2 пушки (в каждой категории по 3 обычные, 2 редкие и 1 легендарная детали) и обновлена таблица размеров `MODULE_SPRITE_DIMENSIONS`.
  - Характеристика `dashSpeedMultiplier` («сила рывка») полностью удалена из [modulesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/modulesCatalog.ts), [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) и окна справки.
  - Названия характеристик в карточках модулей сокращены (`HP`, `Неуязв.`, `урон ум.`, `темп`, `КД рывка`), а в [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) отключено обрезание текста в `.stat-line` на телефонах.

## Оптимизация производительности, физика метеоритов, круглые взрывы и сброс корабля после победы

**Что сделано:**
- **Охлаждение деформации метеоритов при частых столкновениях с врагами:**
  - В [MeteorManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MeteorManager.ts) и [types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/types.ts) добавлены `enemyDeformCooldown` (`1.5` сек) и `enemySparkCooldown` (`0.22` сек): при частых или повторных контактах с врагами метеорит больше не деформируется и не дёргает вращение.
- **Устранение миллисекундных фризов и пулинг эффектов:**
  - В [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts) убрана синхронная запись в `localStorage` при подборе каждого кристалла XP (сохранение выполняется при повышении уровня).
  - В [AbilityManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/abilities/AbilityManager.ts), [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) и [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) закэшировано состояние HUD способностей, `getBoundingClientRect()` холста и неизменные трансформации деталей.
  - В [ParticleManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/ParticleManager.ts), [WeaponSystem.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/WeaponSystem.ts), [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts), [MissileTrailRenderer.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MissileTrailRenderer.ts) и [audio.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/audio.ts) внедрён пулинг спрайтов, узлов шлейфа и шумовых буферов Web Audio + троттлинг частых звуков.
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts), [AtmosphereManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/AtmosphereManager.ts), [SpaceStationManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/SpaceStationManager.ts), [ScrapManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/ScrapManager.ts) и [XpManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/XpManager.ts) проверки дистанций переведены на квадрат расстояния и убраны лишние `clear()`/`setStrokeStyle()`.
- **Круглые взрывы врагов и сброс корабля после прохождения кампании:**
  - В [textures.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/textures.ts) и [ParticleManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/ParticleManager.ts) добавлены гладкие круглые текстуры `explosion_flash_circle` и `explosion_ring_circle`, а квадратные осколки в `spawnEnemyDebris()` заменены на круглые частицы из пула.
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts), [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts), [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) и [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) оформлено поздравительное окно завершения кампании с кнопкой `НАЧАТЬ ЗАНОВО` и исправлен полный сброс корабля к дефолтной сборке при рестарте.

## Переработка характеристик модулей, неуязвимости, HP-бара и интерфейса конструктора корабля

**Что сделано:**
- **Отображение бонусного здоровья в HP-баре:**
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) процент прочности в числовом значении теперь считается относительно базового `PLAYER_MAX_HP` (`100`), отображая бонус корпуса (например, `115%` вместо `100%`).
- **Переработка характеристик модулей и механики способностей:**
  - В [modulesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/modulesCatalog.ts) и [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) у корпусов (`body`) убрана броня и щит при получении урона; второй характеристикой добавлена длительность неуязвимости после попадания (`0.2`–`2.0` сек).
  - У кабин (`pilot`) оставлены только `+X% овердрайв` (ускорение перезарядки способностей) и `+X% урон способности`; в [AbilityManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/abilities/AbilityManager.ts) убрано автоматическое усиление урона способностей от уровня игрока и подключено масштабирование от кабины.
  - У крыльев (`wings`) оставлены только 2 характеристики — скорость и поворот; двигатели и пушки оставлены без изменений.
- **Обновление интерфейса конструктора корабля:**
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) и [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) убрана нижняя панель кнопок, верхние кнопки выровнены по размеру в порядке `ЭКРАН` → `СПРАВКА` → `В МЕНЮ` → `В БОЙ` и добавлено модальное окно «Справка» с описанием характеристик модулей.
  - Переработан дизайн карточек модулей (с сохранением адаптивности для телефонов): у купленных деталей скрыта цена и выводится `В АРСЕНАЛЕ` по центру, убраны иконки `🛒` и `🔒` поверх спрайтов, добавлены пунктирные рамки и минималистичные точки-индикаторы для доступных к покупке и закрытых частей.

## Перенос миникарты, сетка модификаторов в HUD, треугольные способности и выделение уровня в окнах прокачки

**Что сделано:**
- **Миникарта в левом углу и сетка из 3 модификаторов в правом углу:**
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) тактический радар (миникарта) перенесён в левый верхний угол с учётом `safe-area-left`.
  - Добавлен [ModsHudController.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/modifications/ModsHudController.ts) и разметка `#mods-hud` в [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) и [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) (подключено в [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts) и [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts)): 3 квадратных слота с иконками модификаторов, толстыми наклонными чертами уровня под каждой иконкой, описанием при наведении/нажатии, отображением поверх размытия паузы (`z-index: 105`) и адаптацией под телефоны.
- **Треугольные способности и отдельное окно выбора способности:**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) и [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) кнопки способностей в правом нижнем углу переделаны из круглых в треугольные с SVG-контуром прогресса, центрированными иконками/таймером и треугольным `drop-shadow` свечением в состояниях перезарядки и активности.
  - В [ShipModificationModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/modifications/ShipModificationModal.ts) и [modifications.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/modifications/modifications.css) окно выбора способности (`.is-ability-mode`) переведено в сине-циановую палитру с треугольными рамками иконок (`.is-triangle`), чтобы визуально отличаться от окон выбора и улучшения модификаций.
- **Очистка текстов и акцент на повышении уровня в окнах прокачки:**
  - В [ShipModificationModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/modifications/ShipModificationModal.ts) и [modifications.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/modifications/modifications.css) убраны нижняя строка «СОВЕТ» и подзаголовок фазы/слота, а в шапке добавлена яркая плашка `▲ ПОВЫШЕНИЕ УРОВНЯ` с бейджем текущего уровня (`УР. X`).

## 12 способностей в треугольном HUD, баланс опыта, магазин с лимитами частей и сбор добычи перед победой

**Что сделано:**
- **12 активных способностей и 3 слота в форме равностороннего треугольника:**
  - Добавлены [abilitiesData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/abilities/abilitiesData.ts) и [AbilityManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/abilities/AbilityManager.ts) со всеми 12 способностями (Ускорение, Овердрайв реактора, Фазовый скачок, Таранное поле, Ракетный веер, Ионный луч, Дрон-турель, Зеркальный купол, Нано-ремонт, Стазис-кокон, ЭМИ-импульс, Сингулярность) и ростом их урона с уровнем игрока (`1 + level * 0.14`).
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html), [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css), [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) и [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) размещены 3 кружка в правом нижнем углу по вершинам равностороннего треугольника с подсказками клавиш `SHIFT`, `Q`, `E` только для ПК.
- **Система уровней, модификаций и опыта:**
  - В [xpConfig.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/xpConfig.ts), [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts) и [ShipModificationModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/modifications/ShipModificationModal.ts) максимум модификаций снижен до 3, добавлен выбор 1 из 3 способностей в начале каждой фазы (без прокачки), а пороги опыта пересчитаны под 18 уровней с учётом уменьшенного числа врагов в [campaignData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/campaignData.ts).
- **Обновление магазина и экономики:**
  - В [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts) магазин появляется дважды за каждую фазу, а расширение лимитов частей корабля (`Пушки`, `Двигатели`, `Корпус`, `Крылья`, макс. 1 раз на категорию) перенесено из наград миссий в магазин.
  - В [ShopModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shop/ShopModal.ts), [shop.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shop/shop.css) и [missilesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shop/missilesCatalog.ts) сделан компактный двухстрочный интерфейс с адаптацией под телефоны, убран урон ракет и повышены цены.
- **Сбор всего опыта и лома перед завершением уровня:**
  - В [ScrapManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/ScrapManager.ts), [XpManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/XpManager.ts) и [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) после убийства последнего врага весь оставшийся опыт и металлолом притягиваются к игроку, и уровень завершается только после их полного сбора.

## Фиксированные волны врагов, рост сложности по уровням и голографическая плашка задачи

**Что сделано:**
- **Ограниченное число врагов на уровень и полная зачистка для победы:**
  - В [campaignData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/campaignData.ts) увеличено количество врагов на всех 15 уровнях (`70`–`384`, включая боссов) и усилен рост `healthMultiplier` с каждым уровнем (`1.0` на `1-1` до `5.5` на `3-5`; HP боссов повышено до `260` / `560` / `1000`).
  - В [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts) добавлен строгий лимит спавна (`totalRegularToSpawn`, `spawnedRegularCount`): враги появляются постепенно небольшими группами с ускоренным интервалом и не удаляются при вылете за край карты.
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) и [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) победа засчитывается только после спавна и уничтожения всех врагов уровня (включая босса на боссовых этапах), а в HUD отображается счётчик `ЦЕЛИ: killsCount / totalEnemies`.
- **Зелёная голографическая плашка боевой задачи:**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html), [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) и [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) добавлена голографическая плашка `#mission-objective-banner` чуть выше середины экрана (`top: 32%`), показывающая при старте уровня требование уничтожить всех врагов и их точное количество.

## Уникальные шлейфы ракет, редкость по фазам, общий счётчик лома, правки магазина, полного экрана и оптимизация

**Что сделано:**
- **Уникальные шлейфы для всех 10 типов ракет (`001`–`010`):**
  - Добавлен [MissileTrailRenderer.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MissileTrailRenderer.ts) и подключён к [WeaponSystem.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/WeaponSystem.ts), [types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/types.ts) и [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts): у каждого типа ракет свой визуальный шлейф (плазменный луч с искрами, ледяные кристаллы, веерные шевроны, зигзаг-рикошет, огненный выхлоп с дымом и углями, ударные кольца, гравитационная спираль, вращающиеся треугольники, двойные лазерные рельсы и ионный реактивный след).
- **Градация редкости ракет по фазам и общий счётчик металлолома:**
  - В [missilesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shop/missilesCatalog.ts) добавлена строгая привязка редкости к фазе (`getRarityForSector`): в фазе 1 — только обычные ракеты, в фазе 2 — только редкие, в фазе 3 — только легендарные.
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) в верхний HUD передаётся общий счётчик металлолома (`getAvailableShopScrap()`) вместо счётчика только за текущую миссию.
- **Летающий магазин и полноэкранный режим:**
  - В [FlyingShopManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/FlyingShopManager.ts) магазин появляется близко к игроку снизу справа (`sphereRadius + 40..75` px).
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) исправлена логика `isStandaloneMode()` и `handleToggleFullscreen()` — повторное нажатие кнопки полного экрана теперь корректно выходит из полноэкранного режима.
- **Оптимизация нагрузки на ПК/смартфоны и сохранение нормальной скорости игры:**
  - В [deviceUtils.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/deviceUtils.ts) и [config.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/config.ts) `getGameDpr()` ограничен `1.5`, отключён MSAA на мобильных устройствах и убран `fps.limit` (вызывавший удвоение `delta` в `TimeStep`), а в [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) добавлено ограничение `seconds` и перевод цикла в `sleep()` в главном меню.
  - В [NeonBarrierManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/NeonBarrierManager.ts), [AtmosphereManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/AtmosphereManager.ts), [FlyingShopManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/FlyingShopManager.ts), [SpaceStationManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/SpaceStationManager.ts), [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts), [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) и [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) убран лишний overdraw и ~189 постоянных твинов, добавлено отсечение объектов вне камеры и троттлинг перерисовки графики/радара, кэшируются DOM-события способностей и убран `backdrop-filter: blur` с боевых кнопок.

## Обновление летающего магазина, метеоритов, звука и крыльев в конструкторе корабля

**Что сделано:**
- **Летающий магазин и экономика по фазам:**
  - В [FlyingShopManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/FlyingShopManager.ts) и [types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/types.ts) увеличена модель магазина (`SHOP_RENDERED_SIZE = 500`), время удержания в жёлтой сфере для входа увеличено до `3.0` сек, а над базой добавлена крупная жёлтая голографическая табличка `SHOP`.
  - В [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts) и [campaign/types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/types.ts) появление магазина привязано к одному разу на фазу (сектор): `1-2` в фазе 1, случайный уровень в фазе 2 (`2-1`–`2-5`) и случайный уровень до `3-5` в фазе 3 (`3-1`–`3-4`).
  - В [missilesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shop/missilesCatalog.ts) цены на ракеты растут от фазы к фазе (`pricesBySector`), а в [ShopModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shop/ShopModal.ts) окно магазина автоматически закрывается сразу после покупки снаряда.
- **Миникарта (тактический радар):**
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) отключено отображение метеоритов на миникарте и добавлены жёлтые стрелочки вокруг иконки магазина, указывающие на него.
- **Метеориты и модификации:**
  - Из [modificationsData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/modifications/modificationsData.ts) и [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) удалена модификация `meteor_shielding` («Противометеоритная броня»).
  - В [MeteorManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MeteorManager.ts) и [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) столкновение с метеоритом всегда наносит `50%` урона от `maxHp` корабля, а сам метеорит при столкновении не исчезает, а физически отскакивает от игрока.
- **Звук и визуальная обратная связь при сборе лома:**
  - В [audio.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/audio.ts) звук сбора металлолома (`playScrapPickup`) сделан мягче и тише, а звук стрельбы (`playCannon`, `playSuperCannon`) — чётче и плотнее.
  - В [ParticleManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/ParticleManager.ts) убрана всплывающая текстовая подпись количества подобранного металлолома.
- **Крылья в конструкторе корабля:**
  - В [modulesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/modulesCatalog.ts) и [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) крылья строго распределены по цветам и редкостям (обычные — только синие, редкие — зелёные, легендарные — красные), и к каждой редкости добавлено по 2 новых крыла (`8 / 6 / 4`).

## Летающий магазин и 10 типов ракет с редкостью и боевыми механиками

**Что сделано:**
- **Летающий магазин и отображение на радаре:**
  - В [FlyingShopManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/FlyingShopManager.ts), [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) и [types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/types.ts) добавлен летающий магазин среднего размера со спрайтом [spaceStation_020.png](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/assets/Sprites/Shop/spaceStation_020.png) и жёлтой сферой вокруг: на миссии `1-2` появляется всегда, на остальных — случайно; при удержании игрока внутри сферы 2 секунды круг заполняется жёлтым и открывает окно магазина.
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) на миникарте добавлен жёлтый шестиугольный значок лома (`drawRadarScrapShopIcon`) для отображения магазина.
- **Окно магазина и система покупок:**
  - Созданы [missilesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shop/missilesCatalog.ts), [ShopModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shop/ShopModal.ts) и [shop.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shop/shop.css), подключённые в [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts), [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts) и [campaign/types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/types.ts).
  - В магазине выпадают 3 случайные ракеты (редкость: синий — обычная, зелёный — редкая, красный — легендарная; чем выше редкость, тем ниже шанс и выше цена; на уровне `1-2` цены снижены), с обводкой по редкости (серая / жёлтая / красная), выделенным показателем урона, модельками, описанием и балансом металлолома сверху справа; вёрстка адаптирована под ПК и мобильные без прокрутки с компактной кнопкой `ВЫЙТИ`.
- **10 типов ракет (`001`–`010`) в бою:**
  - В [WeaponSystem.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/WeaponSystem.ts) и [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts) реализованы все 10 механик: энергетический след (`001`), обновляемое замедление (`002`), веерный разлёт (`003`), 1 рикошет к ближайшей цели (`004`), доп. взрыв (`005`), отталкивающая ударная волна (`006`), гравитационное притяжение (`007`), разлёт 3 снарядами под `120°` (`008`), перехват вражеского снаряда (`009`) и обычная ракета (`010`).

## Сортировка спрайтов ракет, обновление модификаций корабля и летающих станций

**Что сделано:**
- **Сортировка спрайтов ракет в [Missiles](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/assets/Sprites/Missiles):**
  - Все 30 спрайтов ракет распределены по папкам `red`, `green` и `blue`, одинаковые модели получили одинаковые номера `spaceMissiles_001`–`spaceMissiles_010`.
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) обновлён путь импорта ракеты игрока (`green/spaceMissiles_010.png`).
- **Обновление модификаций корабля:**
  - Из [modificationsData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/modifications/modificationsData.ts), [WeaponSystem.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/WeaponSystem.ts) и [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts) удалены модификации `emp_discharge` (электрическая дуга) и `plasma_munitions` (взрыв при попадании).
  - Добавлена модификация `meteor_shielding` («Противометеоритная броня», `-50% УРОН ОТ МЕТЕОРИТОВ`), интегрированная в [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts), [MeteorManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MeteorManager.ts) и [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts).
- **Обновление летающих станций:**
  - В [SpaceStationManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/SpaceStationManager.ts), [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) и [types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/types.ts) подключена автозагрузка спрайтов из [Station](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/assets/Sprites/Station) через `import.meta.glob` со случайным выбором модели и размера (максимальный размер уменьшен в 2 раза — до `310px`).

## Обновление компоновки конструктора корабля, выбор деталей из блока «ЧАСТИ» и скрытие цен у обычных модулей

**Что сделано:**
- **Оформление и порядок блоков в [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts):**
  - Убраны числовые префиксы (`01 //`, `03 //`, `04 //`, `05 //`) из заголовков всех блоков конструктора (`МОДУЛИ`, `ДЕТАЛИ`, `УПРАВЛЕНИЕ`, `ЧАСТИ`).
  - Кнопка `⚡ БАЗОВЫЙ СБОР` перенесена над блоком `УПРАВЛЕНИЕ`, а кнопка `✕ ОЧИСТИТЬ ВСЕ` — над блоком `ЧАСТИ`.
  - В блоке `УПРАВЛЕНИЕ` кнопка `Удалить` размещена над кнопкой `Отразить`.
- **Выбор установленных модулей через блок `ЧАСТИ`:**
  - В `renderLimitsGrid()` и [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) добавлен выбор детали в окне корабля при нажатии на категорию в блоке `ЧАСТИ` (без смещения детали, с циклическим переключением при повторном клике, если деталей несколько).
- **Скрытие цен у обычных деталей:**
  - В `createPartCard()` для всех обычных модулей (`common`) убрано отображение цены, а статус `✓ В АРСЕНАЛЕ` выровнен по центру.

## Привязка стрелок конструктора корабля к фоновой сетке с шагом в полквадратика

**Что сделано:**
- **Позиционирование модулей стрелками по сетке (`◀`, `▼`, `▲`, `▶`):**
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) добавлен метод `getGridMetrics()` для точного вычисления размера ячейки фоновой сетки `.hangar-grid-lines` (`22px` на ПК и вычисленный шаг сетки `9×9` на телефонах) и границ рабочей поверхности `#hangar-drop-surface`.
  - В `stepAlongHalfGrid()` и `nudgeSelectedPart()` заменён прежний фиксированный сдвиг в `5px`: при нажатии стрелки модуль сначала притягивается к ближайшей линии или центру квадрата в направлении движения, а затем сдвигается ровно на полклетки (`cellSize / 2`).
  - Интервал повтора при удержании стрелок в `bindNudge()` настроен на `120 мс`.

## Мобильный конструктор корабля (кнопка «Удалить», скрытие крестика) и чёткий HiDPI-рендеринг HUD и корабля

**Что сделано:**
- **Конструктор корабля на телефонах:**
  - В [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) скрыта кнопка-крестик быстрого удаления `.part-remove-btn` на выделенных деталях внутри отсека сборки для телефонов (`@media` для смартфонов и `body.is-phone`).
  - Кнопка `.sel-tool-btn.btn-danger` («Удалить») в блоке `05` оформлена красной в активном и неактивном состояниях.
- **Чёткость верхней панели HUD и корабля в бою на телефонах (HiDPI):**
  - В [deviceUtils.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/deviceUtils.ts) добавлена функция `getGameDpr()` (до `3x` по `window.devicePixelRatio`).
  - В [config.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/config.ts) холст Phaser переведён на нативное HiDPI-разрешение (`Phaser.Scale.NONE`, буфер `css * dpr`, CSS-масштаб `zoom: 1 / dpr`, автосинхронизация при ресайзе), включены `antialias`, `antialiasGL`, `mipmapFilter: 'LINEAR_MIPMAP_LINEAR'` и отключён `roundPixels`.
  - В [HudScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudScene.ts) и [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) камера HUD синхронизирована с `getGameDpr()` (`origin = 0,0`), вёрстка привязана к логическим размерам экрана, а `HUD_TEXT_RESOLUTION` повышен до `3–6`.
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) зум камеры и зоны касания приведены к `getGameDpr()`, а в `startFollow` отключено округление пикселей.

## Исправление дрожания HUD, наложения кнопки паузы на мобильных и полного экрана на iPhone

**Что сделано:**
- **Устранение тряски цифр и надписей на верхней панели HUD:**
  - Создана выделенная статичная сцена [HudScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudScene.ts) (`zoom = 1`, `scroll = 0`, без тряски от `cameras.main.shake(...)`), подключённая в [config.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/config.ts) и управляемая из [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts).
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) координаты плашек и элементов округлены до целых пикселей, для счётчиков (`hpText`, `timerText`, `killsText`, `scrapText`) использован моноширинный шрифт `'JetBrains Mono'`, а обновление текстов (`setTextCached`) выполняется только при изменении значения.
- **Предотвращение наложения кнопки паузы на HP-бар на мобильных:**
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) для `.is-phone .top-esc-btn` скрыт текст `ESC` (оставлена компактная кнопка паузы `32×28px`) и добавлены переменные `--safe-area-left` / `--safe-area-right`.
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) метод `layoutHud()` измеряет правую границу `#btn-top-esc` (`getPauseButtonRightEdge`) и отступ `getSafeAreaRight()`, гарантируя расположение HP-бара строго правее кнопки паузы даже на устройствах с вырезами и Dynamic Island.
- **Поддержка полноэкранного режима на iPhone и iOS:**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) добавлены PWA мета-теги (`apple-mobile-web-app-capable`, `mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`) и окно-подсказка `#modal-ios-fullscreen`.
  - В [deviceUtils.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/deviceUtils.ts) добавлены `isIPhoneDevice()` и `isIosDevice()`.
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) реализован кроссбраузерный Fullscreen API (с префиксами `webkit`/`moz`/`ms`), определение `standalone`-режима, слушатель `visualViewport` и безопасный fallback для iPhone Safari (сворачивание панели скроллом и показ инструкции добавления на экран «Домой» вместо ошибки `TypeError`).

## Обновление интерфейса конструктора корабля, круглые кнопки способностей и голографический HUD

**Что сделано:**
- **Конструктор корабля (блок 01, блок 04 и иконки категорий):**
  - В [partsCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/partsCatalog.ts) категория `Тело` (`body`) переименована в `Корпус` и размещена выше категории `Кабина` (`pilot`).
  - Перерисованы все 5 SVG-иконок категорий в блоке `01 // МОДУЛИ`, чтобы они точнее повторяли силуэты реальных спрайтов деталей (`Корпус`, `Кабина`, `Крылья`, `Двигатели`, `Пушки`).
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) и [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) добавлена подсветка соответствующей категории в блоке `04 // ЧАСТИ` при выборе детали корабля (`renderLimitsSelection()`, класс `.limit-chip.selected`).
- **Круглые кнопки способностей (`SHIFT` и `Q`):**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html), [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) и [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) кнопки форсажа (`SHIFT`) и овердрайва (`Q`) переделаны в круглые кнопки с плавным круговым заполнением (SVG-кольцо прогресса и радиальный сектор) и таймером в центре во время перезарядки и действия.
  - Для ПК кружки увеличены до `124×124px` с подписями клавиш `SHIFT` и `Q` под ними; для телефонов и сенсорных устройств размер адаптирован до `62×62px`, а подсказки клавиш скрыты.
- **Радиус поражения корабля и верхняя панель HUD в стиле зелёной голограммы:**
  - В [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) круг радиуса поражения (`drawAttackRangeCircle`) оформлен в минималистичном изумрудно-голографическом стиле (`0x10b981`, `0x34d399`, `0x6ee7b7`) с заметной полупрозрачной областью внутри, мягким ореолом, дугами по осям и плавным вращением контура.
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) переработана верхняя боевая панель: добавлены сканлайны, скошенные голографические модули (`drawHoloPod`) с тактическими уголками для `HP`, `ЦЕЛИ`, `ВРЕМЯ БОЯ`, `МЕТАЛЛОЛОМ` и `ЭТАП`, а также сегментированная шкала прочности корабля.

## Подключение Яндекс Метрики и аналитики игровых событий

**Что сделано:**
- **Подключение счётчика Яндекс Метрики (`114661784`):**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) размещён код счётчика в начале `<body>` с однократной инициализацией.
- **Единый модуль аналитики `track()`:**
  - Создан [analytics.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/analytics.ts) с функцией `track()`, логированием `[Analytics]` в `DEV`-режиме, версией `game_version: "0.5.0"` и безопасной обработкой недоступности `ym`.
- **Игровые события и защита от дублирования:**
  - В [types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/types.ts) и [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts) добавлены `runId`, сохранение суммарного времени сборки и флаги однократной отправки событий.
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) реализован накопительный учёт времени в конструкторе (`shipBuilderStartTime`, `totalShipBuilderTime`).
  - В [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts), [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) и [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) подключены события `first_modification_reached`, `ship_builder_total_time`, `ability_shift_used`, `ability_q_used`, `mission_2_1_reached`, `campaign_completed`, `campaign_replay_started` и `game_over`.

## Запрет входа в бой при наличии оторванных деталей корабля (точная геометрическая проверка SAT)

**Что сделано:**
- **Удаление старой неработающей проверки связности деталей:**
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) полностью удалена прежняя эвристическая проверка на основе огромных прямоугольников допуска (84px), из-за которой оторванные модули ошибочно считались соединенными даже на противоположных краях ангара.
- **Новая геометрически точная проверка касания на основе SAT (Separating Axis Theorem):**
  - Добавлена таблица точных размеров спрайтов (`MODULE_SPRITE_DIMENSIONS`) для всех 38 доступных модулей корабля с учетом их масштаба (до 66px).
  - Реализован алгоритм проверки пересечения ориентированных полигонов деталей (`doPartsTouch`) с учетом фактического угла поворота (0–315°) и минимального допуска стыковки (5px). Если между модулями есть видимый воздушный зазор, касание физически не засчитывается.
  - Построен строгий алгоритм связности графа (BFS от корпуса/кабины): все установленные детали должны образовывать единую монолитную конструкцию.
- **Строгая блокировка запуска в бой и тактическая индикация:**
  - В `tryLaunch()` проверка связности выполняется в первую очередь: если хоть одна деталь стоит отдельно от корабля, переход в боевой режим гарантированно блокируется, воспроизводится звук ошибки `playHit()`, а во всплывающем уведомлении указываются названия оторванных модулей.
  - В [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) для оторванных модулей добавлен визуальный бейдж `⚠️ ОТОРВАН` и пульсирующая красная подсветка без искажения углов поворота спрайтов.

## Сетка конструктора корабля 9х9 для телефонов и мгновенное уведомление об ориентации экрана

**Что сделано:**
- **Окно сборки корабля 9х9 квадратиков для телефонов:**
  - В [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) размер отсека сборки (`--ship-bay-size`) для смартфонов переведен на ровно **9х9 квадратиков** (198px при размере клетки 22px).
  - Сетка чертежа (`.hangar-grid-lines`) настроена на `calc(100% / 9) calc(100% / 9)` для гарантированного отображения ровно 9х9 ячеек без обрезания клеток.
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) адаптировано базовое позиционирование для телефонов (центр отсека: 99px) и добавлен механизм `ensurePartsInBay()` для автоцентрирования и предотвращения выхода деталей за границы сетки 9х9 при открытии сборки с ПК.
- **Мгновенное уведомление о переходе в горизонтальный режим при входе с телефона:**
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) устранено ограничение, блокировавшее показ предупреждения в главном меню (`!isGameStarted || !mainMenu.classList.contains('hidden')`).
  - Добавлена мгновенная проверка ориентации `checkOrientation()` при инициализации страницы, по событию `DOMContentLoaded`, первому касанию `touchstart`, а также по событиям `resize` и `orientationchange`.
  - В [deviceUtils.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/deviceUtils.ts) функция `isMobileOrTabletDevice()` усилена проверками `isMobilePhone() || isTabletDevice()`.

## Настройка размеров отсека сборки корабля: уменьшение для ПК и увеличение для телефонов

**Что сделано:**
- **Уменьшение окна сборки корабля для ПК мониторов:**
  - В [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) размер отсека сборки (`--ship-bay-size`) уменьшен с 450px до **350px** (`min(350px, max(240px, calc(100vh - 240px)))`).
  - Окно сборки стало более компактным и аккуратным, предотвращая излишнее растягивание панелей управления (блок 05) и лимитов (блок 04).
- **Увеличение окна сборки корабля для телефонов:**
  - Для смартфонов максимальный размер отсека сборки (`--ship-bay-size`) увеличен с 260px до **295px** (`clamp(150px, min(calc(100dvh - 74px), calc(59vw - 122px)), 295px)`).
  - Пропорции экрана перераспределены (левая половина — 41%, правая половина с ангаром — 59%), ширина боковых колонок 04 и 05 оптимизирована до 56px, высвободив максимум пространства для сборки космолёта.

## Увеличение модулей в блоке 03, отступов окна конструктора и отступов в блоках 04 и 05

**Что сделано:**
- **Увеличение карточек модулей в блоке 03 (Детали) на смартфонах и планшетах:**
  - В [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) для мобильных устройств размер контейнера превью деталей (`.part-preview-wrap`) увеличен с 32px до **48px**, а изображения (`.part-preview-img`) — с 28px до **44px**. Увеличены шрифты названий, характеристик и цен модулей, а также заголовков колонок редкости.
  - Для планшетов превью увеличено с 50px до **64px**, а изображения — с 46px до **58px**.
- **Увеличение внешних отступов общего окна конструктора от краёв экрана:**
  - На десктопе отступы бэкдропа увеличены до **24px**, максимальная ширина окна установлена в `min(92vw, 1460px)`, максимальная высота — в `min(90vh, 850px)`.
  - На планшетах отступы бэкдропа увеличены до **20px 28px**, максимальная ширина окна — `calc(100vw - 48px)`.
  - На смартфонах боковые отступы бэкдропа увеличены до **16px**, максимальная ширина окна — `calc(100vw - 32px)`.
- **Увеличение расстояний между элементами и колонками блоков 04 и 05:**
  - Увеличены промежутки между кнопками действий в блоке 05 (`.sel-tools`) и чипами лимитов в блоке 04 (`.hangar-limits-grid`).
  - Увеличены внутренние отступы панелей `.panel-col-body`, а также расстояния между колонками (`.hangar-bay-wrapper`, `.hangar-side-col`, `.hangar-center-col-wrapper`) на десктопе, планшетах и смартфонах.

## Синхронизация масштаба модулей корабля между конструктором и игрой

**Что сделано:**
- **Одинаковый размер модулей корабля на всех устройствах:**
  - В [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) для мобильных устройств и планшетов установлен такой же размер модулей корабля (`.dropped-part-wrap img`: 66px), как и на мониторах.
  - Устранено визуальное несоответствие между конструктором и боем: ранее уменьшенные до 30–38px модули на телефонах приводили к искажению пропорций и наложению деталей при запуске корабля в Phaser (где спрайты всегда рендерятся в стандартном размере 66px). Теперь собранный в конструкторе корабль на смартфонах и планшетах выглядит точно так же, как в реальном полёте.
  - Кнопка удаления детали (`.part-remove-btn`) адаптирована под стандартный размер (18px) для удобного нажатия.

## Обновление конструктора корабля: оконный режим для мобильных/планшетов, перенос кнопок под блоки 05 и 04, увеличение окна сборки

**Что сделано:**
- **Оконный режим для мобильных устройств и планшетов:**
  - В [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) конструктор корабля теперь отображается в виде центрированного всплывающего окна с боковыми отступами (как в окне выбора модификаций, но с более компактными отступами).
  - Восстановлены рамки, скругления (border-radius) и голографические эффекты окна на всех типах портативных экранов.
- **Увеличение окна сборки корабля:**
  - Размер отсека сборки (`--ship-bay-size`) существенно увеличен: на смартфонах максимальный размер увеличен с 215px до **270px**, на планшетах — до **380px**, на десктопе — до **450px**.
  - На мобильных устройствах масштаб установленных деталей увеличен до **38px** для более комфортной расстановки.
- **Перенос и прямоугольная форма кнопок «Базовый сбор» и «Очистить все» (для всех устройств):**
  - Кнопка *«БАЗОВЫЙ СБОР»* (`#shipyard-btn-preset`) перенесена непосредственно под **Блок 05** и выполнена в виде прямоугольной кнопки с переносом строки после слова «БАЗОВЫЙ» (`⚡ БАЗОВЫЙ<br>СБОР`).
  - Кнопка *«ОЧИСТИТЬ ВСЕ»* (`#shipyard-btn-clear`) перенесена непосредственно под **Блок 04** и выполнена в виде прямоугольной кнопки с переносом строки после слова «ОЧИСТИТЬ» (`✕ ОЧИСТИТЬ<br>ВСЕ`).
  - Нижняя отдельная панель `.hangar-controls-bar` под стрелками удалена, что высвободило ценное вертикальное пространство для отсека сборки космолёта.
- **Увеличение текста в блоках 05 и 04:**
  - В **Блоке 05** (Управление) и **Блоке 04** (Части) увеличены шрифты заголовков, кнопок действий и индикаторов лимитов: на десктопе до **11–11.5px**, на планшетах до **9.5–10px**, на смартфонах до **7–7.5px**.

## Оптимизация навигации верфи: удаление колонки 02 и вертикальная компоновка колонки 01

**Что сделано:**
- **Полное удаление колонки 02 (Разделение):**
  - Из [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) и [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) полностью удалена промежуточная колонка 02 (`#col-subfolders`).
  - Освободившееся место полностью передано **колонке 03 (Детали)** (`#col-parts`):
    - На мониторах/десктопе ширина колонки деталей увеличена до **480px** (с 335px), что дало свободное пространство для 3 колонок редкости деталей.
    - На планшетах колонка расширена до **390px** (с 290px).
    - На мобильных устройствах колонка занимает всю оставшуюся часть левой половины (50%) экрана.
- **Обновление структуры колонки 01 (Модули) для всех устройств:**
  - На всех типах экранов (мониторы, планшеты, смартфоны) кнопки категорий модулей получили единую вертикальную компоновку сверху вниз:
    1. **Значок категории** (SVG иконка).
    2. **Указание части** (название категории: *«Кабина»*, *«Тело»*, *«Крылья»*, *«Двигатели»*, *«Пушки»*).
    3. **Количество частей** (динамический индикатор установленных и доступных частей, например *«1/1»*, *«0/2»*, *«2/2»*).
  - Для смартфонов отображение названий категорий восстановлено с адаптированным чётким размером шрифта (6px).

## Реорганизация конструктора корабля и полная адаптивность для смартфонов и планшетов

**Что сделано:**
- **Реорганизация правой части конструктора:**
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) и [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) окно сборки космолёта (`.shipyard-center-bay`) отцентрировано по середине правой части экрана с сохранением пропорций 1:1.
  - Над окном сборки размещено сообщение-подсказка: *«Создай свой корабль, перемещая части в это поле»* (`.shipyard-field-prompt`), ширина которого строго соответствует окну.
  - Слева от окна сборки размещён **Блок 05** (Управление слоями, поворотами, отражением и удалением деталей), по высоте равный окну сборки и суженный по ширине.
  - Справа от окна сборки размещён **Блок 04** (Требуемое количество частей), по высоте равный окну сборки. Из названий категорий полностью удалены эмодзи.
  - Под окном сборки установлены 4 кнопки со стрелками (`#hangar-nudge-bar`) для перемещения деталей, точно совпадающие по ширине с окном.
  - Под стрелками размещена панель действий: слева — кнопка *«БАЗОВЫЙ СБОР»*, справа — кнопка *«ОЧИСТИТЬ ВСЕ»*.
- **Разделение экрана на две равные половины (50% / 50%) для смартфонов:**
  - В [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) экран на смартфонах строго делится на две равные половины:
    - **Левая половина (50%)** (`.shipyard-columns-flow`): Блок 01 (Модули), Блок 02 (Разделение) и Блок 03 (Детали с 3 колонками редкости).
    - **Правая половина (50%)** (`.shipyard-center-col`): сообщение сверху, средний ряд `[Блок 05 | Окно сборки | Блок 04]`, блок стрелок и нижняя панель кнопок.
- **Устранение перекрытий блоков:**
  - Ряд `.hangar-bay-wrapper` переведён на flexbox (`display: flex; align-items: stretch; justify-content: center`). Блоки 05 и 04 находятся в нормальном потоке документа по бокам от окна, благодаря чему физически исключено любое перекрытие или вылезание за границы экрана.
  - Высота Блока 05 и Блока 04 автоматически растягивается на 100% высоты окна сборки.
- **Масштабирование элементов и шрифтов для телефонов (только для смартфонов):**
  - Превью деталей в карточках каталога уменьшены с 66px до **32px** (модельки: 28px).
  - Модули внутри окна сборки уменьшены до **30px** для удобной расстановки.
  - Шрифты названий модулей уменьшены до **5.5px**, статы — до **4.8px**, цены и бейджи — до **4.5–5px**.
  - Кнопки Блока 05 и чипы Блока 04 оптимизированы под размер шрифта **5.5–6px**.
  - Высота кнопок стрелок и панели действий уменьшена до 20px с сохранением удобного тач-отклика.
  - Нижний дублирующий футер конструктора на смартфонах скрыт для экономии вертикального пространства.
- **Адаптивность для планшетов (769px – 1100px):**
  - Сбалансированы размеры отсека сборки (до 290px), превью модулей (50px) и шрифтов (8–9px) для комфортной сенсорной игры.

## Заметное уведомление и кнопка перехода в полноэкранный режим в главном меню

**Что сделано:**
- **Заметный голографический блок уведомления справа от кнопки запуска:**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) справа от кнопки «НАЧАТЬ КАМПАНИЮ / ПРОДОЛЖИТЬ» (`btn-start`) размещен блок с рекомендацией: *«Для лучшего ощущения включите полноэкранный режим»*.
  - В блок встроена дублирующая кнопка перехода в полноэкранный режим (`#btn-menu-fullscreen`).
- **Компактность и перенос строк:**
  - В тексте уведомления добавлен перенос строки: *«Для лучшего ощущения»* / *«включите полноэкранный режим»*.
  - В кнопке переключения текст также компактно разбит на две строки: *«НА ВЕСЬ»* / *«ЭКРАН»*.
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) обновлено свойство `white-space: normal` и настроен межстрочный интервал `line-height: 1.25`, благодаря чему блок стал существенно компактнее по ширине и идеально гармонирует по высоте с кнопкой старта.
- **Голографический неоновый стиль и анимация:**
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) для блока уведомления настроен привлекающий внимание стиль: янтарно-золотой контур с пульсирующим неоновым свечением (`noticeGlowPulse`), сканлайнами, акцентным значком и угловыми скобками в стилистике интерфейса игры.
  - Настроена плавная адаптивность для мобильных и узких экранов (при ширине < 720px элементы аккуратно перестраиваются вертикально).
- **Синхронизация состояния полного экрана:**
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) реализована функция `syncFullscreenUI()`, синхронизирующая как кнопку в окне настроек, так и кнопку в главном меню, а также реагирующая на системные события `fullscreenchange` (включая переключение по F11 и Esc).
  - При активном полноэкранном режиме блок переходит в спокойный изумрудный статус с надписью *«Полноэкранный режим активирован»*, а кнопка меняет действие на *«ВЫЙТИ»*.

## Оптимизация окна завершения миссии: выравнивание и уменьшение высоты блоков, очистка строк металлолома

**Что сделано:**
- **Очистка блока добытого металлолома:**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) из блока «ДОБЫТЫЙ МЕТАЛЛОЛОМ» удалены 3 строчки детализации: «сбитые противники», «награда за сектор», «ликвидация флагмана (босс)».
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) очищены неиспользуемые селекторы и привязки к удалённым элементам при сохранении отображения суммарного металлолома («ВСЕГО ЗА ВЫЛЕТ») и общего баланса («БАЛАНС МЕТАЛЛОЛОМА»).
- **Одинаковая высота и компактность блоков «Время миссии», «Ликвидировано», «Добытый металлолом»:**
  - Удалён внешний заголовок `ПОКАЗАТЕЛИ // COMBAT STATS`, смещавший левую колонку относительно правой панели наград.
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) блоки карточек («ВРЕМЯ МИССИИ», «ЛИКВИДИРОВАНО») и панель «ДОБЫТЫЙ МЕТАЛЛОЛОМ» выровнены по единой базовой линии с одинаковой высотой и единым растяжением колонок (`height: 100%`).
  - Уменьшена высота всех трёх блоков (~80px на десктопе и ~70px на смартфонах вместо прежних ~170–180px) за счёт оптимизации внутренних отступов и компактного расположения элементов.

## Редизайн и повышение чёткости верхней панели: удаление надписи сектора, синий стиль целей, смещение HP и кристальная четкость

**Что сделано:**
- **Кристальная четкость и устранение замыливания панели HUD:**
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) для всех текстовых элементов задано высокое разрешение растеризации холста `HUD_TEXT_RESOLUTION = Math.max(3, Math.min(4, Math.ceil((window.devicePixelRatio || 1) * 1.5)))` (3x–4x суперсэмплинг). Текст теперь рисуется идеально чётким векторным контуром без мыла и пикселизации при любом отдалении камеры.
  - В [config.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/config.ts) в конфигурацию Phaser добавлено свойство `roundPixels: true` для целочисленного выравнивания текстур и исключения субпиксельного размытия граней WebGL-шейдерами.
  - Убран мерцающий твин альфы `targets: this.hudGraphics, alpha: { from: 0.86, to: 1.0 }`, создававший оптическое ощущение размытия и дрожания краёв.
  - Задана плотная высококонтрастная фоновая заливка плашки `0x020a07` с прозрачностью 0.98, исключающая просвечивание фоновых звёзд и потерю контраста.
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) для холста игры добавлены правила антиалиасинга шрифтов (`-webkit-font-smoothing: antialiased`, `-moz-osx-font-smoothing: grayscale`, `text-rendering: optimizeLegibility`).
- **Синий блок этапа (очистка от надписи «Сектор х»):**
  - Полностью убрана надпись «СЕКТОР x» (`phaseLabel.setVisible(false)` и `setText('')`).
  - Оставлено только название этапа («ЭТАП 1-1», «БОСС 1-5»), которое теперь аккуратно отцентрировано по вертикали и горизонтали внутри синей плашки.
- **Блок целей миссии (синий стиль и удаление стикера):**
  - Блок целей переоформлен в едином синем стиле этапа:
    - Фон: `0x0c2438` (альфа 0.95).
    - Рамка: неоновый синий контур `0x38bdf8` (1.5px, скругление 4px).
    - Верхний световой акцент: полоска `0x7dd3fc` (2px).
    - Метка: `color: '#7dd3fc'`.
    - Значение: `color: '#f0f9ff'` с синей тенью/обводкой `stroke: '#0c4a6e'`.
  - Убран стикер/эмодзи 🎯 из всех состояний: теперь отображается лаконичный чистый текст «ЦЕЛИ», «ДО БОССА» и «СБИТО ВРАГОВ».
- **Смещение полоски жизней (HP) правее кнопки паузы:**
  - Кнопка паузы `[ESC]` сохранена без изменений.
  - Начальная координата полоски HP (`hpStartX`) увеличена на смартфонах до `88px` (на десктопе до `96px`), обеспечивая чистый зазор в ~44px между правой гранью кнопки паузы и индикатором HP. Наложение полностью исключено.

**Что сделано:**
- **Устранение смещения панели вниз и сжатия ширины из-за зума камеры:**
  - В Phaser 3/4 при отдалении камеры (`zoom < 1.0`) элементы с `setScrollFactor(0)` смещались к центру камеры (панель сползала вниз, отступала от левого/правого краёв и сжималась по ширине).
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) все элементы интерфейса (фоновая графика панели, HP-бар, таймер, цели, металлолом, этап, полоса босса и тактический радар) объединены в единый экранный контейнер `hudContainer`.
  - Реализован метод `syncZoomTransform()`, рассчитывающий компенсацию зума камеры:
    $$\text{scale} = \frac{1}{\text{zoom}}, \quad X = c_x - \frac{c_x}{\text{zoom}}, \quad Y = c_y - \frac{c_y}{\text{zoom}}$$
    Благодаря этому координаты внутри контейнера строго совпадают с физическими пикселями экрана 1-в-1:
    - Верхняя плашка строго зафиксирована у верхнего края экрана ($Y = 0$).
    - Панель растянута на 100% всей длины/ширины экрана телефона ($X = 0 \dots \text{width}$).
    - При отдалении камеры в бою верхняя панель и радар остаются неподвижными и идеально привязанными к границам экрана.
- **Увеличение шрифтов на верхней панели:**
  - Устранен эффект двойного уменьшения текста от отдаления камеры.
  - Высота панели на смартфонах увеличена до 42px, а шрифты сделаны четкими и крупными:
    - Таймер боя: **16px** (было 11px).
    - Цели миссии: **15px** (было 11px).
    - Металлолом: **15px** (было 11px).
    - Этап / Сектор: **14px** (было 10px).
    - Здоровье (HP): **12px** (было 9px), полоска увеличена до 75px $\times$ 11px.
    - Подписи категорий: **10px** (было 7.5px).
    - Текст босса: **11px** с высотой полосы 15px.
    - Радар сектора: размер 115px со шрифтом координат и метки **10px**.
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) кнопка паузы `[ESC]` увеличена (высота 28px, шрифт `10.5px`), идеально сочетаясь с высотой панели 42px.

## Адаптация геймплея для смартфонов: уменьшение шрифтов верхней панели и увеличение обзора камеры

**Что сделано:**
- **Разделение типов устройств (Смартфон vs Планшет vs Десктоп):**
  - В новом модуле [deviceUtils.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/deviceUtils.ts) реализована функция `isMobilePhone()`, отделяющая смартфоны от планшетов (iPad, iPadOS, Android Tablet) и ПК:
    - Исключаются планшеты Apple (iPad и десктопный User-Agent iPadOS Safari с `maxTouchPoints > 1`).
    - Исключаются Android-планшеты (наличие токена `Android` без токена `Mobile` в User-Agent).
    - Исключаются устройства с наименьшей стороной экрана $\ge 600\text{px}$ (планшеты, сенсорные мониторы, ноутбуки).
    - Подтверждаются мобильные телефоны с сенсорным экраном и наименьшей стороной экрана $< 520\text{px}$ (в ландшафте 360–430px).
  - Реализована функция `updateDeviceClasses()`, добавляющая класс `.is-phone` на `document.body` для точечной CSS-стилизации.
- **Уменьшение шрифта и оптимизация верхней панели HUD для смартфонов:**
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) для смартфонов (`isPhone`):
    - Высота верхней панели `topBarHeight` снижена с 44px до 36px, освобождая вертикальное пространство экрана.
    - Шрифты таймера боя, счетчика целей, лома и этапа уменьшены до `10px`–`11px` (было до `15px`–`17px`).
    - Подписи категорий уменьшены до `7.5px`–`8px` (было `9px`–`11px`).
    - Бейдж здоровья и полоска HP уменьшены по высоте до `8px` с шрифтом `9px`.
    - Текст индикатора босса уменьшен до `8.5px`, высота полосы босса оптимизирована до `13px`.
    - Радар сектора уменьшен со 115–140px до 100px с уменьшением шрифтов координат и метки до `8px`.
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) для кнопки паузы `.is-phone .top-esc-btn` задан компактный профиль (высота плашки 26px, шрифт `8.5px`, иконка паузы 9px).
  - На планшетах и десктопах сохранены стандартные комфортные размеры шрифтов и панелей.
- **Увеличение обзора камеры на смартфонах:**
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) реализован расчет целевого зума камеры `getTargetCameraZoom()`:
    - На смартфонах камера отдаляется до зума `0.62`–`0.70` (в зависимости от высоты экрана `height / 570`), что увеличивает поле обзора игрока на 45–60% по вертикали и горизонтали (видимая вертикальная область составляет ~570–600px вместо 360–400px при зуме 1.0).
    - Игрок заблаговременно видит приближающиеся метеориты, вражеские истребители, космические базы и лазерные лучи.
    - Масштаб камеры автоматически обновляется при запуске боя (`startCombatSession`), выходе из верфи (`resumeCombatSessionFromBuilder`) и изменении размера окна (`resize`).
    - На планшетах и ПК масштаб камеры сохранен стандартным (`1.0`).

## Очистка окна настроек: удаление плотности метеоров и блока управления

**Что сделано:**
- **Окно настроек (`#modal-settings`):**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) удалена строка с настройкой «Количество метеоритов в фазах» (`#toggle-meteor-density-btn`) и полностью удален блок-памятка «Управление в бою» (`.modal-hud-box`).
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) удалены связанные переменные, массив пресетов `METEOR_PRESETS` и обработчик клика переключения плотности метеоритов. При этом генерация и физика метеоритов в игре полностью сохранены в неизменном виде в [MeteorManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MeteorManager.ts).
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) удалены неиспользуемые стили блока памятки по управлению (`.modal-hud-box`, `.modal-controls-list`).

## Адаптивность главного меню: смещение кнопок правее и уменьшение текста на мобильных устройствах

**Что сделано:**
- **Смещение кнопок главного меню правее:**
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) для блока кнопок `.holo-nav` задан отступ вправо (`margin-left: 24px` на десктопе, `14px` на мобильных экранах и `10px` на компактных устройствах), что сместило кнопки правее от края экрана и устранило обрезание левой грани.
  - Увеличена полезная ширина кнопок `.holo-btn` (`310px`), скос плашки `.holo-plate` оптимизирован до `-10deg`, уменьшены внутренние отступы и добавлена защита от переполнения строк (`white-space: nowrap; text-overflow: ellipsis`), благодаря чему длинные статусы миссий и заголовки не выходят за рамки.
- **Масштабирование и уменьшение текста главного меню на мобильных устройствах:**
  - В медиа-запросе `@media (max-height: 540px), (max-width: 820px)` уменьшены размеры шрифтов элементов меню:
    - Заголовок игры `.hud-game-title`: `clamp(19px, 4.2vw, 26px)` (было `clamp(22px, 3.6vw, 38px)`).
    - Подзаголовок `.hud-game-subtitle`: `9.5px` (было `12px`).
    - Статусный бейдж `.hud-status-badge` и счетчик лома `.hud-scrap-badge`: `9px` (было `11px`).
    - Заголовки кнопок `.holo-title`: `13px` (было `14px-18px`).
    - Подзаголовки кнопок `.holo-sub`: `8.5px` (было `9.5px-10px`).
    - Индексы кнопок `.holo-index`: `11px` (было `13px`).
    - Текст футера `.hud-footer`: `9px` (было `11px`).
  - Добавлена секция для компактных мобильных экранов (`@media (max-width: 480px), (max-height: 400px)`), снижающая заголовки кнопок до `11.5px`, подзаголовки до `7.5px` и ширину кнопки до `min(230px, 96vw)`.
  - Отключен визуальный сдвиг `:hover` на сенсорных устройствах (`@media (hover: none) and (pointer: coarse)`), исключающий нежелательные скачки кнопок при касании.

## Мобильная адаптация, виртуальный сенсорный джойстик, контроль ориентации экрана и исправление цепочки запуска боя

**Что сделано:**
- **Виртуальный аналоговый джойстик (`VirtualJoystick`) и сенсорное управление:**
  - В [VirtualJoystick.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/VirtualJoystick.ts) разработан сенсорный джойстик для левого нижнего угла экрана с нормализацией вектора хода (0.0–1.0), автоматическим возвратом стика в центр и захватом указателя через Pointer Events (`setPointerCapture`, `lostpointercapture`, `pointercancel`).
  - В [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) внедрены методы `setJoystickVector` и `resetJoystick`: реализовано бесшовное совмещение управления с клавиатуры и стика с сохранением всех модификаторов скорости, апгрейдов и плавного поворота корабля.
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) добавлены защитные «мёртвые зоны» в углах экрана: касания в области джойстика (слева снизу) и панелей способностей (справа снизу) не сбивают фокус стрельбы и не выбирают космические базы.

- **Контроль ориентации экрана (Orientation Lock & Warning):**
  - В [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) и [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) создан голографический оверлей `#orientation-warning` с векторной CSS-анимацией поворота смартфона (`@keyframes phoneTiltAndTurn`), требующий горизонтального положения экрана.
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) реализована функция `checkOrientation()`: при перевороте в портретный режим игра ставится на паузу, а джойстик скрывается; при возврате в альбомную ориентацию предупреждение закрывается, холст Phaser калибруется (`scale.refresh()`), а бой возобновляется. На десктопе оверлей отключен.

- **Адаптивный HUD и боевой радар:**
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) радар адаптирован под разрешение экрана (160px $\rightarrow$ 140px $\rightarrow$ 115px) с безопасными отступами от верхней панели.
  - Полоска прочности корабля динамически масштабируется от 140px до 65px; внедрены компактные метки (`HP`, `⚙ МЕТАЛЛ`) и сбалансированное распределение центральных блоков (цели, таймер, лом) для экранов уже 850px и 680px.

- **Адаптация верфи, модальных окон и поддержка Safe Area:**
  - В [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) и [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) внедрена поддержка вырезов экранов через `env(safe-area-inset-*)` и единиц высоты `100dvh`, предотвращающих скачки верстки при скрытии/появлении панелей мобильных браузеров.
  - Панели способностей (рывок и овердрайв) перенесены в правый нижний угол под большой палец правой руки; на сенсорных устройствах (`touch-device`) текстовые подсказки клавиш `[SHIFT]` и `[Q]` скрываются.
  - Модальные окна (пауза, настройки, верфь, экраны дебрифинга) оптимизированы под экраны с малой высотой (`max-height: 540px`). Добавлен микромасштаб `:active` (`scale(0.96)`) для тактильного отклика на касания.

- **Критическое исправление цепочки запуска боевой сессии:**
  - В [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) вызов `this.positionRadar()` перенесён в конец `createHud()` строго после создания всех элементов радара (`radarBg`, `radarLabel`, `coordsText`, `radarGraphics`), добавлены защитные проверки на существование объектов. Это устранило фатальную ошибку `Cannot read properties of undefined (reading 'setSize')`, прерывавшую `GameScene.create()`.
  - Устранено зависание на стандартном корабле: восстановлена нормальная работа цепочки перехода `launchGame()` $\rightarrow$ открытие верфи $\rightarrow$ запуск боя со снятием сцены с паузы.
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) и [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) вызовы `scene.pause()` обёрнуты в проверки `isActive() && !isPaused()`, устранив предупреждения движка Phaser.

**Что пришлось убрать или упростить:**
- На сенсорных устройствах скрыты подсказки клавиатурных клавиш (`[SHIFT]`, `[Q]`, `[ESC]`), чтобы не перегружать интерфейс лишней текстовой информацией.
- Отказались от фиксированных размеров радара и полоски HP в пользу адаптивного пересчета в зависимости от фактических габаритов экрана.

**Что оказалось сложнее, чем ожидалось:**
- Локализация причины зависания при запуске: ошибка в конструкторе `HudManager` приводила к скрытому прерыванию `GameScene.create()`, из-за чего последующий запуск боя падал на неинициализированном `spaceStationManager`, а игра внешне выглядела зависшей на стандартном корабле.
- Разграничение сенсорных зон на холсте: требовалось предотвратить случайный выбор космических станций при активном использовании стика в левом углу и кнопок способностей в правом углу.

**Где использовал AI и для чего:**
- Для проектирования математики виртуального стика (нормализация вектора и ограничение радиуса), верстки SVG-анимации поворота устройства и глубокой пошаговой диагностики цепочки запуска сессии через Chrome DevTools Protocol.

## Плавный поворот корабля с парными крыльями, реорганизация панелей верфи и стрелки микропозиционирования деталей

**Что сделано:**
- **Исправление плавности поворота корабля при установке двух пар крыльев:**
  - В [modulesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/modulesCatalog.ts) изменен алгоритм подсчета бонусов крыльев в `calculateAssemblyStats`: перемножение множителей поворота переведено на аддитивную схему (каждое крыло симметричной пары дает 50% бонуса всей пары), что устранило взрывной рост множителя (до 5x–16x) и предотвратило перегруз базовой скорости поворота корабля.
  - В [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) заменена ступенчатая интерполяция `diff * Math.min(1, turnRate * seconds)` на покадровое экспоненциальное сглаживание `1 - Math.exp(-turnRate * seconds)` с ограничением максимального шага за кадр (0.38). Корабль с несколькими парами крыльев стал значительно более маневренным и отзывчивым, но поворачивает мягко и без дерганых рывков.

- **Удаление счетчика деталей:**
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) и [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) из нижней панели управления отсеком ангара удален плавающий блок счетчика «ДЕТАЛЕЙ: X / 11» (`#shipyard-parts-counter`).

- **Обновление геометрии пресета «⚡ БАЗОВЫЙ СБОР»:**
  - В методе `loadDefaultShipPreset` в [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts):
    - Левое и правое крыло сдвинуты вплотную к корпусу (`cx - 28` и `cx + 28` вместо `cx - 44`);
    - Кабина пилота углублена прямо внутрь корпуса (`y: cy - 4`, `zIndex: 3`);
    - Носовая пушка опущена ниже (`y: cy - 34`) и переведена на нижний слой (`zIndex: 1`), благодаря чему её ствол аккуратно выглядывает из-за носовой части корпуса.

- **Репозиционирование блоков 04 и 05 и кнопки перемещения деталей:**
  - Блоки `04 // ЧАСТИ` и `05 // УПРАВЛЕНИЕ` сгруппированы в контейнер `.hangar-side-panels` с выравниванием по верхнему краю (`align-items: flex-start`), вровень с верхним срезом плашки «Создай свой корабль, перемещая его части в это поле».
  - Под блоками 04 и 05 размещена горизонтальная панель `.hangar-nudge-bar` с 4 кнопками-стрелками (`[ ◀ ] [ ▼ ] [ ▲ ] [ ▶ ]`), нижняя кромка которых строго совпадает с нижним краем сборочного отсека корабля и не выступает за его пределы.
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) реализован метод `nudgeSelectedPart(dx, dy)`: при клике на любую установленную деталь кнопки активируются и позволяют перемещать модуль по 4 направлениям с шагом 5px (поддерживаются как одиночные клики, так и плавное удержание).

**Что пришлось убрать или упростить:**
- Удален визуально избыточный бейдж счетчика деталей `ДЕТАЛЕЙ: X / 11`, так как актуальные лимиты и статус заполнения каждой категории уже наглядно отображаются в блоке `04 // ЧАСТИ`.
- Экспоненциальное перемножение характеристик крыльев заменено на аддитивное сложение бонусов, чтобы избежать мгновенного срыва угла корабля в единичный шаг за кадр при установке 4 крыльев.

**Что оказалось сложнее, чем ожидалось:**
- Обеспечение одновременного совпадения верхней линии блоков 04/05 с надписью над ангаром и нижней линии кнопок-стрелок с нижней границей сборочного квадрата ангара при адаптивной высоте экрана: потребовался расчет общей высоты `.hangar-side-panels` через `calc(min(400px, calc(80vh - 240px)) + 38px)` и `flex: 1` для внутренних колонок.

**Где использовал AI и для чего:**
- Для вывода формулы экспоненциального сглаживания угла поворота корабля в радианах в Phaser 3 и калибровки CSS Flexbox/Grid геометрии верфи.


## Акустический баланс боссов, Drag-and-Drop в конструкторе кораблей, прогрессия убийств и усиление улучшений до 35%

**Что сделано:**
- **Акустический баланс и ориентация боссов:**
  - В [audio.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/audio.ts) снижена громкость резких и перегруженных звуковых эффектов: смягчен гейн выстрелов `playCannon`, попаданий `playHit`, взрывов `playExplosion`, форсажа `playRocketBoost`, трансформации `playSuperTransform` и сбора лома `playScrapPickup`.
  - Устранен скрежет атак тяжелых врагов и боссов: синтезатор переведен с агрессивной пилообразной волны (sawtooth) и резкого щелчка (880 Гц) на глубокий низкочастотный плазменный импульс `playBossShoot()` (сочетание треугольной волны 240->75 Гц и суб-синуса 120->45 Гц).
  - В [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts) устранено каскадное наслоение звуков: вызов воспроизведения вынесен из одиночных пуль веера (`fireEnemyBulletWithParams`) на уровень залпа (`fireSingleShot`, `fireSpreadSalvo`, `fireCompactSalvo`), благодаря чему веерные залпы из 3–7 снарядов звучат чисто и без аудиоклиппинга.
  - Исправлена ориентация боссов: спрайты развернуты на 180° (`angle + Math.PI / 2` вместо `- Math.PI / 2`), теперь боссы летят и целятся носом вперед.

- **Переработка взаимодействия в конструкторе кораблей (Ship Builder):**
  - В [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) упразднен мгновенный спавн деталей при обычном клике/тапе по карточке: клик выводит подсказку о перетаскивании, а монтаж модулей в ангар осуществляется строго через Drag-and-Drop.
  - Закреплено правило единичного монтажа: модули берутся и монтируются строго по одному экземпляру за раз.
  - На панель инструментов выбранного модуля добавлена кнопка вращения против часовой стрелки `-45°` (`#btn-rotate-minus-45`) с нормализацией отрицательных углов в диапазоне 0..360°.
  - В [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css) оптимизированы зазоры и паддинги кнопок панели инструментов, благодаря чему все 7 кнопок компактно помещаются в колонке управления без переполнения.
  - В [modulesCatalog.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/modulesCatalog.ts) повышена стоимость всех 38 доступных модулей в 2 раза (x2) по всем категориям (кабины, корпусы, крылья, двигатели, пушки).

- **Нарастающая прогрессия убийств врагов по миссиям кампании:**
  - В [campaignData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/campaignData.ts) внедрено ступенчатое увеличение требуемого количества ликвидированных врагов для перехода на следующий уровень: от 15 до 85 с шагом +5 за миссию (1-1: 15, 1-2: 20, 1-3: 25, 1-4: 30, 1-5: 35; 2-1: 40 .. 2-5: 60; 3-1: 65 .. 3-5: 85).
  - В [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) и [HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts) обновлена формула целевых фрагов `15 + ((sector - 1) * 5 + (mission - 1)) * 5`, синхронизирующая шкалу прогресса HUD с фактическими условиями перехода миссий и спавна боссов.

- **Усиление параметров тактических улучшений (15% -> 35%):**
  - В [modificationsData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/modifications/modificationsData.ts) обновлены визуальные карточки улучшений со значениями $\le 15\%$, подняв их эффект до $35\%$.
  - Синхронизирована боевая логика:
    - «Перегруженный конденсатор» в [WeaponSystem.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/WeaponSystem.ts): скорострельность повышена до **+35%** (множитель `1.35`);
    - «ЭМИ-разряд» в [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts): вероятность дугового разряда по цепочке врагов увеличена с 15% до **35%**;
    - «Усиленная броня» в [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts): поглощение входящего урона увеличено с 15% до **35%**;
    - «Форсажные ускорители» в [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts): бонус базовой скорости хода повышен с +15% до **+35%** (множитель `1.35`).

**Что пришлось убрать или упростить:**
- Убран автоматический спавн модулей по клику в конструкторе в пользу осознанного Drag-and-Drop монтажа, что предотвращает случайное загромождение сетки ангара.
- Устранена генерация звука на уровне единичных пуль веера, что избавило игру от клиппинга звука при массированных залпах.

**Что оказалось сложнее, чем ожидалось:**
- Предотвращение наслоения звука Web Audio при залпах боссов: боссы генерируют до 7 пуль за кадр, и воспроизведение звука на каждом снаряде вызывало жесткий перегруз мастер-шины. Перенос воспроизведения на уровень запуска залпа полностью решил проблему.
- Компоновка интерфейса панели выбранного модуля в верфи: добавление кнопки `-45°` потребовало точной калибровки размеров и отступов, чтобы сохранить гармоничный вид без скроллбаров.

**Где использовал AI и для чего:**
- Для перенастройки частот и огибающих Web Audio API при создании плазменного выстрела боссов, нормализации углов поворота в конструкторе и синхронизации формулы прогрессии миссий между боевой сценой и HUD.



## Поддержка спецэффектов огня и дыма для второго двигателя и компактный тактический радиус поражения с визуальным HUD-кругом

**Что сделано:**
- **Анимация огня и спецэффекты дыма для второго (и последующих) двигателей:**
  - В [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) реализован динамический менеджмент парных сопел двигателей `engineFlames` через метод `syncEngineFlames()`: теперь каждый двигатель из сборки верфи (`customAssembly.engineOffsets`) получает собственные спрайты реактивного пламени.
  - Настроены текстуры, масштабирование и углы поворота пламени для всех сопел во всех режимах полета: холостой ход (`space_effect_001`), маршевое движение (`space_effect_004`), форсаж на Shift (`space_effect_017`) и перегрузка реактора на ПКМ (`space_effect_018`).
  - Обеспечена генерация частиц выхлопа дыма и огня для всех установленных двигателей:
    - Спавн частиц дыма и пламени `spawnShipExhaust` при обычном полете и в режиме овердрайва;
    - Световой шлейф форсажа `spawnShipDashTrail`;
    - Импульсные вспышки пламени при активации рывка (`spawnDashBurstFire`) и трансформации (`spawnSuperActivationBurst`) через метод `getAllEngineExhaustPoints()`;
    - Плазменный огненный след улучшения `tracks_fire_trail` за всеми работающими соплами.
  - Синхронизирована прозрачность при неуязвимости, позиционирование при респавне и корректная очистка спрайтов в `destroy()`.

- **Уменьшение радиуса атаки и визуальный круг зоны поражения корабля:**
  - В [constants.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/constants.ts) введен компактный радиус поражения `PLAYER_ATTACK_RADIUS = 280` px (вместо прежней избыточной дистанции 850 px), а дальность полета бластера `BLASTER_RANGE` скорректирована до 330 px для аккуратного покрытия зоны без разлета снарядов через весь экран.
  - В [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts) (`findNearestEnemy`) и [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) условия открытия огня по вражеским кораблям и захваченным базам переведены на `PLAYER_ATTACK_RADIUS`.
  - В [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) добавлен малозаметный графический тактический индикатор зоны поражения (`attackRangeCircle`):
    - Полупрозрачная неоновая окружность цвета `#38bdf8` (альфа 0.22, толщина 1.2px) с ультрамягкой фоновой заливкой (альфа 0.02) и 4 тактическими рисками по направлениям;
    - Индикатор расположен на глубине 4 (под кораблем и снарядами), следует за координатами корабля игрока и автоматически скрывается при гибели или переходе в меню.

**Что пришлось убрать или упростить:**
- Отказался от жесткой привязки эффектов исключительно к первому двигателю `engineOffsets[0]`: логика переведена на универсальный итератор по массиву `nozzlePairs`, благодаря чему визуальные эффекты корректно работают для любого количества установленных двигателей (1, 2 и более).
- Дистанция автострельбы снижена с 850 до 280 px: это сделало бои более контактными и напряженными, а зона поражения теперь полностью помещается в область видимости экрана игрока.

**Что оказалось сложнее, чем ожидалось:**
- Точный тригонометрический расчет смещения парных сопел для каждого индивидуального двигателя с учетом собственного угла поворота модуля (`angleOffset`), поворота корпуса корабля и глобальной ориентации контейнера верфи.
- Баланс заметности визуального круга дальности: требовалось сделать его интуитивно понятным для оценки дистанции стрельбы, но при этом ненавязчивым, чтобы он не перегружал визуальный ряд космического пространства.

**Где использовал AI и для чего:**
- Для математической синхронизации векторов выхлопа сопел произвольного числа двигателей в Phaser 3 и стилизации графического HUD-индикатора зоны поражения.


## Расширение космической карты, пояс туманностей на границах сектора, репозиционирование миникарты и защита респавна

**Что сделано:**
- **Расширение боевой космической карты:**
  - Увеличил габариты арены с `3600 x 2400` px до `4800 x 3200` px ([constants.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/constants.ts)), обеспечив на 33% больше маневренного пространства для кораблей и тактических боев.
  - Адаптировал плотность и распределение звездного неба (`STAR_SPAN_X`, `STAR_SPAN_Y`, увеличение числа мерцающих звезд до 240) и процедурные скопления галактических туманностей ([AtmosphereManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/AtmosphereManager.ts)).

- **Атмосферный пояс космических туманностей вместо красных линий:**
  - Полностью удалил красные лазерные линии периметра, красные угловые пилоны и предупреждающие надписи «⛔ STOP» ([NeonBarrierManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/NeonBarrierManager.ts)).
  - Разработал генерацию плотного объемного барьера из процедурных туманностей по всем 4 сторонам сектора:
    - Процедурные радиальные текстуры фиолетово-пурпурных, лазурно-бирюзовых и темных пылевых облаков газа (`nebula_border_cloud_*`) с режимом наложения `ADD` и плавной волновой анимацией масштаба и прозрачности.
    - Парящие мерцающие микрочастицы ионизированного космического газа вдоль кромки туманностей.
    - Мягкий диффузный фиолетово-лазурный внутренний ореол, очерчивающий границу сектора.
  - Реализовал физику взаимодействия с туманностью:
    - Корабль игрока и суда противников не могут пролететь сквозь плотные газовые скопления туманности (`clampPlayer`, `clampEnemy` с безопасными границами `minX/minY = 130`, `maxX/maxY = MAP_WIDTH/HEIGHT - 130`).
    - При попытке входа в туманность корабль мягко останавливается, воспроизводится низкочастотный космический резонанс (`soundFx.playNebulaContact` в [audio.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/audio.ts)) и выбиваются ионизированные фиолетово-голубые кольца газа (`ParticleManager.spawnNebulaContact` в [ParticleManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/ParticleManager.ts)) вместо металлических искр и резкого звука удара.
    - Астероиды и кометы беспрепятственно пролетают сквозь туманности в открытый космос и обратно ([MeteorManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MeteorManager.ts)).

- **Перемещение миникарты (тактического радара) в верхний угол:**
  - Перенес радар из нижнего правого угла в верхний правый ([HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts)).
  - Задал выверенное вертикальное смещение `ry = 171px` с зазором в `28px` чистого пространства между нижней гранью верхней панели (высота 44px) и заголовком радара, исключив визуальное прилипание к верхней панели.
  - На тактическом радаре красные лазерные полосы заменены мягким фиолетово-лазурным контуром пояса туманностей сектора.

- **Устранение критической ошибки спавна астероидов после смерти:**
  - Ликвидировал первопричину накопления метеоритов: при наступлении `Game Over` в [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts) теперь немедленно останавливается спавн новых астероидов (`stopSpawning`) и очищаются активные (`reset`), исключая их стягивание к точке гибели во время отображения экрана поражения.
  - Добавил гарантированный сброс `meteorManager.reset()` в `startCombatSession`, `initMenuMode` и `enterMenuMode`, предотвратив наслоение старых астероидов на новые.
  - В [MeteorManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MeteorManager.ts) реализовал безопасную зону респавна: начальные метеориты спавнятся на дистанции `800..1400px` под касательными углами полета (не в сторону игрока), а метод `clearMeteorsNear` гарантированно зачищает радиус 750px вокруг координат спавна.
  - В [PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts) установил 3-секундный защитный силовой щит неуязвимости (`invulnTimer = 3.0`) при старте/респавне с визуализацией вращающегося силового поля, а в `checkPlayerCollision` добавил проверку неуязвимости, исключающую мгновенную гибель при старте матча.

**Что пришлось убрать или упростить:**
- Полностью отказался от красных лазерных линий и графических знаков STOP в пользу процедурных облаков туманности, что сделало границы мира органичной частью глубокого космоса.
- Ограничение полета сквозь туманность сделано физически непреодолимым барьером без необходимости нанесения летального урона кораблю, обеспечив комфортный разворот.

**Что оказалось сложнее, чем ожидалось:**
- Добиться высокой производительности рендеринга плотного пояса туманностей по периметру карты 4800x3200 без просадки FPS: облака скомпонованы из процедурных canvas-текстур с оптимальным шагом и плавными парными tween-анимациями.
- Синхронизация жизненного цикла метеоритов между паузой игры, экраном верфи и респавном: требовалось исключить как сохранение старых астероидов, так и возможность случайного спавна прямо перед носом корабля.

**Где использовал AI и для чего:**
- Для процедурной генерации мягких градиентов текстур туманностей в Canvas API, математического расчета касательных траекторий спавна астероидов в обход центра карты и точного позиционирования элементов HUD.

## Динамическая прогрессия лимитов верфи, тематические баннеры наград и валидация сборки корабля перед боем

**Что сделано:**
- **Начальные лимиты модулей верфи и прогрессия кампании:**
  - Установил начальные строгие лимиты деталей в начале игры: всего по одной детали каждого типа (Кабина: 1, Корпус: 1, Двигатели: 1, Пушки: 1), за исключением крыльев (Крылья: 2) ([ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts)).
  - В [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts) реализовал централизованный метод `getShipPartLimit(category: string): number` с автоматическим расчетом лимитов по мере прохождения миссий (`isMissionCompleted`):
    - После миссии 1-3: лимит пушек увеличен на 1 (становится 2);
    - После миссии 1-5: лимит двигателей увеличен на 1 (становится 2);
    - После миссии 2-2: лимит тела/корпуса увеличен на 1 (становится 2);
    - После миссии 2-4: лимит крыльев увеличен на 2 (становится 4).
  - Константа `CATEGORY_LIMITS` в [ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts) переведена на реактивный `Proxy`, гарантирующий моментальное обновление лимитов без перезагрузки страницы.

- **Обязательная валидация комплектации для выхода в бой:**
  - Добавил метод проверки комплектации `validateShipComposition()`: корабль игрока обязательно должен содержать как минимум по 1 детали каждой категории (`Кабина`, `Корпус`, `Крылья`, `Двигатель`, `Пушка`), а также не превышать открытые лимиты.
  - В методе вылета `tryLaunch()` добавлена блокировка запуска боевой сессии при неполной сборке: воспроизводится звуковой сигнал ошибки и выводится информативное тактическое предупреждение со списком всех недостающих систем.
  - В индикаторах лимитов верфи (`renderLimitsGrid`) и каталоге категорий (`renderCategoriesColumn`) добавлена предупреждающая подсветка `0/max ⚠️` для отсутствующих обязательных компонентов ([shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css)).
  - В `loadSavedShipAssembly()` добавлена защита от загрузки устаревших сборок с числом деталей, превышающим текущий лимит игрока.

- **Тематические баннеры наград на экране победы (Mission Complete):**
  - В [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts) (`showMissionComplete`) и [style.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/style.css) разработаны стилизованные неоновые баннеры с иконками, анимацией свечения и бейджами:
    - **Миссия 1-3:** плазменно-огненный баннер `⚡ МОДЕРНИЗАЦИЯ ОРУЖИЯ` с уведомлением `ЛИМИТ ПУШЕК УВЕЛИЧЕН НА 1 [МАКС: 2 ПУШКИ]`;
    - **Миссия 1-5:** золотой гипердрайв-баннер с сохранением доступа к редким деталям `⭐ ДОСТУПНЫ РЕДКИЕ ЧАСТИ КОРАБЛЯ` и строкой `🚀 ЛИМИТ ДВИГАТЕЛЕЙ УВЕЛИЧЕН НА 1 [МАКС: 2 ДВИГАТЕЛЯ]`;
    - **Миссия 2-2:** изумрудно-титановый баннер силовой брони `🛡️ МОДЕРНИЗАЦИЯ КАРКАСА` с уведомлением `ЛИМИТ ТЕЛА УВЕЛИЧЕН НА 1 [МАКС: 2 КОРПУСА]`;
    - **Миссия 2-4:** сверхзвуковой лазурно-индиговый баннер `🪽 АЭРОДИНАМИЧЕСКИЙ ПРОРЫВ` с уведомлением `ЛИМИТ КРЫЛЬЕВ УВЕЛИЧЕН НА 2 [ТО ЕСТЬ 4 КРЫЛА]`;
    - **Миссия 2-5:** сохранен баннер разблокировки легендарных модулей `👑 ДОСТУПНЫ ЛЕГЕНДАРНЫЕ ЧАСТИ КОРАБЛЯ`.

**Что пришлось убрать или упростить:**
- Начальный лимит пушек был снижен с 2 до 1, чтобы сформировать значимую награду за прохождение метеоритного пояса (миссия 1-3).
- Вместо ручного пересчета лимитов во всех файлах лимиты централизованы через единый источник правды в `CampaignManager` и реактивный `Proxy` в `CATEGORY_LIMITS`.

**Что оказалось сложнее, чем ожидалось:**
- Обеспечение обратной совместимости сохраненных в `localStorage` сборок кораблей: при загрузке сборки требовалось корректно отсекать детали, если игрок перезапустил кампанию и лимит временно снизился.
- Совмещение двух отдельных наград на победном экране миссии 1-5 (открытие покупки редких модулей и повышение лимита двигателей) в едином аккуратном баннере без поломки адаптивной верстки.

**Где использовал AI и для чего:**
- Для проектирования реактивного JavaScript `Proxy` лимитов категорий, верстки неоновых CSS-стилей баннеров победы и реализации комплексной валидации корабля перед запуском Phaser-сцены.

## Балансировка боевой сложности, экономика покупки модулей и переработанный интерфейс верфи

**Что сделано:**
- **Боевая сложность, арена и физические взаимодействия:**
  - Ограничил боевой сектор фиксированной ареной `3600 x 2400` px ([constants.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/constants.ts)) с жесткой привязкой границ камеры `[0, 0, MAP_WIDTH, MAP_HEIGHT]` ([GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts)), исключив бесконечный дрейф игрока.
  - Разработал менеджер неоновых барьеров [NeonBarrierManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/NeonBarrierManager.ts): неоновые светящиеся силовые линии по всем 4 периметрам с пульсирующими кибер-надписями `STOP` и предупреждающими засечками. Барьер останавливает корабль игрока, при этом блуждающие астероиды и кометы беспрепятственно пролетают сквозь периметр арены в открытый космос ([MeteorManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MeteorManager.ts)).
  - Переработал физику контакта астероидов с противниками ([MeteorManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/MeteorManager.ts)): метеориты теперь упруго отскакивают от кораблей врагов по нормали столкновения без нанесения им фатального урона, что устранило случайные автопобеды.
  - Настроил поведение странствующих космических станций ([SpaceStationManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/SpaceStationManager.ts)): при уничтожении станции враги неуязвимы к ее взрывной волне, станция не дает XP, а выбрасывает плотный веер ценного металлолома.
  - Сбалансировал темп спавна и требования к переходу уровней ([campaignData.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/campaignData.ts), [EnemyManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/EnemyManager.ts)): вернул выверенную кривую интенсивности 15 миссий кампании с последовательным ростом угрозы по секторам, фазами боя `GAME_PHASES` и дуэлями с флагманами-боссами («Дредноут-1», «Цербер», «Апокалипсис»).

- **Покупка модулей и экономика металлолома:**
  - Интегрировал «Металлолом» (`scrap`) в качестве единственной валюты в конструктор кораблей ([ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts), [scrapConfig.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/scrapConfig.ts)).
  - Разделил каталог деталей на 3 понятных экономических состояния:
    - `В АРСЕНАЛЕ`: уже приобретенные детали доступны для свободного перетаскивания и монтажа на сетку;
    - `КУПИТЬ ЗА X ⚙`: разблокированные по прогрессу детали доступны для покупки за накопленный лом с мгновенной проверкой баланса игрока (`canAfford`);
    - `ЗАБЛОКИРОВАНО`: высокотехнологичные модули (Тир-2 и Тир-3), требующие завершения секторов 1-5 и 2-5 кампании.
  - Добавил индикатор текущего запаса лома прямо в шапку конструктора верфи (`shipyard-scrap-badge`), аудио-отклик успешной покупки или нехватки средств, всплывающие уведомления и автоматическое списание валюты через [CampaignManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/CampaignManager.ts) с сохранением в `localStorage`.

- **Глубокая переработка интерфейса конструктора кораблей (Ship Builder):**
  - Спроектировал 3-колоночный адаптивный каталог модулей ([ShipBuilderModal.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/ShipBuilderModal.ts), [shipBuilder.css](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/shipBuilder/shipBuilder.css)):
    - Колонка 1: Категории (Кабина, Корпус, Крылья, Двигатели, Пушки) с иконками и счетчиками лимитов;
    - Колонка 2: Разделение по стилям и сплавам (Черный, Белый, Синий, Изумрудный, Титан) или категория «Все модули»;
    - Колонка 3: Сетка карточек деталей с превью спрайтов, характеристиками, редкостью (обычные, редкие, легендарные) и кнопками покупки.
  - Полностью исключил появление горизонтального скроллбара (`overflow-x: hidden !important`), оптимизировав ширины блоков под мониторы и экраны смартфонов.
  - Реализовал центральный отсек сборки с тактической координатной сеткой (blueprint grid), поддержкой Drag & Drop (HTML5 + Pointer/Touch) и добавлением деталей в один клик.
  - Добавил панель инструментов выделенного модуля: перемещение по слоям `zIndex` (`▲ Слой +1`, `▼ Слой -1`), вращение на `45°` и `90°`, зеркальное горизонтальное отражение (`⇄ Отразить`), центрирование и удаление.
  - Внедрил строгую проверку цельности конструкции (BFS Cohesion Check): запрет вылета при наличии оторванных деталей с пульсирующей красной подсветкой изолированных модулей.
  - Обеспечил бесшовный перенос конструкции в Phaser ([PlayerShip.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/PlayerShip.ts)) с динамическим расчетом точек выхлопа сопел двигателей и векторов стрельбы установленных орудий.

**Что пришлось убрать или упростить:**
- Отказались от громоздких поясов астероидов по краям карты в пользу стильных кибер-линий неонового барьера с надписями STOP, что сохранило высокую производительность отрисовки без падения FPS.
- Упростили механику повреждения врагов метеоритами: метеорит теперь действует как упругое физическое препятствие для противников, не разрушая их мгновенно.
- Покупка деталей унифицирована через единственную валюту (металлолом), полностью исключив необходимость в сложных ветках исследований или дополнительных ресурсных типах.

**Что оказалось сложнее, чем ожидалось:**
- Обеспечение свободного пролета метеоритов сквозь защитный неоновый периметр при жестком удержании корабля игрока внутри границ сектора без застреваний на углах карты.
- Разделение интерактивного поведения карточек деталей в конструкторе: заблокированные карточки реагируют на клик попыткой покупки, а купленные — инициируют перетаскивание на чертеж или быстрое добавление по клику.

**Где использовал AI и для чего:**
- Для математического расчета упругого отскока метеоритов по нормали соударения, процедурной генерации геометрии неоновых барьеров и надписей STOP в Phaser Graphics, а также верстки адаптивной 3-колоночной сетки верфи.

## Полное удаление системы боевого опыта (XP) и рефакторинг прогрессии

**Что сделано:**
- Проведен детальный аудит всех зависимостей системы опыта (`XP`), сфер опыта и прокачки в бою:
  - Выявлена зависимость боевого счета (Score) и фазовой прогрессии (`checkPhaseProgression`) от подбора сфер опыта. Боевой счет и триггер смены фаз теперь начисляются напрямую в момент ликвидации врагов (`handleEnemyKilled`), попаданий по метеоритам и уничтожения странствующих баз.
- Полностью удален менеджер сфер опыта `ExperienceManager.ts` и все связанные вызовы:
  - Устранена генерация фиолетовых сфер опыта (`spawnOrbs`) при уничтожении врагов, раскалывании метеоритов и уроне базам.
  - Убран цикл физического обновления, притягивания, пульсации и сбора сфер опыта в [GameScene.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/GameScene.ts).
- Очищен пользовательский интерфейс HUD ([HudManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/HudManager.ts)):
  - Удалена фиолетовая полоска опыта под верхней панелью (`expBarGraphics`, `expBarText`, `renderExpBar`, `updateExpBar`).
  - Полоска здоровья босса скорректирована по вертикали (`barY = 50`), заняв гармоничную позицию сразу под компактной верхней панелью без пустого пространства.
  - Из тактического радара убран слой отображения фиолетовых маркеров сфер опыта.
- Удалены устаревшие графические текстуры и типы:
  - Удалена процедурная генерация текстуры `'exp_orb_purple'` в [textures.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/textures.ts).
  - Удален интерфейс `ExpOrb` из [types.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/types.ts).
- Сохранены в неизменном виде все ключевые системы игры:
  - Выпадение, физика и подбор металлолома (`ScrapManager`);
  - 15-миссионная кампания с боссами и начислением наград;
  - Выдача модулей (1-1, 1-3, 2-1, 2-3, 3-1, 3-3) и тактических улучшений (1-2, 1-4, 2-2, 2-4, 3-2, 3-4) на послемиссионном экране;
  - Конструктор кораблей и характеристики деталей.

**Что пришлось убрать или упростить:**
- Система опыта и уровней во время боя удалена полностью в соответствии с новой концепцией, где улучшения выдаются строго между миссиями.

**Что оказалось сложнее, чем ожидалось:**
- Сохранение плавности фазовой прогрессии боя: требовалось перенести триггер изменения фаз с подбора сфер опыта непосредственно на событие уничтожения противников без задержки.

**Где использовал AI и для чего:**
- Для анализа графа зависимостей опыта и безопасного рефакторинга интерфейсов без нарушения целостности боевой механики.

## Единственная игровая валюта «Металлолом» (Scrap Metal), выпадение с врагов и награды за миссии

**Что сделано:**
- Внедрил систему единственной игровой валюты — «Металлолом» (`scrap`):
  - Полностью исключены любые сторонние валюты (кристаллы, ядра, токены, реакторные элементы).
  - Валюта строго отделена от боевого опыта (EXP) и очков миссии (Score).
- Создал единый централизованный конфигурационный модуль [scrapConfig.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/campaign/scrapConfig.ts):
  - Выпадение на поле боя: легкие враги (scout, interceptor) дают 2–4 металлолома; тяжелые крейсеры (gunship, terminator) дают 6–10 металлолома; босс дает 30–50 металлолома.
  - Награда за миссию: обычная миссия дает 15–25 металлолома; боссовая миссия дает 40–60 металлолома.
  - Бонус за убийство босса: 50 металлолома.
- Разработал [ScrapManager.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/game/ScrapManager.ts):
  - Спавн procedural-текстуры металлолома (`scrap_metal_icon` 28x28 в янтарно-золотом граненом стиле со световыми бликами) при уничтожении противников.
  - Разлет фрагментов с импульсом и вращением, плавная физика торможения.
  - Магнитный захват и притягивание к кораблю игрока в радиусе 160 px с золотистым шлейфом звездной пыли.
  - Автоматический сбор всех оставшихся на карте фрагментов при победе в миссии (добыча игрока не теряется).
- Добавил тактильную аудио- и визуальную обратную связь:
  - Звонкий металлический резонанс подбора (`soundFx.playScrapPickup`).
  - Вспышка золотого кольца, сноп металлических искр и всплывающий текст `+X МЕТАЛЛОЛОМ` (`ParticleManager.spawnScrapPickup`).
  - Отображение фрагментов металлолома янтарными маркерами на тактическом радаре и счетчик собранного металла в верхнем HUD баре (`HudManager`).
- Обновил экран победы [index.html](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/index.html) и [main.ts](file:///c:/Users/andrm/OneDrive/Desktop/Space/gamedev_course/src/main.ts):
  - В модальном окне завершения миссии отображается аккуратная голографическая панель добычи:
    - Металлолом с поверженных врагов;
    - Награда за успешное завершение миссии;
    - Бонус за ликвидацию флагмана (скрыт на обычных миссиях, активируется на боссах);
    - Суммарно добыто за вылет;
    - Общий накопленный баланс.
  - В окне завершения всей кампании и в главном меню добавлен индикатор накопленного баланса.
- Реализовал сохранение в `localStorage` и строгую защиту от дублирования наград:
  - `CampaignSaveData` расширен полями `scrapBalance` и `rewardedMissions`.
  - Защита от дублей: повторный вызов победы, обновление страницы или повтор миссии после поражения гарантированно не начисляют награду повторно. Награда за конкретную миссию начисляется строго один раз.
- Написал и выполнил автоматический тестовый набор (6 групп тестов, 100% прохождение):
  - Проверено соответствие диапазонов конфигурации, распределение дропов врагов, формулы начисления наград, идемпотентность и восстановление баланса при перезагрузке.

**Что пришлось убрать или упростить:**
- Металлолом пока только накапливается: в соответствии с ТЗ магазин, покупка модулей и трата валюты не создавались.
- Не использовались сторонние ассеты: спрайты металлолома и звуковые эффекты генерируются процедурно.

**Что оказалось сложнее, чем ожидалось:**
- Обеспечение надежной защиты от дублирования наград при перезагрузках страницы и повторных открытиях окон модального интерфейса.

**Где использовал AI и для чего:**
- Для генерации процедурной текстуры металлического осколка в Phaser Graphics, математического синтеза звонкого звука в Web Audio API и проектирования архитектуры защиты от повторных наград.

## Кампания из 15 последовательных миссий (3 сектора) и сохранение прогресса

**Что сделано:**
- Реализовал структуру кампании из 15 миссий, разделенных на 3 сектора по 5 миссий:
  - **Сектор 1 (1-1 .. 1-5):** Внешний рубеж. Базовая сложность, разведчики и легкие перехватчики; босс 1-5 — флагман «Дредноут-1» (HP 160, 3-ствольный залп).
  - **Сектор 2 (2-1 .. 2-5):** Пояс астероидов. Увеличенная плотность метеоритов, тяжелые крейсеры, здоровье врагов x1.5–1.95; босс 2-5 — ударный крейсер «Цербер» (HP 350, 4-ствольный залп).
  - **Сектор 3 (3-1 .. 3-5):** Ядро флота и Цитадель. Высокая интенсивность, здоровье врагов до x3.0; миссия 3-5 — финальный босс кампании Верховный Дредноут «Апокалипсис» (HP 650, 5-ствольный веерный залп).
- Настроил продолжительность и сложность:
  - Обычные миссии: 2–3 минуты (120–155 сек) с условием победы по истечении таймера выживания.
  - Боссовые миссии: 3–4 минуты (180–220 сек) с победой по факту уничтожения флагмана сектора.
  - Плавный рост кривой сложности: нарастание множителей здоровья, скорости, плотности спавна и доли тяжелых кораблей.
- Реализовал боссов секторов на базе существующей архитектуры:
  - Расширил интерфейс `EnemyShip` параметрами босса (`isBoss`, `bossName`, `spreadCount`).
  - Добавил механику веерных залпов снарядов (`EnemyManager.fireEnemyBulletWithParams`).
  - Добавил в HUD отдельную голографическую шкалу прочности босса с процентами.
- Реализовал завершение миссии по факту победы (не по счету):
  - При победе останавливается спавн врагов и метеоритов (`stopSpawning`), уничтожаются активные снаряды (`clearActiveThreats`), а боевой цикл замораживается при сохранении анимаций космоса.
- Создал экран завершения миссии (`#modal-mission-complete`):
  - Отображает номер завершенной миссии, статус победы, время, число сбитых целей и набранные очки.
  - Кнопка «СЛЕДУЮЩАЯ МИССИЯ [X-Y]» для плавного перехода к следующему заданию.
  - Зарезервирован скрытый слот `#mission-rewards-slot` для подключения карточек модулей и тактических улучшений в будущих этапах.
- Создал экран завершения всей кампании (`#modal-campaign-complete`):
  - Показывается после миссии 3-5 вместо кнопки следующей миссии (сводка 15/15 миссий, суммарный боевой счет, кнопка сброса и начала заново).
- Реализовал сохранение прогресса в `localStorage` (`iron_resolve_campaign_save`):
  - Сохраняются: `currentSector`, `currentMission`, `completedMissions`, `state` ('in_progress' | 'completed'), очки.
  - Защита от повторного запуска пройденной миссии: при победе прогресс немедленно переводится на следующую миссию в `localStorage`, исключая откат при перезагрузке страницы.
  - Возможность повтора: при поражении указатель миссии не сдвигается, позволяя повторить текущую попытку.
  - Главное меню динамически адаптируется под сохраненный прогресс (кнопка «ПРОДОЛЖИТЬ» и строка статуса).
- Написал набор из 91 автоматического теста (`test_campaign.ts`) для проверки структуры, длительностей, сложности, переходов побед, персистентности `localStorage` и финала кампании.

**Что пришлось убрать или упростить:**
- Не создавали космическую станцию-хаб, магазин, ремонт или отдельные валюты — между миссиями используется компактный голографический экран награды и перехода.
- Боссы реализованы через расширение существующего класса тяжелых кораблей врагов с увеличенным масштабом, HP и веерным паттерном стрельбы без переписывания боевой системы.

**Что оказалось сложнее, чем ожидалось:**
- Чистая остановка активных боевых угроз (нейтрализация летящих снарядов врагов и безопасный вывод оставшихся кораблей) при фиксации победы, чтобы игрок гарантированно не получал урон после завершения миссии.
- Реализация надежной персистентности в `localStorage`, предотвращающей перезапуск уже завершенной миссии при случайном обновлении экрана.

**Где использовал AI и для чего:**
- Для балансировки кривой сложности 15 миссий, создания структуры `CampaignManager`, реализации веерных залпов боссов и написания комплексного сценария автоматических тестов.

## Голографический конструктор корабля (Ship Builder) и управление собранным кораблем

**Что сделано:**
- Реализовал перенос собранного корабля в реальный бой:
  - Игрок управляет именно тем кораблем, который собрал в верфи: модули (корпус, кабина, крылья, двигатели, пушки) переносятся в динамический Phaser-контейнер (`PlayerShip.setCustomAssembly`) с точным соблюдением взаимного смещения, слоев отрисовки (`zIndex`), масштаба и углов поворота деталей.
  - Исправил ошибку видимости кастомного корабля на поле боя: устранил конфликт скрытия монолитного спрайта `shipSprite.setVisible(false)` с синхронизацией `customShipContainer`, ввел независимый флаг видимости корабля игрока `isShipVisible` и гарантированное центрирование камеры при вылете в бой.
  - Сохранение полной совместимости с боевыми системами игры: маневры WASD, форсаж с уклонением (Shift), овердрайв (ПКМ / Q), силовой щит, столкновения с врагами и метеоритами, сбор сфер опыта.
- Реализовал строгую проверку цельности конструкции (Connectivity Check) перед вылетом в бой:
  - При нажатии кнопки «В БОЙ // ЗАПУСК» или клавиш Space/Enter выполняется геометрический расчет пересечения и соприкосновения всех установленных модулей.
  - Построен алгоритм поиска компонент связности графа деталей (BFS от центрального несущего модуля корпуса/кабины).
  - Если в конструкции есть оторванные или висящие в воздухе модули, вылет блокируется, воспроизводится звуковой сигнал ошибки, появляется тактическое уведомление `«КОНСТРУКЦИЯ НЕ ЦЕЛЬНА!»`, а все изолированные детали начинают пульсировать красным предупреждающим контуром в ангаре.
  - При попытке взлететь с пустым ангаром или без кабины/корпуса система выводит соответствующее предупреждение.
- Привязал визуальные эффекты выхлопа, дыма и огня к двигателю игрока:
  - Скорректировал ориентацию пламени сопел на 90 градусов: угол вращения спрайтов пламени (`flameRot`) выровнен строго параллельно вектору движения назад от установленного двигателя.
  - Координаты сопел и угол выхлопа маршевых двигателей теперь динамически рассчитываются относительно модуля двигателя, установленного игроком (`PlayerShip.getEngineExhaustPoint`).
  - Пламя сопел (`space_effect`), клубы дыма выхлопа (`spawnShipExhaust`), следы форсажа (`spawnShipDashTrail`) и плазменные вспышки овердрайва вылетают ровно из сопел установленного двигателя.
  - Выстрелы орудий (`WeaponSystem`) скоординированы с позициями пушек, установленных игроком.
- Добавил кнопку «⚡ БАЗОВЫЙ СБОР» в панели ангара и автозагрузку сбалансированного готового корабля при первом открытии верфи.
- Предзагрузил все 101 текстуры модулей из папок `src/assets/Sprites/Parts/...` в Phaser кеш (`GameScene.preload`) для мгновенного появления корабля на боевой арене без задержек.
- Создал динамический иерархический каталог модулей из 3 колонок:
  - **Колонка 1 (МОДУЛИ):** 5 категорий — Кабина (`pilot`), Тело (`body`), Крылья (`wings`), Двигатели (`engines`), Пушки (`guns`) с тематическими SVG-иконками и счетчиками лимитов.
  - **Колонка 2 (РАЗДЕЛЕНИЕ):** разделение по цветам и сплавам (Черные, Белые, Синие, Изумрудные, Титановые/Красные) для категорий с подпапками, либо стабильный раздел «Все модули» для категорий без деления.
  - **Колонка 3 (ДЕТАЛИ):** сетка фотографий-карточек модулей с предпросмотром, названиями деталей и подсветкой при наведении.
  - **Отсутствие горизонтальной полосы прокрутки:** полностью убрал нижний горизонтальный скроллбар (`overflow-x: hidden !important`) — все 3 колонки всегда одновременно видны на экране как на мониторах, так и на смартфонах.
- Реализовал центральное окно сборки корабля (ангар верфи):
  - Тактическая сетка чертежа (blueprint grid), координатное перекрестие и контурный призрачный силуэт корабля-ориентира.
  - Поддержка переноса деталей: как через Drag & Drop (HTML5 drag & drop с полупрозрачным призраком, pointer/touch события), так и быстрым кликом по карточке детали в каталоге.
  - Свободное перемещение уже установленных модулей внутри ангара с подсветкой выбранной детали.
- Настроил баланс и лимиты на установку модулей:
  - Строгие слоты: 1 Корпус, 1 Кабина, 2 Крыла, 1 Двигатель, 1 Пушка (максимум 6 деталей).
  - Интерактивный HUD индикаторов лимитов (`0/1`, `0/2`, статус заполнено `✓`) и всплывающее тактическое предупреждение (`alert toast`) при попытке превысить лимит слота.
- Добавил панель инструментов для выбранного модуля:
  - Управление слоями: перемещение на 1 слой вперед (`▲ Слой +1`) и назад (`▼ Слой -1`) через манипуляцию `zIndex`.
  - Поворот модулей: вращение на `+45°` и `+90°`.
  - Зеркальное отражение: горизонтальный разворот (`⇄ Отразить`) через `transform: scaleX(-1)`.
  - Кнопка быстрого удаления модуля (`✕`) и кнопка полной очистки ангара.
- Адаптивная верстка под экраны мониторов и телефонов в вертикальном режиме:
  - На смартфонах в портретной ориентации интерфейс выстраивается в вертикальный стек: сверху компактный сборочный отсек и панель инструментов, снизу — все 3 колонки навигации, математически уложенные в 100% ширины экрана (348px) без сжатия и без горизонтального скролла.
  - Внутри каждой колонки настроен независимый вертикальный скролл с тонкими изумрудными полосками прокрутки.

**Что пришлось убрать или упростить:**
- Убрали горизонтальный скроллбар между колонками, переработав пропорции и ширины (на мобильных: 72px / 82px / ~186px, на десктопе: 130px / 140px / flex-остаток), благодаря чему все три колонки постоянно видны вместе.
- Отказались от динамического скрытия второй колонки для двигателей и пушек в пользу постоянного раздела «Все модули», чтобы интерфейс не дергался и разметка оставалась стабильной.

**Что оказалось сложнее, чем ожидалось:**
- Математическая синхронизация локальной системы координат деталей в HTML ангаре верфи с вращающейся и ускоряющейся мировой системой координат Phaser-контейнера так, чтобы выхлоп двигателей и выстрелы лазеров точно исходили из физических сопел и дул установленных модулей.
- Построение отказоустойчивого алгоритма проверки цельности конструкции с учетом произвольных поворотов (0°/45°/90°) и масштабирования деталей.

**Где использовал AI и для чего:**
- Для проектирования математической модели преобразования относительных координат ангара в составной Phaser-контейнер, реализации алгоритма связности графа деталей (BFS) и динамического расчета точек спавна выхлопа сопел.

## Система фиолетового голографического опыта и магнитного захвата

**Что сделано:**
- Реализовал выпадение физических сфер опыта (`ExpOrb`) при уничтожении врагов (а также метеоритов и баз):
  - При убийстве противников опыт больше не начисляется автоматически; из эпицентра взрыва вылетают светящиеся фиолетовые голографические сферы.
  - Процедурная текстура сферы опыта (`exp_orb_purple`) с неоновым ореолом, орбитальным кольцом, ярким энергетическим ядром и тактическими засечками в аддитивном режиме свечения (`BlendModes.ADD`).
  - Анимация парения: медленное вращение, мерцание альфы и пульсация размера сфер в пространстве.
- Реализовал механику магнитного притягивания (гравитационного захвата):
  - Когда корабль игрока приближается к сфере опыта на дистанцию захвата (~160 px), сфера притягивается и ускоряется по направлению к кораблю.
  - При подтягивании сфер за ними остается след искр фиолетовой звездной пыли.
  - При контакте с кораблем воспроизводится кристаллический звуковой эффект подбора (`soundFx.playExpPickup`), генерируется вспышка искр с расширяющимся кольцом, отображается всплывающий текст `+XP`, и только тогда опыт зачисляется в счетчик.
- Переработал боевой HUD интерфейс:
  - Убрал текстовый блок «БОЕВОЙ СЧЕТ» из верхней панели.
  - Добавил под верхней панелью по всей ширине фиолетовую полоску опыта в стиле голограммы: темная неоновая подложка, фиолетовые маркеры делений, плавное неоновое заполнение со световым сканирующим маркером на острие и текст текущего прогресса `ОПЫТ // EXP: X / Y (%) // ДО ФАЗЫ Z`.
  - Отобразил выпавшие сферы опыта на тактическом радаре в виде фиолетовых меток.

**Что пришлось убрать или упростить:**
- Убрал мгновенное начисление очков при поражении врагов лазерами, тараном и плазменным следом — теперь игрок обязан собирать выпадающий опыт для прокачки и перехода между фазами.
- Заменил числовой текстовый блок счета в верхней панели на горизонтальную шкалу прогресса под ней.

**Что оказалось сложнее, чем ожидалось:**
- Плавная физика движения сфер: сочетание начального импульса разлета при гибели корабля, последующего торможения в космическом вакууме и нелинейного ускорения к игроку при попадании в зону магнитного притяжения.

**Где использовал AI и для чего:**
- Для генерации процедурной текстуры голографической сферы опыта, синтеза кристаллического Web Audio звука подбора и верстки адаптивной голографической полосы опыта в Phaser HUD.

## Система автонаводки корабля и целеуказания баз

**Что сделано:**
- Реализовал автоматическое наведение корабельных орудий: игрок больше не целится мышкой, корабль самостоятельно выбирает ближайшего противника в боевом радиусе (~850 px) и открывает огонь по нему.
- Развязал физическую ориентацию корпуса корабля и направление стрельбы: при автонаводке корабль больше не поворачивается к врагам, а плавно ориентируется строго по вектору движения (WASD / рывок Shift) и сохраняет текущий угол при остановке.
- Реализовал механику ручного захвата космической базы (Target Lock):
  - При клике левой кнопкой мыши по любой странствующей космической базе корабль фокусирует огонь только по ней, полностью игнорируя рядовых врагов.
  - Повторный клик по этой же базе отменяет фиксацию цели и возвращает орудия в стандартный режим автонаводки на ближайших противников.
  - При уничтожении базы или ее выходе за пределы сектора захват автоматически снимается.
- Добавил тактический кибер-интерфейс и визуальную индикацию баз:
  - Интерактивная подсветка и изменение курсора мыши на перекрестие при наведении на базу.
  - Пульсирующий неоновый голографический прицел захвата с угловыми маркерами, вращающимся кольцом и лазерным перекрестием вокруг выбранной базы, а также красная подсветка индикатора прочности (HP).
  - Отображение активного целеуказания базы на тактическом радаре миникарты в виде пульсирующего маркера.
- Пересчитал координаты выхлопа маршевых сопел двигателей и плазменного следа: визуальные эффекты и пламя теперь всегда исходят из кормы корпуса относительно реального направления движения, а не угла стрельбы.

**Что пришлось убрать или упростить:**
- Отключил ручное прицеливание курсором мыши для основных орудий в пользу системы автозахвата; мышь теперь отвечает за тактическое целеуказание баз (ЛКМ) и запуск мощного овердрайв-залпа (ПКМ).

**Что оказалось сложнее, чем ожидалось:**
- Полное отделение математики вращения спрайта корабля от вектора прицеливания снарядов с сохранением корректной ориентации сопел двигателей, выхлопных газов и плазменного шлейфа.

**Где использовал AI и для чего:**
- Для проектирования процедурной отрисовки неонового голографического прицела захвата цели (Target Lock) и гладкой угловой интерполяции поворота корпуса по вектору скорости.

## Система игровых фаз и динамической прогрессии

**Что сделано:**
- Реализовал пятиуровневую систему фаз игры (`GAME_PHASES`), прогрессирующую по мере накопления очков (`score`):
  - **Фаза 1 (0+ очков):** «Протокол: Зачистка сектора». Базовая сложность, легкие враги-разведчики, минимальная плотность метеоритов (до 10 шт.).
  - **Фаза 2 (200+ очков):** появление тяжелых боевых крейсеров (`allowTerminator`), увеличение прочности противников в 1.5 раза, появление плотного метеоритного потока (до 22 шт.).
  - **Фазы 3–5 (1000+, 2000+, 3000+ очков):** прогрессивное наращивание интенсивности спавна врагов (до 1.1), повышение их живучести (множитель здоровья до 1.6) и уплотнение метеоритного поля (до 25 активных метеоритов с ускоренным интервалом спавна).
- Настроил пересчет здоровья уже существующих на карте врагов в реальном времени при переходе на новую фазу (`EnemyManager.setPhase`).
- Реализовал систему аудиовизуальных оповещений о смене фазы: воспроизведение звукового сигнала тревоги (`soundFx.playPhaseNotification`) и всплывающее уведомление с заголовком и подзаголовком фазы через событие `phase-changed`.
- Интегрировал отображение текущей фазы в боевой интерфейс HUD (`phaseText`).

**Что пришлось убрать или упростить:**
- Намеренно не делал жестких временных таймеров смены фаз — переход привязан к заработанным очкам игрока, чтобы стимулировать активный бой, а не пассивное выживание.

**Что оказалось сложнее, чем ожидалось:**
- Бесшовное масштабирование здоровья уже заспавненных кораблей врагов при смене множителя фазы без визуальных глитчей и мгновенных смертей.

**Где использовал AI и для чего:**
- Для балансировки числовых порогов очков, интервалов спавна метеоритов и множителей интенсивности для плавного роста кривой сложности.

