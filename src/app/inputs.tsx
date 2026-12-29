"use client";
import { useState, useRef, useEffect, type InputHTMLAttributes } from "react";
import { normalizePhone, formatPhone } from "../phone";
type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "type" | "value"
>;
export function PhoneInput({ defaultValue = "", ...props }: Props) {
  const [value, set] = useState(String(defaultValue ?? ""));
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.setCustomValidity(
      value && !normalizePhone(value)
        ? "Введите московский городской номер или мобильный номер РФ"
        : "",
    );
  }, [value]);
  return (
    <input
      {...props}
      ref={ref}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={value}
      placeholder={props.placeholder || "+7 (495) 123-45-67"}
      onChange={(e) => {
        const v = e.currentTarget.value;
        if (/^[+0-9 ()-]*$/.test(v) && v.replace(/\D/g, "").length <= 11)
          set(v);
      }}
      onBlur={() => {
        if (normalizePhone(value)) set(formatPhone(value));
      }}
    />
  );
}
export function IntegerInput({
  defaultValue = "",
  min = 0,
  max,
  step = 1,
  ...props
}: Props) {
  const [value, set] = useState(String(defaultValue ?? ""));
  return (
    <input
      {...props}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={step}
      value={value}
      onKeyDown={(e) => {
        if (["e", "E", "+", "-", "."].includes(e.key)) e.preventDefault();
      }}
      onChange={(e) => {
        if (/^\d*$/.test(e.currentTarget.value)) set(e.currentTarget.value);
      }}
    />
  );
}
export function DigitsInput({ defaultValue = "", ...props }: Props) {
  const [value, set] = useState(String(defaultValue ?? ""));
  return (
    <input
      {...props}
      inputMode="numeric"
      pattern="[0-9]{1,20}"
      maxLength={20}
      value={value}
      onChange={(e) => {
        if (/^\d{0,20}$/.test(e.currentTarget.value))
          set(e.currentTarget.value);
      }}
    />
  );
}
