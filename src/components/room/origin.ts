import { create } from "zustand";
import { useApp } from "../../store/appStore";

/** Where the teacher came to the room page from, for its way back (Done, and the arrow in the top bar). */
interface Origin {
  name: string;
  go: () => void;
}

const SEATS: Origin = { name: "Seats", go: () => useApp.getState().setView("seating") };

/** None when it was opened by its tab on the Class page. */
export const useRoomPageOrigin = create<{ origin: Origin | null }>(() => ({ origin: null }));

/** Open the page where the room is drawn. */
export function openRoomPage(origin: Origin | null = SEATS): void {
  useRoomPageOrigin.setState({ origin });
  useApp.getState().setView("layout");
}
