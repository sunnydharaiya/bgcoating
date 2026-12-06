// src/services/tsaService.js
import BaseApiService from './baseApiService';
import { getStoredUser } from '../utils/api';

class TsaService extends BaseApiService {
  constructor() {
    super('/api/v1/modules/tsa-qualification/records', 'bgcoating.tsa.reports.v1');
    this.draftKey = 'bg_tsa_draft';
  }

  /**
   * Normalize frontend TSA operator qualification state to backend schema.
   */
  normalizePayload(report, status = 'Draft', metrics = {}) {
    const data = report.data || report;

    const rep_no = report['f-rep-no'] || report.repNo || data['f-rep-no'] || data.repNo || report.rep_no || 'TSA-QR-DRAFT';
    const operator_name = report['f-name'] || report.name || report.operatorName || data['f-name'] || data.name || report.operator_name || '';
    const category = report['f-category'] || report.category || data['f-category'] || data.category || 'TSA Operator';
    const civil_id = report['f-civil'] || report.civil || report.civilId || data['f-civil'] || data.civilId || report.civil_id || '';
    const project_name = report['f-proj'] || report.proj || report.projectName || data['f-proj'] || data.proj || report.project_name || '';
    const proj_no = report['f-proj-no'] || report.projNo || data['f-proj-no'] || data.projNo || '';
    const client = report['f-client'] || report.client || data['f-client'] || '';
    const contractor = report['f-contractor'] || report.contractor || data['f-contractor'] || '';
    const location = report['f-location'] || report.location || data['f-location'] || '';
    const qualification_card_no = report['f-qual-card'] || report.qualificationCardNo || data['f-qual-card'] || data.qualificationCardNo || '';
    const qualification_date = report['f-qual-date'] || report.qualificationDate || data['f-qual-date'] || null;
    const next_assessment_date = report['f-next-date'] || report.nextAssessmentDate || data['f-next-date'] || null;

    const overall_score = parseFloat(report.overall ?? metrics.overall ?? data.overall ?? report.overallScore ?? 0) || 0.0;
    const verdict = report.verdict || metrics.verdict || data.verdict || 'PENDING';
    const rep_status = status || report.status || data.status || data['f-status'] || 'Draft';
    const revision = report.repRev || data.repRev || report.revision || data['f-rev'] || 'R0';

    return {
      rep_no,
      operator_name,
      category,
      civil_id,
      project_name,
      proj_no,
      client,
      contractor,
      location,
      qualification_card_no,
      qualification_date: qualification_date || undefined,
      next_assessment_date: next_assessment_date || undefined,
      overall_score,
      verdict,
      status: rep_status,
      revision,
      data,
      notes: report.notes || '',
    };
  }

  /**
   * Normalize backend TSA record into frontend register format.
   */
  formatRecord(record) {
    if (!record) return null;
    const data = record.data || {};
    const indianDateStr = record.created_at
      ? record.created_at.split(' ')[0]
      : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

    return {
      ...data,
      id: record.id,
      repNo: record.rep_no || data['f-rep-no'] || data.repNo || '',
      name: record.operator_name || data['f-name'] || data.name || '',
      operatorName: record.operator_name || data['f-name'] || data.name || '',
      category: record.category || data['f-category'] || data.category || 'TSA Operator',
      civil: record.civil_id || data['f-civil'] || data.civil || '',
      civilId: record.civil_id || data['f-civil'] || data.civilId || '',
      proj: record.project_name || data['f-proj'] || data.proj || '',
      projNo: record.proj_no || data['f-proj-no'] || data.projNo || '',
      projectName: record.project_name || data['f-proj'] || data.projectName || '',
      client: record.client || data['f-client'] || data.client || '',
      contractor: record.contractor || data['f-contractor'] || data.contractor || '',
      location: record.location || data['f-location'] || data.location || '',
      qualificationCardNo: record.qualification_card_no || data['f-qual-card'] || data.qualificationCardNo || '',
      qualificationDate: record.qualification_date || data['f-qual-date'] || data.qualificationDate || '',
      nextAssessmentDate: record.next_assessment_date || data['f-next-date'] || data.nextAssessmentDate || '',
      overall: parseFloat(record.overall_score ?? data.overall ?? 0) || 0,
      overallScore: parseFloat(record.overall_score ?? data.overall ?? 0) || 0,
      verdict: record.verdict || data.verdict || 'PENDING',
      status: record.status || data.status || 'Draft',
      repRev: record.revision || data.repRev || 'R0',
      preparedBy: data['sig2-name'] || data.preparedBy || getStoredUser()?.name || 'QA/QC Inspector',
      date: indianDateStr,
      savedAt: record.updated_at || record.created_at || new Date().toISOString(),
      data,
      created_at: record.created_at,
      updated_at: record.updated_at,
    };
  }

  async getReports(params = {}) {
    const list = await this.list(params);
    return list.map(item => this.formatRecord(item));
  }

  async saveReport(report, status = 'Draft', metrics = {}) {
    const payload = this.normalizePayload(report, status, metrics);
    let saved = null;
    if (report.id && (typeof report.id === 'number' || /^\d+$/.test(String(report.id)))) {
      saved = await this.update(report.id, payload);
    } else {
      saved = await this.create(payload);
    }
    return this.formatRecord(saved);
  }

  async deleteReport(id) {
    return await this.delete(id);
  }

  async getDraft() {
    const url = `${this.baseUrl}${this.endpoint}/draft/`;
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const remoteDraft = await res.json();
        if (remoteDraft && remoteDraft.data && Object.keys(remoteDraft.data).length > 0) {
          localStorage.setItem(this.draftKey, JSON.stringify(remoteDraft.data));
          return remoteDraft.data;
        }
      }
    } catch (err) {
      console.warn('[TsaService] Network error fetching draft, using local storage:', err);
    }

    try {
      const local = localStorage.getItem(this.draftKey);
      return local ? JSON.parse(local) : null;
    } catch {
      return null;
    }
  }

  async saveDraft(draftData, metrics = {}) {
    if (!draftData) return null;

    try {
      localStorage.setItem(this.draftKey, JSON.stringify(draftData));
    } catch (e) {
      console.warn('[TsaService] LocalStorage draft save failed:', e);
    }

    const payload = this.normalizePayload(draftData, 'Draft', metrics);
    payload.is_active_draft = true;

    const url = `${this.baseUrl}${this.endpoint}/draft/`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('[TsaService] Network error saving draft to server:', err);
    }
    return null;
  }

  async clearDraft() {
    try {
      localStorage.removeItem(this.draftKey);
    } catch (e) {
      console.warn('[TsaService] Error clearing local draft:', e);
    }

    const url = `${this.baseUrl}${this.endpoint}/draft/`;
    try {
      await fetch(url, {
        method: 'DELETE',
        headers: this.getHeaders(),
      });
    } catch (err) {
      console.warn('[TsaService] Error clearing server draft:', err);
    }
  }

  async claimGuestReports(reportIds = []) {
    const url = `${this.baseUrl}${this.endpoint}/claim-guest-reports/`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ report_ids: reportIds }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('[TsaService] Error claiming guest reports:', err);
    }
    return null;
  }

  async syncGuestReportsAfterLogin() {
    try {
      const localReports = this.getLocalItems();
      const localOnly = localReports.filter(r => String(r.id || '').startsWith('local_'));
      const numericIds = localReports
        .map(r => r.id)
        .filter(id => typeof id === 'number' || (typeof id === 'string' && /^\d+$/.test(id)));

      for (const rep of localOnly) {
        try {
          await this.create(this.normalizePayload(rep, rep.status || 'Draft'));
        } catch (e) {}
      }

      await this.claimGuestReports(numericIds);

      const localDraft = localStorage.getItem(this.draftKey);
      if (localDraft) {
        try {
          const draftObj = JSON.parse(localDraft);
          await this.saveDraft(draftObj);
        } catch (e) {
          console.warn('[TsaService] Error re-syncing local draft on login:', e);
        }
      }

      return await this.getReports();
    } catch (err) {
      console.warn('[TsaService] Error during syncGuestReportsAfterLogin:', err);
    }
  }
}

export const tsaService = new TsaService();
export default tsaService;
