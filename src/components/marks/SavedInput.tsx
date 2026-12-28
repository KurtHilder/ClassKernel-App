import { type ComponentPropsWithoutRef, useLayoutEffect, useRef, useState } from "react";

/**
 * A box that saves as you type (onChange) or when you leave it (onLeave). It
 * shows what is saved, so a mark or a weight that comes in from another
 * computer shows at once. Only while you type in it does it show what you type
 * ("8," on the way to "8,5"), until you leave it.
 */
export default function SavedInput({
  saved,
  selectAll = false,
  inputRef,
  onChange,
  onLeave,
  ...input
}: Omit<ComponentPropsWithoutRef<"input">, "value" | "defaultValue" | "onFocus" | "onBlur"> & {
  /** What is saved, as the box shows it. */
  saved: string;
  /** Select the text when the box gets the focus, so that typing replaces it. */
  selectAll?: boolean;
  inputRef?: (el: HTMLInputElement | null) => void;
  /** The box is left after something was typed in it. */
  onLeave?: (typed: string) => void;
}) {
  const box = useRef<HTMLInputElement | null>(null);
  const [typed, setTyped] = useState<string | null>(null);

  // Changed elsewhere while it has the focus: selected again, or typing would add to the new text.
  useLayoutEffect(() => {
    if (selectAll && typed === null && document.activeElement === box.current) box.current?.select();
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <input
      {...input}
      ref={(el) => {
        box.current = el;
        inputRef?.(el);
      }}
      value={typed ?? saved}
      onFocus={(e) => {
        if (selectAll) e.currentTarget.select();
      }}
      onChange={(e) => {
        onChange?.(e);
        setTyped(e.target.value); // as onChange left it: the grid corrects a mark above the question's
      }}
      onBlur={() => {
        if (typed !== null) onLeave?.(typed);
        setTyped(null);
      }}
    />
  );
}
