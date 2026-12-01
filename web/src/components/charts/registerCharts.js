import {
  CategoryScale,
  Chart as ChartJS,
  LineElement,
  LineController,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

ChartJS.register(CategoryScale, LineController, LineElement, LinearScale, PointElement, Tooltip);