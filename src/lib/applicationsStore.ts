import { executeQuery } from "./db";

export type ApplicationStatus =
  | "Pending"
  | "Under Review"
  | "Contacted"
  | "Approved"
  | "Enrolled"
  | "Rejected";

export interface StudentApplication {
  id: string;
  name: string;
  email: string;
  contactNumber: string;
  age: string;
  schoolOrBusiness: string;
  city: string;
  guardianDetails: string;
  curriculum: string;
  subjects: string[];
  learningMode: string;
  classType: string;
  additionalNotes: string;
  status: ApplicationStatus;
  adminNotes: string;
  submittedAt: string;
}

// Helper to map a MySQL row object to a StudentApplication
function mapDbRowToApp(row: any): StudentApplication {
  let parsedSubjects: string[] = [];
  try {
    if (row.subjects) {
      if (typeof row.subjects === "string") {
        if (row.subjects.startsWith("[")) {
          parsedSubjects = JSON.parse(row.subjects);
        } else {
          parsedSubjects = row.subjects.split(",").map((s: string) => s.trim());
        }
      } else if (Array.isArray(row.subjects)) {
        parsedSubjects = row.subjects;
      }
    }
  } catch {
    parsedSubjects = row.subjects ? [String(row.subjects)] : [];
  }

  return {
    id: row.id,
    name: row.name || "",
    email: row.email || "",
    contactNumber: row.contact_number || row.contactNumber || "",
    age: row.age || "",
    schoolOrBusiness: row.school_or_business || row.schoolOrBusiness || "",
    city: row.city || "",
    guardianDetails: row.guardian_details || row.guardianDetails || "",
    curriculum: row.curriculum || "General",
    subjects: parsedSubjects,
    learningMode: row.learning_mode || row.learningMode || "Online",
    classType: row.class_type || row.classType || "Individual",
    additionalNotes: row.additional_notes || row.additionalNotes || "",
    status: row.status || "Pending",
    adminNotes: row.admin_notes || row.adminNotes || "",
    submittedAt: row.submitted_at
      ? new Date(row.submitted_at).toISOString()
      : row.submittedAt || new Date().toISOString(),
  };
}

// All reads and writes go through MySQL — this app is database-only.
// There is no JSON/demo fallback: if the database is unavailable, reads
// return empty and writes throw, so demo/stale data can never appear.

export async function getAllApplications(): Promise<StudentApplication[]> {
  const rows = await executeQuery<any[]>(
    "SELECT * FROM student_applications ORDER BY submitted_at DESC"
  );
  if (!rows || !Array.isArray(rows)) {
    // Database unavailable — surface nothing rather than demo data.
    return [];
  }
  return rows.map(mapDbRowToApp);
}

export async function getApplicationById(
  id: string
): Promise<StudentApplication | undefined> {
  const rows = await executeQuery<any[]>(
    "SELECT * FROM student_applications WHERE id = ?",
    [id]
  );
  if (rows && Array.isArray(rows) && rows.length > 0) {
    return mapDbRowToApp(rows[0]);
  }
  return undefined;
}

export async function addApplication(
  data: Omit<StudentApplication, "id" | "status" | "adminNotes" | "submittedAt"> & {
    id?: string;
    submittedAt?: string;
  }
): Promise<StudentApplication> {
  // Derive the next id from what's already in the database.
  const currentApps = await getAllApplications();
  const nextNumber =
    currentApps.length > 0
      ? Math.max(...currentApps.map((a) => parseInt(a.id.replace("APP-", "")) || 1000)) + 1
      : 1001;

  const id = data.id || `APP-${nextNumber}`;
  const submittedAt = data.submittedAt || new Date().toISOString();
  const subjectsArray = Array.isArray(data.subjects)
    ? data.subjects
    : data.subjects
    ? [data.subjects]
    : [];
  const subjectsJson = JSON.stringify(subjectsArray);

  const newApp: StudentApplication = {
    id,
    name: data.name || "",
    email: data.email || "",
    contactNumber: data.contactNumber || "",
    age: data.age || "",
    schoolOrBusiness: data.schoolOrBusiness || "",
    city: data.city || "",
    guardianDetails: data.guardianDetails || "",
    curriculum: data.curriculum || "General",
    subjects: subjectsArray,
    learningMode: data.learningMode || "Online",
    classType: data.classType || "Individual",
    additionalNotes: data.additionalNotes || "",
    status: "Pending",
    adminNotes: "",
    submittedAt,
  };

  const result = await executeQuery(
    `INSERT INTO student_applications
     (id, name, email, contact_number, age, school_or_business, city, guardian_details, curriculum, subjects, learning_mode, class_type, additional_notes, status, admin_notes, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newApp.id,
      newApp.name,
      newApp.email,
      newApp.contactNumber,
      newApp.age,
      newApp.schoolOrBusiness,
      newApp.city,
      newApp.guardianDetails,
      newApp.curriculum,
      subjectsJson,
      newApp.learningMode,
      newApp.classType,
      newApp.additionalNotes,
      newApp.status,
      newApp.adminNotes,
      new Date(submittedAt),
    ]
  );

  if (result === null) {
    // Don't pretend the submission was saved when the database rejected it.
    throw new Error("Failed to save application: database unavailable.");
  }

  return newApp;
}

export async function updateApplication(
  id: string,
  updates: Partial<Pick<StudentApplication, "status" | "adminNotes" | "name" | "email" | "contactNumber">>
): Promise<StudentApplication | null> {
  const currentApp = await getApplicationById(id);
  if (!currentApp) return null;

  const updatedApp: StudentApplication = {
    ...currentApp,
    ...updates,
  };

  const updateFields: string[] = [];
  const queryParams: any[] = [];

  if (updates.status !== undefined) {
    updateFields.push("status = ?");
    queryParams.push(updates.status);
  }
  if (updates.adminNotes !== undefined) {
    updateFields.push("admin_notes = ?");
    queryParams.push(updates.adminNotes);
  }
  if (updates.name !== undefined) {
    updateFields.push("name = ?");
    queryParams.push(updates.name);
  }
  if (updates.email !== undefined) {
    updateFields.push("email = ?");
    queryParams.push(updates.email);
  }
  if (updates.contactNumber !== undefined) {
    updateFields.push("contact_number = ?");
    queryParams.push(updates.contactNumber);
  }

  if (updateFields.length > 0) {
    queryParams.push(id);
    await executeQuery(
      `UPDATE student_applications SET ${updateFields.join(", ")} WHERE id = ?`,
      queryParams
    );
  }

  return updatedApp;
}

export async function deleteApplication(id: string): Promise<boolean> {
  await executeQuery("DELETE FROM student_applications WHERE id = ?", [id]);
  return true;
}
