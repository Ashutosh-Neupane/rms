const STORAGE_KEY = `urypos:pos-session:v1:${window.location.host}`;
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

const PERSISTED_FIELDS = {
  menu: ["cart", "selectedOrderType", "selectedAggregator", "comments"],
  table: ["selectedTable", "selectedRoom"],
  customers: ["selectedCustomerName"],
  recentOrders: ["selectedTable", "selectedStatus"],
};

function readSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || Date.now() - saved.savedAt > MAX_AGE_MS) {
      sessionStorage.removeItem(STORAGE_KEY);
      return {};
    }
    return saved.stores || {};
  } catch (error) {
    sessionStorage.removeItem(STORAGE_KEY);
    return {};
  }
}

export function clearPosSession() {
  sessionStorage.removeItem(STORAGE_KEY);
}

// Retain only the current unsaved POS context through a browser refresh.
// Session storage keeps it in this tab and logout explicitly removes it.
export function persistPosSession({ store }) {
  const fields = PERSISTED_FIELDS[store.$id];
  if (!fields) return;

  const saved = readSession();
  if (saved[store.$id]) store.$patch(saved[store.$id]);

  store.$subscribe(() => {
    const stores = readSession();
    stores[store.$id] = Object.fromEntries(
      fields.map((field) => [field, store[field]])
    );
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ savedAt: Date.now(), stores })
    );
  }, { detached: true });
}
