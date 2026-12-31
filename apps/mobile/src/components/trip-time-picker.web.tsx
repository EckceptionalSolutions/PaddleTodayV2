import type { TripTimePickerProps } from './trip-time-picker.types';
import { useAppTheme } from '../theme/theme-provider';

export function TripTimePicker({ label, value, onChange, disabled, dateOnly = false, timeOnly = false }: TripTimePickerProps) {
  const { colors } = useAppTheme();
  return <input type={timeOnly ? 'time' : dateOnly ? 'date' : 'datetime-local'} aria-label={dateOnly || timeOnly ? label : `${label} date and time`} disabled={disabled}
    value={value.replace(' ', 'T')} onChange={event => onChange(event.target.value.replace('T', ' '))}
    style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', minHeight: 48, padding: 10, borderRadius: 10,
      border: `1px solid ${colors.border}`, background: colors.surfaceStrong, color: colors.text, font: 'inherit', fontSize: 16 }} />;
}
