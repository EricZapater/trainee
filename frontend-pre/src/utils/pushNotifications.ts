import {
  getVAPIDPublicKey,
  removePushSubscription,
  savePushSubscription
} from '../api/missatges'

export interface PushDeviceStatus {
  supported: boolean
  isIOS: boolean
  isStandalone: boolean
  requiresIOSHomeScreen: boolean
  permission: NotificationPermission | 'unsupported'
  subscribed: boolean
  endpoint: string | null
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

function arrayBufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return ''
  const bytes = new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  )
}

export async function getPushDeviceStatus(): Promise<PushDeviceStatus> {
  const ios = isIOSDevice()
  const standalone = isStandalonePWA()
  const requiresIOSHomeScreen = ios && !standalone

  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window

  if (!supported) {
    return {
      supported: false,
      isIOS: ios,
      isStandalone: standalone,
      requiresIOSHomeScreen,
      permission: 'unsupported',
      subscribed: false,
      endpoint: null
    }
  }

  let endpoint: string | null = null
  let subscribed = false
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    if (reg) {
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        subscribed = true
        endpoint = sub.endpoint
      }
    }
  } catch {
    // Ignorar error de registre
  }

  return {
    supported: true,
    isIOS: ios,
    isStandalone: standalone,
    requiresIOSHomeScreen,
    permission: Notification.permission,
    subscribed,
    endpoint
  }
}

export async function subscribeCurrentDeviceToPush(): Promise<PushDeviceStatus> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('Aquest navegador no suporta notificacions push web.')
  }

  const perm = await Notification.requestPermission()
  if (perm !== 'granted') {
    throw new Error('Permís de notificacions denegat al navegador o dispositiu.')
  }

  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  await navigator.serviceWorker.ready

  const vapidPublicKey = await getVAPIDPublicKey()
  if (!vapidPublicKey) {
    throw new Error('Clau pública de notificacions no disponible al servidor.')
  }

  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource
    })
  }

  const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'))
  const auth = arrayBufferToBase64Url(sub.getKey('auth'))
  if (!p256dh || !auth) {
    throw new Error('El navegador no ha retornat les claus de xifrat push.')
  }

  await savePushSubscription({
    endpoint: sub.endpoint,
    keys: { p256dh, auth },
    user_agent: navigator.userAgent
  })

  return getPushDeviceStatus()
}

export async function unsubscribeCurrentDeviceFromPush(): Promise<PushDeviceStatus> {
  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    const sub = reg ? await reg.pushManager.getSubscription() : null
    if (sub) {
      await removePushSubscription(sub.endpoint).catch(() => {})
      await sub.unsubscribe().catch(() => {})
    }
  }
  return getPushDeviceStatus()
}
