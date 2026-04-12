import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { v4 as uuidv4 } from 'uuid';

mermaid.initialize({
  startOnLoad: false,
  theme: 'default',
  securityLevel: 'loose',
});

export function Mermaid({ chart }: { chart: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string>('');
  const id = useRef(`mermaid-${uuidv4().replace(/-/g, '')}`);

  useEffect(() => {
    let isMounted = true;
    const renderChart = async () => {
      try {
        const { svg } = await mermaid.render(id.current, chart);
        if (isMounted) {
          setSvg(svg);
        }
      } catch (error) {
        console.error('Mermaid rendering error:', error);
        if (isMounted) {
          setSvg(`<div class="text-red-500 p-4 border border-red-200 rounded bg-red-50 text-sm font-mono">Error rendering flowchart</div>`);
        }
      }
    };
    renderChart();
    return () => {
      isMounted = false;
    };
  }, [chart]);

  return <div ref={containerRef} dangerouslySetInnerHTML={{ __html: svg }} className="flex justify-center my-4 bg-white p-4 rounded-lg border border-gray-100" />;
}
