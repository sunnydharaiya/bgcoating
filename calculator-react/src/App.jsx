import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import DashboardPage from './pages/DashboardPage';
import CoatingCalculatorPage from './pages/CoatingCalculatorPage';
import SpecificationReadingPage from './pages/SpecificationReadingPage';
import CoatingProcedurePage from './pages/CoatingProcedurePage';
import UnitRateEstimationPage from './pages/UnitRateEstimationPage';
import ManpowerEstimationPage from './pages/ManpowerEstimationPage';
import BlasterQualificationPage from './pages/BlasterQualificationPage';
import PainterQualificationPage from './pages/PainterQualificationPage';
import TsaQualificationPage from './pages/TsaQualificationPage';
import InspectionReportingPage from './pages/InspectionReportingPage';
import AcademyLmsPage from './pages/AcademyLmsPage';
import ContractorManagementPage from './pages/ContractorManagementPage';
import KnowledgePage from './pages/KnowledgePage';
import SupportPage from './pages/SupportPage';
import SettingsPage from './pages/SettingsPage';
import LoginPage from './pages/LoginPage';
import AuthModal from './components/AuthModal';
import ErrorBoundary from './components/ErrorBoundary';
import { calculatorService } from './services/calculatorService';
import { specificationService } from './services/specificationService';
import { procedureService } from './services/procedureService';
import { unitRateService } from './services/unitRateService';
import { manpowerService } from './services/manpowerService';
import { blasterService } from './services/blasterService';
import { painterService } from './services/painterService';
import { tsaService } from './services/tsaService';
import { inspectionService } from './services/inspectionService';
import { contractorService } from './services/contractorService';
import { academyService } from './services/academyService';

// Context Providers
import { ToastProvider } from './context/ToastContext';
import { GuidelineProvider } from './context/GuidelineContext';

// Global Overlays
import ToastContainer from './components/ToastContainer';
import GuidelineDrawer from './components/GuidelineDrawer';
import HelpFaqDrawer from './components/HelpFaqDrawer';
import PlanUpgradeModal from './components/PlanUpgradeModal';

// Router Utilities
import { parseCurrentUrl, getUrlFor } from './utils/router';
import { fetchUserProfile, clearAuth } from './utils/api';
import { useVisitorTracker } from './utils/visitorTracker';

export default function App() {
  // Check auth state from localStorage
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return localStorage.getItem('bg_auth_logged_in') === 'true';
  });

  // Initialize state from current URL - open any dashboard or tool URL directly
  const initialRoute = parseCurrentUrl();
  const [activePage, setActivePageState] = useState(() => {
    if (initialRoute.page === 'login') return 'dashboard';
    return initialRoute.page;
  });
  const [activeSubTool, setActiveSubToolState] = useState(initialRoute.subTool);

  // Silent, zero-footprint visitor & dwell time tracking across all routes and tools
  useVisitorTracker(activePage, activeSubTool);

  // Auth modal state - starts open only if initial URL is /login or triggered manually
  const [authModalOpen, setAuthModalOpen] = useState(() => {
    return initialRoute.page === 'login';
  });
  const [isAuthCompulsory, setIsAuthCompulsory] = useState(false);

  // Listen for global auth modal open event
  useEffect(() => {
    const handleOpenAuth = (e) => {
      setIsAuthCompulsory(Boolean(e?.detail?.isCompulsory));
      setAuthModalOpen(true);
    };
    window.addEventListener('bg_open_auth_modal', handleOpenAuth);
    return () => window.removeEventListener('bg_open_auth_modal', handleOpenAuth);
  }, []);
  
  // Mobile Sidebar Drawer state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Listen for global mobile sidebar toggle events
  useEffect(() => {
    const handleToggle = () => setMobileSidebarOpen(prev => !prev);
    window.addEventListener('bg_toggle_sidebar', handleToggle);
    window.addEventListener('bg_toggle_mobile_sidebar', handleToggle);
    return () => {
      window.removeEventListener('bg_toggle_sidebar', handleToggle);
      window.removeEventListener('bg_toggle_mobile_sidebar', handleToggle);
    };
  }, []);

  // Global Modals State
  const [helpOpen, setHelpOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  // Synchronize browser history and state
  const navigate = useCallback((page, subTool = 'hub', replace = false) => {
    setActivePageState(page);
    setActiveSubToolState(subTool);
    
    const targetUrl = getUrlFor(page, subTool);
    if (window.location.pathname !== targetUrl) {
      if (replace) {
        window.history.replaceState({ page, subTool }, '', targetUrl);
      } else {
        window.history.pushState({ page, subTool }, '', targetUrl);
      }
    }
  }, []);

  const setActivePage = useCallback((page) => {
    navigate(page, 'hub');
  }, [navigate]);

  const setActiveSubTool = useCallback((toolId) => {
    setActiveSubToolState(toolId);
    const targetUrl = getUrlFor(activePage, toolId);
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({ page: activePage, subTool: toolId }, '', targetUrl);
    }
  }, [activePage]);

  // Auth Handlers
  const handleLoginSuccess = useCallback((userData) => {
    setIsLoggedIn(true);
    setAuthModalOpen(false);
    setIsAuthCompulsory(false);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('bg_guest_calc_start');
      sessionStorage.removeItem('bg_guest_timer_done');
    }
    calculatorService.syncGuestLogsAfterLogin().catch(() => {});
    specificationService.syncGuestSpecsAfterLogin().catch(() => {});
    procedureService.syncGuestProceduresAfterLogin().catch(() => {});
    unitRateService.syncGuestEstimatesAfterLogin().catch(() => {});
    manpowerService.syncGuestPlansAfterLogin().catch(() => {});
    blasterService.syncGuestReportsAfterLogin().catch(() => {});
    painterService.syncGuestReportsAfterLogin().catch(() => {});
    tsaService.syncGuestReportsAfterLogin().catch(() => {});
    inspectionService.syncGuestReportsAfterLogin().catch(() => {});
    contractorService.syncGuestWorkspaceAfterLogin().catch(() => {});
    academyService.syncGuestProgressAfterLogin().catch(() => {});
    if (activePage === 'login') {
      navigate('dashboard', 'hub');
    }
  }, [activePage, navigate]);

  const handleLogout = useCallback(() => {
    clearAuth();
    setIsLoggedIn(false);
    setIsAuthCompulsory(false);
    setAuthModalOpen(false);
  }, []);

  // Listen for global logout events
  useEffect(() => {
    const handleLogoutEvent = () => handleLogout();
    window.addEventListener('bg_logout', handleLogoutEvent);
    return () => window.removeEventListener('bg_logout', handleLogoutEvent);
  }, [handleLogout]);

  // Sync latest user profile and Pro permissions from backend
  useEffect(() => {
    if (localStorage.getItem('bg_auth_logged_in') === 'true') {
      fetchUserProfile().catch(() => {});
    }
  }, []);

  // Handle browser Back / Forward buttons without blocking unauthenticated users
  useEffect(() => {
    const handlePopState = () => {
      const { page, subTool } = parseCurrentUrl();
      const authStatus = localStorage.getItem('bg_auth_logged_in') === 'true';
      setIsLoggedIn(authStatus);
      if (page === 'login') {
        setActivePageState('dashboard');
        setAuthModalOpen(true);
      } else {
        setActivePageState(page);
      }
      setActiveSubToolState(subTool);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage key="dashboard" setActivePage={setActivePage} />;
      case 'coating-calculator':
      case 'calc':
        return (
          <CoatingCalculatorPage 
            key="coating-calculator-main"
            activeSubTool={activeSubTool} 
            setActiveSubTool={setActiveSubTool} 
          />
        );
      case 'specification-reading':
      case 'design':
        return (
          <SpecificationReadingPage 
            key={`spec-${activeSubTool}`}
            activeSubSection={activeSubTool}
            onNavigateSubSection={(subSec) => navigate('specification-reading', subSec)}
          />
        );
      case 'coating-procedure':
      case 'procedure':
        return (
          <CoatingProcedurePage 
            key={`proc-${activeSubTool}`}
            currentSubTool={activeSubTool}
            onNavigate={(page, subTool) => navigate(page, subTool)}
          />
        );
      case 'unit-rate-estimation':
      case 'cost-estimation':
        return (
          <UnitRateEstimationPage
            key="unitrate-main"
            currentSubTool={activeSubTool}
            onNavigate={(page, subTool) => navigate(page, subTool)}
          />
        );
      case 'manpower-estimation':
        return (
          <ManpowerEstimationPage 
            key={`manpower-${activeSubTool}`}
            activePage="manpower-estimation"
            currentSubTool={activeSubTool}
            onNavigate={(page, subTool) => navigate(page, subTool)}
          />
        );
      case 'blaster-qualification':
      case 'blaster':
        return (
          <BlasterQualificationPage 
            key={`blaster-${activeSubTool}`}
            currentSubTool={activeSubTool}
            onNavigate={(page, subTool) => navigate(page, subTool)}
          />
        );
      case 'painter-qualification':
      case 'painter':
      case 'spray-painter-qualification':
      case 'spray-painter':
        return (
          <PainterQualificationPage 
            key={`painter-${activeSubTool}`}
            currentSubTool={activeSubTool}
            onNavigate={(page, subTool) => navigate(page, subTool)}
          />
        );
      case 'tsa-qualification':
      case 'tsa':
        return (
          <TsaQualificationPage 
            key={`tsa-${activeSubTool}`}
            currentSubTool={activeSubTool}
            onNavigate={(page, subTool) => navigate(page, subTool)}
          />
        );
      case 'inspection-reporting':
      case 'qa-qc-inspection':
        return (
          <InspectionReportingPage 
            key={`inspection-${activeSubTool}`}
            currentSubTool={activeSubTool}
            activeSubTool={activeSubTool}
            onNavigate={(page, subTool) => navigate(page, subTool)}
          />
        );
      case 'academy-lms':
        return (
          <div className="max-w-md mx-auto py-20 px-4 text-center">
            <div className="w-14 h-14 rounded-2xl bg-slate-200 text-slate-500 flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl">🎓</span>
            </div>
            <h2 className="text-lg font-bold text-slate-800 mb-1">Training &amp; Certification</h2>
            <p className="text-xs text-slate-500 mb-6">
              This module is currently disabled.
            </p>
            <button
              onClick={() => setActivePage('dashboard')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs transition cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
        );
      case 'contractor-management':
      case 'contractor':
        return (
          <ContractorManagementPage 
            key={`contractor-${activeSubTool}`}
            currentSubTool={activeSubTool}
            onNavigate={(page, subTool) => navigate(page, subTool)}
          />
        );
      case 'knowledge':
        return <KnowledgePage key="knowledge" />;
      case 'support':
        return (
          <SupportPage 
            key="support"
            onSelectPage={(page, subTool) => {
              navigate(page, subTool || 'hub');
            }} 
          />
        );
      case 'settings':
        return <SettingsPage key="settings" />;
      case 'login':
        return (
          <LoginPage 
            key="login"
            onLoginSuccess={handleLoginSuccess}
            onSkipGuest={handleSkipGuest}
          />
        );
      default:
        return (
          <CoatingCalculatorPage 
            key="coating-calculator-default"
            activeSubTool={activeSubTool} 
            setActiveSubTool={setActiveSubTool} 
          />
        );
    }
  };

  return (
    <ToastProvider>
      <GuidelineProvider>
        <div className="flex min-h-screen w-full bg-slate-100 text-slate-900 antialiased font-sans md:pl-[264px]">
          
          {/* Responsive Collapsible Sidebar Rail */}
          <Sidebar 
            activePage={activePage} 
            setActivePage={setActivePage} 
            activeSubTool={activeSubTool} 
            setActiveSubTool={setActiveSubTool} 
            onNavigate={navigate}
            mobileSidebarOpen={mobileSidebarOpen}
            setMobileSidebarOpen={setMobileSidebarOpen}
            isLoggedIn={isLoggedIn}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onOpenHelp={() => setHelpOpen(true)}
          />

          {/* Main Workspace Shell */}
          <div className="flex-1 flex flex-col min-w-0 bg-[#F3F5F8] w-full">
            <Header 
              activePage={activePage} 
              activeSubTool={activeSubTool} 
              setActivePage={setActivePage}
              setActiveSubTool={setActiveSubTool}
              setMobileSidebarOpen={setMobileSidebarOpen}
              onOpenHelp={() => setHelpOpen(true)}
              onOpenUpgrade={() => setUpgradeOpen(true)}
              isLoggedIn={isLoggedIn}
              onOpenAuthModal={() => setAuthModalOpen(true)}
            />
            <main className="flex-1 w-full min-w-0 p-3 sm:p-4 md:p-6">
              <ErrorBoundary title="Page View" key={activePage} resetKey={`${activePage}-${activeSubTool}`}>
                {renderPage()}
              </ErrorBoundary>
            </main>
          </div>

          {/* Global Modals & Notifications */}
          <AuthModal 
            isOpen={authModalOpen} 
            isCompulsory={isAuthCompulsory}
            onClose={() => {
              if (!isAuthCompulsory) {
                setAuthModalOpen(false);
              }
            }} 
            onLoginSuccess={handleLoginSuccess} 
          />
          <GuidelineDrawer />
          <HelpFaqDrawer 
            isOpen={helpOpen} 
            onClose={() => setHelpOpen(false)} 
            onSelectPage={(page, subTool) => {
              setActivePage(page);
              if (subTool) setActiveSubTool(subTool);
            }} 
          />
          <PlanUpgradeModal 
            isOpen={upgradeOpen} 
            onClose={() => setUpgradeOpen(false)} 
          />

        </div>

        <ToastContainer />
      </GuidelineProvider>
    </ToastProvider>
  );
}
