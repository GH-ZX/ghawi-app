import { arabicDigits } from "@/lib/invite";
import { Heart } from "./couple";

const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ar-SY", { timeZone: "UTC", ...options });
const MONTH = fmt({ month: "long", year: "numeric" });
const WEEKDAY = fmt({ weekday: "long" });

/**
 * A slip of a calendar: the month, then five days in a line — two before,
 * the day itself larger in the middle on a heart, two after — read left
 * to right like the countdown.
 */
export function DayStrip({ startsAt }: { startsAt: string }) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(startsAt);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const days = [-2, -1, 0, 1, 2].map((offset) => new Date(Date.UTC(year, month - 1, day + offset)));

  return (
    <div className="cal" role="img" aria-label={`${WEEKDAY.format(today)} ${arabicDigits(day)} ${MONTH.format(today)}`}>
      <p className="cal__month">{MONTH.format(today)}</p>
      <div className="cal__row" dir="ltr" aria-hidden="true">
        {days.map((date, i) =>
          i === 2 ? (
            <span key={i} className="cal__day cal__day--main">
              <Heart className="cal__heart" />
              <span>{arabicDigits(date.getUTCDate())}</span>
            </span>
          ) : (
            <span key={i} className="cal__day" data-far={i === 0 || i === 4 || undefined}>
              {arabicDigits(date.getUTCDate())}
            </span>
          ),
        )}
      </div>
      <p className="cal__weekday">{WEEKDAY.format(today)}</p>
    </div>
  );
}

const SHORT = fmt({ weekday: "short" });

/** The same day in its whole month, right to left, a week starting on Saturday. */
export function MonthGrid({ startsAt }: { startsAt: string }) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(startsAt);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const blanks = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 1) % 7;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return (
    <div className="cal cal--month" role="img" aria-label={`${WEEKDAY.format(today)} ${arabicDigits(day)} ${MONTH.format(today)}`}>
      <p className="cal__month">{MONTH.format(today)}</p>
      <div className="cal__grid" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          // 2 January 2027 is a Saturday.
          <span key={i} className="cal__name">
            {SHORT.format(new Date(Date.UTC(2027, 0, 2 + i)))}
          </span>
        ))}
        {Array.from({ length }, (_, i) => (
          <span key={i} className={i + 1 === day ? "cal__day--main" : undefined} style={i === 0 && blanks ? { gridColumnStart: blanks + 1 } : undefined}>
            {i + 1 === day ? <Heart className="cal__heart" /> : null}
            <span>{arabicDigits(i + 1)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
