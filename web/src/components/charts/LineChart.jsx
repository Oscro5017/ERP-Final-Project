import { Line } from 'react-chartjs-2';
import { useTokens } from '../../lib/useTokens';
import './registerCharts';

const font = { family: "'IBM Plex Sans Thai', system-ui, sans-serif", size: 12 };

/** Line chart in C2 colours: grid = border, labels = muted (UI_GUIDE 8). Redraws when the theme changes. */
function LineChart({ data, options = {}, beginAtZero = true }) {
  const tokens = useTokens();
  return (
    <Line
      data={data}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            mode: 'index',
            intersect: false,
            backgroundColor: tokens.ink,
            titleColor: tokens.surface,
            bodyColor: tokens.surface,
            titleFont: font,
            bodyFont: font,
            padding: 10,
            cornerRadius: 12,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { color: tokens.border },
            ticks: { color: tokens.muted, font },
          },
          y: {
            beginAtZero,
            grid: { color: tokens.border },
            border: { display: false },
            ticks: { color: tokens.muted, font },
          },
        },
        ...options,
      }}
    />
  );
}

export default LineChart;
