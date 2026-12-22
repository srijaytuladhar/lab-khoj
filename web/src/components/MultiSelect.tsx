type Option = { value: string; label: string }

export default function MultiSelect({ label, options, selected, onChange }: { label: string; options: Option[]; selected: string[]; onChange: (values: string[]) => void }) {
  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="field-label">{label} ({selected.length} selected)</span>
      <div className="choices">
        {options.map((o) => (
          <button key={o.value} type="button" className="choice" aria-pressed={selected.includes(o.value)} onClick={() => toggle(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
