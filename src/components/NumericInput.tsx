import React, { useEffect, useRef, useState } from 'react';
import { normalizeDecimalInputText, parseAgroDecimal } from '../utils/numberPrecision';

interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: number | '' | null | undefined;
  onChangeNumber?: (value: number) => void;
  onValueChange?: (value: number | '') => void;
  emptyFallback?: number;
  integer?: boolean;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChangeNumber,
  onValueChange,
  emptyFallback = 0,
  integer = false,
  onBlur,
  step: _ignoredStep,
  min,
  max,
  ...rest
}) => {
  const normalizedIncoming: number | '' =
    value === '' || value === null || value === undefined || Number.isNaN(value)
      ? ''
      : value;

  const [text, setText] = useState<string>(
    normalizedIncoming === '' ? '' : String(normalizedIncoming)
  );
  const lastCommittedRef = useRef<number | ''>(normalizedIncoming);
  const isFocusedRef = useRef<boolean>(false);

  useEffect(() => {
    if (normalizedIncoming !== lastCommittedRef.current && !isFocusedRef.current) {
      lastCommittedRef.current = normalizedIncoming;
      setText(normalizedIncoming === '' ? '' : String(normalizedIncoming));
    } else if (normalizedIncoming !== lastCommittedRef.current) {
      // Si el padre cambia el valor programáticamente (p. ej. conversión o reset), sincronizar
      const currentParsed = parseAgroDecimal(text, integer);
      if (currentParsed !== normalizedIncoming) {
        lastCommittedRef.current = normalizedIncoming;
        setText(normalizedIncoming === '' ? '' : String(normalizedIncoming));
      }
    }
  }, [normalizedIncoming, integer]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Permitir dígitos, un signo negativo inicial opcional y coma o punto decimal
    const sanitized = integer
      ? raw.replace(/[^\d-]/g, '')
      : raw.replace(/[^0-9.,-]/g, '');

    setText(sanitized);

    if (sanitized.trim() === '') {
      if (onValueChange) {
        lastCommittedRef.current = '';
        onValueChange('');
      } else if (onChangeNumber) {
        lastCommittedRef.current = emptyFallback;
        onChangeNumber(emptyFallback);
      }
      return;
    }

    const parsed = parseAgroDecimal(sanitized, integer);
    if (parsed !== null) {
      lastCommittedRef.current = parsed;
      if (onValueChange) onValueChange(parsed);
      if (onChangeNumber) onChangeNumber(parsed);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = true;
    if (rest.onFocus) rest.onFocus(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = false;
    const trimmed = normalizeDecimalInputText(text);
    if (!trimmed) {
      setText('');
    } else {
      const parsed = parseAgroDecimal(trimmed, integer);
      if (parsed !== null) {
        let finalVal = parsed;
        const minNum = min !== undefined && min !== '' ? Number(min) : null;
        const maxNum = max !== undefined && max !== '' ? Number(max) : null;
        if (minNum !== null && Number.isFinite(minNum) && finalVal < minNum) {
          finalVal = minNum;
        }
        if (maxNum !== null && Number.isFinite(maxNum) && finalVal > maxNum) {
          finalVal = maxNum;
        }
        if (finalVal !== parsed) {
          lastCommittedRef.current = finalVal;
          if (onValueChange) onValueChange(finalVal);
          if (onChangeNumber) onChangeNumber(finalVal);
        }
        setText(String(finalVal));
      }
    }
    if (onBlur) onBlur(e);
  };

  return (
    <input
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      value={text}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      {...rest}
    />
  );
};
