import type { HouseAd } from '@/lib/ads'

export function pickHouseAd(ads: HouseAd[]): HouseAd | null {
  if (!ads || ads.length === 0) return null
  return ads[Math.floor(Math.random() * ads.length)]
}
