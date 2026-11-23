import type { ReactNode } from 'react';
import type { Scene } from '@/content/schema';

type Props = {
  scene: Scene;
  /** Phần bên trong <svg> đọc từ /public/scenes. */
  inner: string;
  children?: ReactNode;
  className?: string;
  ariaLabel?: string;
  /** Ẩn khỏi trình đọc màn hình khi đã có danh sách điều khiển thay thế. */
  decorative?: boolean;
};

/**
 * Render scene SVG. Dùng role="group" (không phải "img") để các marker
 * tương tác bên trong vẫn được trình đọc màn hình nhận.
 */
export function SceneSvg({ scene, inner, children, className, ariaLabel, decorative = false }: Props) {
  const [x, y, width, height] = scene.viewBox;
  return (
    <svg
      className={className ?? 'station-svg'}
      viewBox={`${x} ${y} ${width} ${height}`}
      role={decorative ? 'presentation' : 'group'}
      aria-label={decorative ? undefined : ariaLabel ?? scene.label}
      aria-hidden={decorative || undefined}
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g dangerouslySetInnerHTML={{ __html: inner }} />
      {children}
    </svg>
  );
}
