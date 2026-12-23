export type PartnerSlot = "titolare" | "primary" | "show1" | "show2";

export interface PartnerEntry {
  role: PartnerSlot;
  anagrafica_id: number;
  rag_soc: string;
}

export interface PartnerVisibilityPayload {
  partners: PartnerEntry[];
  available_slots: number;
  can_add: boolean;
}

interface Result {
  success: boolean;
  data?: PartnerVisibilityPayload;
  error?: string;
}

export interface PartnerVisibilityService {
  list(id: number): Promise<Result>;
  add(id: number, partner_id: number): Promise<Result>;
  remove(id: number, partner_id: number): Promise<Result>;
}
