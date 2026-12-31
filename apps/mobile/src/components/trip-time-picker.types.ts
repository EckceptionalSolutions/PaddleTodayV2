export interface TripTimePickerProps {
  label: string;
  dateOnly?: boolean;
  timeOnly?: boolean;
  compact?: boolean;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}
