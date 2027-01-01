import { PIN_HINT, hashPin, isValidPin, pinMatches } from "../../lib/pin";
import { useApp, useAppPick } from "../../store/appStore";
import { PageRow, Row } from "./Row";

/** The PIN for shuffling the seats again. Changing or removing it asks for the one there is, so that a student at the board can't. */
export function PinRow() {
  const { userPrefs, setUserPrefs, promptDialog, showToast } = useAppPick("userPrefs", "setUserPrefs", "promptDialog", "showToast");
  const hasPin = userPrefs.reseatPinHash !== "";

  const confirmCurrent = async (): Promise<boolean> => {
    const pin = await promptDialog({ title: "Enter your current PIN", confirmLabel: "Continue", secret: true });
    if (pin === null) return false;
    const isRight = await pinMatches(pin, userPrefs.reseatPinHash);
    if (!isRight) showToast("Incorrect PIN — nothing changed");
    return isRight;
  };

  const save = async (reseatPinHash: string, said: string) => {
    await setUserPrefs({ ...useApp.getState().userPrefs, reseatPinHash });
    showToast(said);
  };

  const setPin = async () => {
    if (hasPin && !(await confirmCurrent())) return;
    const pin = await promptDialog({ title: hasPin ? "New reseat PIN" : "Set a reseat PIN", body: PIN_HINT, confirmLabel: "Next", secret: true });
    if (pin === null) return;
    if (!isValidPin(pin)) {
      showToast(`A PIN must be ${PIN_HINT}`);
      return;
    }
    const again = await promptDialog({ title: "Type the PIN again", confirmLabel: "Save PIN", secret: true });
    if (again === null) return;
    if (again === pin) await save(await hashPin(pin), "Reseat PIN saved");
    else showToast("The PINs didn't match — nothing changed");
  };

  const removePin = async () => {
    if (await confirmCurrent()) await save("", "Reseat PIN removed — the next unlock will ask you to set one");
  };

  return (
    <Row id="pin" line={hasPin ? "Set. It's needed to shuffle the seats again in a lesson." : undefined}>
      {(nameId) => (
        <>
          <button aria-describedby={nameId} onClick={() => void setPin()}>
            {hasPin ? "Change" : "Set PIN"}
          </button>
          {hasPin && (
            <button aria-describedby={nameId} onClick={() => void removePin()}>
              Remove
            </button>
          )}
        </>
      )}
    </Row>
  );
}

export function BehavioursRow() {
  const { behaviourCodes } = useAppPick("behaviourCodes");
  const positive = behaviourCodes.filter((c) => c.kind === "positive").length;
  return <PageRow id="behaviours" line={`${positive} positive, ${behaviourCodes.length - positive} negative. The same for all your classes.`} />;
}
