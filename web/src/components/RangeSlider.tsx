interface Props {
  label: string
  max: number
  value: [number, number]
  onChange: (value: [number, number]) => void
}

/** A bar with a minimum and a maximum handle, from 0 to `max` or more. */
export default function RangeSlider({ label, max, value: [low, high], onChange }: Props) {
  const percent = (n: number) => `${(n / max) * 100}%`
  return (
    <div>
      <div className="range">
        <div className="range-track" />
        <div className="range-fill" style={{ left: percent(low), right: percent(max - high) }} />
        <input
          type="range"
          aria-label={`${label}, minimum`}
          min={0}
          max={max}
          value={low}
          // When both handles sit at the far end, only the minimum one can still move.
          style={{ zIndex: low > max / 2 ? 1 : undefined }}
          onChange={(e) => onChange([Math.min(Number(e.target.value), high), high])}
        />
        <input
          type="range"
          aria-label={`${label}, maximum`}
          min={0}
          max={max}
          value={high}
          onChange={(e) => onChange([low, Math.max(Number(e.target.value), low)])}
        />
      </div>
      <div className="range-scale" aria-hidden="true">
        <span>0</span>
        <span>{max}+</span>
      </div>
    </div>
  )
}
