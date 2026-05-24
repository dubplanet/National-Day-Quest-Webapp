import React, { useState, useEffect, useRef } from 'react';
import { Settings } from 'lucide-react';

export const SettingsDropdown: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Sync initial checkbox state with root DOM class on mount
  useEffect(() => {
    const isDark = document.documentElement.classList.contains('theme-dark');
    setIsDarkMode(isDark);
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
  };

  return (
    <div className="agps-settings-wrapper" ref={dropdownRef}>
      {/* Trigger Button */}
      <button 
        className={`agps-trigger-btn ${isOpen ? 'active' : ''}`}
        onClick={handleToggleOpen}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label="Toggle settings menu"
      >
        <Settings className="agps-icon w-4 h-4" />
        <span className="agps-label">Settings</span>
      </button>

      {/* Dropdown Menu Container */}
      <div className={`agps-dropdown ${isOpen ? 'active' : 'hidden'}`} role="menu">
        <div className="agps-dropdown-header">
          <h3 className="agps-dropdown-title">Display Settings</h3>
        </div>
        
        <div className="agps-dropdown-content">
          {/* Preference Row */}
          <div className="agps-pref-row" role="menuitem">
            <label htmlFor="theme_night_mode" className="agps-pref-label">Dark Mode</label>
            
            {/* Elegant Toggle Switch Slider */}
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
      </div>
    </div>
  );
};
