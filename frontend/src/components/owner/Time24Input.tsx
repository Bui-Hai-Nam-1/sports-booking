
interface Time24InputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
}

export default function Time24Input({
  value,
  onChange,
  disabled = false,
  required = false,
}: Time24InputProps) {
  function handleChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const digits = event.target.value
      .replace(/\D/g, "")
      .slice(0, 4);

    let formatted = digits;

    if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}:${digits.slice(2)}`;
    }

    onChange(formatted);
  }

  function handleBlur() {
    const digits = value.replace(/\D/g, "");

    if (!digits) return;

    let hour: number;
    let minute: number;

    if (digits.length <= 2) {
      hour = Number(digits);
      minute = 0;
    } else if (digits.length === 3) {
      hour = Number(digits.slice(0, 2));
      minute = Number(digits.slice(2));
    } else {
      hour = Number(digits.slice(0, 2));
      minute = Number(digits.slice(2, 4));
    }

    if (hour > 23 || minute > 59) {
      onChange("");
      return;
    }

    onChange(
      `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    );
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      placeholder="HH:mm"
      value={value}
      onChange={handleChange}
      onBlur={handleBlur}
      disabled={disabled}
      required={required}
      maxLength={5}
      pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
      aria-label="Nhập giờ theo định dạng 24 giờ"
    />
  );
}
