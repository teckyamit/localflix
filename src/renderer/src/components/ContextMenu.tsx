import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';

export interface ContextMenuItem {
  label: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  subMenu?: ContextMenuItem[];
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export default function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [activeSubMenuIndex, setActiveSubMenuIndex] = useState<number | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [onClose]);

  const screenW = window.innerWidth;
  const screenH = window.innerHeight;
  const menuWidth = 200;
  const menuHeight = items.length * 36;

  const adjustedX = x + menuWidth > screenW ? screenW - menuWidth - 8 : x;
  const adjustedY = y + menuHeight > screenH ? screenH - menuHeight - 8 : y;

  return (
    <div
      ref={menuRef}
      data-context-menu="true"
      style={items.length>10 && !items.some(item=>item.subMenu)?{maxHeight:'min(80vh, 520px)',overflowY:'auto',width:245,left:Math.max(6,Math.min(x,screenW-252)),top:Math.max(6,Math.min(y,screenH-Math.min(screenH*.8,520)-8))}:{top:adjustedY,left:adjustedX}}
      className="fixed z-50 w-52 bg-app-dropdown border border-app-border rounded-xl shadow-xl py-1 text-app-text font-sans text-xs select-none"
    >
      {items.map((item, idx) => (
        <div
          key={idx}
          className="relative"
          onMouseEnter={() => setActiveSubMenuIndex(item.subMenu ? idx : null)}
        >
          <button
            onClick={() => {
              if (item.onClick) {
                item.onClick();
                onClose();
              }
            }}
            className="w-full px-3.5 py-2 hover:bg-accent hover:text-white flex items-center gap-2.5 transition-colors text-left font-medium group"
          >
            {item.icon}
            <span className="flex-1">{item.label}</span>
            {item.subMenu && <ChevronRight className="w-3.5 h-3.5 text-app-text-muted group-hover:text-white" />}
          </button>

          {/* Submenu Dropdown */}
          {item.subMenu && activeSubMenuIndex === idx && (
            <div className="absolute left-full top-0 ml-1 w-44 bg-app-dropdown border border-app-border rounded-xl shadow-xl py-1 text-xs text-app-text">
              {item.subMenu.map((sub, sIdx) => (
                <button
                  key={sIdx}
                  onClick={() => {
                    if (sub.onClick) {
                      sub.onClick();
                    }
                    onClose();
                  }}
                  className="w-full px-3 py-2 hover:bg-accent hover:text-white flex items-center gap-2.5 transition-colors text-left font-medium"
                >
                  {sub.icon}
                  <span>{sub.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
