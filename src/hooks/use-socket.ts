'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { io, Socket } from 'socket.io-client'
import type { ChatMessage } from '@/types/devplay'

export type { ChatMessage } from '@/types/devplay'
import { chatService } from '@/services/devplay-service'

export interface LiveNotification {
  id: string
  userId: string
  username: string
  avatar: string | null
  title: string
  message: string
}

const CUSTOM_RT_URL = process.env.NEXT_PUBLIC_REALTIME_URL || ''
const SOCKET_URL = CUSTOM_RT_URL || (typeof window !== 'undefined' ? window.location.origin : '/')

let cachedToken: string | null = null
let tokenPromise: Promise<string | null> | null = null

function tokenUsable(t: string | null): boolean {
  if (!t) return false
  const exp = Number(t.split('.')[0])
  return Number.isFinite(exp) && exp - Date.now() > 60_000
}

export async function ensureRealtimeToken(): Promise<string | null> {
  if (tokenUsable(cachedToken)) return cachedToken
  if (!tokenPromise) {
    tokenPromise = fetch('/api/devplay/realtime-token', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: any) => {
        cachedToken = typeof data?.token === 'string' ? data.token : null
        return cachedToken
      })
      .catch(() => {
        cachedToken = null
        return null
      })
      .finally(() => {
        tokenPromise = null
      })
  }
  return tokenPromise
}

let socketInstance: Socket | null = null

let reconnectTries = 0

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      path: '/',

      ...(CUSTOM_RT_URL ? {} : { query: { XTransformPort: '3003' } }),

      transports: ['polling'],
      upgrade: false,
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 2000,
      timeout: 15000,

      auth: (cb: (data: Record<string, string>) => void) => cb({ token: cachedToken ?? '' }),
    })

    socketInstance.on('connect', () => {
      reconnectTries = 0
    })

    socketInstance.on('connect_error', () => {
      cachedToken = null
      if (reconnectTries >= 5) return
      reconnectTries++
      ensureRealtimeToken()
        .catch(() => null)
        .then(() => {
          const s = socketInstance
          if (s && !s.connected && !s.active) s.connect()
        })
    })
  }
  return socketInstance
}

export function reconnectSocketWithFreshToken(): void {
  if (typeof window === 'undefined') return
  cachedToken = null
  reconnectTries = 0
  ensureRealtimeToken()
    .catch(() => null)
    .then(() => {
      const s = getSocket()
      if (!s.connected && !s.active) s.connect()
    })
}

export function useSocket() {
  const [isConnected, setIsConnected] = useState(() => {
    if (typeof window === 'undefined') return false
    try {
      return getSocket().connected
    } catch {
      return false
    }
  })

  useEffect(() => {
    const socket = getSocket()
    let cancelled = false

    ensureRealtimeToken().then(() => {
      if (!cancelled && !socket.connected && !(socket as any).active) socket.connect()
    })

    const onConnect = () => setIsConnected(true)
    const onDisconnect = () => setIsConnected(false)

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)

    return () => {
      cancelled = true
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
    }
  }, [])

  return { socket: typeof window !== 'undefined' ? getSocket() : null, isConnected }
}

export function useWorldChat(currentUserId: string | null | undefined, currentUsername: string | null | undefined) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const { socket, isConnected } = useSocket()
  const hasJoined = useRef(false)

  useEffect(() => {
    if (!socket) return

    chatService.getMessages().then(({ messages }) => {
      setMessages(messages.map((m) => ({
        id: m.id,
        userId: m.userId,
        username: m.username,
        avatar: m.user?.avatar ?? null,
        content: m.content,
        createdAt: m.createdAt,
        type: 'user' as const,
      })))
    }).catch(() => {})

    const onChatMessage = (msg: ChatMessage) => {
      setMessages((prev) => [...prev.slice(-100), msg])
    }

    const onMessagesDeleted = (payload: { ids?: string[] }) => {
      const ids = new Set(payload?.ids ?? [])
      setMessages((prev) => prev.filter((m) => !ids.has(m.id)))
    }

    socket.on('chat:message', onChatMessage)
    socket.on('chat:message:deleted', onMessagesDeleted)

    return () => {
      socket.off('chat:message', onChatMessage)
      socket.off('chat:message:deleted', onMessagesDeleted)
    }
  }, [socket])

  useEffect(() => {
    if (!socket || !isConnected || !currentUserId || !currentUsername) return
    if (hasJoined.current) return
    hasJoined.current = true

    socket.emit('chat:join', { userId: currentUserId, username: currentUsername })
  }, [socket, isConnected, currentUserId, currentUsername])

  useEffect(() => {
    if (!isConnected) {
      hasJoined.current = false
    }
  }, [isConnected])

  const sendMessage = useCallback((content: string) => {
    if (!content.trim() || !currentUserId || !currentUsername) return
    socket?.emit('chat:message', {
      userId: currentUserId,
      username: currentUsername,
      content: content.trim().slice(0, 500),
    })
  }, [socket, currentUserId, currentUsername])

  const deleteMessage = useCallback(async (id: string): Promise<boolean> => {
    setMessages((prev) => prev.filter((m) => m.id !== id))
    try {
      await chatService.deleteMessage(id)
      return true
    } catch {
      return false
    }
  }, [])

  const clearMessages = useCallback(() => setMessages([]), [])

  const deleteMyMessages = useCallback(async (): Promise<number> => {
    try {
      const res = await chatService.deleteMyMessages()
      setMessages((prev) =>
        currentUserId ? prev.filter((m) => m.userId !== currentUserId) : prev
      )
      return res?.deleted ?? 0
    } catch {
      return 0
    }
  }, [currentUserId])

  return { messages, sendMessage, deleteMessage, clearMessages, deleteMyMessages, isConnected }
}

export function useLiveNotifications(onLive: (n: LiveNotification) => void) {
  const { socket } = useSocket()

  useEffect(() => {
    if (!socket) return
    const handler = (n: LiveNotification) => onLive(n)
    socket.on('notification:live', handler)
    return () => { socket.off('notification:live', handler) }
  }, [socket, onLive])
}
