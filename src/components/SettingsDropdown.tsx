import React, { useState, useEffect, useRef } from 'react';
import { Settings } from 'lucide-react';
import { Link } from 'react-router-dom';

export const SettingsDropdown: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Sync initial checkbox state with root DOM class on mount
  useEffect(() => {
    const isDark = document.documentElement.classList.contains('theme-dark');
    setIsDarkMode(isDark);

    const handleThemeChangeEvt = (e: Event) => {
      const customEvent = e as CustomEvent<{ isDark: boolean }>;
      setIsDarkMode(customEvent.detail.isDark);
    };

    window.addEventListener('theme-changed', handleThemeChangeEvt);
    return () => {
      window.removeEventListener('theme-changed', handleThemeChangeEvt);
    };
  }, []);

  // Close dropdown on outside click or Escape key press
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Toggle dropdown state
  const handleToggleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsOpen(!isOpen);
  };

  // Handle Theme Change
  const handleThemeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    setIsDarkMode(checked);
    
    if (checked) {
      document.body.classList.add('theme-dark');
      document.body.classList.remove('theme-light');
      document.documentElement.classList.add('theme-dark');
      document.documentElement.classList.remove('theme-light');
      localStorage.setItem('agps-theme', 'dark');
    } else {
      document.body.classList.add('theme-light');
      document.body.classList.remove('theme-dark');
      document.documentElement.classList.add('theme-light');
      document.documentElement.classList.remove('theme-dark');
      localStorage.setItem('agps-theme', 'light');
    }

    window.dispatchEvent(new CustomEvent('theme-changed', { detail: { isDark: checked } }));
  };

  return (
    <div className="agps-settings-wrapper" ref={dropdownRef}>
      {/* Trigger Button - Just Gear Icon, Left of Profile */}
      <button 
        className={`agps-trigger-btn p-2.5 rounded-full border transition-all shrink-0 flex items-center justify-center ${
          isOpen 
            ? 'bg-slate-100 border-indigo-600 shadow-sm' 
            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
        }`}
        onClick={handleToggleOpen}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label="Toggle settings menu"
        title="Settings"
      >
        <Settings className={`agps-icon w-5 h-5 transition-transform duration-300 ${isOpen ? 'rotate-45 text-indigo-600' : 'text-slate-500'}`} />
      </button>

      {/* Floating Dropdown Menu (only has Dark Mode) */}
      <div className={`agps-dropdown ${isOpen ? 'active' : 'hidden'}`} role="menu">
        <div className="agps-dropdown-header">
          <h3 className="agps-dropdown-title">Display Settings</h3>
        </div>
        
        <div className="agps-dropdown-content">
          <div className="agps-pref-row" role="menuitem">
            <label htmlFor="theme_night_mode" className="agps-pref-label">Dark Mode</label>
            <label className="agps-switch">
              <input 
                type="checkbox" 
                id="theme_night_mode" 
                checked={isDarkMode}
                onChange={handleThemeChange}
              />
              <span className="agps-slider"></span>
            </label>
          </div>
        </div>

        {/* Section 2: Navigation Links */}
        <div className="agps-dropdown-header border-t border-slate-100">
          <h3 className="agps-dropdown-title">Explore & Legal</h3>
        </div>
        <div className="agps-links-content">
          <ul className="agps-nav-links-list">
            <li>
              <Link to="/about" className="agps-nav-link" onClick={() => setIsOpen(false)}>
                About Us
              </Link>
            </li>
            <li>
              <Link to="/contact" className="agps-nav-link" onClick={() => setIsOpen(false)}>
                Contact Us
              </Link>
            </li>
            <li>
              <Link to="/privacy" className="agps-nav-link" onClick={() => setIsOpen(false)}>
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link to="/terms" className="agps-nav-link" onClick={() => setIsOpen(false)}>
                Terms of Service
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
