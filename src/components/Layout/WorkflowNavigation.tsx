import { useEffect, useRef, useState } from 'react'
import { Menu, Radar, Settings2 } from 'lucide-react'
import type { ActiveTab } from './Sidebar'

const workflows = [
  { label: 'Explore', views: [{ id: 'discover', label: 'Discover Jobs' }, { id: 'companies', label: 'Company Directory' }, { id: 'digest', label: 'Daily Digest' }] },
  { label: 'Organize', views: [{ id: 'saved', label: 'Saved Jobs' }, { id: 'tracker', label: 'Application Tracker' }] },
  { label: 'Operations', views: [{ id: 'sources', label: 'Sources' }, { id: 'scans', label: 'Scan History' }] },
] satisfies { label: string; views: { id: ActiveTab; label: string }[] }[]

export function WorkflowNavigation({ active, onNavigate }: { active: ActiveTab; onNavigate: (tab: ActiveTab) => void }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const selected = workflows.find(group => group.views.some(view => view.id === active))
  const destinations = selected?.views ?? []

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    closeButton.current?.focus()
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [open])

  function navigate(tab: ActiveTab) {
    if (open) close()
    onNavigate(tab)
  }

  return <header className="workflow-masthead">
    <div className="workflow-bar">
      <button className="workflow-brand" type="button" onClick={() => navigate('discover')} aria-label="JobRadar home">
        <Radar size={26} aria-hidden="true" /> JobRadar
      </button>
      <nav className="workflow-groups" aria-label="Workflows">
        {workflows.map(group => <button key={group.label} type="button" aria-current={selected === group ? 'true' : undefined} onClick={() => navigate(group.views[0].id)}>{group.label}</button>)}
      </nav>
      <div className="workflow-utilities">
        <button type="button" className="workflow-settings" aria-current={active === 'settings' ? 'page' : undefined} onClick={() => navigate('settings')}><Settings2 size={16} aria-hidden="true" /> Settings</button>
        <button type="button" className="workflow-menu" ref={trigger} aria-label="Open navigation" aria-expanded={open} aria-controls="workflow-menu" onClick={() => open ? close() : setOpen(true)}><Menu size={22} /></button>
      </div>
    </div>
    {destinations.length > 0 && <nav className="workflow-destinations" aria-label={selected?.label}>
      {destinations.map(view => <button key={view.id} type="button" aria-current={active === view.id ? 'page' : undefined} onClick={() => navigate(view.id)}>{view.label}</button>)}
    </nav>}
    {open && <>
      <button type="button" className="workflow-backdrop" aria-label="Close navigation" onClick={close} />
      <nav className="workflow-menu-panel" id="workflow-menu" aria-label="All destinations">
        <button type="button" ref={closeButton} onClick={close}>Close menu</button>
        {workflows.map(group => <section key={group.label} aria-label={group.label}>
          <p>{group.label}</p>
          {group.views.map(view => <button key={view.id} type="button" aria-current={active === view.id ? 'page' : undefined} onClick={() => navigate(view.id)}>{view.label}</button>)}
        </section>)}
      </nav>
    </>}
  </header>
}
