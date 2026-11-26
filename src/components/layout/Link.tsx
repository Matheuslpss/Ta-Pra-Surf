import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { navigate } from '../../lib/router';

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
}

/**
 * Internal link: a real <a href> (open in new tab, copy link, works
 * without JS), but a normal click changes the page without reloading.
 */
export function Link({ to, onClick, children, ...rest }: LinkProps) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);

    // Ctrl/Cmd/Shift/middle click: let the browser handle it
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };

  return (
    <a href={to} onClick={handle} {...rest}>
      {children}
    </a>
  );
}
