import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Plus, Link2, Copy, Check, Eye, Users, Clock, ChevronRight, ArrowLeft, ExternalLink,
  FileCheck, FileX, Loader2, Trash2, Download, CreditCard, GripVertical, Settings2, X as XIcon,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface CustomField {
  id: string;
  label: string;
  type: "text" | "textarea" | "select" | "radio" | "checkbox";
  options?: string[];
  required: boolean;
  placeholder?: string;
}

interface ApplicationForm {
  id: number; token: string; programId: number; programName: string | null;
  title: string; description: string | null; deadline: string | null;
  isActive: boolean; createdAt: string; submissionCount: number; pendingCount: number;
  customFields?: CustomField[];
}
interface Submission {
  id: number; formId: number; status: string; fullName: string; email: string;
  phone: string | null; specialization: string | null; centerPreference: string | null;
  degree: string | null; medicalCollege: string | null; university: string | null;
  medicalCouncilNumber: string | null; dateOfBirth: string | null; maritalStatus: string | null;
  referralSource: string | null; publications: string | null; presentations: string | null;
  lor1Url: string | null; lor2Url: string | null; paymentUrl: string | null;
  photoUrl: string | null; declarationAccepted: boolean | null; submittedAt: string;
  reviewNotes: string | null; customAnswers?: Record<string, string>;
}
interface Program { id: number; name: string; }

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800", reviewed: "bg-blue-100 text-blue-800",
  approved: "bg-green-100 text-green-800", rejected: "bg-red-100 text-red-800",
};

function buildFormLink(token: string) {
  return `${window.location.origin}/apply/${token}`;
}

function genId() {
  return `cf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

const FIELD_TYPE_LABELS: Record<CustomField["type"], string> = {
  text: "Short Text",
  textarea: "Long Text",
  select: "Dropdown (select one)",
  radio: "Multiple Choice (radio)",
  checkbox: "Checkbox (yes/no)",
};

function DocValue({ label, url }: { label: string; url: string | null }) {
  if (!url || url === "nil" || url === "null") {
    return <span className="text-xs text-muted-foreground">Not provided</span>;
  }

  if (url.startsWith("razorpay:")) {
    const refId = url.slice("razorpay:".length);
    if (refId.startsWith("pay_")) {
      return (
        <a
          href={`https://dashboard.razorpay.com/app/payments/${refId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline"
        >
          <ExternalLink className="h-3 w-3 shrink-0" />
          {refId}
        </a>
      );
    }
    return (
      <Badge variant="outline" className="text-xs font-mono py-0">{refId}</Badge>
    );
  }

  if (url.startsWith("http://") || url.startsWith("https://")) {
    return (
      <Button size="sm" variant="outline" className="h-6 text-xs px-2 gap-1"
        onClick={() => window.open(url, "_blank")}>
        <ExternalLink className="h-3 w-3" /> Open
      </Button>
    );
  }

  return <span className="text-xs font-mono break-all text-right max-w-48">{url}</span>;
}

function CustomFieldEditor({
  field,
  onChange,
  onDelete,
}: {
  field: CustomField;
  onChange: (updated: CustomField) => void;
  onDelete: () => void;
}) {
  const [optionsText, setOptionsText] = useState((field.options ?? []).join("\n"));
  const needsOptions = field.type === "select" || field.type === "radio";

  const updateOptions = (text: string) => {
    setOptionsText(text);
    const opts = text.split("\n").map((o) => o.trim()).filter(Boolean);
    onChange({ ...field, options: opts });
  };

  return (
    <div className="border rounded-lg p-3 space-y-3 bg-muted/20">
      <div className="flex items-start gap-2">
        <GripVertical className="h-4 w-4 mt-2.5 text-muted-foreground shrink-0 cursor-grab" />
        <div className="flex-1 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Field Label</Label>
              <Input
                placeholder="e.g., Institution Type"
                value={field.label}
                onChange={(e) => onChange({ ...field, label: e.target.value })}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Input Type</Label>
              <Select
                value={field.type}
                onValueChange={(v) => onChange({ ...field, type: v as CustomField["type"], options: [] })}
              >
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(FIELD_TYPE_LABELS) as [CustomField["type"], string][]).map(([val, lbl]) => (
                    <SelectItem key={val} value={val}>{lbl}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {!needsOptions && field.type !== "checkbox" && (
            <div className="space-y-1">
              <Label className="text-xs">Placeholder Text (optional)</Label>
              <Input
                placeholder="e.g., Enter your answer"
                value={field.placeholder ?? ""}
                onChange={(e) => onChange({ ...field, placeholder: e.target.value })}
                className="h-8 text-sm"
              />
            </div>
          )}

          {needsOptions && (
            <div className="space-y-1">
              <Label className="text-xs">Options (one per line)</Label>
              <Textarea
                placeholder={"Option A\nOption B\nOption C"}
                value={optionsText}
                onChange={(e) => updateOptions(e.target.value)}
                rows={3}
                className="text-sm"
              />
              <p className="text-xs text-muted-foreground">Enter each option on a new line</p>
            </div>
          )}

          <div className="flex items-center gap-2">
            <Checkbox
              id={`req-${field.id}`}
              checked={field.required}
              onCheckedChange={(v) => onChange({ ...field, required: !!v })}
            />
            <Label htmlFor={`req-${field.id}`} className="text-xs cursor-pointer">Required field</Label>
          </div>
        </div>
        <button onClick={onDelete} className="text-destructive/60 hover:text-destructive mt-0.5 shrink-0">
          <XIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default function ApplicationFormsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [createdForm, setCreatedForm] = useState<ApplicationForm | null>(null);
  const [editForm, setEditForm] = useState<ApplicationForm | null>(null);
  const [viewFormId, setViewFormId] = useState<number | null>(null);
  const [viewSubId, setViewSubId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [createFormData, setCreateFormData] = useState({ programId: "", title: "", description: "", deadline: "" });
  const [createCustomFields, setCreateCustomFields] = useState<CustomField[]>([]);
  const [editCustomFields, setEditCustomFields] = useState<CustomField[]>([]);

  const { data: forms = [], isLoading } = useQuery<ApplicationForm[]>({
    queryKey: ["application-forms"],
    queryFn: () => api.get<ApplicationForm[]>("/application-forms"),
  });
  const { data: programs = [] } = useQuery<Program[]>({
    queryKey: ["programs"],
    queryFn: () => api.get<Program[]>("/programs"),
  });
  const { data: submissions = [], isLoading: subsLoading } = useQuery<Submission[]>({
    queryKey: ["submissions", viewFormId],
    queryFn: () => api.get<Submission[]>(`/application-forms/${viewFormId}/submissions`),
    enabled: viewFormId !== null,
  });

  const createMutation = useMutation({
    mutationFn: (data: { programId: number; title: string; description?: string; deadline?: string; customFields: CustomField[] }) =>
      api.post<ApplicationForm>("/application-forms", data),
    onSuccess: (form) => {
      qc.invalidateQueries({ queryKey: ["application-forms"] });
      setCreateOpen(false);
      setCreateFormData({ programId: "", title: "", description: "", deadline: "" });
      setCreateCustomFields([]);
      setCreatedForm(form);
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      api.patch<ApplicationForm>(`/application-forms/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["application-forms"] }),
  });

  const updateFormMutation = useMutation({
    mutationFn: (data: { id: number; title?: string; description?: string; deadline?: string; customFields?: CustomField[] }) => {
      const { id, ...body } = data;
      return api.patch<ApplicationForm>(`/application-forms/${id}`, body);
    },
    onSuccess: () => {
      toast({ title: "Form updated" });
      qc.invalidateQueries({ queryKey: ["application-forms"] });
      setEditForm(null);
      setEditCustomFields([]);
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteForm = useMutation({
    mutationFn: (id: number) => api.delete(`/application-forms/${id}`),
    onSuccess: () => {
      toast({ title: "Form deleted" });
      qc.invalidateQueries({ queryKey: ["application-forms"] });
      setDeleteConfirmId(null);
      if (viewFormId === deleteConfirmId) setViewFormId(null);
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateSubmission = useMutation({
    mutationFn: ({ id, status, reviewNotes }: { id: number; status?: string; reviewNotes?: string }) =>
      api.patch<Submission>(`/application-forms/submissions/${id}`, { status, reviewNotes }),
    onSuccess: () => {
      toast({ title: "Submission updated" });
      qc.invalidateQueries({ queryKey: ["submissions", viewFormId] });
      qc.invalidateQueries({ queryKey: ["application-forms"] });
    },
  });

  const approveSubmission = useMutation({
    mutationFn: (id: number) => api.post<{ message: string; candidateId: number }>(`/application-forms/submissions/${id}/approve`, {}),
    onSuccess: (data) => {
      toast({ title: "Approved", description: `${data.message} (ID: ${data.candidateId})` });
      qc.invalidateQueries({ queryKey: ["submissions", viewFormId] });
      qc.invalidateQueries({ queryKey: ["application-forms"] });
      qc.invalidateQueries({ queryKey: ["candidates"] });
      setViewSubId(null);
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const copyLink = (form: ApplicationForm) => {
    navigator.clipboard.writeText(buildFormLink(form.token));
    setCopiedId(form.id);
    setTimeout(() => setCopiedId(null), 2000);
    toast({ title: "Link copied to clipboard" });
  };

  const exportExcel = async (formId: number) => {
    setExporting(true);
    try {
      const token = localStorage.getItem("fellowship_token");
      const res = await fetch(`/api/application-forms/${formId}/export`, {
        headers: { "Authorization": `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const disp = res.headers.get("Content-Disposition") ?? "";
      const fname = disp.match(/filename="([^"]+)"/)?.[1] ?? `submissions-${formId}.xlsx`;
      a.href = url;
      a.download = fname;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "Downloaded", description: "Submissions exported to Excel" });
    } catch {
      toast({ title: "Export failed", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  const viewedSub = submissions.find((s) => s.id === viewSubId);
  const viewedForm = forms.find((f) => f.id === viewFormId);

  const addCustomField = (fields: CustomField[], setFields: (f: CustomField[]) => void) => {
    setFields([...fields, { id: genId(), label: "", type: "text", required: false }]);
  };

  const updateCustomField = (fields: CustomField[], setFields: (f: CustomField[]) => void, id: string, updated: CustomField) => {
    setFields(fields.map((f) => f.id === id ? updated : f));
  };

  const deleteCustomField = (fields: CustomField[], setFields: (f: CustomField[]) => void, id: string) => {
    setFields(fields.filter((f) => f.id !== id));
  };

  // Submission detail view
  if (viewFormId !== null && viewSubId !== null && viewedSub) {
    const customFields = viewedForm?.customFields ?? [];
    return (
      <div className="p-6 space-y-5">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => setViewSubId(null)} className="gap-1">
            <ArrowLeft className="h-4 w-4" /> Submissions
          </Button>
          <Badge className={STATUS_COLORS[viewedSub.status] ?? ""}>{viewedSub.status}</Badge>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Personal Details</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {[
                ["Full Name", viewedSub.fullName], ["Email", viewedSub.email],
                ["Phone", viewedSub.phone], ["Date of Birth", viewedSub.dateOfBirth],
                ["Marital Status", viewedSub.maritalStatus],
                ["Specialization Applied", viewedSub.specialization],
                ["Center Preference", viewedSub.centerPreference],
                ["Referral Source", viewedSub.referralSource],
              ].filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b pb-1.5 last:border-0">
                  <span className="font-medium text-muted-foreground">{k}</span>
                  <span className="text-right max-w-48">{v}</span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Education</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {[
                ["Degree", viewedSub.degree], ["Medical College", viewedSub.medicalCollege],
                ["University", viewedSub.university], ["MC Reg. Number", viewedSub.medicalCouncilNumber],
                ["Publications", viewedSub.publications], ["Presentations", viewedSub.presentations],
              ].filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b pb-1.5 last:border-0">
                  <span className="font-medium text-muted-foreground">{k}</span>
                  <span className="text-right max-w-48 truncate">{v}</span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Documents</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {[
                { label: "LOR 1", url: viewedSub.lor1Url },
                { label: "LOR 2", url: viewedSub.lor2Url },
                { label: "Payment Reference", url: viewedSub.paymentUrl },
                { label: "Passport Photo", url: viewedSub.photoUrl },
              ].map(({ label, url }) => (
                <div key={label} className="flex items-center justify-between text-sm gap-2">
                  <span className="text-muted-foreground flex-shrink-0">{label}</span>
                  <DocValue label={label} url={url} />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Custom field answers */}
          {customFields.length > 0 && viewedSub.customAnswers && Object.keys(viewedSub.customAnswers).length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">Additional Answers</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {customFields.map((cf) => {
                  const answer = viewedSub.customAnswers?.[cf.id];
                  if (!answer) return null;
                  return (
                    <div key={cf.id} className="flex justify-between border-b pb-1.5 last:border-0">
                      <span className="font-medium text-muted-foreground">{cf.label}</span>
                      <span className="text-right max-w-48">{answer === "true" ? "Yes" : answer === "false" ? "No" : answer}</span>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle className="text-base">Review Actions</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label className="text-sm">Status</Label>
                <Select value={viewedSub.status}
                  onValueChange={(v) => updateSubmission.mutate({ id: viewedSub.id, status: v })}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="reviewed">Reviewed</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Separator />
              <Button className="w-full gap-2"
                onClick={() => approveSubmission.mutate(viewedSub.id)}
                disabled={approveSubmission.isPending || viewedSub.status === "approved"}>
                {approveSubmission.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCheck className="h-4 w-4" />}
                {viewedSub.status === "approved" ? "Already Approved" : "Approve & Create Candidate"}
              </Button>
              <Button variant="destructive" className="w-full gap-2"
                onClick={() => updateSubmission.mutate({ id: viewedSub.id, status: "rejected" })}
                disabled={updateSubmission.isPending}>
                <FileX className="h-4 w-4" /> Reject Application
              </Button>
              <p className="text-xs text-muted-foreground">Declaration: {viewedSub.declarationAccepted ? "Accepted" : "Not accepted"}</p>
              <p className="text-xs text-muted-foreground">Submitted: {new Date(viewedSub.submittedAt).toLocaleString("en-IN")}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Submissions list view
  if (viewFormId !== null) {
    return (
      <div className="p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => { setViewFormId(null); setViewSubId(null); }} className="gap-1">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            <div>
              <h1 className="text-xl font-bold">{viewedForm?.title}</h1>
              <p className="text-sm text-muted-foreground">{submissions.length} submissions · {viewedForm?.pendingCount} pending</p>
            </div>
          </div>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => exportExcel(viewFormId)} disabled={exporting || submissions.length === 0}>
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            Export to Excel
          </Button>
        </div>

        {subsLoading ? (
          <div className="text-center py-12 text-muted-foreground">Loading submissions…</div>
        ) : submissions.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">No submissions yet. Share the form link with candidates.</div>
        ) : (
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/40">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground">Name</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground">Email</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground">Specialization</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground">Submitted</th>
                      <th className="text-right px-4 py-3 font-medium text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissions.map((s) => (
                      <tr key={s.id} className="border-b last:border-0 hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium">{s.fullName}</td>
                        <td className="px-4 py-3 text-muted-foreground text-xs">{s.email}</td>
                        <td className="px-4 py-3">{s.specialization ?? "—"}</td>
                        <td className="px-4 py-3">
                          <Badge className={STATUS_COLORS[s.status] ?? ""} variant="secondary">{s.status}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {new Date(s.submittedAt).toLocaleDateString("en-IN")}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button variant="ghost" size="sm" className="gap-1 h-7" onClick={() => setViewSubId(s.id)}>
                            <Eye className="h-3.5 w-3.5" /> Review
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  // Forms list view
  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Application Forms</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Generate shareable links for candidate applications</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" /> New Form
        </Button>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Loading forms…</div>
      ) : forms.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Link2 className="h-10 w-10 text-muted-foreground mb-3" />
            <h3 className="font-semibold text-lg">No forms yet</h3>
            <p className="text-muted-foreground text-sm mt-1 mb-4">Create an application form and share the link with candidates</p>
            <Button onClick={() => setCreateOpen(true)} className="gap-2"><Plus className="h-4 w-4" /> Create First Form</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {forms.map((form) => (
            <Card key={form.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-base">{form.title}</h3>
                      <Badge variant={form.isActive ? "default" : "secondary"} className="text-xs">
                        {form.isActive ? "Active" : "Inactive"}
                      </Badge>
                      {form.pendingCount > 0 && (
                        <Badge className="bg-yellow-100 text-yellow-800 text-xs">{form.pendingCount} pending</Badge>
                      )}
                      {(form.customFields?.length ?? 0) > 0 && (
                        <Badge variant="outline" className="text-xs gap-1">
                          <Settings2 className="h-2.5 w-2.5" />
                          {form.customFields!.length} custom field{form.customFields!.length > 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>
                    {form.description && (
                      <p className="text-sm text-muted-foreground mt-1">{form.description}</p>
                    )}
                    <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {form.submissionCount} submissions</span>
                      {form.deadline && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Deadline: {new Date(form.deadline).toLocaleDateString("en-IN")}
                        </span>
                      )}
                      <span>Program: {form.programName ?? `#${form.programId}`}</span>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <code className="text-xs bg-muted rounded px-2 py-1 flex-1 truncate max-w-sm">
                        {buildFormLink(form.token)}
                      </code>
                      <Button variant="outline" size="sm" className="gap-1 h-7 shrink-0" onClick={() => copyLink(form)}>
                        {copiedId === form.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedId === form.id ? "Copied!" : "Copy"}
                      </Button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-muted-foreground">Active</Label>
                      <Switch checked={form.isActive}
                        onCheckedChange={(v) => toggleActive.mutate({ id: form.id, isActive: v })} />
                    </div>
                    <Button variant="outline" size="sm" className="gap-1" onClick={() => {
                      setEditForm(form);
                      setEditCustomFields(form.customFields ?? []);
                    }}>
                      <Settings2 className="h-3.5 w-3.5" /> Configure
                    </Button>
                    <Button variant="outline" size="sm" className="gap-1" onClick={() => setViewFormId(form.id)}>
                      <Eye className="h-4 w-4" /> Submissions <ChevronRight className="h-3 w-3" />
                    </Button>
                    <Button variant="outline" size="sm" className="gap-1 text-destructive hover:text-destructive"
                      onClick={() => setDeleteConfirmId(form.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Dialog */}
      <Dialog open={createOpen} onOpenChange={(o) => { setCreateOpen(o); if (!o) { setCreateCustomFields([]); setCreateFormData({ programId: "", title: "", description: "", deadline: "" }); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Create Application Form</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Program</Label>
                <Select value={createFormData.programId} onValueChange={(v) => setCreateFormData((f) => ({ ...f, programId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select program" /></SelectTrigger>
                  <SelectContent>
                    {programs.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Application Deadline (optional)</Label>
                <Input type="datetime-local" value={createFormData.deadline}
                  onChange={(e) => setCreateFormData((f) => ({ ...f, deadline: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Form Title</Label>
              <Input placeholder="e.g., Fellowship Application Jan 2026"
                value={createFormData.title} onChange={(e) => setCreateFormData((f) => ({ ...f, title: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Description (optional)</Label>
              <Textarea placeholder="Instructions or notes for candidates…"
                value={createFormData.description} onChange={(e) => setCreateFormData((f) => ({ ...f, description: e.target.value }))} rows={2} />
            </div>

            <Separator />

            {/* Custom Fields Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold flex items-center gap-2"><Settings2 className="h-4 w-4" /> Custom Fields</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Add extra questions that appear in the "References" step of the form</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 shrink-0"
                  onClick={() => addCustomField(createCustomFields, setCreateCustomFields)}
                >
                  <Plus className="h-3.5 w-3.5" /> Add Field
                </Button>
              </div>

              {createCustomFields.length === 0 ? (
                <div className="border border-dashed rounded-lg p-4 text-center text-xs text-muted-foreground">
                  No custom fields added yet. Click "Add Field" to add dropdown, text, or other input types.
                </div>
              ) : (
                <div className="space-y-2">
                  {createCustomFields.map((cf) => (
                    <CustomFieldEditor
                      key={cf.id}
                      field={cf}
                      onChange={(updated) => updateCustomField(createCustomFields, setCreateCustomFields, cf.id, updated)}
                      onDelete={() => deleteCustomField(createCustomFields, setCreateCustomFields, cf.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={!createFormData.programId || !createFormData.title || createMutation.isPending}
              onClick={() => createMutation.mutate({
                programId: Number(createFormData.programId), title: createFormData.title,
                description: createFormData.description || undefined, deadline: createFormData.deadline || undefined,
                customFields: createCustomFields,
              })}>
              {createMutation.isPending ? "Creating…" : "Create & Get Link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit / Configure Dialog */}
      <Dialog open={editForm !== null} onOpenChange={(o) => { if (!o) { setEditForm(null); setEditCustomFields([]); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Configure Form — {editForm?.title}</DialogTitle></DialogHeader>
          {editForm && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Form Title</Label>
                <Input value={editForm.title} onChange={(e) => setEditForm((f) => f ? { ...f, title: e.target.value } : f)} />
              </div>
              <div className="space-y-1.5">
                <Label>Description (optional)</Label>
                <Textarea rows={2} value={editForm.description ?? ""} onChange={(e) => setEditForm((f) => f ? { ...f, description: e.target.value } : f)} />
              </div>
              <div className="space-y-1.5">
                <Label>Application Deadline (optional)</Label>
                <Input
                  type="datetime-local"
                  value={editForm.deadline ? new Date(editForm.deadline).toISOString().slice(0, 16) : ""}
                  onChange={(e) => setEditForm((f) => f ? { ...f, deadline: e.target.value || null } : f)}
                />
              </div>

              <Separator />

              {/* Custom Fields Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold flex items-center gap-2"><Settings2 className="h-4 w-4" /> Custom Fields</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Add dropdown, text, checkbox, or multiple-choice questions for candidates</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 shrink-0"
                    onClick={() => addCustomField(editCustomFields, setEditCustomFields)}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Field
                  </Button>
                </div>

                {editCustomFields.length === 0 ? (
                  <div className="border border-dashed rounded-lg p-4 text-center text-xs text-muted-foreground">
                    No custom fields. Click "Add Field" to add dropdown, text, or multiple-choice inputs.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {editCustomFields.map((cf) => (
                      <CustomFieldEditor
                        key={cf.id}
                        field={cf}
                        onChange={(updated) => updateCustomField(editCustomFields, setEditCustomFields, cf.id, updated)}
                        onDelete={() => deleteCustomField(editCustomFields, setEditCustomFields, cf.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditForm(null); setEditCustomFields([]); }}>Cancel</Button>
            <Button
              disabled={updateFormMutation.isPending || !editForm?.title}
              onClick={() => editForm && updateFormMutation.mutate({
                id: editForm.id,
                title: editForm.title,
                description: editForm.description ?? undefined,
                deadline: editForm.deadline ?? undefined,
                customFields: editCustomFields,
              })}
            >
              {updateFormMutation.isPending ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Form Created Success Dialog */}
      <Dialog open={createdForm !== null} onOpenChange={(o) => { if (!o) setCreatedForm(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <Check className="h-5 w-5" /> Form Created Successfully
            </DialogTitle>
          </DialogHeader>
          {createdForm && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Your application form <strong className="text-foreground">"{createdForm.title}"</strong> is ready. Share the link below with candidates.
              </p>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Application Form Link</Label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs bg-muted rounded-md px-3 py-2 break-all">
                    {buildFormLink(createdForm.token)}
                  </code>
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0 gap-1"
                    onClick={() => {
                      navigator.clipboard.writeText(buildFormLink(createdForm.token));
                      toast({ title: "Link copied to clipboard" });
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Button>
                </div>
              </div>
              <div className="flex gap-2 flex-wrap">
                <Button variant="outline" size="sm" className="gap-1" onClick={() => window.open(buildFormLink(createdForm.token), "_blank")}>
                  <ExternalLink className="h-3.5 w-3.5" /> Preview Form
                </Button>
                <Button variant="outline" size="sm" className="gap-1" onClick={() => { setViewFormId(createdForm.id); setCreatedForm(null); }}>
                  <Eye className="h-3.5 w-3.5" /> View Submissions
                </Button>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setCreatedForm(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={deleteConfirmId !== null} onOpenChange={(o) => { if (!o) setDeleteConfirmId(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete Form?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently delete the form and all its submissions. This action cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirmId(null)}>Cancel</Button>
            <Button variant="destructive" disabled={deleteForm.isPending}
              onClick={() => deleteConfirmId !== null && deleteForm.mutate(deleteConfirmId)}>
              {deleteForm.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
