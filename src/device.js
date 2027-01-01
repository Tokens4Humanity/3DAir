// Decide once per page load. Rotation, split screen and narrow desktop
// windows must not change the renderer or eject someone from a flight.
export function isPhone({userAgent='',userAgentData,platform=''}) {
 if(/iPad|Tablet|Kindle|Silk\//i.test(userAgent)||platform==='iPad')return false
 if(/iPhone|iPod|Windows Phone|IEMobile|Opera Mini/i.test(userAgent)||/^(iPhone|iPod)$/.test(platform))return true
 if(/\bAndroid\b/i.test(userAgent))return /\bMobile\b/i.test(userAgent)||userAgentData?.mobile===true
 // iPadOS can request a Mac page even when its UA includes "Mobile".
 if(/Macintosh/i.test(userAgent)||platform==='MacIntel')return false
 return userAgentData?.mobile===true||/\bMobi(le)?\b/i.test(userAgent)
}
