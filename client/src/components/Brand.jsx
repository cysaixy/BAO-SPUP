import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

/** SPUP seal. Uses the official file at client/public/spup-logo.png (or icon-512.png for large sizes). */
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
  return <img src={size > 64 ? '/icon-512.png' : '/spup-logo.png'} alt="St. Paul University Philippines seal" width={size} height={size}
    onError={() => setMissing(true)} className={`shrink-0 object-contain ${className}`} style={{ width: size, height: size }} />;
}

/** Seal + blackletter university name + office line, as on spup.edu.ph */
export function Lockup({ office = 'Business Affairs Office', size = 'md', onWhite = false, link = true }) {
  const seal = { sm: 40, md: 44, lg: 56 }[size];
  const name = { sm: 'text-[15px] leading-5 min-[380px]:text-[18px] min-[380px]:leading-[22px]', md: 'text-[18px] leading-[22px]', lg: 'text-2xl leading-7' }[size];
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
export function AppBar({ wide = false, office = 'Business Affairs Office · Queue', right }) {
  return (
    <header className="border-b-[3px] border-gold-400 bg-brand-800">
      <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-3 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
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
        <h1 className="font-display text-[28px] leading-[34px] font-extrabold tracking-tight text-brand-700">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[17px] leading-[26px] text-ink-600">{subtitle}</p>}
      </div>
    </>
  );
}

/** Top bar for staff and admin screens: lockup, current screen, then navigation on the right. */
export function StaffBar({ title, subtitle, children }) {
  return (
    <header className="border-b-[3px] border-gold-400 bg-brand-800">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3 lg:px-8">
        <div className="flex min-w-0 items-center gap-5">
          <span className="hidden sm:block"><Lockup /></span>
          <span className="sm:hidden"><Logo size={40} /></span>
          <span className="hidden h-9 w-px bg-white/20 sm:block" />
          <div className="min-w-0">
            <p className="truncate font-display text-lg leading-[22px] font-bold text-white">{title}</p>
            {subtitle && <p className="truncate text-[13px] leading-[18px] text-white/70">{subtitle}</p>}
          </div>
        </div>
        <nav className="flex flex-wrap items-center gap-1">{children}</nav>
      </div>
    </header>
  );
}

const navClass = (active) =>
  `flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm font-semibold hover:bg-white/10 ${active ? 'bg-white/12 text-white' : 'text-white/85'}`;

/** Link, external link or button in the staff bar. */
export function NavItem({ to, href, onClick, icon, children, active = false, newTab = false, label }) {
  const inner = <>{icon && <Icon name={icon} size={18} />}{children && <span className={label ? '' : 'hidden md:inline'}>{children}</span>}</>;
  const aria = label ?? (typeof children === 'string' ? children : undefined);
  if (to) return <Link to={to} className={navClass(active)} aria-label={aria}>{inner}</Link>;
  if (href) return <a href={href} target={newTab ? '_blank' : undefined} rel={newTab ? 'noreferrer' : undefined} className={navClass(active)} aria-label={aria}>{inner}</a>;
  return <button type="button" onClick={onClick} className={navClass(active)} aria-label={aria}>{inner}</button>;
}

export function UserChip({ name, role }) {
  const initials = (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <span className="ml-1 flex items-center gap-2.5 rounded-full bg-white/10 py-1 pr-3 pl-1">
      <span className="flex size-8 items-center justify-center rounded-full bg-gold-400 font-display text-xs font-extrabold text-brand-900">{initials}</span>
      <span className="hidden leading-4 lg:block">
        <span className="block text-sm font-semibold text-white">{name}</span>
        <span className="block text-xs text-white/65">{role}</span>
      </span>
    </span>
  );
}

/** Compact deep-green footer with office details. */
export function BrandFooter() {
  return (
    <footer className="mt-12 border-t-[3px] border-gold-400 bg-brand-900 px-5 py-7 text-center text-[13px] leading-[18px] text-white/80">
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <Logo size={40} />
        <div>
          <p className="font-semibold text-white">Business Affairs Office</p>
          <p>Assessment · Cashiering · Check Releasing · Payroll</p>
        </div>
        <p>
          <a href="tel:+63783961987" className="hover:text-gold-300">(078) 396-1987</a>
          {' · '}
          <a href="mailto:spupadmin@spup.edu.ph" className="hover:text-gold-300">spupadmin@spup.edu.ph</a>
        </p>
        <p className="over text-[11px] tracking-[0.2em] text-gold-400">Caritas · Veritas · Scientia</p>
      </div>
    </footer>
  );
}

export function HelpLink({ section, className = '', children = 'How does this work?' }) {
  return <Link to={`/help${section ? `#${section}` : ''}`} className={`font-semibold text-brand-700 underline underline-offset-3 ${className}`}>{children}</Link>;
}
