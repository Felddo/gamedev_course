import bridge, { type AnyReceiveMethodName, type VKBridgeEvent } from '@vkontakte/vk-bridge';

export interface VkLifecycleCallbacks {
  onHide?: () => void;
  onRestore?: () => void;
}

let isInitialized = false;
let isSubscribed = false;

/**
 * Проверяет, запущена ли игра внутри контейнера ВКонтакте (iframe или WebView).
 */
export function isVkEmbedded(): boolean {
  try {
    return bridge.isEmbedded();
  } catch {
    return false;
  }
}

/**
 * Инициализирует VK Bridge и подписывается на системные события сворачивания/восстановления.
 * Событие VKWebAppInit отправляется сразу на старте, чтобы платформа зафиксировала запуск игры.
 */
export function initVkBridge(callbacks: VkLifecycleCallbacks = {}): void {
  if (typeof window === 'undefined') return;

  if (!isSubscribed) {
    isSubscribed = true;
    bridge.subscribe((event: VKBridgeEvent<AnyReceiveMethodName>) => {
      const type = event?.detail?.type;
      if (type === 'VKWebAppViewHide') {
        callbacks.onHide?.();
      } else if (type === 'VKWebAppViewRestore') {
        callbacks.onRestore?.();
      }
    });
  }

  if (isInitialized) return;
  isInitialized = true;

  // Отправляем VKWebAppInit безусловно при запуске; вне среды ВК ошибка безопасно игнорируется.
  void bridge.send('VKWebAppInit', {}).catch(() => {
    // Игра запущена вне контейнера ВКонтакте
  });
}

/**
 * Закрывает окно игры в мобильном приложении ВКонтакте при выходе.
 */
export function closeVkApp(): void {
  if (!isVkEmbedded()) return;
  void bridge.send('VKWebAppClose', { status: 'success' }).catch(() => {
    // На десктопе или вне мобильного клиента метод может не поддерживаться
  });
}

/**
 * Читает ключи из облачного хранилища VK Storage.
 * Вне контейнера ВКонтакте или при ошибке возвращает null.
 */
export async function vkStorageGet(keys: string[]): Promise<Record<string, string> | null> {
  if (!isVkEmbedded() || keys.length === 0) return null;
  try {
    const res = await bridge.send('VKWebAppStorageGet', { keys });
    const result: Record<string, string> = {};
    if (Array.isArray(res?.keys)) {
      for (const entry of res.keys) {
        if (entry && typeof entry.key === 'string') {
          result[entry.key] = typeof entry.value === 'string' ? entry.value : '';
        }
      }
    }
    return result;
  } catch {
    return null;
  }
}

/**
 * Записывает значение по ключу в облачное хранилище VK Storage (лимит 4096 байт на ключ).
 */
export async function vkStorageSet(key: string, value: string): Promise<boolean> {
  if (!isVkEmbedded()) return false;
  try {
    const res = await bridge.send('VKWebAppStorageSet', { key, value });
    return Boolean(res?.result);
  } catch {
    return false;
  }
}
