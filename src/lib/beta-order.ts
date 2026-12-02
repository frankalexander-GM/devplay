
export function orderBetasByRichness<T>(
  posts: T[],
  getBeta: (p: T) => { screenshots?: string[] | null; downloads?: number } | null | undefined
): T[] {
  return posts
    .map((p) => {
      const beta = getBeta(p)
      const shots = Array.isArray(beta?.screenshots) ? (beta!.screenshots as string[]) : []
      const hasGif = shots.some((u) => typeof u === 'string' && u.toLowerCase().includes('.gif'))
      return { p, hasGif, shotsCount: shots.length, downloads: beta?.downloads ?? 0 }
    })
    .sort((a, b) => {
      if (a.hasGif !== b.hasGif) return a.hasGif ? -1 : 1
      if (b.shotsCount !== a.shotsCount) return b.shotsCount - a.shotsCount
      return b.downloads - a.downloads
    })
    .map((e) => e.p)
}

export function betaHasGif(screenshots?: string[] | null): boolean {
  return (screenshots ?? []).some(
    (u) => typeof u === 'string' && u.toLowerCase().includes('.gif')
  )
}
