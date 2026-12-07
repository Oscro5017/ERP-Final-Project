import { Navigate, Route, Routes } from 'react-router-dom';
import SectionTabs from '../../components/SectionTabs';
import { sectionById } from '../../components/sections';
import FreshStock from './FreshStock';
import Products from './Products';
import Stock from './Stock';
import TradeDocuments from './TradeDocuments';

const { tabs } = sectionById('warehouse');

function Warehouse() {
  return (
    <div className="flex flex-col gap-5">
      <SectionTabs label="คลัง" tabs={tabs} />
      <Routes>
        <Route path="items" element={<Products />} />
        <Route path="fresh" element={<FreshStock />} />
        <Route path="documents" element={<TradeDocuments key="documents" />} />
        <Route path="history" element={<Stock />} />
        <Route path="*" element={<Navigate to="/warehouse/items" replace />} />
      </Routes>
    </div>
  );
}

export default Warehouse;
