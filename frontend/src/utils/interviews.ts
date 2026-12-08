export function interviewLabel(s: string) {
  return (
    (
      {
        PROPOSED: "À confirmer",
        CONFIRMED: "Confirmé",
        RESCHEDULE_REQUESTED: "Nouveau créneau demandé",
        CANCELLED: "Annulé",
      } as Record<string, string>
    )[s] ?? s
  );
}
export function downloadInterview(
  i: { id: number; startsAt: string },
  title: string,
) {
  const date = new Date(i.startsAt);
  const format = (d: Date) =>
    d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const safe = title.replace(/[\r\n]/g, " ").replace(/[,;]/g, " ");
  const text = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SmartRecruit AI//FR",
    "BEGIN:VEVENT",
    "UID:" + i.id + "@smartrecruit",
    "DTSTAMP:" + format(new Date()),
    "DTSTART:" + format(date),
    "DTEND:" + format(new Date(date.getTime() + 3600000)),
    "SUMMARY:" + safe,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const a = document.createElement("a");
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
  a.href = url;
  a.download = "entretien-" + i.id + ".ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
