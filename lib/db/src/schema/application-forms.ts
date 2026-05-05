import { pgTable, text, serial, timestamp, integer, boolean, jsonb } from "drizzle-orm/pg-core";

export interface CustomField {
  id: string;
  label: string;
  type: "text" | "textarea" | "select" | "radio" | "checkbox";
  options?: string[];
  required: boolean;
  placeholder?: string;
}

export const applicationFormsTable = pgTable("application_forms", {
  id: serial("id").primaryKey(),
  token: text("token").notNull().unique(),
  programId: integer("program_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  deadline: timestamp("deadline", { withTimezone: true }),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  customFields: jsonb("custom_fields").$type<CustomField[]>().default([]),
  googleFormsConfig: jsonb("google_forms_config").$type<{ formId: string; serviceAccountJson: Record<string, unknown> } | null>().default(null),
});

export const applicationSubmissionsTable = pgTable("application_submissions", {
  id: serial("id").primaryKey(),
  formId: integer("form_id").notNull(),
  status: text("status").notNull().default("pending"),

  specialization: text("specialization"),
  centerPreference: text("center_preference"),

  referralSource: text("referral_source"),
  referredByName: text("referred_by_name"),
  mediaSource: text("media_source"),

  fullName: text("full_name").notNull(),
  permanentAddress: text("permanent_address"),
  mailingAddress: text("mailing_address"),
  phone: text("phone"),
  email: text("email").notNull(),
  dateOfBirth: text("date_of_birth"),
  maritalStatus: text("marital_status"),
  spouseDetails: text("spouse_details"),
  healthDeclaration: text("health_declaration"),
  healthDetails: text("health_details"),

  degree: text("degree"),
  medicalCollege: text("medical_college"),
  university: text("university"),
  pgQualifications: text("pg_qualifications"),
  doQualification: boolean("do_qualification"),
  doDetails: text("do_details"),
  msMdQualification: boolean("ms_md_qualification"),
  msMdDetails: text("ms_md_details"),
  dnbQualification: boolean("dnb_qualification"),
  dnbDetails: text("dnb_details"),
  otherTraining: text("other_training"),

  medicalCouncilNumber: text("medical_council_number"),

  diagnosticSkills: text("diagnostic_skills"),
  surgicalExperience: text("surgical_experience"),
  totalSurgeries: text("total_surgeries"),

  publications: text("publications"),
  presentations: text("presentations"),

  lor1Url: text("lor1_url"),
  lor1RefName: text("lor1_ref_name"),
  lor1RefContact: text("lor1_ref_contact"),
  lor1RefEmail: text("lor1_ref_email"),
  lor2Url: text("lor2_url"),
  lor2RefName: text("lor2_ref_name"),
  lor2RefContact: text("lor2_ref_contact"),
  lor2RefEmail: text("lor2_ref_email"),

  otherInformation: text("other_information"),
  declarationAccepted: boolean("declaration_accepted"),
  paymentUrl: text("payment_url"),
  photoUrl: text("photo_url"),

  customAnswers: jsonb("custom_answers").$type<Record<string, string>>().default({}),

  source: text("source").notNull().default("internal"),
  readyForReview: boolean("ready_for_review").notNull().default(false),
  googleFormsResponseId: text("google_forms_response_id"),

  reviewNotes: text("review_notes"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
});

export type ApplicationForm = typeof applicationFormsTable.$inferSelect;
export type ApplicationSubmission = typeof applicationSubmissionsTable.$inferSelect;
