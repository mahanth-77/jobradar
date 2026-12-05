import React from 'react'
import {
  Compass,
  Bookmark,
  Kanban,
  Radio,
  History,
  Settings,
  X,
  GraduationCap,
  MapPin,
  Sparkles,
  Building2,
} from 'lucide-react'
import { BrandMark } from './BrandMark'

export type ActiveTab =
  | 'discover'
  | 'digest'
  | 'saved'
  | 'tracker'
  | 'companies'
  | 'sources'
  | 'scans'
  | 'settings'

interface SidebarProps {
  activeTab: ActiveTab
  setActiveTab: (tab: ActiveTab) => void
  savedCount: number
  trackedCount: number
  isOpenMobile: boolean
  onCloseMobile: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  savedCount,
  trackedCount,
  isOpenMobile,
  onCloseMobile,
}) => {
  const navItems = [
    {
      id: 'discover' as ActiveTab,
      label: 'Discover Jobs',
      icon: Compass,
      badge: null,
    },
    {
      id: 'digest' as ActiveTab,
      label: 'Daily Digest',
      icon: Sparkles,
      badge: null,
    },
    {
      id: 'saved' as ActiveTab,
      label: 'Saved Jobs',
      icon: Bookmark,
      badge: savedCount,
    },
    {
      id: 'tracker' as ActiveTab,
      label: 'Application Tracker',
      icon: Kanban,
      badge: trackedCount,
    },
    {
      id: 'companies' as ActiveTab,
      label: 'Company Directory',
      icon: Building2,
      badge: 452,
    },
    {
      id: 'sources' as ActiveTab,
      label: 'Source Monitoring',
      icon: Radio,
      badge: null,
    },
    {
      id: 'scans' as ActiveTab,
      label: 'Scan History',
      icon: History,
      badge: null,
    },
    {
      id: 'settings' as ActiveTab,
      label: 'Settings',
      icon: Settings,
      badge: null,
    },
  ]

  return (
    <aside id="primary-navigation" className={`app-sidebar ${isOpenMobile ? 'open' : ''}`}>
      <div className="sidebar-header">
        <div className="brand-badge">
          <BrandMark />
          <div className="brand-lockup">
            <div className="brand-name">JobRadar</div>
            <div className="brand-kicker">THE REQUISITION INDEX</div>
          </div>
        </div>
        {isOpenMobile && (
          <button
            className="btn-ghost"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <nav className="sidebar-nav" aria-label="Primary navigation">
        {navItems.map(item => {
          const Icon = item.icon
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              className={`nav-link-btn ${isActive ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(item.id)
                if (isOpenMobile) onCloseMobile()
              }}
              aria-current={isActive ? 'page' : undefined}
            >
              <div className="nav-item-left">
                <Icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
              </div>
              {item.badge !== null && item.badge > 0 && (
                <span className="nav-count-badge">{item.badge}</span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="sidebar-candidate-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
          <GraduationCap size={15} color="var(--accent-cyan)" />
          <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
            Discovery scope
          </span>
        </div>
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
          <strong>All experience levels</strong> · Software engineering
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
          <MapPin size={12} />
          <span>India & Remote Worldwide</span>
        </div>
      </div>
    </aside>
  )
}
