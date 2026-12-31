import { ImageResponse } from "next/og";

/** What chat apps show next to a link: only a drawing, since they write the title below. Made once, when the site is built. */
export const alt = "A flower with a smile, drawn with thick markers";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PETALS = Array.from({ length: 121 }, (_, i) => {
  const angle = (i / 120) * Math.PI * 2;
  const reach = 150 + 72 * Math.abs(Math.sin(angle * 3));
  return `${(300 + reach * Math.cos(angle)).toFixed(1)},${(235 + reach * Math.sin(angle)).toFixed(1)}`;
}).join(" ");

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", background: "#ff8ac6" }}>
        <svg
          width="1200"
          height="630"
          viewBox="0 0 1200 630"
          fill="none"
          strokeWidth="34"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <g transform="translate(330 28) scale(0.9)">
            <path d="M300 440C310 510 292 570 300 660" stroke="#0a9a55" />
            <path d="M300 585C250 500 190 490 150 500C170 560 230 590 300 585" stroke="#0a9a55" />
            <path d="M302 560C350 480 410 470 455 485C430 540 370 570 302 560" stroke="#0a9a55" />
            <polygon points={PETALS} fill="#ffffff" stroke="#1c2fe0" />
            <path
              d="M225 165L375 185L222 210L378 235L225 260L375 285L235 310"
              stroke="#ffd21f"
              strokeWidth="40"
            />
            <path d="M260 185V215M340 185V215" stroke="#1c2fe0" />
            <path d="M235 262C262 312 338 312 365 262" stroke="#1c2fe0" />
            <path d="M80 60L112 150L30 95H130L48 150Z" stroke="#ff3d12" strokeWidth="26" />
            <path d="M500 90L550 45M520 150L575 135" stroke="#111111" strokeWidth="26" />
          </g>
        </svg>
      </div>
    ),
    size,
  );
}
