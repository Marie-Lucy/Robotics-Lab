/** The chip-with-pins mark as a plain SVG with a fixed size (used by the generated site icons). */
export function LogoMark({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size}>
      {[9, 14, 19, 24].map((p) => (
        <g key={p} stroke="#C47A45" strokeWidth="1.8" strokeLinecap="round">
          <line x1={p - 0.5} y1="2.5" x2={p - 0.5} y2="6" />
          <line x1={p - 0.5} y1="26" x2={p - 0.5} y2="29.5" />
          <line x1="2.5" y1={p - 0.5} x2="6" y2={p - 0.5} />
          <line x1="26" y1={p - 0.5} x2="29.5" y2={p - 0.5} />
        </g>
      ))}
      <rect x="6" y="6" width="20" height="20" rx="4" fill="#0A1D37" />
      <circle cx="11" cy="11" r="1.6" fill="#F3E3D6" />
      <path d="M12 21h4l3-4h2" stroke="#C47A45" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
