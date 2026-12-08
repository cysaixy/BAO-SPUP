import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

/** SPUP seal. Uses the official file at client/public/spup-logo.png (300 × 300, sharp up to about 150 px). */
export function Logo({ size = 44, className = '' }) {
  const [missing, setMissing] = useState(false);
  if (missing) {
    return (
      <div style={{ width: size, height: size }} aria-label="SPUP"
        className={`flex shrink-0 items-center justify-center rounded-full bg-gold-400 font-display text-[0.6rem] font-bold text-brand-800 ${className}`}>
        SPUP
      </div>
    );
  }
  return <img src="/spup-logo.png" alt="St. Paul University Philippines seal" width={size} height={size}
    onError={() => setMissing(true)} className={`shrink-0 object-contain ${className}`} style={{ width: size, height: size }} />;
}

/** Seal + blackletter university name + office line, as on spup.edu.ph */
export function Lockup({ office = 'Business Affairs Office', size = 'md', onWhite = false, link = true }) {
  const seal = { sm: 40, md: 44, lg: 56 }[size];
  const name = { sm: 'text-[15px] leading-5 min-[380px]:text-[18px] min-[380px]:leading-5.5', md: 'text-[18px] leading-5.5', lg: 'text-2xl leading-7' }[size];
  const body = (
    <span className="flex min-w-0 items-center gap-3">
      <Logo size={seal} />
      <span className="min-w-0">
        <span className={`block font-wordmark whitespace-nowrap ${name} ${onWhite ? 'text-brand-700' : 'text-white'}`}>St. Paul University Philippines</span>
        <span className={`over mt-0.5 block truncate text-[10px] leading-3 tracking-[0.12em] ${onWhite ? 'text-ink-600' : 'text-gold-400'}`}>{office}</span>
      </span>
    </span>
  );
  return link ? <Link to="/" className="min-w-0 rounded-lg focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:outline-none">{body}</Link> : body;
}

/** Green top bar for the client screens, with a help button on the right. */
export function AppBar({ wide = false, office = 'Business Affairs Office', right }) {
  return (
    <header className="safe-top sticky top-0 z-40 border-b-[3px] border-gold-400 bg-brand-800">
      <div className={`safe-x mx-auto flex items-center justify-between gap-3 py-3 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
        <Lockup size="sm" office={office} />
        {right ?? (
          <Link to="/help" aria-label="How BAO Queue works"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20">
            <Icon name="help" size={22} />
          </Link>
        )}
      </div>
    </header>
  );
}

/** App bar plus a page title, for simple pages (help, not found). */
export function BrandHeader({ title = 'BAO Queue', subtitle, wide = false }) {
  return (
    <>
      <AppBar wide={wide} />
      <div className={`mx-auto px-4 pt-7 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
        <h1 className="font-display text-[28px] leading-8.5 font-extrabold tracking-tight text-brand-700">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[17px] leading-6.5 text-ink-600">{subtitle}</p>}
      </div>
    </>
  );
}

/**
 * Top bar for staff and admin screens: seal, current screen, navigation in the middle, status and user menu on the right.
 * `heading` replaces the title and subtitle, e.g. with the admin's queue switcher. One row on large screens: a long title shortens with "…".
 */
export function StaffBar({ title, subtitle, heading, children, right, navClassName = '' }) {
  return (
    <header className="safe-top sticky top-0 z-40 border-b-[3px] border-gold-400 bg-brand-800">
      <div className="safe-x mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 py-2.5 lg:flex-nowrap">
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4 lg:flex-initial">
          <Link to="/" className="shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:outline-none" aria-label="BAO Queue home"><Logo size={38} /></Link>
          {/* With a switcher as the heading, the seal alone stands for BAO Queue, leaving room for long queue names */}
          {!heading && <span className="hidden font-display text-[15px] font-extrabold tracking-wide whitespace-nowrap text-white xl:inline">BAO Queue</span>}
          {!heading && <span className="hidden h-8 w-px shrink-0 bg-white/20 xl:block" />}
          {heading ?? (
            <div className="min-w-0">
              {/* Phones: up to two lines, so long counter names like "Check Requisition & Releasing" show in full */}
              <p className="font-display text-[15px] leading-4.5 font-bold text-white max-sm:line-clamp-2 sm:truncate sm:text-[17px] sm:leading-5">{title}</p>
              {subtitle && <p className="truncate text-[13px] leading-4 text-white/70">{subtitle}</p>}
            </div>
          )}
        </div>
        <nav className={`flex flex-wrap items-center gap-1 lg:mx-auto lg:shrink-0 lg:flex-nowrap ${navClassName}`}>{children}</nav>
        {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
      </div>
    </header>
  );
}

/** Connection status for live updates. Icon only on laptop widths, where the bar is most crowded. */
export function LiveBadge({ connected }) {
  const text = connected ? 'Live' : 'Reconnecting';
  return (
    <span title={text} className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors sm:flex lg:max-xl:px-2 ${connected ? 'bg-green-500/20 text-green-100' : 'bg-white/10 text-white/70'}`}>
      <Icon name={connected ? 'wifi' : 'wifi-off'} size={14} /><span className="lg:max-xl:sr-only">{text}</span>
    </span>
  );
}

const initialsOf = (name) => (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** Avatar button that opens a small menu (change password, guide, log out…). */
export function UserMenu({ name, role, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="flex cursor-pointer items-center gap-2 rounded-full bg-white/10 py-1 pr-2 pl-1 text-white hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:outline-none">
        <span className="flex size-8 items-center justify-center rounded-full bg-gold-400 font-display text-xs font-extrabold text-brand-900">{initialsOf(name)}</span>
        <span className="hidden text-left leading-4 whitespace-nowrap xl:block">
          <span className="block text-sm font-semibold">{name}</span>
          <span className="block text-xs text-white/65">{role}</span>
        </span>
        <Icon name="chevron-down" size={16} className={`transition-transform duration-200 max-sm:hidden ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" onClick={() => setOpen(false)}
          className="absolute right-0 z-40 mt-2 w-60 origin-top-right animate-pop-in overflow-hidden rounded-2xl border border-ink-200 bg-white p-1.5 text-ink-900 shadow-raised motion-reduce:animate-none">
          <div className="px-3 pt-2 pb-2.5 xl:hidden"><p className="text-sm font-semibold">{name}</p><p className="text-xs text-ink-600">{role}</p></div>
          {children}
        </div>
      )}
    </div>
  );
}

const menuItemClass = (danger) =>
  `flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-brand-50 ${danger ? 'text-danger-600 hover:bg-danger-50' : 'text-ink-900'}`;

export function MenuItem({ icon, children, onClick, to, href, newTab = false, danger = false }) {
  const inner = <><Icon name={icon} size={18} className={danger ? 'text-danger-600' : 'text-brand-700'} />{children}</>;
  if (to) return <Link role="menuitem" to={to} className={menuItemClass(danger)}>{inner}</Link>;
  if (href) return <a role="menuitem" href={href} target={newTab ? '_blank' : undefined} rel={newTab ? 'noreferrer' : undefined} className={menuItemClass(danger)}>{inner}</a>;
  return <button role="menuitem" type="button" onClick={onClick} className={menuItemClass(danger)}>{inner}</button>;
}

export const MenuSeparator = () => <hr className="mx-2 my-1 border-ink-200" />;

const navClass = (active, extra = '') =>
  `flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm font-semibold whitespace-nowrap transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:outline-none ${active ? 'bg-white/12 text-white' : 'text-white/85'} ${extra}`;

/** Link, external link or button in the staff bar. */
export function NavItem({ to, href, onClick, icon, children, active = false, newTab = false, label, className = '' }) {
  const inner = <>{icon && <Icon name={icon} size={18} />}{children && <span className={label ? '' : 'hidden md:inline'}>{children}</span>}</>;
  const aria = label ?? (typeof children === 'string' ? children : undefined);
  if (to) return <Link to={to} className={navClass(active, className)} aria-label={aria}>{inner}</Link>;
  if (href) return <a href={href} target={newTab ? '_blank' : undefined} rel={newTab ? 'noreferrer' : undefined} className={navClass(active, className)} aria-label={aria}>{inner}</a>;
  return <button type="button" onClick={onClick} className={navClass(active, className)} aria-label={aria}>{inner}</button>;
}


/** SPUP motto, words spaced apart (no separators). */
export function Motto({ className = '' }) {
  return (
    <p className={`over flex flex-wrap justify-center gap-x-[1.4em] text-[11px] tracking-[0.22em] text-gold-400 ${className}`}>
      <span>Caritas</span><span>Veritas</span><span>Scientia</span>
    </p>
  );
}

/** Deep-green footer for the payer pages: office, counters, contacts, motto, and a quiet staff sign-in link. */
export function BrandFooter() {
  return (
    <footer className="mt-12 border-t-[3px] border-gold-400 bg-brand-900 px-5 pt-8 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center text-white/80">
      <div className="mx-auto flex max-w-md flex-col items-center gap-5">
        <div className="flex flex-col items-center gap-2.5">
          <Logo size={44} />
          <p className="font-display text-base font-bold text-white">Business Affairs Office</p>
          <ul className="flex flex-wrap justify-center gap-1.5" aria-label="BAO counters">
            {['Assessment', 'Cashiering', 'Check Releasing', 'Payroll'].map((c) => (
              <li key={c} className="rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/80">{c}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col items-center gap-1 text-sm sm:flex-row sm:gap-6">
          <a href="tel:+63783961987" className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:text-gold-300">
            <Icon name="phone" size={16} className="text-gold-400" />(078) 396-1987
          </a>
          <a href="mailto:spupadmin@spup.edu.ph" className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:text-gold-300">
            <Icon name="mail" size={16} className="text-gold-400" />spupadmin@spup.edu.ph
          </a>
        </div>
        <Motto />
        <div className="w-full border-t border-white/10 pt-3">
          <Link to="/staff/login" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs text-white/55 hover:bg-white/5 hover:text-white">
            <Icon name="key" size={14} />Staff sign in
          </Link>
        </div>
      </div>
    </footer>
  );
}

export function HelpLink({ section, className = '', children = 'How does this work?' }) {
  return <Link to={`/help${section ? `#${section}` : ''}`} className={`font-semibold text-brand-700 underline underline-offset-3 ${className}`}>{children}</Link>;
}
