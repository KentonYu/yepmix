export function exportWindow(total, { offset = '', maxCount = '' }) {
  const start = Number(offset),
    limit = maxCount === '' ? total : Number(maxCount)
  if (!/^\d*$/.test(offset) || !Number.isSafeInteger(start) || start >= total)
    return { error: 'Choose a starting offset within the table.' }
  if (!/^\d*$/.test(maxCount) || !Number.isSafeInteger(limit) || limit < 1)
    return { error: 'Enter a positive whole number' }
  return { start, count: Math.min(limit, total - start) }
}
