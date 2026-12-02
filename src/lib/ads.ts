

export const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT || ''
export const ADSENSE_SLOT_FEED = process.env.NEXT_PUBLIC_ADSENSE_SLOT_FEED || ''

export const adsEnabled = Boolean(ADSENSE_CLIENT)

export interface HouseAd {
  title: string
  description: string
  cta: string
  href: string
  emoji: string
}

export const SPONSOR_HOUSE_ADS: HouseAd[] = []

export const AD_EVERY_POSTS = 6
