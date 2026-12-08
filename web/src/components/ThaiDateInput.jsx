import { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatThaiDateInput, parseThaiDateInput } from '../utils/dateUtils';

function ThaiDateInput({ value, onChange, className = '', label, required = false }) {
  const [draft, setDraft] = useState(formatThaiDateInput(value));
  const datePickerRef = useRef(null);
  const textInputRef = useRef(null);

  useEffect(() => {
    setDraft(formatThaiDateInput(value));
  }, [value]);

  const handleTextChange = (event) => {
    const nextValue = event.target.value;
    setDraft(nextValue);

    if (!nextValue.trim()) {
      event.target.setCustomValidity('');
      onChange('');
      return;
    }

    const parsedDate = parseThaiDateInput(nextValue);
    if (!parsedDate) {
      event.target.setCustomValidity('กรุณากรอกวันที่เป็น วัน/เดือน/ปี พ.ศ. เช่น 01/11/2569');
      return;
    }

    event.target.setCustomValidity('');
    onChange(parsedDate);
  };

  const handleDatePickerChange = (event) => {
    const nextValue = event.target.value;
    setDraft(formatThaiDateInput(nextValue));
    textInputRef.current?.setCustomValidity('');
    onChange(nextValue);
  };

  const openDatePicker = () => {
    const picker = datePickerRef.current;
    if (picker?.showPicker) picker.showPicker();
    else picker?.click();
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      <input
        ref={textInputRef}
        type="text"
        value={draft}
        onChange={handleTextChange}
        required={required}
        inputMode="numeric"
        placeholder="วว/ดด/ปปปป"
        aria-label={label}
        className="min-h-12 w-full rounded-input border border-line bg-surface px-4 pr-12 font-normal text-ink shadow-sunken outline-none focus:border-accent"
      />
      <button
        type="button"
        onClick={openDatePicker}
        aria-label={label ? `เลือก${label}` : 'เลือกวันที่'}
        className="absolute right-0.5 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-track hover:text-ink"
      >
        <CalendarDays size={18} aria-hidden="true" />
      </button>
      <input
        ref={datePickerRef}
        type="date"
        value={value}
        onChange={handleDatePickerChange}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute h-0 w-0 opacity-0"
      />
    </div>
  );
}

export default ThaiDateInput;
