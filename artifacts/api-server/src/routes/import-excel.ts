import { Router } from "express";
import * as fs from "fs";
import * as path from "path";
import * as XLSX from "xlsx";
import { db, candidatesTable, specialitiesTable, candidatePreferencesTable, documentsTable, programsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/auth";

const router: Router = Router();

// Excel serial date → JS Date string (YYYY-MM-DD)
function excelDateToString(v: unknown): string | null {
  if (!v) return null;
  if (typeof v === "string") {
    const s = v.trim();
    if (s.length > 0) return s;
    return null;
  }
  if (typeof v === "number") {
    // Excel epoch is Dec 30, 1899
    const ms = (v - 25569) * 86400000;
    const d = new Date(ms);
    if (isNaN(d.getTime())) return null;
    return d.toISOString().split("T")[0] ?? null;
  }
  return null;
}

// Normalise a name (trim, title-case prefix "Dr")
function normName(s: string): string {
  return s.trim().replace(/^dr\.?\s+/i, "Dr. ");
}

// Map Excel specialization label → canonical name used in DB
const SPEC_ALIAS: Record<string, string> = {
  "iol": "IOL Fellowship",
  "cornea": "Cornea",
  "glaucoma": "Glaucoma",
  "oculoplasty": "Oculoplasty",
  "pediatric ophthalmology": "Pediatric Ophthalmology",
  "phaco refractive": "Phaco Refractive",
  "medical retina": "Medical Retina",
  "vitreo retina": "Vitreo Retina",
};

// Column indices in the Excel
const COL = {
  TIMESTAMP: 0,
  SPECIALIZATION: 1,
  CORNEA_CENTER: 2,
  GLAUCOMA_CENTER: 3,
  IOL_CENTER: 4,
  OCULOPLASTY_CENTER: 5,
  PEDIATRIC_CENTER: 6,
  PHACO_CENTER: 7,
  MEDICAL_RETINA_CENTER: 8,
  VITREO_RETINA_CENTER: 9,
  FULL_NAME: 13,
  ADDRESS: 14,
  PHONE: 16,
  EMAIL: 17,
  DOB: 18,
  MARITAL_STATUS: 19,
  QUALIFICATION: 26,
  DO_QUAL: 27,
  MS_QUAL: 28,
  DNB_QUAL: 29,
  REG_NUMBER: 34,
  PUBLICATIONS: 63,
  LOR1_LINK: 65,
  LOR1_NAME: 66,
  LOR2_LINK: 69,
  LOR2_NAME: 70,
  OTHER_INFO: 73,
  PAYMENT_LINK: 75,
  PHOTO_LINK: 76,
};

// Spec name → which center column to read
const SPEC_CENTER_COL: Record<string, number> = {
  "Cornea": COL.CORNEA_CENTER,
  "Glaucoma": COL.GLAUCOMA_CENTER,
  "IOL Fellowship": COL.IOL_CENTER,
  "Oculoplasty": COL.OCULOPLASTY_CENTER,
  "Pediatric Ophthalmology": COL.PEDIATRIC_CENTER,
  "Phaco Refractive": COL.PHACO_CENTER,
  "Medical Retina": COL.MEDICAL_RETINA_CENTER,
  "Vitreo Retina": COL.VITREO_RETINA_CENTER,
};

function cell(row: unknown[], col: number): string {
  const v = row[col];
  if (v == null) return "";
  return String(v).trim();
}

router.post("/import/excel", requireAuth, requireRole("super_admin", "central_exam_coordinator"), async (_req, res) => {
  try {
    const xlsxPath = path.resolve(
      process.cwd(),
      "../../attached_assets/Fellowship_Application_form_-_Jan_2026_(Responses)_1777703761557.xlsx",
    );

    if (!fs.existsSync(xlsxPath)) {
      res.status(404).json({ error: "Excel file not found at " + xlsxPath });
      return;
    }

    const wb = XLSX.readFile(xlsxPath);
    const ws = wb.Sheets[wb.SheetNames[0]!];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 }) as unknown[][];
    const dataRows = rows.slice(1).filter((r: unknown[]) => r[COL.FULL_NAME] && r[COL.EMAIL]);

    // --- Step 1: Ensure all specialities exist in DB ---
    const [program] = await db.select().from(programsTable).limit(1);
    if (!program) { res.status(500).json({ error: "No program found in DB" }); return; }

    // All unique spec names from this Excel
    const excelSpecNames = Object.values(SPEC_ALIAS);
    const existingSpecs = await db.select().from(specialitiesTable);

    const specNameToId: Record<string, number> = {};
    for (const sp of existingSpecs) {
      specNameToId[sp.name.toLowerCase()] = sp.id;
    }

    // Insert any missing specialities
    for (const specName of excelSpecNames) {
      if (!specNameToId[specName.toLowerCase()]) {
        const code = specName.replace(/[^A-Z]/gi, "").toUpperCase().slice(0, 4);
        const [inserted] = await db.insert(specialitiesTable).values({
          programId: program.id,
          name: specName,
          code,
          seats: 0,
        }).returning();
        if (inserted) specNameToId[specName.toLowerCase()] = inserted.id;
      }
    }

    // --- Step 2: Group rows by email (dedup) ---
    type RowGroup = {
      latestTs: number;
      masterRow: unknown[];
      specializations: { specName: string; centerPreference: string }[];
      lor1Link: string; lor1Name: string;
      lor2Link: string; lor2Name: string;
      paymentLink: string; photoLink: string;
    };

    const emailGroups: Record<string, RowGroup> = {};

    for (const row of dataRows) {
      const email = cell(row as unknown[], COL.EMAIL).toLowerCase().replace(/\s+/g, "");
      if (!email) continue;

      const ts = typeof row[COL.TIMESTAMP] === "number" ? (row[COL.TIMESTAMP] as number) : 0;
      const rawSpec = cell(row as unknown[], COL.SPECIALIZATION);
      const canonSpec = SPEC_ALIAS[rawSpec.toLowerCase()] ?? rawSpec;
      const centerCol = SPEC_CENTER_COL[canonSpec];
      const centerPref = centerCol != null ? cell(row as unknown[], centerCol) : "";

      if (!emailGroups[email]) {
        emailGroups[email] = {
          latestTs: ts,
          masterRow: row as unknown[],
          specializations: [],
          lor1Link: cell(row as unknown[], COL.LOR1_LINK),
          lor1Name: cell(row as unknown[], COL.LOR1_NAME),
          lor2Link: cell(row as unknown[], COL.LOR2_LINK),
          lor2Name: cell(row as unknown[], COL.LOR2_NAME),
          paymentLink: cell(row as unknown[], COL.PAYMENT_LINK),
          photoLink: cell(row as unknown[], COL.PHOTO_LINK),
        };
      } else if (ts > emailGroups[email].latestTs) {
        // Latest submission wins for personal data
        emailGroups[email].latestTs = ts;
        emailGroups[email].masterRow = row as unknown[];
        // Update docs from latest if they have better links
        const lr1 = cell(row as unknown[], COL.LOR1_LINK);
        if (lr1) emailGroups[email].lor1Link = lr1;
        const lr2 = cell(row as unknown[], COL.LOR2_LINK);
        if (lr2) emailGroups[email].lor2Link = lr2;
        const pay = cell(row as unknown[], COL.PAYMENT_LINK);
        if (pay) emailGroups[email].paymentLink = pay;
        const ph = cell(row as unknown[], COL.PHOTO_LINK);
        if (ph) emailGroups[email].photoLink = ph;
      }

      // Always collect specialization (merge across all submissions)
      const grp = emailGroups[email];
      if (canonSpec && !grp.specializations.find((s) => s.specName === canonSpec)) {
        grp.specializations.push({ specName: canonSpec, centerPreference: centerPref && centerPref !== "Not Applicable" ? centerPref : "" });
      }
    }

    // --- Step 3: Get existing candidates to avoid re-inserting ---
    const existingCandidates = await db.select().from(candidatesTable);
    const existingByEmail = new Map(existingCandidates.map((c) => [c.email.toLowerCase(), c]));
    const totalExisting = existingCandidates.length;

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    // --- Step 4: Upsert candidates ---
    for (const [email, grp] of Object.entries(emailGroups)) {
      const r = grp.masterRow;
      const fullName = normName(cell(r, COL.FULL_NAME));
      const phone = cell(r, COL.PHONE).replace(/\D/g, "").slice(-10) || null;
      const dob = excelDateToString(r[COL.DOB]);
      const address = cell(r, COL.ADDRESS) || null;
      const qual = [cell(r, COL.QUALIFICATION), cell(r, COL.MS_QUAL), cell(r, COL.DO_QUAL), cell(r, COL.DNB_QUAL)]
        .filter(Boolean).join("; ") || null;

      let candidateId: number;

      const existing = existingByEmail.get(email);
      if (existing) {
        // Update with latest data
        await db.update(candidatesTable).set({
          fullName,
          phone: phone ?? existing.phone,
          dateOfBirth: dob ?? existing.dateOfBirth,
          address: address ?? existing.address,
          qualification: qual ?? existing.qualification,
        }).where(eq(candidatesTable.id, existing.id));
        candidateId = existing.id;
        updated++;
      } else {
        const seq = totalExisting + inserted + 1;
        const candidateCode = `CAND-2026-${String(seq).padStart(3, "0")}`;
        const [newC] = await db.insert(candidatesTable).values({
          candidateCode,
          fullName,
          email,
          phone: phone ?? null,
          dateOfBirth: dob ?? null,
          address: address ?? null,
          qualification: qual ?? null,
          status: "pending",
        }).returning();
        if (!newC) { skipped++; continue; }
        candidateId = newC.id;
        inserted++;
      }

      // --- Step 5: Upsert speciality preferences ---
      const existingPrefs = await db.select().from(candidatePreferencesTable)
        .where(eq(candidatePreferencesTable.candidateId, candidateId));
      const existingSpecIds = new Set(existingPrefs.map((p) => p.specialityId));

      let prefOrder = existingPrefs.length > 0
        ? Math.max(...existingPrefs.map((p) => p.preferenceOrder)) + 1
        : 1;

      for (const { specName } of grp.specializations) {
        const specId = specNameToId[specName.toLowerCase()];
        if (!specId) continue;
        if (existingSpecIds.has(specId)) continue;
        await db.insert(candidatePreferencesTable).values({
          candidateId,
          specialityId: specId,
          preferenceOrder: prefOrder++,
        });
      }

      // --- Step 6: Upsert documents (Drive links) ---
      const existingDocs = await db.select().from(documentsTable)
        .where(eq(documentsTable.candidateId, candidateId));
      const existingDocTypes = new Set(existingDocs.map((d) => d.docType));

      const docEntries: { docType: string; fileName: string; fileUrl: string }[] = [];
      if (grp.lor1Link && !existingDocTypes.has("LOR1"))
        docEntries.push({ docType: "LOR1", fileName: grp.lor1Name || "Letter of Recommendation 1", fileUrl: grp.lor1Link });
      if (grp.lor2Link && !existingDocTypes.has("LOR2"))
        docEntries.push({ docType: "LOR2", fileName: grp.lor2Name || "Letter of Recommendation 2", fileUrl: grp.lor2Link });
      if (grp.paymentLink && !existingDocTypes.has("PAYMENT"))
        docEntries.push({ docType: "PAYMENT", fileName: "Payment Screenshot", fileUrl: grp.paymentLink });
      if (grp.photoLink && !existingDocTypes.has("PHOTO"))
        docEntries.push({ docType: "PHOTO", fileName: "Passport Photo", fileUrl: grp.photoLink });

      if (docEntries.length > 0) {
        await db.insert(documentsTable).values(docEntries.map((d) => ({ ...d, candidateId })));
      }
    }

    res.json({
      success: true,
      totalRowsInExcel: dataRows.length,
      uniqueCandidates: Object.keys(emailGroups).length,
      inserted,
      updated,
      skipped,
    });
  } catch (err) {
    console.error("Import error:", err);
    res.status(500).json({ error: String(err) });
  }
});

export default router;
