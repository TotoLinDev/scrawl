const line = {
  width: 28,
  height: 28,
  viewBox: "0 0 28 28",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 3,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export const UndoIcon = () => (
  <svg {...line}>
    <path d="M10 5 5 10l5 5M5.500 10H17a6 6 0 0 1 0 12h-5" />
  </svg>
);

export const RedoIcon = () => (
  <svg {...line}>
    <path d="m18 5 5 5-5 5M22.500 10H11a6 6 0 0 0 0 12h5" />
  </svg>
);

export const ClearIcon = () => (
  <svg {...line}>
    <path d="M5 8h18M11 8V5h6v3M7.500 8l1 15h11l1-15" />
  </svg>
);

export const EraserIcon = () => (
  <svg {...line}>
    <path d="m4.500 17 11-11.500a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3L14 23H9.500l-5-4a1.500 1.500 0 0 1 0-2ZM10.500 11l8 7.500" />
  </svg>
);

export const BackIcon = () => (
  <svg {...line}>
    <path d="M17 5 8 14l9 9" />
  </svg>
);

export const PictureIcon = () => (
  <svg {...line}>
    <path d="M7 4h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM4.500 20l6-6 5 5 3-3 5 5M18 10h.01" />
  </svg>
);

export const MinusIcon = () => (
  <svg {...line}>
    <path d="M6 14h16" />
  </svg>
);

export const PlusIcon = () => (
  <svg {...line}>
    <path d="M6 14h16M14 6v16" />
  </svg>
);

export const PenIcon = () => (
  <svg {...line}>
    <path d="m5 23 1.500-6L18 5.500a2 2 0 0 1 3 0l1.500 1.500a2 2 0 0 1 0 3L11 21.500 5 23ZM15.500 8l4.500 4.500" />
  </svg>
);

export const CameraIcon = () => (
  <svg {...line}>
    <path d="M6 8h3l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM14 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
  </svg>
);
