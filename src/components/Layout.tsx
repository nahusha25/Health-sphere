import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BedDouble,
  Bell,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  CreditCard,
  FileBarChart2,
  FlaskConical,
  GitBranch,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  RotateCcw,
  Scissors,
  Search,
  Settings,
  ShieldCheck,
  Siren,
  Stethoscope,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiService } from '../services/api';
import { PageKey, ROLE_PAGES, Role } from '../types';
import { Avatar, Button, Modal, StatusBadge, useToast } from './UI';

interface NavItem {
  key: PageKey;
  group: string;
  path: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'home', group: 'Overview', path: '/', label: 'Home', icon: LayoutDashboard },
  { key: 'workflows', group: 'Overview', path: '/workflows', label: 'Workflows', icon: GitBranch },
  { key: 'portal', group: 'Patient Portal', path: '/portal', label: 'My Portal', icon: UserCheck },
  { key: 'patients', group: 'Front Desk', path: '/patients', label: 'Patients', icon: Users },
  { key: 'appointments', group: 'Front Desk', path: '/appointments', label: 'Appointments', icon: CalendarClock },
  { key: 'schedules', group: 'Front Desk', path: '/schedules', label: 'Schedules', icon: Clock },
  { key: 'consultations', group: 'Clinical', path: '/consultations', label: 'Consultations', icon: Stethoscope },
  { key: 'vitals', group: 'Clinical', path: '/vitals', label: 'Vitals', icon: HeartPulse },
  { key: 'questionnaires', group: 'Clinical', path: '/questionnaires', label: 'Questionnaires', icon: ClipboardList },
  { key: 'beds', group: 'Inpatient', path: '/beds', label: 'Beds & Admission', icon: BedDouble },
  { key: 'inpatient_care', group: 'Inpatient', path: '/inpatient-care', label: 'Nursing Care', icon: HeartPulse },
  { key: 'emergency', group: 'Emergency & OT', path: '/emergency', label: 'Emergency', icon: Siren },
  { key: 'operations', group: 'Emergency & OT', path: '/operations', label: 'Operations', icon: Scissors },
  { key: 'rehab', group: 'Emergency & OT', path: '/rehab', label: 'Rehab', icon: Activity },
  { key: 'lab', group: 'Diagnostics', path: '/lab', label: 'Lab & Samples', icon: FlaskConical },
  { key: 'pharmacy', group: 'Pharmacy', path: '/pharmacy', label: 'Pharmacy', icon: Pill },
  { key: 'billing', group: 'Finance', path: '/billing', label: 'Billing', icon: CreditCard },
  { key: 'insurance', group: 'Finance', path: '/insurance', label: 'Insurance', icon: ShieldCheck },
  { key: 'admin_masters', group: 'Admin', path: '/admin', label: 'Hospital Setup', icon: Settings },
  { key: 'reports', group: 'Admin', path: '/reports', label: 'Reports', icon: FileBarChart2 },
];

const ROLES: Role[] = ['Admin', 'Doctor', 'Nurse', 'Lab', 'Pharmacist', 'Accounts', 'Patient'];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, role, setRole, dark, toggleDark, resetDemo, session, isFrappeMode, loginFrappe, logoutFrappe, canAccessPage } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authForm, setAuthForm] = useState({ usr: '', pwd: '' });
  const [authErr, setAuthErr] = useState('');
  const [q, setQ] = useState('');
  const [livePatients, setLivePatients] = useState<{ name: string; patient_name?: string; mobile?: string; blood_group?: string }[]>([]);
  const [notifications, setNotifications] = useState<{
    name: string;
    subject: string;
    type: string;
    document_type?: string;
    document_name?: string;
    read: number;
    creation: string;
  }[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const connectedUser = session?.user || null;
  const visibleNav = NAV_ITEMS.filter((item) => canAccessPage(item.key));
  const groups = [...new Set(visibleNav.map((i) => i.group))];

  const loadNotifications = React.useCallback(async () => {
    if (!isFrappeMode) return;
    try {
      const res = await apiService.fetchNotifications(25);
      setNotifications(res.notifications || []);
      setUnreadCount(res.unread || 0);
    } catch {
      // ignore background poll errors
    }
  }, [isFrappeMode]);

  useEffect(() => {
    if (!isFrappeMode) return;
    loadNotifications();
    const timer = setInterval(loadNotifications, 20000);
    return () => clearInterval(timer);
  }, [isFrappeMode, loadNotifications]);

  useEffect(() => {
    if (!searchOpen || !isFrappeMode) return;
    let active = true;
    const t = setTimeout(() => {
      apiService
        .fetchPaginated<{ name: string; patient_name?: string; mobile?: string; blood_group?: string }>('Patient', 1, 12, q)
        .then((res) => {
          if (active) setLivePatients(res.rows || []);
        })
        .catch(() => {});
    }, 180);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [searchOpen, isFrappeMode, q]);

  const currentNav = NAV_ITEMS.find((i) => i.path === location.pathname) || (location.pathname.startsWith('/patients/') ? { label: 'Patient 360°' } : { label: 'Workspace' });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleRoleChange = (nextRole: Role) => {
    setRole(nextRole);
    const firstKey = ROLE_PAGES[nextRole][0];
    const target = NAV_ITEMS.find((i) => i.key === firstKey);
    if (target) navigate(target.path);
    toast(`Switched role to ${nextRole}`);
  };

  const handleReset = () => {
    resetDemo();
    setProfileOpen(false);
    toast('Demo sample data reset');
  };

  const toggleGroup = (grp: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [grp]: !prev[grp] }));
  };

  const alertCount = isFrappeMode
    ? unreadCount
    : state.emergencies.filter((e) => e.priority === 'Critical' && e.status !== 'Discharged').length +
      state.labs.filter((l) => l.status !== 'Signed').length +
      state.medicines.filter((m) => m.stock <= m.reorderLevel).length;

  const occupiedBeds = state.beds.filter((b) => b.status === 'Occupied').length;
  const matchedPatients = state.patients.filter(
    (p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.id.toLowerCase().includes(q.toLowerCase()) || p.mobile.includes(q)
  );

  return (
    <div className="min-h-screen flex bg-[var(--hs-bg)] text-[var(--hs-text)]">
      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-[#123B46]/50 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />
      )}

      {/* Dark Teal Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={`fixed inset-y-0 left-0 z-40 bg-[#123B46] text-white flex flex-col border-r border-[#0D2B33] transition-all duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'w-[68px]' : 'w-60'}`}
      >
        <div className="h-15 px-3.5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-[#087F8C] flex items-center justify-center text-[#DDF3F1] shrink-0">
              <HeartPulse className="w-4 h-4" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <div className="text-sm font-semibold tracking-tight text-white leading-tight">Health Sphere</div>
                <div className="text-[11px] text-[#DDF3F1]/75">Hospital Suite</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-[#DDF3F1]/70 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <button type="button" className="lg:hidden p-1.5 rounded-lg text-white/80" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3">
          {groups.map((grp) => {
            const isGroupClosed = !!collapsedGroups[grp];
            return (
              <div key={grp}>
                {!collapsed && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(grp)}
                    className="w-full flex items-center justify-between px-2.5 mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#DDF3F1]/60 hover:text-[#DDF3F1] cursor-pointer"
                  >
                    <span>{grp}</span>
                    {isGroupClosed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                )}
                {(!isGroupClosed || collapsed) && (
                  <div className="space-y-0.5">
                    {visibleNav.filter((i) => i.group === grp).map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.key}
                          to={item.path}
                          end={item.path === '/'}
                          title={collapsed ? item.label : undefined}
                          onClick={() => setMobileOpen(false)}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                              isActive
                                ? 'bg-[#087F8C] text-white font-semibold shadow-xs'
                                : 'text-white/80 hover:bg-white/10 hover:text-white'
                            } ${collapsed ? 'justify-center' : ''}`
                          }
                        >
                          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="p-3 m-2.5 rounded-lg bg-white/8 border border-white/10 text-xs text-[#DDF3F1]/85">
            <div className="font-semibold text-white">{connectedUser ? 'Connected Mode' : 'Demo Mode'}</div>
            <div className="text-[11px] text-[#DDF3F1]/70 mt-0.5">
              {state.patients.length} Patients · {occupiedBeds}/{state.beds.length} Beds
            </div>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-15 bg-[var(--hs-surface)] border-b border-[var(--hs-border)] px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open menu" className="lg:hidden p-2 rounded-lg border border-[var(--hs-border)]">
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 text-sm truncate">
              <span className="text-[var(--hs-text-muted)] font-medium hidden sm:inline">Health Sphere</span>
              <span className="text-[var(--hs-text-muted)] hidden sm:inline">/</span>
              <span className="font-semibold text-[var(--hs-text)] truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--hs-border)] bg-[var(--hs-surface-subtle)] text-[var(--hs-text-muted)] hover:border-[var(--hs-secondary)] cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Search patients...</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded">Ctrl+K</kbd>
            </button>

            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              aria-label="Notifications"
              className="relative p-2 rounded-lg border border-[var(--hs-border)] bg-[var(--hs-surface)] hover:bg-[var(--hs-surface-subtle)] cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[var(--hs-text-muted)]" />
              {alertCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#D94B4B] text-white text-[10px] font-bold flex items-center justify-center">
                  {alertCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleDark}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-[var(--hs-border)] bg-[var(--hs-surface)] hover:bg-[var(--hs-surface-subtle)] cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4 text-[#D99121]" /> : <Moon className="w-4 h-4 text-[var(--hs-text-muted)]" />}
            </button>

            <label htmlFor="role-switcher" className="sr-only">Switch Role</label>
            <select
              id="role-switcher"
              value={role}
              disabled={isFrappeMode && !session?.isAdmin}
              title={isFrappeMode && !session?.isAdmin ? 'Role enforced by Frappe server permissions' : 'Switch workspace role'}
              onChange={(e) => handleRoleChange(e.target.value as Role)}
              className="px-2.5 py-1.5 text-xs font-semibold bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded-lg text-[var(--hs-text)] cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
            >
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((p) => !p)}
                aria-label="User menu"
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-[var(--hs-border)] bg-[var(--hs-surface)] hover:bg-[var(--hs-surface-subtle)] cursor-pointer"
              >
                <Avatar name={connectedUser || role} />
                <ChevronDown className="w-3.5 h-3.5 text-[var(--hs-text-muted)]" />
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[var(--hs-surface)] border border-[var(--hs-border)] shadow-lg p-2 z-50 text-sm">
                  <div className="px-2.5 py-2 border-b border-[var(--hs-border)] mb-1">
                    <div className="font-semibold">{connectedUser || `Demo ${role}`}</div>
                    <div className="text-xs text-[var(--hs-text-muted)]">{connectedUser ? 'Frappe Session' : 'Local Sample Data'}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setProfileOpen(false); setAuthOpen(true); }}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--hs-surface-subtle)] text-xs font-medium cursor-pointer"
                  >
                    {connectedUser ? 'Manage Backend Session' : 'Connect to Frappe Backend'}
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="w-full flex items-center gap-2 text-left px-2.5 py-2 rounded-lg hover:bg-[var(--hs-surface-subtle)] text-xs font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
                  </button>
                  {connectedUser && (
                    <button
                      type="button"
                      onClick={async () => {
                        await logoutFrappe();
                        setProfileOpen(false);
                        toast('Logged out of backend');
                      }}
                      className="w-full flex items-center gap-2 text-left px-2.5 py-2 rounded-lg text-[#D94B4B] hover:bg-[#FCECEC] text-xs font-medium cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Logout
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      <Modal open={searchOpen} title="Quick Patient Search" onClose={() => setSearchOpen(false)}>
        <input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Type patient name, ID or mobile..."
          className="w-full px-3.5 py-2 text-sm border border-[var(--hs-border)] rounded-lg mb-4 bg-[var(--hs-surface)]"
        />
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {(isFrappeMode
            ? livePatients.map((p) => ({
                id: p.name,
                name: p.patient_name || p.name,
                mobile: p.mobile || '',
                bloodGroup: p.blood_group || '—',
              }))
            : matchedPatients
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSearchOpen(false);
                navigate(role === 'Patient' ? '/portal' : role === 'Accounts' ? '/billing' : `/patients/${p.id}`);
              }}
              className="w-full flex items-center justify-between p-2.5 rounded-lg border border-[var(--hs-border)] hover:bg-[var(--hs-surface-subtle)] text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Avatar name={p.name} />
                <div>
                  <div className="text-sm font-semibold">{p.name}</div>
                  <div className="text-xs text-[var(--hs-text-muted)]">{p.id} · {p.mobile}</div>
                </div>
              </div>
              <StatusBadge label={p.bloodGroup} tone="info" />
            </button>
          ))}
        </div>
      </Modal>

      <Modal
        open={alertsOpen}
        title={isFrappeMode ? 'Notifications (Frappe Realtime)' : 'Hospital Alerts (Sample Data)'}
        onClose={() => setAlertsOpen(false)}
      >
        {isFrappeMode ? (
          <div className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--hs-border)]">
              <span className="text-xs text-[var(--hs-text-muted)]">{unreadCount} unread notifications</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await apiService.markNotificationRead();
                  loadNotifications();
                }}
              >
                Mark all read
              </Button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-[var(--hs-text-muted)] py-4 text-center">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.name}
                  type="button"
                  onClick={async () => {
                    if (!n.read) {
                      await apiService.markNotificationRead(n.name).catch(() => {});
                      loadNotifications();
                    }
                    setAlertsOpen(false);
                    if (n.document_type === 'Patient' && n.document_name) navigate(`/patients/${n.document_name}`);
                    else if (n.document_type === 'Lab Test') navigate('/lab');
                    else if (n.document_type === 'Inpatient Record') navigate('/beds');
                    else if (n.document_type === 'Sales Invoice') navigate('/billing');
                    else navigate('/workflows');
                  }}
                  className={`w-full text-left p-3 rounded-lg border flex justify-between items-center gap-3 cursor-pointer ${
                    n.read
                      ? 'border-[var(--hs-border)] bg-[var(--hs-surface)]'
                      : 'border-[var(--hs-secondary)]/40 bg-[var(--hs-accent)]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--hs-text)] truncate">{n.subject}</div>
                    <div className="text-xs text-[var(--hs-text-muted)]">
                      {n.document_type || 'System'} {n.document_name ? `· ${n.document_name}` : ''} · {String(n.creation || '').slice(0, 16)}
                    </div>
                  </div>
                  <StatusBadge label={n.read ? 'Read' : 'New'} tone={n.read ? 'neutral' : 'info'} />
                </button>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-2.5 text-sm">
            {state.emergencies.filter((e) => e.priority === 'Critical' && e.status !== 'Discharged').map((e) => (
              <div key={e.id} className="p-3 rounded-lg border border-[#F4C4C4] bg-[#FCECEC] text-[#D94B4B] flex justify-between items-center">
                <span><strong>Critical:</strong> {e.patientName} — {e.complaint}</span>
                <StatusBadge label="Critical" tone="danger" />
              </div>
            ))}
            {state.labs.filter((l) => l.status !== 'Signed').map((l) => (
              <div key={l.id} className="p-3 rounded-lg border border-[#F4DBAF] bg-[#FDF5E7] text-[#B57614] flex justify-between items-center">
                <span><strong>Lab Pending:</strong> {l.template} ({l.patientName})</span>
                <StatusBadge label={l.status} tone="warning" />
              </div>
            ))}
            {state.medicines.filter((m) => m.stock <= m.reorderLevel).map((m) => (
              <div key={m.id} className="p-3 rounded-lg border border-[var(--hs-border)] bg-[var(--hs-surface-subtle)] flex justify-between items-center">
                <span><strong>Stock:</strong> {m.name} ({m.stock} left)</span>
                <StatusBadge label={m.stock === 0 ? 'Out of Stock' : 'Low Stock'} />
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal open={authOpen} title="Backend Connection (Frappe / Marley Health)" onClose={() => setAuthOpen(false)}>
        {connectedUser ? (
          <div className="space-y-4 text-sm">
            <p>Connected to Frappe backend as <strong>{connectedUser}</strong> ({session?.activeFrappeRole}).</p>
            <Button
              variant="secondary"
              onClick={async () => {
                await logoutFrappe();
                setAuthOpen(false);
                toast('Switched back to Demo Mode');
              }}
            >
              Disconnect &amp; Use Demo Mode
            </Button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setAuthErr('');
              try {
                const sess = await loginFrappe(authForm.usr, authForm.pwd);
                setAuthOpen(false);
                toast(`Connected as ${sess.user}`);
                const firstKey = ROLE_PAGES[sess.mappedRole][0];
                const target = NAV_ITEMS.find((i) => i.key === firstKey);
                if (target) navigate(target.path);
              } catch (err) {
                setAuthErr(err instanceof Error ? err.message : 'Login failed');
              }
            }}
            className="space-y-3"
          >
            <p className="text-xs text-[var(--hs-text-muted)]">Sign in to connect to your live Frappe/Marley Health server (`/api`), or stay in local Demo Mode.</p>
            {authErr && <div className="p-2.5 text-xs font-semibold rounded-lg bg-[#FCECEC] text-[#D94B4B]">{authErr}</div>}
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Username / Email</label><input required value={authForm.usr} onChange={(e) => setAuthForm({ ...authForm, usr: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Password</label><input type="password" required value={authForm.pwd} onChange={(e) => setAuthForm({ ...authForm, pwd: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setAuthOpen(false)}>Stay in Demo Mode</Button>
              <Button type="submit" variant="primary">Sign In</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
