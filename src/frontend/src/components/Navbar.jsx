// Navbar (PA3 S03 controls 1–4): search bar, filter control, "Create Post" and the user menu
// for students; links to the three admin screens for administrators.
import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { CATEGORIES, COLORS, LOCATIONS, REPORT_TYPES } from '../lib/constants';
import { buildFeedSearch, countActiveFilters, FILTER_KEYS, readFeedParams } from '../lib/feedParams';

/** Closes a dropdown on outside click or Escape. */
function useDismiss(open, setOpen) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);
  return ref;
}

/** Current feed params when on Home, otherwise empty (searching from another page starts fresh). */
function useFeedParams() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  return location.pathname === '/' ? readFeedParams(searchParams) : readFeedParams(new URLSearchParams());
}

export function SearchBar({ className = '' }) {
  const navigate = useNavigate();
  const params = useFeedParams();
  const [keyword, setKeyword] = useState(params.q);
  const inputId = useId();

  // Keep the input in sync when the URL changes (e.g. "Clear search" on Home).
  useEffect(() => setKeyword(params.q), [params.q]);

  function handleSubmit(event) {
    event.preventDefault();
    // FR-09: trimmed keyword; an empty search resets the list. Always back to page 1.
    navigate(`/${buildFeedSearch({ ...params, q: keyword.trim(), page: 1 })}`);
  }

  return (
    <form role="search" onSubmit={handleSubmit} className={`relative flex items-center ${className}`}>
      <label htmlFor={inputId} className="sr-only">
        Search reports by item name or keyword
      </label>
      <input
        id={inputId}
        type="search"
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        placeholder="Search lost & found items…"
        className="input pr-10"
        autoComplete="off"
      />
      <button
        type="submit"
        className="absolute right-1 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
        aria-label="Search"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
      </button>
    </form>
  );
}

const EMPTY_FILTERS = Object.fromEntries(FILTER_KEYS.map((k) => [k, '']));

export function FilterControl() {
  const navigate = useNavigate();
  const params = useFeedParams();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const ref = useDismiss(open, setOpen);
  const active = countActiveFilters(params);

  function toggle() {
    if (!open) setDraft(Object.fromEntries(FILTER_KEYS.map((k) => [k, params[k]])));
    setOpen((v) => !v);
  }

  function apply(next) {
    navigate(`/${buildFeedSearch({ ...params, ...next, page: 1 })}`);
    setOpen(false);
  }

  const select = (key, label, options) => (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      <select className="input" value={draft[key]} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}>
        <option value="">All</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="relative" ref={ref}>
      <button type="button" className="btn-secondary" onClick={toggle} aria-expanded={open} aria-haspopup="dialog">
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 5h16M7 12h10M10 19h4" strokeLinecap="round" />
        </svg>
        <span className="hidden sm:inline">Filters</span>
        <span className="sr-only sm:hidden">Filters</span>
        {active > 0 && (
          <span className="rounded-full bg-indigo-600 px-1.5 text-xs text-white" aria-label={`${active} active`}>
            {active}
          </span>
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Filter reports"
          className="absolute right-0 z-40 mt-2 w-72 space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
        >
          {select('type', 'Report type', REPORT_TYPES)}
          {select('category', 'Category', CATEGORIES)}
          {select('location', 'Campus location', LOCATIONS)}
          {select('color', 'Colour', COLORS)}
          <div className="flex justify-between gap-2 pt-1">
            <button type="button" className="btn-secondary" onClick={() => apply(EMPTY_FILTERS)}>
              Clear
            </button>
            <button type="button" className="btn-primary" onClick={() => apply(draft)}>
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { currentUser, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, setOpen);
  const name = currentUser?.username || currentUser?.email || 'Account';

  async function handleLogout() {
    setOpen(false);
    await logout();
    navigate('/login', { replace: true, state: null }); // FR-03 / AC03.1
  }

  const item = 'block w-full rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700" aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-32 truncate lg:inline">{name}</span>
        <span className="sr-only lg:hidden">Account menu</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          <div className="border-b border-slate-100 px-3 py-2">
            <p className="truncate text-sm font-semibold text-slate-900">{currentUser?.username}</p>
            <p className="truncate text-xs text-slate-500">{currentUser?.email}</p>
            <p className="mt-0.5 text-xs text-slate-500">{currentUser?.role}</p>
          </div>
          {isAdmin ? (
            <>
              <Link role="menuitem" to="/admin/reports" className={item} onClick={() => setOpen(false)}>
                Manage reports
              </Link>
              <Link role="menuitem" to="/admin/claims" className={item} onClick={() => setOpen(false)}>
                Review claims
              </Link>
              <Link role="menuitem" to="/admin/returns" className={item} onClick={() => setOpen(false)}>
                Return records
              </Link>
            </>
          ) : (
            <Link role="menuitem" to="/my-reports" className={item} onClick={() => setOpen(false)}>
              My reports
            </Link>
          )}
          <button role="menuitem" type="button" className={`${item} text-red-700`} onClick={handleLogout}>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

function Logo({ to }) {
  return (
    <Link to={to} className="flex shrink-0 items-center gap-2 text-lg font-bold text-slate-900">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <span>ReFind</span>
    </Link>
  );
}

const adminLink = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`;

export default function Navbar() {
  const { isAdmin } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <Logo to={isAdmin ? '/admin/reports' : '/'} />
        {isAdmin ? (
          <nav className="ml-2 hidden flex-1 items-center gap-1 md:flex" aria-label="Admin">
            <NavLink to="/admin/reports" className={adminLink}>
              Manage reports
            </NavLink>
            <NavLink to="/admin/claims" className={adminLink}>
              Review claims
            </NavLink>
            <NavLink to="/admin/returns" className={adminLink}>
              Return records
            </NavLink>
          </nav>
        ) : (
          <>
            <SearchBar className="ml-2 hidden max-w-xl flex-1 md:flex" />
            <div className="ml-auto flex items-center gap-2 md:ml-0">
              <FilterControl />
              <Link to="/reports/new" className="btn-primary" aria-label="Create Post">
                <span aria-hidden="true">+</span>
                <span className="hidden sm:inline">Create Post</span>
              </Link>
            </div>
          </>
        )}
        <div className={isAdmin ? 'ml-auto' : ''}>
          <UserMenu />
        </div>
      </div>
      {!isAdmin && (
        <div className="px-4 pb-3 md:hidden">
          <SearchBar />
        </div>
      )}
    </header>
  );
}
