// src/pages/ContractorManagementPage.jsx
import React, { useState, useEffect } from 'react';
import { useToast } from '../context/ToastContext';
import { calcContractorKPIs } from '../data/contractorDatabase';
import { contractorService } from '../services/contractorService';

// Subcomponents
import ContractorHub from '../tools/contractor/ContractorHub';
import ContractorDailyProgressModal from '../tools/contractor/ContractorDailyProgressModal';
import ContractorStockModal from '../tools/contractor/ContractorStockModal';
import ContractorEmployeeModal from '../tools/contractor/ContractorEmployeeModal';
import ContractorProjectModal from '../tools/contractor/ContractorProjectModal';
import ContractorMasterDataView from '../tools/contractor/ContractorMasterDataView';
import ContractorAnalyticsView from '../tools/contractor/ContractorAnalyticsView';

export default function ContractorManagementPage({
  currentSubTool = 'hub',
  onNavigate
}) {
  const { addToast } = useToast();

  // Master State with LocalStorage Caching + Backend Workspace Hydration
  const [state, setState] = useState(() => contractorService.getLocalWorkspace());

  // Modal open states
  const [dailyProgressModalOpen, setDailyProgressModalOpen] = useState(false);
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);

  // Hydrate live contractor workspace from Django backend and re-sync on login
  useEffect(() => {
    const loadWorkspace = async () => {
      try {
        const workspace = await contractorService.getWorkspace();
        if (workspace) {
          setState(workspace);
        }
      } catch (err) {
        console.error('Error hydrating contractor workspace:', err);
      }
    };

    loadWorkspace();
    window.addEventListener('bg_user_updated', loadWorkspace);
    return () => window.removeEventListener('bg_user_updated', loadWorkspace);
  }, []);

  // Cache local snapshot whenever state changes
  useEffect(() => {
    contractorService.saveLocalWorkspace(state);
  }, [state]);

  // Sync sub-tool navigation triggers
  useEffect(() => {
    if (currentSubTool === 'daily-progress') {
      setDailyProgressModalOpen(true);
    } else if (currentSubTool === 'stock-update') {
      setStockModalOpen(true);
    } else if (currentSubTool === 'add-employee') {
      setEmployeeModalOpen(true);
    } else if (currentSubTool === 'create-project') {
      setProjectModalOpen(true);
    }
  }, [currentSubTool]);

  // KPIs
  const kpis = calcContractorKPIs(state);

  // Handlers
  const handleSaveDailyProgress = async (newLog, stats) => {
    const matchedProject = (state.projects || []).find(
      p => p.id === stats?.projectId || p.code === stats?.projectId
    );
    const savedLog = await contractorService.createDailyProgress(newLog, stats, matchedProject);
    setState(prev => ({
      ...prev,
      projects: (prev.projects || []).map(p => {
        if (!matchedProject || p.id !== matchedProject.id) return p;
        return {
          ...p,
          completedPrep: (Number(p.completedPrep) || 0) + (Number(stats?.prepArea) || 0),
          completedCoat: (Number(p.completedCoat) || 0) + (Number(stats?.coatArea) || 0),
        };
      }),
      dailyLogs: [savedLog, ...(prev.dailyLogs || [])]
    }));
    addToast('Daily Progress Logged', `Recorded ${stats.coatArea} m² coating output.`, 'success');
  };

  const handleSaveStock = async (newTx, newLog, meta = {}) => {
    const savedTx = await contractorService.createStockTransaction(newTx, meta);
    setState(prev => {
      const updatedConsumables = (prev.consumables || []).map(item => {
        const matchesName =
          String(item.name || '').toLowerCase() === String(meta.itemName || newTx.item || '').toLowerCase();
        const matchesSite =
          !meta.siteName || !item.site || String(item.site).toLowerCase() === String(meta.siteName).toLowerCase();
        if (!matchesName || !matchesSite) return item;
        const qty = Number(meta.quantity) || 0;
        const delta = (meta.transactionType || 'Inward') === 'Outward' ? -qty : qty;
        const nextStock = Math.max(0, (Number(item.currentStock) || 0) + delta);
        const threshold = Number(item.threshold) || 10;
        let nextStatus = 'Sufficient';
        if (nextStock <= 0) nextStatus = 'Out of Stock';
        else if (nextStock <= threshold * 0.5) nextStatus = 'Critical Low';
        else if (nextStock <= threshold) nextStatus = 'Low Stock';
        return { ...item, currentStock: nextStock, status: nextStatus };
      });
      return {
        ...prev,
        consumables: updatedConsumables,
        stockTransactions: [savedTx, ...(prev.stockTransactions || [])],
        dailyLogs: [newLog, ...(prev.dailyLogs || [])]
      };
    });
    addToast('Stock Updated', `Stock transaction saved: ${savedTx.item}`, 'success');
  };

  const handleSaveEmployee = async (newEmp) => {
    const savedEmp = await contractorService.createEmployee(newEmp);
    setState(prev => ({
      ...prev,
      workforce: [savedEmp, ...(prev.workforce || [])]
    }));
    addToast('Employee Registered', `Added ${savedEmp.name} (${savedEmp.role}) to workforce.`, 'success');
  };

  const handleSaveProject = async (newProj) => {
    const savedProj = await contractorService.createProject(newProj);
    setState(prev => ({
      ...prev,
      projects: [savedProj, ...(prev.projects || [])]
    }));
    addToast('Project Created', `Initiated project ${savedProj.code} - ${savedProj.name}.`, 'success');
  };

  const navigateSub = (subToolId) => {
    if (onNavigate) {
      onNavigate('contractor-management', subToolId);
    }
  };

  // Render view depending on subtool
  const renderContent = () => {
    switch (currentSubTool) {
      case 'master-data':
      case 'master':
        return (
          <ContractorMasterDataView
            state={state}
            onOpenCreateProject={() => setProjectModalOpen(true)}
            onOpenAddEmployee={() => setEmployeeModalOpen(true)}
            onOpenStockUpdate={() => setStockModalOpen(true)}
          />
        );

      case 'executive-dashboard':
        return (
          <ContractorAnalyticsView
            state={state}
            kpis={kpis}
            initialTab="executive"
          />
        );

      case 'daily-dashboard':
        return (
          <ContractorAnalyticsView
            state={state}
            kpis={kpis}
            initialTab="daily"
          />
        );

      case 'stock-dashboard':
        return (
          <ContractorAnalyticsView
            state={state}
            kpis={kpis}
            initialTab="stock"
          />
        );

      case 'hub':
      default:
        return (
          <ContractorHub
            state={state}
            kpis={kpis}
            onOpenDailyProgress={() => setDailyProgressModalOpen(true)}
            onOpenStockUpdate={() => setStockModalOpen(true)}
            onOpenAddEmployee={() => setEmployeeModalOpen(true)}
            onOpenCreateProject={() => setProjectModalOpen(true)}
            onNavigateSection={navigateSub}
          />
        );
    }
  };

  return (
    <div className="w-full">
      {renderContent()}

      {/* Quick Action Modals */}
      <ContractorDailyProgressModal
        isOpen={dailyProgressModalOpen}
        onClose={() => setDailyProgressModalOpen(false)}
        projects={state.projects}
        sites={state.sites}
        onSave={handleSaveDailyProgress}
      />

      <ContractorStockModal
        isOpen={stockModalOpen}
        onClose={() => setStockModalOpen(false)}
        consumables={state.consumables}
        sites={state.sites}
        onSave={handleSaveStock}
      />

      <ContractorEmployeeModal
        isOpen={employeeModalOpen}
        onClose={() => setEmployeeModalOpen(false)}
        sites={state.sites}
        onSave={handleSaveEmployee}
      />

      <ContractorProjectModal
        isOpen={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        sites={state.sites}
        onSave={handleSaveProject}
      />
    </div>
  );
}
