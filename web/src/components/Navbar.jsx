import { Menu } from 'lucide-react';

/** Top bar for narrow screens only; on wider screens the menu panel is always shown. */
function Navbar({ onMenuToggle }) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface px-4 md:hidden">
      <button
        type="button"
        onClick={onMenuToggle}
        aria-label="เปิดเมนูนำทาง"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-raised"
      >
        <Menu size={19} aria-hidden="true" />
      </button>
      <span className="truncate font-display text-[17px] font-bold">บ้านผักสดฟาร์ม</span>
    </header>
  );
}

export default Navbar;
