import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./index.css";
import { WalletProvider } from "./lib/wallet";
import { DataProvider } from "./lib/data";
import Layout, { RoleGate } from "./components/Layout";
import Home from "./pages/Home";
import Regulator from "./pages/Regulator";
import Manufacturer from "./pages/Manufacturer";
import Distributor from "./pages/Distributor";
import Pharmacy from "./pages/Pharmacy";
import Verify from "./pages/Verify";
import Scan from "./pages/Scan";
import BatchHistory from "./pages/BatchHistory";
import Labels from "./pages/Labels";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <WalletProvider>
      <DataProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="regulator" element={<RoleGate allowed="regulator"><Regulator /></RoleGate>} />
              <Route path="manufacturer" element={<RoleGate allowed="manufacturer"><Manufacturer /></RoleGate>} />
              <Route path="distributor" element={<RoleGate allowed="distributor"><Distributor /></RoleGate>} />
              <Route path="pharmacy" element={<RoleGate allowed="pharmacy"><Pharmacy /></RoleGate>} />
              <Route path="scan" element={<Scan />} />
              <Route path="verify/:batchId/:serial" element={<Verify />} />
              <Route path="batch/:id" element={<BatchHistory />} />
              <Route path="labels/:id" element={<Labels />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </DataProvider>
    </WalletProvider>
  </React.StrictMode>
);
