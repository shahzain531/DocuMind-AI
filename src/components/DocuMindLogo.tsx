interface DocuMindLogoProps {
  size?: "sm" | "md";
}

export function DocuMindLogo({ size = "md" }: DocuMindLogoProps) {
  const iconBox = size === "sm" ? "w-7 h-7 rounded-lg" : "w-8 h-8 rounded-[10px]";
  const svgSize = size === "sm" ? 16 : 18;

  return (
    <div className="group inline-flex items-center gap-2.5 select-none shrink-0">
      <div
        className={`${iconBox} relative flex items-center justify-center bg-gradient-to-br from-[#4F46E5] to-[#6366F1] shadow-[0_4px_12px_-3px_rgba(79,70,229,0.45)] transition-transform duration-200 ease-out group-hover:scale-105 group-hover:-rotate-3`}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M6.5 4.75C6.5 3.7835 7.2835 3 8.25 3H14.5L19.25 7.75V19.25C19.25 20.2165 18.4665 21 17.5 21H8.25C7.2835 21 6.5 20.2165 6.5 19.25V4.75Z"
            fill="white"
            fillOpacity="0.95"
          />
          <path d="M14.5 3L19.25 7.75H15.5C14.9477 7.75 14.5 7.30228 14.5 6.75V3Z" fill="#C7D2FE" />
          <path
            d="M9.75 12H15.75M9.75 15.25H13.5"
            stroke="#4F46E5"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <circle cx="15.8" cy="15.25" r="1.15" fill="#4F46E5" />
        </svg>
      </div>
      <span
        className={`${
          size === "sm" ? "text-[15px]" : "text-[17px]"
        } font-bold tracking-[-0.02em] text-[#0F172A] whitespace-nowrap`}
        style={{ fontFamily: "var(--font-display)" }}
      >
        DocuMind AI
      </span>
    </div>
  );
}
