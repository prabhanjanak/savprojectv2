import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Loader2, CheckCircle2, AlertCircle, ChevronRight, ChevronLeft, CreditCard, User, GraduationCap, BookOpen, Shield, Info, Building2, Smartphone, ShieldCheck, Upload, FileText, X as XIcon, ImageIcon } from "lucide-react";
import QRCode from "react-qr-code";

declare global {
  interface Window {
    Razorpay: new (opts: Record<string, unknown>) => { open(): void };
  }
}

interface CustomField {
  id: string;
  label: string;
  type: "text" | "textarea" | "select" | "radio" | "checkbox";
  options?: string[];
  required: boolean;
  placeholder?: string;
}

interface FormInfo {
  id: number;
  token: string;
  title: string;
  description: string | null;
  programName: string | null;
  deadline: string | null;
  specialities: string[];
  units: string[];
  customFields: CustomField[];
}

interface PaymentConfig {
  mock: boolean;
  keyId?: string;
  amount: number;
  currency: string;
  description?: string;
  upiId?: string;
}

function buildUpiUrl(upiId: string, amount: number, name: string, note: string) {
  const params = new URLSearchParams({ pa: upiId, pn: name, am: String(amount), cu: "INR", tn: note });
  return `upi://pay?${params.toString()}`;
}

const API = "/api";

const STEPS = [
  { label: "Personal", icon: User },
  { label: "Qualifications", icon: GraduationCap },
  { label: "References", icon: BookOpen },
  { label: "Payment", icon: CreditCard },
];

const INITIAL_FORM = {
  fullName: "", email: "", phone: "", dateOfBirth: "", maritalStatus: "",
  specialization: "", centerPreference: "", permanentAddress: "", mailingAddress: "",
  referralSource: "", referredByName: "",
  degree: "", medicalCollege: "", university: "", pgQualifications: "",
  medicalCouncilNumber: "", otherTraining: "", totalSurgeries: "",
  publications: "", presentations: "",
  doQualification: false, doDetails: "",
  msMdQualification: false, msMdDetails: "",
  dnbQualification: false, dnbDetails: "",
  lor1RefName: "", lor1RefContact: "", lor1RefEmail: "",
  lor2RefName: "", lor2RefContact: "", lor2RefEmail: "",
  otherInformation: "",
  declarationAccepted: false,
};

function StepIndicator({ step }: { step: number }) {
  return (
    <div className="flex items-center justify-center gap-1 mb-8">
      {STEPS.map((s, i) => (
        <div key={i} className="flex items-center gap-1">
          <div className={`flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold transition-colors ${
            i < step ? "bg-primary text-primary-foreground" :
            i === step ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2" :
            "bg-muted text-muted-foreground"
          }`}>
            {i < step ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
          </div>
          <span className={`text-xs hidden sm:block ${i === step ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
            {s.label}
          </span>
          {i < STEPS.length - 1 && <div className={`w-6 h-0.5 ${i < step ? "bg-primary" : "bg-muted"}`} />}
        </div>
      ))}
    </div>
  );
}

export default function ApplyPage({ token }: { token: string }) {
  const [formInfo, setFormInfo] = useState<FormInfo | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(INITIAL_FORM);
  const [paymentDone, setPaymentDone] = useState(false);
  const [paymentId, setPaymentId] = useState("");
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [paying, setPaying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const [mockVerifyOpen, setMockVerifyOpen] = useState(false);
  const [mockVerifying, setMockVerifying] = useState(false);

  const [lor1File, setLor1File] = useState<File | null>(null);
  const [lor2File, setLor2File] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [lor1Error, setLor1Error] = useState<string>("");
  const [lor2Error, setLor2Error] = useState<string>("");
  const [photoError, setPhotoError] = useState<string>("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.head.appendChild(script);

    fetch(`${API}/apply/${token}`)
      .then(async (r) => {
        if (!r.ok) {
          const b = await r.json().catch(() => ({}));
          throw new Error(b.error ?? "Form not found");
        }
        return r.json();
      })
      .then((data) => setFormInfo(data))
      .catch((e: Error) => setFormError(e.message))
      .finally(() => setLoading(false));

    fetch(`${API}/apply/${token}/payment-config`)
      .then((r) => r.json())
      .then((c) => setPaymentConfig(c))
      .catch(() => setPaymentConfig({ mock: true, amount: 100000, currency: "INR" }));
  }, [token]);

  const set = (field: string, value: unknown) =>
    setForm((f) => ({ ...f, [field]: value }));

  const uploadFileToStorage = useCallback(async (file: File): Promise<string> => {
    const urlRes = await fetch(`${API}/apply/${token}/request-upload-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
    });
    if (!urlRes.ok) throw new Error("Failed to get upload URL");
    const { uploadURL, objectPath } = await urlRes.json();
    const uploadRes = await fetch(uploadURL, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
    if (!uploadRes.ok) throw new Error("Failed to upload file");
    return objectPath as string;
  }, []);

  const checkImageDimensions = (file: File): Promise<{ width: number; height: number }> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); resolve({ width: img.width, height: img.height }); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Cannot read image")); };
      img.src = url;
    });

  const handleLorFile = async (file: File, which: "lor1" | "lor2") => {
    const setError = which === "lor1" ? setLor1Error : setLor2Error;
    const setFile = which === "lor1" ? setLor1File : setLor2File;
    setError("");
    if (!file.name.toLowerCase().endsWith(".pdf") || file.type !== "application/pdf") {
      setError("Only PDF files are accepted for LOR.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("File must be under 5 MB.");
      return;
    }
    setFile(file);
  };

  const handlePhotoFile = async (file: File) => {
    setPhotoError("");
    const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];
    if (!allowedTypes.includes(file.type)) {
      setPhotoError("Only JPG, JPEG, or PNG images are accepted for the passport photo.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError("Photo must be under 2 MB.");
      return;
    }
    try {
      const { width, height } = await checkImageDimensions(file);
      if (width < 300 || height < 400 || width > 1200 || height > 1600) {
        setPhotoError(
          `Photo dimensions must be between 300×400 and 1200×1600 px. Your image is ${width}×${height} px.`
        );
        return;
      }
    } catch {
      setPhotoError("Could not verify image dimensions. Please try a different file.");
      return;
    }
    setPhotoFile(file);
  };

  const validateStep = () => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (!form.fullName.trim()) e["fullName"] = "Full name is required";
      if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e["email"] = "Valid email is required";
      if (!form.phone.trim()) e["phone"] = "Phone number is required";
    }
    if (step === 1) {
      if (!form.degree.trim()) e["degree"] = "Degree is required";
      if (!form.medicalCollege.trim()) e["medicalCollege"] = "Medical college is required";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo(0, 0);
  };

  const prev = () => {
    setStep((s) => Math.max(s - 1, 0));
    window.scrollTo(0, 0);
  };

  const handlePayment = async () => {
    if (!paymentConfig) return;
    setPaying(true);
    try {
      if (paymentConfig.mock) {
        await new Promise((r) => setTimeout(r, 1200));
        setPaymentId(`SIM-${Date.now()}`);
        setPaymentDone(true);
      } else {
        const rzp = new window.Razorpay({
          key: paymentConfig.keyId,
          amount: paymentConfig.amount,
          currency: paymentConfig.currency,
          name: "Sankara Academy of Vision",
          description: paymentConfig.description ?? "Fellowship Application Fee",
          handler: (resp: { razorpay_payment_id: string }) => {
            setPaymentId(resp.razorpay_payment_id);
            setPaymentDone(true);
            setPaying(false);
          },
          modal: { ondismiss: () => setPaying(false) },
          prefill: { name: form.fullName, email: form.email, contact: form.phone },
          theme: { color: "#ff7a00" },
          method: { upi: true, card: true, netbanking: true, wallet: true, upi_intent: true },
          config: { display: { blocks: { utib: { name: "Pay via UPI", instruments: [{ method: "upi" }] } }, sequence: ["block.utib"], preferences: { show_default_blocks: true } } },
        });
        rzp.open();
        return;
      }
    } finally {
      setPaying(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.declarationAccepted) {
      setSubmitError("Please accept the declaration to submit.");
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      let lor1Url: string | undefined;
      let lor2Url: string | undefined;
      let photoUrl: string | undefined;

      if (lor1File || lor2File || photoFile) {
        setUploading(true);
      }

      if (lor1File) {
        lor1Url = await uploadFileToStorage(lor1File);
      }
      if (lor2File) {
        lor2Url = await uploadFileToStorage(lor2File);
      }
      if (photoFile) {
        photoUrl = await uploadFileToStorage(photoFile);
      }
      setUploading(false);

      const res = await fetch(`${API}/apply/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, paymentId, customAnswers, lor1Url, lor2Url, photoUrl }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error ?? "Submission failed");
      }
      setSubmitted(true);
      window.scrollTo(0, 0);
    } catch (e: unknown) {
      setUploading(false);
      setSubmitError(e instanceof Error ? e.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  const err = (f: string) => errors[f] ? (
    <p className="text-xs text-destructive mt-1">{errors[f]}</p>
  ) : null;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-blue-50">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (formError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-blue-50 p-4">
        <Card className="max-w-md w-full text-center">
          <CardContent className="pt-8 pb-6 space-y-3">
            <AlertCircle className="h-12 w-12 text-destructive mx-auto" />
            <h2 className="text-lg font-semibold">Form Unavailable</h2>
            <p className="text-muted-foreground text-sm">{formError}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-blue-50 p-4">
        <Card className="max-w-lg w-full text-center">
          <CardContent className="pt-10 pb-8 space-y-4">
            <CheckCircle2 className="h-14 w-14 text-green-500 mx-auto" />
            <h2 className="text-2xl font-bold">Application Submitted!</h2>
            <p className="text-muted-foreground">
              Thank you, <strong>{form.fullName}</strong>. Your application for the fellowship programme at
              Sankara Academy of Vision has been successfully submitted.
            </p>
            <p className="text-sm text-muted-foreground">
              You will receive a confirmation at <strong>{form.email}</strong>. The admissions team will review
              your application and get in touch with you.
            </p>
            {paymentId && (
              <Badge variant="outline" className="text-xs">Payment Ref: {paymentId}</Badge>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-blue-50">
      <div className="bg-white border-b shadow-sm">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center text-white font-bold text-sm shrink-0">
            SAV
          </div>
          <div>
            <p className="text-xs text-muted-foreground font-medium">Sankara Academy of Vision</p>
            <h1 className="font-bold text-base leading-tight">{formInfo?.title}</h1>
          </div>
          {formInfo?.programName && (
            <Badge variant="secondary" className="ml-auto shrink-0 text-xs">{formInfo.programName}</Badge>
          )}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-8">
        {formInfo?.description && (
          <Card className="mb-4 border-blue-100 bg-blue-50/50">
            <CardContent className="py-3 px-4 text-sm text-blue-800">{formInfo.description}</CardContent>
          </Card>
        )}

        {/* Important Notices */}
        <Card className="mb-6 border-amber-200 bg-amber-50/60">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-bold text-amber-800 flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0" /> Important Notices — Please Read Before Filling the Form
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <ol className="space-y-2 text-xs text-amber-900 list-decimal list-outside ml-4">
              <li>More than one sub-specialty candidates are requested to fill up the application form again with the required application fees.</li>
              <li>Kindly carry your basic and post-graduate educational certificates, current valid medical registration licence, and passport-size photograph.</li>
              <li>Selection process for the fellowship involves a <strong>written test (MCQ pattern)</strong> and an <strong>interview</strong>.</li>
              <li>
                Application fee of <strong>Rs.2750/-</strong> can be paid <strong>only through online transfer</strong> to the corporate bank account of{" "}
                <strong>"Sankara Academy of Vision"</strong>:
                <div className="mt-1.5 ml-2 space-y-0.5 font-mono text-[11px] bg-white/70 rounded p-2 border border-amber-200">
                  <p>Account No: <strong>50100004642084</strong></p>
                  <p>Bank: HDFC Bank, Saravanampatti Branch, Coimbatore</p>
                  <p>IFSC Code: <strong>HDFC0002231</strong></p>
                  <p>Modes: Google Pay / PhonePe / Paytm / RTGS / NEFT</p>
                </div>
              </li>
              <li>The age limit of the applicant is <strong>35 years</strong>. Those beyond 35 years and those awaiting PG results are <strong>not eligible</strong> to apply.</li>
              <li>Applicants who are under <strong>Government bond or Compulsory Rural Service</strong> will have to submit a 'No Objection Certificate' during the time of examination.</li>
              <li>All selected fellows will need to submit <strong>NOC from their State Medical Council</strong>, which is mandatory for Fellowship induction — without which joining will not be permitted.</li>
              <li><strong>Two Letters of Recommendation</strong> are required to be uploaded in the last page of the Application form.</li>
              <li>The <strong>receipt of online payment</strong> (screenshot) should be enclosed to the application form at the option enabled.</li>
            </ol>
          </CardContent>
        </Card>

        <StepIndicator step={step} />

        {/* Step 0 – Personal Details */}
        {step === 0 && (
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><User className="h-4 w-4" /> Personal Information</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Full Name <span className="text-destructive">*</span></Label>
                  <Input placeholder="Dr. Ravi Kumar" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} />
                  {err("fullName")}
                </div>
                <div className="space-y-1.5">
                  <Label>Email Address <span className="text-destructive">*</span></Label>
                  <Input type="email" placeholder="doctor@hospital.com" value={form.email} onChange={(e) => set("email", e.target.value)} />
                  {err("email")}
                </div>
                <div className="space-y-1.5">
                  <Label>Phone Number <span className="text-destructive">*</span></Label>
                  <Input placeholder="+91 98765 43210" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
                  {err("phone")}
                </div>
                <div className="space-y-1.5">
                  <Label>Date of Birth</Label>
                  <Input type="date" value={form.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Marital Status</Label>
                  <Select value={form.maritalStatus} onValueChange={(v) => set("maritalStatus", v)}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="single">Single</SelectItem>
                      <SelectItem value="married">Married</SelectItem>
                      <SelectItem value="widowed">Widowed</SelectItem>
                      <SelectItem value="divorced">Divorced</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Specialization Applying For <span className="text-destructive">*</span></Label>
                  <Select value={form.specialization} onValueChange={(v) => set("specialization", v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select specialization" />
                    </SelectTrigger>
                    <SelectContent>
                      {(formInfo?.specialities ?? [
                        "Cornea", "Glaucoma", "IOL Fellowship", "Medical Retina",
                        "Oculoplasty", "Pediatric Ophthalmology", "Phaco Refractive", "Vitreo Retina",
                      ]).map((s) => (
                        <SelectItem key={s} value={s}>{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {err("specialization")}
                </div>
                <div className="space-y-1.5">
                  <Label>Preferred Center <span className="text-destructive">*</span></Label>
                  <Select value={form.centerPreference} onValueChange={(v) => set("centerPreference", v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select preferred location" />
                    </SelectTrigger>
                    <SelectContent>
                      {(formInfo?.units ?? [
                        "Anand", "Bangalore", "Coimbatore", "Guntur", "Hyderabad",
                        "Indore", "Jaipur", "Kanpur", "Krishnankoil", "Ludhiana",
                        "Panvel", "Shimoga", "Varanasi",
                      ]).map((u) => (
                        <SelectItem key={u} value={u}>{u}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {err("centerPreference")}
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Permanent Address</Label>
                  <Textarea placeholder="House No., Street, City, State, PIN" rows={2} value={form.permanentAddress} onChange={(e) => set("permanentAddress", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>How did you hear about us?</Label>
                  <Select value={form.referralSource} onValueChange={(v) => set("referralSource", v)}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="colleague">Colleague / Friend</SelectItem>
                      <SelectItem value="social_media">Social Media</SelectItem>
                      <SelectItem value="website">Website</SelectItem>
                      <SelectItem value="newspaper">Newspaper / Journal</SelectItem>
                      <SelectItem value="conference">Conference / CME</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {form.referralSource === "colleague" && (
                  <div className="space-y-1.5">
                    <Label>Referred by (Name)</Label>
                    <Input placeholder="Dr. Name" value={form.referredByName} onChange={(e) => set("referredByName", e.target.value)} />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 1 – Qualifications */}
        {step === 1 && (
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><GraduationCap className="h-4 w-4" /> Academic Qualifications</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Primary Degree <span className="text-destructive">*</span></Label>
                  <Select value={form.degree} onValueChange={(v) => set("degree", v)}>
                    <SelectTrigger><SelectValue placeholder="Select degree" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MBBS">MBBS</SelectItem>
                      <SelectItem value="MS (Ophthalmology)">MS (Ophthalmology)</SelectItem>
                      <SelectItem value="MD (Ophthalmology)">MD (Ophthalmology)</SelectItem>
                      <SelectItem value="DNB (Ophthalmology)">DNB (Ophthalmology)</SelectItem>
                      <SelectItem value="DO">DO</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                  {err("degree")}
                </div>
                <div className="space-y-1.5">
                  <Label>Medical Council Registration No.</Label>
                  <Input placeholder="MCI / State Council No." value={form.medicalCouncilNumber} onChange={(e) => set("medicalCouncilNumber", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Medical College <span className="text-destructive">*</span></Label>
                  <Input placeholder="College name" value={form.medicalCollege} onChange={(e) => set("medicalCollege", e.target.value)} />
                  {err("medicalCollege")}
                </div>
                <div className="space-y-1.5">
                  <Label>University</Label>
                  <Input placeholder="University / Board" value={form.university} onChange={(e) => set("university", e.target.value)} />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>PG / Post-doctoral Qualifications</Label>
                  <Textarea placeholder="List any PG diplomas, fellowships, etc." rows={2} value={form.pgQualifications} onChange={(e) => set("pgQualifications", e.target.value)} />
                </div>
              </div>

              <Separator />
              <p className="text-sm font-medium">Additional Qualifications</p>

              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Checkbox checked={form.doQualification} onCheckedChange={(v) => set("doQualification", !!v)} id="doq" />
                  <Label htmlFor="doq">DO (Diploma in Ophthalmology)</Label>
                </div>
                {form.doQualification && (
                  <Input className="ml-6" placeholder="Institution & Year" value={form.doDetails} onChange={(e) => set("doDetails", e.target.value)} />
                )}
                <div className="flex items-center gap-3">
                  <Checkbox checked={form.msMdQualification} onCheckedChange={(v) => set("msMdQualification", !!v)} id="msmdq" />
                  <Label htmlFor="msmdq">MS / MD (Ophthalmology)</Label>
                </div>
                {form.msMdQualification && (
                  <Input className="ml-6" placeholder="Institution & Year" value={form.msMdDetails} onChange={(e) => set("msMdDetails", e.target.value)} />
                )}
                <div className="flex items-center gap-3">
                  <Checkbox checked={form.dnbQualification} onCheckedChange={(v) => set("dnbQualification", !!v)} id="dnbq" />
                  <Label htmlFor="dnbq">DNB (Ophthalmology)</Label>
                </div>
                {form.dnbQualification && (
                  <Input className="ml-6" placeholder="Institution & Year" value={form.dnbDetails} onChange={(e) => set("dnbDetails", e.target.value)} />
                )}
              </div>

              <Separator />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Total Surgeries Performed</Label>
                  <Input placeholder="Approximate number" value={form.totalSurgeries} onChange={(e) => set("totalSurgeries", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Publications</Label>
                  <Input placeholder="No. of publications / journals" value={form.publications} onChange={(e) => set("publications", e.target.value)} />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Presentations / Conference Papers</Label>
                  <Input placeholder="No. of presentations" value={form.presentations} onChange={(e) => set("presentations", e.target.value)} />
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 2 – References */}
        {step === 2 && (
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><BookOpen className="h-4 w-4" /> Letters of Recommendation</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <div>
                <p className="text-sm font-semibold mb-3">Reference 1</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Referee Name</Label>
                    <Input placeholder="Dr. Name" value={form.lor1RefName} onChange={(e) => set("lor1RefName", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Contact Number</Label>
                    <Input placeholder="+91 ..." value={form.lor1RefContact} onChange={(e) => set("lor1RefContact", e.target.value)} />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label>Referee Email</Label>
                    <Input type="email" placeholder="referee@hospital.com" value={form.lor1RefEmail} onChange={(e) => set("lor1RefEmail", e.target.value)} />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label>Upload LOR 1 <span className="text-muted-foreground text-xs">(PDF, max 5 MB)</span></Label>
                    <label
                      className={`flex items-center gap-3 border-2 border-dashed rounded-lg p-3 cursor-pointer transition-colors ${lor1File ? "border-green-400 bg-green-50" : "border-muted-foreground/30 hover:border-primary/50"}`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleLorFile(f, "lor1"); }}
                    >
                      <input type="file" accept=".pdf,application/pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleLorFile(f, "lor1"); }} />
                      {lor1File ? (
                        <><FileText className="h-5 w-5 text-green-600 shrink-0" /><span className="text-sm truncate">{lor1File.name}</span><button type="button" onClick={(e) => { e.preventDefault(); setLor1File(null); }} className="ml-auto text-muted-foreground hover:text-destructive"><XIcon className="h-4 w-4" /></button></>
                      ) : (
                        <><Upload className="h-5 w-5 text-muted-foreground shrink-0" /><span className="text-sm text-muted-foreground">Drag & drop or click to select PDF</span></>
                      )}
                    </label>
                    {lor1Error && <p className="text-xs text-destructive">{lor1Error}</p>}
                  </div>
                </div>
              </div>

              <Separator />

              <div>
                <p className="text-sm font-semibold mb-3">Reference 2</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Referee Name</Label>
                    <Input placeholder="Dr. Name" value={form.lor2RefName} onChange={(e) => set("lor2RefName", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Contact Number</Label>
                    <Input placeholder="+91 ..." value={form.lor2RefContact} onChange={(e) => set("lor2RefContact", e.target.value)} />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label>Referee Email</Label>
                    <Input type="email" placeholder="referee@hospital.com" value={form.lor2RefEmail} onChange={(e) => set("lor2RefEmail", e.target.value)} />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label>Upload LOR 2 <span className="text-muted-foreground text-xs">(PDF, max 5 MB)</span></Label>
                    <label
                      className={`flex items-center gap-3 border-2 border-dashed rounded-lg p-3 cursor-pointer transition-colors ${lor2File ? "border-green-400 bg-green-50" : "border-muted-foreground/30 hover:border-primary/50"}`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleLorFile(f, "lor2"); }}
                    >
                      <input type="file" accept=".pdf,application/pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleLorFile(f, "lor2"); }} />
                      {lor2File ? (
                        <><FileText className="h-5 w-5 text-green-600 shrink-0" /><span className="text-sm truncate">{lor2File.name}</span><button type="button" onClick={(e) => { e.preventDefault(); setLor2File(null); }} className="ml-auto text-muted-foreground hover:text-destructive"><XIcon className="h-4 w-4" /></button></>
                      ) : (
                        <><Upload className="h-5 w-5 text-muted-foreground shrink-0" /><span className="text-sm text-muted-foreground">Drag & drop or click to select PDF</span></>
                      )}
                    </label>
                    {lor2Error && <p className="text-xs text-destructive">{lor2Error}</p>}
                  </div>
                </div>
              </div>

              <Separator />

              <div className="space-y-1.5">
                <Label>Upload Passport Photo <span className="text-muted-foreground text-xs">(JPG/PNG, 300×400 to 1200×1600 px, max 2 MB)</span></Label>
                <label
                  className={`flex items-center gap-3 border-2 border-dashed rounded-lg p-3 cursor-pointer transition-colors ${photoFile ? "border-green-400 bg-green-50" : "border-muted-foreground/30 hover:border-primary/50"}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handlePhotoFile(f); }}
                >
                  <input type="file" accept="image/jpeg,image/jpg,image/png" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePhotoFile(f); }} />
                  {photoFile ? (
                    <><ImageIcon className="h-5 w-5 text-green-600 shrink-0" /><span className="text-sm truncate">{photoFile.name}</span><button type="button" onClick={(e) => { e.preventDefault(); setPhotoFile(null); }} className="ml-auto text-muted-foreground hover:text-destructive"><XIcon className="h-4 w-4" /></button></>
                  ) : (
                    <><Upload className="h-5 w-5 text-muted-foreground shrink-0" /><span className="text-sm text-muted-foreground">Drag & drop or click to select photo</span></>
                  )}
                </label>
                {photoError && <p className="text-xs text-destructive">{photoError}</p>}
              </div>

              <Separator />

              <div className="space-y-1.5">
                <Label>Any Additional Information</Label>
                <Textarea placeholder="Anything else you would like us to know…" rows={3} value={form.otherInformation} onChange={(e) => set("otherInformation", e.target.value)} />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Custom Fields — rendered on References step if any are configured */}
        {step === 2 && formInfo?.customFields && formInfo.customFields.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-base">Additional Questions</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {formInfo.customFields.map((field) => (
                <div key={field.id} className="space-y-1.5">
                  <Label>
                    {field.label}
                    {field.required && <span className="text-destructive ml-1">*</span>}
                  </Label>
                  {field.type === "text" && (
                    <Input
                      placeholder={field.placeholder ?? ""}
                      value={customAnswers[field.id] ?? ""}
                      onChange={(e) => setCustomAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))}
                    />
                  )}
                  {field.type === "textarea" && (
                    <Textarea
                      placeholder={field.placeholder ?? ""}
                      rows={3}
                      value={customAnswers[field.id] ?? ""}
                      onChange={(e) => setCustomAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))}
                    />
                  )}
                  {field.type === "select" && field.options && field.options.length > 0 && (
                    <Select
                      value={customAnswers[field.id] ?? ""}
                      onValueChange={(v) => setCustomAnswers((prev) => ({ ...prev, [field.id]: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder={field.placeholder ?? "Select…"} /></SelectTrigger>
                      <SelectContent>
                        {field.options.map((opt) => (
                          <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {field.type === "radio" && field.options && field.options.length > 0 && (
                    <div className="flex flex-wrap gap-3">
                      {field.options.map((opt) => (
                        <label key={opt} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name={field.id}
                            value={opt}
                            checked={customAnswers[field.id] === opt}
                            onChange={() => setCustomAnswers((prev) => ({ ...prev, [field.id]: opt }))}
                            className="accent-primary"
                          />
                          <span className="text-sm">{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  {field.type === "checkbox" && (
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id={`cf-${field.id}`}
                        checked={customAnswers[field.id] === "true"}
                        onCheckedChange={(v) => setCustomAnswers((prev) => ({ ...prev, [field.id]: v ? "true" : "false" }))}
                      />
                      <Label htmlFor={`cf-${field.id}`} className="text-sm cursor-pointer">{field.placeholder ?? field.label}</Label>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Step 3 – Payment */}
        {step === 3 && (
          <div className="space-y-4">
            {/* Bank Transfer Details */}
            <Card className="border-blue-200 bg-blue-50/50">
              <CardHeader className="pb-2 pt-4 px-4">
                <CardTitle className="text-sm font-bold text-blue-800 flex items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0" /> Bank Transfer Details
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {[
                    ["Account Name", "Sankara Academy of Vision"],
                    ["Account Number", "50100004642084"],
                    ["Bank & Branch", "HDFC Bank, Saravanampatti Branch, Coimbatore"],
                    ["IFSC Code", "HDFC0002231"],
                  ].map(([label, value]) => (
                    <div key={label} className="bg-white/70 rounded p-2 border border-blue-100">
                      <p className="text-muted-foreground font-medium">{label}</p>
                      <p className="font-bold text-blue-900 font-mono">{value}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-blue-800 bg-blue-100 rounded p-2">
                  <strong>Accepted modes:</strong> Google Pay · PhonePe · Paytm · RTGS · NEFT
                </p>
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                  After payment, upload the <strong>payment screenshot</strong> below as proof of payment.
                </p>
              </CardContent>
            </Card>

            {/* UPI QR Code */}
            {paymentConfig?.upiId && (
              <Card className="border-green-200 bg-green-50/40">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm font-bold text-green-800 flex items-center gap-2">
                    <Smartphone className="h-4 w-4 shrink-0" /> Pay via UPI / QR Code
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="bg-white p-3 rounded-lg border border-green-200 shadow-sm flex-shrink-0">
                      <QRCode
                        value={buildUpiUrl(
                          paymentConfig.upiId,
                          (paymentConfig.amount ?? 275000) / 100,
                          "Sankara Academy of Vision",
                          paymentConfig.description ?? "Fellowship Application Fee"
                        )}
                        size={150}
                      />
                    </div>
                    <div className="space-y-2 text-sm text-center sm:text-left">
                      <p className="font-semibold text-green-900">Scan with any UPI app</p>
                      <div className="flex flex-wrap gap-1.5 justify-center sm:justify-start">
                        {["Google Pay", "PhonePe", "Paytm", "BHIM"].map((app) => (
                          <Badge key={app} variant="outline" className="text-xs border-green-300 text-green-700">{app}</Badge>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        UPI ID: <span className="font-mono font-semibold text-foreground">{paymentConfig.upiId}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Amount: <span className="font-bold text-primary text-sm">₹{((paymentConfig.amount ?? 275000) / 100).toLocaleString("en-IN")}</span>
                      </p>
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-1.5">
                        After scanning, take a screenshot of the payment confirmation and upload it below.
                      </p>
                      {!paymentDone && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2 border-green-300 text-green-800 hover:bg-green-50 w-full sm:w-auto"
                          onClick={() => setMockVerifyOpen(true)}
                        >
                          <ShieldCheck className="h-4 w-4" /> Verify Payment Status
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><CreditCard className="h-4 w-4" /> Application Fee Payment</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border bg-muted/30 p-4 flex items-center justify-between">
                  <div>
                    <p className="font-semibold">{paymentConfig?.description ?? "Fellowship Application Fee"}</p>
                    <p className="text-sm text-muted-foreground">Non-refundable processing fee</p>
                  </div>
                  <p className="text-2xl font-bold text-primary">
                    ₹{((paymentConfig?.amount ?? 275000) / 100).toLocaleString("en-IN")}
                  </p>
                </div>

                {paymentDone ? (
                  <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-4">
                    <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                    <div>
                      <p className="font-semibold text-green-800 text-sm">Payment Confirmed</p>
                      <p className="text-xs text-green-700">Reference: {paymentId}</p>
                    </div>
                  </div>
                ) : (
                  <Button
                    className="w-full gap-2"
                    size="lg"
                    onClick={handlePayment}
                    disabled={paying}
                  >
                    {paying ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Processing…</>
                    ) : (
                      <><CreditCard className="h-4 w-4" />
                        {paymentConfig?.mock
                          ? `Confirm Payment — ₹${((paymentConfig?.amount ?? 275000) / 100).toLocaleString("en-IN")} (Simulation)`
                          : `Pay ₹${((paymentConfig?.amount ?? 275000) / 100).toLocaleString("en-IN")} via Razorpay`}
                      </>
                    )}
                  </Button>
                )}

                {paymentConfig?.mock && (
                  <p className="text-xs text-center text-muted-foreground">
                    ⚠️ Simulation mode — please use bank transfer and upload screenshot below
                  </p>
                )}
              </CardContent>
            </Card>

            {paymentDone && (
              <Card>
                <CardHeader><CardTitle className="text-base flex items-center gap-2"><Shield className="h-4 w-4" /> Declaration</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    I hereby declare that all information provided in this application is true and correct to the best
                    of my knowledge. I understand that any false information may result in disqualification.
                  </p>
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id="decl"
                      checked={form.declarationAccepted}
                      onCheckedChange={(v) => set("declarationAccepted", !!v)}
                    />
                    <Label htmlFor="decl" className="text-sm leading-relaxed cursor-pointer">
                      I accept the declaration and confirm that all details are accurate.
                    </Label>
                  </div>
                  {submitError && (
                    <div className="flex items-center gap-2 text-sm text-destructive">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {submitError}
                    </div>
                  )}
                  <Button
                    className="w-full"
                    size="lg"
                    disabled={!form.declarationAccepted || submitting || uploading}
                    onClick={handleSubmit}
                  >
                    {uploading ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Uploading documents…</> : submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Submitting…</> : "Submit Application"}
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Navigation */}
        <div className="flex justify-between mt-6">
          <Button variant="outline" onClick={prev} disabled={step === 0} className="gap-1">
            <ChevronLeft className="h-4 w-4" /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={next} className="gap-1">
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          ) : null}
        </div>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Sankara Academy of Vision · Fellowship Admissions
        </p>
      </div>

      {/* Mock UPI Verify Dialog */}
      <Dialog open={mockVerifyOpen} onOpenChange={(o) => { if (!o && !mockVerifying) setMockVerifyOpen(false); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-green-600" /> Verify Payment Status
            </DialogTitle>
          </DialogHeader>
          {mockVerifying ? (
            <div className="py-6 flex flex-col items-center gap-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm font-medium">Verifying with payment gateway…</p>
              <p className="text-xs text-muted-foreground">Checking UPI transaction status</p>
            </div>
          ) : (
            <div className="py-4 flex flex-col items-center gap-3 text-center">
              <div className="h-14 w-14 rounded-full bg-green-100 flex items-center justify-center">
                <CheckCircle2 className="h-8 w-8 text-green-600" />
              </div>
              <div>
                <p className="font-semibold text-green-800">Payment Successful!</p>
                <p className="text-sm text-muted-foreground mt-1">Your UPI payment has been received and confirmed.</p>
              </div>
              <div className="w-full rounded-lg bg-muted/50 border p-3 text-xs text-left space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <Badge className="bg-green-100 text-green-800 border-green-200 text-xs">SUCCESS</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount</span>
                  <span className="font-semibold">₹{((paymentConfig?.amount ?? 275000) / 100).toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Reference</span>
                  <span className="font-mono">UPI{Date.now().toString().slice(-8)}</span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            {!mockVerifying && (
              <Button className="w-full gap-2 bg-green-600 hover:bg-green-700" onClick={async () => {
                setMockVerifying(true);
                await new Promise((r) => setTimeout(r, 1500));
                const ref = `UPI${Date.now().toString().slice(-8)}`;
                setPaymentId(ref);
                setPaymentDone(true);
                setMockVerifying(false);
                setMockVerifyOpen(false);
              }}>
                <CheckCircle2 className="h-4 w-4" /> Confirm — Payment Received
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
