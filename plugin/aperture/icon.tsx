import type { SVGProps } from "react";

export function ApertureIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" fill="none" viewBox="0 0 154 154" {...props}>
      <path
        d="M131 59c9.94 0 18 8.06 18 18 0 39.69-31.12 71.97-69.37 71.97H23c-9.94 0-18-8.06-18-18s8.06-18 18-18h56.63c18.4 0 33.37-16.14 33.37-35.97 0-9.94 8.06-18 18-18Z"
        fill="currentColor"
        opacity="0.55"
      />
      <path
        d="M23 94.97c-9.94 0-18-8.06-18-18C5 37.29 36.12 5 74.37 5h56.63c9.94 0 18 8.06 18 18s-8.06 18-18 18H74.37C55.97 41 41 57.14 41 76.97c0 9.94-8.06 18-18 18Z"
        fill="currentColor"
        opacity="0.55"
      />
      <circle cx="23" cy="130.97" r="18" fill="currentColor" />
      <circle cx="77" cy="77" r="18" fill="currentColor" />
      <circle cx="131" cy="23" r="18" fill="currentColor" />
    </svg>
  );
}
