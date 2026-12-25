import { Routes, Route } from "react-router-dom";
import Layout from "./components/layout/layout";
import Home from "./pages/Home";
import Search from "./pages/Search";
import PharmacyPage from "./pages/PharmacyPage";
import RegisterPharmacy from "./pages/RegisterPharmacy";
import ManageProfile from "./pages/ManageProfile";
import ManageInventory from "./pages/ManageInventory";
import InventoryLogs from "./pages/InventoryLogs";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import ManageCatalog from "./pages/ManageCatalog";
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/search" element={<Search />} />
        <Route path="/pharmacies/:id" element={<PharmacyPage />} />
        <Route path="/register-pharmacy" element={<RegisterPharmacy />} />
        <Route path="/manage/profile" element={<ManageProfile />} />
        <Route path="/manage/inventory" element={<ManageInventory />} />
        <Route path="/manage/logs" element={<InventoryLogs />} />
        <Route path="/login" element={<Login />} />
        <Route path="/manage/catalog" element={<ManageCatalog />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}