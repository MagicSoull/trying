type Span = { opens: number; closes: number };
type Schedule = Span & { id: number; days: number[]; active: boolean };
type Shift = Span & { mid: number; day: string; offday: boolean };
const labels = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export function salonHours(masters: Schedule[], shifts: Shift[]) {
  const active = masters.filter((m) => m.active);
  function range(day: number, date?: string) {
    const spans: Span[] = [];
    for (const m of active) {
      const h = date
        ? shifts.find((v) => v.mid === m.id && v.day === date)
        : undefined;
      if (h ? !h.offday : m.days.includes(day)) spans.push(h ?? m);
    }
    return spans.length
      ? clock(Math.min(...spans.map((s) => s.opens))) +
          "–" +
          clock(Math.max(...spans.map((s) => s.closes)))
      : "";
  }
  const week = labels.map((_, i) => range(i + 1));
  const lines: string[] = [];
  for (let i = 0; i < 7; i++) {
    if (!week[i]) continue;
    const first = i;
    while (i < 6 && week[i + 1] === week[i]) i++;
    lines.push(
      labels[first] + (i === first ? "" : "–" + labels[i]) + ", " + week[i],
    );
  }
  if (!lines.length) lines.push("По предварительной записи");
  for (const date of [...new Set(shifts.map((s) => s.day))].sort()) {
    const d = new Date(date + "T00:00:00Z"),
      day = d.getUTCDay() || 7;
    const actual = range(day, date);
    if (actual !== week[day - 1])
      lines.push(
        d.toLocaleDateString("ru", {
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        }) +
          ", " +
          (actual || "выходной"),
      );
  }
  return lines.join("\n");
}
