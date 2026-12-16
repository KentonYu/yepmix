import EditorCommands from './EditorCommands.jsx'
import { useState } from 'react'
import { FolderOpen, Plus, Save, Folder } from 'lucide-react'
import { Field, Toggle } from './StudioFields'
import { Sheet } from './Records.jsx'
import { locale, tr } from './i18n'

const titles = {
  new: 'New collection',
  list: 'Saved collections',
  save: 'Save collection',
  clone: 'Clone collection',
  rename: 'Rename or move',
  delete: 'Delete collections',
}
const path = (e) => [e.folder, e.name].filter(Boolean).join(' / ')
const order = (a, b) => path(a).localeCompare(path(b), locale)
const fmt = (n) => n.toLocaleString(locale)
function Directory({ list, active, edit, open }) {
  const [marked, set] = useState([])
  const [search, filter] = useState('')
  const term = search.trim().toLowerCase()
  const shown = list.filter((e) => path(e).toLowerCase().includes(term)).sort(order)
  const folders = [...new Set(shown.map((e) => e.folder))]
  const selected = list.filter((e) => marked.includes(e.id))
  function toggle(items, on) {
    const ids = items.map((e) => e.id)
    set(on ? [...new Set([...marked, ...ids])] : marked.filter((id) => !ids.includes(id)))
  }
  return (
    <>
      <div className="stSheetBody">
        <small>
          {tr('Saved in this browser only. Clearing site data removes these collections.')}
        </small>
        {list.length > 0 ? (
          <Field label="Search" type="search" data-start="" value={search} set={filter} />
        ) : (
          <p>
            {tr(
              'No collections saved yet. Open a file or create a collection, then choose Save collection.',
            )}
          </p>
        )}
        {list.length > 0 && !shown.length && <p>{tr('No results')}</p>}
        {folders.map((folder) => {
          const all = list.filter(
            (e) => e.folder === folder || (folder && e.folder.startsWith(folder + '/')),
          )
          return (
            <section key={folder} className="stFolder">
              <div className="stRow">
                <Folder size={16} />
                <strong>{folder || tr('Unfiled')}</strong>
                {!term && (
                  <input
                    aria-label={tr('Select folder') + ' · ' + (folder || tr('Unfiled'))}
                    type="checkbox"
                    checked={all.every((e) => marked.includes(e.id))}
                    onChange={(e) => toggle(all, e.target.checked)}
                  />
                )}
              </div>
              {shown
                .filter((e) => e.folder === folder)
                .map((e) => (
                  <article key={e.id}>
                    <div className="stRow">
                      <button className="stLink" onClick={() => open(e)}>
                        {e.name}
                      </button>
                      {active?.id === e.id && <small>{tr('Open now')}</small>}
                      <input
                        type="checkbox"
                        aria-label={tr('Select') + ' · ' + path(e)}
                        checked={marked.includes(e.id)}
                        onChange={(ev) => toggle([e], ev.target.checked)}
                      />
                    </div>
                    <small>
                      {fmt(e.count)} {tr('Rows')} · {fmt(e.columns)} {tr('Columns')} ·{' '}
                      {new Date(e.updated).toLocaleString(locale)}
                    </small>
                    <div className="stRow">
                      <button className="stBtn" onClick={() => edit('clone', e)}>
                        {tr('Clone collection')}
                      </button>
                      <button className="stBtn" onClick={() => edit('rename', e)}>
                        {tr('Rename or move')}
                      </button>
                      <button className="stLink" onClick={() => edit('delete', [e])}>
                        {tr('Delete')}
                      </button>
                    </div>
                  </article>
                ))}
            </section>
          )
        })}
      </div>
      <div className="stRow stSheetFooter">
        {selected.length > 0 ? (
          <button className="stBtn" onClick={() => edit('delete', selected)}>
            {tr('Delete collections')} · {selected.length}
          </button>
        ) : (
          <button className="stBtn" onClick={() => edit('new')}>
            {tr('New collection')}
          </button>
        )}
      </div>
    </>
  )
}

export default function Collections({
  active,
  files,
  data,
  call,
  saved,
  dirty,
  opened,
  connected,
  busy,
  commands,
}) {
  const [dialog, set] = useState(null)
  const [error, fail] = useState('')
  const [list, show] = useState([])
  const [confirmed, confirm] = useState(false)
  const mode = dialog?.mode
  const close = () => {
    if (!busy) {
      set(null)
      fail('')
    }
  }
  function edit(mode, target) {
    fail('')
    confirm(false)
    set({
      mode,
      target,
      name:
        mode === 'clone'
          ? target.name.slice(0, 80) + ' · ' + tr('Copy')
          : target?.name ||
            (mode === 'save'
              ? files[0][0].name
                  .replace(/\.[^.]+$/, '')
                  .replaceAll('/', '-')
                  .slice(0, 100)
              : ''),
      folder: target?.folder || '',
      first: tr('Column') + ' 1',
      rows: true,
      filters: true,
      copy: false,
    })
  }
  function directory() {
    edit('list')
    show([])
    call({ type: 'directory' }, show, fail)
  }
  function back(items) {
    show(items)
    edit('list')
  }
  function open(entry) {
    if (
      (dirty || (data && !active)) &&
      !window.confirm(tr('Replace the current table? Unsaved changes will be lost.'))
    )
      return
    call(
      { type: 'openCollection', entry, draft: dialog },
      (out) => {
        opened(out)
        set(null)
      },
      fail,
    )
  }
  function submit(e) {
    e.preventDefault()
    const { mode, target, name, folder, copy, rows, filters } = dialog
    const location = { name, folder }
    if (mode === 'new') return open(null)
    if (mode === 'save')
      return call(
        { type: 'saveCollection', location, existing: copy || !target?.id ? null : target, saved },
        (entry) => {
          connected(entry)
          set(null)
        },
        fail,
      )
    if (mode === 'delete')
      return call(
        { type: 'deleteCollections', remove: target },
        (items) => {
          if (active?.id && target.some((t) => t.id === active.id))
            connected({ name: active.name, folder: active.folder }, true)
          back(items)
        },
        fail,
      )
    call(
      {
        type: mode === 'clone' ? 'cloneCollection' : 'organizeCollection',
        location,
        target,
        rows,
        filters,
      },
      (items) => {
        if (mode === 'rename' && active?.id === target.id && active.version === target.version)
          connected(
            items.find((e) => e.id === active.id),
            dirty,
          )
        back(items)
      },
      fail,
    )
  }
  function change(patch) {
    set({ ...dialog, ...patch })
    fail('')
  }
  return (
    <>
      <div className="stRow stLocalTools">
        <button className="stBtn" onClick={() => edit('new')}>
          <Plus size={15} />
          {tr('New collection')}
        </button>
        <button className="stBtn" onClick={directory}>
          <FolderOpen size={15} />
          {tr('Saved collections')}
        </button>
        {data && (
          <button className="stBtn" onClick={() => edit('save', active)}>
            <Save size={15} />
            {tr('Save collection')}
          </button>
        )}
        <EditorCommands
          busy={busy}
          newTable={() => edit('new')}
          items={[
            ['New collection', () => edit('new')],
            ['Saved collections', directory],
            ...(data ? [['Save collection', () => edit('save', active)], ...commands] : []),
          ]}
        />
        {active && (
          <small role="status">
            {tr(dirty || !active.id ? 'Unsaved changes' : 'Saved in this browser')}
          </small>
        )}
      </div>
      {dialog && (
        <Sheet key={mode} title={tr(titles[mode])} error={error} close={close}>
          {mode === 'list' ? (
            <Directory {...{ list, active, edit, open }} />
          ) : (
            <form onSubmit={submit}>
              <div className="stSheetBody">
                {mode === 'delete' ? (
                  <>
                    <strong>
                      {tr('Permanently delete the following collections from this browser?')}
                    </strong>
                    {dialog.target.map((e) => (
                      <div key={e.id}>
                        {path(e)} · {fmt(e.count)} {tr('Rows')}
                      </div>
                    ))}
                    <Toggle
                      label="I understand that this cannot be undone."
                      on={confirmed}
                      set={confirm}
                    />
                  </>
                ) : (
                  <>
                    {mode === 'save' && active?.id && (
                      <Toggle
                        label="Save as a new collection"
                        on={dialog.copy}
                        set={(copy) => change({ copy })}
                      />
                    )}
                    <Field
                      label="Collection name"
                      data-start=""
                      value={dialog.name}
                      set={(name) => change({ name })}
                      maxLength={100}
                      required
                    />
                    {mode === 'new' && (
                      <Field
                        label="First column"
                        value={dialog.first}
                        set={(first) => change({ first })}
                        required
                        maxLength={100}
                      />
                    )}
                    <Field
                      label="Folder (optional)"
                      value={dialog.folder}
                      set={(folder) => change({ folder })}
                      placeholder="Sales / 2026"
                      maxLength={1010}
                    />
                    <small>{tr('Use / for subfolders.')}</small>
                    {mode === 'clone' && (
                      <>
                        <Toggle
                          label="Copy rows"
                          on={dialog.rows}
                          set={(rows) => change({ rows })}
                        />
                        <Toggle
                          label="Copy saved filters"
                          on={dialog.filters}
                          set={(filters) => change({ filters })}
                        />
                      </>
                    )}
                    {mode === 'new' && (
                      <small>
                        {tr(
                          'Start with an empty table. Use Manage columns to add more fields. Save when you want to keep it.',
                        )}
                      </small>
                    )}
                    {mode === 'save' && (
                      <>
                        <strong>
                          {fmt(data.count)} {tr('Rows')} · {fmt(data.head.length)} {tr('Columns')} ·{' '}
                          {fmt(saved.length)} {tr('Saved filters')}
                        </strong>
                        <small>
                          {tr(
                            'Saves the whole table, including hidden fields and filtered-out rows. Edit history is excluded. Save again after changes.',
                          )}
                        </small>
                      </>
                    )}
                    {['save', 'clone'].includes(mode) && (
                      <small>
                        {tr(
                          'Saved in this browser only. Clearing site data removes these collections.',
                        )}
                      </small>
                    )}
                  </>
                )}
              </div>
              <div className="stRow stSheetFooter">
                <button
                  className="stBtn"
                  type="button"
                  onClick={() =>
                    ['delete', 'rename', 'clone'].includes(mode) ? edit('list') : close()
                  }
                >
                  {tr('Cancel')}
                </button>
                <button
                  type="submit"
                  className={'btn' + (mode === 'delete' ? ' stPermanent' : '')}
                  disabled={
                    mode === 'delete'
                      ? !confirmed
                      : !dialog.name.trim() || (mode === 'new' && !dialog.first.trim())
                  }
                >
                  {tr(
                    mode === 'new'
                      ? 'Create table'
                      : mode === 'delete'
                        ? 'Delete permanently'
                        : mode === 'save' && active?.id && !dialog.copy
                          ? 'Update saved collection'
                          : titles[mode],
                  )}
                </button>
              </div>
            </form>
          )}
        </Sheet>
      )}
    </>
  )
}
