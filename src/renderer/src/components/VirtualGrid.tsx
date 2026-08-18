import { useEffect, useRef, useState } from 'react';

interface VirtualGridProps<T> {
  items: T[];
  columnCount: number;
  rowHeight: number;
  containerHeight?: number;
  renderItem: (item: T, index: number) => React.ReactNode;
}

export default function VirtualGrid<T>({ items, columnCount, rowHeight, containerHeight = 600, renderItem }: VirtualGridProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      if (containerRef.current) {
        setScrollTop(containerRef.current.scrollTop);
      }
    };
    const ref = containerRef.current;
    if (ref) {
      ref.addEventListener('scroll', handleScroll);
      return () => ref.removeEventListener('scroll', handleScroll);
    }
    return undefined;
  }, []);

  const rowCount = Math.ceil(items.length / columnCount);
  const totalHeight = rowCount * rowHeight;

  const startRow = Math.max(0, Math.floor(scrollTop / rowHeight) - 2);
  const endRow = Math.min(rowCount, Math.ceil((scrollTop + containerHeight) / rowHeight) + 2);

  const visibleItems = items.slice(startRow * columnCount, endRow * columnCount);
  const startY = startRow * rowHeight;

  return (
    <div 
      ref={containerRef}
      className="overflow-y-auto w-full scrollbar-thin"
      style={{ height: containerHeight, position: 'relative' }}
    >
      <div style={{ height: totalHeight, width: '100%', position: 'relative' }}>
        <div 
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
            gap: '1.5rem',
            transform: `translateY(${startY}px)`,
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0
          }}
        >
          {visibleItems.map((item, idx) => renderItem(item, startRow * columnCount + idx))}
        </div>
      </div>
    </div>
  );
}
