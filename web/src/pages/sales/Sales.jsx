import { Navigate, Route, Routes } from 'react-router-dom';
import SectionTabs from '../../components/SectionTabs';
import { sectionById } from '../../components/sections';
import Orders from './Orders';
import TradeDocuments from '../warehouse/TradeDocuments';

const { tabs } = sectionById('sales');

function Sales() {
  return (
    <div className="flex flex-col gap-5">
      <SectionTabs label="การขาย" tabs={tabs} />
      <Routes>
        <Route path="orders" element={<Orders />} />
        <Route path="list" element={<TradeDocuments key="sales" salesOnly />} />
        <Route path="*" element={<Navigate to="/sales/orders" replace />} />
      </Routes>
    </div>
  );
}

export default Sales;
