const PALETTE = [
  "#3155E7",
  "#18BDB8",
  "#7C3AED",
  "#D88B23",
  "#16A673",
  "#DB2777",
];

export default function Avatar({
  name,
  size = 38,
}: {
  name: string;
  size?: number;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
  const color =
    PALETTE[
      [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % PALETTE.length
    ];
  return (
    <span
      className="sr-avatar"
      style={{
        width: size,
        height: size,
        background: color,
        fontSize: size * 0.38,
      }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
