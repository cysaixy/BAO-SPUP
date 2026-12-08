/**
 * White pill that slides behind the chosen option of a segmented control.
 * The control is a `relative grid` of equal columns with p-1 and gap-1; each option is `relative` so it sits above the pill.
 */
export default function SegmentThumb({ index, count }) {
  if (index < 0) return null;
  return (
    <span aria-hidden
      className="pointer-events-none absolute inset-y-1 left-1 rounded-[9px] bg-white shadow-card transition-transform duration-300 ease-glide motion-reduce:transition-none"
      style={{ width: `calc((100% - 0.5rem - ${count - 1} * 0.25rem) / ${count})`, transform: `translateX(calc(${index} * (100% + 0.25rem)))` }} />
  );
}
