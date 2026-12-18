export function VaultArt() {
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30)
  const spokes = [0, 72, 144, 216, 288]
  return (
    <svg
      className="vault-art"
      viewBox="0 0 120 120"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="vaultArtFront" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3fbf9f" />
          <stop offset="1" stopColor="#1f8f78" />
        </linearGradient>
        <linearGradient id="vaultArtSide" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#146a60" />
          <stop offset="1" stopColor="#0a3e3c" />
        </linearGradient>
        <linearGradient id="vaultArtTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8ff0d6" />
          <stop offset="1" stopColor="#4fcfb0" />
        </linearGradient>
        <linearGradient id="vaultArtDoor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2fae93" />
          <stop offset="1" stopColor="#177f6c" />
        </linearGradient>
        <radialGradient id="vaultArtDial" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#9af3dc" />
          <stop offset="0.55" stopColor="#3cb89c" />
          <stop offset="1" stopColor="#136a5c" />
        </radialGradient>
      </defs>
      <polygon points="64,58 104,40 104,88 64,106" fill="url(#vaultArtSide)" />
      <polygon points="16,38 64,58 64,106 16,86" fill="url(#vaultArtFront)" />
      <polygon points="16,38 64,58 104,40 56,20" fill="url(#vaultArtTop)" />
      <polygon points="22,44.5 58,59.5 58,99.5 22,84.5" fill="#0f6558" opacity="0.7" />
      <polygon points="22,43.5 58,58.5 58,98.5 22,83.5" fill="url(#vaultArtDoor)" stroke="#65e2c4" strokeOpacity="0.55" strokeWidth="0.6" />
      <polygon points="26,48.5 54,60.2 54,94.8 26,83.2" fill="none" stroke="#0c5a4f" strokeWidth="0.8" />
      <polygon points="70,64 98,52 98,82 70,94" fill="none" stroke="#65e2c4" strokeOpacity="0.18" strokeWidth="0.6" />
      <g fill="#0b4a44" stroke="#65e2c4" strokeOpacity="0.6" strokeWidth="0.5">
        <polygon points="14,48 19,50 19,56 14,54" />
        <polygon points="14,70 19,72 19,78 14,76" />
      </g>
      <g transform="translate(40 71.5) skewY(22.6)">
        <circle r="15" fill="#0b4a44" />
        <circle r="14" fill="url(#vaultArtDial)" stroke="#65e2c4" strokeWidth="0.9" />
        <circle r="11.2" fill="none" stroke="#0b4a44" strokeOpacity="0.5" strokeWidth="0.5" />
        <g stroke="#0b4a44" strokeOpacity="0.6" strokeWidth="0.45">
          {ticks.map(a => (
            <line key={a} y1="-13.2" y2={a % 90 === 0 ? '-11' : '-12'} transform={`rotate(${a})`} />
          ))}
        </g>
        <g stroke="#bff8e8" strokeWidth="1.5" strokeLinecap="round">
          {spokes.map(a => (
            <line key={a} y1="-3" y2="-9.5" transform={`rotate(${a - 18})`} />
          ))}
        </g>
        <g fill="#e6fff8" stroke="#0b4a44" strokeWidth="0.4">
          {spokes.map(a => (
            <circle key={a} cy="-10.3" r="1.3" transform={`rotate(${a - 18})`} />
          ))}
        </g>
        <circle r="4.2" fill="url(#vaultArtDial)" stroke="#65e2c4" strokeWidth="0.7" />
        <circle r="1.4" fill="#0b4a44" />
      </g>
      <polygon points="58,59.5 58,99.5 64,102 64,62" fill="#0a3e3c" opacity="0.55" />
      <path d="M16 38 L56 20 L104 40" fill="none" stroke="#65e2c4" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M16 38 L64 58 L104 40 M64 58 V106" fill="none" stroke="#65e2c4" strokeOpacity="0.8" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M16 38 V86 L64 106 L104 88 V40" fill="none" stroke="#65e2c4" strokeOpacity="0.4" strokeWidth="0.7" strokeLinejoin="round" />
      <polygon points="20,88 28,91 28,95 22,93" fill="#0a3e3c" />
      <polygon points="60,104 68,101 68,105 60,108" fill="#0a3e3c" opacity="0.8" />
    </svg>
  )
}
