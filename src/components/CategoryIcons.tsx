import React from 'react';

/** Crisp brand icon matching the green rounded Gallery mark in the reference */
export function GalleryBrandIcon({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <div
      className={`${className} rounded-[14px] bg-gradient-to-br from-[#23df53] via-[#12c13d] to-[#089328] flex items-center justify-center shadow-[0_6px_16px_rgba(16,185,64,0.32)] shrink-0`}
    >
      <svg viewBox="0 0 48 48" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
        <circle cx="16.5" cy="17.5" r="4.5" fill="#ffffff" />
        <path
          d="M7.5 34.5L17.2 22.8C18.2 21.6 20 21.6 21 22.8L25.5 28.2L30.2 23.2C31.2 22.1 33 22.2 33.9 23.4L40.5 34.5C41.2 35.7 40.3 37.2 38.9 37.2H9.1C7.6 37.2 6.7 35.6 7.5 34.5Z"
          fill="#ffffff"
        />
      </svg>
    </div>
  );
}

/** Downloads glossy circular blue arrow icon */
export function DownloadsIcon({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="dlGrad" cx="35%" cy="25%" r="75%">
          <stop offset="0%" stopColor="#48a9ff" />
          <stop offset="65%" stopColor="#1479ff" />
          <stop offset="100%" stopColor="#0052d4" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="34" r="24" fill="rgba(20,121,255,0.22)" />
      <circle cx="32" cy="31" r="24.5" fill="url(#dlGrad)" />
      <path
        d="M32 17v20m0 0l-9-9m9 9l9-9M20 43h24"
        stroke="#fff"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

/** WhatsApp-style glossy green chat bubble icon */
export function WhatsAppIcon({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="waGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#45f06c" />
          <stop offset="100%" stopColor="#18b936" />
        </linearGradient>
      </defs>
      <path
        d="M32 8C18.7 8 8 18.4 8 31.2c0 4.5 1.3 8.8 3.6 12.4L8.4 55.6l12.4-3.2c3.4 1.9 7.2 2.9 11.2 2.9 13.3 0 24-10.4 24-23.2S45.3 8 32 8z"
        fill="url(#waGrad)"
        stroke="#fff"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M25.6 21.8c-.6-1.3-1.2-1.3-1.8-1.4h-1.5c-.6 0-1.5.2-2.2 1-.8.8-2.9 2.8-2.9 6.7s3 7.7 3.4 8.3c.4.6 5.8 9 14.3 12.2 7 2.7 8.4 2.2 9.9 2 1.5-.1 4.9-2 5.6-3.9.7-1.9.7-3.5.5-3.9-.2-.4-.8-.6-1.6-1s-4.9-2.4-5.7-2.6c-.8-.3-1.3-.4-1.9.4s-2.2 2.6-2.7 3.2c-.5.5-1 .6-1.8.2-.8-.4-3.4-1.3-6.5-4-2.4-2.1-4-4.7-4.5-5.5-.5-.8 0-1.2.4-1.6.4-.4.8-.9 1.2-1.4.4-.5.5-.8.8-1.4.3-.5.1-1-.1-1.4-.2-.4-1.8-4.5-2.5-6.1z"
        fill="#fff"
        transform="translate(1 -1) scale(0.95)"
      />
    </svg>
  );
}

/** GIF glossy violet rounded square icon */
export function GifIcon({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gifGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#9333ea" />
          <stop offset="55%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#5b21b6" />
        </linearGradient>
      </defs>
      <rect x="8" y="10" width="48" height="48" rx="14" fill="rgba(124,58,237,0.22)" />
      <rect x="8" y="7" width="48" height="48" rx="14" fill="url(#gifGrad)" />
      <text
        x="32"
        y="37.5"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="18.5"
        fontWeight="800"
        fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
        letterSpacing="0.5"
      >
        GIF
      </text>
    </svg>
  );
}

/** Reusable generated 3D image icon wrapper with clean fallback */
export function AssetIcon({
  src,
  alt,
  className = 'w-14 h-14',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={`${className} object-contain rounded-xl shrink-0`}
      loading="eager"
      decoding="async"
      draggable={false}
    />
  );
}

export const GENERATED_ASSETS = {
  hdPortrait: '/src/assets/images/hd_enhance_portrait_1798641144059.jpg',
  photosIcon: '/src/assets/images/icon_photos_3d_1798641145449.jpg',
  videosIcon: '/src/assets/images/icon_videos_3d_1798641143149.jpg',
  cameraIcon: '/src/assets/images/icon_camera_3d_1798641144932.jpg',
  albumsIcon: '/src/assets/images/icon_albums_3d_1798641143890.jpg',
  trashIcon: '/src/assets/images/icon_trash_3d_1798641144476.jpg',
} as const;
