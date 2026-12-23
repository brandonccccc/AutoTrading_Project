const pad = (n) => String(n).padStart(2, '0');

export function localDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function monthGrid(year, month) {
  const lead = new Date(year, month - 1, 1).getDay();
  const days = new Date(year, month, 0).getDate();
  const length = Math.ceil((lead + days) / 7) * 7;
  return Array.from({ length }, (_, i) => {
    const date = new Date(year, month - 1, 1 - lead + i);
    return { date: localDate(date), day: date.getDate(), inMonth: date.getMonth() === month - 1 };
  });
}

export function addMonth({ year, month }, delta) {
  const date = new Date(year, month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}
