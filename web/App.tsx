import { HashRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { lazy } from 'react';
import MainLayout from './layout/MainLayout';
import AdminGate from './auth/AdminGate';
import EnglishOnly from './components/EnglishOnly';
import SignInGate from './auth/SignInGate';

// Each page is loaded when first opened (MainLayout shows "Loading..." meanwhile),
// so opening one page doesn't download the others, /tele included.
const BomsPage = lazy(() => import('./pages/boms/BomsPage'));
const BomDetailsPage = lazy(() => import('./pages/bom/BomDetailsPage'));
const WorkOrderAddress = lazy(() => import('./pages/workOrder/WorkOrderAddress'));
const PartsSearchPage = lazy(() => import('./pages/parts/searchParts/SearchPartsPage'));
const WorkOrdersPage = lazy(() => import('./pages/workOrders/WorkOrderPage'));
const TelemetryPage = lazy(() => import('./pages/admin/telemetry/TelemetryPage'));
const WhatsNewPage = lazy(() => import('./pages/info/whatsNew/WhatsNewPage'));
const ExtensionNotesPage = lazy(() => import('./pages/info/whatsNew/ExtensionNotesPage'));
const OrphansPage = lazy(() => import('./pages/admin/orphans/OrphansPage'));
const HealthPage = lazy(() => import('./pages/admin/health/HealthPage'));
const AdminPage = lazy(() => import('./pages/admin/admin/AdminPage'));
const ServerPage = lazy(() => import('./pages/admin/server/ServerPage'));
const ProductionPage = lazy(() => import('./pages/parts/production/ProductionPage'));
const FilesPage = lazy(() => import('./pages/parts/files/FilesPage'));
const ActivityPage = lazy(() => import('./pages/admin/activity/ActivityPage'));
const RevisionsPage = lazy(() => import('./pages/parts/revisions/RevisionsPage'));
const StalePage = lazy(() => import('./pages/admin/stale/StalePage'));
const DeletesPage = lazy(() => import('./pages/admin/deletes/DeletesPage'));
const ChangeLogPage = lazy(() => import('./pages/info/changeLog/ChangeLogPage'));
const AssemblyTreePage = lazy(() => import('./pages/bom/AssemblyTreePage'));
const TutorialsPage = lazy(() => import('./pages/info/tutorials/TutorialsPage'));
// Development only: every error text, for review (not in the production build).
const ErrorTextsPage = import.meta.env.DEV ? lazy(() => import('./pages/dev/errors/ErrorTextsPage')) : null;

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
// #/workOrder/<number> (or an old id): WorkOrderAddress finds it, and keys the page by the
// work order's id, so the move from an old id address to the number doesn't reload it.
function WorkOrderRoute() {
  return <WorkOrderAddress />;
}

// The assembly BOM itself lives in the Chrome extension (extension/; the panel is extension/panel);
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
          <Route path="/admin" element={<EnglishOnly><AdminPage /></EnglishOnly>} />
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
          <Route path="/tutorials" element={<SignInGate what="the tutorials"><TutorialsPage /></SignInGate>} />
          {ErrorTextsPage && <Route path="/dev/errors" element={<ErrorTextsPage />} />}
          <Route path="/whatsnew/extension" element={<ExtensionNotesPage />} />
          {/* A mistyped address goes to Home, and the address bar says so. */}
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
