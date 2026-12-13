const AYAH_AVATAR_SRC = '/ayah.webp';

type Props = {
  size?: 'md' | 'lg';
  className?: string;
};

const SIZE_CLASS = {
  md: 'h-9 w-9',
  lg: 'h-14 w-14',
} as const;

export function AyahAvatar({ size = 'lg', className = '' }: Props) {
  return (
    <img
      src={AYAH_AVATAR_SRC}
      alt="Ayah"
      width={56}
      height={56}
      decoding="async"
      loading="lazy"
      className={`shrink-0 rounded-full object-cover shadow-md ring-2 ring-white ${SIZE_CLASS[size]} ${className}`}
    />
  );
}
