/** Bandiere semplificate, colori reali, rapporto 3:2. Il nome del paese sta accanto. */
export function Flag({ code, className }: { code: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 60 40"
      className={"shrink-0 overflow-hidden rounded-[3px] ring-1 ring-black/40 " + (className ?? "h-4 w-6")}
      aria-hidden="true"
    >
      <FlagBody code={code.toUpperCase()} />
    </svg>
  );
}

function FlagBody({ code }: { code: string }) {
  switch (code) {
    case "AD":
      return (
        <>
          <rect width="20" height="40" fill="#0018A8" />
          <rect x="20" width="20" height="40" fill="#FEDF00" />
          <rect x="40" width="20" height="40" fill="#C8102E" />
          <rect x="26" y="12" width="8" height="14" fill="#B8860B" />
        </>
      );
    case "AT":
      return (
        <>
          <rect width="60" height="40" fill="#ED2939" />
          <rect y="13.3" width="60" height="13.4" fill="#fff" />
        </>
      );
    case "BE":
      return (
        <>
          <rect width="20" height="40" fill="#000" />
          <rect x="20" width="20" height="40" fill="#FDDA24" />
          <rect x="40" width="20" height="40" fill="#EF3340" />
        </>
      );
    case "BG":
      return (
        <>
          <rect width="60" height="13.4" fill="#fff" />
          <rect y="13.3" width="60" height="13.4" fill="#00966E" />
          <rect y="26.6" width="60" height="13.4" fill="#D62612" />
        </>
      );
    case "CY":
      return (
        <>
          <rect width="60" height="40" fill="#fff" />
          <path d="M10 22c4-6 8-8 12-6 2 1 4 0 7-2 2 4 1 8-2 10-4 2-8 1-12 0-3-1-5 0-5-2z" fill="#D4762C" />
          <path d="M18 28c6 2 14 2 22-1" fill="none" stroke="#2E7D32" strokeWidth="1.4" />
          <path d="M22 31c6 2 12 1 18-2" fill="none" stroke="#2E7D32" strokeWidth="1.2" />
        </>
      );
    case "DE":
      return (
        <>
          <rect width="60" height="13.4" fill="#000" />
          <rect y="13.3" width="60" height="13.4" fill="#DD0000" />
          <rect y="26.6" width="60" height="13.4" fill="#FFCE00" />
        </>
      );
    case "EE":
      return (
        <>
          <rect width="60" height="13.4" fill="#0072CE" />
          <rect y="13.3" width="60" height="13.4" fill="#000" />
          <rect y="26.6" width="60" height="13.4" fill="#fff" />
        </>
      );
    case "ES":
      return (
        <>
          <rect width="60" height="40" fill="#AA151B" />
          <rect y="10" width="60" height="20" fill="#F1BF00" />
        </>
      );
    case "FI":
      return (
        <>
          <rect width="60" height="40" fill="#fff" />
          <rect x="16" width="10" height="40" fill="#003580" />
          <rect y="15" width="60" height="10" fill="#003580" />
        </>
      );
    case "FR":
      return (
        <>
          <rect width="20" height="40" fill="#0055A4" />
          <rect x="20" width="20" height="40" fill="#fff" />
          <rect x="40" width="20" height="40" fill="#EF4135" />
        </>
      );
    case "GR":
      return <Greece />;
    case "HR":
      return (
        <>
          <rect width="60" height="13.4" fill="#FF0000" />
          <rect y="13.3" width="60" height="13.4" fill="#fff" />
          <rect y="26.6" width="60" height="13.4" fill="#171796" />
          <Checker x={26} y={12} />
        </>
      );
    case "IE":
      return (
        <>
          <rect width="20" height="40" fill="#169B62" />
          <rect x="20" width="20" height="40" fill="#fff" />
          <rect x="40" width="20" height="40" fill="#FF883E" />
        </>
      );
    case "IT":
      return (
        <>
          <rect width="20" height="40" fill="#009246" />
          <rect x="20" width="20" height="40" fill="#fff" />
          <rect x="40" width="20" height="40" fill="#CE2B37" />
        </>
      );
    case "LT":
      return (
        <>
          <rect width="60" height="13.4" fill="#FDB913" />
          <rect y="13.3" width="60" height="13.4" fill="#006A44" />
          <rect y="26.6" width="60" height="13.4" fill="#C1272D" />
        </>
      );
    case "LU":
      return (
        <>
          <rect width="60" height="13.4" fill="#EA141D" />
          <rect y="13.3" width="60" height="13.4" fill="#fff" />
          <rect y="26.6" width="60" height="13.4" fill="#00A1DE" />
        </>
      );
    case "LV":
      return (
        <>
          <rect width="60" height="40" fill="#9E3039" />
          <rect y="16" width="60" height="8" fill="#fff" />
        </>
      );
    case "MC":
      return (
        <>
          <rect width="60" height="20" fill="#CE1126" />
          <rect y="20" width="60" height="20" fill="#fff" />
        </>
      );
    case "MT":
      return (
        <>
          <rect width="30" height="40" fill="#fff" />
          <rect x="30" width="30" height="40" fill="#CF142B" />
          <rect x="3" y="3" width="7" height="7" fill="#C8102E" />
          <rect x="5.2" y="3" width="2.6" height="7" fill="#fff" />
          <rect x="3" y="5.2" width="7" height="2.6" fill="#fff" />
        </>
      );
    case "NL":
      return (
        <>
          <rect width="60" height="13.4" fill="#AE1C28" />
          <rect y="13.3" width="60" height="13.4" fill="#fff" />
          <rect y="26.6" width="60" height="13.4" fill="#21468B" />
        </>
      );
    case "PT":
      return (
        <>
          <rect width="24" height="40" fill="#006600" />
          <rect x="24" width="36" height="40" fill="#FF0000" />
          <circle cx="24" cy="20" r="7" fill="#FFD200" />
          <circle cx="24" cy="20" r="4" fill="#fff" />
          <circle cx="24" cy="20" r="2" fill="#FF0000" />
        </>
      );
    case "SI":
      return (
        <>
          <rect width="60" height="13.4" fill="#fff" />
          <rect y="13.3" width="60" height="13.4" fill="#003DA5" />
          <rect y="26.6" width="60" height="13.4" fill="#ED1C24" />
          <path d="M8 16l6 8 6-8v12H8z" fill="#fff" />
          <path d="M10 18l4 5 4-5v8h-8z" fill="#003DA5" />
        </>
      );
    case "SK":
      return (
        <>
          <rect width="60" height="13.4" fill="#fff" />
          <rect y="13.3" width="60" height="13.4" fill="#0B4EA2" />
          <rect y="26.6" width="60" height="13.4" fill="#EE1C25" />
          <path d="M8 6h12v22l-6 4-6-4z" fill="#fff" stroke="#EE1C25" strokeWidth="1" />
          <path d="M14 10v12" stroke="#0B4EA2" strokeWidth="1.4" />
          <path d="M11 14h6" stroke="#0B4EA2" strokeWidth="1.4" />
        </>
      );
    case "SM":
      return (
        <>
          <rect width="60" height="20" fill="#fff" />
          <rect y="20" width="60" height="20" fill="#5EB6E4" />
        </>
      );
    case "EU":
      return (
        <>
          <rect width="60" height="40" fill="#003399" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
            return <circle key={i} cx={30 + Math.cos(a) * 10} cy={20 + Math.sin(a) * 7} r="1.15" fill="#FC0" />;
          })}
        </>
      );
    case "VA":
      return (
        <>
          <rect width="30" height="40" fill="#FFE000" />
          <rect x="30" width="30" height="40" fill="#fff" />
          <path d="M34 12c2 4 2 8 0 12" fill="none" stroke="#C7A008" strokeWidth="1.6" />
          <path d="M40 12c-2 4-2 8 0 12" fill="none" stroke="#C7A008" strokeWidth="1.6" />
          <circle cx="37" cy="18" r="1.3" fill="#C7A008" />
        </>
      );
    default:
      return <rect width="60" height="40" fill="#3a332b" />;
  }
}

function Greece() {
  const h = 40 / 9;
  return (
    <>
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} y={i * h} width="60" height={h + 0.2} fill={i % 2 ? "#fff" : "#0D5EAF"} />
      ))}
      <rect width="22" height={h * 5} fill="#0D5EAF" />
      <rect x="9" y="1.2" width="4" height={h * 5 - 2.4} fill="#fff" />
      <rect x="1.5" y={h * 2.5 - 2} width="19" height="4" fill="#fff" />
    </>
  );
}

function Checker({ x, y }: { x: number; y: number }) {
  const cells = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      cells.push(
        <rect key={`${r}-${c}`} x={x + c * 2} y={y + r * 2} width="2" height="2" fill={(r + c) % 2 ? "#fff" : "#FF0000"} />,
      );
    }
  }
  return <g>{cells}</g>;
}
