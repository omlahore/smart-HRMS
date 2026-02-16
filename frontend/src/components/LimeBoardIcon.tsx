import React from 'react';

interface LimeBoardIconProps {
  className?: string;
}

export default function LimeBoardIcon({ className }: LimeBoardIconProps) {
  return (
    <img
      src="/lime-board.png"
      alt="Lime Board"
      className={className}
      style={{ width: '1.25rem', height: '1.25rem' }}
    />
  );
}

