/** Auth marketing hero images: WebP with PNG fallback (files in /public). */

export function authHeroWebp(pngPath: string): string {
  return pngPath.replace(/\.png$/i, '.webp');
}

export const AUTH_LOGO_WEBP = '/anixi-auth-mark.webp';
export const AUTH_LOGO_PNG = '/anixi-email-logo.png';

/** Preload the first hero frame so the panel is not empty on first paint. */
export function preloadAuthHero(webpPath: string): () => void {
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'image';
  link.href = webpPath;
  link.type = 'image/webp';
  document.head.appendChild(link);
  return () => {
    link.remove();
  };
}