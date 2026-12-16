export function dateValue(s) {
  if (
    !/^\d{4}-\d\d-\d\d(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)?)?$/.test(
      s,
    )
  )
    return
  const day = new Date(s.slice(0, 10) + 'T00:00:00Z')
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== s.slice(0, 10)) return
  const iso = s.replace(' ', 'T') + (s.length > 10 && !/(?:Z|[+-]\d\d:\d\d)$/.test(s) ? 'Z' : '')
  const value = Date.parse(iso)
  if (Number.isFinite(value)) return value
}
