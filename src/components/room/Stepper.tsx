import Icon from "../Icon";

/** A number to turn up or down, with buttons big enough for a finger. */
export default function Stepper({
  label,
  value,
  less,
  more,
  onLess,
  onMore,
}: {
  label: string;
  /** What it is now, as it should be read. */
  value?: string | number;
  /** What each button does, for its tooltip and a screen reader: "Fewer rows". */
  less: string;
  more: string;
  /** Null while it can't go any lower, or higher. */
  onLess: (() => void) | null;
  onMore: (() => void) | null;
}) {
  return (
    <div className="room-stepper">
      <span>{label}</span>
      <span className="room-stepper-box" role="group" aria-label={label}>
        <button type="button" onClick={() => onLess?.()} aria-disabled={!onLess} aria-label={less} title={less}>
          <Icon name="remove" size={20} />
        </button>
        {value !== undefined && <output>{value}</output>}
        <button type="button" onClick={() => onMore?.()} aria-disabled={!onMore} aria-label={more} title={more}>
          <Icon name="add" size={20} />
        </button>
      </span>
    </div>
  );
}
