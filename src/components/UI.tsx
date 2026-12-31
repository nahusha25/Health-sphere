import React, { createContext, useContext, useState } from 'react';
import { CheckCircle2, Inbox, Loader2, Search, X } from 'lucide-react';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_MAP: Record<BadgeTone, string> = {
  success: 'bg-[#E8F5EE] text-[#16865B] border-[#C4E6D4] dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  warning: 'bg-[#FDF5E7] text-[#B57614] border-[#F4DBAF] dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  danger: 'bg-[#FCECEC] text-[#D94B4B] border-[#F4C4C4] dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
  info: 'bg-[#EAF2FB] text-[#3679C9] border-[#C4DCF4] dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  neutral: 'bg-[var(--hs-surface-subtle)] text-[var(--hs-text-muted)] border-[var(--hs-border)]',
};

export function toneForStatus(status: string): BadgeTone {
  const s = status.toLowerCase();
  if (['active', 'vacant', 'paid', 'completed', 'signed', 'approved', 'settled', 'in stock', 'discharged', 'given', 'done', 'collected', 'recorded'].includes(s)) return 'success';
  if (['checked in', 'in consultation', 'in progress', 'admitted', 'scheduled'].includes(s)) return 'info';
  if (['open', 'pending', 'draft', 'under review', 'under cleaning', 'partial', 'low stock', 'waiting', 'high', 'under treatment', 'due'].includes(s)) return 'warning';
  if (['occupied', 'cancelled', 'unpaid', 'rejected', 'out of stock', 'critical'].includes(s)) return 'danger';
  return 'neutral';
}

export const StatusBadge: React.FC<{ label: string; tone?: BadgeTone }> = ({ label, tone }) => {
  const t = tone ?? toneForStatus(label);
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${TONE_MAP[t]}`}>
      {label}
    </span>
  );
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'destructive' | 'ghost';
    size?: 'sm' | 'md';
  }
> = ({ variant = 'primary', size = 'md', className = '', children, ...props }) => {
  const sizes = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-sm';
  const variants = {
    primary: 'bg-[var(--hs-secondary)] text-white hover:bg-[var(--hs-secondary-hover)] border border-transparent',
    secondary: 'bg-[var(--hs-surface)] text-[var(--hs-text)] border border-[var(--hs-border)] hover:bg-[var(--hs-surface-subtle)]',
    destructive: 'bg-[#D94B4B] text-white hover:bg-[#B83B3B] border border-transparent',
    ghost: 'bg-transparent text-[var(--hs-secondary)] hover:bg-[var(--hs-accent)] border border-transparent',
  };
  return (
    <button
      type={props.type ?? 'button'}
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${sizes} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
};

export const Avatar: React.FC<{ name: string; size?: 'sm' | 'md' }> = ({ name, size = 'sm' }) => {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');
  const cls = size === 'md' ? 'w-11 h-11 text-sm' : 'w-8 h-8 text-xs';
  return (
    <span className={`${cls} rounded-full bg-[var(--hs-accent)] text-[var(--hs-primary)] dark:text-[#DDF3F1] font-semibold inline-flex items-center justify-center shrink-0 border border-[var(--hs-border)]`}>
      {initials || 'P'}
    </span>
  );
};

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded-xl shadow-[0_1px_3px_rgba(18,59,70,0.05)] ${className}`}>
    {children}
  </div>
);

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon: React.FC<{ className?: string }>;
  onClick?: () => void;
}> = ({ label, value, sub, icon: Icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="text-left bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded-xl p-4 shadow-[0_1px_3px_rgba(18,59,70,0.05)] hover:border-[var(--hs-secondary)] transition-colors cursor-pointer w-full"
  >
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--hs-text-muted)]">{label}</span>
      <span className="w-7 h-7 rounded-lg bg-[var(--hs-accent)] text-[var(--hs-secondary)] flex items-center justify-center shrink-0">
        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    </div>
    <div className="text-2xl font-bold text-[var(--hs-text)] mt-2 tracking-tight">{value}</div>
    {sub && <div className="text-xs text-[var(--hs-text-muted)] mt-1">{sub}</div>}
  </button>
);

export const EmptyState: React.FC<{ title?: string; description?: string }> = ({
  title = 'No records found',
  description = 'Try adjusting your search or add a new record.',
}) => (
  <div className="py-10 px-4 text-center">
    <div className="w-10 h-10 mx-auto rounded-full bg-[var(--hs-surface-subtle)] border border-[var(--hs-border)] flex items-center justify-center text-[var(--hs-text-muted)] mb-2.5">
      <Inbox className="w-5 h-5" aria-hidden="true" />
    </div>
    <div className="text-sm font-semibold text-[var(--hs-text)]">{title}</div>
    <div className="text-xs text-[var(--hs-text-muted)] mt-0.5">{description}</div>
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <div className="py-10 px-4 flex items-center justify-center gap-2 text-sm text-[var(--hs-text-muted)]">
    <Loader2 className="w-4 h-4 animate-spin text-[var(--hs-secondary)]" aria-hidden="true" />
    <span>{label}</span>
  </div>
);

interface PageHeaderProps {
  title: string;
  help: string;
  search?: string;
  onSearch?: (val: string) => void;
  searchPlaceholder?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  help,
  search,
  onSearch,
  searchPlaceholder = 'Search...',
  actionLabel,
  onAction,
}) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
    <div>
      <h1 className="text-xl font-bold text-[var(--hs-text)] tracking-tight">{title}</h1>
      <p className="text-sm text-[var(--hs-text-muted)] mt-0.5">{help}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2.5">
      {onSearch && (
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--hs-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={search ?? ''}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pl-9 pr-3 py-2 text-sm bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded-lg text-[var(--hs-text)] placeholder-[var(--hs-text-muted)] w-56 focus:border-[var(--hs-secondary)] focus:outline-none"
          />
        </div>
      )}
      {actionLabel && onAction && (
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, onClose, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#123B46]/45 backdrop-blur-[2px] p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded-xl shadow-[0_12px_32px_rgba(18,59,70,0.18)] w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--hs-border)]">
          <h2 className="text-base font-semibold text-[var(--hs-text)]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close modal" className="p-1.5 rounded-lg text-[var(--hs-text-muted)] hover:bg-[var(--hs-surface-subtle)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const Drawer: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, subtitle, onClose, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#123B46]/40 backdrop-blur-[1px]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-xl bg-[var(--hs-surface)] border-l border-[var(--hs-border)] shadow-2xl h-full flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--hs-border)] bg-[var(--hs-surface-subtle)]">
          <div>
            <h2 className="text-base font-semibold text-[var(--hs-text)]">{title}</h2>
            {subtitle && <p className="text-xs text-[var(--hs-text-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close drawer" className="p-1.5 rounded-lg text-[var(--hs-text-muted)] hover:bg-[var(--hs-surface)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export const Pagination: React.FC<{
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}> = ({ page, pageSize, total, onPageChange }) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--hs-border)] text-xs text-[var(--hs-text-muted)]">
      <span>
        Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
      </span>
      <div className="flex items-center gap-1.5">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <span className="px-2 font-semibold text-[var(--hs-text)]">
          {page} / {totalPages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
};

const ToastContext = createContext<(msg: string) => void>(() => {});

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [msg, setMsg] = useState<string | null>(null);
  const show = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg((curr) => (curr === text ? null : curr)), 2800);
  };
  return (
    <ToastContext.Provider value={show}>
      {children}
      {msg && (
        <div role="status" className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg bg-[#123B46] text-white text-sm font-medium shadow-lg border border-[#087F8C]/40">
          <CheckCircle2 className="w-4 h-4 text-[#DDF3F1] shrink-0" aria-hidden="true" />
          <span>{msg}</span>
        </div>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
