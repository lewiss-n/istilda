const PATHS: Record<string, React.ReactNode> = {
  wigs: (
    <>
      <path d="M12 3C7.6 3 5 6.2 5 10.5V18c0 1.3.6 2.4 1.6 3" />
      <path d="M12 3c4.4 0 7 3.2 7 7.5V18c0 1.3-.6 2.4-1.6 3" />
      <path d="M8.2 9.5c2.2-.2 4.6-1.4 6-3.4.6 1.6 1.4 2.8 1.8 3.4" />
      <path d="M8.5 11.5v1.5a3.5 3.5 0 0 0 7 0v-1.5" />
      <path d="M10 18.5 9 21m5-2.5 1 2.5" />
    </>
  ),
  handbags: (
    <>
      <path d="M5.5 9h13l-1.2 10.2a2 2 0 0 1-2 1.8H8.7a2 2 0 0 1-2-1.8z" />
      <path d="M9 9V7a3 3 0 0 1 6 0v2" />
      <path d="M10.5 13h3" />
    </>
  ),
  "tote-bags": (
    <>
      <path d="M4 9h16l-1.4 10.4a1.8 1.8 0 0 1-1.8 1.6H7.2a1.8 1.8 0 0 1-1.8-1.6z" />
      <path d="M8 9V8c0-2.8 1.8-5 4-5s4 2.2 4 5v1" />
      <path d="M4.6 13.5h14.8" />
    </>
  ),
  electronics: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
      <path d="M9.5 6.5h5" />
    </>
  ),
  "electric-gadgets": (
    <>
      <path d="M8 3v5M16 3v5" />
      <path d="M5.5 8h13v3.5a6.5 6.5 0 0 1-13 0z" />
      <path d="M12.8 11.5 10.8 14.5h2.4L11.2 17.5" />
      <path d="M12 18v3" />
    </>
  ),
  cosmetics: (
    <>
      <path d="M9 21h6v-8H9z" />
      <path d="M10 13V7.5L14 5v8" />
      <path d="M8 13h8" />
    </>
  ),
  perfumes: (
    <>
      <rect x="5.5" y="9" width="13" height="12" rx="3.5" />
      <path d="M10 9V6.5h4V9" />
      <path d="M9 3h6v3.5H9z" />
      <path d="M9 15h6" />
    </>
  ),
  headwear: (
    <>
      <path d="M2.5 16.5c0 1.7 4.3 3 9.5 3s9.5-1.3 9.5-3" />
      <path d="M6 16.5c0-5.5 2.6-9 6-9s6 3.5 6 9" />
      <path d="M6.6 13.2c3.6 1 7.2 1 10.8 0" />
      <path d="M17 8.5c1.4-1.4 3-1.6 4-1" />
    </>
  ),
  shoes: (
    <>
      <path d="M2.5 16.5V11l5-1.2 3 3.2h3.8l5.6 1.8c1.2.4 1.6 1.2 1.6 2.2v.5z" />
      <path d="M2.5 19.5h19" />
      <path d="M9 12.2 10.2 11m.8 2.6 1.2-1.3" />
    </>
  ),
  sandals: (
    <>
      <path d="M9 3c3 0 5 3 5 8.5S12.6 21 9 21s-5-3.9-5-9.5S6 3 9 3z" />
      <path d="M9 8 5.6 12M9 8l3.8 3.4" />
      <path d="M15.5 5.5c2.2.4 4 2.8 4 6.5s-1.2 7.5-3.5 8" />
    </>
  ),
  tops: (
    <>
      <path d="M8.5 3 3 6l2 5 2-1v10.5h10V10l2 1 2-5-5.5-3c-.8 1.8-2 2.7-3.5 2.7S9.3 4.8 8.5 3z" />
      <path d="M7 17h10" />
    </>
  ),
  // Clothing
  "womens-wear": (
    <>
      <path d="M9.5 3h5l-.8 4.2L18.5 19a1.3 1.3 0 0 1-1.2 1.8H6.7A1.3 1.3 0 0 1 5.5 19l4.8-11.8z" />
      <path d="M10.3 7.2h3.4" />
    </>
  ),
  "mens-wear": (
    <>
      <path d="M8.5 3 4 5.5V21h16V5.5L15.5 3" />
      <path d="M8.5 3 12 8l3.5-5" />
      <path d="m12 8-1.2 2.6L12 18l1.2-7.4z" />
    </>
  ),
  "girls-wear": (
    <>
      <path d="M8 10h8" />
      <path d="M8 10 3.8 17.6c2.6 1.1 5.3 1.6 8.2 1.6s5.6-.5 8.2-1.6L16 10" />
      <path d="M10.2 10.4 8.9 18.8M13.8 10.4l1.3 8.4M12 10.4v8.8" />
      <path d="M12 6.4 9.2 4.6v3.6zM12 6.4l2.8-1.8v3.6z" />
    </>
  ),
  "boys-wear": (
    <>
      <path d="M8 3v8M16 3v8" />
      <path d="M9 7.5h6V11H9z" />
      <path d="M6.5 11h11v4.5L16.4 21h-3.2L12 16.5 10.8 21H7.6l-1.1-5.5z" />
    </>
  ),
  kitchen: (
    <>
      <path d="M4 10.5h16v5.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 16z" />
      <path d="M2.5 10.5h19" />
      <path d="M10 7.5h4" />
      <path d="M9 3.5c0 1 1 1 1 2M14 3.5c0 1 1 1 1 2" />
    </>
  ),
  // Istilda Pantry
  spices: (
    <>
      <path d="M3.5 11h17c0 4.4-3.8 8-8.5 8s-8.5-3.6-8.5-8z" />
      <path d="M9 19.2 8.6 21h6.8l-.4-1.8" />
      <path d="M12.5 11 18.4 4.6a1.5 1.5 0 0 1 2.2 2L15.2 11" />
      <path d="M7 14.5c1.2.7 2.8 1 4.5 1" />
    </>
  ),
  nuts: (
    <>
      <path d="M12 3c3.6 3 5.6 6.4 5.6 10a5.6 5.6 0 0 1-11.2 0C6.4 9.4 8.4 6 12 3z" />
      <path d="M10 9.5c.7 2.7.7 5.6 0 8.3M14 9.5c-.7 2.7-.7 5.6 0 8.3" />
    </>
  ),
  "dry-fruits": (
    <>
      <path d="M12 8c4 0 7 2.8 7 6.4S16 21 12 21s-7-3-7-6.6S8 8 12 8z" />
      <path d="M12 8c-1.3 3.4-1.3 9.4 0 13" />
      <path d="M12 8c0-2 .9-3.4 2.6-4.3" />
      <path d="M14.6 3.7c2.4-.3 4.1.8 4.9 2.6-2.4.7-4.2.1-4.9-2.6z" />
    </>
  ),
  granola: (
    <>
      <path d="M3.5 12h17c0 4.7-3.8 8.5-8.5 8.5S3.5 16.7 3.5 12z" />
      <circle cx="7.8" cy="9.4" r="1.6" />
      <circle cx="12" cy="7.8" r="1.9" />
      <circle cx="16.2" cy="9.4" r="1.6" />
      <path d="M9.6 4.6l.4.4M14.4 4.2l-.3.5" />
    </>
  ),
};

export function CategoryIcon({ slug, className = "h-6 w-6", strokeWidth = 1.6 }: { slug: string; className?: string; strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[slug] ?? <circle cx="12" cy="12" r="8" />}
    </svg>
  );
}
