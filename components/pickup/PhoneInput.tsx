'use client'

/**
 * Phone field with a fixed "+216" prefix: the seller types the 8 digits, spaces and a
 * pasted "+216 …" are handled. `value` is the bare digits (what the backend stores).
 * Styled by the `ap-*` classes of become-a-vendor/_components/apply.css.
 */

import { groupPhone, phoneDigits } from '@/lib/sellerApplication/normalize'

interface Props {
  id: string
  value: string
  onChange: (digits: string) => void
  onBlur?: () => void
  invalid?: boolean
  describedBy?: string
  placeholder?: string
  autoComplete?: string
  disabled?: boolean
}

export default function PhoneInput({ id, value, onChange, onBlur, invalid, describedBy, placeholder, autoComplete = 'tel-national', disabled }: Props) {
  return (
    <div className={`ap-phone${invalid ? ' is-invalid' : ''}`} dir="ltr">
      <span className="ap-phone__prefix" aria-hidden="true">+216</span>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete={autoComplete}
        className="ap-phone__input"
        placeholder={placeholder}
        value={groupPhone(phoneDigits(value))}
        onChange={e => onChange(phoneDigits(e.target.value))}
        onBlur={onBlur}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
      />
    </div>
  )
}
