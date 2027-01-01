import { useEffect, useState } from "react";
import { dateTimeInZone } from "../lib/time";

/** Today's date and the time (HH:MM) by the teacher's own clock. Renders again only as the minute changes. */
export function useSchoolClock(): { today: string; time: string } {
  const [now, setNow] = useState(() => dateTimeInZone(new Date()));
  useEffect(() => {
    const look = () => setNow(dateTimeInZone(new Date()));
    look();
    const timer = setInterval(look, 1000);
    return () => clearInterval(timer);
  }, []);
  return { today: now.slice(0, 10), time: now.slice(11) };
}
