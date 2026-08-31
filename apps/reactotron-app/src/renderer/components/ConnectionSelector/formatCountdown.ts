// Formats a remaining-time span (ms) as m:ss for the eviction countdown shown
// above a disconnected connection. Rounds seconds up so the label only reads
// "0:00" at true zero, and clamps negatives to zero.
export const formatCountdown = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, "0")}`
}
