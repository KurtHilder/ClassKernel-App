import { useEffect } from "react";
import { useApp, useAppPick } from "../../store/appStore";
import Icon from "../Icon";
import SavedInput from "../marks/SavedInput";
import { CATALOGUE, Options, Setting, SettingId, ValueOf } from "./catalogue";
import SettingRow, { RowLook } from "./SettingRow";
import { openPage, useSettingsPage } from "./state";

// The rows of Settings. Their words come from the catalogue, by the setting's
// id; a line that changes with what is set is given by the row itself.

type Look = { id: SettingId } & Partial<Omit<RowLook, "id" | "name" | "isLit" | "children">>;

/** What a row has to press or to type in. */
export const CONTROL = ".set-control :is(button, input, select):enabled";

/** A setting in its row. When it's gone to, from its own page or from elsewhere, it's in view and its control has the focus. */
export function Row({ id, line, more, children, ...look }: Look & Pick<RowLook, "children">) {
  const s: Setting = CATALOGUE[id];
  const at = useSettingsPage((p) => (p.at?.id === id ? p.at : null));
  const rowId = `set-${id}`;
  useEffect(() => {
    if (!at) return;
    const row = document.getElementById(rowId);
    row?.scrollIntoView({ block: "nearest" });
    row?.querySelector<HTMLElement>(CONTROL)?.focus({ preventScroll: true });
  }, [at, rowId]);
  return (
    <SettingRow id={rowId} name={s.name} line={line ?? s.line} more={more ?? s.more} isLit={at?.isLit} {...look}>
      {children}
    </SettingRow>
  );
}

/** One out of a list. What's set is always in the list, also when it was set elsewhere to something that isn't offered here. */
export function ChoiceRow<Id extends SettingId>({
  id,
  value,
  options = (CATALOGUE[id] as Setting).options as Options<ValueOf<Id>>,
  onChange,
  ...look
}: Look & { id: Id; value: ValueOf<Id>; options?: Options<ValueOf<Id>>; onChange: (value: ValueOf<Id>) => void }) {
  const { other = String } = CATALOGUE[id] as Setting;
  const all = options.some(([v]) => v === value) ? options : [...options, [value, other(value)] as const];
  return (
    <Row id={id} isTall {...look}>
      {(nameId) => (
        <select
          aria-labelledby={nameId}
          disabled={look.isOff}
          value={String(value)}
          onChange={(e) => onChange(all.find(([v]) => String(v) === e.target.value)![0])}
        >
          {all.map(([v, label]) => (
            <option key={String(v)} value={String(v)}>
              {label}
            </option>
          ))}
        </select>
      )}
    </Row>
  );
}

export function SwitchRow({ id, isOn, onChange, ...look }: Look & { isOn: boolean; onChange: (on: boolean) => void }) {
  return (
    <Row id={id} {...look}>
      {(nameId) => (
        <input type="checkbox" className="switch" aria-labelledby={nameId} disabled={look.isOff} checked={isOn} onChange={(e) => onChange(e.target.checked)} />
      )}
    </Row>
  );
}

/** A button that opens the page this setting has of its own. */
export function PageRow({ id, does = "Edit", ...look }: Look & { does?: string }) {
  return (
    <Row id={id} {...look}>
      {(nameId) => (
        <button aria-describedby={nameId} onClick={() => openPage(id)}>
          {does} <Icon name="chevron_right" size={18} />
        </button>
      )}
    </Row>
  );
}

/** One of the teacher's preferences, where that's all there is to it: a drop-down, a box for a name, or a switch. */
export function PrefRow({ id }: { id: SettingId }) {
  const { pref, options, hint, isHidden }: Setting = CATALOGUE[id];
  const { userPrefs, setUserPrefs, showToast } = useAppPick("userPrefs", "setUserPrefs", "showToast");
  const value = userPrefs[pref!];
  const save = (next: unknown) => void setUserPrefs({ ...useApp.getState().userPrefs, [pref!]: next });

  if (options) return <ChoiceRow id={id} value={value as ValueOf<SettingId>} onChange={save} />;
  if (hint !== undefined)
    return (
      <Row id={id} isTall>
        {(nameId) => (
          <SavedInput
            aria-labelledby={nameId}
            saved={String(value)}
            placeholder={hint}
            onLeave={(text) => {
              if (text.trim() === value) return;
              save(text.trim());
              showToast("Saved");
            }}
          />
        )}
      </Row>
    );
  const isOff = isHidden && !userPrefs.privacyMode;
  return <SwitchRow id={id} isOn={isOff || value === true} isOff={isOff} line={isOff ? "Always shown while privacy mode is off." : undefined} onChange={save} />;
}
