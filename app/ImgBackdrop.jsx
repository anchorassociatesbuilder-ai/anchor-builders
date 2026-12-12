import Image from 'next/image';

// Blurred copy of the photo that fills the letterbox bars behind the sharp image.
// Uses the same src and sizes as the sharp image so both resolve to the same
// optimized URL (one transformation, cached), which keeps the image quota flat.
export default function ImgBackdrop({ src, sizes, className = '' }) {
  return (
    <Image
      src={src}
      alt=""
      aria-hidden="true"
      fill
      sizes={sizes}
      className={`img-box-bg ${className}`.trim()}
    />
  );
}
