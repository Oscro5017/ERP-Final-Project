import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import WeatherWidget from '../../components/WeatherWidget';
import Toast from '../../components/Toast';
import { PageHeader } from '../../components/ui';

/** Forecast for the farm, and the button that saves yesterday's weather into the history. */
function Weather() {
  const location = useLocation();
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

  const showToast = (message) => {
    setToastMessage(message);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 3000);
  };

  // Old links pointed at #history on this page; the history has its own page now.
  if (location.hash === '#history') return <Navigate to="/weather/history" replace />;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="ดอยสะเก็ด เชียงใหม่" title="พยากรณ์อากาศ" description="สภาพอากาศวันนี้และ 7 วันข้างหน้าของฟาร์ม" />

      <WeatherWidget onToast={showToast} />

      <Toast message={toastMessage} visible={toastVisible} />
    </div>
  );
}

export default Weather;
