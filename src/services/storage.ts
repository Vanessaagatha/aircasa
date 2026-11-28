/** Safe wrappers around localStorage (private browsing / quota errors never crash the app). */

export const STORAGE_KEYS = {
  rooms: 'aircasa.rooms.v1',
  selectedRoom: 'aircasa.selectedRoom.v1',
  settings: 'aircasa.settings.v1',
  users: 'aircasa.users.v1',
  session: 'aircasa.session.v1',
  household: 'aircasa.household.v1',
  activity: 'aircasa.activity.v1',
  comments: 'aircasa.comments.v1',
  presence: 'aircasa.presence.v1',
} as const

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}
