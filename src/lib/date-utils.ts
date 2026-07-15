// Formats a Date as YYYY-MM-DD using the browser's LOCAL calendar date.
//
// Using toISOString().slice(0, 10) (UTC) rolls the date forward to "tomorrow"
// late in the evening for users west of UTC, recording activity on the wrong
// day (QA report M8). These helpers always use the local calendar components.
export function localDateString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function localToday(): string {
  return localDateString(new Date());
}
