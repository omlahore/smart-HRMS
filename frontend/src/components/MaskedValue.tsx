import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface MaskedValueProps {
  value: string | undefined | null;
  type?: 'aadhaar' | 'bank' | 'pan' | 'default';
  placeholder?: string;
}

export default function MaskedValue({ value, type = 'default', placeholder = 'Not provided' }: MaskedValueProps) {
  const [isVisible, setIsVisible] = useState(false);

  if (!value) {
    return <span className="text-slate-400 italic">{placeholder}</span>;
  }

  const toggleVisibility = () => {
    setIsVisible(!isVisible);
  };

  const getMaskedValue = () => {
    if (isVisible) return value;

    // Remove spaces/hyphens for processing if any
    const cleanValue = value.replace(/[\s-]/g, '');

    if (type === 'aadhaar') {
      // Aadhaar: 12 digits, show last 4
      const last4 = cleanValue.slice(-4);
      return `XXXX-XXXX-${last4}`;
    } else if (type === 'bank') {
      // Bank Account: variable length, show last 4
      const last4 = cleanValue.slice(-4);
      const maskedPart = 'X'.repeat(Math.max(0, cleanValue.length - 4));
      return `${maskedPart}${last4}`;
    } else if (type === 'pan') {
      // PAN: 10 chars, show last 4
      const last4 = cleanValue.slice(-4);
      return `XXXXXX${last4}`;
    } else {
      // Default: show last 4
      const last4 = cleanValue.slice(-4);
      const maskedPart = 'X'.repeat(Math.max(0, cleanValue.length - 4));
      return `${maskedPart}${last4}`;
    }
  };

  return (
    <div className="flex items-center gap-2">
      <span className="font-medium text-slate-900 font-mono">
        {getMaskedValue()}
      </span>
      <button
        type="button"
        onClick={toggleVisibility}
        className="text-slate-400 hover:text-brand-600 transition-colors focus:outline-none"
        title={isVisible ? "Hide" : "Show"}
      >
        {isVisible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}
