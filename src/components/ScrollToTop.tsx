import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export default function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    // Regular expression for YYYY-MM-DD format
    const isDatePath = /^\/\d{4}-\d{2}-\d{2}(\/.*)?$/.test(pathname);
    
    // Only scroll to top if it's NOT a calendar date/detail path
    if (!isDatePath) {
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  return null;
}
