import { NavLink } from 'react-router-dom';

/** Sub-pages of one section, as capsule chips. tabs: [[path, label]] */
function SectionTabs({ label, tabs }) {
  return (
    <nav aria-label={label} className="flex gap-2 overflow-x-auto pb-1">
      {tabs.map(([to, name]) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => `inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm transition-colors duration-200 ${
            isActive ? 'bg-primary font-semibold text-on-primary shadow-raised' : 'border border-line bg-surface text-ink hover:bg-track'
          }`}
        >
          {name}
        </NavLink>
      ))}
    </nav>
  );
}

export default SectionTabs;
