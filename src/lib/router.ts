import { useEffect, useState } from 'react';

// Tiny router built on the History API (no library).
//
//   /                -> sea panel
//   /mar/:beach      -> sea panel with that beach's charts open
//   /pranchas        -> you vs. the boards
//   /pranchas/:id    -> same, with that board's details and 3D model open
//   /minha-prancha   -> ideal board quiz
//
// Links use pushState, so changing pages doesn't reload the app.

export type Route =
  | { page: 'mar'; beachId: string | null }
  | { page: 'pranchas'; boardId: string | null }
  | { page: 'minha-prancha' }
  | { page: 'nao-achou' };

function parseRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { page: 'mar', beachId: null };

  const beach = /^\/mar\/([a-z0-9-]+)$/.exec(path);
  if (beach) return { page: 'mar', beachId: beach[1] };

  if (path === '/pranchas') return { page: 'pranchas', boardId: null };
  const board = /^\/pranchas\/([a-z0-9-]+)$/.exec(path);
  if (board) return { page: 'pranchas', boardId: board[1] };

  if (path === '/minha-prancha') return { page: 'minha-prancha' };
  return { page: 'nao-achou' };
}

export const PATHS = {
  mar: '/',
  praia: (id: string) => `/mar/${id}`,
  pranchas: '/pranchas',
  prancha: (id: string) => `/pranchas/${id}`,
  minhaPrancha: '/minha-prancha',
};

const NAVIGATE_EVENT = 'taprasurf:navigate';

/**
 * Goes to another path without reloading.
 * `replace` swaps the current history entry instead of adding one.
 * `keepScroll` stays where you are (used when opening/closing details).
 */
export function navigate(to: string, { replace = false, keepScroll = false } = {}) {
  if (to === window.location.pathname) return;
  if (replace) window.history.replaceState(null, '', to);
  else window.history.pushState(null, '', to);
  window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: { keepScroll } }));
}

/** Current route. Updates on internal links and on browser back/forward. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname));

  useEffect(() => {
    const update = (e: Event) => {
      setRoute(parseRoute(window.location.pathname));
      // new page starts at the top (back/forward restores its own scroll)
      const keepScroll = e instanceof CustomEvent && e.detail?.keepScroll;
      if (e.type === NAVIGATE_EVENT && !keepScroll) window.scrollTo({ top: 0, behavior: 'instant' });
    };
    window.addEventListener('popstate', update);
    window.addEventListener(NAVIGATE_EVENT, update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener(NAVIGATE_EVENT, update);
    };
  }, []);

  return route;
}
