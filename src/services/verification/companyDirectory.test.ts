import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany';

describe('Company Directory Comprehensive Audit & Verification', () => {
  const extractedPath = path.resolve(__dirname, '../../../scripts/extracted_directory.json');
  const inventoryPath = path.resolve(__dirname, '../../data/canonicalCompanyInventory.json');

  const rawEntries: Array<{ section: string; category: string; name: string }> = JSON.parse(
    fs.readFileSync(extractedPath, 'utf8')
  );
  const canonicalCompanies: CanonicalCompanyRecord[] = JSON.parse(
    fs.readFileSync(inventoryPath, 'utf8')
  );

  it('preserves all 469 original directory entries without omission', () => {
    expect(rawEntries.length).toBe(469);

    // Build lookup set of all original names recorded across canonical records
    const accountedOriginalNames = new Set<string>();
    for (const company of canonicalCompanies) {
      for (const orig of company.originalNames) {
        accountedOriginalNames.add(orig.toLowerCase().trim());
      }
      accountedOriginalNames.add(company.canonicalName.toLowerCase().trim());
      for (const alias of company.aliases) {
        // Strip relationship note if present (e.g. "VMware / Broadcom (Acquired subsidiary)")
        const cleanAlias = alias.split('(')[0].trim().toLowerCase();
        accountedOriginalNames.add(cleanAlias);
      }
    }

    // Verify every single raw directory entry is present in the accounted set
    const missingEntries: string[] = [];
    for (const entry of rawEntries) {
      const entryName = entry.name.toLowerCase().trim();
      if (!accountedOriginalNames.has(entryName)) {
        missingEntries.push(`${entry.section}: ${entry.name}`);
      }
    }

    expect(missingEntries).toEqual([]);
  });

  it('represents exactly 452 unique canonical companies after genuine alias consolidation', () => {
    expect(canonicalCompanies.length).toBe(452);

    // Ensure distinct companies remain unmerged
    const companyNames = canonicalCompanies.map(c => c.canonicalName);
    const uniqueNames = new Set(companyNames);
    expect(uniqueNames.size).toBe(452);

    // Verify independent Tata businesses are not merged together
    const tataCompanies = canonicalCompanies.filter(c => c.canonicalName.startsWith('Tata'));
    expect(tataCompanies.length).toBeGreaterThanOrEqual(6);
    expect(companyNames).toContain('Tata Consultancy Services (TCS)');
    expect(companyNames).toContain('Tata Technologies');
    expect(companyNames).toContain('Tata Power');
    expect(companyNames).toContain('Tata Advanced Systems');
    expect(companyNames).toContain('Tata 1mg');
    expect(companyNames).toContain('Tata Digital');
    expect(companyNames).toContain('Tata Elxsi');

    // Verify other unmerged operating entities
    expect(companyNames).toContain('Jio Platforms');
    expect(companyNames).toContain('Reliance Retail');
    expect(companyNames).toContain('Siemens');
    expect(companyNames).toContain('Siemens Healthineers');
    expect(companyNames).toContain('Sony');
    expect(companyNames).toContain('Sony Interactive Entertainment');
    expect(companyNames).toContain('Zomato');
    expect(companyNames).toContain('Blinkit');
    expect(companyNames).toContain('Policybazaar');
    expect(companyNames).toContain('Paisabazaar');
    expect(companyNames).toContain('Ola');
    expect(companyNames).toContain('Ola Electric');
  });

  it('verifies that company verification is strictly decoupled from job scanning', () => {
    let companyVerifiedCount = 0;
    let automatedScanCount = 0;
    let manualLinkOnlyCount = 0;

    for (const company of canonicalCompanies) {
      // 1. Company verification status
      expect(['Company verified', 'Needs verification']).toContain(company.companyVerificationStatus);
      if (company.companyVerificationStatus === 'Company verified') {
        companyVerifiedCount++;
      }

      // 2. Careers verification status
      expect(['Careers page verified', 'Needs verification']).toContain(company.careersVerificationStatus);

      // 3. Scanning status
      expect(['Automated scanning enabled', 'Manual careers link only', 'Scan failed', 'Partial scan failure']).toContain(company.scanningStatus);
      if (['Automated scanning enabled', 'Scan failed', 'Partial scan failure'].includes(company.scanningStatus)) {
        automatedScanCount++;
      } else {
        manualLinkOnlyCount++;
      }

      // 4. Verification evidence must exist and be non-empty
      expect(company.verificationEvidence).toBeTruthy();
      expect(company.verificationEvidence.length).toBeGreaterThan(10);

      // 5. Official website must be a valid HTTPS/HTTP URL
      expect(company.officialWebsiteUrl).toMatch(/^https?:\/\//);
      expect(company.officialCareersUrl).toMatch(/^https?:\/\//);
    }

    expect(companyVerifiedCount).toBe(452); // All confirmed real organizations
    expect(automatedScanCount).toBe(102);   // 102 companies with operational API connectors (Greenhouse, SmartRecruiters, Workday, Ashby, Lever)
    expect(manualLinkOnlyCount).toBe(350);  // Remaining manual portal link companies (324 careers-link-only + 20 blocked + 5 endpoint-unavailable + 1 recheck = 350)
  });

  it('marks unverified careers pages transparently', () => {
    const unverifiedCareers = canonicalCompanies.filter(c => c.careersVerificationStatus === 'Needs verification');
    expect(unverifiedCareers.length).toBe(1);
    expect(unverifiedCareers[0].canonicalName).toBe('Aumovio');
    expect(unverifiedCareers[0].companyVerificationStatus).toBe('Company verified');
  });
});
