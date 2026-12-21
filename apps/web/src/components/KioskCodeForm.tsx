'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function KioskCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (clean.length >= 4) router.push(`/k/${clean}`);
      }}
    >
      <input
        className="input h-12 flex-1 font-mono text-lg uppercase tracking-[0.2em] placeholder:tracking-normal placeholder:font-sans placeholder:normal-case"
        placeholder="Kiosk code"
        aria-label="Kiosk code"
        value={code}
        maxLength={12}
        autoCapitalize="characters"
        autoComplete="off"
        onChange={(e) => setCode(e.target.value)}
      />
      <button className="btn-accent h-12 px-6" disabled={clean.length < 4}>
        Start printing
      </button>
    </form>
  );
}
