/**
 * Toggle Switch
 *
 * Shared on/off switch. Extracted from the hand-rolled `role="switch"`
 * button in AppearanceSection's High Contrast Mode row.
 */

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

/** The switch's look alone, for a row that is itself the control. */
export function SwitchTrack({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
        checked ? 'bg-scripture-accent' : 'bg-scripture-border'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-scripture-onAccent shadow ring-0 transition duration-200 ease-in-out ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </span>
  );
}

export function ToggleSwitch({ checked, onChange, label, disabled = false }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className="relative inline-flex flex-shrink-0 cursor-pointer rounded-full focus:outline-none focus:ring-2 focus:ring-scripture-accent focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      role="switch"
      aria-checked={checked}
      aria-label={label}
    >
      <SwitchTrack checked={checked} />
    </button>
  );
}
