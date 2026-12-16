import { useState, useMemo } from 'react'
import { tr, locale } from './i18n'

export const number = new Intl.NumberFormat(locale)
export function size(n: number) {
  const unit = n >= 1024 ** 3 ? 3 : n >= 1024 ** 2 ? 2 : n >= 1024 ? 1 : 0
  return (
    (n / 1024 ** unit).toLocaleString(locale, { maximumFractionDigits: 2 }) +
    ' ' +
    ['B', 'KiB', 'MiB', 'GiB'][unit]
  )
}

type Part = { name: string; count: number; size?: number }
export function PartList({ groups }: { groups: Part[] }) {
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.toLowerCase()
    return q ? groups.filter((g) => g.name.toLowerCase().includes(q)) : groups
  }, [groups, query])
  const pages = Math.ceil(filtered.length / 25)
  return (
    <div>
      {groups.length > 25 && (
        <div className="stRow stPager">
          <input
            type="search"
            className="stSearch"
            aria-label={tr('Search groups')}
            placeholder={tr('Search groups')}
            value={query}
            onChange={(e) => {
              setPage(0)
              setQuery(e.target.value)
            }}
          />
          <button
            className="stBtn"
            aria-label={tr('Previous page')}
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            ←
          </button>
          {pages ? page + 1 : 0} / {pages}
          <button
            className="stBtn"
            aria-label={tr('Next page')}
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            →
          </button>
        </div>
      )}
      <div className="stFiles" key={page + '-' + query}>
        <strong role="status">
          {filtered.length
            ? number.format(filtered.length) + ' ' + tr(filtered.length === 1 ? 'file' : 'files')
            : tr('No matching groups. Try a different search.')}
        </strong>
        {filtered.slice(page * 25, page * 25 + 25).map((g) => (
          <div key={g.name}>
            {g.name}
            <span>
              {number.format(g.count)} {tr(g.count === 1 ? 'row' : 'rows')}
              {g.size !== undefined ? ' · ' + size(g.size) : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
