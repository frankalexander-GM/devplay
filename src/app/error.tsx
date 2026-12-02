'use client'

import { useEffect } from 'react'
import { AlertTriangle, ArrowLeft, Home, RefreshCw } from 'lucide-react'
import { RetroScreen, RetroPrimaryButton, RetroSecondaryButton } from '@/components/devplay/shared/retro-screen'

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {

  useEffect(() => {
    console.error('[DevPlay] Error de runtime:', error)
  }, [error])

  return (
    <RetroScreen
      icon={AlertTriangle}
      badge="Error inesperado"
      title="¡Ups! Algo salió mal"
      message="La plaza dio un tropiezo, pero no pasa nada: dale Reintentar y seguimos jugando. Si el problema sigue, vuelve en un ratito."
      note={error?.digest ? `Código de seguimiento: ${error.digest}` : undefined}
      actions={
        <>
          <RetroPrimaryButton onClick={() => window.location.reload()}>
            <RefreshCw className="h-5 w-5" />
            Reintentar
          </RetroPrimaryButton>
          <RetroSecondaryButton href="/">
            <Home className="h-5 w-5" />
            Volver al inicio
          </RetroSecondaryButton>
          <RetroSecondaryButton
            onClick={() => {
              if (typeof window !== 'undefined' && window.history.length > 1) {
                window.history.back()
              } else {
                window.location.assign('/')
              }
            }}
          >
            <ArrowLeft className="h-5 w-5" />
            Volver atrás
          </RetroSecondaryButton>
        </>
      }
    />
  )
}
