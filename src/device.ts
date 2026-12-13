type DeviceSignals = Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & {
  userAgentData?: { mobile: boolean }
}

export function isMobileDevice(device: DeviceSignals) {
  const { userAgent, maxTouchPoints, userAgentData } = device
  const mobileUserAgent = /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|Opera Mini/i

  // iPadOS Safari can send a Mac desktop user agent.
  return (
    userAgentData?.mobile === true ||
    mobileUserAgent.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  )
}
