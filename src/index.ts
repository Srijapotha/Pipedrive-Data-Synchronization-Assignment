import axios from "axios";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

dotenv.config();

// ---------------- Types ----------------

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

type Mapping = {
  pipedriveKey: string;
  inputKey: string;
};

type PersonPayload = {
  name?: string;
  emails?: string[];
  phones?: string[];
  extra?: { [key: string]: Json }; // dynamic unmapped fields
};

type PersonRecord = {
  id: number;
  name: string;
  emails?: string[];
  phones?: string[];
  extra?: { [key: string]: Json };
};

// ---------------- Helpers ----------------

function loadJson(file: string): any {
  const filePath = path.join(__dirname, "../mappings", file);
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

function getByPath(obj: any, keyPath: string): any {
  return keyPath.split(".").reduce((acc, key) => acc?.[key], obj);
}

function normalizeStringishArray(value: unknown): string[] | undefined {
  if (!value) return undefined;
  if (Array.isArray(value)) return value.map(String).filter(v => v.trim() !== "");
  return [String(value)].filter(v => v.trim() !== "");
}

function buildPayload(mappings: Mapping[], input: any): PersonPayload {
  const payload: PersonPayload = { extra: {} };
  const KEY_ALIASES: Record<string, string> = { email: "emails", phone: "phones" };

  for (const map of mappings) {
    const targetKey = KEY_ALIASES[map.pipedriveKey] ?? map.pipedriveKey;
    const value = getByPath(input, map.inputKey);

    if (value == null || (typeof value === "string" && value.trim() === "")) continue;

    if (targetKey === "emails" || targetKey === "phones") {
      const arr = normalizeStringishArray(value);
      if (arr?.length) (payload as any)[targetKey] = arr;
    } else if (targetKey === "name") {
      payload.name = String(value);
    } else {
      (payload.extra as any)[targetKey] = value;
    }
  }

  return payload;
}

// ---------------- API ----------------

const api = axios.create({
  baseURL: `https://${process.env.PIPEDRIVE_COMPANY_DOMAIN}.pipedrive.com/api/v1`,
  params: { api_token: process.env.PIPEDRIVE_API_KEY },
});

async function findPersonByName(name: string): Promise<PersonRecord | null> {
  const res = await api.get("/persons/search", { params: { term: name, fields: "name" } });
  const items = res.data?.data?.items;
  if (Array.isArray(items) && items.length > 0) {
    const person = items[0].item;
    return { id: person.id, name: person.name };
  }
  return null;
}

async function createPerson(payload: PersonPayload): Promise<PersonRecord> {
  const res = await api.post("/persons", payload);
  return res.data.data;
}

async function updatePerson(id: number, payload: PersonPayload): Promise<PersonRecord> {
  const res = await api.put(`/persons/${id}`, payload);
  return res.data.data;
}

// ---------------- Main Logic ----------------

export async function syncPdPerson(): Promise<PersonRecord> {
  const inputData = loadJson("inputData.json");
  const mappings: Mapping[] = loadJson("mappings.json");

  const payload = buildPayload(mappings, inputData);
  if (!payload.name) throw new Error("No 'name' found in input data based on mappings.json");

  const existing = await findPersonByName(payload.name);

  if (existing) {
    console.log(`Updating person: ${payload.name}`);
    return updatePerson(existing.id, payload);
  } else {
    console.log(`Creating new person: ${payload.name}`);
    return createPerson(payload);
  }
}

// ---------------- Run ----------------

if (require.main === module) {
  syncPdPerson()
    .then(person => {
      console.log("Sync complete:", person);
    })
    .catch(err => {
      console.error("Sync failed:", err.message);
    });
}
