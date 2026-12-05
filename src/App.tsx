import { HashRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { lazy } from 'react';
import MainLayout from './website/layout/MainLayout';
import AdminGate from './website/auth/AdminGate';
import SignInGate from './website/auth/SignInGate';

// Each page is loaded when first opened (MainLayout shows "Loading..." meanwhile),
// so opening one page doesn't download the others, /tele included.
const BomsPage = lazy(() => import('./website/pages/boms/BomsPage'));
const BomDetailsPage = lazy(() => import('./website/pages/bom/BomDetailsPage'));
const WorkOrderDetailsPage = lazy(() => import('./website/pages/workOrder/WorkOrderDetailsPage'));
const PartsSearchPage = lazy(() => import('./website/pages/parts/searchParts/SearchPartsPage'));
const WorkOrdersPage = lazy(() => import('./website/pages/workOrders/WorkOrderPage'));
const TelemetryPage = lazy(() => import('./website/pages/admin/telemetry/TelemetryPage'));
const WhatsNewPage = lazy(() => import('./website/pages/info/whatsNew/WhatsNewPage'));
const OrphansPage = lazy(() => import('./website/pages/admin/orphans/OrphansPage'));
const HealthPage = lazy(() => import('./website/pages/admin/health/HealthPage'));
const AdminPage = lazy(() => import('./website/pages/admin/admin/AdminPage'));
const ServerPage = lazy(() => import('./website/pages/admin/server/ServerPage'));
const ProductionPage = lazy(() => import('./website/pages/parts/production/ProductionPage'));
const FilesPage = lazy(() => import('./website/pages/parts/files/FilesPage'));
const ActivityPage = lazy(() => import('./website/pages/admin/activity/ActivityPage'));
const RevisionsPage = lazy(() => import('./website/pages/parts/revisions/RevisionsPage'));
const StalePage = lazy(() => import('./website/pages/admin/stale/StalePage'));
const DeletesPage = lazy(() => import('./website/pages/admin/deletes/DeletesPage'));
const ChangeLogPage = lazy(() => import('./website/pages/info/changeLog/ChangeLogPage'));
const AssemblyTreePage = lazy(() => import('./website/pages/bom/AssemblyTreePage'));

// A new id in the address is a new page (key): nothing of the previous BOM or
// work order stays in its state, so the pages don't reset it by hand.
function BomRoute() {
  const { bomId } = useParams();
  return <BomDetailsPage key={bomId} />;
}
function AssemblyTreeRoute() {
  const { bomId } = useParams();
  return <AssemblyTreePage key={bomId} />;
}
function WorkOrderRoute() {
  const { workOrderID } = useParams();
  return <WorkOrderDetailsPage key={workOrderID} />;
}

// The assembly BOM itself lives in the Chrome extension (src/extension);
// the website shows what has been published to the database.
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<BomsPage />} />
          <Route path="/home" element={<BomsPage />} />
          <Route path="/bom/:bomId" element={<BomRoute />} />
          {/* The BOM as an assembly tree diagram (read-only, signed out too); the BOM page links here. */}
          <Route path="/bom/:bomId/tree" element={<AssemblyTreeRoute />} />
          {/* Work orders: signed-in team members only (a sign-in card otherwise). */}
          <Route path="/workorders" element={<SignInGate what="work orders"><WorkOrdersPage /></SignInGate>} />
          <Route path="/workOrder/:workOrderID" element={<SignInGate what="work orders"><WorkOrderRoute /></SignInGate>} />
          {/* Same page in two modes; the keys keep their search boxes separate. */}
          <Route path="/partSearch" element={<PartsSearchPage key="made" />} />
          <Route path="/standardParts" element={<PartsSearchPage key="standard" standard />} />
          {/* Onshape footprint - unlisted on purpose (not in the sidebar). */}
          <Route path="/tele" element={<AdminGate needsSecret><TelemetryPage /></AdminGate>} />
          {/* Parts no assembly uses, with Delete (admin) - unlisted too. */}
          <Route path="/orphans" element={<AdminGate needsSecret><OrphansPage /></AdminGate>} />
          {/* Data health: problems in the saved parts and BOMs - unlisted too. */}
          <Route path="/health" element={<SignInGate what="the data health page"><HealthPage /></SignInGate>} />
          {/* Unlocks the admin pages in this browser's sidebar - unlisted until then. */}
          <Route path="/admin" element={<AdminPage />} />
          {/* Admin pages (sidebar's ADMIN section); their data needs the admin secret. */}
          <Route path="/server" element={<AdminGate needsSecret><ServerPage /></AdminGate>} />
          <Route path="/production" element={<AdminGate needsSecret><ProductionPage /></AdminGate>} />
          <Route path="/files" element={<AdminGate needsSecret><FilesPage /></AdminGate>} />
          <Route path="/activity" element={<AdminGate needsSecret><ActivityPage /></AdminGate>} />
          <Route path="/revisions" element={<AdminGate needsSecret><RevisionsPage /></AdminGate>} />
          <Route path="/stale" element={<AdminGate needsSecret><StalePage /></AdminGate>} />
          <Route path="/deletes" element={<AdminGate needsSecret><DeletesPage /></AdminGate>} />
          <Route path="/changes" element={<AdminGate needsSecret><ChangeLogPage /></AdminGate>} />
          <Route path="/whatsnew" element={<WhatsNewPage />} />
          {/* A mistyped address goes to Home, and the address bar says so. */}
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
