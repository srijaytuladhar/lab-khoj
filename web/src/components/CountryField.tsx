import { useState } from 'react'
import MultiSelect from './MultiSelect'
import { COUNTRIES } from '../lib/prompts'

export default function CountryField({ selected, onChange }: { selected: string[]; onChange: (countries: string[]) => void }) {
  const [typed, setTyped] = useState('')
  const names: string[] = COUNTRIES.map((c) => c.name)
  // Countries the user typed stay in the list only while selected.
  const options = [...names, ...selected.filter((c) => !names.includes(c))]

  const add = () => {
    const name = typed.trim()
    const country = options.find((c) => c.toLowerCase() === name.toLowerCase()) ?? name
    if (country && !selected.includes(country)) onChange([...selected, country])
    setTyped('')
  }

  return (
    <>
      <MultiSelect label="Countries" options={options.map((c) => ({ value: c, label: c }))} selected={selected} onChange={onChange} />
      <div className="row">
        <input
          aria-label="Other country"
          value={typed}
          placeholder="Add another country, e.g. Malaysia"
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        />
        <button type="button" onClick={add} disabled={!typed.trim()}>Add</button>
      </div>
    </>
  )
}
