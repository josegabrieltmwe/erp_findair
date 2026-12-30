import { ref, watch } from "vue";
import { http } from "../../payments/services/http";
import { capabilities } from "../../payments/env";

export interface OverdueAmount {
  currency: string;
  amount: number;
}

/**
 * Saldo vencido de los clientes visibles en una cola, pedido en un solo lote. Solo para quien puede ver cobros;
 * es un aviso, así que si falla la cola sigue igual.
 */
export function useOverdueBalances(customerIds: () => Array<number | null | undefined>) {
  const balances = ref<Record<string, OverdueAmount[]>>({});
  if (!capabilities().canRead) return balances;
  let latest = 0;
  watch(
    () => [...new Set(customerIds().filter((id): id is number => !!id))].sort((a, b) => a - b).join(","),
    async (ids) => {
      const mine = ++latest;
      if (!ids) return;
      try {
        const res = await http<{ data?: Record<string, OverdueAmount[]> }>("/api_payment_overdue_balance", {
          query: { ids },
        });
        if (mine === latest) balances.value = res.data ?? {};
      } catch {
        if (mine === latest) balances.value = {};
      }
    },
    { immediate: true },
  );
  return balances;
}
