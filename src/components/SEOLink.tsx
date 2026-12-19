import React from 'react';
import { BASE_PATH } from '../utils/seo';

interface SEOLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
  navigate?: (route: string) => void;
  children: React.ReactNode;
  className?: string;
}

export const SEOLink: React.FC<SEOLinkProps> = ({
  to,
  navigate,
  children,
  className = '',
  onClick,
  ...rest
}) => {
  // Keep the SPA route for in-app navigation, but expose a crawlable public URL
  // that matches the static pages generated for GitHub Pages.
  const cleanRoute = to.startsWith('/') ? to : '/' + to;
  const hashIndex = cleanRoute.indexOf('#');
  const routeAndQuery = hashIndex >= 0 ? cleanRoute.slice(0, hashIndex) : cleanRoute;
  const anchor = hashIndex >= 0 ? cleanRoute.slice(hashIndex) : '';
  const queryIndex = routeAndQuery.indexOf('?');
  const routePath = queryIndex >= 0 ? routeAndQuery.slice(0, queryIndex) : routeAndQuery;
  const query = queryIndex >= 0 ? routeAndQuery.slice(queryIndex) : '';
  const normalizedPath = routePath === '/'
    ? `${BASE_PATH}/`
    : `${BASE_PATH}/${routePath.replace(/^\\/+|\\/+$/g, '')}/`;
  const href = `${normalizedPath}${query}${anchor}`;

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) {
      onClick(e);
    }
    // Allow standard browser handling for ctrl+click, meta+click, middle click, etc.
    if (!e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      if (navigate) {
        navigate(cleanRoute);
      } else {
        window.location.hash = cleanRoute;
      }
    }
  };

  return (
    <a href={href} onClick={handleClick} className={className} {...rest}>
      {children}
    </a>
  );
};
