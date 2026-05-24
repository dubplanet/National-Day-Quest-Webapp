import React, { useEffect, useRef } from 'react';
import { Settings } from 'lucide-react';

interface SettingsDropdownProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
}

export const SettingsDropdown: React.FC<SettingsDropdownProps> = ({ isOpen, setIsOpen }) => {
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click or Escape key press
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const settingsPanel = document.querySelector('.settings-panel');
      if (
        dropdownRef.current && !dropdownRef.current.contains(event.target as Node) &&
        settingsPanel && !settingsPanel.contains(event.target as Node)
      ) {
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
  }, [setIsOpen]);

  // Toggle dropdown state
  const handleToggleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsOpen(!isOpen);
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
    </div>
  );
};
