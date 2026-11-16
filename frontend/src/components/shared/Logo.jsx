/**
 * The SILONG mark.
 *
 * The image is served from the Vite public folder, so the file must live
 * at  frontend/public/SILONG_ICON.png  and is referenced as an absolute
 * path. A file sitting at the frontend root is NOT served — Vite only
 * exposes `public/`.
 */
export default function Logo({ size = 32, className = '' }) {
  return (
    <img
      src="/SILONG_ICON.png"
      alt="SILONG"
      width={size}
      height={size}
      // object-contain keeps a non-square logo from being stretched.
      className={`rounded-lg object-contain shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  )
}