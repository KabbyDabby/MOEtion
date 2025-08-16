import React, { useEffect, useState } from "react";

export default function Num({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  const [text, setText] = useState<string>(String(value));
  useEffect(() => {
    setText(String(value));
  }, [value]);

  function commit() {
    const v = parseFloat(text);
    if (!Number.isNaN(v)) onChange(v);
    else setText(String(value));
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") commit();
    if (e.key === "Escape") setText(String(value));
  }

  return (
    <label className="num">
      <span style={{ color: "#94a3b8" }}>{label}</span>
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        inputMode="decimal"
        placeholder=""
      />
    </label>
  );
}
