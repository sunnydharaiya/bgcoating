// src/services/contractorService.js
import { getApiBaseUrl, getAuthToken, getStoredUser } from '../utils/api';
import { INITIAL_CONTRACTOR_STATE } from '../data/contractorDatabase';

const STORAGE_KEY = 'bg_contractor_state_v1';
const BASE_PATH = '/api/v1/modules/contractor-management';

function getHeaders() {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };
  const token = getAuthToken();
  if (token) {
    headers['Authorization'] = `Token ${token}`;
  }
  return headers;
}

function getCurrentOperatorUser() {
  const stored = getStoredUser();
  if (stored?.name) {
    const initials = stored.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(s => s[0].toUpperCase())
      .join('');
    return {
      name: stored.name,
      role: stored.role || 'Planner / Admin',
      avatar: initials || 'BG',
    };
  }
  return INITIAL_CONTRACTOR_STATE.user;
}

function formatSite(row) {
  return {
    id: row.site_code || String(row.id),
    dbId: row.id,
    site_code: row.site_code || '',
    name: row.name,
    city: row.city || '',
    status: row.status || 'Active',
  };
}

function formatProject(row) {
  return {
    id: row.project_code || String(row.id),
    dbId: row.id,
    project_code: row.project_code || '',
    code: row.code,
    name: row.name,
    client: row.client || '',
    site: row.site_name || '',
    status: row.status || 'Active',
    startDate: row.start_date || '',
    targetEndDate: row.target_end_date || '',
    totalArea: Number(row.total_area) || 0,
    completedPrep: Number(row.completed_prep) || 0,
    completedCoat: Number(row.completed_coat) || 0,
    activeDpr: Boolean(row.active_dpr),
  };
}

function formatEmployee(row) {
  return {
    id: row.emp_code || String(row.id),
    dbId: row.id,
    emp_code: row.emp_code || '',
    name: row.name,
    role: row.role || 'Blaster / Operator',
    site: row.site_name || '',
    dailyWage: Number(row.daily_wage) || 0,
    monthlyCtc: Number(row.monthly_ctc) || 0,
    status: row.status || 'Active',
    qualification: row.qualification || '',
  };
}

function formatAsset(row) {
  return {
    id: row.asset_code || String(row.id),
    dbId: row.id,
    asset_code: row.asset_code || '',
    name: row.name,
    category: row.category || '',
    serialNo: row.serial_no || '',
    site: row.site_name || '',
    status: row.status || 'Operational',
    lastService: row.last_service || '',
    nextService: row.next_service || '',
  };
}

function formatConsumable(row) {
  return {
    id: row.item_code || String(row.id),
    dbId: row.id,
    item_code: row.item_code || '',
    name: row.name,
    type: row.item_type || 'Abrasive',
    unit: row.unit || 'MT',
    currentStock: Number(row.current_stock) || 0,
    threshold: Number(row.threshold) || 10,
    site: row.site_name || '',
    status: row.status || 'Sufficient',
  };
}

function formatDailyLog(row) {
  return {
    id: row.log_code || String(row.id),
    dbId: row.id,
    log_code: row.log_code || '',
    date: row.log_date || '',
    action: row.action,
    details: row.details || '',
    site: row.site_name || '',
    type: row.log_type || 'progress',
    prepArea: Number(row.prep_area) || 0,
    coatArea: Number(row.coat_area) || 0,
    hours: Number(row.hours) || 0,
    manpower: Number(row.manpower) || 0,
  };
}

function formatStockTx(row) {
  return {
    id: row.tx_code || String(row.id),
    dbId: row.id,
    tx_code: row.tx_code || '',
    item: row.item_name,
    transactionType: row.transaction_type || 'Inward',
    quantity: Number(row.quantity) || 0,
    unit: row.unit || 'MT',
    site: row.site_name || '',
    note: row.note || '',
    date: row.date_label || '',
  };
}

class ContractorService {
  getLocalWorkspace() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...INITIAL_CONTRACTOR_STATE,
          ...parsed,
          user: getCurrentOperatorUser(),
        };
      }
    } catch (e) {
      console.warn('[ContractorService] Error reading local state:', e);
    }
    return {
      ...INITIAL_CONTRACTOR_STATE,
      user: getCurrentOperatorUser(),
    };
  }

  saveLocalWorkspace(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('[ContractorService] Error caching local state:', e);
    }
  }

  formatWorkspacePayload(data) {
    const formatted = {
      user: getCurrentOperatorUser(),
      sites: (data.sites || []).map(formatSite),
      projects: (data.projects || []).map(formatProject),
      workforce: (data.workforce || []).map(formatEmployee),
      assets: (data.assets || []).map(formatAsset),
      consumables: (data.consumables || []).map(formatConsumable),
      dailyLogs: (data.dailyLogs || []).map(formatDailyLog),
      stockTransactions: (data.stockTransactions || []).map(formatStockTx),
    };
    this.saveLocalWorkspace(formatted);
    return formatted;
  }

  async getWorkspace() {
    const baseUrl = getApiBaseUrl();
    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/workspace/`, {
        method: 'GET',
        headers: getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return this.formatWorkspacePayload(data);
      }
    } catch (err) {
      console.warn('[ContractorService] Network error loading workspace, using local cache:', err);
    }
    return this.getLocalWorkspace();
  }

  async createProject(newProj) {
    const baseUrl = getApiBaseUrl();
    const payload = {
      project_code: newProj.id || `PRJ-${String(Date.now()).slice(-4)}`,
      code: newProj.code,
      name: newProj.name,
      client: newProj.client || 'Client',
      site_name: newProj.site || '',
      status: newProj.status || 'Active',
      start_date: newProj.startDate || new Date().toISOString().slice(0, 10),
      target_end_date: newProj.targetEndDate || '',
      total_area: Number(newProj.totalArea) || 0,
      completed_prep: Number(newProj.completedPrep) || 0,
      completed_coat: Number(newProj.completedCoat) || 0,
      active_dpr: Boolean(newProj.activeDpr !== false),
    };
    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/projects/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return formatProject(await res.json());
      }
    } catch (err) {
      console.warn('[ContractorService] Network error creating project:', err);
    }
    return newProj;
  }

  async createEmployee(newEmp) {
    const baseUrl = getApiBaseUrl();
    const payload = {
      emp_code: newEmp.id || `EMP-${String(Date.now()).slice(-4)}`,
      name: newEmp.name,
      role: newEmp.role || 'Blaster / Operator',
      site_name: newEmp.site || '',
      daily_wage: Number(newEmp.dailyWage) || 0,
      monthly_ctc: Number(newEmp.monthlyCtc) || 0,
      status: newEmp.status || 'Active',
      qualification: newEmp.qualification || '',
    };
    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/workforce/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return formatEmployee(await res.json());
      }
    } catch (err) {
      console.warn('[ContractorService] Network error adding employee:', err);
    }
    return newEmp;
  }

  async createDailyProgress(newLog, stats = {}, matchedProject = null) {
    const baseUrl = getApiBaseUrl();
    const payload = {
      log_code: newLog.id || `LOG-${Date.now()}`,
      log_date: stats.date || newLog.date || new Date().toISOString().slice(0, 10),
      action: newLog.action || 'Daily progress logged',
      details: newLog.details || '',
      site_name: newLog.site || '',
      log_type: newLog.type || 'progress',
      project: matchedProject?.dbId || null,
      project_code: stats.projectId || matchedProject?.id || '',
      prep_area: Number(stats.prepArea) || 0,
      coat_area: Number(stats.coatArea) || 0,
      hours: Number(stats.hours) || 0,
      manpower: Number(stats.manpower) || 0,
      notes: stats.notes || '',
    };
    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/daily-logs/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return formatDailyLog(await res.json());
      }
    } catch (err) {
      console.warn('[ContractorService] Network error logging daily progress:', err);
    }
    return newLog;
  }

  async createStockTransaction(newTx, meta = {}) {
    const baseUrl = getApiBaseUrl();
    const payload = {
      tx_code: newTx.id || `TX-${Date.now()}`,
      item_name: meta.itemName || newTx.item || 'Consumable',
      transaction_type: meta.transactionType || 'Inward',
      quantity: Number(meta.quantity) || 0,
      unit: meta.unit || 'MT',
      client_ref: meta.clientRef || '',
      site_name: meta.siteName || '',
      note: newTx.note || '',
      date_label: newTx.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/stock-transactions/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return formatStockTx(await res.json());
      }
    } catch (err) {
      console.warn('[ContractorService] Network error saving stock transaction:', err);
    }
    return newTx;
  }

  async syncGuestWorkspaceAfterLogin() {
    const baseUrl = getApiBaseUrl();
    try {
      const local = this.getLocalWorkspace();
      const ids = {
        sites: (local.sites || []).map(x => x.dbId).filter(Boolean),
        projects: (local.projects || []).map(x => x.dbId).filter(Boolean),
        workforce: (local.workforce || []).map(x => x.dbId).filter(Boolean),
        assets: (local.assets || []).map(x => x.dbId).filter(Boolean),
        consumables: (local.consumables || []).map(x => x.dbId).filter(Boolean),
        dailyLogs: (local.dailyLogs || []).map(x => x.dbId).filter(Boolean),
        stockTransactions: (local.stockTransactions || []).map(x => x.dbId).filter(Boolean),
      };

      await fetch(`${baseUrl}${BASE_PATH}/workspace/claim-guest-data/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ids }),
      });

      return await this.getWorkspace();
    } catch (err) {
      console.warn('[ContractorService] Error syncing guest contractor workspace:', err);
    }
  }
}

export const contractorService = new ContractorService();
export default contractorService;
