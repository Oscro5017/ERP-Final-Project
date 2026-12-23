import markLight from '../assets/brand/cropcycle-mark.svg';
import markDark from '../assets/brand/cropcycle-mark-dark.svg';

/**
 * The CropCycle logo: eight season arcs around a flower. The light-theme file has the deeper
 * colours; the dark-theme file is softer so it does not glare. Theme CSS shows one of the two.
 */
function BrandMark({ className = 'h-10 w-10' }) {
  return (
    <span className={`relative inline-block shrink-0 ${className}`} aria-hidden="true">
      <img src={markLight} alt="" className="brand-mark-light absolute inset-0 h-full w-full" draggable="false" />
      <img src={markDark} alt="" className="brand-mark-dark absolute inset-0 h-full w-full" draggable="false" />
    </span>
  );
}

export default BrandMark;
