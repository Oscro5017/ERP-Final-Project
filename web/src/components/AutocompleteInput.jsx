import { useEffect, useId, useState } from 'react';
import { api } from '../lib/api';
import { inputClass } from './ui';

function AutocompleteInput({
  value,
  onChange,
  suggestionsUrl = '/input-catalog/suggestions',
  placeholder = '',
  onSuggestionSelect,
  label,
  className = '',
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestionsMasked, setSuggestionsMasked] = useState(false);
  const uniqueId = useId();
  const datalistId = `datalist-${uniqueId}`;

  useEffect(() => {
    const query = (value || '').trim();
    if (!query) {
      setSuggestions([]);
      setSuggestionsMasked(false);
      return undefined;
    }

    const timer = setTimeout(async () => {
      try {
        setIsLoading(true);
        const data = await api(`${suggestionsUrl}?q=${encodeURIComponent(query)}&limit=10`);
        setSuggestions(Array.isArray(data) ? data : data?.items || []);
        setSuggestionsMasked(Boolean(data?.is_masked));
      } catch (_error) {
        setSuggestions([]);
        setSuggestionsMasked(false);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [value, suggestionsUrl]);

  return (
    <div className="w-full">
      {label && <label className="mb-1.5 block text-[13px] font-medium text-muted">{label}</label>}
      <input
        type="text"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          if (onSuggestionSelect) {
            const selected = suggestions.find((item) => item.item_name === event.target.value);
            if (selected) {
              onSuggestionSelect(selected);
            }
          }
        }}
        onBlur={(event) => {
          const selected = suggestions.find((item) => item.item_name === event.target.value);
          if (selected && onSuggestionSelect) {
            onSuggestionSelect(selected);
          }
        }}
        list={datalistId}
        placeholder={placeholder}
        className={`${inputClass} w-full ${className}`}
      />
      <datalist id={datalistId}>
        {suggestions.map((suggestion) => (
          <option key={suggestion.id} value={suggestion.item_name} />
        ))}
      </datalist>
      {isLoading && <div className="mt-1 text-xs font-normal text-muted">กำลังค้นหา…</div>}
      {suggestionsMasked && <div className="mt-1 text-xs font-normal text-muted">คำแนะนำถูกปิดไว้</div>}
    </div>
  );
}

export default AutocompleteInput;
