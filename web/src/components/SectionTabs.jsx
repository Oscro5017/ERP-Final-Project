import { Link, Outlet, useLocation } from 'react-router-dom';
import { activeMenuItem } from './sidebarMatch';
import { sectionById } from './sections';

/**
 * Sub-pages of one section, as capsule chips at the top of the page. tabs: [[path, label]].
 * A tab may carry a query (e.g. /plots?status=harvested); the most specific match is the current one.
 */
function SectionTabs({ label, tabs }) {
  const location = useLocation();
  const items = tabs.map(([to, name]) => ({ to, name }));
  const active = activeMenuItem(items, location);
  return (
    <nav aria-label={label} className="flex gap-2 overflow-x-auto pb-1">
      {items.map((item) => {
        const isActive = item === active;
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm transition-colors duration-200 ${
              isActive ? 'bg-primary font-semibold text-on-primary shadow-raised' : 'border border-line bg-surface text-ink hover:bg-track'
            }`}
          >
            {item.name}
          </Link>
        );
      })}
    </nav>
  );
}

/** Route wrapper: the section's capsule tabs above whichever of its pages is open. */
export function SectionLayout({ id }) {
  const section = sectionById(id);
  return (
    <div className="flex flex-col gap-5">
      <SectionTabs label={section.name} tabs={section.tabs} />
      <Outlet />
    </div>
  );
}

export default SectionTabs;
